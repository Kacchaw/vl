/**
 * Regras profissionais e empresariais puras do Vértice.
 * Não acessa DOM, rede ou armazenamento.
 */
const EnterpriseCore = (() => {
  const PAYMENT_METHODS = ["PIX", "Dinheiro", "Cartão de débito", "Cartão de crédito", "Boleto", "Transferência", "Outro"];
  const DEFAULT_COST_CENTERS = [
    { id: "administrativo", name: "Administrativo", active: true },
    { id: "comercial", name: "Comercial", active: true },
    { id: "producao", name: "Produção", active: true },
    { id: "logistica", name: "Logística", active: true },
  ];

  const money = (value) => Math.max(0, Number(value) || 0);
  const dateOnly = (value = new Date()) => FinanceCore.dateInputValue(value);
  const todayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

  function obligationStatus(obligation, reference = new Date()) {
    if (obligation?.status === "cancelled") return "cancelled";
    const amount = money(obligation?.amount);
    if (obligation?.status === "paid" || (amount > 0 && money(obligation?.paidAmount) >= amount)) return "paid";
    const due = new Date(`${dateOnly(obligation?.dueDate)}T23:59:59`);
    const ref = new Date(reference);
    if (Number.isFinite(due.getTime()) && due < ref) return "overdue";
    if (money(obligation?.paidAmount) > 0) return "partial";
    return "pending";
  }

  function obligationsSummary(state, reference = new Date()) {
    const list = (state.obligations || []).filter((item) => obligationStatus(item, reference) !== "cancelled");
    const open = list.filter((item) => !["paid", "cancelled"].includes(obligationStatus(item, reference)));
    const remaining = (item) => Math.max(0, money(item.amount) - money(item.paidAmount));
    const receivable = open.filter((item) => item.type === "receivable");
    const payable = open.filter((item) => item.type === "payable");
    const overdue = open.filter((item) => obligationStatus(item, reference) === "overdue");
    return {
      receivable: receivable.reduce((sum, item) => sum + remaining(item), 0),
      payable: payable.reduce((sum, item) => sum + remaining(item), 0),
      overdue: overdue.reduce((sum, item) => sum + remaining(item), 0),
      receivableCount: receivable.length,
      payableCount: payable.length,
      overdueCount: overdue.length,
      openCount: open.length,
    };
  }

  function upcomingObligations(state, days = 30, reference = new Date()) {
    const start = new Date(reference); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + Math.max(1, Number(days) || 30)); end.setHours(23, 59, 59, 999);
    return (state.obligations || [])
      .filter((item) => !["paid", "cancelled"].includes(obligationStatus(item, reference)))
      // Contas vencidas continuam compondo o caixa projetado até serem quitadas/canceladas.
      .filter((item) => { const due = new Date(`${dateOnly(item.dueDate)}T12:00:00`); return due <= end; })
      .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)) || a.description.localeCompare(b.description, "pt-BR"));
  }

  function cashForecast(state, days = 30) {
    const balance = FinanceCore.allTimeBalance(state);
    const upcoming = upcomingObligations(state, days);
    const inflow = upcoming.filter((item) => item.type === "receivable").reduce((sum, item) => sum + Math.max(0, money(item.amount) - money(item.paidAmount)), 0);
    const outflow = upcoming.filter((item) => item.type === "payable").reduce((sum, item) => sum + Math.max(0, money(item.amount) - money(item.paidAmount)), 0);
    return { balance, inflow, outflow, projected: balance + inflow - outflow, days, events: upcoming.length };
  }

  function salesInRange(state, start, end) {
    return (state.sales || []).filter((sale) => sale.status !== "cancelled").filter((sale) => {
      const date = new Date(sale.date || sale.createdAt);
      return date >= start && date < end;
    });
  }

  function salesMetrics(state, offset = 0) {
    const { start, end } = FinanceCore.currentMonthRange(offset);
    const sales = salesInRange(state, start, end);
    const revenue = sales.reduce((sum, sale) => sum + money(sale.total), 0);
    const cost = sales.reduce((sum, sale) => sum + money(sale.costTotal), 0);
    const grossProfit = revenue - cost;
    const margin = revenue > 0 ? grossProfit / revenue * 100 : null;
    const pending = sales.reduce((sum, sale) => {
      if (sale.paymentStatus === "paid" || sale.paymentStatus === "cancelled") return sum;
      const obligation = sale.obligationId ? (state.obligations || []).find((item) => item.id === sale.obligationId) : null;
      return sum + (obligation ? Math.max(0, money(obligation.amount) - money(obligation.paidAmount)) : Math.max(0, money(sale.total) - money(sale.paidAmount)));
    }, 0);
    return { count: sales.length, revenue, cost, grossProfit, margin, averageTicket: sales.length ? revenue / sales.length : 0, pending, sales };
  }

  function topProducts(state, months = 3) {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - Math.max(0, months - 1), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const map = new Map();
    salesInRange(state, start, end).forEach((sale) => (sale.items || []).forEach((item) => {
      const key = item.productId || FinanceCore.normalize(item.name);
      const current = map.get(key) || { productId: item.productId || "", name: item.name || "Produto", quantity: 0, revenue: 0, cost: 0 };
      current.quantity += Number(item.quantity || 0);
      current.revenue += money(item.total);
      current.cost += money(item.costPrice) * Number(item.quantity || 0);
      map.set(key, current);
    }));
    return [...map.values()].sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity);
  }

  function calculateSale(state, rawItems, discount = 0) {
    const grouped = new Map();
    for (const raw of rawItems || []) {
      const product = (state.products || []).find((item) => item.id === raw.productId && item.active !== false);
      if (!product) throw new Error("SALE_PRODUCT_NOT_FOUND");
      const quantity = Number(raw.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("SALE_INVALID_QUANTITY");
      const hasExplicitPrice = Object.prototype.hasOwnProperty.call(raw || {}, "unitPrice") && raw.unitPrice !== "" && raw.unitPrice != null;
      const unitPrice = hasExplicitPrice ? Number(raw.unitPrice) : Number(product.unitPrice || 0);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error("SALE_INVALID_PRICE");
      const current = grouped.get(product.id) || {
        productId: product.id, name: product.name, quantity: 0, unit: product.unit,
        unitPrice, costPrice: money(product.costPrice), total: 0,
      };
      // Linhas duplicadas só podem ser consolidadas quando usam o mesmo preço.
      if (Math.abs(current.unitPrice - unitPrice) > 1e-9) throw new Error("SALE_DUPLICATE_PRICE_CONFLICT");
      current.quantity += quantity;
      current.total = current.quantity * current.unitPrice;
      grouped.set(product.id, current);
    }
    const items = [...grouped.values()];
    if (!items.length) throw new Error("SALE_WITHOUT_ITEMS");
    for (const item of items) {
      const product = (state.products || []).find((entry) => entry.id === item.productId);
      if (product?.trackStock !== false && item.quantity > Number(product.stockQuantity || 0) + 1e-9) {
        const error = new Error("SALE_INSUFFICIENT_STOCK");
        error.product = product.name; error.available = Number(product.stockQuantity || 0); error.requested = item.quantity;
        throw error;
      }
    }
    const subtotal = items.reduce((sum, item) => sum + item.total, 0);
    const rawDiscount = Number(discount || 0);
    if (!Number.isFinite(rawDiscount) || rawDiscount < 0) throw new Error("SALE_INVALID_DISCOUNT");
    const safeDiscount = Math.min(subtotal, rawDiscount);
    const total = subtotal - safeDiscount;
    const costTotal = items.reduce((sum, item) => sum + item.quantity * item.costPrice, 0);
    const grossProfit = total - costTotal;
    return { items, subtotal, discount: safeDiscount, total, costTotal, grossProfit, margin: total > 0 ? grossProfit / total * 100 : null };
  }

  function addMonthsClamped(date, months) {
    const source = new Date(date);
    const day = source.getDate();
    const target = new Date(source.getFullYear(), source.getMonth() + months, 1, 12, 0, 0, 0);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, lastDay));
    return target;
  }

  function installmentSchedule(payload) {
    const count = Math.min(120, Math.max(1, Number(payload.installments) || 1));
    const total = money(payload.amount);
    const base = Math.floor((total / count) * 100) / 100;
    const first = Number((total - base * (count - 1)).toFixed(2));
    const due = new Date(`${dateOnly(payload.dueDate)}T12:00:00`);
    return Array.from({ length: count }, (_, index) => {
      const date = addMonthsClamped(due, index);
      return { installmentNumber: index + 1, installments: count, amount: index === 0 ? first : base, dueDate: dateOnly(date) };
    });
  }

  function globalSearch(state, query) {
    const q = FinanceCore.normalize(query);
    if (q.length < 2) return [];
    const includes = (...values) => FinanceCore.normalize(values.filter(Boolean).join(" ")).includes(q);
    const results = [];
    (state.transactions || []).forEach((item) => { if (includes(item.description, item.party, FinanceCore.labelFor(item.category, state.customCategories))) results.push({ kind: "transaction", id: item.id, title: item.description, subtitle: `${item.type === "income" ? "Receita" : "Despesa"} · ${FinanceCore.fmtBRL(item.amount)}`, tab: "finance", date: item.date }); });
    (state.obligations || []).forEach((item) => { if (includes(item.description, item.partyName, item.notes)) results.push({ kind: "obligation", id: item.id, title: item.description, subtitle: `${item.status === "cancelled" ? "Cancelada · " : ""}${item.type === "receivable" ? "A receber" : "A pagar"} · ${FinanceCore.fmtBRL(item.amount)}`, tab: "finance", date: item.dueDate }); });
    (state.sales || []).forEach((item) => { if (includes(item.clientName, item.notes, ...(item.items || []).map((x) => x.name))) results.push({ kind: "sale", id: item.id, title: item.clientName || "Venda", subtitle: `${item.status === "cancelled" ? "Cancelada · " : ""}Venda · ${FinanceCore.fmtBRL(item.total)}`, tab: "sales", date: item.date }); });
    (state.products || []).forEach((item) => { if (item.active !== false && includes(item.name, item.sku)) results.push({ kind: "product", id: item.id, title: item.name, subtitle: `Estoque · ${FinanceCore.formatQuantity(item.stockQuantity, item.unit)}`, tab: "stock", date: item.updatedAt }); });
    (state.parties || []).forEach((item) => { if (item.active !== false && includes(item.name, item.document, item.phone, item.email)) results.push({ kind: "party", id: item.id, title: item.name, subtitle: item.type === "client" ? "Cliente" : item.type === "supplier" ? "Fornecedor" : "Cliente e fornecedor", tab: "parties", date: item.updatedAt }); });
    return results.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).slice(0, 40);
  }

  return { PAYMENT_METHODS, DEFAULT_COST_CENTERS, obligationStatus, obligationsSummary, upcomingObligations, cashForecast, salesMetrics, topProducts, calculateSale, installmentSchedule, globalSearch, dateOnly };
})();
