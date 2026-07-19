/**
 * Vértice — Agente conversacional local.
 * Expande o agente existente com compras integradas, perdas, consumo,
 * capacidade produtiva, reversões e diálogos progressivos.
 */
(() => {
  const baseHandle = FinancialAgent.handle.bind(FinancialAgent);
  const normalize = LocalIntelligence.smartNormalize;
  const yes = (text) => /^(sim|s|confirmo|confirmar|pode|pode salvar|pode registrar|registre|ok|certo|isso|isso mesmo|salvar|quero|manda ver|fechado)(?:\s+.*)?$/i.test(normalize(text));
  const no = (text) => /^(nao|n|cancelar|cancela|pare|desistir|voltar|nao quero|deixa para la)(?:\s+.*)?$/i.test(normalize(text));

  function enrichSession(session = {}) {
    const history = Array.isArray(session.history) ? session.history.slice(-8) : [];
    return {
      conversationId: session.conversationId || (globalThis.crypto?.randomUUID?.() || `conversation_${Date.now()}`),
      activeIntent: session.activeIntent || session.intent || null,
      missingFields: Array.isArray(session.missingFields) ? session.missingFields : [],
      awaitingConfirmation: Boolean(session.awaitingConfirmation || session.awaiting === "confirmation"),
      history,
      ...session,
    };
  }

  async function saveSession(state, session) {
    await Store.setAgentSession(state, session ? enrichSession(session) : null);
  }

  function addHistory(session, role, text) {
    const history = [...(session.history || []), { role, text: String(text).slice(0, 500), at: new Date().toISOString() }].slice(-8);
    return { ...session, history };
  }

  function quantityText(quantity, unit) {
    return FinanceCore.formatQuantity(Number(quantity || 0), unit || "unidade");
  }

  function findProduct(state, raw) {
    return Store.findProduct(state, raw) || LocalIntelligence.resolveProduct(state, raw);
  }

  function purchaseMissing(pending) {
    if (!pending.product) return "product";
    if (!pending.quantity) return "quantity";
    if (!pending.totalAmount) return "amount";
    if (!pending.paymentStatus) return "payment";
    return "confirmation";
  }

  function purchaseConfirmation(pending, state) {
    const product = findProduct(state, pending.product);
    const unit = product?.unit || pending.unit || "unidade";
    const unitCost = pending.quantity ? pending.totalAmount / pending.quantity : 0;
    return [
      "*Confira a compra*",
      `Produto: *${pending.product}*`,
      `Entrada no estoque: *${quantityText(pending.quantity, unit)}*`,
      `Valor total: *${FinanceCore.fmtBRL(pending.totalAmount)}*`,
      `Custo aproximado por ${FinanceCore.unitLabel(unit).toLowerCase()}: *${FinanceCore.fmtBRL(unitCost)}*`,
      pending.party ? `Fornecedor: *${pending.party}*` : null,
      `Pagamento: *${pending.paymentStatus === "pending" ? "a prazo · conta a pagar" : "pago"}*`,
      `Data: *${FinanceCore.displayDate(pending.date)}*`,
      "",
      "Vou registrar a despesa e atualizar o estoque na mesma operação. Confirmar?",
    ].filter(Boolean).join("\n");
  }

  async function beginPurchase(state, raw = {}) {
    const pending = {
      product: String(raw.product || "").trim().slice(0, 100),
      productId: raw.productId || null,
      quantity: Math.max(0, Number(raw.quantity) || 0) || null,
      unit: FinanceCore.normalizeUnit(raw.unit || "unidade"),
      totalAmount: Math.max(0, Number(raw.totalAmount || raw.amount) || 0) || null,
      party: String(raw.party || "").trim().slice(0, 120),
      paymentStatus: ["paid", "pending"].includes(raw.paymentStatus) ? raw.paymentStatus : null,
      paymentMethod: String(raw.paymentMethod || "").trim().slice(0, 60),
      date: raw.date || new Date().toISOString(),
      actionId: raw.actionId || LocalActionEngine.actionId("purchase"),
    };
    const known = pending.product ? findProduct(state, pending.product) : null;
    if (known) {
      pending.product = known.name;
      pending.productId = known.id;
      pending.unit = known.unit;
    }
    const awaiting = purchaseMissing(pending);
    await saveSession(state, { intent: "PRO_PURCHASE", activeIntent: "PURCHASE_WITH_STOCK", awaiting, pending, missingFields: awaiting === "confirmation" ? [] : [awaiting], awaitingConfirmation: awaiting === "confirmation" });
    if (awaiting === "product") return { handled: true, text: "Qual produto ou insumo você comprou?", quickReplies: ["Cancelar"] };
    if (awaiting === "quantity") return { handled: true, text: `Quantas unidades, caixas, quilos ou litros de *${pending.product}* foram comprados?`, quickReplies: ["Cancelar"] };
    if (awaiting === "amount") return { handled: true, text: `Qual foi o valor total da compra de *${pending.product}*?`, quickReplies: ["Cancelar"] };
    if (awaiting === "payment") return { handled: true, text: "Essa compra já foi paga ou ficou para pagar?", quickReplies: ["Já paguei", "A prazo", "Cancelar"] };
    return { handled: true, text: purchaseConfirmation(pending, state), quickReplies: ["Confirmar", "Editar", "Cancelar"] };
  }

  async function continuePurchase(text, state, session) {
    const pending = { ...session.pending };
    const value = normalize(text);
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Compra cancelada. Nenhum dado foi alterado." }; }
    if (session.awaiting === "product") {
      pending.product = FinanceCore.titleCase(String(text).trim());
      return beginPurchase(state, pending);
    }
    if (session.awaiting === "quantity") {
      const parsed = LocalIntelligence.extractQuantityUnitProduct(text, state);
      const quantity = parsed.quantity ?? FinanceCore.parseAmount(text) ?? LocalIntelligence.parseNumberWordsBR(text);
      if (!quantity || quantity <= 0) return { handled: true, text: "Informe uma quantidade válida. Exemplo: 20 caixas ou 5 kg.", quickReplies: ["Cancelar"] };
      pending.quantity = quantity;
      if (parsed.unit) pending.unit = parsed.unit;
      return beginPurchase(state, pending);
    }
    if (session.awaiting === "amount") {
      const amount = LocalIntelligence.extractMoney(text);
      if (!amount || amount <= 0) return { handled: true, text: "Qual foi o valor total? Exemplo: R$ 400,00.", quickReplies: ["Cancelar"] };
      pending.totalAmount = amount;
      return beginPurchase(state, pending);
    }
    if (session.awaiting === "payment") {
      if (/prazo|pagar|fiado|boleto|depois/.test(value)) pending.paymentStatus = "pending";
      else if (/paguei|pago|vista|pix|dinheiro|debito/.test(value)) pending.paymentStatus = "paid";
      else return { handled: true, text: "Responda se já foi pago ou se ficou a prazo.", quickReplies: ["Já paguei", "A prazo", "Cancelar"] };
      return beginPurchase(state, pending);
    }
    if (session.awaiting === "edit") {
      if (/produto/.test(value)) { await saveSession(state, { ...session, awaiting: "product", pending }); return { handled: true, text: "Qual é o produto correto?" }; }
      if (/quant/.test(value)) { await saveSession(state, { ...session, awaiting: "quantity", pending }); return { handled: true, text: "Qual é a quantidade correta?" }; }
      if (/valor/.test(value)) { await saveSession(state, { ...session, awaiting: "amount", pending }); return { handled: true, text: "Qual é o valor correto?" }; }
      if (/pagamento|prazo/.test(value)) { await saveSession(state, { ...session, awaiting: "payment", pending }); return { handled: true, text: "Foi pago ou ficou a prazo?", quickReplies: ["Já paguei", "A prazo"] }; }
      return { handled: true, text: "O que deseja alterar?", quickReplies: ["Produto", "Quantidade", "Valor", "Pagamento", "Cancelar"] };
    }
    if (session.awaiting === "confirmation") {
      if (/editar|alterar/.test(value)) { await saveSession(state, { ...session, awaiting: "edit", pending, awaitingConfirmation: false }); return { handled: true, text: "O que deseja alterar?", quickReplies: ["Produto", "Quantidade", "Valor", "Pagamento", "Cancelar"] }; }
      if (!yes(text)) return { handled: true, text: "Confirme, edite ou cancele a compra.", quickReplies: ["Confirmar", "Editar", "Cancelar"] };
      try {
        const result = await LocalActionEngine.registerPurchaseWithStock(state, pending);
        await saveSession(state, null);
        return {
          handled: true,
          text: result.duplicate
            ? "Essa compra já havia sido registrada. Não criei uma duplicidade."
            : `Compra registrada. O estoque de *${result.product.name}* agora é *${quantityText(result.product.stockQuantity, result.product.unit)}*. Custo médio atualizado para *${FinanceCore.fmtBRL(result.product.costPrice)}*.`,
          quickReplies: ["Ver estoque", "Registrar produção", "Nova compra"],
          completedAction: true,
          actionResult: { kind: "purchase", productId: result.product?.id, transactionId: result.transaction?.id },
        };
      } catch (error) {
        if (error.message === "UNIT_MISMATCH") return { handled: true, text: `A unidade informada não combina com o cadastro de *${error.product || pending.product}*. Ajuste a unidade do produto antes de continuar.` };
        throw error;
      }
    }
    return beginPurchase(state, pending);
  }

  function stockReasonMissing(pending) {
    if (!pending.product) return "product";
    if (!pending.quantity) return "quantity";
    if (pending.kind === "loss" && (!pending.reason || pending.reason === "perda")) return "reason";
    return "confirmation";
  }

  function stockReasonConfirmation(pending, state) {
    const product = findProduct(state, pending.product);
    const available = Number(product?.stockQuantity || 0);
    const label = pending.kind === "loss" ? "perda" : "consumo";
    const usedInRecipe = Boolean(product && (state.recipes || []).some((recipe) => recipe.active !== false && (recipe.ingredients || []).some((ingredient) => ingredient.productId === product.id)));
    const warning = pending.reason === "consumo de produção" && usedInRecipe
      ? "\n\n_Atenção: esse insumo já aparece em uma ficha técnica. Se a produção também for registrada pelo módulo Produção, ele pode ser descontado novamente._"
      : "";
    return [
      `*Confirme ${pending.kind === "loss" ? "a perda" : "o consumo"}*`,
      `Produto: *${product?.name || pending.product}*`,
      `Quantidade: *${quantityText(pending.quantity, product?.unit || pending.unit)}*`,
      `Motivo: *${pending.reason || label}*`,
      `Saldo atual: *${quantityText(available, product?.unit || pending.unit)}*`,
      `Saldo depois: *${quantityText(Math.max(0, available - pending.quantity), product?.unit || pending.unit)}*`,
      warning,
      "",
      "Deseja registrar?",
    ].filter(Boolean).join("\n");
  }

  async function beginStockReason(state, kind, raw = {}) {
    const pending = {
      kind,
      product: String(raw.product || "").trim().slice(0, 100),
      productId: raw.productId || null,
      quantity: Math.max(0, Number(raw.quantity) || 0) || null,
      unit: FinanceCore.normalizeUnit(raw.unit || "unidade"),
      reason: String(raw.reason || (kind === "loss" ? "" : "consumo interno")).trim().slice(0, 80),
      date: raw.date || new Date().toISOString(),
      actionId: raw.actionId || LocalActionEngine.actionId(kind),
    };
    const product = pending.product ? findProduct(state, pending.product) : null;
    if (product) { pending.product = product.name; pending.productId = product.id; pending.unit = product.unit; }
    const awaiting = stockReasonMissing(pending);
    await saveSession(state, { intent: "PRO_STOCK_REASON", activeIntent: kind === "loss" ? "REGISTER_LOSS" : "REGISTER_INTERNAL_CONSUMPTION", awaiting, pending, missingFields: awaiting === "confirmation" ? [] : [awaiting], awaitingConfirmation: awaiting === "confirmation" });
    if (awaiting === "product") return { handled: true, text: kind === "loss" ? "Qual produto foi perdido?" : "Qual produto ou insumo foi usado?", quickReplies: ["Cancelar"] };
    if (awaiting === "quantity") return { handled: true, text: `Qual foi a quantidade de *${pending.product}*?`, quickReplies: ["Cancelar"] };
    if (awaiting === "reason") return { handled: true, text: "Qual foi o motivo da perda?", quickReplies: ["Derretimento", "Vencimento", "Avaria", "Outro", "Cancelar"] };
    const productNow = findProduct(state, pending.product);
    if (!productNow) { await saveSession(state, null); return { handled: true, text: `Não encontrei *${pending.product}* no estoque. Cadastre o produto antes de registrar a saída.`, quickReplies: ["Abrir estoque"] }; }
    if (pending.quantity > Number(productNow.stockQuantity || 0)) {
      await saveSession(state, null);
      return { handled: true, text: `Você tem apenas *${quantityText(productNow.stockQuantity, productNow.unit)}* de *${productNow.name}*. Deseja ajustar o estoque?`, quickReplies: ["Ajustar estoque", "Cancelar"] };
    }
    return { handled: true, text: stockReasonConfirmation(pending, state), quickReplies: ["Confirmar", "Editar", "Cancelar"] };
  }

  async function continueStockReason(text, state, session) {
    const pending = { ...session.pending };
    const value = normalize(text);
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Operação cancelada. O estoque não foi alterado." }; }
    if (session.awaiting === "product") { pending.product = FinanceCore.titleCase(String(text).trim()); return beginStockReason(state, pending.kind, pending); }
    if (session.awaiting === "quantity") {
      const parsed = LocalIntelligence.extractQuantityUnitProduct(text, state);
      pending.quantity = parsed.quantity ?? FinanceCore.parseAmount(text) ?? LocalIntelligence.parseNumberWordsBR(text);
      if (!pending.quantity) return { handled: true, text: "Informe uma quantidade válida.", quickReplies: ["Cancelar"] };
      if (parsed.unit) pending.unit = parsed.unit;
      return beginStockReason(state, pending.kind, pending);
    }
    if (session.awaiting === "reason") {
      pending.reason = LocalIntelligence.reasonFromText(text) || String(text).trim();
      return beginStockReason(state, pending.kind, pending);
    }
    if (session.awaiting === "edit") {
      if (/produto/.test(value)) { await saveSession(state, { ...session, awaiting: "product", pending }); return { handled: true, text: "Qual é o produto correto?" }; }
      if (/quant/.test(value)) { await saveSession(state, { ...session, awaiting: "quantity", pending }); return { handled: true, text: "Qual é a quantidade correta?" }; }
      if (/motivo/.test(value)) { await saveSession(state, { ...session, awaiting: "reason", pending }); return { handled: true, text: "Qual é o motivo correto?" }; }
      return { handled: true, text: "O que deseja alterar?", quickReplies: ["Produto", "Quantidade", "Motivo", "Cancelar"] };
    }
    if (session.awaiting === "confirmation") {
      if (/editar|alterar/.test(value)) { await saveSession(state, { ...session, awaiting: "edit", pending }); return { handled: true, text: "O que deseja alterar?", quickReplies: ["Produto", "Quantidade", "Motivo", "Cancelar"] }; }
      if (!yes(text)) return { handled: true, text: "Confirme, edite ou cancele.", quickReplies: ["Confirmar", "Editar", "Cancelar"] };
      try {
        const result = await LocalActionEngine.registerStockReason(state, pending);
        await saveSession(state, null);
        return { handled: true, text: `${pending.kind === "loss" ? "Perda registrada" : "Consumo registrado"}. Restam *${quantityText(result.product.stockQuantity, result.product.unit)}* de *${result.product.name}*.`, quickReplies: ["Ver estoque", "Desfazer última ação"], completedAction: true, actionResult: { kind: pending.kind, productId: result.product?.id, movementId: result.movement?.id } };
      } catch (error) {
        if (error.message === "INSUFFICIENT_STOCK") return { handled: true, text: `Estoque insuficiente. Disponível: *${quantityText(error.available, findProduct(state, pending.product)?.unit)}*.` };
        throw error;
      }
    }
    return beginStockReason(state, pending.kind, pending);
  }

  async function beginPendingTransaction(state, type, raw = {}) {
    const pending = {
      type,
      amount: Math.max(0, Number(raw.amount) || 0) || null,
      description: String(raw.description || raw.party || "").trim().slice(0, 160),
      party: String(raw.party || "").trim().slice(0, 120),
      category: raw.category || (type === "income" ? "vendas" : "fornecedores"),
      date: raw.date || new Date().toISOString(),
      status: "pending",
      actionId: raw.actionId || LocalActionEngine.actionId(type === "income" ? "receivable" : "payable"),
    };
    const awaiting = !pending.amount ? "amount" : !pending.description ? "description" : "confirmation";
    await saveSession(state, { intent: "PRO_PENDING_TRANSACTION", activeIntent: type === "income" ? "CREATE_RECEIVABLE" : "CREATE_PAYABLE", awaiting, pending });
    if (awaiting === "amount") return { handled: true, text: type === "income" ? "Qual valor você tem para receber?" : "Qual valor ficou para pagar?", quickReplies: ["Cancelar"] };
    if (awaiting === "description") return { handled: true, text: "Qual é a descrição dessa conta?", quickReplies: ["Cancelar"] };
    return { handled: true, text: [`*Confirme a conta ${type === "income" ? "a receber" : "a pagar"}*`, `Valor: *${FinanceCore.fmtBRL(pending.amount)}*`, `Descrição: *${pending.description}*`, `Data: *${FinanceCore.displayDate(pending.date)}*`, "", "Deseja registrar?"].join("\n"), quickReplies: ["Confirmar", "Cancelar"] };
  }

  async function continuePendingTransaction(text, state, session) {
    const pending = { ...session.pending };
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Operação cancelada." }; }
    if (session.awaiting === "amount") { pending.amount = LocalIntelligence.extractMoney(text); if (!pending.amount) return { handled: true, text: "Informe um valor válido." }; return beginPendingTransaction(state, pending.type, pending); }
    if (session.awaiting === "description") { pending.description = String(text).trim(); return beginPendingTransaction(state, pending.type, pending); }
    if (!yes(text)) return { handled: true, text: "Confirme ou cancele.", quickReplies: ["Confirmar", "Cancelar"] };
    const created = await Store.addTransaction(state, { ...pending, source: "agent", status: "pending" });
    await LocalActionEngine.audit(state, { actionId: pending.actionId, kind: pending.type === "income" ? "receivable" : "payable", label: `${pending.type === "income" ? "Conta a receber" : "Conta a pagar"}: ${pending.description}`, refs: { transactionId: created.id } });
    await saveSession(state, null);
    return { handled: true, text: `${pending.type === "income" ? "Conta a receber" : "Conta a pagar"} registrada: *${pending.description}* — *${FinanceCore.fmtBRL(pending.amount)}*.`, completedAction: true, actionResult: { kind: pending.type === "income" ? "receivable" : "payable", transactionId: created.id } };
  }

  async function beginAmbiguous(state, entities = {}) {
    const pending = { product: entities.product || "", amount: entities.amount || null, original: entities.original || "" };
    await saveSession(state, { intent: "PRO_AMBIGUOUS", activeIntent: "AMBIGUOUS_BUSINESS_EVENT", awaiting: "choice", pending });
    return { handled: true, text: `Entendi *${pending.product || "esse item"}* no valor de *${FinanceCore.fmtBRL(pending.amount)}*. Isso é uma compra para estoque, uma receita, uma despesa ou o preço de venda?`, quickReplies: ["Compra para estoque", "Receita", "Despesa", "Preço de venda", "Cancelar"] };
  }

  async function continueAmbiguous(text, state, session) {
    const value = normalize(text);
    const pending = session.pending || {};
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Tudo bem. Não registrei nada." }; }
    await saveSession(state, null);
    if (/compra|estoque/.test(value)) return beginPurchase(state, { product: pending.product, totalAmount: pending.amount });
    if (/receita|recebi/.test(value)) return baseHandle(`recebi ${pending.amount} reais de ${pending.product}`, state);
    if (/despesa|gasto/.test(value)) return baseHandle(`paguei ${pending.amount} reais de ${pending.product}`, state);
    if (/preco|venda/.test(value)) return baseHandle(`vendo ${pending.product} a ${pending.amount} reais`, state);
    return beginAmbiguous(state, pending);
  }

  function capacityText(state, productName) {
    try {
      const result = LocalActionEngine.productionCapacity(state, productName);
      if (!result.limiting) return `Não consegui calcular a capacidade de *${result.output.name}* porque a ficha não possui insumos.`;
      return [
        `Você consegue produzir até *${quantityText(result.capacity, result.unit)}* de *${result.output.name}*.`,
        `O insumo limitante é *${result.limiting.product.name}*: disponível *${quantityText(result.limiting.available, result.limiting.product.unit)}*.`
      ].join("\n");
    } catch (error) {
      if (error.message === "RECIPE_NOT_FOUND") return `Não encontrei ficha técnica para *${productName || "esse produto"}*. Cadastre a ficha para calcular a capacidade.`;
      return "Não consegui calcular a capacidade produtiva com os dados atuais.";
    }
  }

  function costText(state, productName, quantity) {
    try {
      const result = LocalActionEngine.productionCost(state, productName, quantity);
      const lines = [
        `Para produzir *${quantityText(result.outputQuantity, result.outputUnit)}* de *${result.output.name}*:`,
        ...result.ingredients.map((item) => `• ${quantityText(item.quantity, item.unit)} de ${item.productName} — ${FinanceCore.fmtBRL(item.totalCost)}`),
        `Custo total estimado: *${FinanceCore.fmtBRL(result.totalCost)}*`,
        `Custo por ${FinanceCore.unitLabel(result.outputUnit).toLowerCase()}: *${FinanceCore.fmtBRL(result.unitCost)}*`,
      ];
      if (result.shortages.length) lines.push("", `Falta estoque de: ${result.shortages.map((item) => item.productName).join(", ")}.`);
      return lines.join("\n");
    } catch (error) {
      if (error.message === "RECIPE_NOT_FOUND") return `Não encontrei ficha técnica para *${productName || "esse produto"}*.`;
      return "Não consegui calcular o custo de produção com os dados atuais.";
    }
  }

  function productionLotsText(state) {
    const batches = (state.productionBatches || []).slice(0, 10);
    if (!batches.length) return "Nenhum lote de produção foi registrado.";
    return ["*Últimos lotes produzidos*", ...batches.map((batch) => `• ${FinanceCore.displayDate(batch.date)} · ${quantityText(batch.outputQuantity, batch.outputUnit)} de ${batch.productName} · custo ${FinanceCore.fmtBRL(batch.totalCost)}`)].join("\n");
  }

  function stockValueText(state) {
    const summary = FinanceCore.inventorySummary(state);
    return [`*Valor do estoque*`, `Pelo custo: *${FinanceCore.fmtBRL(summary.costValue)}*`, `Potencial de venda: *${FinanceCore.fmtBRL(summary.retailValue)}*`, `Margem potencial bruta: *${FinanceCore.fmtBRL(summary.potentialMargin)}*`].join("\n");
  }

  function priceSimulationText(state, productName, price) {
    try {
      const simulation = LocalActionEngine.simulatePriceChange(state, productName, price);
      return [
        `Se *${simulation.product.name}* for vendido por *${FinanceCore.fmtBRL(simulation.price)}*:`,
        `Custo cadastrado: *${FinanceCore.fmtBRL(simulation.cost)}*`,
        `Lucro bruto por unidade: *${FinanceCore.fmtBRL(simulation.grossProfit)}*`,
        `Margem bruta estimada: *${FinanceCore.fmtPct(simulation.margin)}*`,
        simulation.grossProfit < 0 ? "⚠️ O preço ficaria abaixo do custo cadastrado." : "Esta é uma simulação gerencial; impostos e taxas de venda podem reduzir a margem.",
      ].join("\n");
    } catch (error) {
      return error.message === "PRODUCT_NOT_FOUND" ? `Não encontrei *${productName || "esse produto"}* no catálogo.` : "Informe um preço válido para a simulação.";
    }
  }

  async function beginUndo(state) {
    const preview = LocalActionEngine.describeUndo(state);
    if (!preview) return { handled: true, text: "Não encontrei uma ação recente que possa ser desfeita." };
    await saveSession(state, { intent: "PRO_UNDO", activeIntent: "UNDO_LAST_OPERATION", awaiting: "confirmation", pending: { description: preview.text } });
    return { handled: true, text: `A última ação reversível é *${preview.text}*. Deseja desfazer? O histórico da reversão será preservado.`, quickReplies: ["Desfazer", "Cancelar"] };
  }

  async function continueUndo(text, state) {
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Reversão cancelada." }; }
    if (!yes(text) && !/desfaz|desfazer/.test(normalize(text))) return { handled: true, text: "Confirme ou cancele a reversão.", quickReplies: ["Desfazer", "Cancelar"] };
    const result = await LocalActionEngine.undoLast(state);
    await saveSession(state, null);
    return { handled: true, text: result ? "A última ação foi desfeita e a reversão ficou registrada." : "Não encontrei uma ação para desfazer." };
  }

  async function applyCorrection(text, state, session) {
    const correction = LocalIntelligence.extractCorrection(text);
    if (!correction || !session?.pending) return null;
    const pending = { ...session.pending };
    if (correction.amount != null) {
      if ("totalAmount" in pending) pending.totalAmount = correction.amount;
      else pending.amount = correction.amount;
    }
    if (correction.quantity != null) {
      if ("outputQuantity" in pending) pending.outputQuantity = correction.quantity;
      else pending.quantity = correction.quantity;
      if (correction.unit) pending.unit = correction.unit;
    }
    if (correction.date) pending.date = correction.date;
    if (correction.product) pending.product = correction.product;
    if (typeof LocalLearningEngine !== "undefined") LocalLearningEngine.recordCorrection(state, {
      label: "Ação pendente corrigida pelo usuário",
      before: session.pending,
      after: pending,
      correction,
    });
    await saveSession(state, { ...session, pending, awaiting: session.awaiting === "confirmation" ? "confirmation" : session.awaiting });
    const changes = [];
    if (correction.amount != null) changes.push(`valor para ${FinanceCore.fmtBRL(correction.amount)}`);
    if (correction.quantity != null) changes.push(`quantidade para ${quantityText(correction.quantity, correction.unit)}`);
    if (correction.date) changes.push(`data para ${FinanceCore.displayDate(correction.date)}`);
    if (correction.product) changes.push(`produto para ${correction.product}`);
    return { handled: true, text: `Atualizei ${changes.join(" e ")}. Continue a operação ou toque em cancelar.`, quickReplies: session.awaiting === "confirmation" ? ["Confirmar", "Editar", "Cancelar"] : ["Cancelar"] };
  }


  async function beginForgetLearning(state, target = "all") {
    await saveSession(state, { intent: "PRO_FORGET_LEARNING", activeIntent: "FORGET_LOCAL_MEMORY", awaiting: "confirmation", pending: { target } });
    const label = target === "all" ? "todos os aprendizados e memórias locais" : `as memórias relacionadas a *${target}*`;
    return { handled: true, text: `Deseja apagar ${label}? Os lançamentos, produtos, estoque e produção não serão removidos.`, quickReplies: ["Apagar memória", "Cancelar"] };
  }

  async function continueForgetLearning(text, state, session) {
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "A memória foi preservada." }; }
    const value = normalize(text);
    if (!yes(text) && !/apagar memoria|esquecer|pode apagar/.test(value)) return { handled: true, text: "Confirme ou cancele.", quickReplies: ["Apagar memória", "Cancelar"] };
    const result = LocalLearningEngine.forget(state, session.pending?.target || "all");
    await Store.save(state);
    await saveSession(state, null);
    return { handled: true, text: result.removed === "all" ? "Memória e aprendizados locais apagados. Seus dados financeiros e operacionais foram preservados." : result.removed ? `Removi ${result.removed} memória(s) relacionada(s) ao pedido.` : "Não encontrei memória correspondente para apagar." };
  }

  async function handleLearningCommand(message, state) {
    if (typeof LocalLearningEngine === "undefined") return null;
    LocalLearningEngine.ensureState(state);
    const value = normalize(message);

    if (/\b(o que (?:voce )?aprendeu|o que lembra|suas memorias|minha memoria|mostrar aprendizados|ver aprendizados)\b/.test(value)) {
      return { handled: true, text: LocalLearningEngine.learnedSummary(state), quickReplies: ["Gerar ideias de melhoria", "Apagar memória", "Continuar aprendendo"] };
    }
    if (/\b(ideias de melhoria|gerar ideias|como posso melhorar|o que posso melhorar|sugestoes de melhoria|analise oportunidades|melhorias para o negocio)\b/.test(value)) {
      const text = LocalLearningEngine.ideasSummary(state, { force: true });
      await Store.save(state);
      return { handled: true, text, quickReplies: ["O que você aprendeu?", "Como estão minhas finanças?", "Ver estoque baixo"] };
    }
    if (/\b(pare de aprender|desative o aprendizado|nao aprenda mais|desligar aprendizado)\b/.test(value)) {
      LocalLearningEngine.setEnabled(state, false); await Store.save(state);
      return { handled: true, text: "Aprendizado local desativado. Continuarei executando consultas e ações, mas não consolidarei novos padrões até você reativá-lo.", quickReplies: ["Ativar aprendizado"] };
    }
    if (/\b(ative o aprendizado|volte a aprender|continuar aprendendo|ligar aprendizado)\b/.test(value)) {
      LocalLearningEngine.setEnabled(state, true); await Store.save(state);
      return { handled: true, text: "Aprendizado local ativado. Vou observar apenas operações confirmadas e correções feitas por você.", quickReplies: ["O que você aprendeu?", "Gerar ideias de melhoria"] };
    }
    if (/\b(apague|limpe|esqueca)\b.*\b(memoria|aprendizado|aprendizados)\b/.test(value)) return beginForgetLearning(state, "all");
    const forgetSpecific = message.match(/(?:esque[cç]a|apague da mem[oó]ria|n[aã]o lembre mais de)\s+(.+)/iu);
    if (forgetSpecific?.[1]) return beginForgetLearning(state, forgetSpecific[1].trim());

    const teachExpense = message.match(/(?:aprenda que|sempre classifique)\s+(?:pagamentos?|despesas?)\s+(?:para|da|do|de)\s+(.+?)\s+(?:s[aã]o|como|ficam em|devem ser)\s+(?:a categoria\s+|categoria\s+)?(.+)$/iu);
    const teachIncome = message.match(/(?:aprenda que|sempre classifique)\s+(?:receitas?|recebimentos?)\s+(?:de|do|da)\s+(.+?)\s+(?:s[aã]o|como|ficam em|devem ser)\s+(?:a categoria\s+|categoria\s+)?(.+)$/iu);
    const teaching = teachExpense || teachIncome;
    if (teaching) {
      const type = teachIncome ? "income" : "expense";
      const party = teaching[1].trim();
      const rawCategory = teaching[2].trim();
      const resolved = FinanceCore.resolveCategory(rawCategory, type, state.customCategories);
      let category = resolved;
      if (resolved === "outros" && rawCategory && typeof Store.addCustomCategory === "function") {
        const key = normalize(rawCategory).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
        category = await Store.addCustomCategory(state, key, FinanceCore.titleCase(rawCategory), rawCategory.split(/\s+/));
      }
      LocalLearningEngine.teachPartyCategory(state, party, type, category);
      await Store.save(state);
      return { handled: true, text: `Aprendi que ${type === "income" ? "recebimentos de" : "pagamentos para"} *${party}* devem ser sugeridos como *${FinanceCore.labelFor(category, state.customCategories)}*. Vou confirmar antes de registrar quando houver dúvida.`, quickReplies: ["O que você aprendeu?", "Apagar memória"] };
    }
    return null;
  }


  function canonicalMessage(step) {
    const e = step.entities || {};
    const qty = e.quantity ? `${e.quantity} ${e.unit || "unidades"}` : "";
    const amount = e.amount || e.totalAmount || e.unitPrice;
    switch (step.intent) {
      case "CREATE_TRANSACTION": return `${e.type === "income" ? "recebi" : "paguei"} ${amount || ""} ${e.description || e.party || ""}`.trim();
      case "STOCK_ENTRY": return `entraram ${qty} de ${e.product || "produto"}`;
      case "STOCK_EXIT": return `dei baixa em ${qty} de ${e.product || "produto"}`;
      case "ADJUST_STOCK": return `ajuste o estoque de ${e.product || "produto"} para ${e.quantity || ""}`;
      case "CREATE_PRODUCT_SALE": return `vendi ${qty} de ${e.product || "produto"}${e.unitPrice ? ` a ${e.unitPrice} reais` : ""}`;
      case "SET_PRODUCT_PRICE": return `vendo ${e.product || "produto"} a ${e.unitPrice || amount || ""} reais`;
      case "PRODUCE_PRODUCT": return `produzi ${qty} de ${e.product || "produto"}`;
      case "ASK_STOCK": return `quanto tenho de ${e.product || "produto"} no estoque?`;
      case "ASK_BALANCE": return "qual é meu saldo?";
      case "ASK_EXPENSES": return "quanto gastei este mês?";
      case "ASK_REVENUE": return "quanto recebi este mês?";
      case "ASK_PROFIT": return "qual foi meu resultado este mês?";
      case "ASK_FINANCIAL_SUMMARY": return "como estão minhas finanças?";
      case "ASK_PRODUCTION_CAPACITY": return `quantos ${e.product || "produtos"} consigo produzir?`;
      case "ASK_PRODUCTION_COST": return `quanto custa produzir ${e.quantity || ""} ${e.product || "produtos"}?`;
      case "ASK_STOCK_VALUE": return "quanto vale meu estoque?";
      case "IDENTIFY_RISK": return "quais são os riscos e prioridades?";
      case "IDENTIFY_ANOMALY": return "há lançamentos duplicados?";
      case "ASK_DRE": return "mostrar DRE";
      case "ASK_CASH_FLOW": return "mostrar fluxo de caixa";
      default: return step.originalText || "";
    }
  }

  async function dispatchPlannedStep(step, state) {
    const entities = step.entities || {};
    switch (step.intent) {
      case "PURCHASE_WITH_STOCK": return beginPurchase(state, entities);
      case "REGISTER_LOSS": return beginStockReason(state, "loss", entities);
      case "REGISTER_INTERNAL_CONSUMPTION": return beginStockReason(state, "consumption", entities);
      case "CREATE_PAYABLE": return beginPendingTransaction(state, "expense", entities);
      case "CREATE_RECEIVABLE": return beginPendingTransaction(state, "income", entities);
      case "ASK_TRENDS": return { handled: true, text: LocalTemporalMemory.summary(state), completedAction: true, actionResult: { kind: "query" } };
      case "CREATE_TRANSACTION": return FinancialAgent.beginFromIntent({ intent: "CREATE_TRANSACTION", entities }, state, "local");
      default: return baseHandle(canonicalMessage(step), state);
    }
  }

  async function finishPlan(state, responseText = "") {
    const plan = state.actionPlan;
    if (!plan) return { handled: true, text: responseText || "Plano concluído." };
    plan.status = "completed";
    LocalTemporalMemory.observeAction(state, "ACTION_PLAN_COMPLETED", { planId: plan.id, steps: plan.steps.length });
    state.actionPlan = null;
    await Store.save(state);
    return { handled: true, text: [responseText, "*Plano concluído.* Todas as etapas foram processadas."].filter(Boolean).join("\n\n"), quickReplies: ["Ver resumo", "Meu estoque", "Nova operação"] };
  }

  async function executeCurrentPlanStep(state, previousText = "") {
    const plan = state.actionPlan;
    const step = LocalActionPlanner.current(plan);
    if (!plan || !step) return finishPlan(state, previousText);
    step.status = "running";
    plan.updatedAt = new Date().toISOString();
    await Store.save(state);
    const response = await dispatchPlannedStep(step, state);
    const hasSession = Boolean(state.agentSession);
    if (!hasSession) {
      LocalActionPlanner.mark(plan, "completed", response?.actionResult || { handled: response?.handled });
      LocalActionPlanner.advance(plan);
      if (plan.status === "completed") return finishPlan(state, [previousText, response?.text].filter(Boolean).join("\n\n"));
      return executeCurrentPlanStep(state, [previousText, response?.text, `_${LocalActionPlanner.progressText(plan)}_`].filter(Boolean).join("\n\n"));
    }
    return { ...response, text: [previousText, `_${LocalActionPlanner.progressText(plan)}_`, response?.text].filter(Boolean).join("\n\n") };
  }

  async function beginActionPlan(state, plan) {
    state.actionPlan = plan;
    await Store.save(state);
    await saveSession(state, { intent: "PRO_ACTION_PLAN", activeIntent: "ACTION_PLAN", awaiting: "confirmation", pending: { planId: plan.id } });
    return { handled: true, text: LocalActionPlanner.preview(plan), quickReplies: ["Executar plano", "Editar", "Cancelar"] };
  }

  async function continueActionPlan(text, state) {
    const value = normalize(text);
    if (no(text)) {
      if (state.actionPlan) state.actionPlan.status = "cancelled";
      state.actionPlan = null;
      await saveSession(state, null);
      return { handled: true, text: "Plano cancelado. Nenhum dado foi alterado." };
    }
    if (/editar|alterar/.test(value)) return { handled: true, text: "Certo. Cancele este plano e envie a operação novamente com os dados corrigidos.", quickReplies: ["Cancelar", "Voltar"] };
    if (!yes(text) && !/executar plano|continuar/.test(value)) return { handled: true, text: "Deseja executar, editar ou cancelar o plano?", quickReplies: ["Executar plano", "Editar", "Cancelar"] };
    if (!state.actionPlan) { await saveSession(state, null); return { handled: true, text: "Esse plano não está mais disponível. Envie o pedido novamente." }; }
    state.actionPlan.status = "executing";
    await saveSession(state, null);
    await Store.save(state);
    return executeCurrentPlanStep(state);
  }

  async function continueHypothesis(text, state, session) {
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Tudo bem. Não executei nenhuma operação." }; }
    const result = session.pending?.classification;
    const selected = LocalHypothesisEngine.findByLabel(result, text);
    if (!selected) return { handled: true, text: "Escolha uma das interpretações sugeridas ou cancele.", quickReplies: (session.pending?.labels || []).concat("Cancelar") };
    await saveSession(state, null);
    return dispatchPlannedStep({ ...selected, originalText: session.pending?.originalText || "" }, state);
  }

  async function finalizePlanContinuation(state, response, message) {
    const plan = state.actionPlan;
    if (!plan || plan.status !== "executing") return response;
    if (state.agentSession) return response;
    const cancelled = /cancelad|não foi alterado|nao foi alterado|não registrei|nao registrei/i.test(response?.text || "") || no(message);
    if (cancelled) {
      const step = LocalActionPlanner.current(plan);
      if (step) step.status = "cancelled";
      plan.status = "cancelled";
      state.actionPlan = null;
      await Store.save(state);
      return { ...response, text: `${response.text}\n\nO restante do plano também foi cancelado.` };
    }
    if (response?.completedAction || /registrad|salv|atualizad|produç|produc|removid|desfeit/i.test(response?.text || "")) {
      LocalActionPlanner.mark(plan, "completed", response?.actionResult || {});
      LocalActionPlanner.advance(plan);
      if (plan.status === "completed") return finishPlan(state, response.text);
      return executeCurrentPlanStep(state, response.text);
    }
    return response;
  }

  async function continueProSession(text, state, session) {
    if (session.intent === "PRO_ACTION_PLAN") return continueActionPlan(text, state, session);
    if (session.intent === "PRO_HYPOTHESIS") return continueHypothesis(text, state, session);
    const correction = await applyCorrection(text, state, session);
    if (correction) return correction;
    if (session.intent === "PRO_PURCHASE") return continuePurchase(text, state, session);
    if (session.intent === "PRO_STOCK_REASON") return continueStockReason(text, state, session);
    if (session.intent === "PRO_PENDING_TRANSACTION") return continuePendingTransaction(text, state, session);
    if (session.intent === "PRO_AMBIGUOUS") return continueAmbiguous(text, state, session);
    if (session.intent === "PRO_UNDO") return continueUndo(text, state);
    if (session.intent === "PRO_FORGET_LEARNING") return continueForgetLearning(text, state, session);
    if (session.intent === "PRO_CAPACITY") {
      if (no(text)) { await saveSession(state, null); return { handled: true, text: "Consulta cancelada." }; }
      await saveSession(state, null);
      return { handled: true, text: capacityText(state, text) };
    }
    if (session.intent === "PRO_COST") {
      if (no(text)) { await saveSession(state, null); return { handled: true, text: "Consulta cancelada." }; }
      const pending = { ...session.pending };
      if (!pending.product) { pending.product = String(text).trim(); await saveSession(state, { ...session, pending, awaiting: "quantity" }); return { handled: true, text: `Quantas unidades de *${pending.product}* deseja calcular?` }; }
      const quantity = LocalIntelligence.extractQuantityUnitProduct(text, state).quantity ?? FinanceCore.parseAmount(text) ?? LocalIntelligence.parseNumberWordsBR(text);
      if (!quantity) return { handled: true, text: "Informe a quantidade que deseja produzir." };
      await saveSession(state, null);
      return { handled: true, text: costText(state, pending.product, quantity) };
    }
    return null;
  }

  FinancialAgent.handle = async function enhancedHandle(text, state) {
    LocalActionEngine.ensureState(state);
    LocalTemporalMemory.ensureState(state);
    const message = String(text || "").trim();
    let session = state.agentSession;
    if (session?.updatedAt && Date.now() - new Date(session.updatedAt).getTime() > 24 * 60 * 60 * 1000) {
      await saveSession(state, null);
      session = null;
    }

    if (session?.intent?.startsWith("PRO_")) {
      const response = await continueProSession(message, state, session);
      if (response) return finalizePlanContinuation(state, response, message);
    }
    if (!session) {
      const learningResponse = await handleLearningCommand(message, state);
      if (learningResponse) return learningResponse;
    }
    if (session) {
      const correction = await applyCorrection(message, state, session);
      if (correction) return correction;
      const response = await baseHandle(message, state);
      return finalizePlanContinuation(state, response, message);
    }

    const normalizedMessage = normalize(message);
    if (/\b(o que mudou|tendencias?|evolucao|como evoluiu|compare os periodos|comparar periodos)\b/.test(normalizedMessage)) {
      return { handled: true, text: LocalTemporalMemory.summary(state), quickReplies: ["Como posso melhorar?", "Ver resumo", "Ver riscos"] };
    }
    if (/\b(corrigir|alterar|mudar|na verdade)\b.*\b(ultimo|ultima|lancamento)\b|^na verdade (?:o )?ultimo valor/.test(normalizedMessage)) {
      return baseHandle(message, state);
    }
    if (/^(desfazer|desfaz|voltar ultimo)$/i.test(normalizedMessage)) return baseHandle(message, state);

    const compoundPlan = LocalActionPlanner.create(message, state);
    if (compoundPlan?.compound) return beginActionPlan(state, compoundPlan);

    const classified = LocalHypothesisEngine.classify(message, state);
    if (classified.ambiguous && classified.candidates?.length > 1 && classified.intent !== "AMBIGUOUS_BUSINESS_EVENT") {
      const prompt = LocalHypothesisEngine.ambiguityPrompt(classified);
      await saveSession(state, { intent: "PRO_HYPOTHESIS", activeIntent: "HYPOTHESIS_SELECTION", awaiting: "choice", pending: { classification: classified, originalText: message, labels: prompt.quickReplies } });
      return { handled: true, text: prompt.text, quickReplies: [...prompt.quickReplies, "Cancelar"] };
    }

    const entities = classified.entities || {};
    switch (classified.intent) {
      case "ASK_TRENDS": return { handled: true, text: LocalTemporalMemory.summary(state), quickReplies: ["Como posso melhorar?", "Ver resumo"] };
      case "REMEMBER_PRODUCT_ALIAS": {
        const product = findProduct(state, entities.product);
        if (!product) return { handled: true, text: `Não encontrei *${entities.product}* no catálogo. Cadastre o produto antes de criar o apelido.` };
        await LocalActionEngine.rememberProductAlias(state, entities.alias, product);
        return { handled: true, text: `Certo. Vou entender *${entities.alias}* como *${product.name}* neste aparelho.` };
      }
      case "PURCHASE_WITH_STOCK": return beginPurchase(state, entities);
      case "REGISTER_LOSS": return beginStockReason(state, "loss", entities);
      case "REGISTER_INTERNAL_CONSUMPTION": return beginStockReason(state, "consumption", entities);
      case "CREATE_PAYABLE": return beginPendingTransaction(state, "expense", entities);
      case "CREATE_RECEIVABLE": return beginPendingTransaction(state, "income", entities);
      case "ASK_PRODUCTION_CAPACITY": {
        const product = entities.product || state.memories?.lastEntity?.name;
        if (product) return { handled: true, text: capacityText(state, product), quickReplies: ["Quanto custa produzir?", "Produzir produto"] };
        await saveSession(state, { intent: "PRO_CAPACITY", activeIntent: classified.intent, awaiting: "product", pending: {} });
        return { handled: true, text: "De qual produto deseja calcular a capacidade de produção?", quickReplies: ["Cancelar"] };
      }
      case "ASK_PRODUCTION_COST": {
        const product = entities.product || state.memories?.lastEntity?.name;
        if (product && entities.quantity) return { handled: true, text: costText(state, product, entities.quantity) };
        await saveSession(state, { intent: "PRO_COST", activeIntent: classified.intent, awaiting: product ? "quantity" : "product", pending: { product: product || "" } });
        return { handled: true, text: product ? `Quantas unidades de *${product}* deseja produzir?` : "De qual produto deseja calcular o custo?", quickReplies: ["Cancelar"] };
      }
      case "LIST_PRODUCTION_LOTS": return { handled: true, text: productionLotsText(state), quickReplies: ["Produzir produto", "Minhas fichas técnicas"] };
      case "ASK_STOCK_VALUE": return { handled: true, text: stockValueText(state), quickReplies: ["Ver estoque", "Produtos com estoque baixo"] };
      case "SIMULATE_PRICE_CHANGE": return { handled: true, text: priceSimulationText(state, entities.product || state.memories?.lastEntity?.name, entities.unitPrice) };
      case "UNDO_LAST_OPERATION": return beginUndo(state);
      case "AMBIGUOUS_BUSINESS_EVENT": return beginAmbiguous(state, { ...entities, original: message });
      default: break;
    }

    const response = await baseHandle(message, state);
    const productName = entities.product || entities.productName;
    if (response?.handled && productName) {
      const product = findProduct(state, productName);
      if (product) await LocalActionEngine.rememberEntity(state, { type: "product", id: product.id, name: product.name });
    }
    if (response?.handled) LocalTemporalMemory.observeAction(state, classified.intent, { confidence: classified.confidence });
    if (!response?.handled && classified.intent === "UNKNOWN") {
      return {
        handled: true,
        text: "Não entendi com segurança, mas posso ajudar passo a passo. Diga o que aconteceu com palavras simples, por exemplo: “comprei 20 caixas de leite por 400 reais”, “perdi 5 picolés” ou “quantos picolés consigo produzir?”.",
        quickReplies: ["Registrar compra", "Registrar despesa", "Meu estoque", "Ajuda"],
      };
    }
    return response;
  };
})();
