let state;
let currentProvider = "local";
let licenseStatus = { kind: "checking", allowed: true, daysLeft: null };
let toastTimer = null;
let clearConfirmationPending = false;
let inventoryCatalogView = "input";
const TUTORIAL_VERSION = "4";
let tutorialStepIndex = 0;

const TUTORIAL_STEPS = [
  {
    tab: "dashboard", icon: "V", label: "Começando", title: "Conheça o Vértice",
    description: "Um guia rápido para entender o aplicativo e escolher somente os recursos que fazem sentido para você.",
    points: [
      "Use para finanças pessoais, familiares, profissionais ou de um pequeno negócio.",
      "Seus dados ficam neste aparelho e os recursos principais funcionam sem mensalidade.",
      "Vendas, estoque e produção são opcionais: você não precisa preencher tudo.",
    ],
    example: "Você pode começar registrando apenas receitas e despesas. Os outros módulos ficam disponíveis quando precisar.",
  },
  {
    tab: "dashboard", icon: "⌂", label: "Visão geral", title: "Início e visão geral",
    description: "A tela inicial resume sua situação e destaca o que merece atenção agora.",
    points: [
      "Veja saldo, receitas, despesas e resultado do período.",
      "Acompanhe alertas, compromissos próximos e a saúde do seu backup.",
      "Use as ações rápidas para registrar algo sem procurar a tela certa.",
    ],
    example: "Se as despesas aumentarem ou uma conta estiver vencendo, o Vértice mostra isso na visão geral.",
  },
  {
    tab: "finance", icon: "R$", label: "Dinheiro", title: "Financeiro",
    description: "Organize o que já aconteceu e o que ainda está previsto no seu dinheiro.",
    points: [
      "Lançamentos registram entradas e saídas já realizadas.",
      "Contas a pagar e a receber guardam compromissos futuros.",
      "Categorias, orçamento e projeção ajudam a entender para onde o dinheiro vai.",
    ],
    example: "Pagou R$ 120 de energia? Registre uma despesa paga. A conta do mês que vem pode ficar como compromisso futuro.",
  },
  {
    tab: "sales", icon: "▣", label: "Recebimentos", title: "Vendas",
    description: "Registre uma venda ou um serviço concluído e acompanhe o recebimento.",
    points: [
      "Informe o cliente, os itens, a forma de pagamento e o status.",
      "Produtos com estoque podem ter a quantidade baixada automaticamente.",
      "O valor recebido entra no financeiro e a margem ajuda a avaliar o resultado.",
    ],
    example: "Um autônomo pode registrar um serviço de R$ 300; uma loja pode incluir vários produtos na mesma venda.",
  },
  {
    tab: "stock", icon: "↕", label: "Itens", title: "Estoque",
    description: "Cadastre o que você compra, usa, vende ou oferece, com controle de quantidade quando necessário.",
    points: [
      "Insumos são materiais consumidos; produtos são itens vendidos; serviços não exigem estoque.",
      "Entradas, saídas, ajustes e perdas mantêm o histórico organizado.",
      "O estoque mínimo gera alertas antes de um item acabar.",
    ],
    example: "Farinha pode ser um insumo, bolo um produto e consultoria um serviço sem controle de quantidade.",
  },
  {
    tab: "production", icon: "⚙", label: "Transformação", title: "Fichas técnicas e produção",
    description: "Use este módulo somente se você transforma insumos em um produto final.",
    points: [
      "A ficha técnica define os ingredientes, rendimento, perdas e custos.",
      "O Vértice calcula custo estimado e disponibilidade antes de produzir.",
      "Ao registrar um lote, os insumos são consumidos e o produto final entra no estoque.",
    ],
    example: "Uma receita pode usar 1 kg de farinha para produzir 20 unidades, com custo e margem calculados automaticamente.",
  },
  {
    tab: "parties", icon: "◎", label: "Contatos", title: "Clientes e fornecedores",
    description: "Mantenha contatos e históricos relacionados às suas movimentações, quando isso for útil.",
    points: [
      "Clientes podem ser ligados a vendas e recebimentos.",
      "Fornecedores podem ser ligados a compras, despesas e insumos.",
      "No uso pessoal, esta área é opcional e pode ser ignorada.",
    ],
    example: "Cadastre um cliente recorrente para localizar rapidamente suas vendas e valores em aberto.",
  },
  {
    tab: "goals", icon: "⌖", label: "Direção", title: "Objetivos e metas",
    description: "Transforme planos em metas mensuráveis, prazos, marcos e tarefas.",
    points: [
      "No perfil Pessoal, acompanhe conquistas e objetivos sem ferramentas comerciais.",
      "No perfil Pro, ligue faturamento, clientes, serviços e recebimentos aos registros.",
      "No perfil Gestão, acompanhe vendas, produção, margem e redução de perdas.",
    ],
    example: "Uma viagem pode avançar de R$ 3.000 para R$ 12.000; uma empresa pode acompanhar 3.200 de 5.000 unidades produzidas.",
  },
  {
    tab: "reports", icon: "▥", label: "Análise", title: "Relatórios",
    description: "Transforme seus registros em comparações simples para tomar decisões melhores.",
    points: [
      "Compare receitas e despesas ao longo dos meses.",
      "Veja categorias com maior impacto e o resultado do período.",
      "Quanto mais consistentes forem os registros, mais úteis serão as análises.",
    ],
    example: "Descubra se alimentação, transporte ou matéria-prima cresceu e ajuste o planejamento do próximo mês.",
  },
  {
    tab: "agent", icon: "✦", label: "Conversa", title: "Agente financeiro local",
    description: "Converse em linguagem natural para registrar, consultar e organizar informações com confirmação.",
    points: [
      "Escreva como você falaria normalmente; não é preciso decorar palavras-chave.",
      "O modo local funciona sem enviar seus dados financeiros para uma nuvem.",
      "Antes de uma ação importante, confira os dados apresentados para confirmação.",
    ],
    example: "Digite “paguei 80 reais de internet hoje” e confira a sugestão antes de salvar.",
  },
  {
    tab: "settings", icon: "✓", label: "Proteção", title: "Backup, privacidade e licença",
    description: "Finalize conhecendo os controles que protegem seus dados e personalizam o aplicativo.",
    points: [
      "Crie backups regulares e guarde o arquivo em um local seguro.",
      "Restaure um backup para recuperar ou transferir seus registros.",
      "Ajuste perfil, aparência e licença; integrações avançadas continuam opcionais.",
    ],
    example: "Uma cópia semanal evita perder seu histórico se o navegador ou o aparelho for trocado.",
  },
];

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
  })[character]);
}

function formatRichText(value) {
  return escapeHtml(value)
    .replace(/\*([^*]+)\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br>");
}

function showToast(message, type = "") {
  const toast = $("#toast");
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `toast ${type}`.trim();
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2800);
}

function setFormMessage(element, text, type = "") {
  if (!element) return;
  element.textContent = text;
  element.className = `form-message ${type}`.trim();
}

function formatCommercialDate(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.toLocaleDateString("pt-BR") : "";
}

function commercialStatusCopy(status = licenseStatus) {
  if (status.kind === "licensed") {
    const expiration = status.payload?.expiresAt ? ` até ${formatCommercialDate(status.payload.expiresAt)}` : " vitalícia";
    return { badge: "Licenciado", tone: "positive", text: `Licença${expiration} para ${status.payload?.customer || "cliente identificado"}.` };
  }
  if (status.kind === "disabled") return { badge: "Licença desativada", tone: "neutral", text: "O controle comercial está desativado nesta publicação." };
  if (status.kind === "trial" && status.allowed) return { badge: `${status.daysLeft} dia${status.daysLeft === 1 ? "" : "s"}`, tone: status.daysLeft <= 3 ? "warning" : "neutral", text: `Avaliação gratuita ativa por mais ${status.daysLeft} dia${status.daysLeft === 1 ? "" : "s"}. Seus dados serão preservados após o prazo.` };
  return { badge: "Ativação necessária", tone: "negative", text: "O período de avaliação terminou. Ative uma licença para continuar usando o aplicativo." };
}

function openLicenseModal() {
  const modal = $("#licenseModal"); if (!modal) return;
  $("#licenseModalStatus").textContent = commercialStatusCopy().text;
  $("#continueTrialBtn").hidden = !licenseStatus.allowed || licenseStatus.kind === "licensed";
  modal.hidden = false; document.body.classList.add("modal-open");
  setTimeout(() => $("#licenseCodeInput")?.focus(), 50);
}

function closeLicenseModal() {
  if (!licenseStatus.allowed) return;
  $("#licenseModal").hidden = true;
  if (!$(".modal-backdrop:not([hidden])")) document.body.classList.remove("modal-open");
}

function renderCommercialStatus() {
  const copy = commercialStatusCopy();
  const badge = $("#licenseStatusBadge");
  if (badge) { badge.textContent = copy.badge; badge.className = `status-badge ${copy.tone}`; }
  if ($("#licenseSummary")) $("#licenseSummary").textContent = copy.text;
  if ($("#licenseModalStatus")) $("#licenseModalStatus").textContent = copy.text;
  if ($("#productIdentity")) $("#productIdentity").textContent = `${ProductConfig.name} — ${ProductConfig.edition} ${ProductConfig.version}`;
  const banner = $("#commercialBanner");
  if (banner) {
    const visible = licenseStatus.kind === "trial" && licenseStatus.daysLeft <= 5;
    banner.hidden = !visible;
    banner.textContent = visible ? `Avaliação: ${licenseStatus.daysLeft} dia${licenseStatus.daysLeft === 1 ? "" : "s"} restante${licenseStatus.daysLeft === 1 ? "" : "s"} · Ativar` : "";
  }
  const support = $("#supportLink");
  if (support) {
    const whatsapp = String(ProductConfig.seller?.supportWhatsapp || "").replace(/\D/g, "");
    const email = String(ProductConfig.seller?.supportEmail || "").trim();
    if (whatsapp) support.href = `https://wa.me/${whatsapp}`;
    else if (email) support.href = `mailto:${encodeURIComponent(email)}`;
    support.hidden = !(whatsapp || email);
  }
}

function backupHealth() {
  const activityCount = (state?.transactions?.length || 0) + (state?.sales?.length || 0) + (state?.products?.length || 0) + (state?.obligations?.length || 0);
  const reminderDays = Math.max(1, Number(state?.ui?.backupReminderDays) || 7);
  const lastBackupAt = state?.ui?.lastBackupAt;
  const lastBackupTime = lastBackupAt ? new Date(lastBackupAt).getTime() : NaN;
  const daysSince = Number.isFinite(lastBackupTime) ? Math.max(0, Math.floor((Date.now() - lastBackupTime) / 86400000)) : null;
  return { activityCount, reminderDays, lastBackupAt, daysSince, due: activityCount > 0 && (daysSince === null || daysSince >= reminderDays) };
}

function renderBackupHealth() {
  const health = backupHealth();
  const badge = $("#backupStatusBadge"), card = $("#backupHealthCard"), alert = $("#dashboardBackupAlert");
  if ($("#backupReminderSelect")) $("#backupReminderSelect").value = String(health.reminderDays);
  if ($("#undoImportBtn")) $("#undoImportBtn").disabled = !state?.ui?.lastImportAt;
  let title = "Pronto para o primeiro backup";
  let text = health.activityCount ? "Você já possui dados. Crie sua primeira cópia de segurança." : "Quando começar a registrar dados, crie uma cópia de segurança regularmente.";
  let tone = "neutral", badgeText = "Sem backup";
  if (health.lastBackupAt) {
    title = health.due ? "Backup precisa ser atualizado" : "Dados protegidos recentemente";
    text = `Última cópia em ${formatCommercialDate(health.lastBackupAt)}${health.daysSince === 0 ? " (hoje)" : `, há ${health.daysSince} dia${health.daysSince === 1 ? "" : "s"}`}.`;
    tone = health.due ? "warning" : "positive"; badgeText = health.due ? "Atualizar" : "Em dia";
  } else if (health.due) tone = "warning";
  if (badge) { badge.textContent = badgeText; badge.className = `status-badge ${tone}`; }
  if (card) { card.className = `backup-health-card ${tone}`; card.innerHTML = `<strong>${escapeHtml(title)}</strong><span>${escapeHtml(text)}</span>`; }
  if (alert) { alert.hidden = !health.due; $("#dashboardBackupTitle").textContent = title; $("#dashboardBackupText").textContent = text; }
}

function timeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

function usageCopy() {
  const type = state?.company?.usageType || "personal";
  if (type === "business") return { dashboard: "Veja o que merece atenção no seu negócio." };
  if (type === "professional") return { dashboard: "Veja o que merece atenção no seu trabalho e nas suas finanças." };
  return { dashboard: "Veja o que merece atenção nas suas finanças." };
}

function renderTutorialStep() {
  const step = TUTORIAL_STEPS[tutorialStepIndex];
  if (!step) return;
  const finalStep = tutorialStepIndex === TUTORIAL_STEPS.length - 1;
  $("#tutorialProgressText").textContent = `Passo ${tutorialStepIndex + 1} de ${TUTORIAL_STEPS.length}`;
  $("#tutorialProgressBar").style.width = `${((tutorialStepIndex + 1) / TUTORIAL_STEPS.length) * 100}%`;
  $("#tutorialStepIcon").textContent = step.icon;
  $("#tutorialStepLabel").textContent = step.label;
  $("#tutorialTitle").textContent = step.title;
  $("#tutorialDescription").textContent = step.description;
  $("#tutorialExampleText").textContent = step.example;
  const pointList = $("#tutorialPoints");
  pointList.replaceChildren(...step.points.map((point) => {
    const item = document.createElement("li");
    item.textContent = point;
    return item;
  }));
  $("#tutorialPreviousBtn").disabled = tutorialStepIndex === 0;
  $("#tutorialNextBtn").textContent = finalStep ? "Concluir tutorial" : "Próximo";
  switchTab(step.tab, false);
}

function openTutorial({ auto = false } = {}) {
  if (globalThis.LocalAuth?.isLocked?.()) return;
  if (auto && state?.ui?.tutorialSeenVersion === TUTORIAL_VERSION) return;
  if (!$("#onboardingModal")?.hidden || (!licenseStatus.allowed && !$("#licenseModal")?.hidden)) return;
  tutorialStepIndex = 0;
  $("#tutorialModal").hidden = false;
  document.body.classList.add("modal-open");
  renderTutorialStep();
  setTimeout(() => $("#tutorialCloseBtn")?.focus(), 50);
}

async function closeTutorial({ completed = false } = {}) {
  const modal = $("#tutorialModal");
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  if (!$(".modal-backdrop:not([hidden])")) document.body.classList.remove("modal-open");
  if (state) {
    await Store.setUi(state, {
      tutorialSeenVersion: TUTORIAL_VERSION,
      tutorialCompletedAt: completed ? new Date().toISOString() : (state.ui?.tutorialCompletedAt || null),
    });
  }
  if (completed) showToast("Tutorial concluído. Você pode revê-lo em Ajuda.", "success");
}

function nextTutorialStep() {
  if (tutorialStepIndex >= TUTORIAL_STEPS.length - 1) {
    closeTutorial({ completed: true });
    return;
  }
  tutorialStepIndex += 1;
  renderTutorialStep();
}

function previousTutorialStep() {
  if (tutorialStepIndex === 0) return;
  tutorialStepIndex -= 1;
  renderTutorialStep();
}

