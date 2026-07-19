/**
 * Camada de diagnóstico gerencial. Usa apenas cálculos determinísticos do
 * FinanceCore; nenhum valor é produzido por IA generativa.
 */
const Advisor = {
  healthScore(state) {
    return FinanceCore.healthScore(state);
  },

  generateInsights(state) {
    return FinanceCore.insights(state);
  },

  proactiveAlerts(state) {
    return FinanceCore.insights(state).filter((item) => ["danger", "warning"].includes(item.type));
  },

  formatMessage(items, options = {}) {
    const list = Array.isArray(items) ? items : [];
    if (!list.length) return "Não encontrei alertas importantes neste momento.";
    const intro = options.intro || "Análise gerencial:";
    const limit = Number(options.limit) || list.length;
    return [intro, "", ...list.slice(0, limit).map((item) => `• *${item.title}*: ${item.text}`)].join("\n");
  },

  managementStatement(state) {
    const statement = FinanceCore.managementStatement(state);
    return [
      "*DRE gerencial simplificada — mês atual*",
      `Receita: ${FinanceCore.fmtBRL(statement.revenue)}`,
      `Custos variáveis estimados: ${FinanceCore.fmtBRL(statement.variableCosts)}`,
      `Despesas operacionais: ${FinanceCore.fmtBRL(statement.operatingExpenses)}`,
      `Impostos e taxas: ${FinanceCore.fmtBRL(statement.taxes)}`,
      `Despesas totais: ${FinanceCore.fmtBRL(statement.totalExpenses)}`,
      `Resultado gerencial: ${FinanceCore.fmtBRL(statement.result)}`,
      `Margem gerencial: ${FinanceCore.fmtPct(statement.margin)}`,
      "",
      "A classificação é gerencial e depende das categorias registradas. Valide demonstrações contábeis oficiais com o contador responsável.",
    ].join("\n");
  },

  simulatePurchase(state, amount) {
    const simulation = FinanceCore.simulatePurchase(state, amount);
    if (!simulation.amount) return "Informe o valor da compra ou investimento que deseja simular.";
    const lines = [
      "*Simulação de compra ou investimento*",
      `Valor analisado: ${FinanceCore.fmtBRL(simulation.amount)}`,
      `Saldo estimado atual: ${FinanceCore.fmtBRL(simulation.currentBalance)}`,
      `Saldo após a compra: ${FinanceCore.fmtBRL(simulation.projectedBalance)}`,
    ];
    if (simulation.averageResult != null) {
      lines.push(`Resultado médio mensal: ${FinanceCore.fmtBRL(simulation.averageResult)}`);
      if (simulation.monthsOfResult != null) lines.push(`Equivalência: ${simulation.monthsOfResult.toFixed(1).replace(".", ",")} mês(es) do resultado médio.`);
    }
    lines.push(simulation.viable
      ? "O caixa comporta a saída pelos dados registrados, mas preserve uma reserva para despesas recorrentes."
      : "A saída deixaria o saldo estimado negativo. Considere parcelamento, adiamento ou reforço de caixa.");
    lines.push("Esta é uma simulação gerencial, sem análise de financiamento, tributos ou retorno do investimento.");
    return lines.join("\n");
  },

  simulateHiring(state, amount) {
    const simulation = FinanceCore.simulateHiring(state, amount);
    if (!simulation.monthlyCost) return "Informe o custo mensal total estimado da contratação.";
    if (simulation.averageResult == null) return "Ainda não há histórico mensal suficiente para simular a contratação com segurança.";
    return [
      "*Simulação gerencial de contratação*",
      `Custo mensal informado: ${FinanceCore.fmtBRL(simulation.monthlyCost)}`,
      `Resultado médio mensal: ${FinanceCore.fmtBRL(simulation.averageResult)}`,
      `Resultado projetado após a contratação: ${FinanceCore.fmtBRL(simulation.projectedResult)}`,
      `Comprometimento do resultado: ${FinanceCore.fmtPct(simulation.commitment)}`,
      simulation.viable
        ? "O custo cabe no resultado médio observado, embora reduza a margem de segurança."
        : "Pelos dados registrados, o novo custo tornaria o resultado médio negativo.",
      "A simulação não inclui encargos, benefícios, férias, 13º ou efeitos tributários. Confirme o custo total com profissional habilitado.",
    ].join("\n");
  },
};
