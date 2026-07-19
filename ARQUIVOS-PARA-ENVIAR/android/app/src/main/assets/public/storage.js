/**
 * Persistência local do Vértice.
 * Usa IndexedDB para manter os dados no aparelho e preservar compatibilidade
 * com os backups e instalações anteriores do Fluxo IA.
 */
const STORAGE_KEY = "financeiro_v1";
const CHAT_HISTORY_LIMIT = 60;
const DB_NAME = "fluxo_ia_mobile";
const DB_VERSION = 1;
const DB_STORE = "key_value";
const STATE_CHANNEL_NAME = "fluxo_ia_state_v1";
const TAB_ID = createId();
const stateChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(STATE_CHANNEL_NAME) : null;

function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `id_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function deepClone(value) {
  if (globalThis.structuredClone) return globalThis.structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(DB_STORE)) database.createObjectStore(DB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("INDEXED_DB_OPEN_FAILED"));
  });
}

async function withStore(mode, callback) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(DB_STORE, mode);
    const store = transaction.objectStore(DB_STORE);
    let result;
    try { result = callback(store); }
    catch (error) { database.close(); reject(error); return; }
    transaction.oncomplete = () => { database.close(); resolve(result); };
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error("INDEXED_DB_TRANSACTION_FAILED")); };
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error("INDEXED_DB_TRANSACTION_ABORTED")); };
  });
}

const MobileKV = {
  async get(key) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, "readonly");
      const request = transaction.objectStore(DB_STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("INDEXED_DB_READ_FAILED"));
      transaction.oncomplete = () => database.close();
      transaction.onerror = () => database.close();
    });
  },
  async set(key, value) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, "readwrite");
      transaction.objectStore(DB_STORE).put(value, key);
      transaction.oncomplete = () => { database.close(); resolve(value); };
      transaction.onerror = () => { database.close(); reject(transaction.error || new Error("INDEXED_DB_WRITE_FAILED")); };
      transaction.onabort = () => { database.close(); reject(transaction.error || new Error("INDEXED_DB_WRITE_ABORTED")); };
    });
  },
  async update(key, updater) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, "readwrite");
      const store = transaction.objectStore(DB_STORE);
      const request = store.get(key);
      let nextValue;
      request.onsuccess = () => {
        try {
          nextValue = updater(request.result);
          store.put(nextValue, key);
        } catch (error) {
          transaction.abort();
          reject(error);
        }
      };
      request.onerror = () => reject(request.error || new Error("INDEXED_DB_READ_FAILED"));
      transaction.oncomplete = () => { database.close(); resolve(nextValue); };
      transaction.onerror = () => { database.close(); reject(transaction.error || new Error("INDEXED_DB_UPDATE_FAILED")); };
      transaction.onabort = () => { database.close(); if (!transaction.error) return; reject(transaction.error); };
    });
  },
  async remove(key) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, "readwrite");
      transaction.objectStore(DB_STORE).delete(key);
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => { database.close(); reject(transaction.error || new Error("INDEXED_DB_DELETE_FAILED")); };
    });
  },
};

const DEFAULT_STATE = {
  schemaVersion: FinanceCore.SCHEMA_VERSION,
  transactions: [],
  budgets: {},
  customCategories: {},
  recurring: [],
  obligations: [],
  parties: [],
  sales: [],
  costCenters: [],
  paymentMethods: [],
  products: [],
  stockMovements: [],
  recipes: [],
  productionBatches: [],
  goals: [],
  auditLog: [],
  executedActions: {},
  memories: { partyCategories: {}, productAliases: {}, unitDefaults: {}, lastEntity: null },
  learning: null,
  temporalMemory: null,
  actionPlan: null,
  profile: { name: null },
  company: {
    name: "Meu espaço",
    usageType: "personal",
    segment: "",
    initialBalance: 0,
    document: "",
  },
  agentSession: null,
  chatHistory: [],
  ui: {
    onboardingCompleted: false,
    activeTab: "dashboard",
    theme: "system",
    legalAcceptedAt: null,
    legalVersion: null,
    lastBackupAt: null,
    lastImportAt: null,
    backupReminderDays: 7,
    tutorialSeenVersion: null,
    tutorialCompletedAt: null,
  },
  createdAt: null,
  updatedAt: null,
  revision: 0,
};

function cloneDefaultState() {
  const state = deepClone(DEFAULT_STATE);
  state.createdAt = new Date().toISOString();
  state.updatedAt = state.createdAt;
  return state;
}

function sanitizeTransaction(transaction) {
  const type = transaction?.type === "income" ? "income" : "expense";
  const amount = Math.abs(Number(transaction?.amount) || 0);
  const date = Number.isFinite(new Date(transaction?.date).getTime())
    ? new Date(transaction.date).toISOString()
    : new Date().toISOString();
  return {
    id: transaction?.id || createId(),
    type,
    amount,
    category: String(transaction?.category || "outros"),
    description: String(transaction?.description || "Movimentação").slice(0, 160),
    party: String(transaction?.party || "").slice(0, 120),
    paymentMethod: String(transaction?.paymentMethod || "").slice(0, 60),
    status: transaction?.status === "pending" ? "pending" : "paid",
    date,
    source: ["agent", "manual", "recurring", "import"].includes(transaction?.source) ? transaction.source : "manual",
    createdAt: transaction?.createdAt || date,
    updatedAt: transaction?.updatedAt || date,
    obligationId: String(transaction?.obligationId || ""),
    saleId: String(transaction?.saleId || ""),
    recurringId: String(transaction?.recurringId || ""),
    referenceTransactionId: String(transaction?.referenceTransactionId || ""),
    reversal: transaction?.reversal === true,
    reversedAt: transaction?.reversedAt || null,
    voidedAt: transaction?.voidedAt || null,
  };
}


function sanitizeParty(party) {
  const now = new Date().toISOString();
  const type = ["client", "supplier", "both"].includes(party?.type) ? party.type : "client";
  return {
    id: party?.id || createId(),
    name: FinanceCore.titleCase(String(party?.name || "").trim()).slice(0, 120),
    normalizedName: FinanceCore.normalize(party?.name || ""),
    type,
    document: String(party?.document || "").trim().slice(0, 24),
    phone: String(party?.phone || "").trim().slice(0, 30),
    email: String(party?.email || "").trim().slice(0, 120),
    notes: String(party?.notes || "").trim().slice(0, 240),
    active: party?.active !== false,
    createdAt: party?.createdAt || now,
    updatedAt: party?.updatedAt || now,
  };
}

function sanitizeObligation(item) {
  const now = new Date().toISOString();
  const type = item?.type === "receivable" ? "receivable" : "payable";
  const amount = Math.max(0, Number(item?.amount) || 0);
  const status = ["pending", "partial", "paid", "cancelled"].includes(item?.status) ? item.status : "pending";
  return {
    id: item?.id || createId(),
    groupId: String(item?.groupId || ""),
    type,
    description: String(item?.description || "Conta").trim().slice(0, 160),
    amount,
    paidAmount: Math.min(amount, Math.max(0, Number(item?.paidAmount) || 0)),
    dueDate: FinanceCore.dateInputValue(item?.dueDate || new Date()),
    settlementDate: item?.settlementDate ? FinanceCore.dateInputValue(item.settlementDate) : null,
    status,
    partyId: String(item?.partyId || ""),
    partyName: String(item?.partyName || "").trim().slice(0, 120),
    category: String(item?.category || (type === "receivable" ? "vendas" : "outros")),
    costCenterId: String(item?.costCenterId || "administrativo"),
    paymentMethod: String(item?.paymentMethod || "").trim().slice(0, 60),
    installmentNumber: Math.max(1, Number(item?.installmentNumber) || 1),
    installments: Math.max(1, Number(item?.installments) || 1),
    notes: String(item?.notes || "").trim().slice(0, 240),
    transactionId: String(item?.transactionId || ""),
    transactionIds: Array.isArray(item?.transactionIds) ? [...new Set(item.transactionIds.map(String).filter(Boolean))] : (item?.transactionId ? [String(item.transactionId)] : []),
    settlements: Array.isArray(item?.settlements) ? item.settlements.map((entry) => ({
      id: String(entry?.id || createId()),
      transactionId: String(entry?.transactionId || ""),
      amount: Math.max(0, Number(entry?.amount) || 0),
      date: FinanceCore.dateInputValue(entry?.date || now),
      reversedAt: entry?.reversedAt || null,
    })).filter((entry) => entry.transactionId && entry.amount > 0) : [],
    saleId: String(item?.saleId || ""),
    createdAt: item?.createdAt || now,
    updatedAt: item?.updatedAt || now,
  };
}

function sanitizeSale(sale) {
  const now = new Date().toISOString();
  return {
    id: sale?.id || createId(),
    clientId: String(sale?.clientId || ""),
    clientName: String(sale?.clientName || "Consumidor final").trim().slice(0, 120),
    date: Number.isFinite(new Date(sale?.date).getTime()) ? new Date(sale.date).toISOString() : now,
    status: sale?.status === "cancelled" ? "cancelled" : "completed",
    paymentStatus: ["pending", "partial", "paid", "cancelled"].includes(sale?.paymentStatus) ? sale.paymentStatus : "paid",
    paidAmount: Math.max(0, Number(sale?.paidAmount) || (sale?.paymentStatus === "paid" ? Number(sale?.total) || 0 : 0)),
    paymentMethod: String(sale?.paymentMethod || "").trim().slice(0, 60),
    items: Array.isArray(sale?.items) ? sale.items.map((item) => ({
      productId: String(item?.productId || ""),
      name: String(item?.name || "Produto").trim().slice(0, 100),
      quantity: Math.max(0, Number(item?.quantity) || 0),
      unit: FinanceCore.normalizeUnit(item?.unit || "unidade"),
      unitPrice: Math.max(0, Number(item?.unitPrice) || 0),
      costPrice: Math.max(0, Number(item?.costPrice) || 0),
      total: Math.max(0, Number(item?.total) || 0),
    })).filter((item) => item.productId && item.quantity > 0) : [],
    subtotal: Math.max(0, Number(sale?.subtotal) || 0),
    discount: Math.max(0, Number(sale?.discount) || 0),
    total: Math.max(0, Number(sale?.total) || 0),
    costTotal: Math.max(0, Number(sale?.costTotal) || 0),
    grossProfit: Number(sale?.grossProfit) || 0,
    margin: Number.isFinite(Number(sale?.margin)) ? Number(sale.margin) : null,
    notes: String(sale?.notes || "").trim().slice(0, 240),
    transactionId: String(sale?.transactionId || ""),
    obligationId: String(sale?.obligationId || ""),
    stockMovementIds: Array.isArray(sale?.stockMovementIds) ? sale.stockMovementIds.map(String) : [],
    createdAt: sale?.createdAt || now,
    updatedAt: sale?.updatedAt || now,
    cancelledAt: sale?.cancelledAt || null,
  };
}


function sanitizeProduct(product) {
  const name = FinanceCore.titleCase(String(product?.name || "").trim()).slice(0, 100);
  const now = new Date().toISOString();
  return {
    id: product?.id || createId(),
    name,
    normalizedName: FinanceCore.normalize(name),
    sku: String(product?.sku || "").trim().slice(0, 60),
    barcode: String(product?.barcode || "").trim().slice(0, 80),
    kind: ["raw_material", "packaging", "finished", "resale", "service"].includes(product?.kind) ? product.kind : "resale",
    location: String(product?.location || "").trim().slice(0, 80),
    supplierId: String(product?.supplierId || ""),
    leadTimeDays: Math.min(365, Math.max(0, Number(product?.leadTimeDays) || 0)),
    safetyStock: Math.max(0, Number(product?.safetyStock) || 0),
    reorderPoint: Math.max(0, Number(product?.reorderPoint) || 0),
    shelfLifeDays: Math.min(3650, Math.max(0, Number(product?.shelfLifeDays) || 0)),
    unitPrice: Math.max(0, Number(product?.unitPrice) || 0),
    costPrice: Math.max(0, Number(product?.costPrice) || 0),
    stockQuantity: Math.max(0, Number(product?.stockQuantity) || 0),
    minStock: Math.max(0, Number(product?.minStock) || 0),
    unit: FinanceCore.normalizeUnit(product?.unit || "unidade"),
    trackStock: product?.kind === "service" ? false : product?.trackStock === true,
    active: product?.active !== false,
    createdAt: product?.createdAt || now,
    updatedAt: product?.updatedAt || now,
  };
}

function sanitizeStockMovement(movement) {
  const type = ["in", "out", "adjustment"].includes(movement?.type) ? movement.type : "adjustment";
  const date = Number.isFinite(new Date(movement?.date).getTime())
    ? new Date(movement.date).toISOString()
    : new Date().toISOString();
  return {
    id: movement?.id || createId(),
    productId: String(movement?.productId || ""),
    productName: FinanceCore.titleCase(String(movement?.productName || "Produto").trim()).slice(0, 100),
    type,
    quantity: Math.max(0, Number(movement?.quantity) || 0),
    previousQuantity: Math.max(0, Number(movement?.previousQuantity) || 0),
    newQuantity: Math.max(0, Number(movement?.newQuantity) || 0),
    unitCost: Math.max(0, Number(movement?.unitCost) || 0),
    note: String(movement?.note || "").trim().slice(0, 180),
    source: ["manual", "agent", "sale", "production", "import"].includes(movement?.source) ? movement.source : "manual",
    reason: String(movement?.reason || "").trim().slice(0, 60),
    lotNumber: String(movement?.lotNumber || "").trim().slice(0, 80),
    expiryDate: movement?.expiryDate && Number.isFinite(new Date(movement.expiryDate).getTime()) ? new Date(movement.expiryDate).toISOString() : null,
    documentRef: String(movement?.documentRef || "").trim().slice(0, 100),
    relatedTransactionId: String(movement?.relatedTransactionId || ""),
    relatedProductionId: String(movement?.relatedProductionId || ""),
    date,
    createdAt: movement?.createdAt || date,
    reversalOf: String(movement?.reversalOf || ""),
    reversedAt: movement?.reversedAt || null,
    isReversal: movement?.isReversal === true,
  };
}


function sanitizeRecipeIngredient(ingredient) {
  return {
    productId: String(ingredient?.productId || ""),
    productName: FinanceCore.titleCase(String(ingredient?.productName || "").trim()).slice(0, 100),
    quantity: Math.max(0, Number(ingredient?.quantity) || 0),
    unit: FinanceCore.normalizeUnit(ingredient?.unit || "unidade"),
  };
}

function sanitizeRecipe(recipe) {
  const now = new Date().toISOString();
  return {
    id: recipe?.id || createId(),
    productId: String(recipe?.productId || ""),
    productName: FinanceCore.titleCase(String(recipe?.productName || "").trim()).slice(0, 100),
    yieldQuantity: Math.max(0.000001, Number(recipe?.yieldQuantity) || 1),
    yieldUnit: FinanceCore.normalizeUnit(recipe?.yieldUnit || "unidade"),
    wastePercent: Math.min(100, Math.max(0, Number(recipe?.wastePercent) || 0)),
    version: Math.max(1, Math.floor(Number(recipe?.version) || 1)),
    laborCost: Math.max(0, Number(recipe?.laborCost) || 0),
    overheadCost: Math.max(0, Number(recipe?.overheadCost) || 0),
    preparationMinutes: Math.min(100000, Math.max(0, Number(recipe?.preparationMinutes) || 0)),
    targetMarginPercent: Math.min(99.9, Math.max(0, Number(recipe?.targetMarginPercent) || 0)),
    instructions: String(recipe?.instructions || "").trim().slice(0, 2000),
    ingredients: Array.isArray(recipe?.ingredients)
      ? recipe.ingredients.map(sanitizeRecipeIngredient).filter((item) => item.productId && item.quantity > 0)
      : [],
    notes: String(recipe?.notes || "").trim().slice(0, 300),
    active: recipe?.active !== false,
    createdAt: recipe?.createdAt || now,
    updatedAt: recipe?.updatedAt || now,
  };
}

function sanitizeProductionBatch(batch) {
  const date = Number.isFinite(new Date(batch?.date).getTime())
    ? new Date(batch.date).toISOString()
    : new Date().toISOString();
  return {
    id: batch?.id || createId(),
    recipeId: String(batch?.recipeId || ""),
    productId: String(batch?.productId || ""),
    productName: FinanceCore.titleCase(String(batch?.productName || "Produto").trim()).slice(0, 100),
    outputQuantity: Math.max(0, Number(batch?.outputQuantity) || 0),
    outputUnit: FinanceCore.normalizeUnit(batch?.outputUnit || "unidade"),
    multiplier: Math.max(0, Number(batch?.multiplier) || 0),
    ingredients: Array.isArray(batch?.ingredients)
      ? batch.ingredients.map((item) => ({
        productId: String(item?.productId || ""),
        productName: FinanceCore.titleCase(String(item?.productName || "Insumo").trim()).slice(0, 100),
        quantity: Math.max(0, Number(item?.quantity) || 0),
        unit: FinanceCore.normalizeUnit(item?.unit || "unidade"),
        unitCost: Math.max(0, Number(item?.unitCost) || 0),
        totalCost: Math.max(0, Number(item?.totalCost) || 0),
      })).filter((item) => item.productId && item.quantity > 0)
      : [],
    ingredientCost: Math.max(0, Number(batch?.ingredientCost) || 0),
    laborCost: Math.max(0, Number(batch?.laborCost) || 0),
    overheadCost: Math.max(0, Number(batch?.overheadCost) || 0),
    totalCost: Math.max(0, Number(batch?.totalCost) || 0),
    lotNumber: String(batch?.lotNumber || "").trim().slice(0, 80),
    expiryDate: batch?.expiryDate && Number.isFinite(new Date(batch.expiryDate).getTime()) ? new Date(batch.expiryDate).toISOString() : null,
    unitCost: Math.max(0, Number(batch?.unitCost) || 0),
    note: String(batch?.note || "").trim().slice(0, 180),
    source: ["manual", "agent", "import"].includes(batch?.source) ? batch.source : "manual",
    date,
    createdAt: batch?.createdAt || date,
    reversedAt: batch?.reversedAt || null,
  };
}

function sanitizeGoal(goal) {
  const now = new Date().toISOString();
  const metric = [
    "manual", "manual_number", "financial_reserve", "revenue", "sales", "clients", "services",
    "production", "margin", "loss_reduction", "ticket", "receivables", "expenses",
  ].includes(goal?.metric) ? goal.metric : "manual";
  const unit = ["currency", "number", "percent"].includes(goal?.unit) ? goal.unit : "currency";
  const status = ["active", "completed", "paused", "archived"].includes(goal?.status) ? goal.status : "active";
  const startDate = FinanceCore.dateInputValue(goal?.startDate || new Date());
  const targetDate = goal?.targetDate && Number.isFinite(new Date(goal.targetDate).getTime())
    ? FinanceCore.dateInputValue(goal.targetDate)
    : "";
  const sanitizeChecklist = (items = [], kind = "task") => (Array.isArray(items) ? items : []).slice(0, 40).map((item) => ({
    id: String(item?.id || createId()),
    title: String(item?.title || (kind === "milestone" ? "Etapa" : "Tarefa")).trim().slice(0, 120),
    ...(kind === "milestone" ? { targetValue: Math.max(0, Number(item?.targetValue) || 0) } : {}),
    completed: item?.completed === true,
    completedAt: item?.completedAt || null,
  })).filter((item) => item.title);
  return {
    id: String(goal?.id || createId()),
    title: String(goal?.title || "Nova meta").trim().slice(0, 120),
    description: String(goal?.description || "").trim().slice(0, 360),
    profileType: ["personal", "professional", "business"].includes(goal?.profileType) ? goal.profileType : "personal",
    metric,
    target: Math.max(0, Number(goal?.target) || 0),
    initialValue: Math.max(0, Number(goal?.initialValue) || 0),
    manualValue: Math.max(0, Number(goal?.manualValue) || 0),
    unit,
    startDate,
    targetDate,
    linked: goal?.linked === true,
    status,
    category: String(goal?.category || "").trim().slice(0, 80),
    milestones: sanitizeChecklist(goal?.milestones, "milestone"),
    tasks: sanitizeChecklist(goal?.tasks),
    createdAt: goal?.createdAt || now,
    updatedAt: goal?.updatedAt || now,
    completedAt: goal?.completedAt || null,
  };
}

function migrateState(raw) {
  if (!raw || typeof raw !== "object") return cloneDefaultState();
  const migrated = cloneDefaultState();
  migrated.transactions = Array.isArray(raw.transactions)
    ? raw.transactions.map(sanitizeTransaction).filter((transaction) => transaction.amount > 0)
    : [];
  migrated.budgets = raw.budgets && typeof raw.budgets === "object" ? raw.budgets : {};
  migrated.customCategories = raw.customCategories && typeof raw.customCategories === "object" ? raw.customCategories : {};
  migrated.recurring = Array.isArray(raw.recurring) ? raw.recurring.map((entry) => ({
    ...entry,
    id: entry.id || createId(),
    type: entry.type === "income" ? "income" : "expense",
    amount: Math.abs(Number(entry.amount) || 0),
    category: String(entry.category || "outros"),
    description: String(entry.description || "Recorrência").slice(0, 160),
    party: String(entry.party || "").slice(0, 120),
    paymentMethod: String(entry.paymentMethod || "").slice(0, 60),
    dueDay: Math.min(31, Math.max(1, Number(entry.dueDay) || 1)),
    frequency: entry.frequency === "weekly" ? "weekly" : "monthly",
    lastPostedMonth: entry.lastPostedMonth || null,
    lastPostedDate: entry.lastPostedDate || null,
    dueWeekday: (() => {
      const explicit = Number(entry.dueWeekday);
      if (Number.isInteger(explicit) && explicit >= 0 && explicit <= 6) return explicit;
      const created = new Date(entry.createdAt || Date.now());
      return Number.isNaN(created.getTime()) ? new Date().getDay() : created.getDay();
    })(),
  })).filter((entry) => entry.amount > 0) : [];
  migrated.obligations = Array.isArray(raw.obligations)
    ? raw.obligations.map(sanitizeObligation).filter((item) => item.amount > 0)
    : [];
  migrated.parties = Array.isArray(raw.parties)
    ? raw.parties.map(sanitizeParty).filter((item) => item.name)
    : [];
  migrated.sales = Array.isArray(raw.sales)
    ? raw.sales.map(sanitizeSale).filter((item) => item.items.length && item.total >= 0)
    : [];
  for (const sale of migrated.sales) {
    if (!sale.obligationId || sale.status === "cancelled") continue;
    const obligation = migrated.obligations.find((item) => item.id === sale.obligationId);
    if (!obligation) continue;
    sale.paidAmount = Math.min(sale.total, Math.max(0, Number(obligation.paidAmount) || 0));
    if (obligation.status === "cancelled") {
      sale.status = "cancelled";
      sale.paymentStatus = "cancelled";
    } else if (sale.paidAmount >= sale.total - 1e-9) {
      sale.paymentStatus = "paid";
    } else if (sale.paidAmount > 0) {
      sale.paymentStatus = "partial";
    } else {
      sale.paymentStatus = "pending";
    }
  }
  migrated.costCenters = Array.isArray(raw.costCenters) && raw.costCenters.length
    ? raw.costCenters.map((item) => ({ id: String(item?.id || createId()), name: String(item?.name || "Centro de custo").slice(0, 80), active: item?.active !== false }))
    : (typeof EnterpriseCore !== "undefined" ? deepClone(EnterpriseCore.DEFAULT_COST_CENTERS) : []);
  migrated.paymentMethods = Array.isArray(raw.paymentMethods) && raw.paymentMethods.length
    ? raw.paymentMethods.map((item) => String(item).slice(0, 60))
    : (typeof EnterpriseCore !== "undefined" ? [...EnterpriseCore.PAYMENT_METHODS] : []);
  migrated.products = Array.isArray(raw.products)
    ? raw.products.map(sanitizeProduct).filter((product) => product.name)
    : [];
  migrated.stockMovements = Array.isArray(raw.stockMovements)
    ? raw.stockMovements.map(sanitizeStockMovement).filter((movement) => movement.productId && movement.quantity >= 0)
    : [];
  migrated.recipes = Array.isArray(raw.recipes)
    ? raw.recipes.map(sanitizeRecipe).filter((recipe) => recipe.productId && recipe.ingredients.length)
    : [];
  migrated.productionBatches = Array.isArray(raw.productionBatches)
    ? raw.productionBatches.map(sanitizeProductionBatch).filter((batch) => batch.productId && batch.outputQuantity > 0)
    : [];
  migrated.goals = Array.isArray(raw.goals)
    ? raw.goals.map(sanitizeGoal).filter((goal) => goal.title && goal.target > 0)
    : [];
  migrated.auditLog = Array.isArray(raw.auditLog)
    ? raw.auditLog.slice(0, 120).map((item) => ({
      id: String(item?.id || createId()),
      actionId: String(item?.actionId || ""),
      kind: String(item?.kind || "action").slice(0, 60),
      label: String(item?.label || "Ação local").slice(0, 180),
      reversible: item?.reversible !== false,
      refs: item?.refs && typeof item.refs === "object" ? item.refs : {},
      before: item?.before && typeof item.before === "object" ? item.before : {},
      after: item?.after && typeof item.after === "object" ? item.after : {},
      createdAt: item?.createdAt || new Date().toISOString(),
      reversedAt: item?.reversedAt || null,
    }))
    : [];
  migrated.executedActions = raw.executedActions && typeof raw.executedActions === "object"
    ? Object.fromEntries(Object.entries(raw.executedActions).slice(-300))
    : {};
  migrated.memories = {
    partyCategories: raw.memories?.partyCategories && typeof raw.memories.partyCategories === "object"
      ? raw.memories.partyCategories
      : {},
    productAliases: raw.memories?.productAliases && typeof raw.memories.productAliases === "object"
      ? raw.memories.productAliases
      : {},
    unitDefaults: raw.memories?.unitDefaults && typeof raw.memories.unitDefaults === "object"
      ? raw.memories.unitDefaults
      : {},
    lastEntity: raw.memories?.lastEntity && typeof raw.memories.lastEntity === "object"
      ? raw.memories.lastEntity
      : null,
  };
  migrated.learning = typeof LocalLearningEngine !== "undefined"
    ? LocalLearningEngine.sanitizeLearning(raw.learning)
    : (raw.learning && typeof raw.learning === "object" ? raw.learning : null);
  migrated.temporalMemory = raw.temporalMemory && typeof raw.temporalMemory === "object" ? raw.temporalMemory : null;
  migrated.actionPlan = typeof LocalActionPlanner !== "undefined"
    ? LocalActionPlanner.sanitize(raw.actionPlan)
    : (raw.actionPlan && typeof raw.actionPlan === "object" ? raw.actionPlan : null);
  migrated.profile = { name: raw.profile?.name || null };
  const storedSpaceName = raw.company?.name === "Minha empresa" ? "Meu espaço" : raw.company?.name;
  migrated.company = {
    name: String(storedSpaceName || "Meu espaço").slice(0, 100),
    usageType: ["personal", "professional", "business"].includes(raw.company?.usageType) ? raw.company.usageType : "personal",
    segment: String(raw.company?.segment || "").slice(0, 100),
    initialBalance: Number(raw.company?.initialBalance) || 0,
    document: String(raw.company?.document || "").slice(0, 24),
  };
  migrated.agentSession = raw.agentSession || null;
  migrated.chatHistory = Array.isArray(raw.chatHistory)
    ? raw.chatHistory.slice(-CHAT_HISTORY_LIMIT).filter((message) => ["user", "assistant"].includes(message.role)).map((message) => ({
      role: message.role,
      text: String(message.text || "").slice(0, 4000),
      ts: message.ts || new Date().toISOString(),
      provider: message.provider || null,
    }))
    : [];
  migrated.ui = {
    onboardingCompleted: Boolean(raw.ui?.onboardingCompleted || raw.company?.name && !["Minha empresa", "Meu espaço"].includes(raw.company.name)),
    activeTab: ["dashboard", "finance", "goals", "sales", "stock", "production", "more", "parties", "reports", "agent", "settings"].includes(raw.ui?.activeTab) ? raw.ui.activeTab : "dashboard",
    theme: ["system", "light", "dark"].includes(raw.ui?.theme) ? raw.ui.theme : "system",
    legalAcceptedAt: raw.ui?.legalAcceptedAt || null,
    legalVersion: raw.ui?.legalVersion || null,
    lastBackupAt: raw.ui?.lastBackupAt || null,
    lastImportAt: raw.ui?.lastImportAt || null,
    backupReminderDays: [1, 7, 15, 30].includes(Number(raw.ui?.backupReminderDays)) ? Number(raw.ui.backupReminderDays) : 7,
    tutorialSeenVersion: raw.ui?.tutorialSeenVersion ? String(raw.ui.tutorialSeenVersion).slice(0, 20) : null,
    tutorialCompletedAt: raw.ui?.tutorialCompletedAt || null,
  };
  migrated.schemaVersion = FinanceCore.SCHEMA_VERSION;
  migrated.createdAt = raw.createdAt || new Date().toISOString();
  migrated.updatedAt = raw.updatedAt || new Date().toISOString();
  migrated.revision = Math.max(0, Number(raw.revision) || 0);
  return migrated;
}

function recordTimestamp(item) {
  const values = [item?.updatedAt, item?.cancelledAt, item?.reversedAt, item?.createdAt, item?.date].filter(Boolean).map((value) => new Date(value).getTime()).filter(Number.isFinite);
  return values.length ? Math.max(...values) : 0;
}

function mergeRecordArrays(remote = [], local = []) {
  const map = new Map();
  for (const item of [...remote, ...local]) {
    if (!item?.id) continue;
    const existing = map.get(item.id);
    if (!existing || recordTimestamp(item) >= recordTimestamp(existing)) map.set(item.id, deepClone(item));
  }
  return [...map.values()].sort((a, b) => recordTimestamp(b) - recordTimestamp(a));
}

function mergeStateForConflict(remoteRaw, localRaw) {
  const remote = migrateState(remoteRaw);
  const local = migrateState(localRaw);
  const merged = { ...remote, ...local };
  const collections = ["transactions", "recurring", "obligations", "parties", "sales", "products", "stockMovements", "recipes", "productionBatches", "goals", "auditLog"];
  for (const key of collections) merged[key] = mergeRecordArrays(remote[key], local[key]);
  merged.budgets = { ...(remote.budgets || {}), ...(local.budgets || {}) };
  merged.customCategories = { ...(remote.customCategories || {}), ...(local.customCategories || {}) };
  merged.executedActions = { ...(remote.executedActions || {}), ...(local.executedActions || {}) };
  merged.memories = {
    ...(remote.memories || {}), ...(local.memories || {}),
    partyCategories: { ...(remote.memories?.partyCategories || {}), ...(local.memories?.partyCategories || {}) },
    productAliases: { ...(remote.memories?.productAliases || {}), ...(local.memories?.productAliases || {}) },
    unitDefaults: { ...(remote.memories?.unitDefaults || {}), ...(local.memories?.unitDefaults || {}) },
  };
  merged.revision = Math.max(Number(remote.revision) || 0, Number(local.revision) || 0) + 1;
  merged.updatedAt = new Date().toISOString();
  return merged;
}

function emitStateUpdate(revision) {
  stateChannel?.postMessage({ source: TAB_ID, revision, updatedAt: new Date().toISOString() });
}

if (stateChannel) {
  stateChannel.addEventListener("message", (event) => {
    if (!event.data || event.data.source === TAB_ID) return;
    globalThis.dispatchEvent?.(new CustomEvent("fluxo-external-update", { detail: event.data }));
  });
}

const Store = {
  async load() {
    const stored = await MobileKV.get(STORAGE_KEY);
    const raw = globalThis.LocalAuth?.revealPayload ? await globalThis.LocalAuth.revealPayload(stored) : stored;
    const state = migrateState(raw);
    const needsEncryption = Boolean(globalThis.LocalAuth?.protectPayload) && !globalThis.LocalAuth.isEncryptedEnvelope?.(stored);
    if (!raw || raw.schemaVersion !== FinanceCore.SCHEMA_VERSION || needsEncryption) await this.save(state);
    state._baseRevision = Number(state.revision) || 0;
    return state;
  },

  async save(state) {
    state.schemaVersion = FinanceCore.SCHEMA_VERSION;
    state.updatedAt = new Date().toISOString();
    if (typeof LocalTemporalMemory !== "undefined") LocalTemporalMemory.captureSnapshot(state, "save");
    const localSnapshot = deepClone(state);
    delete localSnapshot._baseRevision;
    const expectedRevision = Number(state._baseRevision ?? state.revision) || 0;
    const currentStored = await MobileKV.get(STORAGE_KEY);
    const currentRaw = globalThis.LocalAuth?.revealPayload ? await globalThis.LocalAuth.revealPayload(currentStored) : currentStored;
    let persisted;
    if (!currentRaw) {
      localSnapshot.revision = 1;
      persisted = localSnapshot;
    } else {
      const currentRevision = Number(currentRaw.revision) || 0;
      persisted = currentRevision !== expectedRevision
        ? mergeStateForConflict(currentRaw, localSnapshot)
        : { ...localSnapshot, revision: currentRevision + 1 };
    }
    const protectedValue = globalThis.LocalAuth?.protectPayload
      ? await globalThis.LocalAuth.protectPayload(persisted)
      : persisted;
    await MobileKV.set(STORAGE_KEY, protectedValue);
    const migrated = migrateState(persisted);
    Object.keys(state).forEach((key) => { if (key !== "_baseRevision") delete state[key]; });
    Object.assign(state, migrated, { _baseRevision: migrated.revision });
    emitStateUpdate(migrated.revision);
    return state;
  },

  async addTransaction(state, transaction) {
    const sanitized = sanitizeTransaction({
      ...transaction,
      id: transaction.id || createId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    if (!sanitized.amount || sanitized.amount <= 0) throw new Error("INVALID_AMOUNT");
    state.transactions.unshift(sanitized);
    if (typeof LocalLearningEngine !== "undefined") LocalLearningEngine.observeTransaction(state, sanitized, { confirmed: true });
    if (typeof LocalTemporalMemory !== "undefined") LocalTemporalMemory.observeAction(state, sanitized.type === "income" ? "CREATE_INCOME" : "CREATE_EXPENSE", { amount: sanitized.amount, category: sanitized.category });
    await this.save(state);
    return sanitized;
  },

  async updateTransaction(state, id, patch) {
    const index = state.transactions.findIndex((transaction) => transaction.id === id);
    if (index < 0) return null;
    const previous = { ...state.transactions[index] };
    state.transactions[index] = sanitizeTransaction({ ...state.transactions[index], ...patch, id, updatedAt: new Date().toISOString() });
    if (typeof LocalLearningEngine !== "undefined") {
      const next = state.transactions[index];
      if (previous.category !== next.category && previous.party) LocalLearningEngine.recordCorrection(state, {
        label: `Categoria corrigida para ${next.party}`,
        bucket: "partyCategories",
        key: `${next.type}:${next.party}`,
        previous: previous.category,
        next: next.category,
      });
      LocalLearningEngine.observeTransaction(state, next, { confirmed: true });
    }
    await this.save(state);
    return state.transactions[index];
  },

  async removeTransaction(state, id) {
    const index = state.transactions.findIndex((transaction) => transaction.id === id);
    if (index < 0) return null;
    const [removed] = state.transactions.splice(index, 1);
    await this.save(state);
    return removed;
  },

  async removeLast(state) {
    const removed = state.transactions.shift() || null;
    await this.save(state);
    return removed;
  },

  async updateLast(state, patch) {
    if (!state.transactions.length) return null;
    return this.updateTransaction(state, state.transactions[0].id, patch);
  },

  async removeMostRecentByCategory(state, category) {
    const found = state.transactions.find((transaction) => transaction.category === category);
    return found ? this.removeTransaction(state, found.id) : null;
  },

  async setBudget(state, category, amount) {
    state.budgets[category] = Math.abs(Number(amount) || 0);
    await this.save(state);
  },

  async removeBudget(state, category) {
    delete state.budgets[category];
    await this.save(state);
  },

  async addCustomCategory(state, key, label, keywords = []) {
    const safeKey = FinanceCore.normalize(key).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `categoria_${Date.now()}`;
    state.customCategories[safeKey] = {
      label: String(label || key).slice(0, 60),
      keywords: keywords.map((item) => String(item).slice(0, 40)).slice(0, 20),
    };
    await this.save(state);
    return safeKey;
  },


  async rememberPartyCategory(state, party, type, category) {
    const key = FinanceCore.normalize(party);
    if (!key || !category) return;
    state.memories = state.memories || { partyCategories: {} };
    state.memories.partyCategories = state.memories.partyCategories || {};
    state.memories.partyCategories[`${type}:${key}`] = category;
    await this.save(state);
  },

  suggestedCategoryForParty(state, party, type) {
    if (typeof LocalLearningEngine !== "undefined") {
      const learned = LocalLearningEngine.suggestedCategory(state, party, type);
      if (learned?.value) return learned.value;
    }
    const key = FinanceCore.normalize(party);
    return key ? state.memories?.partyCategories?.[`${type}:${key}`] || null : null;
  },


  async upsertProduct(state, product) {
    state.products = Array.isArray(state.products) ? state.products : [];
    const incoming = sanitizeProduct(product);
    if (!incoming.name) throw new Error("INVALID_PRODUCT");
    const nameKey = FinanceCore.normalize(incoming.name);
    const skuKey = FinanceCore.normalize(incoming.sku);
    const byId = product?.id ? state.products.find((item) => item.id === product.id) : null;
    const duplicateName = state.products.find((item) => item.active !== false && item.id !== byId?.id && FinanceCore.normalize(item.name) === nameKey);
    const duplicateSku = skuKey ? state.products.find((item) => item.active !== false && item.id !== byId?.id && FinanceCore.normalize(item.sku) === skuKey) : null;
    const barcodeKey = FinanceCore.normalize(incoming.barcode);
    const duplicateBarcode = barcodeKey ? state.products.find((item) => item.active !== false && item.id !== byId?.id && FinanceCore.normalize(item.barcode) === barcodeKey) : null;
    if (duplicateName) throw new Error("DUPLICATE_PRODUCT_NAME");
    if (duplicateSku) throw new Error("DUPLICATE_PRODUCT_SKU");
    if (duplicateBarcode) throw new Error("DUPLICATE_PRODUCT_BARCODE");
    if (byId) {
      const preservedCreatedAt = byId.createdAt;
      const has = (key) => Object.prototype.hasOwnProperty.call(product || {}, key);
      if (!has("trackStock")) incoming.trackStock = byId.trackStock === true;
      if (!has("stockQuantity")) incoming.stockQuantity = Number(byId.stockQuantity || 0);
      if (!has("minStock")) incoming.minStock = Number(byId.minStock || 0);
      if (!has("costPrice")) incoming.costPrice = Number(byId.costPrice || 0);
      if (!has("unitPrice")) incoming.unitPrice = Number(byId.unitPrice || 0);
      if (!has("sku")) incoming.sku = byId.sku || "";
      for (const key of ["barcode", "kind", "location", "supplierId", "leadTimeDays", "safetyStock", "reorderPoint", "shelfLifeDays"]) {
        if (!has(key)) incoming[key] = byId[key] ?? incoming[key];
      }
      const hasHistory = (state.stockMovements || []).some((movement) => movement.productId === byId.id);
      const usedInRecipe = (state.recipes || []).some((recipe) => recipe.productId === byId.id || (recipe.ingredients || []).some((ingredient) => ingredient.productId === byId.id));
      if (has("unit") && incoming.unit !== byId.unit && (hasHistory || usedInRecipe)) throw new Error("PRODUCT_UNIT_LOCKED");
      if (has("kind") && incoming.kind !== byId.kind) {
        const role = (kind) => ["raw_material", "packaging"].includes(kind) ? "input" : ["finished", "resale"].includes(kind) ? "product" : "service";
        if (role(incoming.kind) !== role(byId.kind) && (hasHistory || usedInRecipe)) throw new Error("PRODUCT_ROLE_LOCKED");
      }
      Object.assign(byId, incoming, { id: byId.id, createdAt: preservedCreatedAt, updatedAt: new Date().toISOString() });
      if (typeof LocalLearningEngine !== "undefined") LocalLearningEngine.observeProduct(state, byId, { confirmed: true });
      await this.save(state);
      return byId;
    }
    state.products.unshift(incoming);
    if (typeof LocalLearningEngine !== "undefined") LocalLearningEngine.observeProduct(state, incoming, { confirmed: true });
    await this.save(state);
    return incoming;
  },

  findProduct(state, query) {
    const raw = String(query || "").trim();
    const value = FinanceCore.normalize(raw);
    if (!value) return null;
    const products = (state.products || []).filter((product) => product.active !== false);
    const exact = products.find((product) => product.id === raw || FinanceCore.normalize(product.name) === value || (product.sku && FinanceCore.normalize(product.sku) === value));
    if (exact) return exact;
    const matches = products.filter((product) => {
      const name = FinanceCore.normalize(product.name);
      return name.includes(value) || value.includes(name);
    });
    if (matches.length > 1) {
      const error = new Error("AMBIGUOUS_PRODUCT");
      error.matches = matches.map((item) => ({ id: item.id, name: item.name }));
      throw error;
    }
    return matches[0] || null;
  },

  async removeProduct(state, query) {
    const found = this.findProduct(state, query);
    if (!found) return null;
    found.active = false;
    found.updatedAt = new Date().toISOString();
    await this.save(state);
    return found;
  },

  async addStockMovement(state, movement) {
    state.stockMovements = Array.isArray(state.stockMovements) ? state.stockMovements : [];
    const product = this.findProduct(state, movement.productId || movement.product || movement.productName);
    if (!product) throw new Error("PRODUCT_NOT_FOUND");
    const type = ["in", "out", "adjustment"].includes(movement.type) ? movement.type : "adjustment";
    const previousQuantity = Math.max(0, Number(product.stockQuantity) || 0);
    const requested = Number(movement.quantity);
    if (!Number.isFinite(requested) || requested < 0) throw new Error("INVALID_QUANTITY");
    let newQuantity = previousQuantity;
    if (type === "in") newQuantity = previousQuantity + requested;
    if (type === "out") {
      if (requested > previousQuantity + 1e-9) {
        const error = new Error("INSUFFICIENT_STOCK"); error.available = previousQuantity; throw error;
      }
      newQuantity = previousQuantity - requested;
    }
    if (type === "adjustment") newQuantity = requested;
    const actualQuantity = type === "adjustment" ? Math.abs(newQuantity - previousQuantity) : requested;
    if (actualQuantity <= 1e-9) throw new Error("NO_STOCK_CHANGE");
    const incomingCost = Number(movement.unitCost);
    if (type === "in" && Number.isFinite(incomingCost) && incomingCost > 0) {
      const totalQuantity = previousQuantity + requested;
      product.costPrice = totalQuantity > 0 ? ((previousQuantity * Number(product.costPrice || 0)) + (requested * incomingCost)) / totalQuantity : incomingCost;
    } else if (type === "adjustment" && Number.isFinite(incomingCost) && incomingCost >= 0) {
      product.costPrice = incomingCost;
    }
    product.stockQuantity = newQuantity;
    product.updatedAt = new Date().toISOString();
    const sanitized = sanitizeStockMovement({
      ...movement, id: movement.id || createId(), productId: product.id, productName: product.name,
      type, quantity: actualQuantity, previousQuantity, newQuantity,
      unitCost: Number.isFinite(incomingCost) && incomingCost >= 0 ? incomingCost : product.costPrice,
      date: movement.date || new Date().toISOString(), createdAt: new Date().toISOString(),
    });
    state.stockMovements.unshift(sanitized);
    state.stockMovements = state.stockMovements.slice(0, 2000);
    if (typeof LocalLearningEngine !== "undefined") LocalLearningEngine.observeStockMovement(state, sanitized, product);
    if (typeof LocalTemporalMemory !== "undefined") LocalTemporalMemory.observeAction(state, `STOCK_${type.toUpperCase()}`, { productId: product.id, quantity: sanitized.quantity, reason: sanitized.reason });
    await this.save(state);
    return { movement: sanitized, product };
  },

  async removeStockMovement(state, id) {
    const movement = (state.stockMovements || []).find((entry) => entry.id === id);
    if (!movement) return null;
    if (movement.reversedAt || movement.isReversal) throw new Error("MOVEMENT_ALREADY_REVERSED");
    const product = this.findProduct(state, movement.productId);
    if (!product) throw new Error("PRODUCT_NOT_FOUND");
    const delta = Number(movement.newQuantity || 0) - Number(movement.previousQuantity || 0);
    const current = Number(product.stockQuantity || 0);
    const reversedQuantity = current - delta;
    if (reversedQuantity < -1e-9) throw new Error("MOVEMENT_REVERSAL_INSUFFICIENT_STOCK");
    const now = new Date().toISOString();
    const reversal = sanitizeStockMovement({
      id: createId(), productId: product.id, productName: product.name,
      type: delta >= 0 ? "out" : "in", quantity: Math.abs(delta),
      previousQuantity: current, newQuantity: Math.max(0, reversedQuantity), unitCost: movement.unitCost,
      note: `Estorno: ${movement.note || movement.reason || "movimentação de estoque"}`,
      source: movement.source, reason: "reversal", reversalOf: movement.id, isReversal: true,
      relatedTransactionId: movement.relatedTransactionId, relatedProductionId: movement.relatedProductionId,
      date: now, createdAt: now,
    });
    product.stockQuantity = reversal.newQuantity;
    product.updatedAt = now;
    movement.reversedAt = now;
    state.stockMovements.unshift(reversal);
    await this.save(state);
    return movement;
  },


  findRecipe(state, query) {
    const raw = String(query || "").trim();
    const value = FinanceCore.normalize(raw);
    if (!value) return null;
    return (state.recipes || []).find((recipe) => {
      const product = this.findProduct(state, recipe.productId);
      const name = FinanceCore.normalize(recipe.productName || product?.name || "");
      return recipe.active !== false && (recipe.id === raw || recipe.productId === raw || name === value || name.includes(value) || value.includes(name));
    }) || null;
  },

  async upsertRecipe(state, recipe) {
    state.recipes = Array.isArray(state.recipes) ? state.recipes : [];
    const outputProduct = this.findProduct(state, recipe.productId || recipe.product || recipe.productName);
    if (!outputProduct) throw new Error("PRODUCT_NOT_FOUND");
    const ingredients = [];
    for (const raw of recipe.ingredients || []) {
      const product = this.findProduct(state, raw.productId || raw.product || raw.productName);
      if (!product) throw new Error("INGREDIENT_NOT_FOUND");
      if (product.id === outputProduct.id) throw new Error("RECIPE_SELF_REFERENCE");
      const quantity = Math.max(0, Number(raw.quantity) || 0);
      if (!quantity) continue;
      const unit = FinanceCore.normalizeUnit(raw.unit || product.unit);
      const converted = FinanceCore.convertQuantity(quantity, unit, product.unit);
      if (converted == null) {
        const error = new Error("UNIT_MISMATCH");
        error.product = product.name;
        error.fromUnit = unit;
        error.toUnit = product.unit;
        throw error;
      }
      const existingIngredient = ingredients.find((item) => item.productId === product.id);
      if (existingIngredient) {
        const convertedToExisting = FinanceCore.convertQuantity(quantity, unit, existingIngredient.unit);
        if (convertedToExisting == null) throw new Error("UNIT_MISMATCH");
        existingIngredient.quantity += convertedToExisting;
      } else {
        ingredients.push({ productId: product.id, productName: product.name, quantity, unit });
      }
    }
    if (!ingredients.length) throw new Error("RECIPE_WITHOUT_INGREDIENTS");
    const recipeGraph = new Map();
    for (const currentRecipe of state.recipes || []) {
      if (currentRecipe.active === false) continue;
      recipeGraph.set(currentRecipe.productId, (currentRecipe.ingredients || []).map((item) => item.productId));
    }
    recipeGraph.set(outputProduct.id, ingredients.map((item) => item.productId));
    const reaches = (start, target, visiting = new Set()) => {
      if (start === target) return true;
      if (visiting.has(start)) return false;
      visiting.add(start);
      return (recipeGraph.get(start) || []).some((next) => reaches(next, target, visiting));
    };
    if (ingredients.some((item) => reaches(item.productId, outputProduct.id))) throw new Error("RECIPE_CYCLE");

    const incoming = sanitizeRecipe({
      ...recipe,
      productId: outputProduct.id,
      productName: outputProduct.name,
      yieldUnit: outputProduct.unit,
      ingredients,
    });
    const existing = state.recipes.find((item) => item.id === incoming.id || item.productId === outputProduct.id);
    if (existing) {
      const createdAt = existing.createdAt;
      const changed = JSON.stringify(existing.ingredients) !== JSON.stringify(incoming.ingredients)
        || Number(existing.yieldQuantity) !== Number(incoming.yieldQuantity)
        || Number(existing.wastePercent) !== Number(incoming.wastePercent)
        || Number(existing.laborCost || 0) !== Number(incoming.laborCost || 0)
        || Number(existing.overheadCost || 0) !== Number(incoming.overheadCost || 0);
      Object.assign(existing, incoming, { id: existing.id, version: changed ? Number(existing.version || 1) + 1 : Number(existing.version || 1), createdAt, updatedAt: new Date().toISOString() });
      await this.save(state);
      return existing;
    }
    state.recipes.unshift(incoming);
    await this.save(state);
    return incoming;
  },

  async removeRecipe(state, query) {
    const recipe = this.findRecipe(state, query);
    if (!recipe) return null;
    recipe.active = false;
    recipe.updatedAt = new Date().toISOString();
    await this.save(state);
    return recipe;
  },

  productionRequirements(state, recipeOrQuery, outputQuantity) {
    const recipe = typeof recipeOrQuery === "object" ? recipeOrQuery : this.findRecipe(state, recipeOrQuery);
    if (!recipe) throw new Error("RECIPE_NOT_FOUND");
    const output = this.findProduct(state, recipe.productId);
    if (!output) throw new Error("PRODUCT_NOT_FOUND");
    const quantity = Number(outputQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("INVALID_PRODUCTION_QUANTITY");
    const multiplier = quantity / Math.max(0.000001, Number(recipe.yieldQuantity) || 1);
    const wasteFactor = 1 + Math.max(0, Number(recipe.wastePercent) || 0) / 100;
    const grouped = new Map();
    for (const ingredient of recipe.ingredients || []) {
      const product = this.findProduct(state, ingredient.productId);
      if (!product) { const error = new Error("INGREDIENT_NOT_FOUND"); error.product = ingredient.productName; throw error; }
      const recipeQuantity = Number(ingredient.quantity || 0) * multiplier * wasteFactor;
      const stockQuantity = FinanceCore.convertQuantity(recipeQuantity, ingredient.unit, product.unit);
      if (stockQuantity == null) { const error = new Error("UNIT_MISMATCH"); error.product = product.name; throw error; }
      const current = grouped.get(product.id) || {
        productId: product.id, productName: product.name, quantity: 0, unit: product.unit,
        displayQuantity: 0, displayUnit: product.unit, available: Math.max(0, Number(product.stockQuantity) || 0),
        unitCost: Math.max(0, Number(product.costPrice) || 0), totalCost: 0,
      };
      current.quantity += stockQuantity;
      current.displayQuantity = current.quantity;
      current.totalCost = current.quantity * current.unitCost;
      grouped.set(product.id, current);
    }
    const ingredients = [...grouped.values()];
    return {
      recipe, output, outputQuantity: quantity, outputUnit: output.unit, multiplier, ingredients,
      shortages: ingredients.filter((item) => item.quantity > item.available + 1e-9),
      ingredientCost: ingredients.reduce((sum, item) => sum + item.totalCost, 0),
      laborCost: Math.max(0, Number(recipe.laborCost || 0)) * multiplier,
      overheadCost: Math.max(0, Number(recipe.overheadCost || 0)) * multiplier,
      totalCost: ingredients.reduce((sum, item) => sum + item.totalCost, 0)
        + Math.max(0, Number(recipe.laborCost || 0)) * multiplier
        + Math.max(0, Number(recipe.overheadCost || 0)) * multiplier,
    };
  },

  async executeProduction(state, payload) {
    state.productionBatches = Array.isArray(state.productionBatches) ? state.productionBatches : [];
    state.stockMovements = Array.isArray(state.stockMovements) ? state.stockMovements : [];
    const requirements = this.productionRequirements(state, payload.recipeId || payload.product || payload.productId, payload.outputQuantity);
    if (requirements.shortages.length) {
      const error = new Error("INSUFFICIENT_INGREDIENTS");
      error.shortages = requirements.shortages;
      throw error;
    }
    const productionId = createId();
    const date = payload.date || new Date().toISOString();
    const createdAt = new Date().toISOString();
    const movementRecords = [];
    for (const item of requirements.ingredients) {
      const product = this.findProduct(state, item.productId);
      const previousQuantity = Number(product.stockQuantity || 0);
      const newQuantity = Math.max(0, previousQuantity - item.quantity);
      product.stockQuantity = newQuantity;
      product.updatedAt = createdAt;
      const movement = sanitizeStockMovement({
        id: createId(),
        productId: product.id,
        productName: product.name,
        type: "out",
        quantity: item.quantity,
        previousQuantity,
        newQuantity,
        unitCost: product.costPrice,
        note: `Consumo na produção de ${requirements.output.name}`,
        source: "production",
        reason: "production-consumption",
        relatedProductionId: productionId,
        date,
        createdAt,
      });
      state.stockMovements.unshift(movement);
      movementRecords.push(movement);
    }
    const output = requirements.output;
    const previousOutput = Number(output.stockQuantity || 0);
    const newOutput = previousOutput + requirements.outputQuantity;
    output.stockQuantity = newOutput;
    output.trackStock = true;
    const unitCost = requirements.outputQuantity > 0 ? requirements.totalCost / requirements.outputQuantity : 0;
    if (unitCost > 0) output.costPrice = newOutput > 0
      ? ((previousOutput * Number(output.costPrice || 0)) + (requirements.outputQuantity * unitCost)) / newOutput
      : unitCost;
    output.updatedAt = createdAt;
    const outputMovement = sanitizeStockMovement({
      id: createId(),
      productId: output.id,
      productName: output.name,
      type: "in",
      quantity: requirements.outputQuantity,
      previousQuantity: previousOutput,
      newQuantity: newOutput,
      unitCost,
      note: payload.note || `Produção de ${output.name}`,
      source: "production",
      reason: "production-output",
      lotNumber: payload.lotNumber,
      expiryDate: payload.expiryDate,
      relatedProductionId: productionId,
      date,
      createdAt,
    });
    state.stockMovements.unshift(outputMovement);
    movementRecords.push(outputMovement);
    const batch = sanitizeProductionBatch({
      id: productionId,
      recipeId: requirements.recipe.id,
      productId: output.id,
      productName: output.name,
      outputQuantity: requirements.outputQuantity,
      outputUnit: output.unit,
      multiplier: requirements.multiplier,
      ingredients: requirements.ingredients,
      ingredientCost: requirements.ingredientCost,
      laborCost: requirements.laborCost,
      overheadCost: requirements.overheadCost,
      totalCost: requirements.totalCost,
      lotNumber: payload.lotNumber,
      expiryDate: payload.expiryDate,
      unitCost,
      note: payload.note,
      source: payload.source || "manual",
      date,
      createdAt,
    });
    state.productionBatches.unshift(batch);
    state.productionBatches = state.productionBatches.slice(0, 500);
    state.stockMovements = state.stockMovements.slice(0, 2000);
    if (typeof LocalLearningEngine !== "undefined") LocalLearningEngine.observeProduction(state, batch);
    if (typeof LocalTemporalMemory !== "undefined") LocalTemporalMemory.observeAction(state, "PRODUCE_PRODUCT", { productId: output.id, quantity: batch.outputQuantity, totalCost: batch.totalCost });
    await this.save(state);
    return { batch, requirements, movements: movementRecords, output };
  },

  async addRecurring(state, entry) {
    const recurring = {
      id: createId(),
      type: entry.type === "income" ? "income" : "expense",
      amount: Math.abs(Number(entry.amount) || 0),
      category: entry.category || "outros",
      description: String(entry.description || "Recorrência").slice(0, 160),
      party: String(entry.party || "").slice(0, 120),
      paymentMethod: String(entry.paymentMethod || "").slice(0, 60),
      dueDay: Math.min(31, Math.max(1, Number(entry.dueDay) || 1)),
      frequency: entry.frequency === "weekly" ? "weekly" : "monthly",
      lastPostedMonth: null,
      lastPostedDate: null,
      createdAt: new Date().toISOString(),
      dueWeekday: (() => {
        const explicit = Number(entry.dueWeekday);
        return Number.isInteger(explicit) && explicit >= 0 && explicit <= 6 ? explicit : new Date().getDay();
      })(),
    };
    state.recurring.push(recurring);
    await this.save(state);
    return recurring;
  },

  async removeRecurring(state, id) {
    state.recurring = state.recurring.filter((entry) => entry.id !== id);
    await this.save(state);
  },

  async setName(state, name) {
    state.profile.name = String(name || "").trim().slice(0, 60) || null;
    await this.save(state);
  },

  async setCompany(state, company) {
    state.company = {
      name: String(company.name || "Meu espaço").trim().slice(0, 100),
      usageType: ["personal", "professional", "business"].includes(company.usageType) ? company.usageType : (state.company?.usageType || "personal"),
      segment: String(company.segment || "").trim().slice(0, 100),
      initialBalance: Number(company.initialBalance) || 0,
      document: String(company.document || "").trim().slice(0, 24),
    };
    await this.save(state);
    return state.company;
  },

  async setUi(state, patch) {
    state.ui = { ...state.ui, ...patch };
    await this.save(state);
  },

  async setAgentSession(state, session) {
    state.agentSession = session ? { ...session, updatedAt: new Date().toISOString() } : null;
    await this.save(state);
  },

  async addChatMessage(state, role, text, provider = null) {
    state.chatHistory.push({ role, text: String(text).slice(0, 4000), ts: new Date().toISOString(), provider });
    state.chatHistory = state.chatHistory.slice(-CHAT_HISTORY_LIMIT);
    await this.save(state);
  },

  async clearChat(state) {
    state.chatHistory = [];
    state.agentSession = null;
    await this.save(state);
  },

  async addGoal(state, payload) {
    state.goals = Array.isArray(state.goals) ? state.goals : [];
    const goal = sanitizeGoal({
      ...payload,
      id: payload?.id || createId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    if (!goal.title || !(goal.target > 0)) throw new Error("INVALID_GOAL");
    state.goals.unshift(goal);
    await this.save(state);
    return goal;
  },

  async updateGoal(state, id, patch) {
    state.goals = Array.isArray(state.goals) ? state.goals : [];
    const index = state.goals.findIndex((goal) => goal.id === id);
    if (index < 0) return null;
    const previous = state.goals[index];
    const updated = sanitizeGoal({ ...previous, ...patch, id, createdAt: previous.createdAt, updatedAt: new Date().toISOString() });
    if (!updated.title || !(updated.target > 0)) throw new Error("INVALID_GOAL");
    state.goals[index] = updated;
    await this.save(state);
    return updated;
  },

  async removeGoal(state, id) {
    state.goals = Array.isArray(state.goals) ? state.goals : [];
    const index = state.goals.findIndex((goal) => goal.id === id);
    if (index < 0) return null;
    const [removed] = state.goals.splice(index, 1);
    await this.save(state);
    return removed;
  },

  async toggleGoalTask(state, goalId, taskId) {
    const goal = (state.goals || []).find((item) => item.id === goalId);
    const task = goal?.tasks?.find((item) => item.id === taskId);
    if (!goal || !task) return null;
    task.completed = !task.completed;
    task.completedAt = task.completed ? new Date().toISOString() : null;
    goal.updatedAt = new Date().toISOString();
    await this.save(state);
    return task;
  },

  async toggleGoalMilestone(state, goalId, milestoneId) {
    const goal = (state.goals || []).find((item) => item.id === goalId);
    const milestone = goal?.milestones?.find((item) => item.id === milestoneId);
    if (!goal || !milestone) return null;
    milestone.completed = !milestone.completed;
    milestone.completedAt = milestone.completed ? new Date().toISOString() : null;
    goal.updatedAt = new Date().toISOString();
    await this.save(state);
    return milestone;
  },

  async exportBackup(state) {
    return JSON.stringify({
      product: globalThis.ProductConfig?.name || "Vértice",
      appVersion: globalThis.ProductConfig?.version || "4.0.0",
      platform: globalThis.FluxoNativeApp?.platform || "web-pwa",
      exportedAt: new Date().toISOString(),
      schemaVersion: FinanceCore.SCHEMA_VERSION,
      state,
    }, null, 2);
  },

  validateBackupState(rawState) {
    if (!rawState || typeof rawState !== "object" || Array.isArray(rawState)) throw new Error("INVALID_BACKUP");
    const arrays = ["transactions", "recurring", "obligations", "parties", "sales", "costCenters", "paymentMethods", "products", "stockMovements", "recipes", "productionBatches", "goals", "auditLog", "chatHistory"];
    for (const key of arrays) if (key in rawState && !Array.isArray(rawState[key])) throw new Error(`INVALID_BACKUP_${key.toUpperCase()}`);
    const objects = ["budgets", "customCategories", "executedActions", "memories", "company", "profile", "ui"];
    for (const key of objects) if (key in rawState && (!rawState[key] || typeof rawState[key] !== "object" || Array.isArray(rawState[key]))) throw new Error(`INVALID_BACKUP_${key.toUpperCase()}`);
    if (!Array.isArray(rawState.transactions)) throw new Error("INVALID_BACKUP_TRANSACTIONS");
    for (const product of rawState.products || []) if (!product || typeof product !== "object" || !String(product.name || "").trim()) throw new Error("INVALID_BACKUP_PRODUCT");
    for (const transaction of rawState.transactions || []) if (!transaction || typeof transaction !== "object" || !["income", "expense"].includes(transaction.type) || !(Number(transaction.amount) > 0)) throw new Error("INVALID_BACKUP_TRANSACTION");
    return true;
  },

  async importBackup(payload) {
    let parsed;
    try { parsed = typeof payload === "string" ? JSON.parse(payload) : payload; }
    catch (_) { throw new Error("INVALID_BACKUP"); }
    const rawState = parsed?.state || parsed;
    this.validateBackupState(rawState);
    const current = await this.load();
    const preImportSnapshot = { savedAt: new Date().toISOString(), state: current };
    const protectedSnapshot = globalThis.LocalAuth?.protectPayload
      ? await globalThis.LocalAuth.protectPayload(preImportSnapshot)
      : preImportSnapshot;
    await MobileKV.set(`${STORAGE_KEY}_pre_import`, protectedSnapshot);
    const migrated = migrateState(rawState);
    migrated._baseRevision = current.revision;
    await this.save(migrated);
    return migrated;
  },

  async restorePreImportBackup() {
    const storedSnapshot = await MobileKV.get(`${STORAGE_KEY}_pre_import`);
    const snapshot = globalThis.LocalAuth?.revealPayload
      ? await globalThis.LocalAuth.revealPayload(storedSnapshot)
      : storedSnapshot;
    if (!snapshot?.state) throw new Error("PRE_IMPORT_BACKUP_NOT_FOUND");
    this.validateBackupState(snapshot.state);
    const current = await this.load();
    const restored = migrateState(snapshot.state);
    restored._baseRevision = current.revision;
    await this.save(restored);
    return restored;
  },

  async clearAll({ preserveCompany = false } = {}) {
    const current = await this.load();
    const fresh = cloneDefaultState();
    if (preserveCompany) {
      fresh.company = current.company;
      fresh.profile = current.profile;
      fresh.ui = { ...fresh.ui, ...current.ui, lastBackupAt: null, lastImportAt: null };
    }
    fresh._baseRevision = current.revision;
    await this.save(fresh);
    return fresh;
  },
};