function switchTab(tab, persist = true) {
  const normalized = ["dashboard", "finance", "goals", "sales", "stock", "production", "more", "parties", "reports", "agent", "settings"].includes(tab) ? tab : "dashboard";
  $$(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.id === `tab-${normalized}`));
  $$(".nav-button").forEach((button) => {
    const active = button.dataset.tab === normalized;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
  });
  if (persist && state) Store.setUi(state, { activeTab: normalized });
  if (normalized === "reports") renderReports();
  if (normalized === "stock") renderInventory();
  if (normalized === "goals") globalThis.VerticeGoals?.render(state);
  if (normalized === "agent") setTimeout(() => $("#chatInput")?.focus(), 50);
}

function categoryOptions(type, selected = "") {
  const builtIn = Object.entries(FinanceCore.CATEGORY_DEFINITIONS)
    .filter(([, definition]) => definition.kind === "both" || definition.kind === type)
    .map(([key, definition]) => ({ key, label: definition.label }));
  const custom = Object.entries(state.customCategories || {}).map(([key, definition]) => ({ key, label: definition.label || FinanceCore.titleCase(key) }));
  return [...builtIn, ...custom]
    .filter((item, index, array) => array.findIndex((candidate) => candidate.key === item.key) === index)
    .map((item) => `<option value="${escapeHtml(item.key)}"${item.key === selected ? " selected" : ""}>${escapeHtml(item.label)}</option>`)
    .join("");
}

function renderDashboard() {
  const current = FinanceCore.periodMetrics(state, 0);
  const previous = FinanceCore.periodMetrics(state, -1);
  const health = FinanceCore.healthScore(state);
  const balance = FinanceCore.allTimeBalance(state);
  const resultChange = FinanceCore.change(current.result, previous.result);

  $("#companyBrand").textContent = state.company?.name || "Gestão financeira inteligente";
  $("#periodLabel").textContent = new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const personalName = state.profile?.name ? `, ${state.profile.name}` : "";
  $("#greetingTitle").textContent = `${timeGreeting()}${personalName}`;
  $("#greetingSubtitle").textContent = current.count ? usageCopy().dashboard : "Registre os primeiros lançamentos para iniciar a análise.";

  $("#cashBalance").textContent = FinanceCore.fmtBRL(balance);
  $("#totalIncome").textContent = FinanceCore.fmtBRL(current.income);
  $("#totalExpense").textContent = FinanceCore.fmtBRL(current.expense);
  $("#monthResult").textContent = FinanceCore.fmtBRL(current.result);
  $("#monthResult").style.color = current.result < 0 ? "#ffb0aa" : "";

  const trend = $("#balanceTrend");
  if (resultChange == null) {
    trend.textContent = "Sem comparação";
    trend.className = "trend-badge neutral";
  } else {
    trend.textContent = `${resultChange >= 0 ? "↑" : "↓"} ${FinanceCore.fmtPct(Math.abs(resultChange))} no resultado`;
    trend.className = `trend-badge ${resultChange >= 0 ? "positive" : "negative"}`;
  }

  $("#marginKpi").textContent = FinanceCore.fmtPct(current.margin);
  $("#marginHint").textContent = current.margin == null
    ? "Sem receita no período"
    : current.margin >= 20 ? "Boa capacidade de geração" : current.margin >= 5 ? "Margem moderada" : "Margem exige atenção";
  $("#healthScore").textContent = String(health.score);
  $("#healthLabel").textContent = health.label;
  $("#healthLabel").className = `status-dot ${health.tone}`;
  $("#healthSummary").textContent = health.summary;

  renderInsights();
  renderCategoryBars($("#categoryBars"), FinanceCore.expensesByCategory(state, 0), { maxItems: 5 });
  renderTransactionList($("#recentTransactions"), state.transactions.slice(0, 5), { compact: true });
}

function renderInsights() {
  const coreItems = FinanceCore.insights(state);
  const learningItems = typeof LocalLearningEngine !== "undefined"
    ? LocalLearningEngine.generateIdeas(state).slice(0, 2).map((idea) => ({
      type: idea.priority === "high" ? "warning" : "info",
      title: idea.title,
      text: idea.description,
    }))
    : [];
  const items = [...coreItems, ...learningItems].filter((item, index, list) => list.findIndex((candidate) => candidate.title === item.title) === index).slice(0, 8);
  $("#insightsList").innerHTML = items.length
    ? items.map((item) => `
      <article class="insight-item ${escapeHtml(item.type)}">
        <span class="insight-marker"></span>
        <div class="insight-content"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.text)}</p></div>
      </article>`).join("")
    : `<div class="empty-state">Nenhum alerta relevante foi identificado.</div>`;
}

function renderCategoryBars(container, entries, options = {}) {
  const items = entries.slice(0, options.maxItems || entries.length);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  if (!items.length || total <= 0) {
    container.innerHTML = `<div class="empty-state">Ainda não existem despesas classificadas neste mês.</div>`;
    return;
  }
  const max = Math.max(...items.map(([, value]) => value), 1);
  container.innerHTML = items.map(([category, value]) => {
    const width = Math.max(3, (value / max) * 100);
    const share = (value / total) * 100;
    return `<div class="bar-item">
      <div class="bar-meta"><strong>${escapeHtml(FinanceCore.labelFor(category, state.customCategories))}</strong><span>${escapeHtml(FinanceCore.fmtBRL(value))}</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${width.toFixed(1)}%"></div></div>
      <div class="bar-subtext"><span>${FinanceCore.fmtPct(share)} das despesas</span><span></span></div>
    </div>`;
  }).join("");
}

function transactionItemHtml(transaction, compact = false) {
  const typeLabel = transaction.type === "income" ? "Receita" : "Despesa";
  const sign = transaction.type === "income" ? "+" : "−";
  const metaParts = [FinanceCore.labelFor(transaction.category, state.customCategories), FinanceCore.displayDate(transaction.date)];
  if (transaction.party) metaParts.unshift(transaction.party);
  return `<article class="transaction-item" data-id="${escapeHtml(transaction.id)}">
    <div class="transaction-icon ${transaction.type}" aria-hidden="true">${transaction.type === "income" ? "↗" : "↘"}</div>
    <div class="transaction-copy"><strong>${escapeHtml(transaction.description)}</strong><span>${escapeHtml(metaParts.join(" · "))}</span></div>
    <div class="transaction-value"><strong class="${transaction.type}">${sign} ${escapeHtml(FinanceCore.fmtBRL(transaction.amount))}</strong>
      ${compact ? "" : `<div class="transaction-actions"><button class="mini-action edit-transaction" type="button" data-id="${escapeHtml(transaction.id)}">Editar</button><button class="mini-action delete delete-transaction" type="button" data-id="${escapeHtml(transaction.id)}">Excluir</button></div>`}
    </div>
    <span class="sr-only">${typeLabel}</span>
  </article>`;
}

function renderTransactionList(container, transactions, options = {}) {
  container.innerHTML = transactions.length
    ? transactions.map((transaction) => transactionItemHtml(transaction, options.compact)).join("")
    : `<div class="empty-state">Nenhum lançamento registrado.</div>`;
}

function renderReports() {
  renderEvolutionChart();
  renderDre();
  const expenses = FinanceCore.expensesByCategory(state, 0);
  renderCategoryBars($("#reportCategoryBars"), expenses);
  renderBudgets(expenses);
  renderFilteredTransactions();
}

function renderEvolutionChart() {
  const series = FinanceCore.monthlySeries(state, 6);
  const max = Math.max(1, ...series.flatMap((month) => [month.income, month.expense]));
  $("#evolutionChart").innerHTML = series.map((month) => {
    const incomeHeight = month.income ? Math.max(3, (month.income / max) * 100) : 2;
    const expenseHeight = month.expense ? Math.max(3, (month.expense / max) * 100) : 2;
    return `<div class="evolution-month" title="${escapeHtml(month.fullLabel)}">
      <div class="evolution-bars"><div class="evolution-bar income" style="height:${incomeHeight.toFixed(1)}%" title="Receitas: ${escapeHtml(FinanceCore.fmtBRL(month.income))}"></div><div class="evolution-bar expense" style="height:${expenseHeight.toFixed(1)}%" title="Despesas: ${escapeHtml(FinanceCore.fmtBRL(month.expense))}"></div></div>
      <div class="evolution-label">${escapeHtml(month.label)}</div>
    </div>`;
  }).join("");
}

function renderDre() {
  const dre = FinanceCore.managementStatement(state);
  const rows = [
    ["Receita bruta gerencial", dre.revenue],
    ["(−) Custos variáveis estimados", -dre.variableCosts],
    ["(−) Despesas operacionais", -dre.operatingExpenses],
    ["(−) Impostos e taxas", -dre.taxes],
  ];
  $("#dreTable").innerHTML = rows.map(([label, value]) => `<div class="statement-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(FinanceCore.fmtBRL(value))}</strong></div>`).join("")
    + `<div class="statement-row result"><span>Resultado gerencial</span><strong>${escapeHtml(FinanceCore.fmtBRL(dre.result))}</strong></div>`;
}

function renderBudgets(expenses) {
  const entries = Object.entries(state.budgets || {});
  const container = $("#budgetBars");
  if (!entries.length) {
    container.innerHTML = `<div class="empty-state">Defina um orçamento pelo agente, por exemplo: “orçamento de R$ 1.000 para marketing”.</div>`;
    return;
  }
  const spentMap = Object.fromEntries(expenses);
  container.innerHTML = entries.map(([category, budget]) => {
    const spent = spentMap[category] || 0;
    const ratio = budget > 0 ? (spent / budget) * 100 : 0;
    const tone = ratio > 100 ? "danger" : ratio >= 80 ? "warning" : "";
    return `<div class="bar-item">
      <div class="bar-meta"><strong>${escapeHtml(FinanceCore.labelFor(category, state.customCategories))}</strong><span>${escapeHtml(FinanceCore.fmtBRL(spent))} / ${escapeHtml(FinanceCore.fmtBRL(budget))}</span></div>
      <div class="bar-track"><div class="bar-fill ${tone}" style="width:${Math.min(100, Math.max(3, ratio)).toFixed(1)}%"></div></div>
      <div class="bar-subtext"><span>${FinanceCore.fmtPct(ratio)} utilizado</span><span>${ratio > 100 ? `${FinanceCore.fmtBRL(spent - budget)} acima` : `${FinanceCore.fmtBRL(Math.max(0, budget - spent))} disponível`}</span></div>
    </div>`;
  }).join("");
}

function renderFilteredTransactions() {
  const query = FinanceCore.normalize($("#transactionSearch").value);
  const filter = $("#transactionFilter").value;
  const transactions = state.transactions.filter((transaction) => {
    const matchesType = filter === "all" || transaction.type === filter;
    const haystack = FinanceCore.normalize([transaction.description, transaction.party, FinanceCore.labelFor(transaction.category, state.customCategories)].join(" "));
    return matchesType && (!query || haystack.includes(query));
  });
  renderTransactionList($("#allTransactions"), transactions, { compact: false });
}

