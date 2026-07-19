/**
 * Assistente local complementar.
 * Trata comandos determinísticos que não exigem modelo generativo.
 */
const Assistant = (() => {
  const normalize = FinanceCore.normalize;

  function helpText() {
    return [
      "*Como posso ajudar*",
      "• Compra + estoque: “comprei 20 caixas de leite por 400 reais”",
      "• Registrar: “paguei a Eletrokasa”, “recebi R$ 2.500 do cliente João”",
      "• Vendas por quantidade: “vendi 10 picolés a 4 reais cada”",
      "• Preços de produtos: “vendo meus picolés a 4 reais”",
      "• Catálogo: “meus produtos” ou “quanto custa o picolé?”",
      "• Estoque: “tenho 50 picolés em estoque”, “entraram 20 picolés”, “quantos picolés tenho?”",
      "• Reposição: “produtos com estoque baixo” ou “dei baixa em 3 picolés”",
      "• Perdas e consumo: “perdi 5 picolés porque derreteram”, “usei 2 caixas de leite”",
      "• Ficha técnica: “para produzir 10 picolés uso 1 litro de mistura e 10 palitos”",
      "• Produção: “produzi 20 picolés” — desconta os insumos e adiciona o produto final",
      "• Planejamento: “quanto preciso para produzir 100 picolés?”",
      "• Capacidade: “quantos picolés consigo produzir?”",
      "• Custo: “quanto custa produzir 200 picolés?”",
      "• Consultar períodos: “quanto gastei ontem?”, “receitas do mês passado”",
      "• Consultar fornecedor: “quanto paguei para Eletrokasa este mês?”",
      "• Analisar: “como estão minhas finanças?”, “onde posso economizar?”",
      "• Simular: “posso comprar uma máquina de R$ 8.000?”",
      "• Recorrência: “despesa fixa de internet de R$ 300, dia 10”",
      "• Orçamento: “orçamento de R$ 1.500 para marketing”",
      "• Correções: “na verdade foram 12 caixas” ou “não foi ontem, foi sexta”",
      "• Reversão segura: “desfazer última ação”",
      "• Memória local: “o que você aprendeu?” ou “aprenda que despesas para Eletrokasa são material elétrico”",
      "• Ideias: “gere ideias de melhoria” ou “como posso melhorar?”",
      "• Controle: “pare de aprender”, “ative o aprendizado” ou “apague a memória”",
      "",
      "Os cálculos, registros, aprendizado, catálogo, estoque e produção são processados no próprio aparelho, sem depender de internet.",
    ].join("\n");
  }

  function greeting(state) {
    const hour = new Date().getHours();
    const period = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
    const name = state.profile?.name ? `, ${state.profile.name}` : "";
    return `${period}${name}! Pode falar comigo do seu jeito. Eu ajudo com finanças, estoque e produção, perguntando só o que estiver faltando. O que aconteceu?`;
  }

  async function handle(text, state) {
    const message = String(text || "").trim();
    const normalized = normalize(message);
    if (!message) return { handled: true, text: "Escreva uma movimentação ou pergunta financeira." };

    if (/^(ajuda|help|comandos|o que voce faz|o que você faz)$/.test(normalized)) {
      return { handled: true, text: helpText() };
    }
    if (/^(oi|ola|olá|bom dia|boa tarde|boa noite|e ai|e aí)$/.test(normalized)) {
      return { handled: true, text: greeting(state), quickReplies: ["Ver resumo", "Registrar despesa", "Registrar receita"] };
    }

    const nameMatch = message.match(/(?:meu nome [ée]|me chamo|pode me chamar de)\s+([\p{L}][\p{L}\s'-]{1,50})/iu);
    if (nameMatch) {
      const name = nameMatch[1].trim().split(/\s+/).slice(0, 2).join(" ");
      await Store.setName(state, FinanceCore.titleCase(name));
      return { handled: true, text: `Prazer, ${FinanceCore.titleCase(name)}. Vou usar seu nome nas próximas conversas.` };
    }

    if (/(quem e voce|quem é você|qual seu nome|o que voce e|o que você é)/i.test(normalized)) {
      return { handled: true, text: "Sou o Agente IA do Vértice, disponível nos perfis Pro e Gestão. Organizo registros e explico indicadores do trabalho ou da empresa. Análises fiscais e contábeis formais devem ser validadas por profissional habilitado." };
    }

    const budgetMatch = message.match(/or[çc]amento\s+(?:de\s+)?(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s+(?:para|em|de)\s+(.+)/i);
    if (budgetMatch) {
      const amount = FinanceCore.parseAmount(budgetMatch[1]);
      const category = FinanceCore.resolveCategory(budgetMatch[2], "expense", state.customCategories);
      if (!amount || amount <= 0) return { handled: true, text: "Informe um valor válido para o orçamento." };
      await Store.setBudget(state, category, amount);
      return { handled: true, text: `Orçamento mensal de *${FinanceCore.labelFor(category, state.customCategories)}* definido em *${FinanceCore.fmtBRL(amount)}*.` };
    }

    const removeBudget = message.match(/remover\s+or[çc]amento\s+(?:de\s+)?(.+)/i);
    if (removeBudget) {
      const category = FinanceCore.resolveCategory(removeBudget[1], "expense", state.customCategories);
      if (!(category in state.budgets)) return { handled: true, text: "Não encontrei um orçamento nessa categoria." };
      await Store.removeBudget(state, category);
      return { handled: true, text: `Orçamento de *${FinanceCore.labelFor(category, state.customCategories)}* removido.` };
    }

    if (/(meus orcamentos|meus orçamentos|listar orcamentos|listar orçamentos)/i.test(normalized)) {
      const entries = Object.entries(state.budgets || {});
      if (!entries.length) return { handled: true, text: "Nenhum orçamento mensal foi definido." };
      return { handled: true, text: ["*Orçamentos mensais*", ...entries.map(([category, amount]) => `• ${FinanceCore.labelFor(category, state.customCategories)}: ${FinanceCore.fmtBRL(amount)}`)].join("\n") };
    }

    const recurringExpense = message.match(/gasto\s+fixo\s+(?:de\s+)?(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s+(?:com|em|de)\s+(.+)/i);
    const recurringIncome = message.match(/(?:receita|recebimento)\s+fix[oa]\s+(?:de\s+)?(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s+(?:de|com)\s+(.+)/i);
    if (recurringExpense || recurringIncome) {
      const match = recurringExpense || recurringIncome;
      const type = recurringIncome ? "income" : "expense";
      const amount = FinanceCore.parseAmount(match[1]);
      const description = FinanceCore.titleCase(match[2].trim());
      const category = FinanceCore.resolveCategory(description, type, state.customCategories);
      if (!amount || amount <= 0) return { handled: true, text: "Informe um valor válido para a recorrência." };
      await Store.addRecurring(state, { type, amount, category, description });
      return { handled: true, text: `${type === "income" ? "Receita" : "Despesa"} recorrente criada: *${description}* — *${FinanceCore.fmtBRL(amount)}* por mês.` };
    }

    if (/(recorrencias|recorrências|gastos fixos|receitas fixas)/i.test(normalized)) {
      if (!state.recurring.length) return { handled: true, text: "Nenhuma recorrência foi configurada." };
      return { handled: true, text: ["*Recorrências*", ...state.recurring.map((entry) => `• ${entry.description}: ${FinanceCore.fmtBRL(entry.amount)} (${entry.type === "income" ? "receita" : "despesa"})`)].join("\n") };
    }

    if (/(desfazer|apagar a ultima|apagar a última)/i.test(normalized)) {
      const removed = await Store.removeLast(state);
      return { handled: true, text: removed ? `Lançamento removido: *${removed.description}* — ${FinanceCore.fmtBRL(removed.amount)}.` : "Não há lançamentos para desfazer." };
    }

    if (/(dicas|insights|alertas|onde posso economizar|analisar financas|analisar finanças)/i.test(normalized)) {
      return { handled: true, text: Advisor.formatMessage(Advisor.generateInsights(state), { intro: "*Diagnóstico atual*" }) };
    }

    if (/(limpar tudo|apagar tudo|zerar dados|resetar dados)/i.test(normalized)) {
      return { handled: true, needsConfirm: "clear", text: "Esta ação apagará lançamentos, estoque, orçamentos e o histórico. Confirma?" };
    }

    return { handled: false, fallback: "Não consegui interpretar com segurança. Tente informar o tipo, valor e descrição, ou peça “ajuda”. Para produção, use “produzi 20 picolés” ou “criar ficha técnica de picolé”." };
  }

  async function postDueRecurring(state) {
    const now = new Date();
    const today = FinanceCore.dateInputValue(now);
    const currentMonth = FinanceCore.monthKey(now);
    const created = [];
    for (const recurring of state.recurring || []) {
      let postingDate = null;
      if (recurring.frequency === "weekly") {
        const explicitWeekday = Number(recurring.dueWeekday);
        const weekday = Number.isInteger(explicitWeekday) && explicitWeekday >= 0 && explicitWeekday <= 6
          ? explicitWeekday
          : new Date(recurring.createdAt || now).getDay();
        if (now.getDay() !== weekday) continue;
        if (recurring.lastPostedDate === today) continue;
        const last = recurring.lastPostedDate ? new Date(`${recurring.lastPostedDate}T12:00:00`) : null;
        if (last && (now - last) < 6 * 86400000) continue;
        postingDate = new Date(`${today}T12:00:00`);
      } else {
        if (recurring.lastPostedMonth === currentMonth) continue;
        const dueDay = Math.min(31, Math.max(1, Number(recurring.dueDay) || 1));
        if (now.getDate() < dueDay) continue;
        const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        postingDate = new Date(now.getFullYear(), now.getMonth(), Math.min(dueDay, lastDay), 12, 0, 0, 0);
      }
      const postingKey = FinanceCore.dateInputValue(postingDate);
      const duplicate = (state.transactions || []).some((item) => item.recurringId === recurring.id && FinanceCore.dateInputValue(item.date) === postingKey);
      if (duplicate) continue;
      const transaction = await Store.addTransaction(state, {
        type: recurring.type, amount: recurring.amount, category: recurring.category,
        description: recurring.description, party: recurring.party || "", paymentMethod: recurring.paymentMethod || "",
        date: postingDate.toISOString(), source: "recurring", recurringId: recurring.id,
      });
      recurring.lastPostedDate = postingKey;
      if (recurring.frequency !== "weekly") recurring.lastPostedMonth = currentMonth;
      created.push(transaction);
    }
    if (created.length) await Store.save(state);
    return created;
  }

  return { handle, helpText, postDueRecurring };
})();
