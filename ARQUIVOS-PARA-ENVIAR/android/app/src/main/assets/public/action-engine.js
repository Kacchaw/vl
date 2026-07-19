/**
 * Vértice Action Engine
 * Coordena ações locais, validações, idempotência, auditoria e reversões.
 */
const LocalActionEngine = (() => {
  const MAX_AUDIT = 120;
  const MAX_ACTION_IDS = 300;

  function clone(value) {
    if (globalThis.structuredClone) return globalThis.structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function ensureState(state) {
    state.auditLog = Array.isArray(state.auditLog) ? state.auditLog : [];
    state.executedActions = state.executedActions && typeof state.executedActions === "object" ? state.executedActions : {};
    state.memories = state.memories && typeof state.memories === "object" ? state.memories : {};
    state.memories.partyCategories = state.memories.partyCategories || {};
    state.memories.productAliases = state.memories.productAliases || {};
    state.memories.unitDefaults = state.memories.unitDefaults || {};
    state.memories.lastEntity = state.memories.lastEntity || null;
    if (typeof LocalLearningEngine !== "undefined") LocalLearningEngine.ensureState(state);
    return state;
  }

  function actionId(prefix = "action") {
    if (globalThis.crypto?.randomUUID) return `${prefix}_${globalThis.crypto.randomUUID()}`;
    return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  }

  function snapshotState(state) {
    return clone({
      transactions: state.transactions,
      products: state.products,
      stockMovements: state.stockMovements,
      recipes: state.recipes,
      productionBatches: state.productionBatches,
      auditLog: state.auditLog,
      executedActions: state.executedActions,
      memories: state.memories,
      learning: state.learning,
    });
  }

  function restoreSnapshot(state, snapshot) {
    for (const key of Object.keys(snapshot)) state[key] = clone(snapshot[key]);
  }

  async function atomic(state, operation) {
    ensureState(state);
    const before = snapshotState(state);
    try {
      return await operation();
    } catch (error) {
      restoreSnapshot(state, before);
      await Store.save(state);
      throw error;
    }
  }

  function wasExecuted(state, id) {
    ensureState(state);
    return Boolean(id && state.executedActions[id]);
  }

  async function markExecuted(state, id, result = {}) {
    if (!id) return;
    ensureState(state);
    state.executedActions[id] = { executedAt: new Date().toISOString(), result: clone(result) };
    const entries = Object.entries(state.executedActions).sort((a, b) => new Date(b[1].executedAt) - new Date(a[1].executedAt)).slice(0, MAX_ACTION_IDS);
    state.executedActions = Object.fromEntries(entries);
    await Store.save(state);
  }

  async function audit(state, event) {
    ensureState(state);
    const entry = {
      id: event.id || actionId("audit"),
      actionId: event.actionId || "",
      kind: String(event.kind || "action"),
      label: String(event.label || "Ação local").slice(0, 180),
      reversible: event.reversible !== false,
      refs: clone(event.refs || {}),
      before: clone(event.before || {}),
      after: clone(event.after || {}),
      createdAt: event.createdAt || new Date().toISOString(),
      reversedAt: null,
    };
    state.auditLog.unshift(entry);
    state.auditLog = state.auditLog.slice(0, MAX_AUDIT);
    await Store.save(state);
    return entry;
  }

  async function rememberEntity(state, entity) {
    ensureState(state);
    state.memories.lastEntity = entity ? { ...entity, updatedAt: new Date().toISOString() } : null;
    await Store.save(state);
  }

  async function rememberProductAlias(state, alias, product) {
    ensureState(state);
    const key = FinanceCore.normalize(alias);
    if (!key || !product) return;
    state.memories.productAliases[key] = product.id || product.name;
    if (typeof LocalLearningEngine !== "undefined") LocalLearningEngine.addEvent(state, "teaching", `Apelido aprendido: ${alias} → ${product.name}`, { alias, productId: product.id, productName: product.name });
    await Store.save(state);
  }

  function weightedCost(previousQty, previousCost, incomingQty, incomingCost) {
    const totalQty = Number(previousQty || 0) + Number(incomingQty || 0);
    if (totalQty <= 0) return Math.max(0, Number(incomingCost || previousCost) || 0);
    return ((Number(previousQty || 0) * Number(previousCost || 0)) + (Number(incomingQty || 0) * Number(incomingCost || 0))) / totalQty;
  }

  async function registerPurchaseWithStock(state, payload) {
    ensureState(state);
    const id = payload.actionId || actionId("purchase");
    if (wasExecuted(state, id)) return { duplicate: true, ...(state.executedActions[id].result || {}) };
    const quantity = Math.max(0, Number(payload.quantity) || 0);
    const totalAmount = Math.max(0, Number(payload.totalAmount) || 0);
    if (!payload.product || !quantity || !totalAmount) throw new Error("INCOMPLETE_PURCHASE");

    return atomic(state, async () => {
      let product = Store.findProduct(state, payload.product);
      const previous = product ? { quantity: Number(product.stockQuantity || 0), cost: Number(product.costPrice || 0) } : { quantity: 0, cost: 0 };
      if (!product) {
        product = await Store.upsertProduct(state, {
          name: payload.product,
          unit: payload.unit || "unidade",
          stockQuantity: 0,
          minStock: 0,
          trackStock: true,
        });
      }
      const unit = product.unit || payload.unit || "unidade";
      let quantityInProductUnit = FinanceCore.convertQuantity(quantity, payload.unit || unit, unit);
      if (quantityInProductUnit == null) {
        const error = new Error("UNIT_MISMATCH");
        error.product = product.name;
        error.fromUnit = payload.unit;
        error.toUnit = unit;
        throw error;
      }
      const unitCost = totalAmount / quantityInProductUnit;
      const transaction = await Store.addTransaction(state, {
        type: "expense",
        amount: totalAmount,
        category: "fornecedores",
        description: `Compra de ${product.name}`,
        party: payload.party || "",
        paymentMethod: payload.paymentMethod || "",
        status: payload.paymentStatus === "pending" ? "pending" : "paid",
        date: payload.date || new Date().toISOString(),
        source: "agent",
      });
      const movementResult = await Store.addStockMovement(state, {
        productId: product.id,
        type: "in",
        quantity: quantityInProductUnit,
        unitCost,
        date: payload.date || new Date().toISOString(),
        note: payload.party ? `Compra de ${payload.party}` : "Compra registrada pelo agente",
        reason: "purchase",
        source: "agent",
        relatedTransactionId: transaction.id,
      });
      product.costPrice = weightedCost(previous.quantity, previous.cost, quantityInProductUnit, unitCost);
      product.trackStock = true;
      product.updatedAt = new Date().toISOString();
      await rememberProductAlias(state, payload.product, product);
      await rememberEntity(state, { type: "product", id: product.id, name: product.name });
      const auditEntry = await audit(state, {
        actionId: id,
        kind: "purchase",
        label: `Compra de ${FinanceCore.formatQuantity(quantityInProductUnit, unit)} de ${product.name}`,
        refs: { transactionId: transaction.id, movementId: movementResult.movement.id, productId: product.id },
        before: { stockQuantity: previous.quantity, costPrice: previous.cost },
        after: { stockQuantity: product.stockQuantity, costPrice: product.costPrice },
      });
      const result = { product, transaction, movement: movementResult.movement, audit: auditEntry, unitCost: product.costPrice };
      await markExecuted(state, id, { productId: product.id, transactionId: transaction.id, movementId: movementResult.movement.id });
      return result;
    });
  }

  async function registerStockReason(state, payload) {
    ensureState(state);
    const id = payload.actionId || actionId("stock");
    if (wasExecuted(state, id)) return { duplicate: true, ...(state.executedActions[id].result || {}) };
    const product = Store.findProduct(state, payload.productId || payload.product);
    if (!product) throw new Error("PRODUCT_NOT_FOUND");
    const quantityRaw = Math.max(0, Number(payload.quantity) || 0);
    const quantity = FinanceCore.convertQuantity(quantityRaw, payload.unit || product.unit, product.unit);
    if (quantity == null) throw new Error("UNIT_MISMATCH");
    if (!quantity) throw new Error("INVALID_QUANTITY");
    if (quantity > Number(product.stockQuantity || 0)) {
      const error = new Error("INSUFFICIENT_STOCK");
      error.available = Number(product.stockQuantity || 0);
      error.product = product.name;
      throw error;
    }
    return atomic(state, async () => {
      const result = await Store.addStockMovement(state, {
        productId: product.id,
        type: "out",
        quantity,
        date: payload.date || new Date().toISOString(),
        note: payload.note || payload.reason || "Saída registrada pelo agente",
        reason: payload.reason || "internal-consumption",
        source: "agent",
      });
      await rememberProductAlias(state, payload.product, product);
      await rememberEntity(state, { type: "product", id: product.id, name: product.name });
      const auditEntry = await audit(state, {
        actionId: id,
        kind: payload.kind || "stock-exit",
        label: `${payload.kind === "loss" ? "Perda" : "Consumo"} de ${FinanceCore.formatQuantity(quantity, product.unit)} de ${product.name}`,
        refs: { movementId: result.movement.id, productId: product.id },
        before: { stockQuantity: result.movement.previousQuantity },
        after: { stockQuantity: result.movement.newQuantity },
      });
      await markExecuted(state, id, { movementId: result.movement.id, productId: product.id });
      return { ...result, audit: auditEntry };
    });
  }

  function productionCapacity(state, recipeOrProduct) {
    const recipe = Store.findRecipe(state, recipeOrProduct);
    if (!recipe) throw new Error("RECIPE_NOT_FOUND");
    const output = Store.findProduct(state, recipe.productId);
    if (!output) throw new Error("PRODUCT_NOT_FOUND");
    const wasteFactor = 1 + Math.max(0, Number(recipe.wastePercent || 0)) / 100;
    const limits = recipe.ingredients.map((ingredient) => {
      const product = Store.findProduct(state, ingredient.productId);
      if (!product) throw new Error("INGREDIENT_NOT_FOUND");
      const perRecipeInStockUnit = FinanceCore.convertQuantity(Number(ingredient.quantity || 0) * wasteFactor, ingredient.unit, product.unit);
      if (perRecipeInStockUnit == null || perRecipeInStockUnit <= 0) throw new Error("UNIT_MISMATCH");
      const batches = Number(product.stockQuantity || 0) / perRecipeInStockUnit;
      return {
        product,
        available: Number(product.stockQuantity || 0),
        neededPerYield: perRecipeInStockUnit,
        batches,
        outputCapacity: batches * Number(recipe.yieldQuantity || 1),
      };
    });
    const limiting = limits.sort((a, b) => a.outputCapacity - b.outputCapacity)[0] || null;
    const continuous = limiting ? limiting.outputCapacity : 0;
    const discreteOutput = output.unit === "unidade" || output.unit === "caixa" || output.unit === "pacote";
    const capacity = discreteOutput ? Math.floor(continuous + 1e-9) : Math.max(0, continuous);
    return { recipe, output, capacity, unit: output.unit, limiting, limits };
  }

  function productionCost(state, product, quantity) {
    const requirements = Store.productionRequirements(state, product, quantity);
    return {
      ...requirements,
      unitCost: requirements.outputQuantity > 0 ? requirements.totalCost / requirements.outputQuantity : 0,
    };
  }

  function simulatePriceChange(state, rawProduct, unitPrice) {
    const product = Store.findProduct(state, rawProduct);
    if (!product) throw new Error("PRODUCT_NOT_FOUND");
    const price = Math.max(0, Number(unitPrice) || 0);
    if (!price) throw new Error("INVALID_PRICE");
    const cost = Math.max(0, Number(product.costPrice) || 0);
    const grossProfit = price - cost;
    const margin = price > 0 ? (grossProfit / price) * 100 : null;
    const markup = cost > 0 ? price / cost : null;
    return { product, price, cost, grossProfit, margin, markup };
  }

  function latestOperation(state) {
    ensureState(state);
    const auditItem = state.auditLog.find((item) => item.reversible && !item.reversedAt);
    const production = state.productionBatches?.[0];
    const transaction = state.transactions?.[0];
    const movement = state.stockMovements?.find((item) => !item.relatedProductionId && item.source !== "sale");
    const candidates = [
      auditItem && { source: "audit", item: auditItem, createdAt: auditItem.createdAt },
      production && { source: "production", item: production, createdAt: production.createdAt || production.date },
      transaction && { source: "transaction", item: transaction, createdAt: transaction.createdAt || transaction.date },
      movement && { source: "movement", item: movement, createdAt: movement.createdAt || movement.date },
    ].filter(Boolean).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return candidates[0] || null;
  }

  function describeUndo(state) {
    const operation = latestOperation(state);
    if (!operation) return null;
    const { source, item } = operation;
    if (source === "audit") return { operation, text: item.label };
    if (source === "production") return { operation, text: `produção de ${FinanceCore.formatQuantity(item.outputQuantity, item.outputUnit)} de ${item.productName}` };
    if (source === "transaction") return { operation, text: `${item.type === "income" ? "receita" : "despesa"} ${item.description} de ${FinanceCore.fmtBRL(item.amount)}` };
    return { operation, text: `movimentação de estoque de ${item.productName}` };
  }

  async function undoAudit(state, auditItem) {
    const refs = auditItem.refs || {};
    if (refs.transactionId) await Store.removeTransaction(state, refs.transactionId);
    if (refs.movementId) await Store.removeStockMovement(state, refs.movementId);
    if (refs.productId) {
      const product = Store.findProduct(state, refs.productId);
      if (product && Number.isFinite(Number(auditItem.before?.costPrice))) product.costPrice = Number(auditItem.before.costPrice);
    }
    auditItem.reversedAt = new Date().toISOString();
    auditItem.reversible = false;
    await Store.save(state);
    return auditItem;
  }

  async function undoProduction(state, batch) {
    if (!batch || batch.reversedAt) throw new Error("PRODUCTION_ALREADY_REVERSED");
    const movements = (state.stockMovements || []).filter((item) => item.relatedProductionId === batch.id && !item.reversedAt && !item.isReversal);
    if (!movements.length) throw new Error("PRODUCTION_MOVEMENTS_NOT_FOUND");
    const projections = movements.map((movement) => {
      const product = Store.findProduct(state, movement.productId);
      if (!product) throw new Error("PRODUCT_NOT_FOUND");
      const delta = Number(movement.newQuantity || 0) - Number(movement.previousQuantity || 0);
      const current = Number(product.stockQuantity || 0);
      const next = current - delta;
      if (next < -1e-9) {
        const error = new Error("PRODUCTION_UNDO_INSUFFICIENT_OUTPUT");
        error.product = product.name; error.available = current; error.required = Math.max(0, delta); throw error;
      }
      return { movement, product, delta, current, next: Math.max(0, next) };
    });
    const now = new Date().toISOString();
    for (const item of projections) {
      item.product.stockQuantity = item.next;
      item.product.updatedAt = now;
      item.movement.reversedAt = now;
      state.stockMovements.unshift(sanitizeStockMovement({
        id: createId(), productId: item.product.id, productName: item.product.name,
        type: item.delta >= 0 ? "out" : "in", quantity: Math.abs(item.delta),
        previousQuantity: item.current, newQuantity: item.next, unitCost: item.movement.unitCost,
        note: `Estorno da produção ${batch.id.slice(0, 8)}`, source: "production", reason: "production-reversal",
        relatedProductionId: batch.id, reversalOf: item.movement.id, isReversal: true, date: now, createdAt: now,
      }));
    }
    batch.reversedAt = now;
    await Store.save(state);
    return batch;
  }

  async function undoLast(state) {
    const operation = latestOperation(state);
    if (!operation) return null;
    if (operation.source === "audit") return { source: "audit", item: await undoAudit(state, operation.item) };
    if (operation.source === "production") return { source: "production", item: await undoProduction(state, operation.item) };
    if (operation.source === "transaction") return { source: "transaction", item: await Store.removeTransaction(state, operation.item.id) };
    return { source: "movement", item: await Store.removeStockMovement(state, operation.item.id) };
  }

  return {
    ensureState,
    actionId,
    wasExecuted,
    audit,
    rememberEntity,
    rememberProductAlias,
    registerPurchaseWithStock,
    registerStockReason,
    productionCapacity,
    productionCost,
    simulatePriceChange,
    describeUndo,
    undoProduction,
    undoLast,
  };
})();
