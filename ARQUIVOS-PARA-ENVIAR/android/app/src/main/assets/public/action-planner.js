/**
 * Vértice — Planejador local de ações.
 * Decompõe pedidos compostos e mantém uma fila executável com confirmação.
 */
const LocalActionPlanner = (() => {
  const ACTIONS = new Set([
    "CREATE_TRANSACTION", "CREATE_RECURRING", "PURCHASE_WITH_STOCK", "STOCK_ENTRY", "STOCK_EXIT", "ADJUST_STOCK",
    "REGISTER_LOSS", "REGISTER_INTERNAL_CONSUMPTION", "CREATE_PRODUCT_SALE", "SET_PRODUCT_PRICE", "PRODUCE_PRODUCT",
    "CREATE_PAYABLE", "CREATE_RECEIVABLE", "CREATE_BUDGET", "CREATE_RECIPE", "UNDO_LAST_OPERATION",
  ]);
  const QUERIES = new Set([
    "ASK_STOCK", "LIST_STOCK", "LIST_LOW_STOCK", "ASK_BALANCE", "ASK_EXPENSES", "ASK_REVENUE", "ASK_PROFIT",
    "ASK_FINANCIAL_SUMMARY", "ASK_PRODUCTION_CAPACITY", "ASK_PRODUCTION_COST", "ASK_STOCK_VALUE", "ASK_TRENDS",
    "IDENTIFY_RISK", "IDENTIFY_ANOMALY", "ASK_DRE", "ASK_CASH_FLOW",
  ]);

  function id(prefix = "plan") { return globalThis.crypto?.randomUUID?.() || `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`; }
  function normalize(value) { return LocalIntelligence.smartNormalize(String(value || "")); }
  function kind(intent) { return ACTIONS.has(intent) ? "action" : QUERIES.has(intent) ? "query" : "unknown"; }
  function risk(intent) {
    if (["UNDO_LAST_OPERATION", "ADJUST_STOCK", "PRODUCE_PRODUCT"].includes(intent)) return "high";
    if (ACTIONS.has(intent)) return "medium";
    return "low";
  }
  function required(intent) {
    return {
      PURCHASE_WITH_STOCK: ["product", "quantity", "totalAmount"], REGISTER_LOSS: ["product", "quantity"], REGISTER_INTERNAL_CONSUMPTION: ["product", "quantity"],
      CREATE_PRODUCT_SALE: ["product", "quantity"], SET_PRODUCT_PRICE: ["product", "unitPrice"], PRODUCE_PRODUCT: ["product", "quantity"],
      CREATE_TRANSACTION: ["type", "amount"], CREATE_PAYABLE: ["amount"], CREATE_RECEIVABLE: ["amount"],
      STOCK_ENTRY: ["product", "quantity"], STOCK_EXIT: ["product", "quantity"], ADJUST_STOCK: ["product", "quantity"],
    }[intent] || [];
  }
  function splitClauses(message) {
    const source = String(message || "").trim();
    if (!source) return [];
    const verbMatches = normalize(source).match(/\b(comprei|paguei|gastei|recebi|vendi|perdi|usei|consumi|produzi|fabriquei|entrou|entraram|tira|retira|quero saber|quanto|mostre)\b/g) || [];
    if (verbMatches.length < 2) return [source];
    return source.split(/\s*(?:;|\n|\bdepois\b|\be tambem\b|\btambem\b|\balem disso\b|\be em seguida\b|\s+e\s+(?=(?:paguei|gastei|recebi|vendi|perdi|usei|consumi|produzi|fabriquei|entraram|tira|retira|quero|quanto|mostre)\b))\s*/i).map((part) => part.trim()).filter(Boolean);
  }
  function stepFrom(clause, state, index) {
    const classified = LocalHypothesisEngine.classify(clause, state, { ambiguityThreshold: 0.09 });
    const fields = required(classified.intent);
    const missing = fields.filter((key) => classified.entities?.[key] === null || classified.entities?.[key] === undefined || classified.entities?.[key] === "");
    return {
      id: id(`step${index + 1}`), index, originalText: clause, intent: classified.intent, entities: classified.entities || {}, confidence: classified.confidence,
      alternatives: classified.candidates?.slice(1, 3) || [], kind: kind(classified.intent), risk: risk(classified.intent), requiredFields: fields, missingFields: missing,
      status: "pending", result: null,
    };
  }
  function create(message, state, options = {}) {
    const clauses = splitClauses(message);
    const steps = clauses.map((clause, index) => stepFrom(clause, state, index)).filter((step) => step.kind !== "unknown");
    const plan = {
      id: id(), originalText: String(message || ""), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      status: "draft", currentIndex: 0, steps, compound: steps.length > 1, requiresConfirmation: steps.some((s) => s.kind === "action"),
      risk: steps.some((s) => s.risk === "high") ? "high" : steps.some((s) => s.risk === "medium") ? "medium" : "low",
    };
    if (!options.allowSingle && steps.length < 2) return null;
    return plan;
  }
  function label(step) { return LocalHypothesisEngine.label(step.intent); }
  function preview(plan) {
    const lines = ["*Plano que entendi*"];
    plan.steps.forEach((step, index) => {
      const missing = step.missingFields.length ? ` · faltam: ${step.missingFields.map((f) => ({ product: "produto", quantity: "quantidade", totalAmount: "valor total", amount: "valor", unitPrice: "preço" }[f] || f)).join(", ")}` : "";
      lines.push(`${index + 1}. ${label(step)}${missing}`);
    });
    lines.push("", plan.requiresConfirmation ? "Vou conduzir cada etapa e confirmar antes de alterar os dados. Deseja continuar?" : "Deseja executar essas consultas?");
    return lines.join("\n");
  }
  function current(plan) { return plan?.steps?.[plan.currentIndex] || null; }
  function mark(plan, status, result = null) {
    const step = current(plan); if (!step) return null;
    step.status = status; step.result = result; step.completedAt = new Date().toISOString(); plan.updatedAt = step.completedAt; return step;
  }
  function advance(plan) { plan.currentIndex += 1; plan.updatedAt = new Date().toISOString(); if (plan.currentIndex >= plan.steps.length) plan.status = "completed"; return current(plan); }
  function progressText(plan) {
    const done = plan.steps.filter((s) => s.status === "completed").length;
    return `Etapa ${Math.min(plan.currentIndex + 1, plan.steps.length)} de ${plan.steps.length} · ${done} concluída(s)`;
  }
  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.steps)) return null;
    return { ...raw, steps: raw.steps.slice(0, 8).map((s, i) => ({ ...s, index: i, status: ["pending", "running", "completed", "cancelled", "failed"].includes(s.status) ? s.status : "pending" })) };
  }
  return { create, preview, current, mark, advance, progressText, sanitize, isAction: (intent) => ACTIONS.has(intent), isQuery: (intent) => QUERIES.has(intent), label };
})();
