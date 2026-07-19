/**
 * Vértice Core
 * Regras financeiras puras e utilitários compartilhados.
 * Nenhuma função deste arquivo acessa rede ou altera o armazenamento.
 */
const FinanceCore = (() => {
  const SCHEMA_VERSION = 23;

  const CATEGORY_DEFINITIONS = {
    vendas: { label: "Vendas", kind: "income", keywords: ["venda", "vendi", "faturamento", "pedido", "cliente"] },
    servicos: { label: "Serviços", kind: "income", keywords: ["serviço", "servico", "prestação", "prestacao", "honorário", "honorario"] },
    outras_receitas: { label: "Outras receitas", kind: "income", keywords: ["receita", "rendimento", "juros", "reembolso"] },
    fornecedores: { label: "Fornecedores e insumos", kind: "expense", keywords: ["fornecedor", "insumo", "mercadoria", "matéria-prima", "materia-prima", "estoque", "embalagem"] },
    folha: { label: "Pessoal e pró-labore", kind: "expense", keywords: ["salário", "salario", "funcionário", "funcionario", "folha", "pró-labore", "pro-labore", "benefício", "beneficio"] },
    impostos: { label: "Impostos e taxas", kind: "expense", keywords: ["imposto", "tributo", "das", "simples nacional", "taxa", "alvará", "alvara"] },
    aluguel: { label: "Aluguel e estrutura", kind: "expense", keywords: ["aluguel", "condomínio", "condominio", "iptu", "reforma", "manutenção", "manutencao"] },
    utilidades: { label: "Água, energia e internet", kind: "expense", keywords: ["luz", "energia", "água", "agua", "internet", "telefone", "celular", "gás", "gas"] },
    marketing: { label: "Marketing e vendas", kind: "expense", keywords: ["marketing", "anúncio", "anuncio", "tráfego", "trafego", "publicidade", "impulsionamento"] },
    transporte: { label: "Transporte e logística", kind: "expense", keywords: ["combustível", "combustivel", "gasolina", "frete", "entrega", "uber", "pedágio", "pedagio", "estacionamento"] },
    equipamentos: { label: "Equipamentos e tecnologia", kind: "expense", keywords: ["equipamento", "máquina", "maquina", "computador", "impressora", "software", "sistema", "licença", "licenca"] },
    financeiro: { label: "Tarifas e serviços financeiros", kind: "expense", keywords: ["tarifa", "juros", "banco", "maquininha", "cartão", "cartao", "taxa de cartão", "taxa de cartao"] },
    profissional: { label: "Serviços profissionais", kind: "expense", keywords: ["contador", "advogado", "consultoria", "honorário", "honorario"] },
    outros: { label: "Outros", kind: "both", keywords: [] },
  };

  const normalize = (value) => String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  function parseAmount(raw) {
    if (raw == null) return null;
    let value = String(raw).trim().replace(/r\$\s*/gi, "").replace(/\s/g, "");
    if (!value) return null;
    value = value.replace(/[^\d,.-]/g, "");
    const negative = value.startsWith("-");
    value = value.replace(/-/g, "");

    if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(value)) {
      value = value.replace(/\./g, "").replace(",", ".");
    } else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(value)) {
      value = value.replace(/,/g, "");
    } else if (value.includes(",") && !value.includes(".")) {
      value = value.replace(",", ".");
    } else if (value.includes(",") && value.includes(".")) {
      const lastComma = value.lastIndexOf(",");
      const lastDot = value.lastIndexOf(".");
      value = lastComma > lastDot
        ? value.replace(/\./g, "").replace(",", ".")
        : value.replace(/,/g, "");
    }

    const number = Number(value);
    if (!Number.isFinite(number)) return null;
    return negative ? -Math.abs(number) : Math.abs(number);
  }

  const fmtBRL = (value) => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const fmtPct = (value, digits = 1) => Number.isFinite(value) ? `${value.toFixed(digits).replace(".", ",")}%` : "—";
  const monthKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const isValidDate = (value) => Number.isFinite(new Date(value).getTime());
  const safeDate = (value, fallback = new Date()) => isValidDate(value) ? new Date(value) : new Date(fallback);
  const dateInputValue = (value = new Date()) => safeDate(value).toISOString().slice(0, 10);
  const displayDate = (value) => safeDate(value).toLocaleDateString("pt-BR");
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function labelFor(category, customCategories = {}) {
    return customCategories?.[category]?.label || CATEGORY_DEFINITIONS[category]?.label || titleCase(category || "Outros");
  }

  function titleCase(value) {
    return String(value || "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean)
      .map((word) => {
        // Preserve siglas and short all-uppercase commercial names (QA, PIX, SKU).
        if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9]{2,6}$/.test(word)) return word;
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      })
      .join(" ");
  }

  function resolveCategory(text, type = "expense", customCategories = {}) {
    const normalized = normalize(text);
    if (!normalized) return "outros";

    for (const [key, definition] of Object.entries(customCategories || {})) {
      const candidates = [key, definition?.label, ...(definition?.keywords || [])].filter(Boolean).map(normalize);
      if (candidates.some((candidate) => normalized === candidate || normalized.includes(candidate))) return key;
    }

    for (const [key, definition] of Object.entries(CATEGORY_DEFINITIONS)) {
      if (definition.kind !== "both" && definition.kind !== type) continue;
      const candidates = [key, definition.label, ...definition.keywords].map(normalize);
      if (candidates.some((candidate) => candidate && (normalized === candidate || normalized.includes(candidate)))) return key;
    }
    return "outros";
  }

  function currentMonthRange(offset = 0) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 1);
    return { start, end };
  }

  function filterByRange(transactions, start, end) {
    return (transactions || []).filter((transaction) => {
      const date = safeDate(transaction.date);
      return date >= start && date < end;
    });
  }

  function isSettledTransaction(transaction, reference = new Date()) {
    return transaction?.status !== "pending" && !transaction?.voidedAt && dateInputValue(transaction?.date) <= dateInputValue(reference);
  }

  function settledTransactions(transactions, reference = new Date()) {
    return (transactions || []).filter((transaction) => isSettledTransaction(transaction, reference));
  }

  function totals(transactions) {
    return (transactions || []).reduce((acc, transaction) => {
      const amount = Math.abs(Number(transaction.amount) || 0);
      if (transaction.type === "income") acc.income += amount;
      else acc.expense += amount;
      return acc;
    }, { income: 0, expense: 0, result: 0, margin: null });
  }

  function periodMetrics(state, offset = 0) {
    const range = currentMonthRange(offset);
    const periodTransactions = settledTransactions(filterByRange(state.transactions, range.start, range.end));
    const result = totals(periodTransactions);
    result.result = result.income - result.expense;
    result.margin = result.income > 0 ? (result.result / result.income) * 100 : null;
    result.count = periodTransactions.length;
    result.start = range.start;
    result.end = range.end;
    return result;
  }

  function metricsForRange(state, start, end) {
    const periodTransactions = settledTransactions(filterByRange(state.transactions, start, end));
    const result = totals(periodTransactions);
    result.result = result.income - result.expense;
    result.margin = result.income > 0 ? (result.result / result.income) * 100 : null;
    result.count = periodTransactions.length;
    result.start = new Date(start);
    result.end = new Date(end);
    return result;
  }

  function categoryTotalsForRange(state, start, end, type = null) {
    const output = {};
    for (const transaction of settledTransactions(filterByRange(state.transactions, start, end))) {
      if (type && transaction.type !== type) continue;
      const key = transaction.category || (transaction.type === "income" ? "outras_receitas" : "outros");
      if (!output[key]) output[key] = { income: 0, expense: 0, count: 0 };
      output[key][transaction.type] += Math.abs(Number(transaction.amount) || 0);
      output[key].count += 1;
    }
    return output;
  }

  function partyTotalsForRange(state, start, end, query = "", type = null) {
    const normalizedQuery = normalize(query);
    const matches = settledTransactions(filterByRange(state.transactions, start, end)).filter((transaction) => {
      if (type && transaction.type !== type) return false;
      if (!normalizedQuery) return true;
      const haystack = normalize(`${transaction.party || ""} ${transaction.description || ""}`);
      return haystack.includes(normalizedQuery) || normalizedQuery.includes(normalize(transaction.party || "__none__"));
    });
    const summary = totals(matches);
    summary.result = summary.income - summary.expense;
    summary.count = matches.length;
    summary.matches = matches;
    return summary;
  }

  function cashProjection(state, days = 30) {
    const horizon = Math.min(365, Math.max(1, Number(days) || 30));
    const currentBalance = allTimeBalance(state);
    const now = new Date();
    const end = new Date(now.getTime() + horizon * 86400000);
    const pending = (state.transactions || []).filter((item) => item.status === "pending" && safeDate(item.date) >= now && safeDate(item.date) <= end);
    const pendingTotals = totals(pending);
    const recurringValues = (state.recurring || []).reduce((acc, item) => {
      const amount = Math.abs(Number(item.amount) || 0);
      const projected = amount * (item.frequency === "weekly" ? horizon / 7 : horizon / 30);
      if (item.type === "income") acc.income += projected; else acc.expense += projected;
      return acc;
    }, { income: 0, expense: 0 });
    const monthlyIncome = recurringValues.income * 30 / horizon;
    const monthlyExpense = recurringValues.expense * 30 / horizon;
    const recurringIncome = recurringValues.income;
    const recurringExpense = recurringValues.expense;
    const projectedIncome = pendingTotals.income + recurringIncome;
    const projectedExpense = pendingTotals.expense + recurringExpense;
    const projectedBalance = currentBalance + projectedIncome - projectedExpense;
    return {
      horizon, currentBalance, projectedIncome, projectedExpense, projectedBalance,
      monthlyIncome, monthlyExpense, pendingIncome: pendingTotals.income,
      pendingExpense: pendingTotals.expense, recurringIncome, recurringExpense,
    };
  }

  function partyRanking(state, start, end, type = "income") {
    const output = {};
    for (const transaction of settledTransactions(filterByRange(state.transactions, start, end))) {
      if (transaction.type !== type) continue;
      const party = String(transaction.party || transaction.description || "Não informado").trim();
      const key = normalize(party) || "nao_informado";
      if (!output[key]) output[key] = { label: party, value: 0, count: 0 };
      output[key].value += Math.abs(Number(transaction.amount) || 0);
      output[key].count += 1;
    }
    return Object.values(output).sort((a, b) => b.value - a.value);
  }

  function allTimeBalance(state) {
    const settled = settledTransactions(state.transactions || []);
    const totalsAll = totals(settled);
    return Number(state.company?.initialBalance || 0) + totalsAll.income - totalsAll.expense;
  }

  function change(current, previous) {
    if (!Number.isFinite(previous) || previous === 0) return null;
    return ((current - previous) / Math.abs(previous)) * 100;
  }

  function expensesByCategory(state, offset = 0) {
    const range = currentMonthRange(offset);
    const output = {};
    for (const transaction of settledTransactions(filterByRange(state.transactions, range.start, range.end))) {
      if (transaction.type !== "expense") continue;
      output[transaction.category || "outros"] = (output[transaction.category || "outros"] || 0) + Math.abs(Number(transaction.amount) || 0);
    }
    return Object.entries(output).sort((a, b) => b[1] - a[1]);
  }

  function incomeByCategory(state, offset = 0) {
    const range = currentMonthRange(offset);
    const output = {};
    for (const transaction of settledTransactions(filterByRange(state.transactions, range.start, range.end))) {
      if (transaction.type !== "income") continue;
      output[transaction.category || "outras_receitas"] = (output[transaction.category || "outras_receitas"] || 0) + Math.abs(Number(transaction.amount) || 0);
    }
    return Object.entries(output).sort((a, b) => b[1] - a[1]);
  }

  function monthlySeries(state, months = 6) {
    const output = [];
    const now = new Date();
    for (let index = months - 1; index >= 0; index -= 1) {
      const reference = new Date(now.getFullYear(), now.getMonth() - index, 1);
      const offset = (reference.getFullYear() - now.getFullYear()) * 12 + (reference.getMonth() - now.getMonth());
      const metrics = periodMetrics(state, offset);
      output.push({
        key: monthKey(reference),
        label: reference.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
        fullLabel: reference.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
        ...metrics,
      });
    }
    return output;
  }

  function duplicateCandidates(state) {
    const seen = new Map();
    const duplicates = [];
    for (const transaction of [...settledTransactions(state.transactions || [])].filter((item) => !item.reversal && !item.reversedAt).sort((a, b) => new Date(a.date) - new Date(b.date))) {
      const date = dateInputValue(transaction.date);
      const key = [transaction.type, Number(transaction.amount || 0).toFixed(2), normalize(transaction.description), date].join("|");
      if (seen.has(key)) duplicates.push([seen.get(key), transaction]);
      else seen.set(key, transaction);
    }
    return duplicates;
  }

  function healthScore(state) {
    const current = periodMetrics(state, 0);
    const previous = periodMetrics(state, -1);
    const balance = allTimeBalance(state);
    let score = 65;
    const reasons = [];

    if (!current.count && !(state.transactions || []).length) {
      return { score: 0, label: "Sem dados", tone: "neutral", summary: "Registre receitas e despesas para gerar um diagnóstico confiável.", reasons: [] };
    }

    if (current.result > 0) { score += 14; reasons.push("resultado mensal positivo"); }
    else if (current.result < 0) { score -= 22; reasons.push("resultado mensal negativo"); }

    if (current.margin != null) {
      if (current.margin >= 20) score += 10;
      else if (current.margin < 5) score -= 10;
    }

    if (balance < 0) { score -= 18; reasons.push("saldo acumulado negativo"); }
    else if (balance > current.expense) score += 6;

    const revenueChange = change(current.income, previous.income);
    const expenseChange = change(current.expense, previous.expense);
    if (revenueChange != null && expenseChange != null) {
      if (revenueChange > expenseChange) score += 5;
      else if (expenseChange - revenueChange > 10) { score -= 8; reasons.push("despesas crescendo acima das receitas"); }
    }

    const projection = cashProjection(state, 30);
    if (projection.projectedBalance < 0) { score -= 12; reasons.push("projeção de caixa negativa"); }
    const recurringBurden = current.income > 0 ? ((projection.monthlyExpense / current.income) * 100) : null;
    if (recurringBurden != null && recurringBurden > 70) { score -= 8; reasons.push("custos fixos elevados"); }

    if (duplicateCandidates(state).length) { score -= 5; reasons.push("possíveis lançamentos duplicados"); }

    score = Math.round(clamp(score, 0, 100));
    const label = score >= 85 ? "Excelente" : score >= 70 ? "Saudável" : score >= 50 ? "Atenção" : "Crítica";
    const tone = score >= 70 ? "positive" : score >= 50 ? "warning" : "negative";
    const summary = reasons.length
      ? `O principal ponto observado é ${reasons[0]}.`
      : "Os indicadores atuais estão equilibrados, sem alertas críticos detectados.";
    return { score, label, tone, summary, reasons };
  }

  function insights(state) {
    const current = periodMetrics(state, 0);
    const previous = periodMetrics(state, -1);
    const balance = allTimeBalance(state);
    const categoryExpenses = expensesByCategory(state, 0);
    const items = [];

    if (!current.count && !(state.transactions || []).length) {
      return [{ type: "info", title: "Comece pelos dados básicos", text: "Registre as principais receitas e despesas. O agente passará a comparar períodos e apontar riscos automaticamente." }];
    }

    if (current.result < 0) {
      items.push({ type: "danger", title: "Resultado negativo no mês", text: `As despesas superam as receitas em ${fmtBRL(Math.abs(current.result))}. Revise os maiores gastos antes de assumir novos compromissos.` });
    } else if (current.result > 0) {
      items.push({ type: "success", title: "Mês com resultado positivo", text: `O resultado gerencial atual é ${fmtBRL(current.result)}, com margem de ${fmtPct(current.margin)}.` });
    }

    if (balance < 0) items.push({ type: "danger", title: "Saldo acumulado negativo", text: `O saldo estimado está em ${fmtBRL(balance)}. Priorize liquidez e renegociação de vencimentos.` });

    const expenseChange = change(current.expense, previous.expense);
    const revenueChange = change(current.income, previous.income);
    if (expenseChange != null && expenseChange > 15) {
      items.push({ type: "warning", title: "Despesas em alta", text: `As despesas cresceram ${fmtPct(expenseChange)} em relação ao mês anterior${revenueChange != null ? `, enquanto as receitas variaram ${fmtPct(revenueChange)}` : ""}.` });
    }

    if (categoryExpenses.length && current.expense > 0) {
      const [category, value] = categoryExpenses[0];
      const share = (value / current.expense) * 100;
      if (share >= 35) items.push({ type: "info", title: "Concentração de despesas", text: `${labelFor(category, state.customCategories)} representa ${fmtPct(share)} das despesas do mês.` });
    }

    const overruns = Object.entries(state.budgets || {}).filter(([category, budget]) => {
      const spent = Object.fromEntries(categoryExpenses)[category] || 0;
      return Number(budget) > 0 && spent > Number(budget);
    });
    if (overruns.length) {
      const [category, budget] = overruns[0];
      const spent = Object.fromEntries(categoryExpenses)[category] || 0;
      items.push({ type: "warning", title: "Orçamento ultrapassado", text: `${labelFor(category, state.customCategories)} está ${fmtBRL(spent - budget)} acima do limite mensal.` });
    }

    const projection = cashProjection(state, 30);
    if (projection.projectedBalance < 0) {
      items.push({ type: "danger", title: "Risco de caixa nos próximos 30 dias", text: `A projeção baseada em compromissos e recorrências indica saldo de ${fmtBRL(projection.projectedBalance)}.` });
    }

    const ranking = partyRanking(state, current.start, current.end, "income");
    if (ranking.length && current.income > 0) {
      const concentration = (ranking[0].value / current.income) * 100;
      if (concentration >= 50) items.push({ type: "warning", title: "Receita concentrada", text: `${ranking[0].label} representa ${fmtPct(concentration)} das receitas do período.` });
    }

    if (current.income > 0 && projection.monthlyExpense > 0) {
      const burden = (projection.monthlyExpense / current.income) * 100;
      if (burden >= 60) items.push({ type: "warning", title: "Comprometimento por custos fixos", text: `As despesas recorrentes equivalem a ${fmtPct(burden)} das receitas atuais.` });
    }

    const inventory = inventorySummary(state);
    if (inventory.outOfStock.length) {
      const names = inventory.outOfStock.slice(0, 3).map((product) => product.name).join(", ");
      items.push({ type: "danger", title: "Produto sem estoque", text: `${inventory.outOfStock.length} produto(s) zerado(s): ${names}${inventory.outOfStock.length > 3 ? "…" : ""}.` });
    } else if (inventory.lowStock.length) {
      const names = inventory.lowStock.slice(0, 3).map((product) => product.name).join(", ");
      items.push({ type: "warning", title: "Reposição necessária", text: `${inventory.lowStock.length} produto(s) com estoque baixo: ${names}${inventory.lowStock.length > 3 ? "…" : ""}.` });
    }

    const duplicates = duplicateCandidates(state);
    if (duplicates.length) items.push({ type: "warning", title: "Possível duplicidade", text: `Identifiquei ${duplicates.length} par(es) de lançamentos muito semelhantes. Revise antes de fechar o mês.` });

    return items.slice(0, 6);
  }

  function managementStatement(state, offset = 0) {
    const metrics = periodMetrics(state, offset);
    const expenses = expensesByCategory(state, offset);
    return {
      revenue: metrics.income,
      variableCosts: expenses.filter(([category]) => ["fornecedores", "transporte", "financeiro"].includes(category)).reduce((sum, [, value]) => sum + value, 0),
      operatingExpenses: expenses.filter(([category]) => !["fornecedores", "transporte", "financeiro", "impostos"].includes(category)).reduce((sum, [, value]) => sum + value, 0),
      taxes: expenses.find(([category]) => category === "impostos")?.[1] || 0,
      totalExpenses: metrics.expense,
      result: metrics.result,
      margin: metrics.margin,
    };
  }

  function averageMonthlyResult(state, months = 3) {
    const metrics = [];
    for (let offset = 0; offset > -months; offset -= 1) {
      const period = periodMetrics(state, offset);
      if (period.count) metrics.push(period);
    }
    if (!metrics.length) return null;
    return metrics.reduce((sum, item) => sum + item.result, 0) / metrics.length;
  }

  function simulatePurchase(state, amount) {
    const value = Math.abs(Number(amount) || 0);
    const balance = allTimeBalance(state);
    const averageResult = averageMonthlyResult(state, 3);
    return {
      amount: value,
      currentBalance: balance,
      projectedBalance: balance - value,
      averageResult,
      monthsOfResult: averageResult > 0 ? value / averageResult : null,
      viable: value > 0 && balance - value >= 0,
    };
  }

  function simulateHiring(state, monthlyCost) {
    const cost = Math.abs(Number(monthlyCost) || 0);
    const averageResult = averageMonthlyResult(state, 3);
    return {
      monthlyCost: cost,
      averageResult,
      projectedResult: averageResult == null ? null : averageResult - cost,
      commitment: averageResult > 0 ? (cost / averageResult) * 100 : null,
      viable: averageResult != null && averageResult - cost >= 0,
    };
  }


  const UNIT_DEFINITIONS = {
    unidade: { label: "Unidade", plural: "Unidades", dimension: "count", factor: 1, aliases: ["unidade", "unidades", "un", "und", "item", "itens"] },
    caixa: { label: "Caixa", plural: "Caixas", dimension: "box", factor: 1, aliases: ["caixa", "caixas", "cx"] },
    pacote: { label: "Pacote", plural: "Pacotes", dimension: "package", factor: 1, aliases: ["pacote", "pacotes", "pct"] },
    kg: { label: "Quilograma", plural: "Quilogramas", dimension: "mass", factor: 1000, aliases: ["kg", "quilo", "quilos", "quilograma", "quilogramas"] },
    grama: { label: "Grama", plural: "Gramas", dimension: "mass", factor: 1, aliases: ["g", "grama", "gramas"] },
    litro: { label: "Litro", plural: "Litros", dimension: "volume", factor: 1000, aliases: ["l", "lt", "litro", "litros"] },
    ml: { label: "Mililitro", plural: "Mililitros", dimension: "volume", factor: 1, aliases: ["ml", "mililitro", "mililitros"] },
  };

  function normalizeUnit(raw, fallback = "unidade") {
    const value = normalize(raw).replace(/\./g, "");
    for (const [key, definition] of Object.entries(UNIT_DEFINITIONS)) {
      if (key === value || definition.aliases.some((alias) => normalize(alias) === value)) return key;
    }
    return fallback;
  }

  function unitLabel(raw) {
    const unit = normalizeUnit(raw);
    return UNIT_DEFINITIONS[unit]?.label || titleCase(unit);
  }

  function convertQuantity(quantity, fromUnit, toUnit) {
    const value = Number(quantity);
    if (!Number.isFinite(value)) return null;
    const from = UNIT_DEFINITIONS[normalizeUnit(fromUnit)];
    const to = UNIT_DEFINITIONS[normalizeUnit(toUnit)];
    if (!from || !to || from.dimension !== to.dimension) return null;
    return (value * from.factor) / to.factor;
  }

  function formatQuantity(quantity, unit = "unidade", digits = 3) {
    const value = Number(quantity || 0);
    const formatted = value.toLocaleString("pt-BR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits,
    });
    const definition = UNIT_DEFINITIONS[normalizeUnit(unit)];
    const label = Math.abs(value - 1) < 1e-9 ? definition?.label : (definition?.plural || definition?.label);
    return `${formatted} ${String(label || unit).toLowerCase()}`;
  }

  function inventorySummary(state) {
    const products = (state.products || []).filter((product) => product.active !== false);
    const tracked = products.filter((product) => product.trackStock !== false);
    const totalUnits = tracked.reduce((sum, product) => sum + Math.max(0, Number(product.stockQuantity) || 0), 0);
    const costValue = tracked.reduce((sum, product) => sum + Math.max(0, Number(product.stockQuantity) || 0) * Math.max(0, Number(product.costPrice) || 0), 0);
    const retailValue = tracked.reduce((sum, product) => sum + Math.max(0, Number(product.stockQuantity) || 0) * Math.max(0, Number(product.unitPrice) || 0), 0);
    const lowStock = tracked.filter((product) => Number(product.stockQuantity || 0) > 0 && Number(product.stockQuantity || 0) <= Number(product.minStock || 0));
    const outOfStock = tracked.filter((product) => Number(product.stockQuantity || 0) <= 0);
    return {
      products: products.length,
      trackedProducts: tracked.length,
      totalUnits,
      costValue,
      retailValue,
      potentialMargin: retailValue - costValue,
      lowStock,
      outOfStock,
      alertCount: lowStock.length + outOfStock.length,
    };
  }

  function productStockStatus(product) {
    if (product?.trackStock === false) return { key: "untracked", label: "Sem controle", tone: "neutral" };
    const quantity = Number(product?.stockQuantity || 0);
    const minimum = Math.max(0, Number(product?.minStock || 0));
    if (quantity <= 0) return { key: "out", label: "Sem estoque", tone: "danger" };
    if (quantity <= minimum) return { key: "low", label: "Estoque baixo", tone: "warning" };
    return { key: "ok", label: "Disponível", tone: "positive" };
  }


  function productionSummary(state) {
    const recipes = (state.recipes || []).filter((recipe) => recipe.active !== false);
    const batches = (state.productionBatches || []).filter((batch) => !batch.reversedAt);
    const last30 = batches.filter((batch) => {
      const ts = new Date(batch.date || batch.createdAt).getTime();
      return Number.isFinite(ts) && ts >= Date.now() - 30 * 86400000;
    });
    return {
      recipes: recipes.length,
      batches: batches.length,
      producedLast30: last30.reduce((sum, batch) => sum + Math.max(0, Number(batch.outputQuantity) || 0), 0),
      costLast30: last30.reduce((sum, batch) => sum + Math.max(0, Number(batch.totalCost) || 0), 0),
    };
  }

  function buildContextSummary(state) {
    const current = periodMetrics(state, 0);
    const previous = periodMetrics(state, -1);
    const health = healthScore(state);
    const categories = expensesByCategory(state, 0).slice(0, 5)
      .map(([category, value]) => `${labelFor(category, state.customCategories)}: ${fmtBRL(value)}`)
      .join("; ") || "sem despesas classificadas";
    return [
      `Perfil: ${state.company?.name || "Meu espaço"}. Tipo de uso: ${state.company?.usageType || "personal"}. Área: ${state.company?.segment || "não informada"}.`,
      `Mês atual — receitas ${fmtBRL(current.income)}, despesas ${fmtBRL(current.expense)}, resultado ${fmtBRL(current.result)}, margem ${fmtPct(current.margin)}.`,
      `Mês anterior — receitas ${fmtBRL(previous.income)}, despesas ${fmtBRL(previous.expense)}, resultado ${fmtBRL(previous.result)}.`,
      `Saldo acumulado estimado: ${fmtBRL(allTimeBalance(state))}. Saúde financeira: ${health.score}/100 (${health.label}).`,
      `Maiores despesas: ${categories}.`,
      (() => { const inventory = inventorySummary(state); return `Estoque — ${inventory.products} produto(s), ${inventory.totalUnits} unidade(s), valor de custo ${fmtBRL(inventory.costValue)}, ${inventory.alertCount} alerta(s).`; })(),
      (() => { const production = productionSummary(state); return `Produção — ${production.recipes} ficha(s) técnica(s), ${production.batches} lote(s) registrado(s), custo dos últimos 30 dias ${fmtBRL(production.costLast30)}.`; })(),
    ].join("\n");
  }

  return {
    SCHEMA_VERSION,
    CATEGORY_DEFINITIONS,
    normalize,
    parseAmount,
    UNIT_DEFINITIONS,
    normalizeUnit,
    unitLabel,
    convertQuantity,
    formatQuantity,
    fmtBRL,
    fmtPct,
    monthKey,
    dateInputValue,
    displayDate,
    labelFor,
    titleCase,
    resolveCategory,
    currentMonthRange,
    filterByRange,
    settledTransactions,
    periodMetrics,
    metricsForRange,
    categoryTotalsForRange,
    partyTotalsForRange,
    cashProjection,
    partyRanking,
    allTimeBalance,
    change,
    expensesByCategory,
    incomeByCategory,
    monthlySeries,
    duplicateCandidates,
    healthScore,
    insights,
    managementStatement,
    averageMonthlyResult,
    simulatePurchase,
    simulateHiring,
    inventorySummary,
    productStockStatus,
    productionSummary,
    buildContextSummary,
  };
})();
