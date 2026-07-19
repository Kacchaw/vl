/**
 * Vértice — Memória temporal local.
 * Mantém snapshots compactos e compara períodos para descobrir mudanças reais.
 */
const LocalTemporalMemory = (() => {
  const DAY = 86400000;
  const MAX_SNAPSHOTS = 180;
  const MAX_EVENTS = 240;

  function clone(value) {
    if (globalThis.structuredClone) return globalThis.structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }
  function finite(value, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? n : fallback; }
  function dateKey(value = new Date()) {
    const date = value instanceof Date ? value : new Date(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }
  function defaultState() {
    return { version: 1, snapshots: [], intentUsage: {}, events: [], lastAnalysisAt: null, updatedAt: new Date().toISOString() };
  }
  function ensureState(state) {
    if (!state.temporalMemory || typeof state.temporalMemory !== "object") state.temporalMemory = defaultState();
    state.temporalMemory.snapshots = Array.isArray(state.temporalMemory.snapshots) ? state.temporalMemory.snapshots.slice(0, MAX_SNAPSHOTS) : [];
    state.temporalMemory.intentUsage = state.temporalMemory.intentUsage && typeof state.temporalMemory.intentUsage === "object" ? state.temporalMemory.intentUsage : {};
    state.temporalMemory.events = Array.isArray(state.temporalMemory.events) ? state.temporalMemory.events.slice(0, MAX_EVENTS) : [];
    return state.temporalMemory;
  }

  function metrics(state, reference = new Date()) {
    const monthStart = new Date(reference.getFullYear(), reference.getMonth(), 1);
    const nextMonth = new Date(reference.getFullYear(), reference.getMonth() + 1, 1);
    const month = FinanceCore.metricsForRange(state, monthStart, nextMonth);
    const stockValue = (state.products || []).filter((p) => p.active !== false && p.trackStock).reduce((sum, p) => sum + finite(p.stockQuantity) * finite(p.costPrice), 0);
    const lowStockCount = (state.products || []).filter((p) => p.active !== false && p.trackStock && finite(p.minStock) > 0 && finite(p.stockQuantity) <= finite(p.minStock)).length;
    const cutoff30 = reference.getTime() - 30 * DAY;
    const movements30 = (state.stockMovements || []).filter((m) => new Date(m.date).getTime() >= cutoff30);
    const losses30 = movements30.filter((m) => /loss|perda|avaria|venc|derret|quebr/i.test(`${m.reason || ""} ${m.note || ""}`)).reduce((sum, m) => sum + finite(m.quantity), 0);
    const production30 = (state.productionBatches || []).filter((b) => new Date(b.date || b.createdAt).getTime() >= cutoff30).reduce((sum, b) => sum + finite(b.outputQuantity), 0);
    return {
      balance: finite(FinanceCore.allTimeBalance(state)), income: finite(month.income), expense: finite(month.expense), result: finite(month.result), margin: month.margin == null ? null : finite(month.margin),
      stockValue, lowStockCount, losses30, production30,
      transactionCount: (state.transactions || []).length, productCount: (state.products || []).filter((p) => p.active !== false).length,
    };
  }

  function captureSnapshot(state, reason = "save", reference = new Date()) {
    const memory = ensureState(state);
    const key = dateKey(reference);
    const snapshot = { date: key, capturedAt: reference.toISOString(), reason: String(reason || "save").slice(0, 60), metrics: metrics(state, reference) };
    const index = memory.snapshots.findIndex((item) => item.date === key);
    if (index >= 0) memory.snapshots[index] = snapshot;
    else memory.snapshots.unshift(snapshot);
    memory.snapshots = memory.snapshots.sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_SNAPSHOTS);
    memory.updatedAt = reference.toISOString();
    return snapshot;
  }

  function observeIntent(state, intent, confidence = 0, meta = {}) {
    const memory = ensureState(state);
    const key = String(intent || "UNKNOWN");
    const item = memory.intentUsage[key] || { count: 0, successful: 0, ambiguous: 0, averageConfidence: 0, lastSeenAt: null };
    item.count += 1;
    item.ambiguous += meta.ambiguous ? 1 : 0;
    item.averageConfidence = ((item.averageConfidence * (item.count - 1)) + finite(confidence)) / item.count;
    item.lastSeenAt = new Date().toISOString();
    memory.intentUsage[key] = item;
    return item;
  }

  function observeAction(state, action, details = {}) {
    const memory = ensureState(state);
    memory.events.unshift({ id: globalThis.crypto?.randomUUID?.() || `evt_${Date.now()}`, action: String(action || "action"), details: clone(details), at: new Date().toISOString() });
    memory.events = memory.events.slice(0, MAX_EVENTS);
    const usage = memory.intentUsage[action];
    if (usage) usage.successful = finite(usage.successful) + 1;
    captureSnapshot(state, action);
  }

  function intentBoost(state, intent) {
    const item = ensureState(state).intentUsage[String(intent || "")];
    if (!item || item.count < 3) return 0;
    const successRate = item.successful / Math.max(1, item.count);
    const ambiguityRate = item.ambiguous / Math.max(1, item.count);
    return Math.max(-0.025, Math.min(0.045, Math.log10(item.count + 1) * 0.02 + successRate * 0.02 - ambiguityRate * 0.03));
  }

  function rangeMetrics(state, start, end) {
    const financial = FinanceCore.metricsForRange(state, start, end);
    const moves = (state.stockMovements || []).filter((m) => { const t = new Date(m.date).getTime(); return t >= start.getTime() && t < end.getTime(); });
    const losses = moves.filter((m) => /loss|perda|avaria|venc|derret|quebr/i.test(`${m.reason || ""} ${m.note || ""}`)).reduce((sum, m) => sum + finite(m.quantity), 0);
    const stockOut = moves.filter((m) => m.type === "out").reduce((sum, m) => sum + finite(m.quantity), 0);
    const production = (state.productionBatches || []).filter((b) => { const t = new Date(b.date || b.createdAt).getTime(); return t >= start.getTime() && t < end.getTime(); }).reduce((sum, b) => sum + finite(b.outputQuantity), 0);
    return { ...financial, losses, stockOut, production };
  }

  function change(current, previous) {
    const c = finite(current); const p = finite(previous);
    if (Math.abs(p) < 0.000001) return c === 0 ? 0 : null;
    return ((c - p) / Math.abs(p)) * 100;
  }

  function analyze(state, options = {}) {
    const days = Math.max(7, Math.min(90, Number(options.days) || 30));
    const end = options.reference ? new Date(options.reference) : new Date();
    const currentStart = new Date(end.getTime() - days * DAY);
    const previousStart = new Date(currentStart.getTime() - days * DAY);
    const current = rangeMetrics(state, currentStart, end);
    const previous = rangeMetrics(state, previousStart, currentStart);
    const signals = [];
    const add = (id, metric, delta, direction, severity, message, evidence) => signals.push({ id, metric, delta, direction, severity, message, evidence });

    const revenueDelta = change(current.income, previous.income);
    const expenseDelta = change(current.expense, previous.expense);
    const resultDelta = change(current.result, previous.result);
    const lossDelta = change(current.losses, previous.losses);
    const productionDelta = change(current.production, previous.production);

    if (revenueDelta != null && Math.abs(revenueDelta) >= 10) add("revenue", "Receitas", revenueDelta, revenueDelta > 0 ? "up" : "down", revenueDelta < -15 ? "high" : "medium", `As receitas ${revenueDelta > 0 ? "cresceram" : "caíram"} ${FinanceCore.fmtPct(Math.abs(revenueDelta))}.`, `${FinanceCore.fmtBRL(previous.income)} → ${FinanceCore.fmtBRL(current.income)}`);
    if (expenseDelta != null && Math.abs(expenseDelta) >= 10) add("expense", "Despesas", expenseDelta, expenseDelta > 0 ? "up" : "down", expenseDelta > 20 ? "high" : "medium", `As despesas ${expenseDelta > 0 ? "aumentaram" : "diminuíram"} ${FinanceCore.fmtPct(Math.abs(expenseDelta))}.`, `${FinanceCore.fmtBRL(previous.expense)} → ${FinanceCore.fmtBRL(current.expense)}`);
    if (resultDelta != null && Math.abs(resultDelta) >= 12) add("result", "Resultado", resultDelta, resultDelta > 0 ? "up" : "down", resultDelta < -20 ? "high" : "medium", `O resultado ${resultDelta > 0 ? "melhorou" : "piorou"} ${FinanceCore.fmtPct(Math.abs(resultDelta))}.`, `${FinanceCore.fmtBRL(previous.result)} → ${FinanceCore.fmtBRL(current.result)}`);
    if (lossDelta != null && lossDelta >= 20 && current.losses > 0) add("losses", "Perdas", lossDelta, "up", "high", `As perdas aumentaram ${FinanceCore.fmtPct(lossDelta)}.`, `${previous.losses.toLocaleString("pt-BR")} → ${current.losses.toLocaleString("pt-BR")}`);
    if (productionDelta != null && Math.abs(productionDelta) >= 15) add("production", "Produção", productionDelta, productionDelta > 0 ? "up" : "down", "medium", `A produção ${productionDelta > 0 ? "cresceu" : "caiu"} ${FinanceCore.fmtPct(Math.abs(productionDelta))}.`, `${previous.production.toLocaleString("pt-BR")} → ${current.production.toLocaleString("pt-BR")}`);
    if (expenseDelta != null && revenueDelta != null && expenseDelta > revenueDelta + 10 && current.expense > 0) add("cost-pressure", "Pressão de custos", expenseDelta - revenueDelta, "risk", "high", "As despesas estão crescendo mais rápido do que as receitas.", `Receitas ${FinanceCore.fmtPct(revenueDelta)} · despesas ${FinanceCore.fmtPct(expenseDelta)}`);

    const memory = ensureState(state);
    memory.lastAnalysisAt = new Date().toISOString();
    return { days, current, previous, changes: { revenue: revenueDelta, expense: expenseDelta, result: resultDelta, losses: lossDelta, production: productionDelta }, signals };
  }

  function summary(state, options = {}) {
    const report = analyze(state, options);
    const lines = [`*Evolução dos últimos ${report.days} dias*`];
    if (!report.current.count && !report.previous.count && !report.current.production && !report.current.stockOut) return `${lines[0]}\nAinda não há histórico suficiente para comparar períodos. Continue registrando as operações.`;
    lines.push(`Receitas: *${FinanceCore.fmtBRL(report.current.income)}*`, `Despesas: *${FinanceCore.fmtBRL(report.current.expense)}*`, `Resultado: *${FinanceCore.fmtBRL(report.current.result)}*`);
    if (report.signals.length) {
      lines.push("", "*Mudanças relevantes*");
      report.signals.slice(0, 5).forEach((signal) => lines.push(`• ${signal.message} ${signal.evidence ? `(${signal.evidence})` : ""}`));
    } else lines.push("", "Não identifiquei mudança relevante acima dos limites atuais.");
    return lines.join("\n");
  }

  function improvementIdeas(state) {
    return analyze(state).signals.filter((s) => s.severity === "high").map((signal) => ({
      id: `temporal:${signal.id}`, type: "trend", priority: signal.severity === "high" ? "high" : "medium",
      title: signal.metric === "Pressão de custos" ? "Controle o crescimento das despesas" : `Acompanhe a tendência de ${signal.metric.toLowerCase()}`,
      description: signal.message, evidence: signal.evidence, actionPrompt: "Mostrar tendências do negócio",
    }));
  }

  return { ensureState, captureSnapshot, observeIntent, observeAction, intentBoost, analyze, summary, improvementIdeas, metrics };
})();
