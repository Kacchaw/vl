/**
 * Vértice 4.0 — tutorial acompanhado, contextual e adaptado ao perfil.
 * O guia abre a área correta, destaca o recurso explicado e pode ser pausado
 * para o usuário experimentar a tela sem perder o passo atual.
 */
(() => {
  const GUIDED_TUTORIAL_STEPS = [
    {
      id: "welcome", tab: "dashboard", target: "#activeProfileBadge, .brand-block",
      icon: "V", label: "Começando", title: "O Vértice se adapta a você",
      location: "No alto da tela, ao lado do período atual",
      description: "O perfil escolhido define quais ferramentas aparecem. Assim, uma pessoa não precisa lidar com estoque e uma empresa pode usar a gestão completa.",
      points: [
        "Confira se o selo mostra Pessoal, Profissional ou Empresarial.",
        "Use normalmente apenas as áreas exibidas para o seu perfil.",
        "Se sua necessidade mudar, altere o perfil nas Configurações sem perder dados.",
      ],
      example: "No perfil Pessoal você verá receitas, despesas e relatórios. No Empresarial também aparecerão vendas, estoque e produção.",
      tryLabel: "Explorar minha tela",
    },
    {
      id: "access", tab: "settings", target: "#accessSecuritySection",
      icon: "◆", label: "Segurança", title: "Entenda seu usuário e sua senha",
      location: "Configurações → Usuário, senha e bloqueio",
      description: "O acesso é local: a senha abre e descriptografa os dados deste aparelho sem depender de servidor ou internet.",
      points: [
        "Use o botão com sua inicial no cabeçalho para bloquear o aplicativo.",
        "Escolha em quanto tempo a sessão deve ser bloqueada automaticamente.",
        "Crie backups frequentes, pois não existe recuperação de senha por e-mail.",
      ],
      example: "Ao deixar o celular parado por 15 minutos, o Vértice bloqueia a tela e exige a senha para mostrar os dados novamente.",
      tryLabel: "Ver minha segurança",
    },
    {
      id: "navigation", tab: "dashboard", target: ".bottom-nav",
      icon: "☰", label: "Navegação", title: "Como mudar de área",
      location: "Na barra de navegação inferior",
      description: "A barra inferior é o caminho principal do aplicativo e mostra os atalhos mais importantes para o perfil ativo.",
      points: [
        "Toque em um ícone para abrir a área correspondente.",
        "Use Mais para acessar recursos que não cabem na barra principal.",
        "O item destacado indica a área em que você está.",
      ],
      example: "Para consultar um gráfico, toque em Relatórios. Para voltar ao resumo, toque em Início.",
      tryLabel: "Testar a navegação",
    },
    {
      id: "dashboard", tab: "dashboard", target: ".balance-hero",
      icon: "⌂", label: "Visão geral", title: "Entenda o resumo financeiro",
      location: "No cartão principal da tela Início",
      description: "A tela inicial reúne o saldo e o resultado do mês para você saber rapidamente como está sua situação.",
      points: [
        "Saldo mostra quanto restou considerando os registros realizados.",
        "Receitas são entradas; despesas são saídas; resultado é a diferença entre elas.",
        "Observe os alertas e próximos vencimentos antes de tomar decisões.",
      ],
      example: "Se as receitas forem R$ 3.000 e as despesas R$ 2.200, o resultado do período será positivo em R$ 800.",
      tryLabel: "Ver meu resumo",
    },
    {
      id: "quick-actions", tab: "dashboard", target: "#dashboardQuickActions",
      icon: "+", label: "Primeiro registro", title: "Use as ações rápidas",
      location: "Logo abaixo do resumo da tela Início",
      description: "Esses botões servem para registrar as movimentações mais comuns sem precisar procurar formulários.",
      points: [
        "Toque em Receita quando um dinheiro já entrou.",
        "Toque em Despesa quando um valor já foi pago.",
        "Use Conta para registrar algo que vencerá no futuro.",
      ],
      example: "Recebeu seu salário hoje? Use Receita. A energia vence na próxima semana? Use Conta.",
      tryLabel: "Fazer um registro",
      personal: {
        title: "Registre entradas, gastos e contas",
        description: "A experiência pessoal mostra somente as ações que ajudam a organizar sua vida financeira e familiar.",
        example: "Recebeu o salário? Use Entrada. Pagou o mercado? Use Gasto. A energia vence depois? Use Conta.",
      },
      professional: {
        title: "Registre recebimentos, despesas e cobranças",
        description: "A experiência profissional destaca o dinheiro do trabalho, os serviços e os valores de clientes.",
        example: "Um cliente pagou hoje? Use Recebimento. Vai pagar na próxima semana? Use Cobrança.",
      },
      business: {
        title: "Registre a operação do negócio",
        description: "A experiência empresarial reúne financeiro, venda, estoque e produção nas ações rápidas.",
        example: "Registre uma venda, uma conta de fornecedor, uma entrada de estoque ou um lote produzido.",
      },
    },
    {
      id: "transactions", tab: "finance", target: "#financeTransactionBtn",
      icon: "R$", label: "Dinheiro realizado", title: "Registre o que já aconteceu",
      location: "Financeiro → botão Novo lançamento",
      description: "Um lançamento representa dinheiro que já entrou ou já saiu. Ele atualiza imediatamente o saldo e os relatórios.",
      points: [
        "Toque em Novo lançamento e escolha Receita ou Despesa.",
        "Informe valor, descrição, categoria e data.",
        "Revise os dados e toque em Salvar lançamento.",
      ],
      example: "Para uma internet de R$ 100 já paga, escolha Despesa, informe o valor, a categoria e a data do pagamento.",
      tryLabel: "Registrar lançamento",
    },
    {
      id: "obligations", tab: "finance", target: "#openObligationBtn",
      icon: "◷", label: "Dinheiro previsto", title: "Organize contas futuras",
      location: "Financeiro → botão Nova conta",
      description: "Contas a pagar e a receber servem para lembrar compromissos futuros e projetar como ficará o saldo.",
      points: [
        "Escolha se a conta é A pagar ou A receber.",
        "Informe valor, vencimento e, se necessário, parcelas.",
        "Quando o dinheiro for pago ou recebido, marque a conta como quitada.",
      ],
      example: "Cadastre o aluguel antes do vencimento. Ele aparecerá na agenda e na projeção dos próximos 30 dias.",
      tryLabel: "Criar uma conta",
    },
    {
      id: "goals", tab: "goals", target: "#openGoalBtn, .goals-hero",
      icon: "⌖", label: "Direção", title: "Crie objetivos e acompanhe metas",
      location: "Objetivos/Metas → botão no alto da tela",
      description: "Esta área transforma um plano em um valor ou indicador, prazo, etapas e tarefas acompanháveis.",
      points: [
        "Escolha o que deseja alcançar e informe a meta final.",
        "Divida a conquista em passos menores e marque cada tarefa concluída.",
        "Em Pro e Gestão, ligue indicadores aos registros para atualizar o progresso automaticamente.",
      ],
      example: "Guarde R$ 3.000 de R$ 12.000 para uma viagem ou acompanhe 3.200 de 5.000 unidades produzidas.",
      tryLabel: "Criar minha primeira meta",
      personal: { title: "Transforme planos pessoais em conquistas", description: "Defina uma viagem, uma reserva ou qualquer objetivo importante, sem ferramentas de vendas ou Agente IA.", example: "Crie “Viagem em dezembro”, informe R$ 12.000 como objetivo e registre o valor que já guardou." },
      professional: { title: "Acompanhe as metas do seu trabalho", description: "Ligue faturamento, clientes, serviços e recebimentos aos dados que você já registra.", example: "Crie uma meta mensal de faturamento e acompanhe o avanço automático conforme os serviços forem registrados." },
      business: { title: "Conecte metas aos indicadores da operação", description: "Acompanhe vendas, produção, margem e perdas em uma visão executiva.", example: "Defina 5.000 unidades de produção e veja o progresso crescer com cada lote registrado." },
    },
    {
      id: "sales", tab: "sales", target: "#openServiceBtn, #openSaleBtn",
      icon: "▣", label: "Trabalho e vendas", title: "Registre serviços ou vendas",
      location: "Serviços/Vendas → botões no alto da tela",
      description: "Esta área liga o que foi vendido ao cliente e ao recebimento. Empresas também podem dar baixa automática no estoque.",
      points: [
        "Cadastre primeiro o serviço ou produto que será oferecido.",
        "Abra uma nova venda, selecione o cliente e adicione os itens.",
        "Informe se o valor foi recebido ou se ficará a receber.",
      ],
      example: "Um autônomo registra uma manutenção de R$ 300. Uma loja registra os produtos vendidos e reduz suas quantidades.",
      tryLabel: "Conhecer serviços e vendas",
      professional: {
        title: "Registre seus serviços e recebimentos",
        description: "Esta área ajuda o autônomo a organizar o trabalho realizado, o cliente atendido e o valor recebido ou pendente.",
        points: [
          "Use Cadastrar serviço para informar o que você oferece e o preço.",
          "Depois abra Serviço ou venda, escolha o cliente e adicione o serviço.",
          "Marque como recebido ou informe quando o cliente deverá pagar.",
        ],
        example: "Cadastre “Instalação elétrica” e depois registre cada atendimento sem precisar controlar estoque.",
      },
    },
    {
      id: "parties", tab: "parties", target: "#openPartyBtn",
      icon: "◎", label: "Relacionamentos", title: "Organize clientes e fornecedores",
      location: "Clientes/Contatos → botão Novo cadastro",
      description: "Os cadastros centralizam contatos e permitem relacionar uma pessoa às vendas, recebimentos, compras ou despesas.",
      points: [
        "Toque em Novo cadastro e informe pelo menos o nome e o tipo.",
        "Adicione telefone, documento e observações somente quando forem úteis.",
        "Selecione esse cadastro ao registrar uma venda ou uma conta.",
      ],
      example: "Cadastre um cliente recorrente para encontrar rapidamente seu histórico e os valores ainda em aberto.",
      tryLabel: "Cadastrar um contato",
    },
    {
      id: "stock", tab: "stock", target: ".catalog-explainer",
      icon: "↕", label: "Itens", title: "Separe insumos e produtos",
      location: "Estoque → cartões Insumos e Produtos",
      description: "O estoque controla quantidades e separa materiais consumidos na produção dos itens fabricados ou comprados para revenda.",
      points: [
        "Cadastre matérias-primas e embalagens como Insumos.",
        "Cadastre itens fabricados ou revendidos como Produtos.",
        "Registre entradas, saídas, ajustes e perdas para manter o saldo correto.",
      ],
      example: "Leite é insumo; sorvete pronto é produto. O estoque mínimo avisa quando é hora de repor.",
      tryLabel: "Explorar o estoque",
    },
    {
      id: "production", tab: "production", target: ".production-flow-guide",
      icon: "⚙", label: "Transformação", title: "Entenda a produção",
      location: "Produção → fluxo numerado no alto da tela",
      description: "A produção transforma insumos em produtos finais e calcula custo, rendimento e disponibilidade a partir da ficha técnica.",
      points: [
        "Cadastre os insumos e o produto final no Estoque.",
        "Crie uma ficha técnica com quantidades, rendimento e perdas.",
        "Registre o lote produzido para baixar insumos e adicionar o produto final.",
      ],
      example: "Uma ficha usa 10 litros de leite para render 20 potes. Ao produzir, o leite baixa e os 20 potes entram no estoque.",
      tryLabel: "Ver o fluxo de produção",
    },
    {
      id: "reports", tab: "reports", target: ".interactive-chart-shell, #evolutionChart",
      icon: "▥", label: "Análise", title: "Interaja com os relatórios",
      location: "Relatórios → gráfico de receitas e despesas",
      description: "Os relatórios transformam os registros em comparações para revelar tendências, categorias de gasto e resultado acumulado.",
      points: [
        "Escolha 6 ou 12 meses no controle de período.",
        "Toque em Receitas ou Despesas para exibir ou ocultar uma linha.",
        "Toque em um ponto do gráfico ou em uma categoria para ver os detalhes.",
      ],
      example: "Compare os últimos meses para descobrir se uma despesa cresceu e ajustar o próximo orçamento.",
      tryLabel: "Mexer no gráfico",
    },
    {
      id: "agent", tab: "agent", target: "#chatInput",
      icon: "✦", label: "Conversa", title: "Peça ajuda em linguagem simples",
      location: "Agente → campo de mensagem na parte inferior",
      description: "O agente local ajuda a consultar e registrar informações por conversa, sem exigir comandos técnicos ou uma API obrigatória.",
      points: [
        "Escreva o que aconteceu como falaria normalmente.",
        "Leia a interpretação apresentada e complete o que estiver faltando.",
        "Confirme os dados antes de salvar qualquer movimentação sugerida.",
      ],
      example: "Digite “paguei 80 reais de internet hoje” e confira valor, categoria e data antes de confirmar.",
      tryLabel: "Conversar com o agente",
    },
    {
      id: "profile", tab: "settings", target: "#companyUsageTypeInput",
      icon: "◉", label: "Personalização", title: "Troque o perfil quando precisar",
      location: "Configurações → campo Tipo de uso",
      description: "O tipo de uso muda a interface e os nomes das áreas, mas não apaga lançamentos, vendas ou cadastros existentes.",
      points: [
        "Escolha Pessoal, Profissional ou Empresarial.",
        "Salve as configurações para aplicar a nova interface.",
        "Confira a nova barra de navegação e continue de onde parou.",
      ],
      example: "Quem começa controlando a vida pessoal pode migrar depois para Profissional e liberar clientes e serviços.",
      tryLabel: "Revisar meu perfil",
    },
    {
      id: "backup", tab: "settings", target: "#backupHealthCard, #exportBackupBtn",
      icon: "⇩", label: "Proteção", title: "Proteja seus dados com backup",
      location: "Configurações → seção Seus dados",
      description: "Como os dados ficam no aparelho, o backup é a cópia que permite recuperar ou transferir todo o histórico.",
      points: [
        "Toque em Criar backup completo e guarde o arquivo em local seguro.",
        "Defina um lembrete semanal ou no intervalo que preferir.",
        "Use Restaurar backup ao trocar de aparelho ou recuperar informações.",
      ],
      example: "Uma cópia semanal no celular, computador ou nuvem pessoal evita perder o histórico se o navegador for limpo.",
      tryLabel: "Localizar o backup",
    },
    {
      id: "finish", tab: "settings", target: ".help-hub-card, #openTutorialBtn",
      icon: "✓", label: "Sempre disponível", title: "Você concluiu o guia",
      location: "Configurações → Central de ajuda",
      description: "O tutorial pode ser aberto novamente a qualquer momento. Você também pode explorar uma etapa e continuar exatamente do mesmo ponto.",
      points: [
        "Use o botão de ajuda no cabeçalho ou abra Mais → Tutorial e ajuda.",
        "Escolha Experimentar agora para pausar o guia e mexer na tela.",
        "Comece pelos registros essenciais e adicione outros módulos aos poucos.",
      ],
      example: "Seu primeiro ciclo pode ser simples: registre uma receita, uma despesa, confira o relatório e crie um backup.",
      tryLabel: "Começar a usar",
    },
  ];

  TUTORIAL_STEPS.splice(0, TUTORIAL_STEPS.length, ...GUIDED_TUTORIAL_STEPS);

  let highlightedTarget = null;
  let tutorialPaused = false;
  let positioningFrame = 0;
  const baseOpenTutorial = openTutorial;
  const baseCloseTutorial = closeTutorial;

  function profileSteps() {
    return TUTORIAL_STEPS.filter((step) => globalThis.ProfileInterface?.isTabAllowed
      ? globalThis.ProfileInterface.isTabAllowed(step.tab)
      : true);
  }

  function effectiveStep(step) {
    const type = globalThis.ProfileInterface?.currentType?.() || state?.company?.usageType || "personal";
    return { ...step, ...(step[type] || {}) };
  }

  function isVisible(element) {
    if (!element || element.hidden) return false;
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  }

  function resolveTarget(selectors = "") {
    for (const selector of String(selectors).split(",").map((item) => item.trim()).filter(Boolean)) {
      const candidates = [...document.querySelectorAll(selector)];
      const visible = candidates.find(isVisible);
      if (visible) return visible;
    }
    return null;
  }

  function clearSpotlight() {
    cancelAnimationFrame(positioningFrame);
    highlightedTarget?.classList.remove("tutorial-target-active");
    highlightedTarget = null;
    const spotlight = document.querySelector("#tutorialSpotlight");
    if (spotlight) {
      spotlight.classList.remove("active");
      spotlight.removeAttribute("style");
    }
    document.body.classList.remove("tutorial-active");
  }

  function placeTutorialCard(target) {
    const card = document.querySelector("#tutorialModal .tutorial-modal");
    if (!card) return;
    card.style.removeProperty("left");
    card.style.removeProperty("right");
    card.style.removeProperty("top");
    card.style.removeProperty("bottom");
    if (innerWidth <= 760) {
      card.style.left = "10px";
      card.style.right = "10px";
      card.style.bottom = "10px";
      return;
    }
    const rect = target?.getBoundingClientRect();
    if (!rect) {
      card.style.right = "24px";
      card.style.top = "50%";
      return;
    }
    const targetCenter = rect.left + (rect.width / 2);
    if (targetCenter < innerWidth * .54) card.style.right = "24px";
    else card.style.left = "24px";
    card.style.top = "clamp(20px, 8vh, 72px)";
  }

  function updateSpotlight() {
    const modal = document.querySelector("#tutorialModal");
    const spotlight = document.querySelector("#tutorialSpotlight");
    if (!modal || modal.hidden || tutorialPaused || !spotlight) return;
    const steps = profileSteps();
    const step = effectiveStep(steps[tutorialStepIndex] || steps[0]);
    highlightedTarget?.classList.remove("tutorial-target-active");
    highlightedTarget = resolveTarget(step?.target);
    placeTutorialCard(highlightedTarget);
    if (!highlightedTarget) {
      spotlight.classList.remove("active");
      return;
    }
    highlightedTarget.classList.add("tutorial-target-active");
    const rect = highlightedTarget.getBoundingClientRect();
    const padding = innerWidth <= 760 ? 6 : 9;
    const left = Math.max(6, rect.left - padding);
    const top = Math.max(6, rect.top - padding);
    const right = Math.min(innerWidth - 6, rect.right + padding);
    const bottom = Math.min(innerHeight - 6, rect.bottom + padding);
    Object.assign(spotlight.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${Math.max(24, right - left)}px`,
      height: `${Math.max(24, bottom - top)}px`,
    });
    spotlight.classList.add("active");
  }

  function revealStepTarget(step) {
    highlightedTarget?.classList.remove("tutorial-target-active");
    const target = resolveTarget(step.target);
    const fixed = target && ["fixed", "sticky"].includes(getComputedStyle(target).position);
    if (target && !fixed) target.scrollIntoView({ behavior: "auto", block: innerWidth <= 760 ? "start" : "center", inline: "nearest" });
    positioningFrame = requestAnimationFrame(() => requestAnimationFrame(updateSpotlight));
  }

  renderTutorialStep = function renderGuidedTutorialStep() {
    const steps = profileSteps();
    tutorialStepIndex = Math.max(0, Math.min(tutorialStepIndex, Math.max(0, steps.length - 1)));
    const rawStep = steps[tutorialStepIndex];
    if (!rawStep) return;
    const step = effectiveStep(rawStep);
    switchTab(step.tab, false);
    document.body.classList.add("tutorial-active");
    document.querySelector("#tutorialProgressText").textContent = `Passo ${tutorialStepIndex + 1} de ${steps.length}`;
    document.querySelector("#tutorialProgressBar").style.width = `${((tutorialStepIndex + 1) / steps.length) * 100}%`;
    document.querySelector("#tutorialStepIcon").textContent = step.icon;
    document.querySelector("#tutorialStepLabel").textContent = step.label;
    document.querySelector("#tutorialTitle").textContent = step.title;
    document.querySelector("#tutorialDescription").textContent = step.description;
    document.querySelector("#tutorialLocationText").textContent = step.location;
    document.querySelector("#tutorialExampleText").textContent = step.example;
    document.querySelector("#tutorialPoints").replaceChildren(...step.points.map((point) => {
      const item = document.createElement("li");
      item.textContent = point;
      return item;
    }));
    document.querySelector("#tutorialPreviousBtn").disabled = tutorialStepIndex === 0;
    document.querySelector("#tutorialNextBtn").textContent = tutorialStepIndex === steps.length - 1 ? "Concluir tutorial" : "Próximo";
    document.querySelector("#tutorialTryBtn").textContent = step.tryLabel || "Experimentar agora";
    revealStepTarget(step);
  };

  openTutorial = function openGuidedTutorial(options = {}) {
    tutorialPaused = false;
    document.querySelector("#tutorialResumeBtn")?.setAttribute("hidden", "");
    baseOpenTutorial(options);
    if (!document.querySelector("#tutorialModal")?.hidden) renderTutorialStep();
  };

  closeTutorial = async function closeGuidedTutorial(options = {}) {
    tutorialPaused = false;
    document.querySelector("#tutorialResumeBtn")?.setAttribute("hidden", "");
    clearSpotlight();
    return baseCloseTutorial(options);
  };

  function pauseTutorial() {
    const modal = document.querySelector("#tutorialModal");
    const resume = document.querySelector("#tutorialResumeBtn");
    const steps = profileSteps();
    const step = effectiveStep(steps[tutorialStepIndex] || steps[0]);
    if (!modal || !resume || !step) return;
    tutorialPaused = true;
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    clearSpotlight();
    document.querySelector("#tutorialResumeText").textContent = `Passo ${tutorialStepIndex + 1}: ${step.title}`;
    resume.hidden = false;
    showToast("Tutorial pausado. Experimente a área e continue quando quiser.", "success");
  }

  function resumeTutorial() {
    const modal = document.querySelector("#tutorialModal");
    const resume = document.querySelector("#tutorialResumeBtn");
    if (!modal || !resume) return;
    tutorialPaused = false;
    resume.hidden = true;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    renderTutorialStep();
    setTimeout(() => document.querySelector("#tutorialCloseBtn")?.focus(), 50);
  }

  document.querySelector("#tutorialTryBtn")?.addEventListener("click", pauseTutorial);
  document.querySelector("#tutorialResumeBtn")?.addEventListener("click", resumeTutorial);
  addEventListener("resize", updateSpotlight, { passive: true });
  document.addEventListener("scroll", updateSpotlight, { capture: true, passive: true });
  document.addEventListener("keydown", (event) => {
    const modal = document.querySelector("#tutorialModal");
    if (!modal || modal.hidden) return;
    if (event.key === "ArrowRight") nextTutorialStep();
    if (event.key === "ArrowLeft") previousTutorialStep();
  });

  globalThis.GuidedTutorial = Object.freeze({
    steps: GUIDED_TUTORIAL_STEPS,
    profileSteps,
    pause: pauseTutorial,
    resume: resumeTutorial,
    updateSpotlight,
  });
})();
