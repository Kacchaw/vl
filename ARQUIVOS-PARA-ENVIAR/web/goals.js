/** Vértice 4.0 — objetivos pessoais e metas profissionais ligadas aos dados locais. */
(() => {
  const METRICS = {
    personal: [
      ["manual", "Objetivo financeiro", "currency"],
      ["manual_number", "Objetivo por quantidade", "number"],
      ["financial_reserve", "Reserva financeira", "currency"],
    ],
    professional: [
      ["revenue", "Faturamento", "currency"],
      ["clients", "Novos clientes", "number"],
      ["services", "Serviços concluídos", "number"],
      ["receivables", "Recebimentos", "currency"],
      ["ticket", "Ticket médio", "currency"],
      ["manual", "Outra meta", "number"],
    ],
    business: [
      ["sales", "Vendas", "currency"],
      ["production", "Produção", "number"],
      ["margin", "Margem", "percent"],
      ["loss_reduction", "Redução de perdas", "percent"],
      ["clients", "Clientes ativos", "number"],
      ["manual", "Outro indicador", "number"],
    ],
  };

  const LINKED_METRICS = new Set(["financial_reserve", "expenses", "revenue", "sales", "clients", "services", "production", "margin", "ticket", "receivables"]);
  const q = (selector, root = document) => root.querySelector(selector);
  const qa = (selector, root = document) => [...root.querySelectorAll(selector)];
  const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]);
  const profile = () => ["personal", "professional", "business"].includes(state?.company?.usageType) ? state.company.usageType : "personal";
  const number = (value) => Math.max(0, Number(value) || 0);

  function monthItems(items, dateKey = "date") {
    const { start, end } = FinanceCore.currentMonthRange(0);
    return (items || []).filter((item) => {
      const date = new Date(item?.[dateKey] || item?.createdAt || 0);
      return date >= start && date < end;
    });
  }

  function metricValue(goal, targetState = state) {
    if (!goal?.linked || !LINKED_METRICS.has(goal.metric)) return number(goal?.manualValue);
    const sales = typeof EnterpriseCore !== "undefined" ? EnterpriseCore.salesMetrics(targetState) : { revenue: 0, count: 0, margin: 0, averageTicket: 0 };
    const monthlyTransactions = monthItems(targetState?.transactions).filter((item) => !item.reversedAt && item.status !== "pending");
    switch (goal.metric) {
      case "financial_reserve": return Math.max(0, FinanceCore.allTimeBalance(targetState));
      case "expenses": return monthlyTransactions.filter((item) => item.type === "expense").reduce((sum, item) => sum + number(item.amount), 0);
      case "revenue": {
        const received = monthlyTransactions.filter((item) => item.type === "income").reduce((sum, item) => sum + number(item.amount), 0);
        return sales.revenue > 0 ? sales.revenue : received;
      }
      case "sales": return sales.revenue;
      case "clients": {
        const clients = (targetState?.parties || []).filter((item) => item.active !== false && ["client", "both"].includes(item.type));
        if (goal.profileType !== "professional") return clients.length;
        return monthItems(clients, "createdAt").length;
      }
      case "services": return sales.count;
      case "production": return monthItems(targetState?.productionBatches).filter((item) => !item.reversedAt).reduce((sum, item) => sum + number(item.outputQuantity), 0);
      case "margin": return number(sales.margin);
      case "ticket": return number(sales.averageTicket);
      case "receivables": return monthlyTransactions.filter((item) => item.type === "income" && (item.obligationId || item.saleId)).reduce((sum, item) => sum + number(item.amount), 0);
      default: return number(goal?.manualValue);
    }
  }

  function progress(goal, targetState = state) {
    const current = metricValue(goal, targetState);
    const target = number(goal?.target);
    return { current, target, percent: target > 0 ? Math.min(100, Math.max(0, current / target * 100)) : 0 };
  }

  function formatValue(value, unit) {
    if (unit === "currency") return FinanceCore.fmtBRL(number(value));
    if (unit === "percent") return `${number(value).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
    return number(value).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  }

  function metricLabel(metric, type = profile()) {
    return (METRICS[type] || METRICS.personal).find(([value]) => value === metric)?.[1] || "Meta";
  }

  function dateStatus(goal) {
    if (!goal.targetDate) return "Sem prazo definido";
    const target = new Date(`${goal.targetDate}T12:00:00`);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.ceil((target - today) / 86400000);
    if (days < 0) return `Prazo encerrado há ${Math.abs(days)} dia(s)`;
    if (days === 0) return "Prazo termina hoje";
    return `${days} dia(s) para concluir`;
  }

  function renderChecklist(goal, stats) {
    const milestones = (goal.milestones || []).map((item) => {
      const automatic = stats.current >= item.targetValue;
      const checked = automatic || item.completed;
      return `<button class="goal-check${checked ? " complete" : ""}" data-goal-id="${safe(goal.id)}" data-milestone-id="${safe(item.id)}" type="button"><span>${checked ? "✓" : "○"}</span><span><strong>${safe(item.title)}</strong><small>${formatValue(item.targetValue, goal.unit)}</small></span></button>`;
    }).join("");
    const tasks = (goal.tasks || []).map((item) => `<button class="goal-check${item.completed ? " complete" : ""}" data-goal-id="${safe(goal.id)}" data-task-id="${safe(item.id)}" type="button"><span>${item.completed ? "✓" : "○"}</span><span><strong>${safe(item.title)}</strong><small>${item.completed ? "Concluída" : "Toque para concluir"}</small></span></button>`).join("");
    if (!milestones && !tasks) return "";
    return `<div class="goal-checklist">${milestones}${tasks}</div>`;
  }

  function renderCard(goal) {
    const stats = progress(goal);
    const isProfessional = profile() !== "personal";
    const linked = goal.linked && LINKED_METRICS.has(goal.metric);
    const status = stats.percent >= 100 || goal.status === "completed" ? "completed" : goal.status;
    return `<article class="goal-card ${safe(status)}">
      <header class="goal-card-header"><div><span class="goal-type">${safe(metricLabel(goal.metric))}${linked ? " · automático" : ""}</span><h2>${safe(goal.title)}</h2></div><span class="goal-percent">${Math.round(stats.percent)}%</span></header>
      ${goal.description ? `<p class="goal-description">${safe(goal.description)}</p>` : ""}
      <div class="goal-progress-track" aria-label="${Math.round(stats.percent)}% concluído"><span style="width:${stats.percent.toFixed(2)}%"></span></div>
      <div class="goal-values"><strong>${formatValue(stats.current, goal.unit)} <small>de ${formatValue(stats.target, goal.unit)}</small></strong><span>${safe(dateStatus(goal))}</span></div>
      ${renderChecklist(goal, stats)}
      <footer class="goal-actions">
        <button class="text-button" data-edit-goal="${safe(goal.id)}" type="button">${linked ? "Editar meta" : "Atualizar progresso"}</button>
        ${isProfessional ? `<button class="text-button goal-agent-action" data-analyze-goal="${safe(goal.id)}" type="button"><i class="vertex-dot"></i>Analisar com Agente IA</button>` : ""}
        <button aria-label="Excluir meta" class="goal-delete" data-delete-goal="${safe(goal.id)}" type="button">Excluir</button>
      </footer>
    </article>`;
  }

  function renderSummary(goals) {
    const active = goals.filter((goal) => goal.status === "active" && progress(goal).percent < 100);
    const completed = goals.filter((goal) => progress(goal).percent >= 100 || goal.status === "completed");
    const average = active.length ? active.reduce((sum, goal) => sum + progress(goal).percent, 0) / active.length : 0;
    const next = active.filter((goal) => goal.targetDate).sort((a, b) => a.targetDate.localeCompare(b.targetDate))[0];
    q("#goalsSummary").innerHTML = `<article><span>Em andamento</span><strong>${active.length}</strong></article><article><span>Concluídas</span><strong>${completed.length}</strong></article><article><span>Progresso médio</span><strong>${Math.round(average)}%</strong></article><article><span>Próximo prazo</span><strong>${next ? FinanceCore.displayDate(next.targetDate) : "—"}</strong></article>`;
  }

  function render(targetState = state) {
    if (!targetState || !q("#tab-goals")) return;
    const type = profile();
    const copy = type === "personal"
      ? ["Planos que ganham forma", "Objetivos", "Transforme um desejo em etapas simples e acompanhe cada conquista.", "Novo objetivo"]
      : type === "professional"
        ? ["Evolução do seu trabalho", "Metas", "Acompanhe faturamento, clientes, serviços e recebimentos em um só lugar.", "Nova meta"]
        : ["Direção e execução", "Metas e indicadores", "Conecte vendas, produção, margem e perdas aos dados da operação.", "Novo indicador"];
    q("#goalsEyebrow").textContent = copy[0];
    q("#goalsTitle").textContent = copy[1];
    q("#goalsDescription").textContent = copy[2];
    q("#openGoalBtn").textContent = copy[3];
    const templatesByProfile = {
      personal: new Set(["travel", "reserve"]),
      professional: new Set(["revenue", "clients"]),
      business: new Set(["production", "sales"]),
    };
    qa("[data-goal-template]").forEach((button) => { button.hidden = !templatesByProfile[type].has(button.dataset.goalTemplate); });
    const goals = (targetState.goals || []).filter((goal) => goal.profileType === type && goal.status !== "archived");
    renderSummary(goals);
    q("#goalsList").innerHTML = goals.map(renderCard).join("");
    q("#goalsEmpty").hidden = goals.length > 0;
    q("#goalsInsight").hidden = type === "personal" || !goals.length;
    if (type !== "personal" && goals.length) {
      const strongest = [...goals].sort((a, b) => progress(b).percent - progress(a).percent)[0];
      q("#goalsInsightText").textContent = `${strongest.title} está em ${Math.round(progress(strongest).percent)}%. O Agente IA pode comparar o ritmo com seus registros locais.`;
    }
  }

  function updateMetricFields() {
    const type = profile();
    const metric = q("#goalMetric")?.value || "manual";
    const definition = (METRICS[type] || METRICS.personal).find(([value]) => value === metric);
    if (q("#goalUnit")) q("#goalUnit").value = definition?.[2] || "number";
    const canLink = LINKED_METRICS.has(metric);
    if (q("#goalLinkedField")) q("#goalLinkedField").hidden = !canLink;
    if (q("#goalLinked")) {
      q("#goalLinked").disabled = !canLink;
      if (!canLink) q("#goalLinked").checked = false;
    }
    if (q("#goalCurrentField")) q("#goalCurrentField").hidden = Boolean(q("#goalLinked")?.checked && canLink);
    const unit = q("#goalUnit")?.value;
    qa("[data-goal-value-label]").forEach((label) => { label.textContent = unit === "currency" ? "Valor" : unit === "percent" ? "Percentual" : "Quantidade"; });
  }

  function defaultMilestones(target) {
    return [25, 50, 75, 100].map((percentage) => ({
      id: createId(), title: `${percentage}% da meta`, targetValue: target * percentage / 100, completed: false, completedAt: null,
    }));
  }

  function openEditor(goal = null, template = null) {
    const type = profile();
    const source = goal || template || {};
    q("#goalForm").reset();
    q("#goalId").value = goal?.id || "";
    q("#goalProfileType").value = type;
    q("#goalModalTitle").textContent = goal ? "Editar meta" : type === "personal" ? "Novo objetivo" : type === "professional" ? "Nova meta" : "Novo indicador";
    q("#goalMetric").innerHTML = (METRICS[type] || METRICS.personal).map(([value, label]) => `<option value="${value}">${safe(label)}</option>`).join("");
    q("#goalMetric").value = source.metric || METRICS[type][0][0];
    q("#goalTitleInput").value = source.title || "";
    q("#goalDescriptionInput").value = source.description || "";
    q("#goalTarget").value = source.target || "";
    q("#goalCurrent").value = source.manualValue || "";
    q("#goalStartDate").value = source.startDate || FinanceCore.dateInputValue(new Date());
    q("#goalTargetDate").value = source.targetDate || "";
    const hasLinkedChoice = Object.prototype.hasOwnProperty.call(source, "linked");
    q("#goalLinked").checked = hasLinkedChoice ? source.linked === true : (!goal && LINKED_METRICS.has(source.metric));
    q("#goalCategory").value = source.category || "";
    q("#goalTasks").value = (source.tasks || []).map((task) => task.title).join("\n");
    q("#goalUnit").value = source.unit || "currency";
    updateMetricFields();
    q("#goalModal").hidden = false;
    document.body.classList.add("modal-open");
    setTimeout(() => q("#goalTitleInput")?.focus(), 30);
  }

  function closeEditor() {
    q("#goalModal").hidden = true;
    if (!q('.modal-backdrop:not([hidden])')) document.body.classList.remove("modal-open");
  }

  async function submitGoal(event) {
    event.preventDefault();
    const id = q("#goalId").value;
    const existing = (state.goals || []).find((goal) => goal.id === id);
    const target = number(q("#goalTarget").value);
    if (!q("#goalTitleInput").value.trim() || !(target > 0)) {
      q("#goalMsg").textContent = "Informe um nome e uma meta maior que zero.";
      q("#goalMsg").className = "form-message error";
      return;
    }
    const tasksByTitle = new Map((existing?.tasks || []).map((task) => [FinanceCore.normalize(task.title), task]));
    const tasks = q("#goalTasks").value.split("\n").map((title) => title.trim()).filter(Boolean).slice(0, 20).map((title) => {
      const found = tasksByTitle.get(FinanceCore.normalize(title));
      return found ? { ...found, title } : { id: createId(), title, completed: false, completedAt: null };
    });
    const payload = {
      title: q("#goalTitleInput").value.trim(), description: q("#goalDescriptionInput").value.trim(),
      profileType: q("#goalProfileType").value, metric: q("#goalMetric").value,
      target, manualValue: number(q("#goalCurrent").value), unit: q("#goalUnit").value,
      startDate: q("#goalStartDate").value, targetDate: q("#goalTargetDate").value,
      linked: q("#goalLinked").checked && LINKED_METRICS.has(q("#goalMetric").value),
      category: q("#goalCategory").value.trim(), tasks,
      milestones: existing?.target === target && existing?.milestones?.length ? existing.milestones : defaultMilestones(target),
      status: existing?.status || "active",
    };
    if (id) await Store.updateGoal(state, id, payload); else await Store.addGoal(state, payload);
    closeEditor(); render();
    if (typeof renderAll === "function") renderAll();
    if (typeof showToast === "function") showToast(id ? "Meta atualizada." : "Meta criada.", "success");
  }

  function templateFor(name) {
    const type = profile();
    const templates = {
      personal: {
        travel: { title: "Viagem em dezembro", description: "Guardar aos poucos para viajar com tranquilidade.", metric: "financial_reserve", unit: "currency", target: 12000, manualValue: 3000, linked: false, tasks: [{ id: createId(), title: "Definir destino", completed: false }, { id: createId(), title: "Pesquisar hospedagem", completed: false }] },
        reserve: { title: "Reserva de emergência", description: "Construir uma proteção para imprevistos.", metric: "financial_reserve", unit: "currency", target: 6000, linked: false },
      },
      professional: {
        revenue: { title: "Faturamento do mês", metric: "revenue", unit: "currency", target: 15000, linked: true },
        clients: { title: "Novos clientes", metric: "clients", unit: "number", target: 10, linked: true },
      },
      business: {
        production: { title: "Produção mensal", metric: "production", unit: "number", target: 5000, linked: true },
        sales: { title: "Meta de vendas", metric: "sales", unit: "currency", target: 50000, linked: true },
      },
    };
    return templates[type]?.[name] || null;
  }

  function bind() {
    q("#openGoalBtn")?.addEventListener("click", () => openEditor());
    q("#goalForm")?.addEventListener("submit", submitGoal);
    q("#goalMetric")?.addEventListener("change", updateMetricFields);
    q("#goalLinked")?.addEventListener("change", updateMetricFields);
    qa("[data-close-goal]").forEach((button) => button.addEventListener("click", closeEditor));
    q("#goalsEmpty")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-goal-template]");
      if (button) openEditor(null, templateFor(button.dataset.goalTemplate));
    });
    q("#goalsList")?.addEventListener("click", async (event) => {
      const edit = event.target.closest("[data-edit-goal]");
      const remove = event.target.closest("[data-delete-goal]");
      const task = event.target.closest("[data-task-id]");
      const milestone = event.target.closest("[data-milestone-id]");
      const analyze = event.target.closest("[data-analyze-goal]");
      if (edit) openEditor((state.goals || []).find((goal) => goal.id === edit.dataset.editGoal));
      if (remove && confirm("Excluir esta meta?")) { await Store.removeGoal(state, remove.dataset.deleteGoal); render(); }
      if (task) { await Store.toggleGoalTask(state, task.dataset.goalId, task.dataset.taskId); render(); }
      if (milestone) { await Store.toggleGoalMilestone(state, milestone.dataset.goalId, milestone.dataset.milestoneId); render(); }
      if (analyze && profile() !== "personal") {
        const goal = (state.goals || []).find((item) => item.id === analyze.dataset.analyzeGoal);
        switchTab("agent");
        const input = q("#chatInput");
        if (input && goal) input.value = `Analise minha meta “${goal.title}”, que está em ${Math.round(progress(goal).percent)}%, e sugira o próximo passo.`;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", bind);
  window.addEventListener("fluxo-ready", () => render());
  window.addEventListener("fluxo-profile-change", () => render());
  globalThis.VerticeGoals = { render, metricValue, progress, formatValue, METRICS, LINKED_METRICS };
})();
