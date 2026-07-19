/**
 * Vértice — Aprendizado local.
 * Aprendizado determinístico, local e controlado.
 * Não treina um modelo neural: consolida padrões confirmados, correções,
 * hábitos operacionais e gera ideias baseadas exclusivamente nos dados locais.
 */
const LocalLearningEngine = (() => {
  const VERSION = 1;
  const MAX_EVENTS = 240;
  const MAX_SUGGESTIONS = 24;
  const DAY = 86400000;

  function nowIso() { return new Date().toISOString(); }
  function clone(value) {
    if (globalThis.structuredClone) return globalThis.structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }
  function normalize(value) { return FinanceCore.normalize(String(value || "")); }
  function finite(value, fallback = 0) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }
  function clamp(value, min = 0, max = 1) { return Math.max(min, Math.min(max, finite(value))); }
  function safeId(prefix, value) {
    const normalized = normalize(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
    return `${prefix}:${normalized || "geral"}`;
  }

  function defaultLearningState() {
    return {
      version: VERSION,
      enabled: true,
      patterns: {
        partyCategories: {},
        partyPaymentMethods: {},
        productUnits: {},
        productPrices: {},
        productSuppliers: {},
        recurringSignatures: {},
      },
      events: [],
      suggestions: [],
      dismissed: {},
      lastAnalysisAt: null,
      updatedAt: null,
    };
  }

  function sanitizePattern(pattern) {
    const values = pattern?.values && typeof pattern.values === "object" ? pattern.values : {};
    const cleanValues = {};
    for (const [key, value] of Object.entries(values).slice(-40)) {
      const normalizedKey = String(key || "").slice(0, 120);
      if (!normalizedKey) continue;
      cleanValues[normalizedKey] = {
        count: Math.max(0, Math.min(10000, finite(value?.count))),
        weight: Math.max(0, Math.min(10000, finite(value?.weight, value?.count))),
        lastSeen: value?.lastSeen || null,
      };
    }
    return {
      total: Math.max(0, Math.min(100000, finite(pattern?.total))),
      values: cleanValues,
      preferred: String(pattern?.preferred || "").slice(0, 120),
      confidence: clamp(pattern?.confidence),
      updatedAt: pattern?.updatedAt || null,
    };
  }

  function sanitizeLearning(raw) {
    const base = defaultLearningState();
    if (!raw || typeof raw !== "object") return base;
    base.enabled = raw.enabled !== false;
    for (const bucket of Object.keys(base.patterns)) {
      const source = raw.patterns?.[bucket] && typeof raw.patterns[bucket] === "object" ? raw.patterns[bucket] : {};
      base.patterns[bucket] = Object.fromEntries(
        Object.entries(source).slice(-300).map(([key, value]) => [String(key).slice(0, 180), sanitizePattern(value)])
      );
    }
    base.events = Array.isArray(raw.events) ? raw.events.slice(0, MAX_EVENTS).map((event) => ({
      id: String(event?.id || `learn_${Date.now()}_${Math.random().toString(16).slice(2)}`),
      kind: String(event?.kind || "observation").slice(0, 60),
      label: String(event?.label || "Aprendizado local").slice(0, 220),
      details: event?.details && typeof event.details === "object" ? event.details : {},
      createdAt: event?.createdAt || nowIso(),
    })) : [];
    base.suggestions = Array.isArray(raw.suggestions) ? raw.suggestions.slice(0, MAX_SUGGESTIONS).map(sanitizeSuggestion).filter(Boolean) : [];
    base.dismissed = raw.dismissed && typeof raw.dismissed === "object" ? Object.fromEntries(Object.entries(raw.dismissed).slice(-200)) : {};
    base.lastAnalysisAt = raw.lastAnalysisAt || null;
    base.updatedAt = raw.updatedAt || null;
    return base;
  }

  function ensureState(state) {
    state.learning = sanitizeLearning(state.learning);
    state.memories = state.memories && typeof state.memories === "object" ? state.memories : {};
    state.memories.partyCategories = state.memories.partyCategories || {};
    state.memories.productAliases = state.memories.productAliases || {};
    state.memories.unitDefaults = state.memories.unitDefaults || {};
    state.memories.lastEntity = state.memories.lastEntity || null;
    return state.learning;
  }

  function addEvent(state, kind, label, details = {}) {
    const learning = ensureState(state);
    if (!learning.enabled && kind !== "control") return null;
    const event = {
      id: `learn_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      kind: String(kind || "observation").slice(0, 60),
      label: String(label || "Aprendizado local").slice(0, 220),
      details: clone(details || {}),
      createdAt: nowIso(),
    };
    learning.events.unshift(event);
    learning.events = learning.events.slice(0, MAX_EVENTS);
    learning.updatedAt = event.createdAt;
    return event;
  }

  function updatePattern(state, bucket, key, value, options = {}) {
    const learning = ensureState(state);
    if (!learning.enabled) return null;
    const normalizedKey = normalize(key);
    const normalizedValue = String(value || "").trim().slice(0, 120);
    if (!normalizedKey || !normalizedValue || !learning.patterns[bucket]) return null;
    const current = sanitizePattern(learning.patterns[bucket][normalizedKey]);
    const weight = Math.max(0.1, finite(options.weight, 1));
    current.total += weight;
    const valueState = current.values[normalizedValue] || { count: 0, weight: 0, lastSeen: null };
    valueState.count += 1;
    valueState.weight += weight;
    valueState.lastSeen = nowIso();
    current.values[normalizedValue] = valueState;
    const ranked = Object.entries(current.values).sort((a, b) => b[1].weight - a[1].weight || b[1].count - a[1].count);
    const [preferred, preferredStats] = ranked[0] || ["", { weight: 0 }];
    const totalWeight = ranked.reduce((sum, [, stats]) => sum + finite(stats.weight), 0);
    current.preferred = preferred;
    current.confidence = totalWeight > 0 ? clamp(preferredStats.weight / totalWeight) : 0;
    current.updatedAt = nowIso();
    learning.patterns[bucket][normalizedKey] = current;
    learning.updatedAt = current.updatedAt;
    return current;
  }

  function decreasePattern(state, bucket, key, value, amount = 1) {
    const learning = ensureState(state);
    const normalizedKey = normalize(key);
    const normalizedValue = String(value || "").trim();
    const pattern = learning.patterns?.[bucket]?.[normalizedKey];
    const stats = pattern?.values?.[normalizedValue];
    if (!stats) return;
    stats.weight = Math.max(0, finite(stats.weight) - amount);
    stats.count = Math.max(0, finite(stats.count) - 1);
    if (stats.weight === 0) delete pattern.values[normalizedValue];
    pattern.total = Math.max(0, finite(pattern.total) - amount);
    const ranked = Object.entries(pattern.values).sort((a, b) => b[1].weight - a[1].weight);
    pattern.preferred = ranked[0]?.[0] || "";
    const totalWeight = ranked.reduce((sum, [, item]) => sum + finite(item.weight), 0);
    pattern.confidence = totalWeight ? clamp((ranked[0]?.[1]?.weight || 0) / totalWeight) : 0;
    pattern.updatedAt = nowIso();
  }

  function signatureForTransaction(transaction) {
    const description = normalize(transaction?.description)
      .replace(/\(\d+\/\d+\)$/g, "")
      .replace(/\b(parcela|pagamento|recebimento)\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
    const party = normalize(transaction?.party);
    return [transaction?.type === "income" ? "income" : "expense", party || description, description].join("|").slice(0, 220);
  }

  function observeTransaction(state, transaction, options = {}) {
    const learning = ensureState(state);
    if (!learning.enabled || !transaction) return;
    const type = transaction.type === "income" ? "income" : "expense";
    const party = String(transaction.party || "").trim();
    const category = String(transaction.category || "").trim();
    const sourceWeight = options.confirmed === false ? 0.5 : transaction.source === "agent" ? 1.25 : 1;
    if (party && category && category !== "outros") {
      const key = `${type}:${party}`;
      const pattern = updatePattern(state, "partyCategories", key, category, { weight: sourceWeight });
      if (pattern?.preferred && pattern.confidence >= 0.66 && Object.values(pattern.values).reduce((sum, item) => sum + item.count, 0) >= 2) {
        state.memories.partyCategories[`${type}:${normalize(party)}`] = pattern.preferred;
      }
    }
    if (party && transaction.paymentMethod) updatePattern(state, "partyPaymentMethods", `${type}:${party}`, transaction.paymentMethod, { weight: sourceWeight });
    const signature = signatureForTransaction(transaction);
    if (signature) {
      const amountBand = Math.round(finite(transaction.amount) * 100) / 100;
      updatePattern(state, "recurringSignatures", signature, String(amountBand), { weight: 1 });
    }
    addEvent(state, "transaction", `${type === "income" ? "Receita" : "Despesa"} observada: ${transaction.description || party || "movimentação"}`, {
      type, party, category, amount: finite(transaction.amount), source: transaction.source || "manual",
    });
  }

  function observeProduct(state, product, options = {}) {
    const learning = ensureState(state);
    if (!learning.enabled || !product?.name) return;
    const productKey = product.id || product.name;
    if (product.unit) updatePattern(state, "productUnits", productKey, product.unit, { weight: options.confirmed === false ? 0.5 : 1.2 });
    if (finite(product.unitPrice) > 0) updatePattern(state, "productPrices", productKey, String(Number(product.unitPrice).toFixed(2)), { weight: 1 });
    addEvent(state, "product", `Produto atualizado: ${product.name}`, { productId: product.id, unit: product.unit, unitPrice: finite(product.unitPrice), costPrice: finite(product.costPrice) });
  }

  function observeStockMovement(state, movement, product) {
    const learning = ensureState(state);
    if (!learning.enabled || !movement) return;
    if (product?.unit) updatePattern(state, "productUnits", product.id || product.name, product.unit, { weight: 1 });
    addEvent(state, "stock", `Estoque: ${movement.productName || product?.name || "produto"} ${movement.type === "in" ? "entrou" : movement.type === "out" ? "saiu" : "foi ajustado"}`, {
      productId: movement.productId, type: movement.type, quantity: finite(movement.quantity), reason: movement.reason || "",
    });
  }

  function observeProduction(state, batch) {
    const learning = ensureState(state);
    if (!learning.enabled || !batch) return;
    addEvent(state, "production", `Produção registrada: ${batch.productName}`, {
      productId: batch.productId, outputQuantity: finite(batch.outputQuantity), totalCost: finite(batch.totalCost), unitCost: finite(batch.unitCost),
    });
  }

  function recordCorrection(state, details = {}) {
    const learning = ensureState(state);
    if (!learning.enabled) return;
    if (details.bucket && details.key && details.previous) decreasePattern(state, details.bucket, details.key, details.previous, 1.5);
    if (details.bucket && details.key && details.next) updatePattern(state, details.bucket, details.key, details.next, { weight: 2.5 });
    addEvent(state, "correction", details.label || "Correção confirmada pelo usuário", details);
  }

  function teachPartyCategory(state, party, type, category) {
    const normalizedType = type === "income" ? "income" : "expense";
    const pattern = updatePattern(state, "partyCategories", `${normalizedType}:${party}`, category, { weight: 5 });
    state.memories.partyCategories[`${normalizedType}:${normalize(party)}`] = category;
    addEvent(state, "teaching", `Aprendido: ${party} → ${category}`, { party, type: normalizedType, category });
    return pattern;
  }

  function suggestedCategory(state, party, type) {
    const learning = ensureState(state);
    const direct = state.memories?.partyCategories?.[`${type}:${normalize(party)}`];
    if (direct) return { value: direct, confidence: 1, source: "confirmed" };
    const pattern = learning.patterns.partyCategories[normalize(`${type}:${party}`)];
    const observations = pattern ? Object.values(pattern.values).reduce((sum, item) => sum + finite(item.count), 0) : 0;
    if (pattern?.preferred && observations >= 2 && pattern.confidence >= 0.66) return { value: pattern.preferred, confidence: pattern.confidence, source: "learned" };
    return null;
  }

  function suggestedPaymentMethod(state, party, type) {
    const learning = ensureState(state);
    const pattern = learning.patterns.partyPaymentMethods[normalize(`${type}:${party}`)];
    const observations = pattern ? Object.values(pattern.values).reduce((sum, item) => sum + finite(item.count), 0) : 0;
    if (pattern?.preferred && observations >= 2 && pattern.confidence >= 0.7) return { value: pattern.preferred, confidence: pattern.confidence };
    return null;
  }

  function sanitizeSuggestion(suggestion) {
    if (!suggestion || typeof suggestion !== "object" || !suggestion.id || !suggestion.title) return null;
    return {
      id: String(suggestion.id).slice(0, 160),
      type: String(suggestion.type || "improvement").slice(0, 60),
      priority: ["high", "medium", "low"].includes(suggestion.priority) ? suggestion.priority : "medium",
      title: String(suggestion.title).slice(0, 140),
      description: String(suggestion.description || "").slice(0, 500),
      evidence: String(suggestion.evidence || "").slice(0, 400),
      actionPrompt: String(suggestion.actionPrompt || "").slice(0, 180),
      createdAt: suggestion.createdAt || nowIso(),
    };
  }

  function addSuggestion(list, learning, suggestion) {
    const clean = sanitizeSuggestion(suggestion);
    if (!clean || learning.dismissed?.[clean.id]) return;
    if (!list.some((item) => item.id === clean.id)) list.push(clean);
  }

  function dateWithin(value, days, reference = Date.now()) {
    const time = new Date(value).getTime();
    return Number.isFinite(time) && time >= reference - days * DAY && time <= reference + DAY;
  }

  function transactionGroups(state, days = 120) {
    const groups = {};
    for (const transaction of state.transactions || []) {
      if (!dateWithin(transaction.date, days)) continue;
      const signature = signatureForTransaction(transaction);
      if (!signature) continue;
      groups[signature] = groups[signature] || [];
      groups[signature].push(transaction);
    }
    return groups;
  }

  function matchingRecurring(state, transaction) {
    const targetParty = normalize(transaction.party);
    const targetDescription = normalize(transaction.description).replace(/\(\d+\/\d+\)$/g, "").trim();
    return (state.recurring || []).some((item) => item.type === transaction.type && (
      targetParty && normalize(item.party) === targetParty || normalize(item.description) === targetDescription
    ));
  }

  function generateIdeas(state, options = {}) {
    const learning = ensureState(state);
    const ideas = [];
    const products = (state.products || []).filter((product) => product.active !== false);
    const now = Date.now();

    const withoutCost = products.filter((product) => product.trackStock && finite(product.stockQuantity) > 0 && finite(product.costPrice) <= 0);
    if (withoutCost.length) addSuggestion(ideas, learning, {
      id: "data:missing-cost", type: "data-quality", priority: "high",
      title: "Complete o custo dos produtos em estoque",
      description: `${withoutCost.length} produto(s) têm saldo, mas não possuem custo. Sem esse dado, margem, valor de estoque e custo de produção ficam incompletos.`,
      evidence: withoutCost.slice(0, 4).map((product) => product.name).join(", "), actionPrompt: "Mostrar produtos sem custo",
    });

    const withoutPrice = products.filter((product) => finite(product.costPrice) > 0 && finite(product.unitPrice) <= 0);
    if (withoutPrice.length) addSuggestion(ideas, learning, {
      id: "data:missing-price", type: "pricing", priority: "medium",
      title: "Defina preços de venda pendentes",
      description: `${withoutPrice.length} produto(s) possuem custo, mas ainda não têm preço de venda.`,
      evidence: withoutPrice.slice(0, 4).map((product) => product.name).join(", "), actionPrompt: "Mostrar produtos sem preço",
    });

    const lowMargin = products.filter((product) => {
      const cost = finite(product.costPrice); const price = finite(product.unitPrice);
      return cost > 0 && price > 0 && (price - cost) / price < 0.2;
    });
    if (lowMargin.length) addSuggestion(ideas, learning, {
      id: "pricing:low-margin", type: "pricing", priority: "high",
      title: "Revise produtos com margem bruta baixa",
      description: `${lowMargin.length} produto(s) estão com margem bruta cadastrada abaixo de 20%. Verifique taxas, perdas e custos indiretos antes de manter o preço.`,
      evidence: lowMargin.slice(0, 4).map((product) => `${product.name} (${FinanceCore.fmtPct(((product.unitPrice - product.costPrice) / product.unitPrice) * 100)})`).join(", "),
      actionPrompt: "Quais produtos estão com margem baixa?",
    });

    const lowStock = products.filter((product) => product.trackStock && finite(product.minStock) > 0 && finite(product.stockQuantity) <= finite(product.minStock));
    if (lowStock.length) addSuggestion(ideas, learning, {
      id: "stock:replenishment", type: "stock", priority: "high",
      title: "Planeje a reposição do estoque",
      description: `${lowStock.length} produto(s) atingiram ou ficaram abaixo do estoque mínimo.`,
      evidence: lowStock.slice(0, 5).map((product) => `${product.name}: ${FinanceCore.formatQuantity(product.stockQuantity, product.unit)}`).join(", "),
      actionPrompt: "Quais produtos estão acabando?",
    });

    const movements30 = (state.stockMovements || []).filter((movement) => dateWithin(movement.date, 30, now));
    const outgoingByProduct = {};
    for (const movement of movements30) {
      if (movement.type !== "out") continue;
      const item = outgoingByProduct[movement.productId] || { quantity: 0, count: 0 };
      item.quantity += finite(movement.quantity); item.count += 1; outgoingByProduct[movement.productId] = item;
    }
    const noMinimum = products.filter((product) => product.trackStock && finite(product.minStock) <= 0 && outgoingByProduct[product.id]?.count >= 3);
    if (noMinimum.length) {
      const first = noMinimum[0];
      const suggested = Math.max(1, Math.ceil((outgoingByProduct[first.id].quantity / 30) * 7));
      addSuggestion(ideas, learning, {
        id: safeId("stock:min", first.id), type: "stock", priority: "medium",
        title: `Defina estoque mínimo para ${first.name}`,
        description: `Com base nas saídas dos últimos 30 dias, um ponto inicial de segurança seria aproximadamente ${FinanceCore.formatQuantity(suggested, first.unit)}. Ajuste conforme o prazo real de reposição.`,
        evidence: `${outgoingByProduct[first.id].count} saídas e ${FinanceCore.formatQuantity(outgoingByProduct[first.id].quantity, first.unit)} consumidos no período.`,
        actionPrompt: `Definir estoque mínimo de ${first.name}`,
      });
    }

    const lossMovements = movements30.filter((movement) => /loss|perda|avaria|venc|derret|quebra/i.test(`${movement.reason} ${movement.note}`));
    if (lossMovements.length >= 2) {
      const lossCost = lossMovements.reduce((sum, movement) => sum + finite(movement.quantity) * finite(movement.unitCost), 0);
      addSuggestion(ideas, learning, {
        id: "stock:loss-review", type: "loss", priority: lossCost > 0 ? "high" : "medium",
        title: "Investigue perdas recorrentes",
        description: `Foram registradas ${lossMovements.length} ocorrências de perda nos últimos 30 dias.`,
        evidence: lossCost > 0 ? `Custo estimado das perdas: ${FinanceCore.fmtBRL(lossCost)}.` : "Cadastre custos dos itens para medir o impacto financeiro.",
        actionPrompt: "Analise minhas perdas",
      });
    }

    for (const group of Object.values(transactionGroups(state))) {
      if (group.length < 3 || matchingRecurring(state, group[0])) continue;
      const amounts = group.map((item) => finite(item.amount)).filter(Boolean);
      if (amounts.length < 3) continue;
      const average = amounts.reduce((sum, value) => sum + value, 0) / amounts.length;
      const maxVariation = Math.max(...amounts.map((value) => Math.abs(value - average) / Math.max(average, 0.01)));
      const months = new Set(group.map((item) => `${new Date(item.date).getFullYear()}-${new Date(item.date).getMonth()}`));
      if (months.size >= 2 && maxVariation <= 0.15) {
        const example = group[0];
        addSuggestion(ideas, learning, {
          id: safeId("finance:recurring", signatureForTransaction(example)), type: "automation", priority: "medium",
          title: `Automatize ${example.description || example.party || "um lançamento recorrente"}`,
          description: `Esse lançamento apareceu ${group.length} vezes com valor médio de ${FinanceCore.fmtBRL(average)}. Ele pode ser cadastrado como recorrente para reduzir trabalho manual.`,
          evidence: `${months.size} meses diferentes identificados.`, actionPrompt: `Criar recorrência de ${example.description || example.party}`,
        });
        break;
      }
    }

    const expenses90 = (state.transactions || []).filter((item) => item.type === "expense" && dateWithin(item.date, 90, now));
    const supplierTotals = {};
    let expenseTotal = 0;
    for (const item of expenses90) {
      expenseTotal += finite(item.amount);
      const party = String(item.party || "").trim();
      if (party) supplierTotals[party] = finite(supplierTotals[party]) + finite(item.amount);
    }
    const topSupplier = Object.entries(supplierTotals).sort((a, b) => b[1] - a[1])[0];
    if (topSupplier && expenses90.length >= 4 && expenseTotal > 0 && topSupplier[1] / expenseTotal >= 0.5) addSuggestion(ideas, learning, {
      id: safeId("risk:supplier", topSupplier[0]), type: "risk", priority: "medium",
      title: "Revise a concentração em um fornecedor",
      description: `${topSupplier[0]} representa ${FinanceCore.fmtPct((topSupplier[1] / expenseTotal) * 100)} das despesas identificadas nos últimos 90 dias.`,
      evidence: `${FinanceCore.fmtBRL(topSupplier[1])} de ${FinanceCore.fmtBRL(expenseTotal)}.`, actionPrompt: `Quanto paguei para ${topSupplier[0]}?`,
    });

    const income90 = (state.transactions || []).filter((item) => item.type === "income" && dateWithin(item.date, 90, now));
    const customerTotals = {}; let incomeTotal = 0;
    for (const item of income90) {
      incomeTotal += finite(item.amount); const party = String(item.party || "").trim();
      if (party) customerTotals[party] = finite(customerTotals[party]) + finite(item.amount);
    }
    const topCustomer = Object.entries(customerTotals).sort((a, b) => b[1] - a[1])[0];
    if (topCustomer && income90.length >= 4 && incomeTotal > 0 && topCustomer[1] / incomeTotal >= 0.6) addSuggestion(ideas, learning, {
      id: safeId("risk:customer", topCustomer[0]), type: "risk", priority: "medium",
      title: "Acompanhe a concentração das receitas",
      description: `${topCustomer[0]} representa ${FinanceCore.fmtPct((topCustomer[1] / incomeTotal) * 100)} das receitas identificadas nos últimos 90 dias.`,
      evidence: `${FinanceCore.fmtBRL(topCustomer[1])} de ${FinanceCore.fmtBRL(incomeTotal)}.`, actionPrompt: `Quanto recebi de ${topCustomer[0]}?`,
    });

    const uncategorized = (state.transactions || []).filter((item) => item.category === "outros" && dateWithin(item.date, 90, now));
    if (uncategorized.length >= 3) addSuggestion(ideas, learning, {
      id: "data:uncategorized", type: "data-quality", priority: "low",
      title: "Revise lançamentos sem categoria específica",
      description: `${uncategorized.length} lançamentos recentes estão em “Outros”. Categorias mais precisas melhoram relatórios e ideias futuras.`,
      evidence: uncategorized.slice(0, 3).map((item) => item.description).join(", "), actionPrompt: "Mostrar lançamentos em outros",
    });

    const recipes = (state.recipes || []).filter((recipe) => recipe.active !== false);
    const productsWithoutRecipe = products.filter((product) => product.trackStock && finite(product.unitPrice) > 0 && !recipes.some((recipe) => recipe.productId === product.id) && (state.stockMovements || []).some((movement) => movement.productId === product.id && movement.source === "production"));
    if (productsWithoutRecipe.length) addSuggestion(ideas, learning, {
      id: "production:missing-recipe", type: "production", priority: "medium",
      title: "Complete fichas técnicas de produção",
      description: `${productsWithoutRecipe.length} produto(s) tiveram movimentação de produção, mas não possuem ficha técnica ativa.`,
      evidence: productsWithoutRecipe.slice(0, 4).map((product) => product.name).join(", "), actionPrompt: "Criar ficha técnica",
    });

    if (typeof LocalTemporalMemory !== "undefined") {
      for (const temporalIdea of LocalTemporalMemory.improvementIdeas(state)) addSuggestion(ideas, learning, temporalIdea);
    }

    const priorityRank = { high: 0, medium: 1, low: 2 };
    ideas.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.title.localeCompare(b.title, "pt-BR"));
    learning.suggestions = ideas.slice(0, MAX_SUGGESTIONS);
    learning.lastAnalysisAt = nowIso();
    learning.updatedAt = learning.lastAnalysisAt;
    return clone(learning.suggestions);
  }

  function learnedItems(state) {
    const learning = ensureState(state);
    const items = [];
    for (const [key, pattern] of Object.entries(learning.patterns.partyCategories)) {
      const count = Object.values(pattern.values).reduce((sum, value) => sum + finite(value.count), 0);
      if (pattern.preferred && count >= 2 && pattern.confidence >= 0.6) {
        const [type, ...partyParts] = key.split(":");
        const party = FinanceCore.titleCase(partyParts.join(":") || "cliente/fornecedor");
        const categoryLabel = FinanceCore.labelFor(pattern.preferred, state.customCategories);
        items.push({ kind: "category", label: `${party} costuma ser classificado em ${categoryLabel}`, confidence: pattern.confidence, count, type });
      }
    }
    for (const [key, pattern] of Object.entries(learning.patterns.productUnits)) {
      const count = Object.values(pattern.values).reduce((sum, value) => sum + finite(value.count), 0);
      if (pattern.preferred && count >= 2) items.push({ kind: "unit", label: `${key} usa normalmente a unidade ${pattern.preferred}`, confidence: pattern.confidence, count });
    }
    for (const [alias, target] of Object.entries(state.memories?.productAliases || {})) items.push({ kind: "alias", label: `${alias} significa ${target}`, confidence: 1, count: 1 });
    return items.sort((a, b) => b.confidence - a.confidence || b.count - a.count).slice(0, 30);
  }

  function learnedSummary(state) {
    const learning = ensureState(state);
    if (!learning.enabled) return "O aprendizado local está desativado. Seus dados continuam funcionando normalmente.";
    const items = learnedItems(state);
    if (!items.length) return "Ainda não acumulei padrões suficientes. Eu aprendo apenas com operações confirmadas e correções feitas por você.";
    return [
      "*O que aprendi neste aparelho*",
      ...items.slice(0, 12).map((item) => `• ${item.label} (${Math.round(item.confidence * 100)}% de confiança; ${item.count} observação${item.count === 1 ? "" : "ões"})`),
      "",
      "Esses aprendizados são usados como sugestões. Nenhuma alteração importante é feita sem confirmação.",
    ].join("\n");
  }

  function ideasSummary(state, options = {}) {
    const ideas = generateIdeas(state, options);
    if (!ideas.length) return "Ainda não encontrei uma melhoria específica com evidência suficiente. Continue registrando movimentações, estoque e produção para que as análises fiquem mais úteis.";
    const labels = { high: "Alta", medium: "Média", low: "Baixa" };
    return [
      "*Ideias de melhoria baseadas nos seus dados*",
      ...ideas.slice(0, 8).flatMap((idea, index) => [
        `${index + 1}. *${idea.title}* · prioridade ${labels[idea.priority]}`,
        idea.description,
        idea.evidence ? `_Base: ${idea.evidence}_` : "",
      ].filter(Boolean)),
      "",
      "As ideias são gerenciais e usam apenas os dados armazenados neste aparelho.",
    ].join("\n");
  }

  function dismissSuggestion(state, id) {
    const learning = ensureState(state);
    if (!id) return false;
    learning.dismissed[id] = nowIso();
    learning.suggestions = learning.suggestions.filter((item) => item.id !== id);
    return true;
  }

  function forget(state, query = "all") {
    const learning = ensureState(state);
    const value = normalize(query);
    if (!value || /^(tudo|all|toda memoria|todas as memorias)$/.test(value)) {
      const enabled = learning.enabled;
      state.learning = defaultLearningState();
      state.learning.enabled = enabled;
      state.memories.partyCategories = {};
      state.memories.productAliases = {};
      state.memories.unitDefaults = {};
      state.memories.lastEntity = null;
      addEvent(state, "control", "Memória local apagada", {});
      return { removed: "all" };
    }
    let removed = 0;
    for (const bucket of Object.values(learning.patterns)) {
      for (const key of Object.keys(bucket)) {
        if (normalize(key).includes(value) || Object.keys(bucket[key].values || {}).some((item) => normalize(item).includes(value))) { delete bucket[key]; removed += 1; }
      }
    }
    for (const [key, target] of Object.entries(state.memories.partyCategories || {})) if (normalize(key).includes(value) || normalize(target).includes(value)) { delete state.memories.partyCategories[key]; removed += 1; }
    for (const [key, target] of Object.entries(state.memories.productAliases || {})) if (normalize(key).includes(value) || normalize(target).includes(value)) { delete state.memories.productAliases[key]; removed += 1; }
    addEvent(state, "control", `Memória específica removida: ${query}`, { query, removed });
    return { removed };
  }

  function setEnabled(state, enabled) {
    const learning = ensureState(state);
    learning.enabled = Boolean(enabled);
    learning.updatedAt = nowIso();
    addEvent(state, "control", learning.enabled ? "Aprendizado local ativado" : "Aprendizado local desativado", {});
    return learning.enabled;
  }

  function stats(state) {
    const learning = ensureState(state);
    const learned = learnedItems(state);
    return {
      enabled: learning.enabled,
      learnedCount: learned.length,
      eventCount: learning.events.length,
      suggestionCount: learning.suggestions.length,
      lastAnalysisAt: learning.lastAnalysisAt,
    };
  }

  return {
    VERSION,
    defaultLearningState,
    sanitizeLearning,
    ensureState,
    addEvent,
    updatePattern,
    observeTransaction,
    observeProduct,
    observeStockMovement,
    observeProduction,
    recordCorrection,
    teachPartyCategory,
    suggestedCategory,
    suggestedPaymentMethod,
    generateIdeas,
    learnedItems,
    learnedSummary,
    ideasSummary,
    dismissSuggestion,
    forget,
    setEnabled,
    stats,
  };
})();
