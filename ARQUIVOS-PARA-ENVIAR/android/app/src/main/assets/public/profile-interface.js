/**
 * Vértice 4.0 — experiências realmente distintas por público.
 * A troca de perfil altera somente a apresentação. Nenhum dado é apagado.
 */
(() => {
  const PROFILE_CONFIGS = Object.freeze({
    personal: {
      label: "Vértice Pessoal",
      shortLabel: "Pessoal",
      description: "Finanças pessoais sem módulos comerciais",
      allowedTabs: ["dashboard", "finance", "goals", "reports", "settings", "more"],
      bottomTabs: ["dashboard", "finance", "goals", "reports", "more"],
      quickActions: ["income", "expense", "obligation"],
      operationalKpis: ["receivable", "payable"],
      experience: {
        icon: "○",
        eyebrow: "Vida financeira",
        title: "Seu dinheiro, com clareza e tranquilidade",
        description: "Organize entradas, gastos, contas e planos sem ferramentas de venda ou operação empresarial.",
      },
    },
    professional: {
      label: "Vértice Pro",
      shortLabel: "Pro",
      description: "Clientes, serviços, recebimentos e finanças do trabalho",
      allowedTabs: ["dashboard", "finance", "goals", "sales", "parties", "reports", "agent", "settings", "more"],
      bottomTabs: ["dashboard", "finance", "sales", "goals", "more"],
      quickActions: ["income", "expense", "sale", "obligation"],
      operationalKpis: ["receivable", "payable", "sales"],
      experience: {
        icon: "◇",
        eyebrow: "Trabalho autônomo",
        title: "Clientes, serviços e recebimentos no mesmo lugar",
        description: "Acompanhe o resultado do seu trabalho sem a complexidade de estoque e produção de uma empresa.",
      },
    },
    business: {
      label: "Vértice Gestão",
      shortLabel: "Gestão",
      description: "Gestão completa com vendas, estoque e produção",
      allowedTabs: ["dashboard", "finance", "goals", "sales", "stock", "production", "parties", "reports", "agent", "settings", "more"],
      bottomTabs: ["dashboard", "sales", "stock", "goals", "more"],
      quickActions: ["income", "expense", "sale", "obligation", "production", "stock"],
      operationalKpis: ["receivable", "payable", "sales", "stock"],
      experience: {
        icon: "▦",
        eyebrow: "Gestão empresarial",
        title: "Operação completa para decidir e crescer",
        description: "Conecte financeiro, vendas, estoque, fornecedores, fichas técnicas e produção.",
      },
    },
  });

  function currentType() {
    const type = state?.company?.usageType;
    return PROFILE_CONFIGS[type] ? type : "personal";
  }

  function config() {
    return PROFILE_CONFIGS[currentType()];
  }

  function isTabAllowed(tab) {
    return config().allowedTabs.includes(tab);
  }

  function setText(selector, value) {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  }

  function setVisible(element, visible) {
    if (element) element.hidden = !visible;
  }

  function identifyCopyElements() {
    document.querySelector(".balance-topline > span:first-child")?.setAttribute("id", "balanceHeroLabel");
    document.querySelector("#tab-finance .page-heading .eyebrow")?.setAttribute("id", "financeEyebrow");
    document.querySelector("#tab-finance .page-heading h1")?.setAttribute("id", "financeTitle");
    document.querySelector("#tab-finance .page-heading p:not(.eyebrow)")?.setAttribute("id", "financeDescription");
    document.querySelector("#tab-more .page-heading .eyebrow")?.setAttribute("id", "moreEyebrow");
    document.querySelector("#tab-more .page-heading h1")?.setAttribute("id", "moreTitle");
    document.querySelector("#tab-more .page-heading p:not(.eyebrow)")?.setAttribute("id", "moreDescription");
    const salesHeading = document.querySelector("#tab-sales .page-heading > div");
    if (salesHeading) {
      salesHeading.querySelector(".eyebrow")?.setAttribute("id", "salesEyebrow");
      salesHeading.querySelector("h1")?.setAttribute("id", "salesTitle");
      salesHeading.querySelector("p:not(.eyebrow)")?.setAttribute("id", "salesDescription");
    }
    const salesCards = document.querySelectorAll("#tab-sales .content-card");
    salesCards[0]?.querySelector("h2")?.setAttribute("id", "salesHistoryTitle");
    salesCards[1]?.querySelector("h2")?.setAttribute("id", "salesRankingTitle");

    const partiesHeading = document.querySelector("#tab-parties .page-heading > div");
    if (partiesHeading) {
      partiesHeading.querySelector(".eyebrow")?.setAttribute("id", "partiesEyebrow");
      partiesHeading.querySelector("h1")?.setAttribute("id", "partiesTitle");
      partiesHeading.querySelector("p:not(.eyebrow)")?.setAttribute("id", "partiesDescription");
      document.querySelector("#tab-parties")?.setAttribute("aria-labelledby", "nav-parties");
    }

    const reportsHeading = document.querySelector("#tab-reports .page-heading > div");
    if (reportsHeading) {
      reportsHeading.querySelector(".eyebrow")?.setAttribute("id", "reportsEyebrow");
      reportsHeading.querySelector("h1")?.setAttribute("id", "reportsTitle");
      reportsHeading.querySelector("p:not(.eyebrow)")?.setAttribute("id", "reportsDescription");
    }
    const statementCard = document.querySelectorAll("#tab-reports .content-card")[1];
    statementCard?.querySelector(".eyebrow")?.setAttribute("id", "statementEyebrow");
    statementCard?.querySelector("h2")?.setAttribute("id", "statementTitle");
    document.querySelector("#tab-dashboard .kpi-grid .kpi-label")?.setAttribute("id", "marginKpiLabel");
  }

  function ensureProfileElements() {
    const version = document.querySelector(".version-pill");
    if (version) version.textContent = "Vértice 4.0";

    const period = document.querySelector("#periodLabel");
    if (period && !document.querySelector("#activeProfileBadge")) {
      period.insertAdjacentHTML("afterend", '<span class="profile-badge" id="activeProfileBadge">Pessoal ou familiar</span>');
    }

    const dashboardHeading = document.querySelector("#tab-dashboard .dashboard-heading");
    if (dashboardHeading && !document.querySelector("#profileExperienceBanner")) {
      dashboardHeading.insertAdjacentHTML("afterend", '<section class="profile-experience-banner" id="profileExperienceBanner"><span class="profile-experience-icon" id="profileExperienceIcon">○</span><div><p class="eyebrow" id="profileExperienceEyebrow">Vida financeira</p><strong id="profileExperienceTitle">Seu dinheiro, com clareza</strong><small id="profileExperienceDescription">Uma experiência preparada para o seu perfil.</small></div></section>');
    }

    const usageSelect = document.querySelector("#companyUsageTypeInput");
    if (usageSelect && !document.querySelector("#profileInterfaceHint")) {
      usageSelect.insertAdjacentHTML("afterend", '<small class="field-help profile-interface-hint" id="profileInterfaceHint">A interface será adaptada ao perfil escolhido.</small>');
    }

    const openSale = document.querySelector("#openSaleBtn");
    if (openSale && !document.querySelector("#openServiceBtn")) {
      openSale.insertAdjacentHTML("beforebegin", '<button class="button secondary compact-button" id="openServiceBtn" hidden type="button">Cadastrar serviço</button>');
      document.querySelector("#openServiceBtn")?.addEventListener("click", () => openProductModal(null, "service"));
    }

    const nav = document.querySelector(".bottom-nav");
    const more = document.querySelector("#nav-more");
    if (nav && more && !document.querySelector("#nav-parties")) {
      more.insertAdjacentHTML("beforebegin", '<button class="nav-button profile-nav-button" data-tab="goals" hidden id="nav-goals" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5l7 14 7-14"></path><circle cx="12" cy="19" r="2"></circle></svg><span>Metas</span></button><button class="nav-button profile-nav-button" data-tab="parties" hidden id="nav-parties" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"></circle><path d="M3.5 19c.4-3.3 2.2-5 5.5-5s5.1 1.7 5.5 5M16 6.5a3 3 0 0 1 0 5.8M16 14c2.7.2 4.2 1.9 4.5 5"></path></svg><span>Clientes</span></button><button class="nav-button profile-nav-button" data-tab="reports" hidden id="nav-reports" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"></path></svg><span>Relatórios</span></button><button class="nav-button profile-nav-button" data-tab="agent" hidden id="nav-agent" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"></path></svg><span>Agente IA</span></button>');
      nav.querySelectorAll(".profile-nav-button").forEach((button) => {
        button.addEventListener("click", () => switchTab(button.dataset.tab));
      });
    }
    identifyCopyElements();
  }

  function applyProfileCopy(type) {
    const isPersonal = type === "personal";
    const isProfessional = type === "professional";
    const profile = PROFILE_CONFIGS[type];
    const search = document.querySelector("#globalSearchInput");
    if (search) {
      search.placeholder = isPersonal
        ? "Busque lançamentos e contas…"
        : isProfessional
          ? "Busque lançamentos, clientes, serviços ou contas…"
          : "Busque vendas, contas, produtos, clientes ou lançamentos…";
    }

    setText("#activeProfileBadge", profile.label);
    setText("#profileInterfaceHint", profile.description);
    setText("#profileExperienceIcon", profile.experience.icon);
    setText("#profileExperienceEyebrow", profile.experience.eyebrow);
    setText("#profileExperienceTitle", profile.experience.title);
    setText("#profileExperienceDescription", profile.experience.description);
    setText("#marginKpiLabel", isPersonal ? "Taxa de sobra" : isProfessional ? "Resultado do trabalho" : "Margem gerencial");
    setText("#balanceHeroLabel", isPersonal ? "Saldo disponível estimado" : isProfessional ? "Saldo do trabalho estimado" : "Saldo operacional estimado");
    setText("#financeEyebrow", isPersonal ? "Organização pessoal" : isProfessional ? "Controle profissional" : "Tesouraria e compromissos");
    setText("#financeTitle", isPersonal ? "Meu dinheiro" : isProfessional ? "Financeiro do trabalho" : "Financeiro empresarial");
    setText("#financeDescription", isPersonal
      ? "Acompanhe movimentações, contas da casa, vencimentos e a projeção do seu saldo."
      : isProfessional
        ? "Organize despesas, cobranças de clientes, recebimentos e o caixa da sua atividade."
        : "Controle contas a pagar e receber, fluxo realizado e previsto, centros de custo e vencimentos.");
    setText("#moreEyebrow", isPersonal ? "Organização e apoio" : isProfessional ? "Ferramentas profissionais" : "Módulos de gestão");
    setText("#moreTitle", isPersonal ? "Meu espaço" : isProfessional ? "Central do profissional" : "Central empresarial");
    setText("#moreDescription", isPersonal
      ? "Acesse objetivos, relatórios, tutorial, segurança e configurações pessoais."
      : isProfessional
        ? "Acesse clientes, desempenho, agente, tutorial, segurança e configurações."
        : "Acesse produção, cadastros, relatórios, agente, segurança e configurações.");
    setText("#nav-dashboard span", isPersonal ? "Resumo" : isProfessional ? "Painel" : "Gestão");
    setText("#nav-finance span", isPersonal ? "Movimentos" : "Financeiro");
    setText("#openObligationBtn", isPersonal ? "Nova conta" : isProfessional ? "Nova cobrança ou conta" : "Nova conta");

    const brandName = state?.company?.name || (isPersonal ? "Minhas finanças" : isProfessional ? "Meu trabalho" : "Minha empresa");
    setText("#companyBrand", `${brandName} · ${profile.shortLabel}`);

    setText("#salesEyebrow", isProfessional ? "Trabalho autônomo" : "Comercial");
    setText("#salesTitle", isProfessional ? "Serviços e recebimentos" : "Vendas");
    setText("#salesDescription", isProfessional
      ? "Registre serviços ou itens, acompanhe clientes e controle valores recebidos ou a receber."
      : "Registre vendas, baixe o estoque e acompanhe faturamento, margem e produtos.");
    setText("#openSaleBtn", isProfessional ? "Novo serviço ou venda" : "Nova venda");
    setText("#salesHistoryTitle", isProfessional ? "Serviços e vendas registrados" : "Vendas registradas");
    setText("#salesRankingTitle", isProfessional ? "Serviços e itens mais vendidos" : "Produtos mais vendidos");
    setText("#saleModal .modal-header .eyebrow", isProfessional ? "Serviço ou venda" : "Venda");
    setText("#saleModal .modal-header h2", isProfessional ? "Novo recebimento profissional" : "Nova venda");
    setText("#saleModal .sale-builder h3", isProfessional ? "Serviços ou itens" : "Produtos da venda");
    setText("#addSaleItemBtn", isProfessional ? "Adicionar serviço ou item" : "Adicionar item");
    setText('#saleModal button[type="submit"]', isProfessional ? "Registrar recebimento" : "Registrar venda");
    setText("#nav-sales span", isProfessional ? "Trabalho" : "Vendas");

    setText("#partiesEyebrow", isProfessional ? "Relacionamento profissional" : "Cadastros");
    setText("#partiesTitle", isProfessional ? "Clientes e contatos" : "Clientes e fornecedores");
    setText("#partiesDescription", isProfessional
      ? "Organize clientes e contatos ligados ao seu trabalho."
      : "Centralize contatos e acompanhe relacionamento financeiro.");

    setText("#reportsEyebrow", isPersonal ? "Análise pessoal" : isProfessional ? "Desempenho profissional" : "Relatórios gerenciais");
    setText("#reportsTitle", isPersonal ? "Visão das suas finanças" : isProfessional ? "Resultado do seu trabalho" : "Desempenho financeiro");
    setText("#reportsDescription", isPersonal
      ? "Entenda como suas receitas e despesas evoluem ao longo do tempo."
      : isProfessional
        ? "Compare recebimentos, despesas e resultado do seu trabalho."
        : "Indicadores calculados exclusivamente com seus lançamentos.");
    setText("#statementEyebrow", isPersonal ? "Resumo financeiro" : isProfessional ? "Resultado profissional" : "DRE simplificada");
    setText("#statementTitle", isPersonal ? "Resumo do mês" : isProfessional ? "Resultado do mês" : "Resultado do mês");

    const saleQuick = document.querySelector('#dashboardQuickActions [data-quick-action="sale"] strong');
    if (saleQuick) saleQuick.textContent = isProfessional ? "Serviço" : "Venda";
    const modalSaleQuick = document.querySelector('#quickActionModal [data-quick-action="sale"]');
    if (modalSaleQuick) {
      const strong = modalSaleQuick.querySelector("strong");
      const small = modalSaleQuick.querySelector("small");
      if (strong) strong.textContent = isProfessional ? "Serviço ou venda" : "Venda";
      if (small) small.textContent = isProfessional ? "Registrar trabalho e recebimento" : "Com baixa de estoque";
    }

    const quickCopy = isPersonal
      ? { income: ["Entrada", "Dinheiro recebido"], expense: ["Gasto", "Despesa realizada"], obligation: ["Conta", "Compromisso futuro"] }
      : isProfessional
        ? { income: ["Recebimento", "Valor já recebido"], expense: ["Despesa", "Custo do trabalho"], obligation: ["Cobrança", "A receber ou pagar"] }
        : { income: ["Receita", "Entrada já recebida"], expense: ["Despesa", "Saída já paga"], obligation: ["Conta futura", "A pagar ou receber"] };
    for (const [action, copy] of Object.entries(quickCopy)) {
      document.querySelectorAll(`[data-quick-action="${action}"]`).forEach((button) => {
        const strong = button.querySelector("strong");
        const small = button.querySelector("small");
        if (strong) strong.textContent = copy[0];
        if (small) small.textContent = copy[1];
      });
    }

    const salesKpi = document.querySelector(".operation-kpi.sales");
    if (salesKpi && isProfessional) {
      salesKpi.querySelector("span").textContent = "Clientes ativos";
      salesKpi.querySelector("strong").textContent = String((state?.parties || []).filter((party) => party.active !== false && ["client", "both"].includes(party.type)).length);
      salesKpi.querySelector("small").textContent = "Relacionamentos profissionais";
    } else if (salesKpi) {
      salesKpi.querySelector("span").textContent = "Vendas do mês";
    }

    document.querySelectorAll(".help-topic-grid article").forEach((topic) => {
      const name = FinanceCore.normalize(topic.querySelector("strong")?.textContent || "");
      const businessOnly = ["estoque", "producao"].includes(name);
      const commercial = name === "vendas" || name === "servicos e cobrancas";
      const agentOnly = name.includes("agente");
      topic.hidden = agentOnly ? isPersonal : businessOnly ? type !== "business" : commercial ? isPersonal : false;
      if (name === "vendas" && isProfessional) {
        topic.querySelector("strong").textContent = "Serviços e cobranças";
        topic.querySelector("small").textContent = "Trabalhos realizados, clientes e valores a receber.";
      }
      if (name === "servicos e cobrancas" && type === "business") {
        topic.querySelector("strong").textContent = "Vendas";
        topic.querySelector("small").textContent = "Pedidos, recebimentos, clientes, margem e baixa de estoque.";
      }
    });
  }

  function filterProfileContent(type) {
    const business = type === "business";
    document.querySelectorAll("#insightsList .insight-item").forEach((card) => {
      const operational = /estoque|reposi[cç][aã]o|produto sem|produ[cç][aã]o|ficha t[eé]cnica/i.test(card.textContent);
      if (operational) card.hidden = !business;
    });
    document.querySelectorAll('#quickPrompts [data-prompt]').forEach((button) => {
      const operational = /estoque|produzir|produ[cç][aã]o|ficha t[eé]cnica/i.test(button.dataset.prompt || button.textContent);
      if (operational) button.hidden = !business;
    });
    const results = document.querySelector("#globalSearchResults");
    if (!results) return;
    const buttons = [...results.querySelectorAll("[data-tab]")];
    buttons.forEach((button) => { button.hidden = !isTabAllowed(button.dataset.tab); });
    const visible = buttons.filter((button) => !button.hidden);
    let empty = results.querySelector(".profile-search-empty");
    if (buttons.length && !visible.length && !empty) {
      results.insertAdjacentHTML("beforeend", '<div class="empty-state profile-search-empty">Nenhum resultado disponível neste perfil.</div>');
      empty = results.querySelector(".profile-search-empty");
    }
    if (empty) empty.hidden = !buttons.length || Boolean(visible.length);
  }

  function apply() {
    if (typeof state === "undefined" || !state) return;
    ensureProfileElements();
    const type = currentType();
    const profile = config();
    document.documentElement.dataset.usageProfile = type;
    document.body.dataset.usageProfile = type;

    document.querySelectorAll(".tab-panel").forEach((panel) => {
      const tab = panel.id.replace(/^tab-/, "");
      setVisible(panel, profile.allowedTabs.includes(tab));
    });

    document.querySelectorAll(".bottom-nav .nav-button").forEach((button) => {
      setVisible(button, profile.bottomTabs.includes(button.dataset.tab));
    });

    document.querySelectorAll("#tab-more .nav-link[data-target]").forEach((button) => {
      setVisible(button, profile.allowedTabs.includes(button.dataset.target));
    });

    document.querySelectorAll("[data-quick-action]").forEach((button) => {
      setVisible(button, profile.quickActions.includes(button.dataset.quickAction));
    });
    setVisible(document.querySelector("#openServiceBtn"), type === "professional");
    setVisible(document.querySelector("#openAgentBtn"), type !== "personal");
    setVisible(document.querySelector("#tab-dashboard .insight-card"), type !== "personal");
    const aiSettingsSection = [...document.querySelectorAll("#tab-settings .content-card")]
      .find((section) => section.querySelector("h2")?.textContent.trim() === "Motor de IA");
    setVisible(aiSettingsSection, type !== "personal");
    setVisible(document.querySelector("#learningSection"), type !== "personal");
    const aiBenefit = [...document.querySelectorAll(".commercial-benefits span")]
      .find((item) => /IA local/i.test(item.textContent));
    setVisible(aiBenefit, type !== "personal");

    document.querySelectorAll(".operation-kpi").forEach((card) => {
      const kind = [...card.classList].find((name) => ["receivable", "payable", "sales", "stock"].includes(name));
      setVisible(card, profile.operationalKpis.includes(kind));
    });

    const activePanel = document.querySelector(".tab-panel.active");
    const activeTab = activePanel?.id.replace(/^tab-/, "");
    if (activeTab && !profile.allowedTabs.includes(activeTab)) baseSwitchTab("dashboard", true);

    applyProfileCopy(type);
    filterProfileContent(type);
  }

  const baseSwitchTab = switchTab;
  switchTab = function profileAwareSwitchTab(tab, persist = true) {
    const target = isTabAllowed(tab) ? tab : "dashboard";
    baseSwitchTab(target, persist);
    apply();
  };

  const baseRenderAll = renderAll;
  renderAll = function profileAwareRenderAll() {
    baseRenderAll();
    apply();
  };

  function profileTutorialSteps() {
    return TUTORIAL_STEPS.filter((step) => isTabAllowed(step.tab));
  }

  renderTutorialStep = function profileTutorialStep() {
    const steps = profileTutorialSteps();
    const step = steps[tutorialStepIndex];
    if (!step) return;
    $("#tutorialProgressText").textContent = `Passo ${tutorialStepIndex + 1} de ${steps.length}`;
    $("#tutorialProgressBar").style.width = `${((tutorialStepIndex + 1) / steps.length) * 100}%`;
    $("#tutorialStepIcon").textContent = step.icon;
    $("#tutorialStepLabel").textContent = step.label;
    $("#tutorialTitle").textContent = step.title;
    $("#tutorialDescription").textContent = step.description;
    $("#tutorialExampleText").textContent = step.example;
    $("#tutorialPoints").replaceChildren(...step.points.map((point) => {
      const item = document.createElement("li");
      item.textContent = point;
      return item;
    }));
    $("#tutorialPreviousBtn").disabled = tutorialStepIndex === 0;
    $("#tutorialNextBtn").textContent = tutorialStepIndex === steps.length - 1 ? "Concluir tutorial" : "Próximo";
    switchTab(step.tab, false);
  };

  nextTutorialStep = function profileTutorialNext() {
    if (tutorialStepIndex >= profileTutorialSteps().length - 1) {
      closeTutorial({ completed: true });
      return;
    }
    tutorialStepIndex += 1;
    renderTutorialStep();
  };

  document.addEventListener("DOMContentLoaded", () => {
    const results = document.querySelector("#globalSearchResults");
    if (results && !results.dataset.profileObserved) {
      results.dataset.profileObserved = "true";
      new MutationObserver(() => filterProfileContent(currentType())).observe(results, { childList: true });
    }
    apply();
  });
  window.addEventListener("fluxo-ready", apply);
  window.addEventListener("fluxo-profile-change", apply);

  globalThis.ProfileInterface = Object.freeze({
    configs: PROFILE_CONFIGS,
    currentType,
    current: config,
    isTabAllowed,
    apply,
  });
})();