function formatStockQuantity(value) {
  return Number(value || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

function catalogOptionGroups(products, selected = "") {
  const groups = [
    ["Insumos", products.filter((product) => CatalogSeparation.isInput(product))],
    ["Produtos fabricados", products.filter((product) => CatalogSeparation.isManufactured(product))],
    ["Produtos de revenda", products.filter((product) => product.kind === "resale")],
    ["Serviços", products.filter((product) => CatalogSeparation.isService(product))],
  ];
  return groups.filter(([, items]) => items.length).map(([label, items]) => `<optgroup label="${escapeHtml(label)}">${items.sort((a, b) => a.name.localeCompare(b.name, "pt-BR")).map((product) => `<option value="${escapeHtml(product.id)}"${product.id === selected ? " selected" : ""}>${escapeHtml(product.name)} · ${escapeHtml(formatStockQuantity(product.stockQuantity))} ${escapeHtml(product.unit)}</option>`).join("")}</optgroup>`).join("");
}

function inventoryProductOptions(selected = "") {
  const products = (state.products || []).filter((product) => product.active !== false && product.trackStock !== false && !CatalogSeparation.isService(product));
  return catalogOptionGroups(products, selected);
}

function catalogRelationshipText(product) {
  if (CatalogSeparation.isInput(product)) {
    const recipes = CatalogSeparation.recipesUsingProduct(state, product.id);
    return recipes.length ? `Usado em ${recipes.length} ficha${recipes.length === 1 ? "" : "s"}: ${recipes.slice(0, 2).map((recipe) => recipe.productName).join(", ")}${recipes.length > 2 ? "…" : ""}` : "Ainda não está ligado a nenhuma ficha técnica";
  }
  if (CatalogSeparation.isManufactured(product)) {
    const recipe = CatalogSeparation.recipeForProduct(state, product.id);
    return recipe ? `Ficha técnica ativa · versão ${recipe.version || 1}` : "Sem ficha técnica: o consumo de insumos não será automático";
  }
  if (product.kind === "resale") return "Produto comprado pronto para venda, sem ficha técnica";
  return "Serviço sem controle físico de estoque";
}

function stockProductHtml(product) {
  const status = FinanceCore.productStockStatus(product);
  const costValue = Number(product.stockQuantity || 0) * Number(product.costPrice || 0);
  const role = CatalogSeparation.roleForKind(product.kind);
  const recipe = CatalogSeparation.recipeForProduct(state, product.id);
  const usage = CatalogSeparation.recipesUsingProduct(state, product.id);
  const relationTone = CatalogSeparation.isManufactured(product) && !recipe ? "warning" : CatalogSeparation.isInput(product) && !usage.length ? "neutral" : "positive";
  let actions = "";
  if (!CatalogSeparation.isService(product)) {
    actions += `<button class="mini-action stock-in-action" data-id="${escapeHtml(product.id)}" type="button">+ Entrada</button>`;
    actions += `<button class="mini-action stock-out-action" data-id="${escapeHtml(product.id)}" type="button">− ${CatalogSeparation.isInput(product) ? "Consumo" : "Saída"}</button>`;
  }
  if (CatalogSeparation.isManufactured(product)) {
    actions += recipe
      ? `<button class="mini-action produce-product-action" data-id="${escapeHtml(product.id)}" type="button">Produzir</button><button class="mini-action recipe-product-action" data-id="${escapeHtml(product.id)}" type="button">Ver ficha</button>`
      : `<button class="mini-action recipe-product-action" data-id="${escapeHtml(product.id)}" type="button">Criar ficha</button>`;
  }
  actions += `<button class="mini-action edit-product-action" data-id="${escapeHtml(product.id)}" type="button">Editar</button><button class="mini-action delete remove-product-action" data-id="${escapeHtml(product.id)}" type="button">Desativar</button>`;
  return `<article class="inventory-product catalog-item role-${escapeHtml(role)}" data-id="${escapeHtml(product.id)}">
    <div class="catalog-item-marker ${escapeHtml(role)}">${role === "input" ? "I" : role === "product" ? "P" : "S"}</div>
    <div class="inventory-product-main">
      <div class="inventory-product-title"><strong>${escapeHtml(product.name)}</strong><span class="catalog-type-badge ${escapeHtml(role)}">${escapeHtml(CatalogSeparation.kindLabel(product.kind))}</span><span class="stock-status ${escapeHtml(status.tone)}">${escapeHtml(status.label)}</span></div>
      <div class="inventory-product-meta">
        ${product.sku ? `<span>SKU: ${escapeHtml(product.sku)}</span>` : ""}${product.barcode ? `<span>EAN: ${escapeHtml(product.barcode)}</span>` : ""}${product.location ? `<span>Local: ${escapeHtml(product.location)}</span>` : ""}
        <span>Custo: ${escapeHtml(product.costPrice ? FinanceCore.fmtBRL(product.costPrice) : "não informado")}</span>${!CatalogSeparation.isInput(product) ? `<span>Venda: ${escapeHtml(product.unitPrice ? FinanceCore.fmtBRL(product.unitPrice) : "não informado")}</span>` : ""}<span>Valor em estoque: ${escapeHtml(FinanceCore.fmtBRL(costValue))}</span>
      </div>
      <div class="catalog-relationship-line ${relationTone}"><span>${relationTone === "positive" ? "✓" : relationTone === "warning" ? "!" : "•"}</span>${escapeHtml(catalogRelationshipText(product))}</div>
    </div>
    <div class="inventory-product-stock"><strong>${escapeHtml(formatStockQuantity(product.stockQuantity))}</strong><span>${escapeHtml(product.unit)} · mín. ${escapeHtml(formatStockQuantity(product.minStock))}</span>${typeof InventoryProfessional !== "undefined" && !CatalogSeparation.isService(product) ? (()=>{const a=InventoryProfessional.reorderAnalysis(state,product); return `<small>${a.daysCover==null?"Sem consumo recente":`${a.daysCover.toFixed(1).replace(".",",")} dias de cobertura`}</small>`})() : ""}</div>
    <div class="inventory-actions">${actions}</div>
  </article>`;
}

function stockKindOptionsForView(view, selected = "all") {
  const kinds = view === "input"
    ? [["all", "Todos os insumos"], ["raw_material", "Matérias-primas"], ["packaging", "Embalagens"]]
    : view === "product"
      ? [["all", "Todos os produtos"], ["finished", "Fabricados"], ["resale", "Revenda"]]
      : [["all", "Todos os tipos"], ["raw_material", "Matérias-primas"], ["packaging", "Embalagens"], ["finished", "Fabricados"], ["resale", "Revenda"], ["service", "Serviços"]];
  return kinds.map(([value, label]) => `<option value="${value}"${value === selected ? " selected" : ""}>${label}</option>`).join("");
}

function setInventoryCatalogView(view = "input") {
  inventoryCatalogView = ["input", "product", "all"].includes(view) ? view : "input";
  $$("[data-inventory-view]").forEach((button) => {
    const active = button.dataset.inventoryView === inventoryCatalogView;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const labels = inventoryCatalogView === "input"
    ? { eyebrow: "Catálogo de insumos", title: "Insumos", description: "Itens consumidos na produção, como ingredientes e embalagens.", hint: "Cadastre aqui tudo o que entra nas fichas técnicas." }
    : inventoryCatalogView === "product"
      ? { eyebrow: "Catálogo de produtos", title: "Produtos", description: "Itens produzidos por você ou comprados prontos para revenda.", hint: "Produtos fabricados podem ter ficha técnica; produtos de revenda não precisam." }
      : { eyebrow: "Catálogo completo", title: "Todos os itens", description: "Visão conjunta de insumos, produtos e serviços.", hint: "Use os filtros para localizar rapidamente o item desejado." };
  $("#inventoryCatalogEyebrow").textContent = labels.eyebrow;
  $("#inventoryCatalogTitle").textContent = labels.title;
  $("#inventoryCatalogDescription").textContent = labels.description;
  $("#inventoryCatalogHint").textContent = labels.hint;
  const kindFilter = $("#stockKindFilter");
  if (kindFilter) kindFilter.innerHTML = stockKindOptionsForView(inventoryCatalogView);
  renderInventoryProducts();
}

function renderCatalogRelationshipSummary() {
  const container = $("#catalogRelationshipSummary");
  if (!container) return;
  const summary = CatalogSeparation.relationshipSummary(state);
  container.innerHTML = `
    <article><span class="relationship-number">${summary.inputsInUse.length}/${summary.inputs.length}</span><div><strong>Insumos vinculados</strong><small>Já aparecem em pelo menos uma ficha técnica.</small></div></article>
    <article><span class="relationship-number">${summary.productsWithRecipe.length}/${summary.manufactured.length}</span><div><strong>Produtos com ficha</strong><small>Podem baixar insumos automaticamente ao produzir.</small></div></article>
    <article><span class="relationship-number">${summary.resale.length}</span><div><strong>Produtos de revenda</strong><small>Entram prontos no estoque e são baixados na venda.</small></div></article>
    <article class="${summary.productsWithoutRecipe.length ? "attention" : "ok"}"><span class="relationship-number">${summary.productsWithoutRecipe.length}</span><div><strong>Fichas pendentes</strong><small>${summary.productsWithoutRecipe.length ? "Produtos fabricados ainda sem composição." : "Todos os fabricados possuem ficha."}</small></div></article>`;
}

function renderInventoryProducts() {
  const container = $("#inventoryProductList");
  if (!container) return;
  const query = FinanceCore.normalize($("#stockSearch")?.value || "");
  const filter = $("#stockFilter")?.value || "all";
  const kindFilter = $("#stockKindFilter")?.value || "all";
  const products = (state.products || []).filter((product) => {
    if (product.active === false) return false;
    const roleMatches = inventoryCatalogView === "all" || CatalogSeparation.roleForKind(product.kind) === inventoryCatalogView;
    const status = FinanceCore.productStockStatus(product).key;
    const haystack = FinanceCore.normalize(`${product.name} ${product.sku || ""} ${product.barcode || ""} ${product.location || ""}`);
    return roleMatches && (kindFilter === "all" || product.kind === kindFilter) && (!query || haystack.includes(query)) && (filter === "all" || status === filter);
  }).sort((a, b) => {
    const roleOrder = { input: 0, product: 1, service: 2 };
    const roleDiff = roleOrder[CatalogSeparation.roleForKind(a.kind)] - roleOrder[CatalogSeparation.roleForKind(b.kind)];
    const statusOrder = { out: 0, low: 1, ok: 2, untracked: 3 };
    const statusDiff = statusOrder[FinanceCore.productStockStatus(a).key] - statusOrder[FinanceCore.productStockStatus(b).key];
    return roleDiff || statusDiff || a.name.localeCompare(b.name, "pt-BR");
  });
  $("#inventoryCatalogCount").textContent = `${products.length} ${products.length === 1 ? "item" : "itens"}`;
  if (!products.length) {
    const action = inventoryCatalogView === "input" ? "Cadastre o primeiro insumo para montar suas fichas técnicas." : inventoryCatalogView === "product" ? "Cadastre o primeiro produto fabricado ou de revenda." : "Nenhum item encontrado com estes filtros.";
    container.innerHTML = `<div class="empty-state">${escapeHtml(action)}</div>`;
    return;
  }
  if (inventoryCatalogView !== "all") {
    container.innerHTML = products.map(stockProductHtml).join("");
    return;
  }
  const groups = [
    ["Insumos", products.filter(CatalogSeparation.isInput)],
    ["Produtos", products.filter(CatalogSeparation.isProduct)],
    ["Serviços", products.filter(CatalogSeparation.isService)],
  ].filter(([, items]) => items.length);
  container.innerHTML = groups.map(([title, items]) => `<section class="catalog-group"><header><strong>${escapeHtml(title)}</strong><span>${items.length}</span></header>${items.map(stockProductHtml).join("")}</section>`).join("");
}

function renderLowStock() {
  const summary = FinanceCore.inventorySummary(state);
  const alerts = [...summary.outOfStock, ...summary.lowStock];
  $("#lowStockBadge").textContent = `${alerts.length} alerta${alerts.length === 1 ? "" : "s"}`;
  $("#lowStockList").innerHTML = alerts.length
    ? alerts.slice(0, 8).map((product) => `<article class="inventory-alert ${Number(product.stockQuantity || 0) <= 0 ? "danger" : ""}"><div><strong>${escapeHtml(product.name)}</strong><span>${escapeHtml(formatStockQuantity(product.stockQuantity))} ${escapeHtml(product.unit)} disponíveis · mínimo ${escapeHtml(formatStockQuantity(product.minStock))}</span></div><button class="mini-action stock-in-action" data-id="${escapeHtml(product.id)}" type="button">Repor</button></article>`).join("")
    : `<div class="empty-state">Nenhum produto precisa de reposição neste momento.</div>`;
}

function renderStockMovements() {
  const movements = (state.stockMovements || []).slice(0, 20);
  const labels = { in: "Entrada", out: "Saída", adjustment: "Ajuste" };
  $("#stockMovementList").innerHTML = movements.length
    ? movements.map((movement) => {
      const sign = movement.type === "in" ? "+" : movement.type === "out" ? "−" : "=";
      return `<article class="stock-movement"><div class="stock-movement-icon ${escapeHtml(movement.type)}">${sign}</div><div class="stock-movement-copy"><strong>${escapeHtml(movement.productName)}</strong><span>${escapeHtml(labels[movement.type] || "Movimentação")} · ${escapeHtml(FinanceCore.displayDate(movement.date))}${movement.note ? ` · ${escapeHtml(movement.note)}` : ""}${movement.lotNumber ? ` · lote ${escapeHtml(movement.lotNumber)}` : ""}${movement.expiryDate ? ` · val. ${escapeHtml(FinanceCore.displayDate(movement.expiryDate))}` : ""}</span></div><div class="stock-movement-value"><strong>${sign}${escapeHtml(formatStockQuantity(movement.quantity))}</strong><span>saldo ${escapeHtml(formatStockQuantity(movement.newQuantity))}</span></div></article>`;
    }).join("")
    : `<div class="empty-state">Nenhuma movimentação de estoque registrada.</div>`;
}


function activeProductOptions(selected = "", { exclude = "", purpose = "any" } = {}) {
  let products = (state.products || []).filter((product) => product.active !== false && product.id !== exclude);
  if (purpose === "output") products = products.filter((product) => CatalogSeparation.canBeRecipeOutput(product) || product.id === selected);
  if (purpose === "ingredient") products = products.filter((product) => CatalogSeparation.canBeRecipeIngredient(product, exclude) || product.id === selected);
  if (purpose === "output") {
    return products.sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map((product) => `<option value="${escapeHtml(product.id)}"${product.id === selected ? " selected" : ""}>${escapeHtml(product.name)} · ${escapeHtml(FinanceCore.unitLabel(product.unit))}</option>`).join("");
  }
  return catalogOptionGroups(products, selected);
}

function unitOptions(selected = "unidade") {
  return Object.entries(FinanceCore.UNIT_DEFINITIONS)
    .map(([key, definition]) => `<option value="${escapeHtml(key)}"${key === FinanceCore.normalizeUnit(selected) ? " selected" : ""}>${escapeHtml(definition.label)}</option>`)
    .join("");
}

function recipeIngredientRowHtml(item = {}, index = 0, outputProductId = "") {
  const product = Store.findProduct(state, item.productId || item.productName);
  const selectedId = product?.id || item.productId || "";
  const unit = FinanceCore.normalizeUnit(item.unit || product?.unit || "unidade");
  return `<div class="recipe-ingredient-row" data-index="${index}">
    <label><span>Insumo</span><select class="recipe-ingredient-product" required><option value="">Selecione</option>${activeProductOptions(selectedId, { exclude: outputProductId, purpose: "ingredient" })}</select></label>
    <label><span>Quantidade</span><input class="recipe-ingredient-quantity" type="number" min="0.001" step="0.001" value="${escapeHtml(item.quantity || "")}" placeholder="0" required></label>
    <label><span>Unidade</span><select class="recipe-ingredient-unit">${unitOptions(unit)}</select></label>
    <button class="icon-button subtle remove-recipe-ingredient" type="button" aria-label="Remover insumo" title="Remover insumo"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg></button>
  </div>`;
}

function addRecipeIngredientRow(item = {}) {
  const container = $("#recipeIngredientRows");
  const outputProductId = $("#recipeProduct").value;
  const index = container.children.length;
  container.insertAdjacentHTML("beforeend", recipeIngredientRowHtml(item, index, outputProductId));
}

function collectRecipeIngredients() {
  return $$(".recipe-ingredient-row", $("#recipeIngredientRows")).map((row) => ({
    productId: $(".recipe-ingredient-product", row).value,
    quantity: Number($(".recipe-ingredient-quantity", row).value),
    unit: $(".recipe-ingredient-unit", row).value,
  })).filter((item) => item.productId && Number.isFinite(item.quantity) && item.quantity > 0);
}

function updateRecipeLiveSummary() {
  const container = $("#recipeLiveSummary");
  if (!container || $("#recipeModal")?.hidden) return;
  const output = Store.findProduct(state, $("#recipeProduct")?.value);
  const yieldQuantity = Number($("#recipeYieldQuantity")?.value);
  const ingredients = collectRecipeIngredients();
  if (!output || !Number.isFinite(yieldQuantity) || yieldQuantity <= 0 || !ingredients.length) {
    container.innerHTML = `<div class="recipe-summary-placeholder">Informe o produto final, o rendimento e pelo menos um insumo para visualizar custo e disponibilidade.</div>`;
    return;
  }
  try {
    const draft = {
      productId: output.id,
      productName: output.name,
      yieldQuantity,
      yieldUnit: output.unit,
      wastePercent: Number($("#recipeWastePercent")?.value) || 0,
      laborCost: FinanceCore.parseAmount($("#recipeLaborCost")?.value) || 0,
      overheadCost: FinanceCore.parseAmount($("#recipeOverheadCost")?.value) || 0,
      ingredients,
    };
    const req = Store.productionRequirements(state, draft, yieldQuantity);
    const unitCost = req.totalCost / yieldQuantity;
    const shortages = req.shortages || [];
    container.innerHTML = `<div class="recipe-summary-title"><div><span>Resumo da ficha</span><strong>${escapeHtml(output.name)} · rende ${escapeHtml(formatStockQuantity(yieldQuantity))} ${escapeHtml(output.unit)}</strong></div><span class="status-chip ${shortages.length ? "overdue" : "paid"}">${shortages.length ? `${shortages.length} falta(s)` : "Insumos disponíveis"}</span></div>
      <div class="recipe-summary-metrics"><div><span>Custo do rendimento</span><strong>${escapeHtml(FinanceCore.fmtBRL(req.totalCost))}</strong></div><div><span>Custo por ${escapeHtml(output.unit)}</span><strong>${escapeHtml(FinanceCore.fmtBRL(unitCost))}</strong></div><div><span>Insumos</span><strong>${ingredients.length}</strong></div></div>
      ${shortages.length ? `<div class="recipe-shortage-list"><strong>Falta para produzir este rendimento:</strong>${shortages.map((item)=>`<span>${escapeHtml(item.productName)}: faltam ${escapeHtml(formatStockQuantity(item.quantity-item.available))} ${escapeHtml(item.unit)}</span>`).join("")}</div>` : ""}`;
  } catch (error) {
    container.innerHTML = `<div class="recipe-summary-placeholder warning">Revise as unidades dos insumos para calcular a ficha.</div>`;
  }
}

function recipeCardHtml(recipe) {
  const output = Store.findProduct(state, recipe.productId);
  let estimated = null;
  try { estimated = Store.productionRequirements(state, recipe, recipe.yieldQuantity); } catch (_) {}
  return `<article class="recipe-card" data-id="${escapeHtml(recipe.id)}">
    <div class="recipe-card-main">
      <div class="inventory-product-title"><strong>${escapeHtml(recipe.productName || output?.name || "Produto")}</strong><span class="catalog-type-badge product">Produto fabricado</span><span class="stock-status positive">Ficha ativa</span></div>
      <div class="recipe-meta">
        <span>Rende ${escapeHtml(FinanceCore.formatQuantity(recipe.yieldQuantity, recipe.yieldUnit))}</span>
        <span>${recipe.ingredients.length} insumo(s)</span>
        ${recipe.wastePercent ? `<span>Perda ${escapeHtml(formatStockQuantity(recipe.wastePercent))}%</span>` : ""}
        ${estimated ? `<span>Custo ${escapeHtml(FinanceCore.fmtBRL(estimated.totalCost))} por rendimento</span>` : ""}
        <span>Versão ${escapeHtml(recipe.version || 1)}</span>
        ${recipe.preparationMinutes ? `<span>${escapeHtml(recipe.preparationMinutes)} min</span>` : ""}
        ${typeof InventoryProfessional !== "undefined" ? (()=>{const e=InventoryProfessional.recipeEconomics(state,recipe); return e && e.marginPercent!=null ? `<span>Margem ${escapeHtml(e.marginPercent.toFixed(1).replace(".",","))}%</span>` : ""})() : ""}
      </div>
      <div class="recipe-ingredients-preview"><strong>Consome:</strong>${recipe.ingredients.slice(0, 4).map((item) => `<span>${escapeHtml(item.productName)}: ${escapeHtml(FinanceCore.formatQuantity(item.quantity, item.unit))}</span>`).join("")}${recipe.ingredients.length > 4 ? `<span>+${recipe.ingredients.length - 4} insumo(s)</span>` : ""}</div>
    </div>
    <div class="inventory-actions">
      <button class="mini-action produce-recipe-action" data-id="${escapeHtml(recipe.id)}" type="button">Produzir</button>
      <button class="mini-action edit-recipe-action" data-id="${escapeHtml(recipe.id)}" type="button">Editar ficha</button>
      <button class="mini-action delete remove-recipe-action" data-id="${escapeHtml(recipe.id)}" type="button">Desativar</button>
    </div>
  </article>`;
}

function renderProductionReadiness() {
  const container = $("#productionReadinessGrid");
  if (!container) return;
  const manufactured = (state.products || []).filter((product) => product.active !== false && CatalogSeparation.isManufactured(product));
  $("#productionReadinessBadge").textContent = `${manufactured.length} produto${manufactured.length === 1 ? "" : "s"}`;
  if (!manufactured.length) {
    container.innerHTML = `<div class="empty-state">Cadastre um produto como “fabricado” para criar a primeira ficha técnica.</div>`;
    return;
  }
  container.innerHTML = manufactured.map((product) => {
    const recipe = CatalogSeparation.recipeForProduct(state, product.id);
    if (!recipe) return `<article class="production-readiness-card warning"><div class="readiness-head"><span class="catalog-item-marker product">P</span><div><strong>${escapeHtml(product.name)}</strong><small>Produto fabricado</small></div><span class="status-chip overdue">Sem ficha</span></div><p>Cadastre a composição para descontar os insumos automaticamente.</p><button class="mini-action create-readiness-recipe" data-product-id="${escapeHtml(product.id)}" type="button">Criar ficha técnica</button></article>`;
    const readiness = CatalogSeparation.recipeReadiness(state, recipe, Store);
    const economics = typeof InventoryProfessional !== "undefined" ? InventoryProfessional.recipeEconomics(state, recipe) : null;
    const capacity = economics?.capacity?.capacity ?? null;
    return `<article class="production-readiness-card ${readiness.ready ? "ready" : "warning"}"><div class="readiness-head"><span class="catalog-item-marker product">P</span><div><strong>${escapeHtml(product.name)}</strong><small>Ficha v${escapeHtml(recipe.version || 1)}</small></div><span class="status-chip ${readiness.ready ? "paid" : "overdue"}">${readiness.ready ? "Pronto" : "Faltam insumos"}</span></div><div class="readiness-metrics"><span>Rendimento <strong>${escapeHtml(formatStockQuantity(recipe.yieldQuantity))} ${escapeHtml(recipe.yieldUnit)}</strong></span><span>Custo/un. <strong>${escapeHtml(economics ? FinanceCore.fmtBRL(economics.unitCost) : "—")}</strong></span><span>Capacidade <strong>${capacity == null || !Number.isFinite(capacity) ? "—" : `${escapeHtml(formatStockQuantity(capacity))} ${escapeHtml(product.unit)}`}</strong></span></div>${readiness.shortages.length ? `<p class="readiness-shortage">Falta: ${readiness.shortages.slice(0,2).map((item)=>`${escapeHtml(item.productName)} (${escapeHtml(formatStockQuantity(item.quantity-item.available))} ${escapeHtml(item.unit)})`).join(", ")}</p>` : ""}<div class="readiness-actions"><button class="mini-action produce-recipe-action" data-id="${escapeHtml(recipe.id)}" type="button">Produzir</button><button class="mini-action edit-recipe-action" data-id="${escapeHtml(recipe.id)}" type="button">Editar ficha</button></div></article>`;
  }).join("");
}

function renderRecipes() {
  const recipes = (state.recipes || []).filter((recipe) => recipe.active !== false);
  $("#productionRecipesBadge").textContent = `${recipes.length} ficha${recipes.length === 1 ? "" : "s"}`;
  $("#recipeList").innerHTML = recipes.length
    ? recipes.map(recipeCardHtml).join("")
    : `<div class="empty-state">Nenhuma ficha técnica cadastrada. Crie uma receita para descontar insumos automaticamente na produção.</div>`;
}

function renderProductionBatches() {
  const batches = (state.productionBatches || []).slice(0, 12);
  $("#productionBatchList").innerHTML = batches.length
    ? batches.map((batch) => `<article class="production-batch">
        <div class="production-batch-icon">P</div>
        <div class="production-batch-copy"><strong>${escapeHtml(batch.productName)}</strong><span>${escapeHtml(FinanceCore.displayDate(batch.date))} · ${batch.ingredients.length} insumo(s) consumido(s)${batch.note ? ` · ${escapeHtml(batch.note)}` : ""}${batch.lotNumber ? ` · lote ${escapeHtml(batch.lotNumber)}` : ""}${batch.expiryDate ? ` · val. ${escapeHtml(FinanceCore.displayDate(batch.expiryDate))}` : ""}</span></div>
        <div class="production-batch-value"><strong>+${escapeHtml(formatStockQuantity(batch.outputQuantity))} ${escapeHtml(batch.outputUnit)}</strong><span>${escapeHtml(FinanceCore.fmtBRL(batch.totalCost))}</span></div>
      </article>`).join("")
    : `<div class="empty-state">Nenhum lote de produção registrado.</div>`;
}

function openRecipeModal(recipe = null, productId = "") {
  const products = (state.products || []).filter((product) => product.active !== false);
  const outputs = products.filter((product) => CatalogSeparation.canBeRecipeOutput(product) || product.id === recipe?.productId);
  const ingredientsAvailable = products.filter((product) => CatalogSeparation.canBeRecipeIngredient(product));
  if (!outputs.length) {
    showToast("Cadastre primeiro um produto como fabricado.", "error");
    openProductModal(null, "product", "finished");
    return;
  }
  if (!ingredientsAvailable.length && !recipe) {
    showToast("Cadastre pelo menos um insumo antes de criar a ficha técnica.", "error");
    openProductModal(null, "input");
    return;
  }
  const selectedProduct = recipe?.productId || productId || outputs[0].id;
  $("#recipeId").value = recipe?.id || "";
  $("#recipeProduct").innerHTML = activeProductOptions(selectedProduct, { purpose: "output" });
  $("#recipeYieldQuantity").value = recipe?.yieldQuantity || "";
  $("#recipeWastePercent").value = recipe?.wastePercent || "";
  $("#recipeLaborCost").value = recipe?.laborCost ? Number(recipe.laborCost).toFixed(2).replace(".", ",") : "";
  $("#recipeOverheadCost").value = recipe?.overheadCost ? Number(recipe.overheadCost).toFixed(2).replace(".", ",") : "";
  $("#recipePreparationMinutes").value = recipe?.preparationMinutes || "";
  $("#recipeTargetMargin").value = recipe?.targetMarginPercent || "";
  $("#recipeInstructions").value = recipe?.instructions || "";
  $("#recipeNotes").value = recipe?.notes || "";
  $("#recipeIngredientRows").innerHTML = "";
  (recipe?.ingredients?.length ? recipe.ingredients : [{}]).forEach((item) => addRecipeIngredientRow(item));
  $("#recipeModalTitle").textContent = recipe ? "Editar ficha técnica" : "Nova receita de produção";
  setFormMessage($("#recipeMsg"), "");
  $("#recipeModal").hidden = false;
  updateRecipeLiveSummary();
}

function closeRecipeModal() {
  $("#recipeModal").hidden = true;
  $("#recipeForm").reset();
  $("#recipeIngredientRows").innerHTML = "";
}

async function saveRecipeFromForm(event) {
  event.preventDefault();
  const ingredients = collectRecipeIngredients();
  if (!ingredients.length) {
    setFormMessage($("#recipeMsg"), "Adicione pelo menos um insumo com quantidade válida.", "error");
    return;
  }
  const outputProductId = $("#recipeProduct").value;
  if (ingredients.some((item) => item.productId === outputProductId)) {
    setFormMessage($("#recipeMsg"), "O produto final não pode ser usado como insumo da própria ficha.", "error");
    return;
  }
  try {
    await Store.upsertRecipe(state, {
      id: $("#recipeId").value || undefined,
      productId: outputProductId,
      yieldQuantity: Number($("#recipeYieldQuantity").value),
      wastePercent: Number($("#recipeWastePercent").value) || 0,
      laborCost: FinanceCore.parseAmount($("#recipeLaborCost").value) || 0,
      overheadCost: FinanceCore.parseAmount($("#recipeOverheadCost").value) || 0,
      preparationMinutes: Number($("#recipePreparationMinutes").value) || 0,
      targetMarginPercent: Number($("#recipeTargetMargin").value) || 0,
      instructions: $("#recipeInstructions").value,
      notes: $("#recipeNotes").value,
      ingredients,
    });
    closeRecipeModal();
    renderAll();
    showToast("Ficha técnica salva.", "success");
  } catch (error) {
    const message = error?.message === "UNIT_MISMATCH"
      ? `A unidade de ${error.product || "um insumo"} não é compatível com o cadastro do estoque.`
      : error?.message === "RECIPE_SELF_REFERENCE"
        ? "O produto final não pode ser seu próprio insumo."
        : error?.message === "RECIPE_CYCLE"
          ? "A ficha criaria um ciclo de produção entre produtos. Revise os insumos intermediários."
          : error?.message === "INVALID_RECIPE_OUTPUT_KIND"
            ? "A ficha técnica deve gerar um produto cadastrado como fabricado."
            : "Não foi possível salvar a ficha técnica.";
    setFormMessage($("#recipeMsg"), message, "error");
  }
}

function productionRecipeOptions(selected = "") {
  return (state.recipes || [])
    .filter((recipe) => recipe.active !== false)
    .map((recipe) => `<option value="${escapeHtml(recipe.id)}"${recipe.id === selected ? " selected" : ""}>${escapeHtml(recipe.productName)} · rende ${escapeHtml(formatStockQuantity(recipe.yieldQuantity))} ${escapeHtml(recipe.yieldUnit)}</option>`)
    .join("");
}

function updateProductionPreview() {
  const container = $("#productionPreview");
  if (!container || $("#productionModal").hidden) return;
  const recipeId = $("#productionRecipe").value;
  const quantity = Number($("#productionQuantity").value);
  if (!recipeId || !quantity || quantity <= 0) {
    container.innerHTML = `<div class="empty-state compact">Informe a ficha e a quantidade para calcular o consumo.</div>`;
    return;
  }
  try {
    const requirements = Store.productionRequirements(state, recipeId, quantity);
    const shortageIds = new Set(requirements.shortages.map((item) => item.productId));
    container.innerHTML = `<div class="production-preview-header"><strong>Consumo calculado</strong><span>Custo estimado ${escapeHtml(FinanceCore.fmtBRL(requirements.totalCost))}</span></div>
      <div class="production-preview-list">${requirements.ingredients.map((item) => `<div class="production-preview-item ${shortageIds.has(item.productId) ? "shortage" : ""}">
        <span>${escapeHtml(item.productName)}</span>
        <strong>${escapeHtml(FinanceCore.formatQuantity(item.quantity, item.unit))}</strong>
        <small>Disponível: ${escapeHtml(FinanceCore.formatQuantity(item.available, item.unit))}</small>
      </div>`).join("")}</div>
      ${requirements.shortages.length ? `<div class="form-message error">Estoque insuficiente em ${requirements.shortages.length} insumo(s). A produção será bloqueada.</div>` : `<div class="form-message success">Todos os insumos estão disponíveis.</div>`}`;
  } catch (_) {
    container.innerHTML = `<div class="form-message error">Não foi possível calcular a ficha técnica.</div>`;
  }
}

function openProductionModal(recipeId = "") {
  const recipes = (state.recipes || []).filter((recipe) => recipe.active !== false);
  if (!recipes.length) {
    showToast("Crie uma ficha técnica antes de registrar a produção.", "error");
    openRecipeModal();
    return;
  }
  $("#productionRecipe").innerHTML = productionRecipeOptions(recipeId || recipes[0].id);
  const selected = Store.findRecipe(state, recipeId || recipes[0].id);
  $("#productionQuantity").value = selected?.yieldQuantity || "";
  $("#productionDate").value = FinanceCore.dateInputValue();
  $("#productionNote").value = "";
  $("#productionLot").value = "";
  $("#productionExpiry").value = "";
  setFormMessage($("#productionMsg"), "");
  $("#productionModal").hidden = false;
  updateProductionPreview();
}

function closeProductionModal() {
  $("#productionModal").hidden = true;
  $("#productionForm").reset();
  $("#productionPreview").innerHTML = "";
}

async function saveProductionFromForm(event) {
  event.preventDefault();
  try {
    const result = await Store.executeProduction(state, {
      recipeId: $("#productionRecipe").value,
      outputQuantity: Number($("#productionQuantity").value),
      date: new Date(`${$("#productionDate").value}T12:00:00`).toISOString(),
      note: $("#productionNote").value,
      lotNumber: $("#productionLot").value,
      expiryDate: $("#productionExpiry").value ? new Date(`${$("#productionExpiry").value}T12:00:00`).toISOString() : null,
      source: "manual",
    });
    closeProductionModal();
    renderAll();
    showToast(`${result.batch.productName}: produção registrada e insumos descontados.`, "success");
  } catch (error) {
    if (error?.message === "INSUFFICIENT_INGREDIENTS") {
      setFormMessage($("#productionMsg"), "Estoque insuficiente. Reponha os insumos destacados antes de produzir.", "error");
      updateProductionPreview();
      return;
    }
    setFormMessage($("#productionMsg"), "Não foi possível registrar a produção.", "error");
  }
}

function handleRecipeAction(event) {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  const recipe = Store.findRecipe(state, button.dataset.id);
  if (!recipe) return;
  if (button.classList.contains("produce-recipe-action")) openProductionModal(recipe.id);
  if (button.classList.contains("edit-recipe-action")) openRecipeModal(recipe);
  if (button.classList.contains("remove-recipe-action")) {
    if (!confirm(`Desativar a ficha técnica de “${recipe.productName}”? O histórico de produção será preservado.`)) return;
    Store.removeRecipe(state, recipe.id).then(() => { renderAll(); showToast("Ficha técnica desativada."); });
  }
}


function renderProfessionalInventory() {
  const container = $("#professionalStockInsights");
  if (!container || typeof InventoryProfessional === "undefined") return;
  const dashboard = InventoryProfessional.inventoryDashboard(state);
  $("#professionalStockBadge").textContent = `${dashboard.reorder.length} reposição(ões)`;
  const cards = [];
  if (dashboard.reorder.length) cards.push(`<article class="professional-insight danger"><strong>Repor agora</strong><span>${dashboard.reorder.slice(0,5).map((row)=>`${escapeHtml(row.product.name)}: sugerido ${escapeHtml(formatStockQuantity(row.suggestion))} ${escapeHtml(row.product.unit)}`).join("<br>")}</span></article>`);
  if (dashboard.deadStock.length) cards.push(`<article class="professional-insight warning"><strong>Estoque sem giro</strong><span>${dashboard.deadStock.slice(0,5).map((row)=>escapeHtml(row.product.name)).join(", ")}</span></article>`);
  if (dashboard.withoutCost.length) cards.push(`<article class="professional-insight warning"><strong>Custo incompleto</strong><span>${dashboard.withoutCost.length} item(ns) sem custo confiável.</span></article>`);
  if (dashboard.withoutLocation.length) cards.push(`<article class="professional-insight"><strong>Organização física</strong><span>${dashboard.withoutLocation.length} item(ns) sem localização cadastrada.</span></article>`);
  if (!cards.length) cards.push(`<div class="empty-state">Estoque organizado: sem recomendações críticas neste momento.</div>`);
  container.innerHTML = cards.join("");
}

function renderInventory() {
  const summary = FinanceCore.inventorySummary(state);
  const relationship = CatalogSeparation.relationshipSummary(state);
  $("#inventoryProductsKpi").textContent = String(summary.products);
  $("#inventoryProductsHint").textContent = summary.products ? `${summary.trackedProducts} com saldo controlado` : "Nenhum cadastrado";
  $("#inventoryInputsKpi").textContent = String(relationship.inputs.length);
  $("#inventoryInputsHint").textContent = `${relationship.inputsInUse.length} ligados a fichas`;
  $("#inventorySellableKpi").textContent = String(relationship.products.length);
  $("#inventorySellableHint").textContent = `${relationship.manufactured.length} fabricados · ${relationship.resale.length} revenda`;
  $("#catalogInputCount").textContent = String(relationship.inputs.length);
  $("#catalogProductCount").textContent = String(relationship.products.length);
  $("#catalogAllCount").textContent = String(summary.products);
  $("#inventoryUnitsKpi").textContent = formatStockQuantity(summary.totalUnits);
  $("#inventoryCostKpi").textContent = FinanceCore.fmtBRL(summary.costValue);
  $("#inventoryAlertsKpi").textContent = String(summary.alertCount);
  $("#inventoryAlertsHint").textContent = summary.alertCount ? "Reposição necessária" : "Estoque regular";
  if ($("#stockKindFilter") && $("#stockKindFilter").options.length <= 1) $("#stockKindFilter").innerHTML = stockKindOptionsForView(inventoryCatalogView);
  renderCatalogRelationshipSummary();
  renderLowStock();
  renderProfessionalInventory();
  renderRecipes();
  renderProductionReadiness();
  renderProductionBatches();
  renderInventoryProducts();
  renderStockMovements();
}

const PRODUCT_ROLE_CONFIG = {
  input: {
    kinds: [["raw_material", "Matéria-prima"], ["packaging", "Embalagem"]],
    title: "Novo insumo", eyebrow: "Cadastro de insumo", nameLabel: "Nome do insumo", placeholder: "Ex.: Leite integral, copo 500 ml", kindLabel: "Tipo de insumo", costLabel: "Custo de compra", stockLabel: "Saldo atual do insumo", help: "Insumos são consumidos na produção. Eles aparecem na composição das fichas técnicas.", button: "Salvar insumo",
  },
  product: {
    kinds: [["finished", "Produzido por você"], ["resale", "Comprado pronto para revenda"]],
    title: "Novo produto", eyebrow: "Cadastro de produto", nameLabel: "Nome do produto", placeholder: "Ex.: Picolé de morango", kindLabel: "Origem do produto", costLabel: "Custo unitário", stockLabel: "Saldo atual do produto", help: "Produtos fabricados podem ter ficha técnica. Produtos de revenda entram prontos no estoque.", button: "Salvar produto",
  },
  service: {
    kinds: [["service", "Serviço"]],
    title: "Novo serviço", eyebrow: "Cadastro de serviço", nameLabel: "Nome do serviço", placeholder: "Ex.: Entrega expressa", kindLabel: "Tipo", costLabel: "Custo do serviço", stockLabel: "Saldo", help: "Serviços não possuem estoque físico nem ficha técnica.", button: "Salvar serviço",
  },
};

function updateProductRoleForm(role, preferredKind = "") {
  const config = PRODUCT_ROLE_CONFIG[role] || PRODUCT_ROLE_CONFIG.product;
  $("#productRole").value = role;
  $$("[data-product-role]").forEach((button) => button.classList.toggle("active", button.dataset.productRole === role));
  const currentKind = preferredKind || $("#productKind").value;
  $("#productKind").innerHTML = config.kinds.map(([value,label]) => `<option value="${value}"${value === currentKind ? " selected" : ""}>${label}</option>`).join("");
  if (!config.kinds.some(([value]) => value === $("#productKind").value)) $("#productKind").value = config.kinds[0][0];
  $("#productModalTitle").textContent = $("#productId").value ? `Editar ${role === "input" ? "insumo" : role === "service" ? "serviço" : "produto"}` : config.title;
  $("#productModalEyebrow").textContent = config.eyebrow;
  $("#productNameLabel").textContent = config.nameLabel;
  $("#productName").placeholder = config.placeholder;
  $("#productKindLabel").textContent = config.kindLabel;
  $("#productCostLabel").textContent = config.costLabel;
  $("#productStockLabel").textContent = config.stockLabel;
  $("#productRoleHelp").innerHTML = `<strong>${role === "input" ? "Insumo" : role === "service" ? "Serviço" : "Produto"}</strong><span>${escapeHtml(config.help)}</span>`;
  $("#saveProductBtn").textContent = config.button;
  $("#productSalePriceField").hidden = role === "input";
  const service = role === "service";
  ["productBarcode", "productLocation", "productUnit", "productStockQuantity", "productMinStock", "productLeadTime", "productSafetyStock", "productReorderPoint", "productShelfLife", "productTrackStock"].forEach((id) => {
    const field = $(`#${id}`);
    const label = field?.closest("label");
    if (label) label.hidden = service;
  });
  if (service) $("#productTrackStock").checked = false;
}

function openProductModal(product = null, presetRole = "product", preferredKind = "") {
  $("#productId").value = product?.id || "";
  $("#productName").value = product?.name || "";
  $("#productSku").value = product?.sku || "";
  $("#productBarcode").value = product?.barcode || "";
  const role = product ? CatalogSeparation.roleForKind(product.kind) : presetRole;
  updateProductRoleForm(role, product?.kind || preferredKind || CatalogSeparation.rolePreset(role).kind);
  $("#productLocation").value = product?.location || "";
  $("#productLeadTime").value = product?.leadTimeDays || "";
  $("#productSafetyStock").value = product?.safetyStock || "";
  $("#productReorderPoint").value = product?.reorderPoint || "";
  $("#productShelfLife").value = product?.shelfLifeDays || "";
  $("#productUnit").value = product?.unit || "unidade";
  $("#productCostPrice").value = product?.costPrice ? Number(product.costPrice).toFixed(2).replace(".", ",") : "";
  $("#productSalePrice").value = product?.unitPrice ? Number(product.unitPrice).toFixed(2).replace(".", ",") : "";
  $("#productStockQuantity").value = product ? Number(product.stockQuantity || 0) : "";
  $("#productMinStock").value = product ? Number(product.minStock || 0) : "";
  $("#productTrackStock").checked = product ? product.trackStock !== false : role !== "service";
  updateProductRoleForm(role, product?.kind || preferredKind || $("#productKind").value);
  $("#productModal").hidden = false;
  setTimeout(() => $("#productName").focus(), 50);
}

function closeProductModal() {
  $("#productModal").hidden = true;
  $("#productForm").reset();
}

async function saveProductFromForm(event) {
  event.preventDefault();
  const id = $("#productId").value;
  const existing = id ? state.products.find((product) => product.id === id) : null;
  const stockQuantity = Math.max(0, Number($("#productStockQuantity").value) || 0);
  try {
    const product = await Store.upsertProduct(state, {
      id: id || undefined,
      name: $("#productName").value,
      sku: $("#productSku").value,
      barcode: $("#productBarcode").value,
      kind: $("#productKind").value,
      location: $("#productLocation").value,
      leadTimeDays: Number($("#productLeadTime").value) || 0,
      safetyStock: Number($("#productSafetyStock").value) || 0,
      reorderPoint: Number($("#productReorderPoint").value) || 0,
      shelfLifeDays: Number($("#productShelfLife").value) || 0,
      unit: $("#productUnit").value,
      costPrice: FinanceCore.parseAmount($("#productCostPrice").value) || 0,
      unitPrice: FinanceCore.parseAmount($("#productSalePrice").value) || 0,
      stockQuantity: existing ? Number(existing.stockQuantity || 0) : 0,
      minStock: Math.max(0, Number($("#productMinStock").value) || 0),
      trackStock: $("#productRole").value === "service" ? false : $("#productTrackStock").checked,
      active: true,
    });
    if (existing && Math.abs(stockQuantity - Number(existing.stockQuantity || 0)) > 1e-9) {
      await Store.addStockMovement(state, { productId: product.id, type: "adjustment", quantity: stockQuantity, note: "Ajuste pelo cadastro do produto", source: "manual" });
    } else if (!existing && stockQuantity > 0) {
      await Store.addStockMovement(state, { productId: product.id, type: "in", quantity: stockQuantity, unitCost: product.costPrice, note: "Estoque inicial", source: "manual" });
    }
    const roleLabel = $("#productRole").value === "input" ? "Insumo" : $("#productRole").value === "service" ? "Serviço" : "Produto";
    closeProductModal();
    renderAll();
    showToast(existing ? `${roleLabel} atualizado.` : `${roleLabel} cadastrado.`, "success");
  } catch (error) {
    const messages = {
      DUPLICATE_PRODUCT_NAME: "Já existe um produto ativo com esse nome.",
      DUPLICATE_PRODUCT_SKU: "Esse SKU já está sendo usado por outro produto.",
      DUPLICATE_PRODUCT_BARCODE: "Esse código de barras já está sendo usado por outro produto.",
      PRODUCT_UNIT_LOCKED: "A unidade não pode ser alterada porque o item já possui histórico ou está em ficha técnica.",
      PRODUCT_ROLE_LOCKED: "Não é possível trocar insumo por produto (ou o contrário) porque o item já possui movimentações ou vínculos com fichas técnicas.",
      INVALID_PRODUCT: "Informe um nome válido para o produto.",
    };
    showToast(messages[error.message] || "Não foi possível salvar o produto.", "error");
  }
}

function openStockMovementModal(type = "in", productId = "") {
  const products = (state.products || []).filter((product) => product.active !== false);
  if (!products.length) {
    showToast("Cadastre um produto antes de movimentar o estoque.", "error");
    openProductModal();
    return;
  }
  $("#stockMovementProduct").innerHTML = inventoryProductOptions(productId || products[0].id);
  $("#stockMovementType").value = type;
  $$(".stock-segment").forEach((button) => button.classList.toggle("active", button.dataset.value === type));
  $("#stockQuantityLabel").textContent = type === "adjustment" ? "Novo saldo" : "Quantidade";
  $("#stockMovementQuantity").value = "";
  $("#stockMovementCost").value = "";
  $("#stockMovementDate").value = FinanceCore.dateInputValue();
  $("#stockMovementNote").value = "";
  $("#stockMovementLot").value = "";
  $("#stockMovementExpiry").value = "";
  $("#stockMovementDocument").value = "";
  setFormMessage($("#stockMovementMsg"), "");
  $("#stockMovementModal").hidden = false;
  setTimeout(() => $("#stockMovementQuantity").focus(), 50);
}

function closeStockMovementModal() {
  $("#stockMovementModal").hidden = true;
  $("#stockMovementForm").reset();
}

async function saveStockMovementFromForm(event) {
  event.preventDefault();
  const type = $("#stockMovementType").value;
  const quantity = Number($("#stockMovementQuantity").value);
  if (!Number.isFinite(quantity) || quantity < 0 || (type !== "adjustment" && quantity <= 0)) {
    setFormMessage($("#stockMovementMsg"), "Informe uma quantidade válida.", "error");
    return;
  }
  try {
    await Store.addStockMovement(state, {
      productId: $("#stockMovementProduct").value,
      type,
      quantity,
      unitCost: FinanceCore.parseAmount($("#stockMovementCost").value) || 0,
      note: $("#stockMovementNote").value,
      lotNumber: $("#stockMovementLot").value,
      expiryDate: $("#stockMovementExpiry").value ? new Date(`${$("#stockMovementExpiry").value}T12:00:00`).toISOString() : null,
      documentRef: $("#stockMovementDocument").value,
      date: new Date(`${$("#stockMovementDate").value}T12:00:00`).toISOString(),
      source: "manual",
    });
    closeStockMovementModal();
    renderAll();
    showToast("Estoque atualizado.", "success");
  } catch (error) {
    const messages = { INSUFFICIENT_STOCK: `Estoque insuficiente. Disponível: ${formatStockQuantity(error.available)}.`, NO_STOCK_CHANGE: "O saldo informado é igual ao saldo atual.", INVALID_QUANTITY: "Informe uma quantidade válida." };
    setFormMessage($("#stockMovementMsg"), messages[error?.message] || "Não foi possível registrar a movimentação.", "error");
  }
}

function handleInventoryAction(event) {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  const product = state.products.find((item) => item.id === button.dataset.id);
  if (!product) return;
  if (button.classList.contains("stock-in-action")) openStockMovementModal("in", product.id);
  if (button.classList.contains("stock-out-action")) openStockMovementModal("out", product.id);
  if (button.classList.contains("produce-product-action")) {
    const recipe = CatalogSeparation.recipeForProduct(state, product.id);
    if (recipe) openProductionModal(recipe.id);
  }
  if (button.classList.contains("recipe-product-action")) {
    const recipe = Store.findRecipe(state, product.id);
    openRecipeModal(recipe, product.id);
  }
  if (button.classList.contains("edit-product-action")) openProductModal(product);
  if (button.classList.contains("remove-product-action")) {
    if (!confirm(`Desativar o produto “${product.name}”? O histórico de estoque será preservado.`)) return;
    Store.removeProduct(state, product.id).then(() => { renderAll(); showToast("Produto desativado."); });
  }
}


function renderPendingAction() {
  const card = $("#pendingActionCard");
  if (!card) return;
  const session = state?.agentSession;
  const activePlan = state?.actionPlan && ["draft", "executing"].includes(state.actionPlan.status) ? state.actionPlan : null;
  if (!session && !activePlan) {
    card.hidden = true;
    return;
  }
  const labels = {
    PRO_PURCHASE: "Registrando compra e estoque",
    PRO_STOCK_REASON: session?.pending?.kind === "loss" ? "Registrando perda" : "Registrando consumo",
    PRO_PENDING_TRANSACTION: session?.pending?.type === "income" ? "Criando conta a receber" : "Criando conta a pagar",
    PRO_AMBIGUOUS: "Entendendo o que aconteceu",
    PRO_UNDO: "Revertendo última ação",
    PRO_CAPACITY: "Calculando capacidade de produção",
    PRO_COST: "Calculando custo de produção",
    PRO_HYPOTHESIS: "Confirmando sua intenção",
    PRO_ACTION_PLAN: "Planejando várias etapas",
    CREATE_TRANSACTION: "Registrando movimentação financeira",
    CREATE_RECIPE: "Montando ficha técnica",
    PRODUCE_PRODUCT: "Preparando ordem de produção",
    STOCK_MOVEMENT: "Movimentando estoque",
    SET_PRODUCT_PRICE: "Atualizando preço do produto",
  };
  const steps = {
    product: "Informe o produto para continuar.",
    quantity: "Informe a quantidade para continuar.",
    amount: "Informe o valor para continuar.",
    payment: "Informe se foi pago ou ficou a prazo.",
    reason: "Informe o motivo para continuar.",
    description: "Informe uma descrição simples.",
    category: "Escolha a categoria.",
    confirmation: "Revise os dados e confirme ou edite.",
    edit: "Escolha o que deseja alterar.",
    choice: "Escolha uma das opções sugeridas.",
    plan: "Revise as etapas antes de executar.",
  };
  $("#pendingActionTitle").textContent = activePlan ? `Plano em andamento · ${activePlan.currentIndex + 1}/${activePlan.steps.length}` : (labels[session?.intent] || "Operação em andamento");
  $("#pendingActionDescription").textContent = activePlan ? LocalActionPlanner.progressText(activePlan) : (steps[session?.awaiting] || "Continue a conversa para concluir ou cancelar.");
  card.hidden = false;
}


function renderLearningSettings(mode = "status") {
  if (typeof LocalLearningEngine === "undefined" || !document.getElementById("learningSummary")) return;
  LocalLearningEngine.ensureState(state);
  const stats = LocalLearningEngine.stats(state);
  const checkbox = $("#learningEnabledInput");
  if (checkbox) checkbox.checked = stats.enabled;
  const badge = $("#learningStatusBadge");
  if (badge) {
    badge.textContent = stats.enabled ? `${stats.learnedCount} padrão${stats.learnedCount === 1 ? "" : "ões"}` : "Desativado";
    badge.className = `status-badge ${stats.enabled ? (stats.learnedCount ? "positive" : "neutral") : "warning"}`;
  }
  const output = $("#learningSummary");
  if (!output) return;
  if (mode === "learned") output.textContent = LocalLearningEngine.learnedSummary(state).replace(/\*/g, "");
  else if (mode === "ideas") output.textContent = LocalLearningEngine.ideasSummary(state, { force: true }).replace(/\*/g, "");
  else if (!output.dataset.touched) {
    output.textContent = stats.enabled
      ? stats.learnedCount
        ? `O agente já consolidou ${stats.learnedCount} padrão${stats.learnedCount === 1 ? "" : "ões"} localmente. Use os botões abaixo para ver os aprendizados ou gerar ideias.`
        : "O agente ainda está observando. Ele aprende somente após confirmações e correções feitas por você."
      : "O aprendizado local está desativado.";
  }
}

function renderAll() {
  renderDashboard();
  renderPendingAction();
  globalThis.VerticeGoals?.render(state);
  if ($("#tab-stock")?.classList.contains("active")) renderInventory();
  if ($("#tab-reports").classList.contains("active")) renderReports();
  fillCompanyForm();
  renderLearningSettings();
  renderBackupHealth();
  renderCommercialStatus();
}

function openTransactionModal(transaction = null) {
  const modal = $("#transactionModal");
  const type = transaction?.type || "expense";
  $("#transactionId").value = transaction?.id || "";
  $("#transactionType").value = type;
  $$(".segment").forEach((button) => button.classList.toggle("active", button.dataset.value === type));
  $("#transactionAmount").value = transaction ? Number(transaction.amount).toFixed(2).replace(".", ",") : "";
  $("#transactionDescription").value = transaction?.description || "";
  $("#transactionCategory").innerHTML = categoryOptions(type, transaction?.category || (type === "income" ? "vendas" : "fornecedores"));
  $("#transactionDate").value = FinanceCore.dateInputValue(transaction?.date || new Date());
  $("#transactionParty").value = transaction?.party || "";
  $("#transactionPaymentMethod").value = transaction?.paymentMethod || "";
  $("#transactionModalTitle").textContent = transaction ? "Editar lançamento" : "Novo lançamento";
  modal.hidden = false;
  setTimeout(() => $("#transactionAmount").focus(), 50);
}

function closeTransactionModal() {
  $("#transactionModal").hidden = true;
  $("#transactionForm").reset();
}

async function saveTransactionFromForm(event) {
  event.preventDefault();
  const id = $("#transactionId").value;
  const amount = FinanceCore.parseAmount($("#transactionAmount").value);
  const description = $("#transactionDescription").value.trim();
  if (!amount || amount <= 0) return showToast("Informe um valor válido.", "error");
  if (!description) return showToast("Informe uma descrição.", "error");
  const payload = {
    type: $("#transactionType").value,
    amount,
    description,
    category: $("#transactionCategory").value,
    date: new Date(`${$("#transactionDate").value}T12:00:00`).toISOString(),
    party: $("#transactionParty").value.trim(),
    paymentMethod: $("#transactionPaymentMethod").value,
    source: "manual",
  };
  if (id) await Store.updateTransaction(state, id, payload);
  else await Store.addTransaction(state, payload);
  closeTransactionModal();
  renderAll();
  AI.resetChromeSession();
  showToast(id ? "Lançamento atualizado." : "Lançamento salvo.", "success");
}

async function handleTransactionAction(event) {
  const editButton = event.target.closest(".edit-transaction");
  const deleteButton = event.target.closest(".delete-transaction");
  if (editButton) {
    const transaction = state.transactions.find((item) => item.id === editButton.dataset.id);
    if (transaction) openTransactionModal(transaction);
  }
  if (deleteButton) {
    const transaction = state.transactions.find((item) => item.id === deleteButton.dataset.id);
    if (!transaction) return;
    if (!confirm(`Excluir “${transaction.description}” no valor de ${FinanceCore.fmtBRL(transaction.amount)}?`)) return;
    await Store.removeTransaction(state, transaction.id);
    renderAll();
    AI.resetChromeSession();
    showToast("Lançamento excluído.");
  }
}

async function addChatMessage(role, text, options = {}) {
  const wrapper = document.createElement("article");
  wrapper.className = `chat-message ${role}`;
  const providerLabel = options.provider && role === "assistant" ? ` · ${options.provider}` : "";
  wrapper.innerHTML = `<div class="message-bubble">${formatRichText(text)}</div><div class="message-meta">${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}${escapeHtml(providerLabel)}</div>`;
  if (options.quickReplies?.length) {
    const actions = document.createElement("div");
    actions.className = "message-actions";
    options.quickReplies.forEach((reply) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = reply;
      button.dataset.prompt = reply;
      actions.appendChild(button);
    });
    wrapper.appendChild(actions);
  }
  $("#chatLog").appendChild(wrapper);
  $("#chatLog").scrollTop = $("#chatLog").scrollHeight;
  if (options.persist !== false) await Store.addChatMessage(state, role, text, options.provider || null);
  return wrapper;
}

function addTypingMessage() {
  const wrapper = document.createElement("article");
  wrapper.className = "chat-message assistant typing-message";
  wrapper.innerHTML = `<div class="message-bubble"><span class="typing-label">Analisando</span><span class="typing"><i></i><i></i><i></i></span></div>`;
  $("#chatLog").appendChild(wrapper);
  $("#chatLog").scrollTop = $("#chatLog").scrollHeight;
  return wrapper;
}

function resizeComposer() {
  const input = $("#chatInput");
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 110)}px`;
}

async function handleUserMessage(text) {
  if (state?.company?.usageType === "personal") {
    showToast("O Agente IA está disponível somente nos perfis Pro e Gestão.", "warning");
    switchTab("dashboard");
    return;
  }
  const message = String(text || "").trim();
  if (!message) return;
  $("#chatInput").value = "";
  resizeComposer();
  $("#sendButton").disabled = true;
  await addChatMessage("user", message);
  const typing = addTypingMessage();

  const deliverLocalResponse = async (response) => {
    if (response.needsConfirm === "clear") {
      clearConfirmationPending = true;
      typing.remove();
      await addChatMessage("assistant", `${response.text}\n\nResponda “sim” para continuar ou qualquer outra coisa para cancelar.`, { provider: "local", quickReplies: ["Sim", "Cancelar"] });
      return true;
    }
    if (!response.handled) return false;
    typing.remove();
    currentProvider = "local";
    await addChatMessage("assistant", response.text, { provider: "local", quickReplies: response.quickReplies });
    renderAll();
    AI.resetChromeSession();
    updateAgentProviderLabel("local");
    return true;
  };

  try {
    if (clearConfirmationPending) {
      clearConfirmationPending = false;
      if (/^(sim|confirmo|pode apagar)$/i.test(FinanceCore.normalize(message))) {
        state = await Store.clearAll({ preserveCompany: true });
        typing.remove();
        await addChatMessage("assistant", "Dados financeiros apagados. Seu perfil de uso foi preservado.", { provider: "local" });
        renderAll();
      } else {
        typing.remove();
        await addChatMessage("assistant", "Operação cancelada. Nenhum dado foi apagado.", { provider: "local" });
      }
      return;
    }

    // O motor local é sempre a primeira camada: conduz contexto, consultas,
    // registros, simulações e análises sem depender de internet ou chave.
    const localFirstResponse = await FinancialAgent.handle(message, state);
    if (await deliverLocalResponse(localFirstResponse)) return;

    // Comandos auxiliares locais (saudação, nome, limpeza e ajuda).
    const commandResponse = await Assistant.handle(message, state);
    if (await deliverLocalResponse(commandResponse)) return;

    // Provedores externos são opcionais e só entram quando o motor local
    // não reconhece a solicitação com segurança.
    const result = await AI.interpret(message, state, {
      onProgress(progress) {
        const bubble = $(".message-bubble", typing);
        bubble.textContent = `Preparando IA do aparelho… ${progress}%`;
      },
    });

    if (result) {
      currentProvider = result.provider;
      updateAgentProviderLabel(result.provider);
      let aiResponse;
      if (result.intent.intent === "CREATE_TRANSACTION") {
        aiResponse = await FinancialAgent.beginFromIntent(result.intent, state, result.provider);
      } else {
        aiResponse = {
          handled: true,
          text: AI.deterministicResponse(result.intent, state) || result.intent.reply || "Não consegui concluir a análise com segurança.",
        };
      }
      typing.remove();
      await addChatMessage("assistant", aiResponse.text, { provider: result.provider, quickReplies: aiResponse.quickReplies });
      renderAll();
      return;
    }

    // Fallback integral: o agente continua funcionando sem internet ou sem cota.
    const localResponse = await FinancialAgent.handle(message, state);
    if (await deliverLocalResponse(localResponse)) return;

    typing.remove();
    await addChatMessage("assistant", commandResponse.fallback || "Ainda não consegui interpretar com segurança. Tente informar mais detalhes ou digite “ajuda”.", { provider: "local", quickReplies: ["Ajuda", "Registrar despesa", "Meu estoque", "Ver resumo"] });
    updateAgentProviderLabel("local");
  } catch (error) {
    try {
      const localResponse = await FinancialAgent.handle(message, state);
      if (localResponse.handled) {
        typing.remove();
        await addChatMessage("assistant", `${localResponse.text}\n\n_A IA em nuvem não respondeu; usei o motor local._`, { provider: "local", quickReplies: localResponse.quickReplies });
        renderAll();
        updateAgentProviderLabel("local", true);
        return;
      }
    } catch (_) {}

    typing.remove();
    const friendly = error?.code === "GEMINI_QUOTA_EXCEEDED"
      ? "A cota do Gemini foi atingida. O agente local continua disponível."
      : error?.message === "GEMINI_CONSENT_REQUIRED"
        ? "Autorize o uso da IA em nuvem nas configurações para ativar o Gemini."
        : error?.message === "OLLAMA_CONSENT_REQUIRED"
          ? "Autorize o uso do Ollama nas configurações para ativar esse provedor."
          : ["OLLAMA_UNREACHABLE", "OLLAMA_MODEL_MISSING", "OLLAMA_MODEL_NOT_INSTALLED", "INVALID_OLLAMA_RESPONSE"].includes(error?.code)
            ? "O Ollama não respondeu corretamente. Verifique o computador, o endpoint HTTPS e o modelo selecionado. O agente local continua disponível."
            : "O provedor de IA não respondeu. O sistema continua disponível para registros e cálculos locais.";
    await addChatMessage("assistant", friendly, { provider: "sistema", quickReplies: ["Ajuda", "Ver resumo"] });
    updateAgentProviderLabel("local", true);
  } finally {
    $("#sendButton").disabled = false;
    $("#chatInput").focus();
  }
}

function updateAgentProviderLabel(provider, warning = false) {
  const labels = { local: "Agente Local Inteligente", gemini: "Gemini em nuvem", ollama: "Ollama privado", chrome: "IA integrada ao navegador", sistema: "Sistema" };
  $("#agentProviderLabel").textContent = warning ? "Provedor opcional indisponível · agente local ativo" : `${labels[provider] || "Agente local"} ativo`;
  $("#agentStatusDot").className = `live-dot${warning ? " warning" : ""}`;
}

function restoreChat() {
  const log = $("#chatLog");
  log.innerHTML = "";
  if (state.chatHistory.length) {
    state.chatHistory.forEach((message) => addChatMessage(message.role, message.text, { persist: false, provider: message.provider }));
  } else {
    const spaceName = state.company?.name && !["Minha empresa", "Meu espaço"].includes(state.company.name) ? ` para ${state.company.name}` : "";
    addChatMessage("assistant", `Olá! Sou seu Agente Financeiro${spaceName}.\n\nPosso ajudar a organizar finanças pessoais, trabalho autônomo ou um negócio. Também controlo estoque e produção quando você precisar desses recursos. Experimente: “como estão minhas finanças?” ou “onde posso economizar?”.`, { persist: false, provider: "local", quickReplies: ["Como estão minhas finanças?", "Onde posso economizar?", "Gerar ideias de melhoria", "Meu estoque"] });
  }
}

function fillCompanyForm() {
  $("#companyUsageTypeInput").value = state.company?.usageType || "personal";
  $("#companyNameInput").value = state.company?.name || "Meu espaço";
  $("#companySegmentInput").value = state.company?.segment || "";
  $("#companyDocumentInput").value = state.company?.document || "";
  $("#initialBalanceInput").value = Number(state.company?.initialBalance || 0);
}

async function downloadFile(filename, content, mimeType) {
  if (globalThis.FluxoNativeDownloads?.save) {
    try {
      const result = await globalThis.FluxoNativeDownloads.save({ filename, content, mimeType });
      if (result?.saved || result?.canceled) return result;
    } catch (error) {
      console.warn("Salvamento nativo indisponível; usando download compatível.", error);
    }
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return { saved: true };
}

function companySlug() {
  return FinanceCore.normalize(state.company?.name || "fluxo-ia").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "fluxo-ia";
}

async function exportCsv() {
  if (!state.transactions.length) {
    setFormMessage($("#exportMsg"), "Ainda não há lançamentos para exportar.", "error");
    return;
  }
  const rows = [["Data", "Tipo", "Categoria", "Descrição", "Cliente/Fornecedor", "Forma de pagamento", "Valor"]];
  [...state.transactions].sort((a, b) => new Date(a.date) - new Date(b.date)).forEach((transaction) => rows.push([
    FinanceCore.displayDate(transaction.date),
    transaction.type === "income" ? "Receita" : "Despesa",
    FinanceCore.labelFor(transaction.category, state.customCategories),
    transaction.description,
    transaction.party,
    transaction.paymentMethod,
    Number(transaction.amount).toFixed(2).replace(".", ","),
  ]));
  const csvCell = (value) => {
    let text = String(value ?? "");
    // Neutraliza fórmulas ao abrir o CSV em Excel/LibreOffice.
    if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(";")).join("\n")}`;
  await downloadFile(`${companySlug()}-lancamentos-${FinanceCore.dateInputValue()}.csv`, csv, "text/csv;charset=utf-8");
  setFormMessage($("#exportMsg"), `${state.transactions.length} lançamentos exportados.`, "success");
}

async function exportBackup() {
  await Store.setUi(state, { lastBackupAt: new Date().toISOString() });
  const backup = await Store.exportBackup(state);
  await downloadFile(`${companySlug()}-backup-${FinanceCore.dateInputValue()}.json`, backup, "application/json");
  renderBackupHealth();
  setFormMessage($("#exportMsg"), "Backup completo criado e baixado.", "success");
}

async function importBackup(file) {
  if (!file) return;
  try {
    const text = await file.text();
    if (!confirm("Restaurar este backup substituirá os dados atuais. Deseja continuar?")) return;
    const safetyBackup = await Store.exportBackup(state);
    await downloadFile(`${companySlug()}-seguranca-antes-restauracao-${FinanceCore.dateInputValue()}.json`, safetyBackup, "application/json");
    state = await Store.importBackup(text);
    await Store.setUi(state, { lastImportAt: new Date().toISOString() });
    restoreChat();
    renderAll();
    await refreshAiStatus();
    setFormMessage($("#exportMsg"), "Backup restaurado. A cópia anterior foi baixada automaticamente.", "success");
    showToast("Backup restaurado.", "success");
  } catch (_) {
    setFormMessage($("#exportMsg"), "O arquivo não é um backup válido do Vértice.", "error");
  } finally {
    $("#importBackupInput").value = "";
  }
}

async function undoLastImport() {
  if (!state?.ui?.lastImportAt || !confirm("Desfazer a última restauração e voltar aos dados anteriores?")) return;
  try {
    state = await Store.restorePreImportBackup();
    await Store.setUi(state, { lastImportAt: null });
    restoreChat(); renderAll(); await refreshAiStatus();
    setFormMessage($("#exportMsg"), "Restauração desfeita. Os dados anteriores voltaram ao aplicativo.", "success");
    showToast("Dados anteriores recuperados.", "success");
  } catch (_) {
    setFormMessage($("#exportMsg"), "A cópia anterior não está mais disponível neste aparelho.", "error");
  }
}

function chromeAvailabilityText(value) {
  const messages = {
    available: "A IA integrada ao navegador está pronta e processa as mensagens no próprio aparelho.",
    downloadable: "O aparelho é compatível. O modelo precisa ser baixado antes do primeiro uso.",
    downloading: "O navegador está baixando o modelo local.",
    unavailable: "A IA integrada não está disponível neste aparelho. O agente local continua ativo.",
    unsupported: "Este navegador não disponibiliza IA integrada. O Agente Local Profissional continua disponível.",
    not_checked: "Não verificada porque o modo local está ativo.",
  };
  return messages[value] || `Estado da IA do navegador: ${value}.`;
}

function geminiStatusText(status) {
  if (status?.skipped) return "Gemini opcional. Não é consultado enquanto o modo local estiver ativo.";
  if (!status?.reachable) return "O backend do Gemini ainda não foi publicado ou está inacessível.";
  if (!status.configured) return "Backend publicado, mas a variável GEMINI_API_KEY ainda não foi configurada no Netlify.";
  return `Gemini pronto no servidor${status.model ? ` · modelo ${status.model}` : ""}. A chave não fica salva neste aparelho.`;
}

function ollamaStatusText(status, settings) {
  if (status?.skipped) return "Ollama opcional. Não é consultado enquanto o modo local estiver ativo.";
  if (!settings?.ollamaEnabled && settings?.mode !== "ollama") return "Ollama desativado. Marque a opção de uso automático ou selecione o modo Ollama.";
  if (status?.warning) return status.warning;
  if (!status?.reachable) return status?.message || "O Ollama não respondeu. Verifique se o computador e o serviço estão ligados.";
  if (!status.models?.length) return "O Ollama respondeu, mas nenhum modelo instalado foi encontrado.";
  const selected = settings?.ollamaModel || status.model || status.models[0];
  if (selected && !status.models.includes(selected)) return `Conexão ativa, mas o modelo ${selected} não está instalado.`;
  return `Ollama conectado${selected ? ` · modelo ${selected}` : ""} · ${status.models.length} modelo(s) encontrado(s).`;
}

function renderOllamaModels(models = [], selected = "") {
  const list = $("#ollamaModelList");
  list.innerHTML = "";
  models.forEach((model) => {
    const option = document.createElement("option");
    option.value = model;
    list.appendChild(option);
  });
  if (!$("#ollamaModelInput").value && (selected || models[0])) {
    $("#ollamaModelInput").value = selected || models[0];
  }
}

async function refreshAiStatus(forceGemini = false, forceOllama = false) {
  const base = await AI.providerStatus();
  const status = {
    ...base,
    gemini: forceGemini ? await AI.testGemini() : base.gemini,
    ollama: forceOllama ? await AI.testOllama() : base.ollama,
  };
  $("#aiModeSelect").value = status.settings.mode;
  $("#geminiConsentInput").checked = Boolean(status.settings.cloudConsent);
  $("#ollamaEnabledInput").checked = Boolean(status.settings.ollamaEnabled);
  $("#ollamaConsentInput").checked = Boolean(status.settings.ollamaConsent);
  $("#ollamaEndpointInput").value = status.settings.ollamaEndpoint || "http://127.0.0.1:11434";
  $("#ollamaModelInput").value = status.settings.ollamaModel || status.ollama?.model || "";
  $("#ollamaTimeoutSelect").value = String(status.settings.ollamaTimeoutMs || 45000);
  $("#geminiAiInfo").textContent = geminiStatusText(status.gemini);
  $("#ollamaAiInfo").textContent = ollamaStatusText(status.ollama, status.settings);
  $("#chromeAiInfo").textContent = chromeAvailabilityText(status.chrome);
  renderOllamaModels(status.ollama?.models || [], status.settings.ollamaModel || status.ollama?.model || "");

  const badge = $("#aiStatusBadge");
  if (status.settings.mode === "local") {
    badge.textContent = "Local profissional";
    badge.className = "status-badge positive";
    updateAgentProviderLabel("local");
  } else if (status.settings.mode === "gemini") {
    const ready = status.settings.cloudConsent && status.gemini?.configured && status.gemini?.reachable;
    badge.textContent = ready ? "Gemini pronto" : "Configuração pendente";
    badge.className = `status-badge ${ready ? "positive" : "warning"}`;
    if (ready) updateAgentProviderLabel("gemini");
  } else if (status.settings.mode === "ollama") {
    const ready = status.settings.ollamaConsent && status.ollama?.reachable && status.ollama?.models?.length;
    badge.textContent = ready ? "Ollama pronto" : "Ollama pendente";
    badge.className = `status-badge ${ready ? "positive" : "warning"}`;
    if (ready) updateAgentProviderLabel("ollama");
  } else if (status.settings.mode === "chrome") {
    badge.textContent = status.chrome === "available" ? "IA pronta" : "IA pendente";
    badge.className = `status-badge ${status.chrome === "available" ? "positive" : "warning"}`;
  } else {
    const cloudReady = status.settings.cloudConsent && status.gemini?.configured && status.gemini?.reachable;
    const ollamaReady = status.settings.ollamaEnabled && status.settings.ollamaConsent && status.ollama?.reachable && status.ollama?.models?.length;
    badge.textContent = cloudReady ? "Híbrido · Gemini opcional" : ollamaReady ? "Híbrido · Ollama opcional" : "Híbrido · local ativo";
    badge.className = `status-badge ${(cloudReady || ollamaReady) ? "positive" : "neutral"}`;
  }
}

async function completeOnboarding(event) {
  event.preventDefault();
  if (!$("#onboardingLegalConsent")?.checked) { showToast("Aceite os termos e a política de privacidade para continuar.", "error"); return; }
  await Store.setCompany(state, {
    name: $("#onboardingCompanyName").value,
    usageType: $("#onboardingUsageType").value,
    segment: $("#onboardingSegment").value,
    initialBalance: $("#onboardingBalance").value,
    document: "",
  });
  await Store.setUi(state, { onboardingCompleted: true, legalAcceptedAt: new Date().toISOString(), legalVersion: ProductConfig.legalVersion });
  $("#onboardingModal").hidden = true;
  renderAll();
  showToast("Perfil configurado. Bem-vindo ao Vértice!", "success");
  if (licenseStatus.allowed && state.ui?.tutorialSeenVersion !== TUTORIAL_VERSION) {
    setTimeout(() => openTutorial({ auto: true }), 350);
  }
}

async function activateLicenseFromInput() {
  const button = $("#activateLicenseBtn"), code = $("#licenseCodeInput")?.value || "";
  if (!code.trim()) { setFormMessage($("#licenseMsg"), "Cole o código de licença recebido na compra.", "error"); return; }
  button.disabled = true; setFormMessage($("#licenseMsg"), "Validando a assinatura da licença…");
  try {
    const result = await LicenseManager.activate(code);
    if (!result.valid) {
      const messages = { LICENSE_EXPIRED: "Esta licença venceu.", LICENSE_WRONG_PRODUCT: "A licença pertence a outro produto.", LICENSE_INVALID_DATE: "A licença contém uma data inválida." };
      setFormMessage($("#licenseMsg"), messages[result.reason] || "Código de licença inválido ou alterado.", "error"); return;
    }
    licenseStatus = result.status; $("#licenseCodeInput").value = ""; renderCommercialStatus();
    setFormMessage($("#licenseSectionMsg"), `Licença ativada para ${result.payload.customer}.`, "success");
    $("#licenseModal").hidden = true; document.body.classList.remove("modal-open"); showToast("Licença ativada com sucesso.", "success");
    if (state.ui?.tutorialSeenVersion !== TUTORIAL_VERSION) setTimeout(() => openTutorial({ auto: true }), 350);
  } finally { button.disabled = false; }
}

function bindEvents() {
  $$(".nav-button").forEach((button) => button.addEventListener("click", () => switchTab(button.dataset.tab)));
  $$(".nav-link").forEach((button) => button.addEventListener("click", () => switchTab(button.dataset.target)));
  $("#commercialBanner")?.addEventListener("click", openLicenseModal);
  $("#openLicenseBtn")?.addEventListener("click", openLicenseModal);
  $("#activateLicenseBtn")?.addEventListener("click", activateLicenseFromInput);
  $("#continueTrialBtn")?.addEventListener("click", closeLicenseModal);
  $("#headerHelpBtn")?.addEventListener("click", () => openTutorial());
  $("#moreTutorialBtn")?.addEventListener("click", () => openTutorial());
  $("#openTutorialBtn")?.addEventListener("click", () => openTutorial());
  $("#tutorialCloseBtn")?.addEventListener("click", () => closeTutorial());
  $("#tutorialSkipBtn")?.addEventListener("click", () => closeTutorial());
  $("#tutorialPreviousBtn")?.addEventListener("click", previousTutorialStep);
  $("#tutorialNextBtn")?.addEventListener("click", nextTutorialStep);
  $("#tutorialModal")?.addEventListener("click", (event) => { if (event.target === $("#tutorialModal")) closeTutorial(); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("#tutorialModal")?.hidden) closeTutorial();
  });
  $("#headerAddBtn").addEventListener("click", () => {
    const quick = $("#quickActionModal");
    if (quick) quick.hidden = false;
    else if ($("#tab-stock")?.classList.contains("active")) openProductModal();
    else openTransactionModal();
  });
  $("#dashboardAddBtn").addEventListener("click", () => openTransactionModal());
  $("#openProductBtn").addEventListener("click", () => openProductModal(null, "product"));
  $("#openInputBtn").addEventListener("click", () => openProductModal(null, "input"));
  $("#openStockMovementBtn").addEventListener("click", () => openStockMovementModal("in"));
  $("#openRecipeBtn").addEventListener("click", () => openRecipeModal());
  $("#openProductionBtn").addEventListener("click", () => openProductionModal());
  $("#stockSearch").addEventListener("input", renderInventoryProducts);
  $("#stockFilter").addEventListener("change", renderInventoryProducts);
  $("#stockKindFilter").addEventListener("change", renderInventoryProducts);
  $$("[data-inventory-view]").forEach((button) => button.addEventListener("click", () => setInventoryCatalogView(button.dataset.inventoryView)));
  $("#inventoryProductList").addEventListener("click", handleInventoryAction);
  $("#lowStockList").addEventListener("click", handleInventoryAction);
  $("#recipeList").addEventListener("click", handleRecipeAction);
  $("#productionReadinessGrid").addEventListener("click", (event) => {
    const create = event.target.closest(".create-readiness-recipe");
    if (create) return openRecipeModal(null, create.dataset.productId);
    handleRecipeAction(event);
  });

  $("#closeRecipeModal").addEventListener("click", closeRecipeModal);
  $("#cancelRecipeBtn").addEventListener("click", closeRecipeModal);
  $("#recipeModal").addEventListener("click", (event) => { if (event.target === $("#recipeModal")) closeRecipeModal(); });
  $("#recipeForm").addEventListener("submit", saveRecipeFromForm);
  $("#addRecipeIngredientBtn").addEventListener("click", () => addRecipeIngredientRow());
  $("#recipeIngredientRows").addEventListener("click", (event) => {
    const button = event.target.closest(".remove-recipe-ingredient");
    if (!button) return;
    const row = button.closest(".recipe-ingredient-row");
    if ($("#recipeIngredientRows").children.length > 1) row.remove();
    else {
      $(".recipe-ingredient-product", row).value = "";
      $(".recipe-ingredient-quantity", row).value = "";
    }
  });
  $("#recipeIngredientRows").addEventListener("input", updateRecipeLiveSummary);
  $("#recipeIngredientRows").addEventListener("change", (event) => {
    if (!event.target.classList.contains("recipe-ingredient-product")) return;
    const row = event.target.closest(".recipe-ingredient-row");
    const product = Store.findProduct(state, event.target.value);
    if (product) $(".recipe-ingredient-unit", row).value = FinanceCore.normalizeUnit(product.unit);
    updateRecipeLiveSummary();
  });
  $("#recipeProduct").addEventListener("change", () => {
    const outputId = $("#recipeProduct").value;
    $$(".recipe-ingredient-row", $("#recipeIngredientRows")).forEach((row) => {
      const select = $(".recipe-ingredient-product", row);
      const current = select.value;
      select.innerHTML = `<option value="">Selecione</option>${activeProductOptions(current, { exclude: outputId, purpose: "ingredient" })}`;
    });
    updateRecipeLiveSummary();
  });
  ["recipeYieldQuantity", "recipeWastePercent", "recipeLaborCost", "recipeOverheadCost"].forEach((id) => $(`#${id}`).addEventListener("input", updateRecipeLiveSummary));

  $("#closeProductionModal").addEventListener("click", closeProductionModal);
  $("#cancelProductionBtn").addEventListener("click", closeProductionModal);
  $("#productionModal").addEventListener("click", (event) => { if (event.target === $("#productionModal")) closeProductionModal(); });
  $("#productionForm").addEventListener("submit", saveProductionFromForm);
  $("#productionRecipe").addEventListener("change", () => {
    const recipe = Store.findRecipe(state, $("#productionRecipe").value);
    if (recipe) $("#productionQuantity").value = recipe.yieldQuantity;
    updateProductionPreview();
  });
  $("#productionQuantity").addEventListener("input", updateProductionPreview);

  $("#closeProductModal").addEventListener("click", closeProductModal);
  $("#cancelProductBtn").addEventListener("click", closeProductModal);
  $("#productModal").addEventListener("click", (event) => { if (event.target === $("#productModal")) closeProductModal(); });
  $("#productForm").addEventListener("submit", saveProductFromForm);
  $$("[data-product-role]").forEach((button) => button.addEventListener("click", () => updateProductRoleForm(button.dataset.productRole)));

  $("#closeStockMovementModal").addEventListener("click", closeStockMovementModal);
  $("#cancelStockMovementBtn").addEventListener("click", closeStockMovementModal);
  $("#stockMovementModal").addEventListener("click", (event) => { if (event.target === $("#stockMovementModal")) closeStockMovementModal(); });
  $("#stockMovementForm").addEventListener("submit", saveStockMovementFromForm);
  $$(".stock-segment").forEach((button) => button.addEventListener("click", () => {
    $("#stockMovementType").value = button.dataset.value;
    $$(".stock-segment").forEach((candidate) => candidate.classList.toggle("active", candidate === button));
    $("#stockQuantityLabel").textContent = button.dataset.value === "adjustment" ? "Novo saldo" : "Quantidade";
  }));
  $("#openAgentBtn").addEventListener("click", () => {
    switchTab("agent");
    handleUserMessage("Como estão minhas finanças?");
  });
  $("#refreshInsightsBtn").addEventListener("click", () => { renderInsights(); showToast("Análises atualizadas."); });

  $("#closeTransactionModal").addEventListener("click", closeTransactionModal);
  $("#cancelTransactionBtn").addEventListener("click", closeTransactionModal);
  $("#transactionModal").addEventListener("click", (event) => { if (event.target === $("#transactionModal")) closeTransactionModal(); });
  $("#transactionForm").addEventListener("submit", saveTransactionFromForm);
  $$(".segment").forEach((button) => button.addEventListener("click", () => {
    $("#transactionType").value = button.dataset.value;
    $$(".segment").forEach((candidate) => candidate.classList.toggle("active", candidate === button));
    $("#transactionCategory").innerHTML = categoryOptions(button.dataset.value, button.dataset.value === "income" ? "vendas" : "fornecedores");
  }));
  $("#recentTransactions").addEventListener("click", handleTransactionAction);
  $("#allTransactions").addEventListener("click", handleTransactionAction);
  $("#transactionSearch").addEventListener("input", renderFilteredTransactions);
  $("#transactionFilter").addEventListener("change", renderFilteredTransactions);

  $("#chatForm").addEventListener("submit", (event) => { event.preventDefault(); handleUserMessage($("#chatInput").value); });
  $("#chatInput").addEventListener("input", resizeComposer);
  $("#chatInput").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      $("#chatForm").requestSubmit();
    }
  });
  $("#quickPrompts").addEventListener("click", (event) => {
    const button = event.target.closest("[data-prompt]");
    if (button) handleUserMessage(button.dataset.prompt);
  });
  $("#chatLog").addEventListener("click", (event) => {
    const button = event.target.closest("[data-prompt]");
    if (button) handleUserMessage(button.dataset.prompt);
  });
  $("#pendingActionCard")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-prompt]");
    if (button) handleUserMessage(button.dataset.prompt);
  });
  $("#clearChatBtn").addEventListener("click", async () => {
    if (!confirm("Limpar a conversa? Os lançamentos financeiros não serão afetados.")) return;
    await Store.clearChat(state);
    restoreChat();
    showToast("Conversa limpa.");
  });

  $("#companySaveBtn").addEventListener("click", async () => {
    await Store.setCompany(state, {
      name: $("#companyNameInput").value,
      usageType: $("#companyUsageTypeInput").value,
      segment: $("#companySegmentInput").value,
      document: $("#companyDocumentInput").value,
      initialBalance: $("#initialBalanceInput").value,
    });
    await Store.setUi(state, { onboardingCompleted: true });
    setFormMessage($("#companyMsg"), "Perfil de uso salvo.", "success");
    renderAll();
    AI.resetChromeSession();
  });

  $("#aiModeSaveBtn").addEventListener("click", async () => {
    const mode = $("#aiModeSelect").value;
    const cloudConsent = $("#geminiConsentInput").checked;
    const ollamaEnabled = $("#ollamaEnabledInput").checked || mode === "ollama";
    const ollamaConsent = $("#ollamaConsentInput").checked;
    if (mode === "gemini" && !cloudConsent) {
      setFormMessage($("#aiModeMsg"), "Marque a autorização de privacidade para usar o Gemini.", "error");
      return;
    }
    if (mode === "ollama" && !ollamaConsent) {
      setFormMessage($("#aiModeMsg"), "Marque a autorização para enviar o contexto ao seu Ollama.", "error");
      return;
    }
    try {
      await AI.setSettings({
        mode,
        cloudConsent,
        ollamaEnabled,
        ollamaConsent,
        ollamaEndpoint: $("#ollamaEndpointInput").value,
        ollamaModel: $("#ollamaModelInput").value,
        ollamaTimeoutMs: Number($("#ollamaTimeoutSelect").value),
      });
      await refreshAiStatus();
      setFormMessage($("#aiModeMsg"), "Configuração de IA salva.", "success");
    } catch (error) {
      setFormMessage($("#aiModeMsg"), error?.message === "OLLAMA_INVALID_ENDPOINT" ? "Informe um endereço válido para o Ollama." : "Não foi possível salvar a configuração.", "error");
    }
  });
  $("#geminiTestBtn").addEventListener("click", async () => {
    setFormMessage($("#geminiMsg"), "Testando o backend seguro…");
    try {
      const status = await AI.testGemini();
      if (!status.reachable) throw new Error(status.message || "Backend inacessível.");
      if (!status.configured) throw new Error("A função está publicada, mas falta configurar GEMINI_API_KEY no Netlify.");
      setFormMessage($("#geminiMsg"), `Conexão concluída${status.model ? ` com ${status.model}` : ""}.`, "success");
      await refreshAiStatus(true);
    } catch (error) {
      setFormMessage($("#geminiMsg"), error.message, "error");
    }
  });
  $("#ollamaTestBtn").addEventListener("click", async () => {
    setFormMessage($("#ollamaMsg"), "Testando o Ollama e consultando modelos…");
    try {
      const status = await AI.testOllama({
        ollamaEnabled: true,
        ollamaEndpoint: $("#ollamaEndpointInput").value,
        ollamaModel: $("#ollamaModelInput").value,
        ollamaTimeoutMs: Number($("#ollamaTimeoutSelect").value),
      });
      if (!status.reachable) throw new Error(status.warning || status.message || "Ollama inacessível.");
      renderOllamaModels(status.models || [], $("#ollamaModelInput").value || status.model || "");
      if (!$("#ollamaModelInput").value && status.models?.[0]) $("#ollamaModelInput").value = status.models[0];
      const selected = $("#ollamaModelInput").value || status.models?.[0];
      setFormMessage($("#ollamaMsg"), `Conexão concluída. ${status.models.length} modelo(s) encontrado(s)${selected ? ` · ${selected}` : ""}. Salve a configuração para usar.`, "success");
      $("#ollamaAiInfo").textContent = ollamaStatusText({ ...status, model: selected }, { mode: $("#aiModeSelect").value, ollamaEnabled: true, ollamaModel: selected });
    } catch (error) {
      setFormMessage($("#ollamaMsg"), error.message || "Não foi possível conectar ao Ollama.", "error");
    }
  });
  $("#chromeAiPrepareBtn").addEventListener("click", async () => {
    const progress = $("#chromeAiProgress");
    progress.hidden = false;
    progress.value = 0;
    setFormMessage($("#chromeMsg"), "Preparando o modelo local…");
    try {
      await AI.ensureChromeSession(state, (value) => { progress.value = value; setFormMessage($("#chromeMsg"), `Preparando: ${value}%`); });
      progress.value = 100;
      setFormMessage($("#chromeMsg"), "IA integrada ao navegador pronta.", "success");
    } catch (_) {
      setFormMessage($("#chromeMsg"), "A IA integrada não está disponível neste aparelho.", "error");
    }
    await refreshAiStatus();
  });

  $("#learningEnabledInput")?.addEventListener("change", async () => {
    LocalLearningEngine.setEnabled(state, $("#learningEnabledInput").checked);
    await Store.save(state);
    $("#learningSummary").dataset.touched = "";
    renderLearningSettings();
    setFormMessage($("#learningMsg"), $("#learningEnabledInput").checked ? "Aprendizado local ativado." : "Aprendizado local desativado.", "success");
  });
  $("#viewLearningBtn")?.addEventListener("click", () => {
    $("#learningSummary").dataset.touched = "true";
    renderLearningSettings("learned");
    setFormMessage($("#learningMsg"), "Memória local exibida.", "success");
  });
  $("#generateIdeasBtn")?.addEventListener("click", async () => {
    $("#learningSummary").dataset.touched = "true";
    renderLearningSettings("ideas");
    await Store.save(state);
    setFormMessage($("#learningMsg"), "Ideias atualizadas com base nos dados deste aparelho.", "success");
  });
  $("#clearLearningBtn")?.addEventListener("click", async () => {
    if (!confirm("Apagar apenas as memórias e os aprendizados locais? Seus lançamentos, produtos, estoque e produção serão preservados.")) return;
    LocalLearningEngine.forget(state, "all");
    await Store.save(state);
    $("#learningSummary").dataset.touched = "";
    renderLearningSettings();
    setFormMessage($("#learningMsg"), "Memória local apagada. Os dados operacionais foram preservados.", "success");
  });

  $("#exportCsvBtn").addEventListener("click", exportCsv);
  $("#exportBackupBtn").addEventListener("click", exportBackup);
  $("#dashboardBackupBtn")?.addEventListener("click", exportBackup);
  $("#importBackupBtn").addEventListener("click", () => $("#importBackupInput").click());
  $("#importBackupInput").addEventListener("change", () => importBackup($("#importBackupInput").files?.[0]));
  $("#undoImportBtn")?.addEventListener("click", undoLastImport);
  $("#backupReminderSelect")?.addEventListener("change", async () => {
    await Store.setUi(state, { backupReminderDays: Number($("#backupReminderSelect").value) || 7 });
    renderBackupHealth(); setFormMessage($("#exportMsg"), "Frequência do lembrete salva.", "success");
  });
  $("#clearAllBtn").addEventListener("click", async () => {
    if (!confirm("Apagar todos os dados financeiros deste navegador? Esta ação não pode ser desfeita sem um backup.")) return;
    state = await Store.clearAll({ preserveCompany: true });
    restoreChat();
    renderAll();
    showToast("Dados financeiros apagados.");
  });
  $("#onboardingForm").addEventListener("submit", completeOnboarding);
}

