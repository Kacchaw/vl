/**
 * Agente Financeiro Local Profissional.
 * Interpretação, contexto e cálculos funcionam sem internet e sem chave.
 * Toda gravação exige validação e confirmação explícita.
 */
const FinancialAgent = (() => {
  const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
  const normalize = FinanceCore.normalize;
  const yes = (text) => /^(sim|s|confirmo|confirmar|pode|pode salvar|pode registrar|registre|registrar|ok|certo|isso|isso mesmo|salvar|quero salvar)(?:\s+.*)?$/i.test(normalize(text));
  const no = (text) => /^(nao|n|cancelar|cancela|pare|desistir|voltar|nao quero|deixa pra la)(?:\s+.*)?$/i.test(normalize(text));

  function sessionFrom(state) {
    const session = state.agentSession;
    if (!session?.updatedAt) return null;
    if (Date.now() - new Date(session.updatedAt).getTime() > SESSION_MAX_AGE_MS) return null;
    return session;
  }

  async function saveSession(state, session) {
    await Store.setAgentSession(state, session);
  }

  function periodLabel(period) {
    return period?.label || "este mês";
  }

  function categoryChoice(type) {
    return type === "income"
      ? ["Vendas", "Serviços", "Outras receitas", "Cancelar"]
      : ["Fornecedores", "Pessoal", "Impostos", "Aluguel", "Utilidades", "Marketing", "Transporte", "Equipamentos", "Outros", "Cancelar"];
  }

  function categoryFromText(rawCategory, type, customCategories) {
    const raw = String(rawCategory || "").trim();
    if (!raw) return { category: null, categoryLabel: null };
    const resolved = FinanceCore.resolveCategory(raw, type, customCategories);
    if (resolved !== "outros" || /^(outro|outros)$/i.test(normalize(raw))) return { category: resolved, categoryLabel: null };
    const key = normalize(raw).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 64) || "outros";
    return { category: key, categoryLabel: FinanceCore.titleCase(raw) };
  }

  function transactionConfirmation(pending) {
    const lines = [
      "*Confirme o lançamento*",
      `${pending.type === "income" ? "Receita" : "Despesa"}: *${FinanceCore.fmtBRL(pending.amount)}*`,
      `Descrição: *${pending.description}*`,
      `Categoria: *${pending.categoryLabel || FinanceCore.labelFor(pending.category)}*`,
      `Data: *${FinanceCore.displayDate(pending.date)}*`,
    ];
    if (pending.party) lines.push(`Cliente/fornecedor: *${pending.party}*`);
    if (pending.paymentMethod) lines.push(`Forma de pagamento: *${pending.paymentMethod}*`);
    if (pending.learnedCategory) lines.push(`Sugestão local: categoria lembrada com *${Math.round(Number(pending.learnedCategoryConfidence || 0) * 100)}%* de confiança`);
    if (pending.installments > 1) lines.push(`Parcelamento: *${pending.installments}x de ${FinanceCore.fmtBRL(pending.amount / pending.installments)}*`);
    if (pending.stockProductId && pending.stockQuantity) lines.push(`Baixa no estoque: *${Number(pending.stockQuantity).toLocaleString("pt-BR")} unidade(s)*`);
    lines.push("", "Deseja registrar?");
    return lines.join("\n");
  }

  function recurringConfirmation(pending) {
    return [
      "*Confirme a recorrência*",
      `${pending.type === "income" ? "Receita" : "Despesa"} mensal: *${FinanceCore.fmtBRL(pending.amount)}*`,
      `Descrição: *${pending.description}*`,
      `Categoria: *${pending.categoryLabel || FinanceCore.labelFor(pending.category)}*`,
      `Dia de referência: *${pending.dueDay}*`,
      pending.party ? `Cliente/fornecedor: *${pending.party}*` : null,
      "",
      "Deseja criar essa recorrência?",
    ].filter(Boolean).join("\n");
  }

  function stockSummaryText(state) {
    const summary = FinanceCore.inventorySummary(state);
    if (!summary.products) return "Nenhum produto está cadastrado no estoque. Você pode cadastrar pela aba Estoque ou dizer: ‘tenho 50 picolés em estoque’.";
    const lines = [
      "*Resumo do estoque*",
      `Produtos ativos: *${summary.products}*`,
      `Unidades em estoque: *${summary.totalUnits.toLocaleString("pt-BR")}*`,
      `Valor pelo custo: *${FinanceCore.fmtBRL(summary.costValue)}*`,
      `Valor potencial de venda: *${FinanceCore.fmtBRL(summary.retailValue)}*`,
      `Alertas de reposição: *${summary.alertCount}*`,
    ];
    return lines.join("\n");
  }

  function stockProductText(state, rawProduct) {
    const product = Store.findProduct(state, rawProduct);
    if (!product) return rawProduct ? `Não encontrei *${rawProduct}* no estoque.` : null;
    const status = FinanceCore.productStockStatus(product);
    return [
      `*${product.name}*`,
      `Estoque atual: *${Number(product.stockQuantity || 0).toLocaleString("pt-BR")} ${product.unit}*`,
      `Estoque mínimo: *${Number(product.minStock || 0).toLocaleString("pt-BR")} ${product.unit}*`,
      `Situação: *${status.label}*`,
      product.costPrice ? `Custo unitário: *${FinanceCore.fmtBRL(product.costPrice)}*` : null,
      product.unitPrice ? `Preço de venda: *${FinanceCore.fmtBRL(product.unitPrice)}*` : null,
    ].filter(Boolean).join("\n");
  }

  function lowStockText(state) {
    const summary = FinanceCore.inventorySummary(state);
    const alerts = [...summary.outOfStock, ...summary.lowStock];
    if (!alerts.length) return summary.products ? "Nenhum produto está abaixo do estoque mínimo." : "Nenhum produto foi cadastrado no estoque.";
    return [
      "*Produtos que exigem reposição*",
      ...alerts.map((product) => `• ${product.name}: ${Number(product.stockQuantity || 0).toLocaleString("pt-BR")} ${product.unit} (mínimo ${Number(product.minStock || 0).toLocaleString("pt-BR")})`),
    ].join("\n");
  }

  function stockMovementConfirmation(pending, product) {
    const previous = Number(product?.stockQuantity || 0);
    const next = pending.type === "in" ? previous + pending.quantity : pending.type === "out" ? previous - pending.quantity : pending.quantity;
    const labels = { in: "Entrada", out: "Saída", adjustment: "Ajuste" };
    return [
      "*Confirme a movimentação de estoque*",
      `Tipo: *${labels[pending.type]}*`,
      `Produto: *${pending.product}*`,
      `${pending.type === "adjustment" ? "Novo saldo" : "Quantidade"}: *${Number(pending.quantity).toLocaleString("pt-BR")} ${product?.unit || "unidades"}*`,
      `Estoque anterior: *${previous.toLocaleString("pt-BR")}*`,
      `Estoque após a movimentação: *${Math.max(0, next).toLocaleString("pt-BR")}*`,
      pending.unitCost ? `Custo unitário: *${FinanceCore.fmtBRL(pending.unitCost)}*` : null,
      pending.note ? `Observação: *${pending.note}*` : null,
      "",
      "Deseja registrar?",
    ].filter(Boolean).join("\n");
  }

  async function beginStockMovement(state, raw = {}) {
    const pending = {
      type: ["in", "out", "adjustment"].includes(raw.type) ? raw.type : "adjustment",
      product: String(raw.product || "").trim().slice(0, 100),
      quantity: raw.quantity == null ? null : Math.max(0, Number(raw.quantity) || 0),
      unitCost: Math.max(0, Number(raw.unitCost) || 0),
      note: String(raw.note || "").trim().slice(0, 180),
      date: raw.date || new Date().toISOString(),
    };
    let product = pending.product ? Store.findProduct(state, pending.product) : null;
    if (product) pending.product = product.name;
    const awaiting = !pending.product ? "product" : pending.quantity == null ? "quantity" : "confirmation";
    if (awaiting === "confirmation" && pending.type === "out" && !product) {
      await saveSession(state, null);
      return { handled: true, text: `Não encontrei *${pending.product}* no estoque. Cadastre o produto antes de registrar uma saída.`, quickReplies: ["Abrir estoque", "Cancelar"] };
    }
    if (awaiting === "confirmation" && pending.type === "out" && Number(product.stockQuantity || 0) < pending.quantity) {
      await saveSession(state, null);
      return { handled: true, text: `Estoque insuficiente de *${product.name}*. Disponível: *${Number(product.stockQuantity || 0).toLocaleString("pt-BR")} ${product.unit}*.` };
    }
    await saveSession(state, { intent: "STOCK_MOVEMENT", awaiting, pending });
    if (awaiting === "product") return { handled: true, text: "Qual produto deseja movimentar?", quickReplies: ["Cancelar"] };
    if (awaiting === "quantity") return { handled: true, text: pending.type === "adjustment" ? `Qual deve ser o novo saldo de *${pending.product}*?` : `Qual quantidade de *${pending.product}* deseja ${pending.type === "in" ? "adicionar" : "retirar"}?`, quickReplies: ["Cancelar"] };
    if (!product && ["in", "adjustment"].includes(pending.type)) {
      product = { name: pending.product, stockQuantity: 0, unit: "unidade" };
    }
    return { handled: true, text: stockMovementConfirmation(pending, product), quickReplies: ["Confirmar", "Cancelar"] };
  }

  async function continueStockMovement(text, state, session) {
    const pending = { ...session.pending };
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Movimentação de estoque cancelada." }; }
    if (session.awaiting === "product") {
      pending.product = String(text).trim().slice(0, 100);
      return beginStockMovement(state, pending);
    }
    if (session.awaiting === "quantity") {
      const quantity = LocalFinanceEngine.extractStockQuantity(text) ?? FinanceCore.parseAmount(text);
      if (quantity == null || quantity < 0) return { handled: true, text: "Informe uma quantidade válida." };
      pending.quantity = quantity;
      return beginStockMovement(state, pending);
    }
    if (session.awaiting === "confirmation") {
      if (!yes(text)) return { handled: true, text: "Confirme ou cancele a movimentação.", quickReplies: ["Confirmar", "Cancelar"] };
      let product = Store.findProduct(state, pending.product);
      if (!product && ["in", "adjustment"].includes(pending.type)) {
        product = await Store.upsertProduct(state, { name: pending.product, stockQuantity: 0, minStock: 0, trackStock: true });
      }
      try {
        const result = await Store.addStockMovement(state, { ...pending, productId: product.id, source: "agent" });
        await saveSession(state, null);
        return { handled: true, text: `Estoque atualizado: *${result.product.name}* agora possui *${Number(result.product.stockQuantity).toLocaleString("pt-BR")} ${result.product.unit}*.` , quickReplies: ["Ver estoque", "Nova movimentação"] };
      } catch (error) {
        await saveSession(state, null);
        return { handled: true, text: error?.message === "INSUFFICIENT_STOCK" ? `Estoque insuficiente. Disponível: *${Number(error.available || 0).toLocaleString("pt-BR")}*.` : "Não foi possível registrar a movimentação de estoque." };
      }
    }
    return { handled: false };
  }

  function productPriceConfirmation(pending) {
    return [
      "*Confirme o preço do produto*",
      `Produto: *${pending.product}*`,
      `Preço: *${FinanceCore.fmtBRL(pending.unitPrice)}* por ${pending.unit || "unidade"}`,
      "",
      "Deseja salvar esse preço no catálogo local?",
    ].join("\n");
  }

  async function beginProductPrice(state, raw = {}) {
    const pending = {
      product: String(raw.product || "").trim().slice(0, 100),
      unitPrice: Math.abs(Number(raw.unitPrice) || 0) || null,
      unit: String(raw.unit || "unidade").trim().slice(0, 40) || "unidade",
    };
    const awaiting = !pending.product ? "product" : !pending.unitPrice ? "unit_price" : "confirmation";
    await saveSession(state, { intent: "SET_PRODUCT_PRICE", awaiting, pending });
    if (awaiting === "product") return { handled: true, text: "Qual é o nome do produto?", quickReplies: ["Cancelar"] };
    if (awaiting === "unit_price") return { handled: true, text: `Qual é o preço de *${pending.product}* por unidade?`, quickReplies: ["Cancelar"] };
    return { handled: true, text: productPriceConfirmation(pending), quickReplies: ["Salvar preço", "Cancelar"] };
  }

  async function continueProductPrice(text, state, session) {
    const pending = { ...session.pending };
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Cadastro de preço cancelado." }; }
    if (session.awaiting === "product") {
      pending.product = String(text).trim().slice(0, 100);
      return beginProductPrice(state, pending);
    }
    if (session.awaiting === "unit_price") {
      pending.unitPrice = LocalFinanceEngine.extractUnitPrice(text) || LocalFinanceEngine.extractAmount(text);
      if (!pending.unitPrice) return { handled: true, text: "Informe um preço válido. Exemplo: R$ 4,00." };
      return beginProductPrice(state, pending);
    }
    if (session.awaiting === "confirmation") {
      if (!yes(text)) return { handled: true, text: "Confirme ou cancele o cadastro do preço.", quickReplies: ["Salvar preço", "Cancelar"] };
      const product = await Store.upsertProduct(state, { name: pending.product, unitPrice: pending.unitPrice, unit: pending.unit });
      await saveSession(state, null);
      return { handled: true, text: `Preço salvo: *${product.name}* por *${FinanceCore.fmtBRL(product.unitPrice)}* (${product.unit}).`, quickReplies: ["Meus produtos", "Registrar venda"] };
    }
    return { handled: false };
  }

  function productSaleSummary(pending) {
    const total = Number((pending.quantity * pending.unitPrice).toFixed(2));
    return {
      type: "income",
      amount: total,
      description: `Venda de ${pending.quantity} ${pending.product}`,
      party: pending.party || "",
      category: "vendas",
      date: pending.date || new Date().toISOString(),
      paymentMethod: pending.paymentMethod || "",
      installments: 1,
      stockProductId: pending.trackStock ? (pending.stockProductId || null) : null,
      stockQuantity: pending.trackStock ? (pending.quantity || null) : null,
    };
  }

  async function beginProductSale(state, raw = {}) {
    const pending = {
      product: String(raw.product || "").trim().slice(0, 100),
      quantity: Math.abs(Number(raw.quantity) || 0) || null,
      unitPrice: Math.abs(Number(raw.unitPrice) || 0) || null,
      party: String(raw.party || "").trim().slice(0, 120),
      date: raw.date || new Date().toISOString(),
      paymentMethod: String(raw.paymentMethod || "").trim().slice(0, 60),
    };
    if (pending.product) {
      const saved = Store.findProduct?.(state, pending.product);
      if (saved) {
        pending.product = saved.name;
        pending.stockProductId = saved.id;
        pending.availableStock = Number(saved.stockQuantity || 0);
        pending.trackStock = saved.trackStock === true;
        if (!pending.unitPrice && saved.unitPrice) pending.unitPrice = Number(saved.unitPrice);
      }
    }
    const awaiting = !pending.product ? "product" : !pending.quantity ? "quantity" : !pending.unitPrice ? "unit_price" : "ready";
    if (awaiting === "ready" && pending.trackStock && pending.quantity > pending.availableStock) {
      await saveSession(state, null);
      return { handled: true, text: `Estoque insuficiente de *${pending.product}*. Disponível: *${pending.availableStock.toLocaleString("pt-BR")}*. Registre uma entrada ou ajuste o estoque antes da venda.`, quickReplies: ["Entrada de estoque", "Ver estoque"] };
    }
    if (awaiting === "ready") {
      await saveSession(state, null);
      return beginTransaction(state, productSaleSummary(pending), "local");
    }
    await saveSession(state, { intent: "CREATE_PRODUCT_SALE", awaiting, pending });
    if (awaiting === "product") return { handled: true, text: "Qual produto foi vendido?", quickReplies: ["Cancelar"] };
    if (awaiting === "quantity") return { handled: true, text: `Entendi o produto *${pending.product}*. Quantas unidades foram vendidas?`, quickReplies: ["Cancelar"] };
    return { handled: true, text: `Qual foi o preço por unidade de *${pending.product}*?`, quickReplies: ["Cancelar"] };
  }

  async function continueProductSale(text, state, session) {
    const pending = { ...session.pending };
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Registro da venda cancelado." }; }
    if (session.awaiting === "product") {
      pending.product = String(text).trim().slice(0, 100);
      return beginProductSale(state, pending);
    }
    if (session.awaiting === "quantity") {
      pending.quantity = LocalFinanceEngine.extractQuantity(`vendi ${text}`) || Number(String(text).match(/\d+/)?.[0]);
      if (!pending.quantity || pending.quantity <= 0) return { handled: true, text: "Informe a quantidade vendida. Exemplo: 10 unidades." };
      return beginProductSale(state, pending);
    }
    if (session.awaiting === "unit_price") {
      pending.unitPrice = LocalFinanceEngine.extractUnitPrice(text) || LocalFinanceEngine.extractAmount(text);
      if (!pending.unitPrice) return { handled: true, text: "Informe o preço por unidade. Exemplo: R$ 4,00." };
      return beginProductSale(state, pending);
    }
    return { handled: false };
  }


  function recipeConfirmation(pending) {
    const lines = [
      "*Confirme a ficha técnica*",
      `Produto final: *${pending.product}*`,
      `Rendimento padrão: *${FinanceCore.formatQuantity(pending.yieldQuantity, pending.yieldUnit)}*`,
      pending.wastePercent ? `Perda técnica prevista: *${Number(pending.wastePercent).toLocaleString("pt-BR")}%*` : null,
      "",
      "*Insumos por rendimento:*",
      ...pending.ingredients.map((item) => `• ${item.product}: *${FinanceCore.formatQuantity(item.quantity, item.unit)}*`),
      "",
      "Deseja salvar esta ficha técnica?",
    ];
    return lines.filter(Boolean).join("\n");
  }

  async function beginRecipe(state, raw = {}) {
    const pending = {
      product: String(raw.product || "").trim().slice(0, 100),
      productId: raw.productId || null,
      yieldQuantity: Math.max(0, Number(raw.yieldQuantity) || 0) || null,
      yieldUnit: FinanceCore.normalizeUnit(raw.yieldUnit || "unidade"),
      wastePercent: Math.min(100, Math.max(0, Number(raw.wastePercent) || 0)),
      ingredients: Array.isArray(raw.ingredients)
        ? raw.ingredients.map((item) => ({
          product: String(item.product || item.productName || "").trim().slice(0, 100),
          productId: item.productId || null,
          quantity: Math.max(0, Number(item.quantity) || 0),
          unit: FinanceCore.normalizeUnit(item.unit || "unidade"),
        })).filter((item) => item.product && item.quantity > 0)
        : [],
    };
    const output = pending.productId ? Store.findProduct(state, pending.productId) : Store.findProduct(state, pending.product);
    if (output) {
      pending.product = output.name;
      pending.productId = output.id;
      if (pending.yieldQuantity) {
        const convertedYield = FinanceCore.convertQuantity(pending.yieldQuantity, pending.yieldUnit, output.unit);
        if (convertedYield != null) pending.yieldQuantity = convertedYield;
      }
      pending.yieldUnit = output.unit;
    }
    const awaiting = !pending.product
      ? "product"
      : !pending.yieldQuantity
        ? "yield"
        : pending.ingredients.length
          ? "confirmation"
          : "ingredients";
    await saveSession(state, { intent: "CREATE_RECIPE", awaiting, pending });
    if (awaiting === "product") return { handled: true, text: "Qual é o produto final da ficha técnica?", quickReplies: ["Cancelar"] };
    if (awaiting === "yield") return { handled: true, text: `Qual é o rendimento padrão da receita de *${pending.product}*? Exemplo: “10 unidades” ou “5 litros”.`, quickReplies: ["Cancelar"] };
    if (awaiting === "ingredients") {
      return {
        handled: true,
        text: `Informe um insumo por vez para produzir *${FinanceCore.formatQuantity(pending.yieldQuantity, pending.yieldUnit)} de ${pending.product}*. Exemplo: “1 litro de mistura”. Quando terminar, diga *Finalizar*.`,
        quickReplies: ["Finalizar", "Cancelar"],
      };
    }
    return { handled: true, text: recipeConfirmation(pending), quickReplies: ["Salvar ficha", "Adicionar insumo", "Cancelar"] };
  }

  async function continueRecipe(text, state, session) {
    const pending = { ...session.pending, ingredients: [...(session.pending.ingredients || [])] };
    const value = normalize(text);
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Cadastro da ficha técnica cancelado." }; }
    if (session.awaiting === "product") {
      pending.product = String(text).trim().slice(0, 100);
      return beginRecipe(state, pending);
    }
    if (session.awaiting === "yield") {
      const parsed = LocalFinanceEngine.parseQuantityUnitProduct(`${text} de ${pending.product}`, state);
      const quantity = parsed?.quantity || LocalFinanceEngine.extractStockQuantity(text) || FinanceCore.parseAmount(text);
      if (!quantity || quantity <= 0) return { handled: true, text: "Informe um rendimento válido. Exemplo: 10 unidades." };
      pending.yieldQuantity = quantity;
      pending.yieldUnit = parsed?.unit || pending.yieldUnit;
      await saveSession(state, { intent: "CREATE_RECIPE", awaiting: "ingredients", pending });
      return {
        handled: true,
        text: `Rendimento definido: *${FinanceCore.formatQuantity(pending.yieldQuantity, pending.yieldUnit)}*. Agora informe um insumo por vez. Exemplo: “1 litro de mistura”. Quando terminar, diga *Finalizar*.`,
        quickReplies: ["Finalizar", "Cancelar"],
      };
    }
    if (session.awaiting === "ingredients") {
      if (/^(finalizar|pronto|terminei|concluir|salvar)$/i.test(value)) {
        if (!pending.ingredients.length) return { handled: true, text: "Adicione pelo menos um insumo antes de finalizar." };
        await saveSession(state, { intent: "CREATE_RECIPE", awaiting: "confirmation", pending });
        return { handled: true, text: recipeConfirmation(pending), quickReplies: ["Salvar ficha", "Adicionar insumo", "Cancelar"] };
      }
      const ingredient = LocalFinanceEngine.extractRecipeIngredient(text, state);
      if (!ingredient?.product || !ingredient.quantity) return { handled: true, text: "Não consegui identificar o insumo. Use o formato: “500 gramas de açúcar” ou “10 palitos”." };
      const existing = pending.ingredients.find((item) => normalize(item.product) === normalize(ingredient.product));
      if (existing) Object.assign(existing, ingredient);
      else pending.ingredients.push(ingredient);
      await saveSession(state, { intent: "CREATE_RECIPE", awaiting: "ingredients", pending });
      return {
        handled: true,
        text: `Insumo adicionado: *${ingredient.product} — ${FinanceCore.formatQuantity(ingredient.quantity, ingredient.unit)}*. Informe o próximo ou diga *Finalizar*.`,
        quickReplies: ["Finalizar", "Cancelar"],
      };
    }
    if (session.awaiting === "confirmation") {
      if (/adicionar insumo/.test(value)) {
        await saveSession(state, { intent: "CREATE_RECIPE", awaiting: "ingredients", pending });
        return { handled: true, text: "Informe o insumo adicional. Exemplo: “10 palitos”." };
      }
      if (!yes(text) && !/salvar ficha/.test(value)) return { handled: true, text: "Confirme, adicione outro insumo ou cancele.", quickReplies: ["Salvar ficha", "Adicionar insumo", "Cancelar"] };
      let output = Store.findProduct(state, pending.productId || pending.product);
      if (!output) {
        output = await Store.upsertProduct(state, {
          name: pending.product,
          unit: pending.yieldUnit,
          trackStock: true,
          stockQuantity: 0,
          minStock: 0,
        });
      }
      const ingredients = [];
      for (const item of pending.ingredients) {
        let product = Store.findProduct(state, item.productId || item.product);
        if (!product) {
          product = await Store.upsertProduct(state, {
            name: item.product,
            unit: item.unit,
            trackStock: true,
            stockQuantity: 0,
            minStock: 0,
          });
        }
        ingredients.push({ productId: product.id, productName: product.name, quantity: item.quantity, unit: item.unit });
      }
      try {
        const recipe = await Store.upsertRecipe(state, {
          productId: output.id,
          yieldQuantity: pending.yieldQuantity,
          yieldUnit: output.unit,
          wastePercent: pending.wastePercent,
          ingredients,
        });
        await saveSession(state, null);
        return {
          handled: true,
          text: `Ficha técnica salva para *${recipe.productName}*. Agora você pode dizer: “Produzi ${pending.yieldQuantity} ${recipe.productName}”.`,
          quickReplies: [`Produzi ${pending.yieldQuantity} ${recipe.productName}`, "Ver fichas técnicas", "Meu estoque"],
        };
      } catch (error) {
        const message = error?.message === "UNIT_MISMATCH"
          ? `A unidade informada para *${error.product || "um insumo"}* não é compatível com a unidade cadastrada no estoque.`
          : "Não foi possível salvar a ficha técnica.";
        return { handled: true, text: message };
      }
    }
    return { handled: false };
  }

  function productionRequirementsText(requirements, { confirmation = false } = {}) {
    const lines = [
      confirmation ? "*Confirme a produção*" : `*Necessidade para produzir ${requirements.output.name}*`,
      `Produto final: *${FinanceCore.formatQuantity(requirements.outputQuantity, requirements.outputUnit)}*`,
      "",
      "*Insumos que serão consumidos:*",
      ...requirements.ingredients.map((item) =>
        `• ${item.productName}: *${FinanceCore.formatQuantity(item.quantity, item.unit)}* — disponível ${FinanceCore.formatQuantity(item.available, item.unit)}`),
      "",
      `Custo estimado do lote: *${FinanceCore.fmtBRL(requirements.totalCost)}*`,
      `Custo estimado por ${requirements.outputUnit}: *${FinanceCore.fmtBRL(requirements.outputQuantity ? requirements.totalCost / requirements.outputQuantity : 0)}*`,
    ];
    if (confirmation) lines.push("", "Deseja registrar a produção e descontar os insumos?");
    return lines.join("\n");
  }

  async function beginProduction(state, raw = {}, { previewOnly = false } = {}) {
    const pending = {
      product: String(raw.product || "").trim().slice(0, 100),
      productId: raw.productId || null,
      quantity: Math.max(0, Number(raw.quantity) || 0) || null,
      unit: FinanceCore.normalizeUnit(raw.unit || "unidade"),
      date: raw.date || new Date().toISOString(),
      note: String(raw.note || "").trim().slice(0, 180),
      previewOnly,
    };
    const recipe = Store.findRecipe(state, pending.productId || pending.product);
    if (recipe) {
      pending.product = recipe.productName;
      pending.productId = recipe.productId;
      pending.recipeId = recipe.id;
      const output = Store.findProduct(state, recipe.productId);
      if (pending.quantity && output) {
        const convertedOutput = FinanceCore.convertQuantity(pending.quantity, pending.unit, output.unit);
        if (convertedOutput != null) pending.quantity = convertedOutput;
        pending.unit = output.unit;
      }
    }
    if (!pending.product) {
      await saveSession(state, { intent: previewOnly ? "ASK_PRODUCTION_REQUIREMENTS" : "PRODUCE_PRODUCT", awaiting: "product", pending });
      return { handled: true, text: previewOnly ? "Para qual produto deseja calcular os insumos?" : "Qual produto você produziu?", quickReplies: ["Cancelar"] };
    }
    if (!recipe) {
      await saveSession(state, null);
      return {
        handled: true,
        text: `Não encontrei ficha técnica para *${pending.product}*. Cadastre a receita antes de registrar a produção.`,
        quickReplies: [`Criar ficha técnica de ${pending.product}`, "Ver fichas técnicas", "Cancelar"],
      };
    }
    if (!pending.quantity) {
      await saveSession(state, { intent: previewOnly ? "ASK_PRODUCTION_REQUIREMENTS" : "PRODUCE_PRODUCT", awaiting: "quantity", pending });
      return { handled: true, text: previewOnly ? `Qual quantidade de *${pending.product}* deseja simular?` : `Qual quantidade de *${pending.product}* foi produzida?`, quickReplies: ["Cancelar"] };
    }
    try {
      const requirements = Store.productionRequirements(state, recipe, pending.quantity);
      if (previewOnly) {
        await saveSession(state, null);
        return { handled: true, text: productionRequirementsText(requirements), quickReplies: [`Produzi ${pending.quantity} ${requirements.output.name}`, "Meu estoque"] };
      }
      if (requirements.shortages.length) {
        await saveSession(state, null);
        return {
          handled: true,
          text: [
            `Não há insumos suficientes para produzir *${FinanceCore.formatQuantity(pending.quantity, requirements.outputUnit)} de ${requirements.output.name}*.`,
            "",
            "*Faltas:*",
            ...requirements.shortages.map((item) => `• ${item.productName}: precisa ${FinanceCore.formatQuantity(item.quantity, item.unit)}, disponível ${FinanceCore.formatQuantity(item.available, item.unit)}`),
          ].join("\n"),
          quickReplies: ["Entrada de estoque", "Ver estoque"],
        };
      }
      await saveSession(state, { intent: "PRODUCE_PRODUCT", awaiting: "confirmation", pending });
      return { handled: true, text: productionRequirementsText(requirements, { confirmation: true }), quickReplies: ["Confirmar produção", "Cancelar"] };
    } catch (error) {
      return { handled: true, text: "Não foi possível calcular os insumos desta produção. Revise a ficha técnica." };
    }
  }

  async function continueProduction(text, state, session) {
    const pending = { ...session.pending };
    const value = normalize(text);
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Produção cancelada. Nenhum saldo foi alterado." }; }
    if (session.awaiting === "product") {
      pending.product = String(text).trim().slice(0, 100);
      return beginProduction(state, pending, { previewOnly: pending.previewOnly });
    }
    if (session.awaiting === "quantity") {
      const parsed = LocalFinanceEngine.parseQuantityUnitProduct(`${text} de ${pending.product}`, state);
      const quantity = parsed?.quantity || LocalFinanceEngine.extractStockQuantity(text) || FinanceCore.parseAmount(text);
      if (!quantity || quantity <= 0) return { handled: true, text: "Informe uma quantidade válida." };
      pending.quantity = quantity;
      pending.unit = parsed?.unit || pending.unit;
      return beginProduction(state, pending, { previewOnly: pending.previewOnly });
    }
    if (session.awaiting === "confirmation") {
      if (!yes(text) && !/confirmar producao/.test(value)) return { handled: true, text: "Confirme ou cancele a produção.", quickReplies: ["Confirmar produção", "Cancelar"] };
      try {
        const result = await Store.executeProduction(state, {
          recipeId: pending.recipeId,
          outputQuantity: pending.quantity,
          date: pending.date,
          note: pending.note,
          source: "agent",
        });
        await saveSession(state, null);
        return {
          handled: true,
          text: [
            `Produção registrada com sucesso: *${FinanceCore.formatQuantity(result.batch.outputQuantity, result.batch.outputUnit)} de ${result.batch.productName}*.`,
            `Os insumos da ficha técnica foram descontados automaticamente.`,
            `Custo estimado do lote: *${FinanceCore.fmtBRL(result.batch.totalCost)}*.`,
            `Novo saldo do produto final: *${FinanceCore.formatQuantity(result.output.stockQuantity, result.output.unit)}*.`,
          ].join("\n"),
          quickReplies: ["Meu estoque", `Produzi ${result.batch.outputQuantity} ${result.batch.productName}`, "Ver fichas técnicas"],
        };
      } catch (error) {
        if (error?.message === "INSUFFICIENT_INGREDIENTS") {
          return { handled: true, text: "A produção não foi registrada porque o estoque de um ou mais insumos ficou insuficiente." };
        }
        return { handled: true, text: "Não foi possível registrar a produção." };
      }
    }
    return { handled: false };
  }

  function listRecipesText(state) {
    const recipes = (state.recipes || []).filter((recipe) => recipe.active !== false);
    if (!recipes.length) return "Nenhuma ficha técnica foi cadastrada.";
    return [
      "*Fichas técnicas cadastradas*",
      ...recipes.map((recipe) => {
        const cost = (() => {
          try { return Store.productionRequirements(state, recipe, recipe.yieldQuantity).totalCost; }
          catch (_) { return 0; }
        })();
        return `• ${recipe.productName}: rende ${FinanceCore.formatQuantity(recipe.yieldQuantity, recipe.yieldUnit)}, ${recipe.ingredients.length} insumo(s), custo estimado ${FinanceCore.fmtBRL(cost)}`;
      }),
    ].join("\n");
  }

  async function beginAmountClarification(state, raw = {}) {
    const pending = {
      amount: Math.abs(Number(raw.amount) || 0) || null,
      description: String(raw.description || "").trim().slice(0, 160),
      product: String(raw.product || "").trim().slice(0, 100),
    };
    await saveSession(state, { intent: "CLARIFY_AMOUNT", awaiting: "kind", pending });
    return {
      handled: true,
      text: `Entendi o valor de *${FinanceCore.fmtBRL(pending.amount)}*, mas preciso saber o contexto. Isso é uma receita, uma despesa ou o preço de um produto?`,
      quickReplies: ["Receita", "Despesa", "Preço de produto", "Cancelar"],
    };
  }

  async function continueAmountClarification(text, state, session) {
    const value = normalize(text);
    const pending = { ...session.pending };
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Operação cancelada." }; }
    if (/preco|produto/.test(value)) {
      await saveSession(state, null);
      return beginProductPrice(state, { product: pending.product, unitPrice: pending.amount });
    }
    if (/receita|recebi|venda|entrada/.test(value)) {
      await saveSession(state, null);
      return beginTransaction(state, { type: "income", amount: pending.amount, description: pending.description || "Receita", category: "vendas" }, "local");
    }
    if (/despesa|paguei|gasto|saida/.test(value)) {
      await saveSession(state, null);
      return beginTransaction(state, { type: "expense", amount: pending.amount, description: pending.description || "Despesa" }, "local");
    }
    return { handled: true, text: "Escolha Receita, Despesa ou Preço de produto.", quickReplies: ["Receita", "Despesa", "Preço de produto", "Cancelar"] };
  }

  function productPriceText(state, rawProduct) {
    const product = Store.findProduct?.(state, rawProduct);
    if (!product) return rawProduct ? `Não encontrei preço cadastrado para *${rawProduct}*.` : null;
    return `O preço cadastrado de *${product.name}* é *${FinanceCore.fmtBRL(product.unitPrice)}* por ${product.unit}.`;
  }

  function nextTransactionStep(pending) {
    if (!pending.amount) return "amount";
    if (!pending.description) return "description";
    if (!pending.category || pending.category === "outros") return "category";
    return "confirmation";
  }

  async function beginTransaction(state, raw, provider = "local") {
    const learnedSuggestion = raw.party && typeof LocalLearningEngine !== "undefined"
      ? LocalLearningEngine.suggestedCategory(state, raw.party, raw.type)
      : null;
    const remembered = learnedSuggestion?.value || (raw.party && Store.suggestedCategoryForParty?.(state, raw.party, raw.type));
    const paymentSuggestion = raw.party && typeof LocalLearningEngine !== "undefined"
      ? LocalLearningEngine.suggestedPaymentMethod(state, raw.party, raw.type)
      : null;
    const pending = {
      type: raw.type === "income" ? "income" : "expense",
      amount: Math.abs(Number(raw.amount) || 0) || null,
      description: String(raw.description || "").trim().slice(0, 160),
      party: String(raw.party || "").trim().slice(0, 120),
      category: remembered || raw.category || null,
      categoryLabel: raw.categoryLabel ? String(raw.categoryLabel).trim().slice(0, 80) : null,
      date: raw.date || new Date().toISOString(),
      paymentMethod: String(raw.paymentMethod || paymentSuggestion?.value || "").trim().slice(0, 60),
      learnedCategory: Boolean(raw.learnedCategory || learnedSuggestion?.source === "learned"),
      learnedCategoryConfidence: Number(raw.learnedCategoryConfidence || learnedSuggestion?.confidence || 0),
      installments: Math.min(60, Math.max(1, Number(raw.installments) || 1)),
      stockProductId: raw.stockProductId || null,
      stockQuantity: Math.max(0, Number(raw.stockQuantity) || 0) || null,
      provider,
    };
    if (!pending.description && pending.party) pending.description = pending.party;
    if (!pending.category && pending.description) pending.category = FinanceCore.resolveCategory(pending.description, pending.type, state.customCategories);
    const awaiting = nextTransactionStep(pending);
    await saveSession(state, { intent: "CREATE_TRANSACTION", awaiting, pending });

    if (awaiting === "amount") return { handled: true, text: `Entendi: ${pending.type === "income" ? "você recebeu" : "você pagou"} *${pending.description || pending.party || "uma movimentação"}*. Qual foi o valor?`, quickReplies: ["Cancelar"] };
    if (awaiting === "description") return { handled: true, text: `Certo, ${FinanceCore.fmtBRL(pending.amount)}. Qual é a descrição do lançamento?`, quickReplies: ["Cancelar"] };
    if (awaiting === "category") return { handled: true, text: `Em qual categoria devo classificar *${pending.description}*?`, quickReplies: categoryChoice(pending.type) };
    return { handled: true, text: transactionConfirmation(pending), quickReplies: ["Confirmar", "Editar", "Cancelar"] };
  }

  async function saveTransaction(state, pending) {
    if (pending.categoryLabel && !state.customCategories?.[pending.category]) {
      pending.category = await Store.addCustomCategory(state, pending.category, pending.categoryLabel, [pending.categoryLabel]);
    }
    const created = [];
    const installments = Math.max(1, Number(pending.installments) || 1);
    for (let index = 0; index < installments; index += 1) {
      const date = new Date(pending.date);
      date.setMonth(date.getMonth() + index);
      const amount = installments > 1 ? pending.amount / installments : pending.amount;
      created.push(await Store.addTransaction(state, {
        ...pending,
        amount,
        date: date.toISOString(),
        description: installments > 1 ? `${pending.description} (${index + 1}/${installments})` : pending.description,
        source: "agent",
        status: index === 0 ? "paid" : "pending",
      }));
    }
    if (pending.party && pending.category) await Store.rememberPartyCategory?.(state, pending.party, pending.type, pending.category);
    if (pending.stockProductId && pending.stockQuantity && created[0]) {
      await Store.addStockMovement(state, {
        productId: pending.stockProductId,
        type: "out",
        quantity: pending.stockQuantity,
        note: `Venda registrada: ${pending.description}`,
        source: "sale",
        relatedTransactionId: created[0].id,
        date: pending.date,
      });
    }
    return created;
  }

  async function continueTransaction(text, state, session) {
    const pending = { ...session.pending };
    const value = normalize(text);
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Operação cancelada. Nenhum lançamento foi criado." }; }

    if (session.awaiting === "amount" || session.awaiting === "edit_amount") {
      const amount = LocalFinanceEngine.extractAmount(text);
      if (!amount) return { handled: true, text: "Informe um valor válido. Exemplo: R$ 425,00.", quickReplies: ["Cancelar"] };
      pending.amount = amount;
      return beginTransaction(state, pending, pending.provider);
    }
    if (session.awaiting === "description" || session.awaiting === "edit_description") {
      pending.description = String(text).trim().slice(0, 160);
      pending.party = pending.party || LocalFinanceEngine.extractParty(text, pending.type, pending.description);
      pending.category = FinanceCore.resolveCategory(pending.description, pending.type, state.customCategories);
      return beginTransaction(state, pending, pending.provider);
    }
    if (session.awaiting === "category") {
      const category = categoryFromText(text, pending.type, state.customCategories);
      pending.category = category.category;
      pending.categoryLabel = category.categoryLabel;
      await saveSession(state, { intent: "CREATE_TRANSACTION", awaiting: "confirmation", pending });
      return { handled: true, text: transactionConfirmation(pending), quickReplies: ["Confirmar", "Editar", "Cancelar"] };
    }
    if (session.awaiting === "confirmation") {
      if (value === "editar") {
        await saveSession(state, { intent: "CREATE_TRANSACTION", awaiting: "edit_choice", pending });
        return { handled: true, text: "O que deseja alterar?", quickReplies: ["Valor", "Descrição", "Categoria", "Data", "Parcelas", "Cancelar"] };
      }
      if (!yes(text)) return { handled: true, text: "Confirme, edite ou cancele o lançamento.", quickReplies: ["Confirmar", "Editar", "Cancelar"] };
      const created = await saveTransaction(state, pending);
      await saveSession(state, null);
      const installmentNote = created.length > 1 ? ` Foram criadas *${created.length} parcelas*.` : "";
      return { handled: true, text: `${pending.type === "income" ? "Receita" : "Despesa"} registrada com sucesso: *${pending.description}* — *${FinanceCore.fmtBRL(pending.amount)}*.${installmentNote}`, quickReplies: ["Ver resumo", "Novo lançamento"] };
    }
    if (session.awaiting === "edit_choice") {
      if (/valor/.test(value)) await saveSession(state, { intent: "CREATE_TRANSACTION", awaiting: "edit_amount", pending });
      else if (/descri/.test(value)) await saveSession(state, { intent: "CREATE_TRANSACTION", awaiting: "edit_description", pending });
      else if (/categor/.test(value)) await saveSession(state, { intent: "CREATE_TRANSACTION", awaiting: "category", pending });
      else if (/data/.test(value)) await saveSession(state, { intent: "CREATE_TRANSACTION", awaiting: "edit_date", pending });
      else if (/parcela/.test(value)) await saveSession(state, { intent: "CREATE_TRANSACTION", awaiting: "edit_installments", pending });
      else return { handled: true, text: "Escolha o campo que deseja alterar.", quickReplies: ["Valor", "Descrição", "Categoria", "Data", "Parcelas", "Cancelar"] };
      return { handled: true, text: /data/.test(value) ? "Informe a nova data." : /parcela/.test(value) ? "Em quantas parcelas?" : `Informe ${/valor/.test(value) ? "o novo valor" : "a nova informação"}.` };
    }
    if (session.awaiting === "edit_date") pending.date = LocalFinanceEngine.extractDate(text);
    if (session.awaiting === "edit_installments") {
      const installments = LocalFinanceEngine.extractInstallments(text) || Number(String(text).match(/\d+/)?.[0]);
      if (!installments || installments < 1 || installments > 60) return { handled: true, text: "Informe uma quantidade entre 1 e 60 parcelas." };
      pending.installments = installments;
    }
    await saveSession(state, { intent: "CREATE_TRANSACTION", awaiting: "confirmation", pending });
    return { handled: true, text: transactionConfirmation(pending), quickReplies: ["Confirmar", "Editar", "Cancelar"] };
  }

  async function beginRecurring(state, raw) {
    const pending = {
      type: raw.type === "income" ? "income" : "expense",
      amount: Math.abs(Number(raw.amount) || 0) || null,
      description: String(raw.description || "").trim().slice(0, 160),
      party: String(raw.party || "").trim().slice(0, 120),
      category: raw.category || null,
      categoryLabel: raw.categoryLabel || null,
      dueDay: Number(raw.dueDay) || null,
      paymentMethod: String(raw.paymentMethod || "").slice(0, 60),
    };
    if (!pending.category && pending.description) pending.category = FinanceCore.resolveCategory(pending.description, pending.type, state.customCategories);
    const awaiting = !pending.amount ? "amount" : !pending.description ? "description" : (!pending.category || pending.category === "outros") ? "category" : !pending.dueDay ? "due_day" : "confirmation";
    await saveSession(state, { intent: "CREATE_RECURRING", awaiting, pending });
    if (awaiting === "amount") return { handled: true, text: "Qual é o valor mensal?", quickReplies: ["Cancelar"] };
    if (awaiting === "description") return { handled: true, text: "Qual é a descrição dessa recorrência?", quickReplies: ["Cancelar"] };
    if (awaiting === "category") return { handled: true, text: "Em qual categoria devo classificar?", quickReplies: categoryChoice(pending.type) };
    if (awaiting === "due_day") return { handled: true, text: "Qual é o dia do mês dessa recorrência? Exemplo: dia 10.", quickReplies: ["Dia 1", "Dia 5", "Dia 10", "Cancelar"] };
    return { handled: true, text: recurringConfirmation(pending), quickReplies: ["Confirmar", "Cancelar"] };
  }

  async function continueRecurring(text, state, session) {
    const pending = { ...session.pending };
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Criação da recorrência cancelada." }; }
    if (session.awaiting === "amount") {
      const amount = LocalFinanceEngine.extractAmount(text);
      if (!amount) return { handled: true, text: "Informe um valor mensal válido." };
      pending.amount = amount;
      return beginRecurring(state, pending);
    }
    if (session.awaiting === "description") {
      pending.description = String(text).trim().slice(0, 160);
      pending.category = FinanceCore.resolveCategory(pending.description, pending.type, state.customCategories);
      return beginRecurring(state, pending);
    }
    if (session.awaiting === "category") {
      Object.assign(pending, categoryFromText(text, pending.type, state.customCategories));
      return beginRecurring(state, pending);
    }
    if (session.awaiting === "due_day") {
      const day = LocalFinanceEngine.extractDueDay(text) || Number(String(text).match(/\d{1,2}/)?.[0]);
      if (!day || day < 1 || day > 31) return { handled: true, text: "Informe um dia válido entre 1 e 31." };
      pending.dueDay = day;
      return beginRecurring(state, pending);
    }
    if (session.awaiting === "confirmation") {
      if (!yes(text)) return { handled: true, text: "Confirme ou cancele a recorrência.", quickReplies: ["Confirmar", "Cancelar"] };
      if (pending.categoryLabel && !state.customCategories?.[pending.category]) pending.category = await Store.addCustomCategory(state, pending.category, pending.categoryLabel, [pending.categoryLabel]);
      await Store.addRecurring(state, pending);
      if (pending.party && pending.category) await Store.rememberPartyCategory?.(state, pending.party, pending.type, pending.category);
      await saveSession(state, null);
      return { handled: true, text: `Recorrência criada: *${pending.description}* — *${FinanceCore.fmtBRL(pending.amount)}* no dia *${pending.dueDay}* de cada mês.`, quickReplies: ["Ver recorrências", "Ver projeção de caixa"] };
    }
    return { handled: false };
  }

  async function beginBudget(state, raw) {
    const pending = { amount: Math.abs(Number(raw.amount) || 0) || null, category: String(raw.category || "").trim() };
    const awaiting = !pending.amount ? "amount" : !pending.category ? "category" : "confirmation";
    await saveSession(state, { intent: "CREATE_BUDGET", awaiting, pending });
    if (awaiting === "amount") return { handled: true, text: "Qual será o limite mensal do orçamento?" };
    if (awaiting === "category") return { handled: true, text: "Para qual categoria deseja definir esse orçamento?" };
    const category = FinanceCore.resolveCategory(pending.category, "expense", state.customCategories);
    return { handled: true, text: `Confirma orçamento mensal de *${FinanceCore.fmtBRL(pending.amount)}* para *${FinanceCore.labelFor(category, state.customCategories)}*?`, quickReplies: ["Confirmar", "Cancelar"] };
  }

  async function continueBudget(text, state, session) {
    const pending = { ...session.pending };
    if (no(text)) { await saveSession(state, null); return { handled: true, text: "Criação de orçamento cancelada." }; }
    if (session.awaiting === "amount") {
      pending.amount = LocalFinanceEngine.extractAmount(text);
      if (!pending.amount) return { handled: true, text: "Informe um valor válido." };
      return beginBudget(state, pending);
    }
    if (session.awaiting === "category") { pending.category = String(text).trim(); return beginBudget(state, pending); }
    if (session.awaiting === "confirmation" && yes(text)) {
      const category = FinanceCore.resolveCategory(pending.category, "expense", state.customCategories);
      await Store.setBudget(state, category, pending.amount);
      await saveSession(state, null);
      return { handled: true, text: `Orçamento de *${FinanceCore.fmtBRL(pending.amount)}* definido para *${FinanceCore.labelFor(category, state.customCategories)}*.` };
    }
    return { handled: true, text: "Confirme ou cancele o orçamento.", quickReplies: ["Confirmar", "Cancelar"] };
  }

  function summaryText(state, period = LocalFinanceEngine.periodFromText("este mês")) {
    const current = FinanceCore.metricsForRange(state, period.start, period.end);
    const health = FinanceCore.healthScore(state);
    return [
      `*Resumo gerencial — ${periodLabel(period)}*`,
      `Receitas: ${FinanceCore.fmtBRL(current.income)}`,
      `Despesas: ${FinanceCore.fmtBRL(current.expense)}`,
      `Resultado: ${FinanceCore.fmtBRL(current.result)}`,
      `Margem: ${FinanceCore.fmtPct(current.margin)}`,
      `Lançamentos: ${current.count}`,
      `Saldo acumulado estimado: ${FinanceCore.fmtBRL(FinanceCore.allTimeBalance(state))}`,
      `Saúde financeira: ${health.score}/100 — ${health.label}`,
      "",
      health.summary,
    ].join("\n");
  }

  function categoryTotalText(state, rawCategory, type, period) {
    if (!rawCategory) return null;
    const category = FinanceCore.resolveCategory(rawCategory, type || "expense", state.customCategories);
    const totals = FinanceCore.categoryTotalsForRange(state, period.start, period.end, type);
    const item = totals[category];
    const label = FinanceCore.labelFor(category, state.customCategories);
    if (!item) return `Não encontrei movimentações em *${label}* ${periodLabel(period)}.`;
    const lines = [`*${label} — ${periodLabel(period)}*`];
    if (item.income) lines.push(`Receitas: ${FinanceCore.fmtBRL(item.income)}`);
    if (item.expense) lines.push(`Despesas: ${FinanceCore.fmtBRL(item.expense)}`);
    lines.push(`Lançamentos: ${item.count}`);
    return lines.join("\n");
  }

  function partyTotalText(state, party, type, period) {
    if (!party) return null;
    const totals = FinanceCore.partyTotalsForRange(state, period.start, period.end, party, type);
    if (!totals.count) return `Não encontrei movimentações de *${party}* ${periodLabel(period)}.`;
    const lines = [`*${FinanceCore.titleCase(party)} — ${periodLabel(period)}*`];
    if (totals.income) lines.push(`Recebido: ${FinanceCore.fmtBRL(totals.income)}`);
    if (totals.expense) lines.push(`Pago: ${FinanceCore.fmtBRL(totals.expense)}`);
    lines.push(`Lançamentos: ${totals.count}`);
    return lines.join("\n");
  }

  function cashFlowText(state, days = 30) {
    const projection = FinanceCore.cashProjection(state, days);
    return [
      `*Projeção de caixa — ${projection.horizon} dias*`,
      `Saldo atual estimado: ${FinanceCore.fmtBRL(projection.currentBalance)}`,
      `Receitas recorrentes projetadas: ${FinanceCore.fmtBRL(projection.projectedIncome)}`,
      `Despesas recorrentes projetadas: ${FinanceCore.fmtBRL(projection.projectedExpense)}`,
      `Saldo projetado: ${FinanceCore.fmtBRL(projection.projectedBalance)}`,
      "",
      projection.projectedBalance >= 0
        ? "A projeção permanece positiva com base apenas nas recorrências cadastradas."
        : "A projeção indica saldo negativo. Revise vencimentos e necessidade de capital de giro.",
      "_Projeção gerencial: lançamentos futuros não cadastrados não estão incluídos._",
    ].join("\n");
  }

  async function updateLastFromText(message, state) {
    const last = state.transactions?.[0];
    if (!last) return { handled: true, text: "Não há lançamentos para corrigir." };
    const value = normalize(message);
    const amount = LocalFinanceEngine.extractAmount(message);
    if (/\b(valor|foi|era)\b/.test(value) && amount) {
      await Store.updateTransaction(state, last.id, { amount });
      return { handled: true, text: `Valor do último lançamento alterado para *${FinanceCore.fmtBRL(amount)}*.` };
    }
    const categoryMatch = message.match(/categoria\s+(?:para|como)\s+(.+)/i);
    if (categoryMatch) {
      const category = categoryFromText(categoryMatch[1], last.type, state.customCategories);
      let key = category.category;
      if (category.categoryLabel && !state.customCategories?.[key]) key = await Store.addCustomCategory(state, key, category.categoryLabel, [category.categoryLabel]);
      await Store.updateTransaction(state, last.id, { category: key });
      return { handled: true, text: `Categoria do último lançamento alterada para *${FinanceCore.labelFor(key, state.customCategories)}*.` };
    }
    return { handled: true, text: "Diga o que deseja corrigir. Exemplos: “o último valor foi 500” ou “mude a categoria do último para marketing”." };
  }

  async function continueSession(text, state, session) {
    if (session.intent === "CREATE_TRANSACTION") return continueTransaction(text, state, session);
    if (session.intent === "CREATE_RECURRING") return continueRecurring(text, state, session);
    if (session.intent === "CREATE_BUDGET") return continueBudget(text, state, session);
    if (session.intent === "SET_PRODUCT_PRICE") return continueProductPrice(text, state, session);
    if (session.intent === "CREATE_PRODUCT_SALE") return continueProductSale(text, state, session);
    if (session.intent === "CREATE_RECIPE") return continueRecipe(text, state, session);
    if (session.intent === "PRODUCE_PRODUCT" || session.intent === "ASK_PRODUCTION_REQUIREMENTS") return continueProduction(text, state, session);
    if (session.intent === "STOCK_MOVEMENT") return continueStockMovement(text, state, session);
    if (session.intent === "CLARIFY_AMOUNT") return continueAmountClarification(text, state, session);
    if (session.intent === "ASK_PRODUCT_PRICE") {
      if (no(text)) { await saveSession(state, null); return { handled: true, text: "Consulta cancelada." }; }
      await saveSession(state, null);
      return { handled: true, text: productPriceText(state, text) || `Não encontrei preço cadastrado para *${text}*.` };
    }
    if (session.intent === "SIMULATE_PURCHASE" || session.intent === "SIMULATE_HIRING") {
      if (no(text)) { await saveSession(state, null); return { handled: true, text: "Simulação cancelada." }; }
      const amount = LocalFinanceEngine.extractAmount(text);
      if (!amount) return { handled: true, text: "Informe um valor válido para a simulação." };
      await saveSession(state, null);
      return { handled: true, text: session.intent === "SIMULATE_HIRING" ? Advisor.simulateHiring(state, amount) : Advisor.simulatePurchase(state, amount) };
    }
    if (session.intent === "ASK_PARTY_TOTAL" || session.intent === "ASK_CATEGORY_TOTAL") {
      if (no(text)) { await saveSession(state, null); return { handled: true, text: "Consulta cancelada." }; }
      await saveSession(state, null);
      const period = session.period || LocalFinanceEngine.periodFromText("este mês");
      const response = session.intent === "ASK_PARTY_TOTAL"
        ? partyTotalText(state, text, session.type, period)
        : categoryTotalText(state, text, session.type, period);
      return { handled: true, text: response };
    }
    return { handled: false };
  }

  async function handle(text, state) {
    const message = String(text || "").trim();
    if (!message) return { handled: true, text: "Escreva uma movimentação ou pergunta financeira." };
    const session = sessionFrom(state);
    if (session) return continueSession(message, state, session);

    const value = normalize(message);
    if (/\b(corrigir|alterar|mudar|na verdade)\b.*\b(ultimo|último|lancamento|lançamento)\b|^na verdade foi\b/.test(value)) return updateLastFromText(message, state);

    const result = LocalFinanceEngine.classify(message, state);
    const { intent, entities = {}, period } = result;
    switch (intent) {
      case "CREATE_TRANSACTION": return beginTransaction(state, entities, "local");
      case "CREATE_RECURRING": return beginRecurring(state, entities);
      case "CREATE_BUDGET": return beginBudget(state, entities);
      case "CREATE_RECIPE": return beginRecipe(state, entities);
      case "PRODUCE_PRODUCT": return beginProduction(state, entities);
      case "ASK_PRODUCTION_REQUIREMENTS": return beginProduction(state, entities, { previewOnly: true });
      case "LIST_RECIPES": return { handled: true, text: listRecipesText(state), quickReplies: ["Criar ficha técnica", "Produzir produto", "Meu estoque"] };
      case "STOCK_ENTRY": return beginStockMovement(state, { ...entities, type: "in" });
      case "STOCK_EXIT": return beginStockMovement(state, { ...entities, type: "out" });
      case "ADJUST_STOCK": return beginStockMovement(state, { ...entities, type: "adjustment" });
      case "ASK_STOCK": {
        const response = stockProductText(state, entities.product);
        return { handled: true, text: response || `Não encontrei *${entities.product || "esse produto"}* no estoque.`, quickReplies: ["Ver estoque", "Entrada de estoque"] };
      }
      case "LIST_STOCK": return { handled: true, text: stockSummaryText(state), quickReplies: ["Produtos com estoque baixo", "Entrada de estoque", "Meus produtos"] };
      case "LIST_LOW_STOCK": return { handled: true, text: lowStockText(state), quickReplies: ["Ver estoque", "Entrada de estoque"] };
      case "SET_PRODUCT_PRICE": return beginProductPrice(state, entities);
      case "CREATE_PRODUCT_SALE": return beginProductSale(state, entities);
      case "CLARIFY_AMOUNT": return beginAmountClarification(state, entities);
      case "ASK_PRODUCT_PRICE": {
        const response = productPriceText(state, entities.product);
        if (response) return { handled: true, text: response, quickReplies: ["Meus produtos", "Registrar venda"] };
        await saveSession(state, { intent: "ASK_PRODUCT_PRICE" });
        return { handled: true, text: "Qual produto deseja consultar?", quickReplies: ["Cancelar"] };
      }
      case "LIST_PRODUCTS": {
        const products = (state.products || []).filter((product) => product.active !== false);
        return { handled: true, text: products.length
          ? ["*Catálogo local de produtos*", ...products.map((product) => { const stock = product.trackStock === false ? "sem controle" : `${Number(product.stockQuantity || 0).toLocaleString("pt-BR")} ${product.unit}`; return `• ${product.name}: ${product.unitPrice ? FinanceCore.fmtBRL(product.unitPrice) : "sem preço"} · estoque ${stock}`; })].join("\n")
          : "Nenhum produto foi cadastrado. Diga, por exemplo: “tenho 50 picolés em estoque” ou “vendo meus picolés a 4 reais”.", quickReplies: ["Cadastrar preço", "Entrada de estoque", "Registrar venda"] };
      }
      case "REMOVE_PRODUCT": {
        if (!entities.product) return { handled: true, text: "Informe qual produto deseja remover do catálogo." };
        const removed = await Store.removeProduct(state, entities.product);
        return { handled: true, text: removed ? `Produto removido do catálogo: *${removed.name}*.` : `Não encontrei *${entities.product}* no catálogo.` };
      }
      case "ASK_FINANCIAL_SUMMARY": return { handled: true, text: summaryText(state, period), quickReplies: ["Ver DRE", "Ver riscos", "Registrar despesa"] };
      case "ASK_BALANCE": return { handled: true, text: `O saldo acumulado estimado é *${FinanceCore.fmtBRL(FinanceCore.allTimeBalance(state))}*. Ele considera o saldo inicial e todos os lançamentos registrados.` };
      case "ASK_EXPENSES": {
        const metrics = FinanceCore.metricsForRange(state, period.start, period.end);
        return { handled: true, text: `As despesas ${periodLabel(period)} somam *${FinanceCore.fmtBRL(metrics.expense)}* em *${metrics.count} lançamento(s)*.` };
      }
      case "ASK_REVENUE": {
        const metrics = FinanceCore.metricsForRange(state, period.start, period.end);
        return { handled: true, text: `As receitas ${periodLabel(period)} somam *${FinanceCore.fmtBRL(metrics.income)}* em *${metrics.count} lançamento(s)*.` };
      }
      case "ASK_PROFIT": {
        const metrics = FinanceCore.metricsForRange(state, period.start, period.end);
        return { handled: true, text: `O resultado gerencial ${periodLabel(period)} é *${FinanceCore.fmtBRL(metrics.result)}*, com margem de *${FinanceCore.fmtPct(metrics.margin)}*.` };
      }
      case "ASK_CATEGORY_TOTAL": {
        const response = categoryTotalText(state, entities.category, entities.type, period);
        if (response) return { handled: true, text: response };
        await saveSession(state, { intent, period, type: entities.type || null });
        return { handled: true, text: "Qual categoria deseja consultar?" };
      }
      case "ASK_PARTY_TOTAL": {
        const response = partyTotalText(state, entities.party, entities.type, period);
        if (response) return { handled: true, text: response };
        await saveSession(state, { intent, period, type: entities.type || null });
        return { handled: true, text: "Qual cliente ou fornecedor deseja consultar?" };
      }
      case "ASK_DRE": return { handled: true, text: Advisor.managementStatement(state) };
      case "ASK_CASH_FLOW": return { handled: true, text: cashFlowText(state, entities.amount || 30) };
      case "SIMULATE_PURCHASE": {
        if (entities.amount) return { handled: true, text: Advisor.simulatePurchase(state, entities.amount) };
        await saveSession(state, { intent });
        return { handled: true, text: "Qual é o valor da compra ou investimento?" };
      }
      case "SIMULATE_HIRING": {
        if (entities.amount) return { handled: true, text: Advisor.simulateHiring(state, entities.amount) };
        await saveSession(state, { intent });
        return { handled: true, text: "Qual será o custo mensal total estimado da contratação?" };
      }
      case "IDENTIFY_RISK": return { handled: true, text: Advisor.formatMessage(Advisor.generateInsights(state), { intro: "*Riscos e prioridades identificados*", limit: 5 }) };
      case "IDENTIFY_ANOMALY": {
        const duplicates = FinanceCore.duplicateCandidates(state);
        return { handled: true, text: duplicates.length ? `Encontrei *${duplicates.length}* possível(is) duplicidade(s). Revise os lançamentos com mesmo valor, descrição e data.` : "Não encontrei lançamentos possivelmente duplicados pelos critérios atuais." };
      }
      case "LIST_RECURRING": {
        if (!state.recurring?.length) return { handled: true, text: "Nenhuma recorrência foi cadastrada." };
        return { handled: true, text: ["*Recorrências cadastradas*", ...state.recurring.map((item) => `• ${item.description}: ${FinanceCore.fmtBRL(item.amount)} — dia ${item.dueDay || 1}`)].join("\n") };
      }
      case "LIST_BUDGETS": {
        const entries = Object.entries(state.budgets || {});
        return { handled: true, text: entries.length ? ["*Orçamentos mensais*", ...entries.map(([category, amount]) => `• ${FinanceCore.labelFor(category, state.customCategories)}: ${FinanceCore.fmtBRL(amount)}`)].join("\n") : "Nenhum orçamento foi definido." };
      }
      case "REMOVE_BUDGET": {
        if (!entities.category) return { handled: true, text: "Informe a categoria do orçamento que deseja remover." };
        const category = FinanceCore.resolveCategory(entities.category, "expense", state.customCategories);
        if (!(category in (state.budgets || {}))) return { handled: true, text: "Não encontrei orçamento nessa categoria." };
        await Store.removeBudget(state, category);
        return { handled: true, text: `Orçamento de *${FinanceCore.labelFor(category, state.customCategories)}* removido.` };
      }
      case "UNDO_LAST": {
        const removed = await Store.removeLast(state);
        return { handled: true, text: removed ? `Lançamento removido: *${removed.description}* — ${FinanceCore.fmtBRL(removed.amount)}.` : "Não há lançamentos para desfazer." };
      }
      case "ASK_HELP": return { handled: false };
      case "GREETING": return { handled: false };
      default: return { handled: false, fallback: "Ainda não entendi com segurança. Você pode dizer: “paguei 450 de energia”, “vendi 10 picolés a 4 reais cada”, “vendo meus picolés a 4 reais”, “entraram 20 picolés no estoque” ou “quanto gastei este mês?”." };
    }
  }

  async function beginFromIntent(intent, state, provider = "ai") {
    if (!intent || intent.intent !== "CREATE_TRANSACTION") return { handled: false };
    const entities = intent.entities || {};
    const type = entities.type === "income" ? "income" : "expense";
    const category = categoryFromText(entities.category, type, state.customCategories);
    return beginTransaction(state, {
      type,
      amount: entities.amount,
      description: entities.description || entities.party || "",
      party: entities.party || "",
      category: category.category,
      categoryLabel: category.categoryLabel,
      date: entities.date || new Date().toISOString(),
      paymentMethod: entities.paymentMethod || "",
    }, provider);
  }

  return {
    handle,
    beginFromIntent,
    clearSession: (state) => saveSession(state, null),
    summaryText,
    cashFlowText,
  };
})();
