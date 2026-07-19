/**
 * Vértice — Motor de hipóteses locais.
 * Compara interpretações concorrentes, aplica contexto e só escolhe uma ação
 * quando existe margem de confiança suficiente.
 */
const LocalHypothesisEngine = (() => {
  const normalize = (value) => LocalIntelligence.smartNormalize(String(value || ""));

  const LABELS = {
    CREATE_TRANSACTION: "Lançamento financeiro",
    CREATE_RECURRING: "Lançamento recorrente",
    PURCHASE_WITH_STOCK: "Compra com entrada no estoque",
    STOCK_ENTRY: "Entrada de estoque",
    STOCK_EXIT: "Saída de estoque",
    ADJUST_STOCK: "Ajuste de inventário",
    REGISTER_LOSS: "Perda de estoque",
    REGISTER_INTERNAL_CONSUMPTION: "Consumo interno",
    CREATE_PRODUCT_SALE: "Venda de produto",
    SET_PRODUCT_PRICE: "Preço de venda",
    PRODUCE_PRODUCT: "Produção",
    ASK_STOCK: "Consulta de estoque",
    ASK_BALANCE: "Consulta de saldo financeiro",
    ASK_EXPENSES: "Consulta de despesas",
    ASK_REVENUE: "Consulta de receitas",
    ASK_PROFIT: "Consulta de resultado",
    ASK_FINANCIAL_SUMMARY: "Análise financeira",
    ASK_PRODUCTION_CAPACITY: "Capacidade de produção",
    ASK_PRODUCTION_COST: "Custo de produção",
    CREATE_PAYABLE: "Conta a pagar",
    CREATE_RECEIVABLE: "Conta a receber",
    AMBIGUOUS_BUSINESS_EVENT: "Operação ainda ambígua",
    ASK_TRENDS: "Tendências do negócio",
    UNKNOWN: "Não identificado",
  };

  const ACTION_INTENTS = new Set([
    "CREATE_TRANSACTION", "CREATE_RECURRING", "PURCHASE_WITH_STOCK", "STOCK_ENTRY",
    "STOCK_EXIT", "ADJUST_STOCK", "REGISTER_LOSS", "REGISTER_INTERNAL_CONSUMPTION",
    "CREATE_PRODUCT_SALE", "SET_PRODUCT_PRICE", "PRODUCE_PRODUCT", "CREATE_PAYABLE",
    "CREATE_RECEIVABLE", "CREATE_BUDGET", "CREATE_RECIPE", "UNDO_LAST_OPERATION",
  ]);

  function clone(value) {
    if (globalThis.structuredClone) return globalThis.structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function addCandidate(map, intent, score, entities = {}, evidence = [], source = "heuristic") {
    if (!intent || !Number.isFinite(score)) return;
    const current = map.get(intent);
    const candidate = {
      intent,
      score: Math.max(0, Math.min(0.995, score)),
      confidence: Math.max(0, Math.min(0.995, score)),
      entities: clone(entities || {}),
      evidence: [...new Set((evidence || []).filter(Boolean))],
      source,
    };
    if (!current || candidate.score > current.score) map.set(intent, candidate);
    else current.evidence = [...new Set([...current.evidence, ...candidate.evidence])];
  }

  function entityCompleteness(intent, entities = {}) {
    const required = {
      PURCHASE_WITH_STOCK: ["product", "quantity", "totalAmount"],
      REGISTER_LOSS: ["product", "quantity"],
      REGISTER_INTERNAL_CONSUMPTION: ["product", "quantity"],
      CREATE_PRODUCT_SALE: ["product", "quantity"],
      SET_PRODUCT_PRICE: ["product", "unitPrice"],
      PRODUCE_PRODUCT: ["product", "quantity"],
      CREATE_TRANSACTION: ["type", "amount"],
      CREATE_PAYABLE: ["amount"],
      CREATE_RECEIVABLE: ["amount"],
      STOCK_ENTRY: ["product", "quantity"],
      STOCK_EXIT: ["product", "quantity"],
      ADJUST_STOCK: ["product", "quantity"],
    }[intent] || [];
    if (!required.length) return 0.04;
    const present = required.filter((key) => entities[key] !== null && entities[key] !== undefined && entities[key] !== "").length;
    return (present / required.length) * 0.12;
  }

  function contextAdjustment(intent, text, state = {}) {
    let score = 0;
    const value = normalize(text);
    const last = state.memories?.lastEntity;
    const session = state.agentSession;
    if (session?.activeIntent === intent || session?.intent === intent) score += 0.16;
    if (last?.type === "product") {
      if (["ASK_STOCK", "STOCK_ENTRY", "STOCK_EXIT", "REGISTER_LOSS", "REGISTER_INTERNAL_CONSUMPTION", "CREATE_PRODUCT_SALE", "PRODUCE_PRODUCT", "ASK_PRODUCTION_CAPACITY", "ASK_PRODUCTION_COST"].includes(intent)) score += 0.06;
      if (/\b(dele|desse produto|mais|tira|quanto ainda|sobrou)\b/.test(value)) score += 0.12;
    }
    if (typeof LocalTemporalMemory !== "undefined") score += LocalTemporalMemory.intentBoost(state, intent, text);
    return score;
  }

  function riskPenalty(intent, score, text) {
    if (!ACTION_INTENTS.has(intent)) return 0;
    const value = normalize(text);
    let penalty = 0;
    if (score < 0.68) penalty += 0.08;
    if (value.length < 4) penalty += 0.08;
    if (/\b(talvez|acho|mais ou menos|nao sei)\b/.test(value)) penalty += 0.06;
    return penalty;
  }

  function heuristicCandidates(text, state, primary) {
    const value = normalize(text);
    const map = new Map();
    addCandidate(map, primary.intent, Number(primary.confidence || 0.2), primary.entities, ["classificador principal"], "primary");

    const money = LocalIntelligence.extractMoney(text);
    const parsed = LocalIntelligence.extractQuantityUnitProduct(text, state);
    const purchase = LocalIntelligence.extractPurchase(text, state);
    const lastProduct = state.memories?.lastEntity?.type === "product" ? state.memories.lastEntity.name : "";

    if (/\b(o que mudou|mudou no negocio|tendencias?|evolucao|evoluiu|compar(?:e|ar)|ultimos dias)\b/.test(value)) {
      addCandidate(map, "ASK_TRENDS", 0.96, {}, ["pedido explícito de tendência"]);
    }
    if (/\b(comprei|chegaram|recebi mercadoria|entrada de)\b/.test(value) && purchase) {
      addCandidate(map, "PURCHASE_WITH_STOCK", 0.76 + (purchase.quantity ? 0.08 : 0) + (purchase.totalAmount ? 0.08 : 0), purchase, ["verbo de compra", "quantidade/valor"]);
    }
    if (/\b(vendi|vende|saíram|sairam)\b/.test(value)) {
      addCandidate(map, "CREATE_PRODUCT_SALE", 0.78 + (parsed.quantity ? 0.08 : 0), { ...parsed, product: parsed.product || lastProduct }, ["verbo de venda"]);
      if (money != null) addCandidate(map, "CREATE_TRANSACTION", 0.69, { type: "income", amount: money, description: parsed.product || "Venda", party: "" }, ["venda com valor"]);
    }
    if (/\b(perdi|estragou|estragaram|derreteu|derreteram|vencido|avaria|quebrou)\b/.test(value)) {
      addCandidate(map, "REGISTER_LOSS", 0.91, { ...parsed, product: parsed.product || lastProduct, reason: LocalIntelligence.reasonFromText(text) }, ["vocabulário de perda"]);
    }
    if (/\b(usei|consumi|retirei|peguei)\b/.test(value) && !/\b(reais?|r\$)\b/.test(value)) {
      addCandidate(map, "REGISTER_INTERNAL_CONSUMPTION", 0.86, { ...parsed, product: parsed.product || lastProduct }, ["vocabulário de consumo"]);
    }
    if (/\b(produzi|fabriquei|preparei|fiz)\b/.test(value) && parsed.product) {
      addCandidate(map, "PRODUCE_PRODUCT", 0.84 + (parsed.quantity ? 0.08 : 0), { ...parsed }, ["verbo de produção"]);
    }
    if (/\b(entraram|entrada|adicione|coloque no estoque|tenho)\b/.test(value) && parsed.product && parsed.quantity) {
      addCandidate(map, "STOCK_ENTRY", 0.79, { ...parsed }, ["entrada física"]);
    }
    if (/\b(tira|retira|baixa|saiu do estoque)\b/.test(value) && (parsed.product || lastProduct)) {
      addCandidate(map, "STOCK_EXIT", 0.81, { ...parsed, product: parsed.product || lastProduct }, ["saída física"]);
    }
    if (/\b(quanto ainda tenho|quanto resta|quanto sobrou|estoque de|tem no estoque)\b/.test(value)) {
      addCandidate(map, "ASK_STOCK", 0.9, { product: parsed.product || lastProduct }, ["consulta de estoque"]);
    }
    if (/\b(saldo|dinheiro em caixa|quanto tenho de dinheiro)\b/.test(value)) addCandidate(map, "ASK_BALANCE", 0.94, {}, ["consulta financeira"]);
    if (/\b(quanto (?:eu )?recebi|total de receitas|faturamento do|receitas do)\b/.test(value)) addCandidate(map, "ASK_REVENUE", 0.96, {}, ["pergunta sobre receitas"]);
    if (/\b(quanto (?:eu )?gastei|total de despesas|despesas do|gastos do)\b/.test(value)) addCandidate(map, "ASK_EXPENSES", 0.96, {}, ["pergunta sobre despesas"]);
    if (/\b(paguei|gastei|despesa|conta veio)\b/.test(value) && !/\b(quanto|qual|total|liste|mostrar|mostre)\b/.test(value)) {
      addCandidate(map, "CREATE_TRANSACTION", 0.73 + (money != null ? 0.12 : 0), { type: "expense", amount: money, description: text }, ["verbo de despesa"]);
    }
    if (/\b(recebi|faturei|entrou dinheiro)\b/.test(value) && !/\b(quanto|qual|total|liste|mostrar|mostre)\b/.test(value)) {
      addCandidate(map, "CREATE_TRANSACTION", 0.75 + (money != null ? 0.12 : 0), { type: "income", amount: money, description: text }, ["verbo de receita"]);
    }
    if (/\b(vendo|preco|preço|custa)\b/.test(value) && money != null && parsed.product) {
      addCandidate(map, "SET_PRODUCT_PRICE", 0.76, { product: parsed.product, unitPrice: money, unit: parsed.unit }, ["declaração de preço"]);
    }
    if (money != null && primary.intent === "UNKNOWN") {
      addCandidate(map, "AMBIGUOUS_BUSINESS_EVENT", 0.64, { product: parsed.product || text.replace(/\d[\d.,]*/g, "").trim(), amount: money }, ["valor sem verbo operacional"]);
    }

    return [...map.values()].map((candidate) => {
      const completeness = entityCompleteness(candidate.intent, candidate.entities);
      const contextual = contextAdjustment(candidate.intent, text, state);
      const penalty = riskPenalty(candidate.intent, candidate.score, text);
      const score = Math.max(0, Math.min(0.995, candidate.score + completeness + contextual - penalty));
      return { ...candidate, score, confidence: score, completeness, contextBoost: contextual, riskPenalty: penalty };
    }).sort((a, b) => b.score - a.score || a.intent.localeCompare(b.intent));
  }

  function materiallyDifferent(a, b) {
    if (!a || !b) return false;
    if (a.intent === b.intent) return false;
    const groups = [
      new Set(["ASK_STOCK", "STOCK_ENTRY", "STOCK_EXIT", "ADJUST_STOCK"]),
      new Set(["CREATE_TRANSACTION", "CREATE_PAYABLE", "CREATE_RECEIVABLE", "CREATE_RECURRING"]),
      new Set(["REGISTER_LOSS", "REGISTER_INTERNAL_CONSUMPTION", "CREATE_PRODUCT_SALE"]),
    ];
    return !groups.some((group) => group.has(a.intent) && group.has(b.intent));
  }

  function classify(text, state = {}, options = {}) {
    const primary = LocalIntelligence.classifyEnhanced(text, state);
    const candidates = heuristicCandidates(text, state, primary).slice(0, 6);
    const top = candidates[0] || { ...primary, score: primary.confidence || 0.2 };
    const second = candidates[1] || null;
    const margin = second ? top.score - second.score : top.score;
    const ambiguityThreshold = options.ambiguityThreshold ?? 0.11;
    const lowConfidence = top.score < (ACTION_INTENTS.has(top.intent) ? 0.7 : 0.62);
    const explicitQuestion = /^ASK_/.test(top.intent) && /\b(quanto|qual|quais|mostre|mostrar|liste|listar|como esta|como está)\b/.test(normalize(text));
    const ambiguous = !explicitQuestion && (Boolean(second && materiallyDifferent(top, second) && margin < ambiguityThreshold) || lowConfidence);
    if (typeof LocalTemporalMemory !== "undefined") LocalTemporalMemory.observeIntent(state, top.intent, top.score, { ambiguous });
    return {
      intent: top.intent,
      entities: top.entities || {},
      confidence: top.score,
      period: primary.period,
      candidates,
      margin,
      ambiguous,
      needsClarification: ambiguous,
      label: LABELS[top.intent] || top.intent,
    };
  }

  function label(intent) { return LABELS[intent] || String(intent || "Opção"); }

  function ambiguityPrompt(result) {
    const candidates = (result?.candidates || []).filter((item) => item.intent !== "UNKNOWN").slice(0, 3);
    return {
      text: "Posso interpretar sua mensagem de mais de uma forma. Qual opção representa melhor o que aconteceu?",
      quickReplies: candidates.map((item) => label(item.intent)),
      candidates,
    };
  }

  function findByLabel(result, raw) {
    const value = normalize(raw);
    return (result?.candidates || []).find((candidate) => normalize(label(candidate.intent)) === value || normalize(candidate.intent) === value) || null;
  }

  return { classify, label, ambiguityPrompt, findByLabel, isActionIntent: (intent) => ACTION_INTENTS.has(intent) };
})();
