/** Vértice 4.0 — camada de gestão profissional e empresarial. */
(() => {
  const BASE_TABS = ["dashboard", "finance", "goals", "sales", "stock", "production", "more", "parties", "reports", "agent", "settings"];
  const MORE_TABS = new Set(["production", "parties", "reports", "agent", "settings", "more"]);
  const originalRenderAll = renderAll;

  function qs(selector, root = document) { return root.querySelector(selector); }
  function qsa(selector, root = document) { return [...root.querySelectorAll(selector)]; }
  function openModal(id) { const modal = qs(`#${id}`); if (modal) { modal.hidden = false; document.body.classList.add("modal-open"); } }
  function closeModal(id) { const modal = qs(`#${id}`); if (modal) { modal.hidden = true; if (!qs('.modal-backdrop:not([hidden])')) document.body.classList.remove("modal-open"); } }
  function safeText(value) { return escapeHtml(value); }
  function fmtDate(value) { return FinanceCore.displayDate(value); }
  function partyLabel(type) { return type === "client" ? "Cliente" : type === "supplier" ? "Fornecedor" : "Cliente e fornecedor"; }
  function obligationLabel(type) { return type === "receivable" ? "A receber" : "A pagar"; }
  function statusLabel(status) { return ({ pending: "Em aberto", partial: "Parcial", overdue: "Vencida", paid: "Quitada", cancelled: "Cancelada" })[status] || status; }

  function ensureStateShape(target) {
    target.obligations = Array.isArray(target.obligations) ? target.obligations : [];
    target.parties = Array.isArray(target.parties) ? target.parties : [];
    target.sales = Array.isArray(target.sales) ? target.sales : [];
    target.costCenters = Array.isArray(target.costCenters) && target.costCenters.length ? target.costCenters : deepClone(EnterpriseCore.DEFAULT_COST_CENTERS);
    target.paymentMethods = Array.isArray(target.paymentMethods) && target.paymentMethods.length ? target.paymentMethods : [...EnterpriseCore.PAYMENT_METHODS];
    target.ui = { ...(target.ui || {}), theme: ["system", "light", "dark"].includes(target.ui?.theme) ? target.ui.theme : "system" };
    return target;
  }

  const originalLoad = Store.load.bind(Store);
  Store.load = async function enterpriseLoad() { return ensureStateShape(await originalLoad()); };
  const originalImport = Store.importBackup.bind(Store);
  Store.importBackup = async function enterpriseImport(payload) { return ensureStateShape(await originalImport(payload)); };

  function linkedTransactionIds(obligation) {
    return [...new Set([...(obligation?.transactionIds || []), obligation?.transactionId].filter(Boolean))];
  }

  function reverseTransaction(target, transaction, context = {}) {
    if (!transaction || transaction.reversedAt) return null;
    const now = new Date().toISOString();
    const reversal = sanitizeTransaction({
      id: createId(),
      type: transaction.type === "income" ? "expense" : "income",
      amount: transaction.amount,
      category: transaction.category,
      description: `Estorno: ${transaction.description}`,
      party: transaction.party,
      paymentMethod: transaction.paymentMethod,
      status: "paid",
      date: now,
      source: "manual",
      obligationId: context.obligationId || transaction.obligationId,
      saleId: context.saleId || transaction.saleId,
      referenceTransactionId: transaction.id,
      reversal: true,
      createdAt: now,
      updatedAt: now,
    });
    transaction.reversedAt = now;
    transaction.updatedAt = now;
    target.transactions.unshift(reversal);
    return reversal;
  }

  function syncSaleFromObligation(target, obligation) {
    if (!obligation?.saleId) return;
    const sale = (target.sales || []).find((entry) => entry.id === obligation.saleId);
    if (!sale || sale.status === "cancelled") return;
    sale.paidAmount = Math.min(Number(sale.total || 0), Number(obligation.paidAmount || 0));
    sale.paymentStatus = obligation.status === "paid" ? "paid" : obligation.status === "partial" ? "partial" : "pending";
    sale.updatedAt = new Date().toISOString();
  }

  function reverseObligationSettlements(target, obligation) {
    const reversed = [];
    const now = new Date().toISOString();
    for (const transactionId of linkedTransactionIds(obligation)) {
      const transaction = (target.transactions || []).find((entry) => entry.id === transactionId);
      const reversal = reverseTransaction(target, transaction, { obligationId: obligation.id, saleId: obligation.saleId });
      if (reversal) reversed.push(reversal);
    }
    for (const settlement of obligation.settlements || []) if (!settlement.reversedAt) settlement.reversedAt = now;
    return reversed;
  }

  Object.assign(Store, {
    findParty(target, query) {
      const raw = String(query || "").trim();
      const norm = FinanceCore.normalize(raw);
      if (!norm) return null;
      return (target.parties || []).find((item) => item.id === raw || FinanceCore.normalize(item.name) === norm)
        || (target.parties || []).find((item) => FinanceCore.normalize(`${item.name} ${item.document} ${item.phone} ${item.email}`).includes(norm)) || null;
    },
    async upsertParty(target, payload) {
      ensureStateShape(target);
      const incoming = sanitizeParty(payload);
      if (!incoming.name) throw new Error("PARTY_NAME_REQUIRED");
      const existing = target.parties.find((item) => item.id === incoming.id || FinanceCore.normalize(item.name) === FinanceCore.normalize(incoming.name));
      if (existing) Object.assign(existing, incoming, { id: existing.id, createdAt: existing.createdAt, updatedAt: new Date().toISOString(), active: true });
      else target.parties.unshift(incoming);
      await this.save(target);
      return existing || incoming;
    },
    async deactivateParty(target, id) {
      const item = target.parties.find((party) => party.id === id);
      if (!item) return null;
      item.active = false; item.updatedAt = new Date().toISOString(); await this.save(target); return item;
    },
    async addObligation(target, payload) {
      ensureStateShape(target);
      const party = payload.partyId ? this.findParty(target, payload.partyId) : null;
      if (!(Number(payload.amount) > 0)) throw new Error("INVALID_AMOUNT");
      const groupId = createId();
      const schedule = EnterpriseCore.installmentSchedule(payload);
      const created = schedule.map((part) => sanitizeObligation({
        ...payload, id: createId(), groupId, amount: part.amount, dueDate: part.dueDate,
        installmentNumber: part.installmentNumber, installments: part.installments,
        partyId: party?.id || payload.partyId || "", partyName: party?.name || payload.partyName || "",
      }));
      target.obligations.unshift(...created);
      await this.save(target);
      return created;
    },
    async updateObligation(target, id, patch) {
      const index = target.obligations.findIndex((item) => item.id === id);
      if (index < 0) return null;
      const party = patch.partyId ? this.findParty(target, patch.partyId) : null;
      target.obligations[index] = sanitizeObligation({ ...target.obligations[index], ...patch, id, partyName: party?.name || patch.partyName || target.obligations[index].partyName, updatedAt: new Date().toISOString() });
      await this.save(target); return target.obligations[index];
    },
    async settleObligation(target, id, payload = {}) {
      const item = target.obligations.find((entry) => entry.id === id);
      if (!item || item.status === "cancelled") throw new Error("OBLIGATION_NOT_FOUND");
      const remaining = Math.max(0, Number(item.amount || 0) - Number(item.paidAmount || 0));
      if (remaining <= 0.005) return item;
      const hasAmount = Object.prototype.hasOwnProperty.call(payload || {}, "amount") && payload.amount !== "" && payload.amount != null;
      const amount = hasAmount ? Number(payload.amount) : remaining;
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("INVALID_AMOUNT");
      if (amount > remaining + 0.005) {
        const error = new Error("SETTLEMENT_EXCEEDS_REMAINING"); error.remaining = remaining; error.requested = amount; throw error;
      }
      const now = new Date().toISOString();
      const date = new Date(`${payload.date || EnterpriseCore.dateOnly()}T12:00:00`).toISOString();
      const transaction = sanitizeTransaction({
        id: createId(), type: item.type === "receivable" ? "income" : "expense", amount,
        category: item.category, description: item.description, party: item.partyName,
        paymentMethod: payload.paymentMethod || item.paymentMethod, status: "paid", date, source: "manual",
        obligationId: item.id, saleId: item.saleId, createdAt: now, updatedAt: now,
      });
      target.transactions.unshift(transaction);
      item.paidAmount = Math.min(Number(item.amount), Number(item.paidAmount || 0) + amount);
      const remainingAfter = Math.max(0, Number(item.amount) - item.paidAmount);
      item.status = remainingAfter <= 0.005 ? "paid" : "partial";
      item.settlementDate = EnterpriseCore.dateOnly(payload.date || new Date());
      item.paymentMethod = payload.paymentMethod || item.paymentMethod;
      item.transactionId = transaction.id;
      item.transactionIds = [...new Set([...(item.transactionIds || []), transaction.id])];
      item.settlements = [...(item.settlements || []), { id: createId(), transactionId: transaction.id, amount, date: EnterpriseCore.dateOnly(payload.date || new Date()), reversedAt: null }];
      item.updatedAt = now;
      syncSaleFromObligation(target, item);
      await this.save(target); return item;
    },
    async cancelObligation(target, id) {
      const item = target.obligations.find((entry) => entry.id === id);
      if (!item || item.status === "cancelled") return null;
      if (item.saleId) throw new Error("SALE_OBLIGATION_REQUIRES_SALE_CANCEL");
      reverseObligationSettlements(target, item);
      item.status = "cancelled";
      item.updatedAt = new Date().toISOString();
      await this.save(target); return item;
    },
    async addSale(target, payload) {
      ensureStateShape(target);
      const calculation = EnterpriseCore.calculateSale(target, payload.items, payload.discount);
      const backup = { products: deepClone(target.products), stockMovements: deepClone(target.stockMovements), transactions: deepClone(target.transactions), obligations: deepClone(target.obligations), sales: deepClone(target.sales) };
      try {
        const saleId = createId(); const now = new Date().toISOString(); const movementIds = [];
        for (const line of calculation.items) {
          const product = target.products.find((item) => item.id === line.productId);
          if (product.trackStock !== false) {
            const previous = Number(product.stockQuantity || 0); const next = previous - line.quantity;
            if (next < -1e-9) throw new Error("SALE_INSUFFICIENT_STOCK");
            product.stockQuantity = Math.max(0, next); product.updatedAt = now;
            const movement = sanitizeStockMovement({ id: createId(), productId: product.id, productName: product.name, type: "out", quantity: line.quantity, previousQuantity: previous, newQuantity: product.stockQuantity, unitCost: line.costPrice, note: `Venda para ${payload.clientName || "consumidor final"}`, source: "sale", reason: "sale", relatedTransactionId: "", date: payload.date || now, createdAt: now });
            target.stockMovements.unshift(movement); movementIds.push(movement.id);
          }
        }
        const requestedPending = payload.paymentStatus === "pending" && calculation.total > 0;
        const sale = sanitizeSale({ ...payload, ...calculation, id: saleId, status: "completed", paymentStatus: requestedPending ? "pending" : "paid", paidAmount: requestedPending ? 0 : calculation.total, stockMovementIds: movementIds, createdAt: now, updatedAt: now });
        if (requestedPending) {
          const obligation = sanitizeObligation({ id: createId(), type: "receivable", description: `Venda para ${sale.clientName}`, amount: sale.total, dueDate: payload.dueDate || EnterpriseCore.dateOnly(payload.date), status: "pending", partyId: sale.clientId, partyName: sale.clientName, category: "vendas", paymentMethod: sale.paymentMethod, saleId: sale.id, costCenterId: "comercial" });
          target.obligations.unshift(obligation); sale.obligationId = obligation.id;
        } else if (sale.total > 0) {
          const transaction = sanitizeTransaction({ id: createId(), type: "income", amount: sale.total, category: "vendas", description: `Venda${sale.clientName ? ` para ${sale.clientName}` : ""}`, party: sale.clientName, paymentMethod: sale.paymentMethod, status: "paid", date: sale.date, source: "manual", saleId: sale.id });
          target.transactions.unshift(transaction); sale.transactionId = transaction.id;
        }
        target.sales.unshift(sale); target.stockMovements = target.stockMovements.slice(0, 2000);
        await this.save(target); return sale;
      } catch (error) {
        Object.assign(target, backup); throw error;
      }
    },
    async cancelSale(target, id) {
      const sale = target.sales.find((item) => item.id === id);
      if (!sale || sale.status === "cancelled") return null;
      const now = new Date().toISOString();
      const backup = { products: deepClone(target.products), stockMovements: deepClone(target.stockMovements), transactions: deepClone(target.transactions), obligations: deepClone(target.obligations), sales: deepClone(target.sales) };
      try {
        for (const line of sale.items || []) {
          const product = target.products.find((item) => item.id === line.productId);
          if (product?.trackStock !== false) {
            const previous = Number(product.stockQuantity || 0);
            product.stockQuantity = previous + Number(line.quantity || 0); product.updatedAt = now;
            target.stockMovements.unshift(sanitizeStockMovement({ id: createId(), productId: product.id, productName: product.name, type: "in", quantity: line.quantity, previousQuantity: previous, newQuantity: product.stockQuantity, unitCost: line.costPrice, note: `Estorno da venda ${sale.id.slice(0, 8)}`, source: "sale", reason: "sale-cancellation", date: now, createdAt: now, isReversal: true }));
          }
        }
        if (sale.transactionId) {
          const transaction = target.transactions.find((item) => item.id === sale.transactionId);
          reverseTransaction(target, transaction, { saleId: sale.id });
        }
        if (sale.obligationId) {
          const obligation = target.obligations.find((item) => item.id === sale.obligationId);
          if (obligation) {
            reverseObligationSettlements(target, obligation);
            obligation.status = "cancelled";
            obligation.updatedAt = now;
          }
        }
        sale.status = "cancelled"; sale.paymentStatus = "cancelled"; sale.cancelledAt = now; sale.updatedAt = now;
        await this.save(target); return sale;
      } catch (error) {
        Object.assign(target, backup); throw error;
      }
    },
  });

  switchTab = function enterpriseSwitchTab(tab, persist = true) {
    const normalized = BASE_TABS.includes(tab) ? tab : "dashboard";
    qsa(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.id === `tab-${normalized}`));
    qsa(".nav-button").forEach((button) => {
      const active = button.dataset.tab === normalized || (button.dataset.tab === "more" && MORE_TABS.has(normalized));
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
    });
    if (persist && state) Store.setUi(state, { activeTab: normalized });
    if (normalized === "reports") renderReports();
    if (["stock", "production"].includes(normalized)) renderInventory();
    if (normalized === "goals") globalThis.VerticeGoals?.render(state);
    if (normalized === "agent") setTimeout(() => qs("#chatInput")?.focus(), 50);
    EnterpriseUI.renderAll();
  };

  renderAll = function enterpriseRenderAll() {
    originalRenderAll();
    EnterpriseUI.renderAll();
  };

  const EnterpriseUI = {
    applyTheme() {
      const theme = state?.ui?.theme || "system";
      document.documentElement.dataset.theme = theme;
      const select = qs("#themeSelect"); if (select) select.value = theme;
    },
    renderAll() {
      if (!state) return;
      ensureStateShape(state);
      this.applyTheme(); this.renderDashboard(); this.renderFinance(); this.renderSales(); this.renderParties(); this.renderProduction();
    },
    renderDashboard() {
      const summary = EnterpriseCore.obligationsSummary(state); const sales = EnterpriseCore.salesMetrics(state); const inventory = FinanceCore.inventorySummary(state);
      qs("#dashboardReceivable").textContent = FinanceCore.fmtBRL(summary.receivable);
      qs("#dashboardReceivableHint").textContent = summary.receivableCount ? `${summary.receivableCount} conta(s) em aberto` : "Nenhuma conta pendente";
      qs("#dashboardPayable").textContent = FinanceCore.fmtBRL(summary.payable);
      qs("#dashboardPayableHint").textContent = summary.payableCount ? `${summary.payableCount} conta(s) em aberto` : "Nenhuma conta pendente";
      qs("#dashboardSales").textContent = FinanceCore.fmtBRL(sales.revenue);
      qs("#dashboardSalesHint").textContent = sales.count ? `${sales.count} venda(s) no mês` : "Nenhuma venda registrada";
      qs("#dashboardStockAlerts").textContent = String(inventory.alertCount);
      const upcoming = EnterpriseCore.upcomingObligations(state, 10).slice(0, 5);
      qs("#dashboardUpcoming").innerHTML = upcoming.length ? upcoming.map((item) => this.obligationMini(item)).join("") : '<div class="empty-state compact">Nenhum vencimento nos próximos 10 dias.</div>';
    },
    obligationMini(item) {
      const status = EnterpriseCore.obligationStatus(item); const remaining = Math.max(0, Number(item.amount) - Number(item.paidAmount || 0));
      return `<article class="upcoming-item ${status}"><div><strong>${safeText(item.description)}</strong><span>${safeText(item.partyName || obligationLabel(item.type))} · ${safeText(fmtDate(item.dueDate))}</span></div><strong class="${item.type}">${safeText(FinanceCore.fmtBRL(remaining))}</strong></article>`;
    },
    renderFinance() {
      const summary = EnterpriseCore.obligationsSummary(state); const forecast = EnterpriseCore.cashForecast(state, 30);
      qs("#financeReceivableKpi").textContent = FinanceCore.fmtBRL(summary.receivable); qs("#financeReceivableHint").textContent = `${summary.receivableCount} conta(s)`;
      qs("#financePayableKpi").textContent = FinanceCore.fmtBRL(summary.payable); qs("#financePayableHint").textContent = `${summary.payableCount} conta(s)`;
      qs("#financeOverdueKpi").textContent = FinanceCore.fmtBRL(summary.overdue); qs("#financeOverdueHint").textContent = summary.overdueCount ? `${summary.overdueCount} vencida(s)` : "Tudo em dia";
      qs("#financeProjectedKpi").textContent = FinanceCore.fmtBRL(forecast.projected); qs("#financeProjectedKpi").classList.toggle("negative-value", forecast.projected < 0);
      qs("#cashFlowForecast").innerHTML = `<article><span>Saldo atual</span><strong>${safeText(FinanceCore.fmtBRL(forecast.balance))}</strong></article><article class="positive"><span>Entradas previstas</span><strong>+ ${safeText(FinanceCore.fmtBRL(forecast.inflow))}</strong></article><article class="negative"><span>Saídas previstas</span><strong>− ${safeText(FinanceCore.fmtBRL(forecast.outflow))}</strong></article><article class="projected"><span>Saldo projetado</span><strong>${safeText(FinanceCore.fmtBRL(forecast.projected))}</strong></article>`;
      this.renderObligations(); this.renderCalendar(); renderTransactionList(qs("#financeTransactions"), state.transactions.slice(0, 8), { compact: true });
    },
    renderObligations() {
      const typeFilter = qs("#obligationTypeFilter")?.value || "all"; const statusFilter = qs("#obligationStatusFilter")?.value || "open";
      const list = (state.obligations || []).filter((item) => typeFilter === "all" || item.type === typeFilter).filter((item) => {
        const status = EnterpriseCore.obligationStatus(item);
        if (statusFilter === "all") return true; if (statusFilter === "open") return ["pending", "partial", "overdue"].includes(status); return status === statusFilter;
      }).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
      qs("#obligationList").innerHTML = list.length ? list.map((item) => {
        const status = EnterpriseCore.obligationStatus(item); const remaining = Math.max(0, Number(item.amount) - Number(item.paidAmount || 0));
        return `<article class="obligation-item ${status}" data-id="${safeText(item.id)}"><div class="obligation-date"><strong>${safeText(new Date(`${item.dueDate}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit" }))}</strong><span>${safeText(new Date(`${item.dueDate}T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""))}</span></div><div class="obligation-copy"><div><strong>${safeText(item.description)}</strong><span class="status-chip ${status}">${safeText(statusLabel(status))}</span></div><span>${safeText(item.partyName || "Sem cliente/fornecedor")} · ${safeText(FinanceCore.labelFor(item.category, state.customCategories))}${item.installments > 1 ? ` · ${item.installmentNumber}/${item.installments}` : ""}</span></div><div class="obligation-value"><strong class="${item.type}">${safeText(FinanceCore.fmtBRL(remaining))}</strong><div class="transaction-actions">${["pending", "partial", "overdue"].includes(status) ? `<button class="mini-action settle-obligation" data-id="${safeText(item.id)}" type="button">${item.type === "receivable" ? "Receber" : "Pagar"}</button>` : ""}<button class="mini-action edit-obligation" data-id="${safeText(item.id)}" type="button">Editar</button>${status !== "cancelled" ? `<button class="mini-action delete cancel-obligation" data-id="${safeText(item.id)}" type="button">${["paid", "partial"].includes(status) ? "Estornar" : "Cancelar"}</button>` : ""}</div></div></article>`;
      }).join("") : '<div class="empty-state">Nenhuma conta encontrada neste filtro.</div>';
    },
    renderCalendar() {
      const list = EnterpriseCore.upcomingObligations(state, 45);
      const groups = new Map(); list.forEach((item) => { const key = item.dueDate; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(item); });
      qs("#financialCalendar").innerHTML = groups.size ? [...groups.entries()].slice(0, 12).map(([date, items]) => `<article class="calendar-day"><div class="calendar-date"><strong>${safeText(new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit" }))}</strong><span>${safeText(new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""))}</span></div><div>${items.map((item) => `<p><span>${safeText(item.description)}</span><strong class="${item.type}">${safeText(FinanceCore.fmtBRL(Math.max(0, item.amount - (item.paidAmount || 0))))}</strong></p>`).join("")}</div></article>`).join("") : '<div class="empty-state">Nenhuma conta prevista para os próximos 45 dias.</div>';
    },
    renderSales() {
      const metrics = EnterpriseCore.salesMetrics(state);
      qs("#salesRevenueKpi").textContent = FinanceCore.fmtBRL(metrics.revenue); qs("#salesRevenueHint").textContent = `${metrics.count} venda(s)`;
      qs("#salesMarginKpi").textContent = FinanceCore.fmtPct(metrics.margin); qs("#salesMarginHint").textContent = metrics.margin == null ? "Sem vendas" : metrics.margin >= 30 ? "Margem saudável" : "Revise custos e preços";
      qs("#salesTicketKpi").textContent = FinanceCore.fmtBRL(metrics.averageTicket); qs("#salesPendingKpi").textContent = FinanceCore.fmtBRL(metrics.pending);
      const query = FinanceCore.normalize(qs("#saleSearch")?.value || ""); const filter = qs("#saleStatusFilter")?.value || "all";
      const list = (state.sales || []).filter((sale) => filter === "all" || (filter === "cancelled" ? sale.status === "cancelled" : sale.status !== "cancelled" && sale.paymentStatus === filter)).filter((sale) => !query || FinanceCore.normalize(`${sale.clientName} ${(sale.items || []).map((x) => x.name).join(" ")}`).includes(query));
      qs("#saleList").innerHTML = list.length ? list.map((sale) => `<article class="sale-item ${sale.status}" data-id="${safeText(sale.id)}"><div class="sale-icon">▣</div><div class="sale-copy"><div><strong>${safeText(sale.clientName || "Consumidor final")}</strong><span class="status-chip ${sale.status === "cancelled" ? "cancelled" : sale.paymentStatus}">${sale.status === "cancelled" ? "Cancelada" : sale.paymentStatus === "paid" ? "Recebida" : sale.paymentStatus === "partial" ? "Parcial" : "A receber"}</span></div><span>${safeText(fmtDate(sale.date))} · ${(sale.items || []).length} item(ns) · ${safeText((sale.items || []).slice(0, 2).map((x) => x.name).join(", "))}</span></div><div class="sale-value"><strong>${safeText(FinanceCore.fmtBRL(sale.total))}</strong>${sale.status !== "cancelled" ? `<button class="mini-action delete cancel-sale" data-id="${safeText(sale.id)}" type="button">Cancelar</button>` : ""}</div></article>`).join("") : '<div class="empty-state">Nenhuma venda registrada.</div>';
      const top = EnterpriseCore.topProducts(state);
      const max = Math.max(1, ...top.map((item) => item.revenue));
      qs("#topProductList").innerHTML = top.length ? top.slice(0, 8).map((item, index) => `<article class="ranking-item"><span class="rank">${index + 1}</span><div><strong>${safeText(item.name)}</strong><span>${safeText(FinanceCore.formatQuantity(item.quantity, "unidade"))} vendidas</span><div class="ranking-track"><i style="width:${Math.max(4, item.revenue / max * 100).toFixed(1)}%"></i></div></div><strong>${safeText(FinanceCore.fmtBRL(item.revenue))}</strong></article>`).join("") : '<div class="empty-state">Registre vendas para visualizar o ranking.</div>';
    },
    renderParties() {
      const query = FinanceCore.normalize(qs("#partySearch")?.value || ""); const type = qs("#partyTypeFilter")?.value || "all";
      const list = (state.parties || []).filter((item) => item.active !== false).filter((item) => type === "all" || item.type === type || (type !== "both" && item.type === "both")).filter((item) => !query || FinanceCore.normalize(`${item.name} ${item.document} ${item.phone} ${item.email}`).includes(query));
      qs("#partyList").innerHTML = list.length ? list.map((item) => {
        const txs = FinanceCore.settledTransactions(state.transactions).filter((tx) => FinanceCore.normalize(tx.party) === FinanceCore.normalize(item.name)); const total = txs.reduce((sum, tx) => sum + (tx.type === "income" ? tx.amount : -tx.amount), 0);
        return `<article class="party-item"><div class="party-avatar">${safeText(item.name.slice(0, 2).toUpperCase())}</div><div class="party-copy"><strong>${safeText(item.name)}</strong><span>${safeText(partyLabel(item.type))}${item.phone ? ` · ${safeText(item.phone)}` : ""}${item.email ? ` · ${safeText(item.email)}` : ""}</span></div><div class="party-balance"><strong class="${total >= 0 ? "income" : "expense"}">${safeText(FinanceCore.fmtBRL(Math.abs(total)))}</strong><span>${txs.length} movimentação(ões)</span><div class="transaction-actions"><button class="mini-action edit-party" data-id="${safeText(item.id)}" type="button">Editar</button><button class="mini-action delete deactivate-party" data-id="${safeText(item.id)}" type="button">Desativar</button></div></div></article>`;
      }).join("") : '<div class="empty-state">Nenhum cadastro encontrado.</div>';
    },
    renderProduction() {
      const summary = FinanceCore.productionSummary(state); const now = Date.now();
      const last30 = (state.productionBatches || []).filter((batch) => now - new Date(batch.date || batch.createdAt).getTime() <= 30 * 86400000);
      qs("#productionRecipeKpi").textContent = String(summary.recipes); qs("#productionLotsKpi").textContent = String(last30.length);
      qs("#productionCostKpi").textContent = FinanceCore.fmtBRL(summary.costLast30); qs("#productionOutputKpi").textContent = Number(summary.producedLast30 || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
      if (typeof renderProductionReadiness === "function") renderProductionReadiness();
      if (typeof renderRecipes === "function") renderRecipes();
      if (typeof renderProductionBatches === "function") renderProductionBatches();
    },
  };

  function partyOptions(kind = "all", selected = "") {
    const items = (state.parties || []).filter((item) => item.active !== false).filter((item) => kind === "all" || item.type === kind || item.type === "both");
    return `<option value="">${kind === "client" ? "Consumidor final" : "Não informado"}</option>` + items.map((item) => `<option value="${safeText(item.id)}"${item.id === selected ? " selected" : ""}>${safeText(item.name)}</option>`).join("");
  }
  function paymentOptions(selected = "") { return `<option value="">Não informada</option>` + state.paymentMethods.map((item) => `<option${item === selected ? " selected" : ""}>${safeText(item)}</option>`).join(""); }
  function costCenterOptions(selected = "administrativo") { return state.costCenters.filter((item) => item.active !== false).map((item) => `<option value="${safeText(item.id)}"${item.id === selected ? " selected" : ""}>${safeText(item.name)}</option>`).join(""); }

  function prepareObligationModal(item = null) {
    qs("#obligationId").value = item?.id || ""; const type = item?.type || "payable"; qs("#obligationType").value = type;
    qsa(".obligation-segment").forEach((button) => button.classList.toggle("active", button.dataset.value === type));
    qs("#obligationDescription").value = item?.description || ""; qs("#obligationAmount").value = item ? Number(item.amount).toFixed(2).replace(".", ",") : "";
    qs("#obligationDueDate").value = EnterpriseCore.dateOnly(item?.dueDate || new Date()); qs("#obligationParty").innerHTML = partyOptions(type === "receivable" ? "client" : "supplier", item?.partyId);
    qs("#obligationCategory").innerHTML = categoryOptions(type === "receivable" ? "income" : "expense", item?.category || (type === "receivable" ? "vendas" : "fornecedores"));
    qs("#obligationCostCenter").innerHTML = costCenterOptions(item?.costCenterId); qs("#obligationPaymentMethod").innerHTML = paymentOptions(item?.paymentMethod);
    qs("#obligationInstallments").value = item?.installments || 1; qs("#obligationInstallments").disabled = Boolean(item); qs("#obligationNotes").value = item?.notes || "";
    qs("#obligationModalTitle").textContent = item ? "Editar conta" : "Nova conta"; setFormMessage(qs("#obligationMsg"), ""); openModal("obligationModal");
  }
  function preparePartyModal(item = null) {
    qs("#partyId").value = item?.id || ""; qs("#partyName").value = item?.name || ""; qs("#partyType").value = item?.type || "client"; qs("#partyDocument").value = item?.document || ""; qs("#partyPhone").value = item?.phone || ""; qs("#partyEmail").value = item?.email || ""; qs("#partyNotes").value = item?.notes || ""; qs("#partyModalTitle").textContent = item ? "Editar cadastro" : "Novo cliente ou fornecedor"; openModal("partyModal");
  }
  function saleProductOptions(selected = "") { return `<option value="">Selecione</option>` + state.products.filter((item) => item.active !== false && (typeof CatalogSeparation === "undefined" || CatalogSeparation.isProduct(item) || CatalogSeparation.isService(item)) && Number(item.unitPrice || 0) >= 0).map((item) => { const detail = typeof CatalogSeparation !== "undefined" && CatalogSeparation.isService(item) ? "serviço" : `estoque ${Number(item.stockQuantity || 0).toLocaleString("pt-BR")}`; return `<option value="${safeText(item.id)}"${item.id === selected ? " selected" : ""}>${safeText(item.name)} · ${safeText(FinanceCore.fmtBRL(item.unitPrice))} · ${safeText(detail)}</option>`; }).join(""); }
  function addSaleRow(values = {}) {
    const row = document.createElement("div"); row.className = "sale-item-row";
    row.innerHTML = `<select class="sale-row-product" required>${saleProductOptions(values.productId)}</select><input class="sale-row-quantity" type="number" min="0.001" step="0.001" value="${values.quantity || 1}" aria-label="Quantidade"><input class="sale-row-price" inputmode="decimal" value="${values.unitPrice || ""}" placeholder="Preço" aria-label="Preço unitário"><strong class="sale-row-total">R$ 0,00</strong><button class="icon-button subtle remove-sale-row" type="button" aria-label="Remover item">×</button>`;
    qs("#saleItemRows").appendChild(row); updateSaleTotals();
  }
  function saleRowsPayload() { return qsa(".sale-item-row").map((row) => ({ productId: qs(".sale-row-product", row).value, quantity: Number(qs(".sale-row-quantity", row).value), unitPrice: FinanceCore.parseAmount(qs(".sale-row-price", row).value) || undefined })).filter((item) => item.productId && item.quantity > 0); }
  function updateSaleTotals() {
    qsa(".sale-item-row").forEach((row) => { const product = state.products.find((item) => item.id === qs(".sale-row-product", row).value); const priceInput = qs(".sale-row-price", row); if (product && !priceInput.value) priceInput.value = Number(product.unitPrice || 0).toFixed(2).replace(".", ","); const total = Number(qs(".sale-row-quantity", row).value || 0) * (FinanceCore.parseAmount(priceInput.value) || 0); qs(".sale-row-total", row).textContent = FinanceCore.fmtBRL(total); });
    try { const calc = EnterpriseCore.calculateSale(state, saleRowsPayload(), FinanceCore.parseAmount(qs("#saleDiscount").value) || 0); qs("#saleSubtotal").textContent = FinanceCore.fmtBRL(calc.subtotal); qs("#saleTotal").textContent = FinanceCore.fmtBRL(calc.total); qs("#saleMargin").textContent = FinanceCore.fmtPct(calc.margin); setFormMessage(qs("#saleMsg"), ""); } catch (error) { qs("#saleSubtotal").textContent = "R$ 0,00"; qs("#saleTotal").textContent = "R$ 0,00"; qs("#saleMargin").textContent = "—"; if (error.message === "SALE_INSUFFICIENT_STOCK") setFormMessage(qs("#saleMsg"), `${error.product}: estoque insuficiente. Disponível: ${error.available}.`, "error"); }
  }
  function prepareSaleModal() {
    qs("#saleClient").innerHTML = partyOptions("client"); qs("#saleDate").value = EnterpriseCore.dateOnly(); qs("#salePaymentStatus").value = "paid"; qs("#salePaymentMethod").innerHTML = paymentOptions("PIX"); qs("#saleDueDate").value = EnterpriseCore.dateOnly(); qs("#saleDueDateLabel").hidden = true; qs("#saleDiscount").value = "0"; qs("#saleNotes").value = ""; qs("#saleItemRows").innerHTML = ""; addSaleRow(); openModal("saleModal");
  }
  function handleQuickAction(action) {
    closeModal("quickActionModal");
    if (action === "income" || action === "expense") { openTransactionModal(); qs("#transactionType").value = action; qsa("#transactionModal .segment").forEach((button) => button.classList.toggle("active", button.dataset.value === action)); qs("#transactionCategory").innerHTML = categoryOptions(action, action === "income" ? "vendas" : "fornecedores"); }
    if (action === "sale") prepareSaleModal(); if (action === "obligation") prepareObligationModal(); if (action === "production") openProductionModal(); if (action === "stock") openStockMovementModal();
  }

  function bindEnterpriseEvents() {
    qs("#globalSearchBtn")?.addEventListener("click", () => { openModal("globalSearchModal"); setTimeout(() => qs("#globalSearchInput")?.focus(), 50); });
    qsa("[data-close-modal]").forEach((button) => button.addEventListener("click", () => closeModal(button.dataset.closeModal)));
    qsa("#dashboardQuickActions [data-quick-action], #quickActionModal [data-quick-action]").forEach((button) => button.addEventListener("click", () => handleQuickAction(button.dataset.quickAction)));
    window.addEventListener("enterprise-quick-action", () => openModal("quickActionModal"));
    qs("#financeTransactionBtn")?.addEventListener("click", () => openTransactionModal()); qs("#openObligationBtn")?.addEventListener("click", () => prepareObligationModal()); qs("#openSaleBtn")?.addEventListener("click", prepareSaleModal); qs("#openPartyBtn")?.addEventListener("click", () => preparePartyModal());
    qs("#obligationTypeFilter")?.addEventListener("change", () => EnterpriseUI.renderFinance()); qs("#obligationStatusFilter")?.addEventListener("change", () => EnterpriseUI.renderFinance()); qs("#saleSearch")?.addEventListener("input", () => EnterpriseUI.renderSales()); qs("#saleStatusFilter")?.addEventListener("change", () => EnterpriseUI.renderSales()); qs("#partySearch")?.addEventListener("input", () => EnterpriseUI.renderParties()); qs("#partyTypeFilter")?.addEventListener("change", () => EnterpriseUI.renderParties());
    qsa(".obligation-segment").forEach((button) => button.addEventListener("click", () => { qs("#obligationType").value = button.dataset.value; qsa(".obligation-segment").forEach((item) => item.classList.toggle("active", item === button)); qs("#obligationParty").innerHTML = partyOptions(button.dataset.value === "receivable" ? "client" : "supplier"); qs("#obligationCategory").innerHTML = categoryOptions(button.dataset.value === "receivable" ? "income" : "expense", button.dataset.value === "receivable" ? "vendas" : "fornecedores"); }));
    qs("#obligationForm")?.addEventListener("submit", async (event) => { event.preventDefault(); const amount = FinanceCore.parseAmount(qs("#obligationAmount").value); if (!amount) return setFormMessage(qs("#obligationMsg"), "Informe um valor válido.", "error"); const payload = { type: qs("#obligationType").value, description: qs("#obligationDescription").value, amount, dueDate: qs("#obligationDueDate").value, partyId: qs("#obligationParty").value, category: qs("#obligationCategory").value, costCenterId: qs("#obligationCostCenter").value, paymentMethod: qs("#obligationPaymentMethod").value, installments: qs("#obligationInstallments").value, notes: qs("#obligationNotes").value }; const id = qs("#obligationId").value; if (id) await Store.updateObligation(state, id, payload); else await Store.addObligation(state, payload); closeModal("obligationModal"); renderAll(); showToast(id ? "Conta atualizada." : "Conta registrada.", "success"); });
    qs("#obligationList")?.addEventListener("click", async (event) => { const button = event.target.closest("button[data-id]"); if (!button) return; const item = state.obligations.find((entry) => entry.id === button.dataset.id); if (!item) return; if (button.classList.contains("edit-obligation")) prepareObligationModal(item); if (button.classList.contains("settle-obligation")) { const action = item.type === "receivable" ? "recebimento" : "pagamento"; if (!confirm(`Confirmar ${action} de ${FinanceCore.fmtBRL(Math.max(0, item.amount - (item.paidAmount || 0)))}?`)) return; await Store.settleObligation(state, item.id); renderAll(); showToast(`${item.type === "receivable" ? "Recebimento" : "Pagamento"} registrado.`, "success"); } if (button.classList.contains("cancel-obligation")) { if (!confirm(`Cancelar a conta “${item.description}”? Pagamentos já realizados serão estornados.`)) return; try { await Store.cancelObligation(state, item.id); renderAll(); } catch (error) { showToast(error.message === "SALE_OBLIGATION_REQUIRES_SALE_CANCEL" ? "Esta conta pertence a uma venda. Cancele a venda para estornar estoque e financeiro juntos." : "Não foi possível cancelar a conta.", "error"); } } });
    qs("#partyForm")?.addEventListener("submit", async (event) => { event.preventDefault(); const id = qs("#partyId").value; await Store.upsertParty(state, { id: id || undefined, name: qs("#partyName").value, type: qs("#partyType").value, document: qs("#partyDocument").value, phone: qs("#partyPhone").value, email: qs("#partyEmail").value, notes: qs("#partyNotes").value, active: true }); closeModal("partyModal"); renderAll(); showToast(id ? "Cadastro atualizado." : "Cadastro criado.", "success"); });
    qs("#partyList")?.addEventListener("click", async (event) => { const button = event.target.closest("button[data-id]"); if (!button) return; const item = state.parties.find((entry) => entry.id === button.dataset.id); if (!item) return; if (button.classList.contains("edit-party")) preparePartyModal(item); if (button.classList.contains("deactivate-party")) { if (!confirm(`Desativar o cadastro de ${item.name}?`)) return; await Store.deactivateParty(state, item.id); renderAll(); } });
    qs("#addSaleItemBtn")?.addEventListener("click", () => addSaleRow()); qs("#saleItemRows")?.addEventListener("input", updateSaleTotals); qs("#saleItemRows")?.addEventListener("change", (event) => { if (event.target.classList.contains("sale-row-product")) { const row = event.target.closest(".sale-item-row"); const product = state.products.find((item) => item.id === event.target.value); if (product) qs(".sale-row-price", row).value = Number(product.unitPrice || 0).toFixed(2).replace(".", ","); } updateSaleTotals(); }); qs("#saleItemRows")?.addEventListener("click", (event) => { const button = event.target.closest(".remove-sale-row"); if (button) { button.closest(".sale-item-row").remove(); if (!qsa(".sale-item-row").length) addSaleRow(); updateSaleTotals(); } }); qs("#saleDiscount")?.addEventListener("input", updateSaleTotals); qs("#salePaymentStatus")?.addEventListener("change", () => { const pending = qs("#salePaymentStatus").value === "pending"; qs("#saleDueDateLabel").hidden = !pending; if (pending && !qs("#saleDueDate").value) qs("#saleDueDate").value = qs("#saleDate").value || EnterpriseCore.dateOnly(); });
    qs("#saleForm")?.addEventListener("submit", async (event) => { event.preventDefault(); const client = Store.findParty(state, qs("#saleClient").value); try { const sale = await Store.addSale(state, { clientId: client?.id || "", clientName: client?.name || "Consumidor final", date: new Date(`${qs("#saleDate").value}T12:00:00`).toISOString(), paymentStatus: qs("#salePaymentStatus").value, paymentMethod: qs("#salePaymentMethod").value, dueDate: qs("#saleDueDate").value || qs("#saleDate").value, items: saleRowsPayload(), discount: FinanceCore.parseAmount(qs("#saleDiscount").value) || 0, notes: qs("#saleNotes").value }); closeModal("saleModal"); renderAll(); showToast(`Venda de ${FinanceCore.fmtBRL(sale.total)} registrada.`, "success"); } catch (error) { const messages = { SALE_WITHOUT_ITEMS: "Adicione pelo menos um produto.", SALE_INSUFFICIENT_STOCK: `${error.product || "Produto"}: estoque insuficiente.`, SALE_PRODUCT_NOT_FOUND: "Selecione produtos válidos.", SALE_INVALID_PRICE: "Informe um preço válido e não negativo.", SALE_DUPLICATE_PRICE_CONFLICT: "O mesmo produto foi adicionado com preços diferentes. Mantenha apenas uma linha.", SALE_INVALID_DISCOUNT: "Informe um desconto válido." }; setFormMessage(qs("#saleMsg"), messages[error.message] || "Não foi possível registrar a venda.", "error"); } });
    qs("#saleList")?.addEventListener("click", async (event) => { const button = event.target.closest(".cancel-sale"); if (!button) return; const sale = state.sales.find((item) => item.id === button.dataset.id); if (!sale || !confirm(`Cancelar esta venda de ${FinanceCore.fmtBRL(sale.total)} e devolver os itens ao estoque?`)) return; try { await Store.cancelSale(state, sale.id); renderAll(); showToast("Venda cancelada e estoque estornado."); } catch (error) { showToast(error.message === "SALE_REVERSAL_INSUFFICIENT_STOCK" ? "Não foi possível estornar a venda porque o estoque atual é incompatível." : "Não foi possível cancelar a venda.", "error"); } });
    qs("#themeSelect")?.addEventListener("change", async () => { await Store.setUi(state, { theme: qs("#themeSelect").value }); EnterpriseUI.applyTheme(); });
    qs("#moreBackupBtn")?.addEventListener("click", () => qs("#exportBackupBtn")?.click());
    qs("#globalSearchInput")?.addEventListener("input", () => { const results = EnterpriseCore.globalSearch(state, qs("#globalSearchInput").value); qs("#globalSearchResults").innerHTML = results.length ? results.map((item) => `<button class="search-result" type="button" data-tab="${safeText(item.tab)}"><span class="search-kind">${safeText(({ transaction: "Lançamento", obligation: "Conta", sale: "Venda", product: "Produto", party: "Cadastro" })[item.kind])}</span><strong>${safeText(item.title)}</strong><small>${safeText(item.subtitle)}</small></button>`).join("") : '<div class="empty-state">Nenhum resultado encontrado.</div>'; });
    qs("#globalSearchResults")?.addEventListener("click", (event) => { const button = event.target.closest("[data-tab]"); if (!button) return; closeModal("globalSearchModal"); switchTab(button.dataset.tab); });
  }

  // Abre o seletor profissional de ações, substituindo o atalho antigo do cabeçalho.
  const header = qs("#headerAddBtn");
  if (header) header.addEventListener("click", (event) => { event.preventDefault(); event.stopImmediatePropagation(); openModal("quickActionModal"); }, true);

  document.addEventListener("DOMContentLoaded", bindEnterpriseEvents);
  window.addEventListener("fluxo-ready", () => { ensureStateShape(state); EnterpriseUI.renderAll(); });
  window.EnterpriseUI = EnterpriseUI;
})();