async function init() {
  state = await Store.load();
  const authenticatedUser = globalThis.LocalAuth?.currentUser?.();
  if (!state.profile?.name && authenticatedUser?.displayName) await Store.setName(state, authenticatedUser.displayName);
  licenseStatus = await LicenseManager.status();
  bindEvents();
  fillCompanyForm();
  renderAll();
  restoreChat();
  await refreshAiStatus();
  switchTab(state.ui?.activeTab || "dashboard", false);

  const recurringCreated = await Assistant.postDueRecurring(state);
  if (recurringCreated.length) {
    renderAll();
    await addChatMessage("assistant", `${recurringCreated.length} lançamento(s) recorrente(s) foram incluídos automaticamente neste mês.`, { persist: false, provider: "local" });
  }

  const needsOnboarding = !state.ui?.onboardingCompleted;
  const needsLegalAcceptance = state.ui?.legalVersion !== ProductConfig.legalVersion;
  if (needsOnboarding || needsLegalAcceptance) {
    $("#onboardingUsageType").value = state.company?.usageType || "personal";
    $("#onboardingCompanyName").value = ["Minha empresa", "Meu espaço"].includes(state.company?.name) ? "" : state.company?.name || "";
    $("#onboardingSegment").value = state.company?.segment || "";
    $("#onboardingBalance").value = Number(state.company?.initialBalance || 0) || "";
    if (!needsOnboarding) {
      $("#onboardingTitle").textContent = "Revise e aceite as condições da edição comercial";
      $("#onboardingForm button[type='submit']").textContent = "Aceitar e continuar";
    }
    $("#onboardingModal").hidden = false;
  }

  if (!licenseStatus.allowed) openLicenseModal();

  const shouldAutoOpenTutorial = !needsOnboarding
    && !needsLegalAcceptance
    && licenseStatus.allowed
    && state.ui?.tutorialSeenVersion !== TUTORIAL_VERSION;
  if (shouldAutoOpenTutorial) setTimeout(() => openTutorial({ auto: true }), 450);

  if (globalThis.chrome?.action?.setBadgeText) globalThis.chrome.action.setBadgeText({ text: "" });
}

let externalReloadTimer = null;
window.addEventListener("fluxo-external-update", () => {
  if (globalThis.LocalAuth?.isLocked?.()) return;
  clearTimeout(externalReloadTimer);
  externalReloadTimer = setTimeout(async () => {
    try {
      state = await Store.load();
      renderAll();
      restoreChat();
      showToast("Dados sincronizados com outra aba.", "success");
    } catch (error) {
      console.error("Falha ao sincronizar outra aba:", error);
    }
  }, 120);
});

document.addEventListener("DOMContentLoaded", async () => {
  try {
    await globalThis.LocalAuth?.ready?.();
    await init();
    window.dispatchEvent(new CustomEvent("fluxo-ready"));
  } catch (error) {
    console.error("Falha ao iniciar o Vértice:", error);
    const toast = document.getElementById("toast");
    if (toast) {
      toast.textContent = "Não foi possível iniciar o aplicativo. Feche e abra novamente.";
      toast.className = "toast error";
      toast.hidden = false;
    }
  }
});
