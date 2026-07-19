/**
 * Motor de linguagem financeira 100% local.
 * Classifica intenções, extrai entidades e conduz ambiguidades sem rede,
 * chave de API ou modelo generativo.
 */
const LocalFinanceEngine = (() => {
  const normalize = FinanceCore.normalize;
  const MONTHS = {
    janeiro: 0, fevereiro: 1, marco: 2, abril: 3, maio: 4, junho: 5,
    julho: 6, agosto: 7, setembro: 8, outubro: 9, novembro: 10, dezembro: 11,
  };

  const EXPENSE_VERBS = [
    "paguei", "pagar", "pago", "gastei", "gastar", "comprei", "comprar", "quite", "quitei",
    "desembolsei", "transferi", "despesa", "custo", "conta", "boleto", "debito",
  ];
  const INCOME_VERBS = [
    "recebi", "receber", "recebido", "entrou", "entrada", "faturei", "faturamento", "vendi", "venda",
    "ganhei", "receita", "pagamento recebido", "cliente pagou", "vendeu", "vendemos",
  ];
  const PRICE_VERBS = ["vendo", "ofereco", "cobro", "preco", "valor", "custa", "sai por"];

  const PAYMENT_METHODS = {
    pix: "PIX",
    dinheiro: "Dinheiro",
    especie: "Dinheiro",
    debito: "Cartão de débito",
    credito: "Cartão de crédito",
    boleto: "Boleto",
    transferencia: "Transferência",
    ted: "Transferência",
    doc: "Transferência",
  };

  const NUMBER_WORDS = {
    zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
    seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
    treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16,
    dezassete: 17, dezessete: 17, dezoito: 18, dezenove: 19,
    vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60,
    setenta: 70, oitenta: 80, noventa: 90,
    cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400,
    quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900,
  };

  function includesAny(text, words) {
    return words.some((word) => text.includes(normalize(word)));
  }

  function canonicalize(text) {
    return normalize(text)
      .replace(/\b(vendeo|vendeu|vendir)\b/g, "vendeu")
      .replace(/\b(picol[eé]s?)\b/g, (match) => match.startsWith("picole") ? match : "picole")
      .replace(/\b(reaiszinhos?|conto)\b/g, "reais")
      .replace(/\b(to|estou) vendendo\b/g, "vendo")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseNumberWords(text) {
    const tokens = normalize(text).split(/\s+/).filter(Boolean);
    let total = 0;
    let current = 0;
    let found = false;
    for (const token of tokens) {
      if (token === "e") continue;
      if (token === "mil") {
        found = true;
        total += (current || 1) * 1000;
        current = 0;
        continue;
      }
      if (!(token in NUMBER_WORDS)) break;
      found = true;
      current += NUMBER_WORDS[token];
    }
    return found ? total + current : null;
  }

  function extractAmount(text) {
    const source = String(text || "");
    const candidates = source.match(/(?:r\$\s*)?(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*(?:reais|real|conto))?/gi) || [];
    for (const candidate of candidates) {
      const amount = FinanceCore.parseAmount(candidate);
      if (amount != null && amount > 0) return amount;
    }
    const words = source.match(/\b([\p{L}\s-]+?)\s+(?:reais|real|conto)\b/iu);
    if (words?.[1]) {
      const amount = parseNumberWords(words[1].trim().split(/\s+/).slice(-8).join(" "));
      if (amount != null && amount > 0) return amount;
    }
    return null;
  }

  function extractAllNumericAmounts(text) {
    const source = String(text || "");
    return (source.match(/(?:r\$\s*)?(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi) || [])
      .map((candidate) => FinanceCore.parseAmount(candidate))
      .filter((value) => Number.isFinite(value) && value > 0);
  }

  function extractDate(text, reference = new Date()) {
    const value = normalize(text);
    const now = new Date(reference);
    now.setHours(12, 0, 0, 0);
    if (/\banteontem\b/.test(value)) now.setDate(now.getDate() - 2);
    else if (/\bontem\b/.test(value)) now.setDate(now.getDate() - 1);
    else if (/\bamanha\b/.test(value)) now.setDate(now.getDate() + 1);

    const brDate = String(text || "").match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/);
    if (brDate) {
      const year = brDate[3] ? Number(brDate[3].length === 2 ? `20${brDate[3]}` : brDate[3]) : now.getFullYear();
      const parsed = new Date(year, Number(brDate[2]) - 1, Number(brDate[1]), 12);
      if (parsed.getFullYear() === year && parsed.getMonth() === Number(brDate[2]) - 1 && parsed.getDate() === Number(brDate[1])) return parsed.toISOString();
    }
    return now.toISOString();
  }

  function extractPaymentMethod(text) {
    const value = normalize(text);
    for (const [key, label] of Object.entries(PAYMENT_METHODS)) if (value.includes(key)) return label;
    if (value.includes("cartao")) return "Cartão";
    return "";
  }

  function extractInstallments(text) {
    const value = normalize(text);
    const match = value.match(/(?:em\s+)?(\d{1,2})\s*(?:x|vezes|parcelas)/);
    const installments = match ? Number(match[1]) : null;
    return installments && installments >= 2 && installments <= 60 ? installments : null;
  }

  function extractDueDay(text) {
    const value = normalize(text);
    const match = value.match(/(?:dia|vence(?:r|ndo)?\s+(?:no\s+dia)?)\s*(\d{1,2})\b/);
    const day = match ? Number(match[1]) : null;
    return day && day >= 1 && day <= 31 ? day : null;
  }

  function inferType(text) {
    const value = canonicalize(text);
    const expense = includesAny(value, EXPENSE_VERBS);
    const income = includesAny(value, INCOME_VERBS);
    if (expense && !income) return "expense";
    if (income && !expense) return "income";
    if (/\b(para pagar|a pagar|vencimento|fornecedor)\b/.test(value)) return "expense";
    if (/\b(a receber|cliente|recebimento)\b/.test(value)) return "income";
    return null;
  }

  function cleanDescription(text, type) {
    let output = String(text || "")
      .replace(/\b(?:quero|gostaria de|preciso|pode|por favor)\b/gi, " ")
      .replace(/\b(?:registrar|cadastrar|lançar|lancar|adicionar|anotar)\b/gi, " ")
      .replace(/\b(?:uma?|nova?)\s+(?:despesa|receita|movimenta(?:ção|cao)|entrada|saída|saida)\b/gi, " ")
      .replace(/^(?:eu\s+)?(?:paguei|gastei|comprei|quitei|desembolsei|transferi|recebi|entrou|faturei|vendi|ganhei)\s+/i, "")
      .replace(/^(?:um|uma|o|a)\s+/i, "")
      .replace(/\b(?:em\s+)?\d{1,2}\s*(?:x|vezes|parcelas)\b/gi, " ")
      .replace(/(?:r\$\s*)?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|(?:r\$\s*)?\d+(?:[.,]\d{1,2})?/gi, " ")
      .replace(/\b(?:reais|real|hoje|ontem|anteontem|amanhã|amanha|no pix|via pix|em dinheiro|no cartão|no cartao|por boleto)\b/gi, " ")
      .replace(/\b(?:fixa|fixo|mensal|recorrente|todo mês|todo mes)\b/gi, " ")
      .replace(/\s{2,}/g, " ")
      .replace(/\b(?:de|em|por|no|na)\s*$/i, "")
      .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "")
      .trim();
    output = output.replace(/^(?:para|pra|ao|à|a|de|do|da|no|na|com)\s+/i, "");
    if (!output) return type === "income" ? "Receita" : "Despesa";
    return output.charAt(0).toUpperCase() + output.slice(1);
  }

  function cleanRecurringDescription(text, type) {
    let output = String(text || "")
      .replace(/\b(?:despesa|gasto|custo|receita|recebimento|entrada)\b/gi, " ")
      .replace(/\b(?:fixa|fixo|recorrente|mensal|todo mês|todo mes)\b/gi, " ")
      .replace(/\b(?:vence(?:r|ndo)?\s+)?(?:no\s+)?dia\s+\d{1,2}\b/gi, " ")
      .replace(/\b(?:em\s+)?\d{1,2}\s*(?:x|vezes|parcelas)\b/gi, " ")
      .replace(/(?:r\$\s*)?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|(?:r\$\s*)?\d+(?:[.,]\d{1,2})?/gi, " ")
      .replace(/\b(?:reais|real)\b/gi, " ")
      .replace(/\s{2,}/g, " ").trim()
      .replace(/^(?:(?:de|do|da|com|para)\s+)+/i, "")
      .replace(/\s+(?:de|do|da|com|para)\s*$/i, "").trim();
    if (type === "income") output = output.replace(/^cliente\s+/i, "Cliente ");
    return output ? output.charAt(0).toUpperCase() + output.slice(1) : (type === "income" ? "Receita recorrente" : "Despesa recorrente");
  }

  function extractParty(text, type) {
    const source = String(text || "").trim();
    const cleanup = (value) => FinanceCore.titleCase(String(value || "")
      .replace(/(?:r\$\s*)?\d[\d.,]*/g, " ")
      .replace(/\b(?:reais|real|hoje|ontem|anteontem|no pix|via pix|em dinheiro|no cartao|no cartão|por boleto|em \d+x|dia \d{1,2})\b/gi, " ")
      .replace(/[?.,;:]+$/g, "").replace(/\s{2,}/g, " ").trim());

    if (type === "income") {
      const client = source.match(/\b(?:do|da|de)\s+cliente\s+([\p{L}\d][\p{L}\d\s.&'-]{1,80}?)(?=\s+(?:dia|no|via|em|hoje|ontem|r\$|por)\b|[?.,;:]|$)/iu);
      if (client?.[1]) return cleanup(client[1]);
      const from = source.match(/^(?:eu\s+)?(?:recebi|entrou|faturei|vendi|ganhei).*?\b(?:do|da|de)\s+([\p{L}\d][\p{L}\d\s.&'-]{1,80}?)(?=\s+(?:dia|no|via|em|hoje|ontem|r\$|por)\b|[?.,;:]|$)/iu);
      return from?.[1] ? cleanup(from[1]) : "";
    }
    const explicit = source.match(/\b(?:para|ao|à)\s+(?:o\s+|a\s+)?([\p{L}\d][\p{L}\d\s.&'-]{1,80}?)(?=\s+(?:dia|no|via|em|hoje|ontem|r\$|por)\b|[?.,;:]|$)/iu);
    if (explicit?.[1]) return cleanup(explicit[1]);
    const payment = source.match(/^(?:eu\s+)?(?:paguei|quitei|transferi)\s+(?:para\s+|ao\s+|à\s+|a\s+)?([\p{L}\d][\p{L}\d\s.&'-]{1,80}?)(?=\s+(?:dia|no|via|em|hoje|ontem|r\$|por)\b|[?.,;:]|$)/iu);
    return payment?.[1] ? cleanup(payment[1]) : "";
  }

  function cleanProductName(raw) {
    let product = String(raw || "")
      .replace(/\b(?:meu|minha|meus|minhas|o|a|os|as|um|uma|uns|umas|produto|produtos|unidade|unidades)\b/gi, " ")
      .replace(/\b(?:cada|a unidade|por unidade)\b/gi, " ")
      .replace(/[?.,;:]+$/g, "")
      .replace(/\s{2,}/g, " ").trim();
    product = product.replace(/^(?:de|do|da)\s+/i, "").trim();
    return product ? FinanceCore.titleCase(product).slice(0, 100) : "";
  }

  function extractUnitPrice(text) {
    const source = String(text || "");
    const patterns = [
      /(?:a|por|de)\s*(?:r\$\s*)?([\d.]+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:reais?|cada|a unidade|por unidade)?\b/i,
      /(?:r\$\s*)?([\d.]+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:reais?\s*)?(?:cada|a unidade|por unidade)\b/i,
    ];
    for (const pattern of patterns) {
      const match = source.match(pattern);
      const price = match?.[1] ? FinanceCore.parseAmount(match[1]) : null;
      if (price && price > 0) return price;
    }
    const wordMatch = source.match(/(?:a|por|de)\s+([\p{L}\s-]+?)\s+(?:reais?|cada|a unidade|por unidade)\b/iu);
    if (wordMatch?.[1]) {
      const price = parseNumberWords(wordMatch[1]);
      if (price && price > 0) return price;
    }
    return null;
  }

  function extractQuantity(text) {
    const value = canonicalize(text);
    const digitPatterns = [
      /\b(?:vendi|vendeu|vendemos|foram vendidos?|sairam|fiz(?:emos)? uma venda de)\s+(\d{1,5})\b/,
      /\b(\d{1,5})\s+(?:unidades?\s+de\s+)?[a-z]/,
      /\bquantidade\s*(?:de|:)?\s*(\d{1,5})\b/,
    ];
    for (const pattern of digitPatterns) {
      const match = value.match(pattern);
      const quantity = match ? Number(match[1]) : null;
      if (quantity && quantity > 0 && quantity <= 100000) return quantity;
    }
    const wordPattern = value.match(/\b(?:vendi|vendeu|vendemos)\s+([a-z\s-]+?)\s+[a-z]/);
    if (wordPattern?.[1]) {
      const quantity = parseNumberWords(wordPattern[1]);
      if (quantity && quantity > 0) return quantity;
    }
    return null;
  }

  function extractStockQuantity(text) {
    const source = canonicalize(text);
    const patterns = [
      /(?:estoque\s+(?:de|do|da)\s+.+?\s+(?:e|esta|ficou|para))\s*(\d+(?:[.,]\d+)?)/,
      /(?:entraram|chegaram|recebi|adicionei|adicionar|repor|reposicao|dei baixa(?: em)?|dar baixa(?: em)?|baixar|retirei|saiu|sairam|perdi|consumi|tenho|ajustar|ajuste)\s+(\d+(?:[.,]\d+)?)/,
      /\b(\d+(?:[.,]\d+)?)\s*(?:unidades?|itens?|caixas?|pacotes?|kg|quilos?|litros?|l)\b/,
      /\bpara\s+(\d+(?:[.,]\d+)?)\s*(?:unidades?|itens?)?\b/,
    ];
    for (const pattern of patterns) {
      const match = source.match(pattern);
      if (!match?.[1]) continue;
      const quantity = FinanceCore.parseAmount(match[1]);
      if (quantity != null && quantity >= 0 && quantity <= 1000000) return quantity;
    }
    return null;
  }

  function extractStockProductName(text, state = {}) {
    const value = canonicalize(text);
    const known = (state.products || [])
      .filter((product) => product.active !== false)
      .sort((a, b) => normalize(b.name).length - normalize(a.name).length)
      .find((product) => value.includes(normalize(product.name)));
    if (known) return known.name;

    const source = String(text || "").trim();
    const patterns = [
      /(?:estoque|saldo)\s+(?:de|do|da)\s+(.+?)(?=\s+(?:e|é|esta|está|ficou|para)\s+\d|[?.,;:]|$)/iu,
      /(?:quantos?|quantas?)\s+(?:unidades?\s+de\s+)?(.+?)\s+(?:eu\s+)?tenho(?:\s+em\s+estoque)?[?.,;:]?$/iu,
      /(?:entraram|chegaram|recebi|adicionei|adicionar|repor|reposi[cç][aã]o\s+de|dei\s+baixa\s+em|dar\s+baixa\s+em|baixar|retirei|saiu|sa[ií]ram|perdi|consumi|tenho)\s+(?:\d+(?:[.,]\d+)?\s+)?(?:unidades?\s+de\s+)?(.+?)(?=\s+(?:no|na|em|para|a|por|de)\s+(?:estoque|r\$|\d)|[?.,;:]|$)/iu,
      /(?:ajustar|ajuste)\s+(?:o\s+)?estoque\s+(?:de|do|da)?\s*(.+?)(?=\s+(?:para|em)\s+\d|[?.,;:]|$)/iu,
    ];
    for (const pattern of patterns) {
      const match = source.match(pattern);
      if (match?.[1]) return cleanProductName(match[1]);
    }
    return "";
  }

  function extractProductName(text) {
    const source = String(text || "").trim();
    const patterns = [
      /^(?:eu\s+)?(?:vendo|ofereço|ofereco|cobro)\s+(.+?)(?=\s+(?:a|por|de)\s+(?:r\$\s*)?(?:\d|[\p{L}])|[?.,;:]|$)/iu,
      /^(?:eu\s+)?(?:vendi|vendeu|vendemos|foram vendidos?|saíram|sairam)\s+(?:\d+\s+)?(?:unidades?\s+de\s+)?(.+?)(?=\s+(?:a|por|de)\s+(?:r\$\s*)?\d|\s+(?:cada|a unidade)|[?.,;:]|$)/iu,
      /(?:preço|preco|valor)\s+(?:do|da|de)\s+(.+?)(?=[?.,;:]|$)/iu,
      /(?:quanto custa|qual (?:é )?o preço|qual (?:e )?o preco)\s+(?:do|da|de|o|a)?\s*(.+?)(?=[?.,;:]|$)/iu,
    ];
    for (const pattern of patterns) {
      const match = source.match(pattern);
      if (match?.[1]) return cleanProductName(match[1]);
    }
    return "";
  }

  function findProductInState(state, name) {
    const query = normalize(name);
    if (!query) return null;
    const products = (Array.isArray(state?.products) ? state.products : [])
      .filter((product) => product.active !== false)
      .map((product) => ({ product, target: normalize(product.name) }))
      .sort((a, b) => b.target.length - a.target.length);
    return products.find((item) => item.target === query)?.product
      || products.find((item) => item.target.includes(query) || query.includes(item.target))?.product
      || null;
  }

  function extractCommerce(text, state = {}) {
    const value = canonicalize(text);
    const product = extractProductName(text);
    const quantity = extractQuantity(text);
    let unitPrice = extractUnitPrice(text);
    const knownProduct = findProductInState(state, product);
    if (!unitPrice && knownProduct?.unitPrice) unitPrice = Number(knownProduct.unitPrice);
    const pastSale = /\b(vendi|vendeu|vendemos|foram vendidos?|sairam|fiz uma venda)\b/.test(value);
    const priceDeclaration = /\b(vendo|ofereco|cobro|meu preco|meu valor)\b/.test(value) && !pastSale;
    return {
      product,
      quantity,
      unitPrice,
      total: quantity && unitPrice ? Number((quantity * unitPrice).toFixed(2)) : null,
      pastSale,
      priceDeclaration,
      knownProduct,
    };
  }


  function parseQuantityUnitProduct(segment, state = {}) {
    const source = String(segment || "").trim()
      .replace(/^[,;:\s]+|[,;:\s]+$/g, "")
      .replace(/^(?:e|mais)\s+/i, "");
    if (!source) return null;
    const match = source.match(/^(?:aproximadamente\s+|cerca\s+de\s+)?(\d+(?:[.,]\d+)?)\s*(kg|quilos?|quilogramas?|g|gramas?|litros?|l|ml|mililitros?|unidades?|un|und|caixas?|cx|pacotes?|pct)?\s*(?:de\s+)?(.+)$/i);
    if (!match) return null;
    const quantity = FinanceCore.parseAmount(match[1]);
    if (!quantity || quantity <= 0) return null;
    const rawProduct = cleanProductName(match[3]);
    const known = findProductInState(state, rawProduct);
    const unit = FinanceCore.normalizeUnit(match[2] || known?.unit || "unidade");
    return {
      product: known?.name || rawProduct,
      productId: known?.id || null,
      quantity,
      unit,
    };
  }

  function extractRecipeDeclaration(text, state = {}) {
    const source = String(text || "").trim();
    const match = source.match(/(?:para\s+)?(?:produzir|fazer|fabricar|preparar)\s+(\d+(?:[.,]\d+)?)\s*(kg|quilos?|g|gramas?|litros?|l|ml|unidades?|un|und|caixas?|pacotes?)?\s+(?:de\s+)?(.+?)\s+(?:eu\s+)?(?:uso|utilizo|preciso\s+de|gasto|consumo|vai|leva)\s+(.+)$/iu);
    if (!match) return null;
    const yieldQuantity = FinanceCore.parseAmount(match[1]);
    const productName = cleanProductName(match[3]);
    const outputProduct = findProductInState(state, productName);
    const yieldUnit = FinanceCore.normalizeUnit(match[2] || outputProduct?.unit || "unidade");
    const ingredientText = match[4]
      .replace(/\s+e\s+(?=\d)/gi, ",")
      .replace(/;\s*/g, ",");
    const ingredients = ingredientText.split(",")
      .map((part) => parseQuantityUnitProduct(part, state))
      .filter(Boolean);
    return {
      product: outputProduct?.name || productName,
      productId: outputProduct?.id || null,
      yieldQuantity,
      yieldUnit,
      ingredients,
    };
  }

  function extractRecipeIngredient(text, state = {}) {
    return parseQuantityUnitProduct(text, state);
  }

  function extractProductionCommand(text, state = {}) {
    const source = String(text || "").trim();
    const value = canonicalize(source);
    const match = source.match(/(?:produzi|produzimos|fabriquei|fabricamos|fiz|fizemos|preparei|preparamos)\s+(\d+(?:[.,]\d+)?)\s*(kg|quilos?|g|gramas?|litros?|l|ml|unidades?|un|und|caixas?|pacotes?)?\s+(?:de\s+)?(.+?)(?:[?.,;:]|$)/iu);
    if (!match) return null;
    const quantity = FinanceCore.parseAmount(match[1]);
    const rawProduct = cleanProductName(match[3]);
    const known = findProductInState(state, rawProduct);
    return {
      product: known?.name || rawProduct,
      productId: known?.id || null,
      quantity,
      unit: FinanceCore.normalizeUnit(match[2] || known?.unit || "unidade"),
      productionCue: /\b(produzi|produzimos|fabriquei|fabricamos|preparei|preparamos)\b/.test(value),
    };
  }

  function periodFromText(text, reference = new Date()) {
    const value = normalize(text);
    const now = new Date(reference);
    now.setHours(0, 0, 0, 0);
    const dayStart = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
    if (/\bhoje\b/.test(value)) return { start: dayStart(now), end: addDays(now, 1), label: "hoje" };
    if (/\banteontem\b/.test(value)) return { start: addDays(now, -2), end: addDays(now, -1), label: "anteontem" };
    if (/\bontem\b/.test(value)) return { start: addDays(now, -1), end: dayStart(now), label: "ontem" };
    const lastDays = value.match(/(?:ultimos|últimos)\s+(\d{1,3})\s+dias/);
    if (lastDays) {
      const days = Math.min(365, Math.max(1, Number(lastDays[1])));
      return { start: addDays(now, -(days - 1)), end: addDays(now, 1), label: `últimos ${days} dias` };
    }
    const weekDay = (now.getDay() + 6) % 7;
    const thisWeekStart = addDays(now, -weekDay);
    if (/\b(?:esta|essa) semana\b|\bsemana atual\b/.test(value)) return { start: thisWeekStart, end: addDays(thisWeekStart, 7), label: "esta semana" };
    if (/\bsemana passada\b|\bultima semana\b/.test(value)) return { start: addDays(thisWeekStart, -7), end: thisWeekStart, label: "semana passada" };
    if (/\b(?:este|esse) ano\b|\bano atual\b/.test(value)) return { start: new Date(now.getFullYear(), 0, 1), end: new Date(now.getFullYear() + 1, 0, 1), label: `ano de ${now.getFullYear()}` };
    if (/\bano passado\b|\bultimo ano\b/.test(value)) return { start: new Date(now.getFullYear() - 1, 0, 1), end: new Date(now.getFullYear(), 0, 1), label: `ano de ${now.getFullYear() - 1}` };
    for (const [monthName, month] of Object.entries(MONTHS)) {
      if (!value.includes(monthName)) continue;
      const yearMatch = value.match(/\b(20\d{2})\b/);
      let year = yearMatch ? Number(yearMatch[1]) : now.getFullYear();
      if (!yearMatch && month > now.getMonth()) year -= 1;
      return { start: new Date(year, month, 1), end: new Date(year, month + 1, 1), label: `${monthName} de ${year}` };
    }
    if (/\bmes passado\b|\bultimo mes\b/.test(value)) return { start: new Date(now.getFullYear(), now.getMonth() - 1, 1), end: new Date(now.getFullYear(), now.getMonth(), 1), label: "mês passado" };
    return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth() + 1, 1), label: "este mês" };
  }

  function querySubject(text, kind) {
    const source = String(text || "").trim();
    const patterns = kind === "party"
      ? [/(?:para|ao|à|do|da|de)\s+(.+?)(?=\s+(?:neste|nesse|este|esse|no|em|durante|hoje|ontem|mês|mes|ano|semana)\b|[?.,]|$)/i]
      : [/(?:com|em|da categoria|de categoria)\s+(.+?)(?=\s+(?:neste|nesse|este|esse|no|durante|hoje|ontem|mês|mes|ano|semana)\b|[?.,]|$)/i];
    for (const pattern of patterns) {
      const match = source.match(pattern);
      if (match?.[1]) return match[1].trim();
    }
    return "";
  }

  function classify(text, state = {}) {
    const message = String(text || "").trim();
    const value = canonicalize(message);
    const amount = extractAmount(message);
    const type = inferType(message);
    const period = periodFromText(message);
    const commerce = extractCommerce(message, state);

    if (!message) return { intent: "EMPTY", confidence: 1, entities: {}, period };
    if (/^(ajuda|help|comandos|o que voce faz)$/.test(value)) return { intent: "ASK_HELP", confidence: 1, entities: {}, period };
    if (/^(oi|ola|bom dia|boa tarde|boa noite|e ai)$/.test(value)) return { intent: "GREETING", confidence: 1, entities: {}, period };
    if (/\b(desfazer|apagar a ultima)\b/.test(value)) return { intent: "UNDO_LAST", confidence: 1, entities: {}, period };
    if (/\b(duplicad|repetid|anomalia)\b/.test(value)) return { intent: "IDENTIFY_ANOMALY", confidence: 0.95, entities: {}, period };
    if (/\b(risco|alerta|insight|onde posso economizar|economizar|prioridade)\b/.test(value)) return { intent: "IDENTIFY_RISK", confidence: 0.9, entities: {}, period };
    if (/\b(dre|demonstracao do resultado)\b/.test(value)) return { intent: "ASK_DRE", confidence: 1, entities: {}, period };
    if (/\b(fluxo de caixa|projecao de caixa|caixa futuro)\b/.test(value)) return { intent: "ASK_CASH_FLOW", confidence: 0.95, entities: { amount }, period };

    const recipeDeclaration = extractRecipeDeclaration(message, state);
    const productionCommand = extractProductionCommand(message, state);
    if (recipeDeclaration?.product && recipeDeclaration.ingredients.length) {
      return { intent: "CREATE_RECIPE", confidence: 0.99, entities: recipeDeclaration, period };
    }
    if (/\b(?:criar|cadastrar|montar|definir)\b.*\b(?:ficha tecnica|ficha técnica|receita de producao|receita de produção)\b|\b(?:ficha tecnica|ficha técnica)\s+(?:de|do|da)\b/.test(value)) {
      const match = message.match(/(?:ficha\s+t[eé]cnica|receita\s+de\s+produ[cç][aã]o)\s+(?:de|do|da)?\s*(.+?)(?:[?.,;:]|$)/iu);
      return { intent: "CREATE_RECIPE", confidence: 0.96, entities: { product: cleanProductName(match?.[1] || ""), ingredients: [] }, period };
    }
    if (/\b(?:minhas|listar|ver|mostrar)\b.*\b(?:fichas tecnicas|fichas técnicas|receitas de producao|receitas de produção)\b/.test(value)) {
      return { intent: "LIST_RECIPES", confidence: 0.98, entities: {}, period };
    }
    if (/\b(?:quanto|o que)\b.*\b(?:preciso|gasto|uso|consumo)\b.*\b(?:produzir|fazer|fabricar|preparar)\b/.test(value)) {
      const target = message.match(/(?:produzir|fazer|fabricar|preparar)\s+(\d+(?:[.,]\d+)?)\s*(kg|quilos?|g|gramas?|litros?|l|ml|unidades?|un|und|caixas?|pacotes?)?\s+(?:de\s+)?(.+?)(?:[?.,;:]|$)/iu);
      const rawProduct = cleanProductName(target?.[3] || "");
      const known = findProductInState(state, rawProduct);
      return {
        intent: "ASK_PRODUCTION_REQUIREMENTS",
        confidence: 0.97,
        entities: {
          product: known?.name || rawProduct,
          productId: known?.id || null,
          quantity: FinanceCore.parseAmount(target?.[1]) || null,
          unit: FinanceCore.normalizeUnit(target?.[2] || known?.unit || "unidade"),
        },
        period,
      };
    }
    if (productionCommand?.product && productionCommand.quantity) {
      return { intent: "PRODUCE_PRODUCT", confidence: 0.99, entities: productionCommand, period };
    }
    if (/\b(?:produzir|fabricar|preparar|registrar (?:uma )?producao|nova producao)\b/.test(value)) {
      const rawProduct = message.replace(/.*\b(?:produzir|fabricar|preparar|registrar (?:uma )?produ[cç][aã]o|nova produ[cç][aã]o)\b/i, "").trim();
      return { intent: "PRODUCE_PRODUCT", confidence: 0.86, entities: { product: cleanProductName(rawProduct), quantity: null }, period };
    }

    const stockProduct = extractStockProductName(message, state);
    const stockQuantity = extractStockQuantity(message);
    if (/\b(estoque baixo|baixo estoque|produtos? acabando|sem estoque|zerados?|preciso repor|precisa repor|reposicao necessaria)\b/.test(value)) {
      return { intent: "LIST_LOW_STOCK", confidence: 0.98, entities: {}, period };
    }
    if (/\b(meu estoque|listar estoque|ver estoque|resumo do estoque|inventario|inventário|posicao do estoque|posição do estoque)\b/.test(value)) {
      return { intent: "LIST_STOCK", confidence: 0.98, entities: {}, period };
    }
    if (/\b(quantos?|quantas?|quanto)\b.*\b(tenho|tem|restam|sobraram|estoque)\b|\bestoque\s+(?:de|do|da)\b/.test(value) && stockProduct && stockQuantity == null) {
      return { intent: "ASK_STOCK", confidence: 0.97, entities: { product: stockProduct }, period };
    }
    if (/\b(quanto|o que)\b.*\b(?:tenho|tem)\b.*\bestoque\b/.test(value) && !stockProduct) {
      return { intent: "LIST_STOCK", confidence: 0.94, entities: {}, period };
    }
    if (/\b(ajustar|ajuste|corrigir)\b.*\bestoque\b|\b(?:tenho|estoque\s+(?:de|do|da).+?(?:e|esta|ficou))\s+\d/.test(value)) {
      return { intent: "ADJUST_STOCK", confidence: 0.97, entities: { product: stockProduct, quantity: stockQuantity }, period };
    }
    if (((/\b(entraram|chegaram|adicionei|adicionar|repor|reposicao|entrada)\b/.test(value) && stockProduct && stockQuantity != null) || (/\brecebi\b/.test(value) && /\b(estoque|unidades?|itens?|caixas?|pacotes?|kg|litros?)\b/.test(value))) || /\bcomprei\b.*\bpara estoque\b/.test(value)) {
      return { intent: "STOCK_ENTRY", confidence: 0.96, entities: { product: stockProduct, quantity: stockQuantity, unitCost: extractUnitPrice(message) }, period };
    }
    if (/\b(dei baixa|dar baixa|baixar|retirei|saiu|sairam|saíram|perdi|consumi|quebra|avaria)\b/.test(value)) {
      return { intent: "STOCK_EXIT", confidence: 0.96, entities: { product: stockProduct, quantity: stockQuantity }, period };
    }

    if (/\b(como (esta|estao|vai|vao) (minha|minhas|a|as) (empresa|financas|contas)|como estou financeiramente|analise (minha|minhas|a|as) (empresa|financas|contas)|resumo financeiro|resumo|visao geral|situacao financeira|situacao da empresa|saude financeira)\b/.test(value)) return { intent: "ASK_FINANCIAL_SUMMARY", confidence: 0.98, entities: {}, period };
    if (/\b(qual (e )?meu saldo|saldo atual|saldo da empresa|saldo pessoal|dinheiro em caixa)\b/.test(value) || (/\bquanto tenho\b/.test(value) && !/\bestoque\b/.test(value))) return { intent: "ASK_BALANCE", confidence: 0.98, entities: {}, period };

    if (/\b(meus produtos|listar produtos|lista de produtos|tabela de precos|catalogo|catalogo de precos)\b/.test(value)) return { intent: "LIST_PRODUCTS", confidence: 0.98, entities: {}, period };
    if (/\b(remover|excluir|apagar)\b.*\b(produto|preco)\b/.test(value)) return { intent: "REMOVE_PRODUCT", confidence: 0.92, entities: { product: commerce.product || message.replace(/.*(?:produto|preço|preco)/i, "").trim() }, period };
    if (/\b(quanto custa|qual (?:e )?o preco|preco (?:do|da|de)|valor (?:do|da|de))\b/.test(value)) return { intent: "ASK_PRODUCT_PRICE", confidence: 0.96, entities: { product: commerce.product }, period };
    if (commerce.priceDeclaration || (/\b(?:cadastrar|salvar|definir)\b.*\bpreco\b/.test(value))) {
      return { intent: "SET_PRODUCT_PRICE", confidence: 0.97, entities: { product: commerce.product, unitPrice: commerce.unitPrice, unit: "unidade" }, period };
    }
    if (commerce.pastSale && (commerce.product || commerce.quantity || commerce.unitPrice)) {
      return {
        intent: "CREATE_PRODUCT_SALE",
        confidence: 0.97,
        entities: {
          product: commerce.product,
          quantity: commerce.quantity,
          unitPrice: commerce.unitPrice,
          amount: commerce.total,
          date: extractDate(message),
          paymentMethod: extractPaymentMethod(message),
          party: extractParty(message, "income"),
        },
        period,
      };
    }

    if (/\b(posso|vale a pena|consigo|e viavel)\b.*\b(contratar|funcionario|colaborador)\b/.test(value) || /\bcontratacao\b/.test(value)) return { intent: "SIMULATE_HIRING", confidence: 0.94, entities: { amount }, period };
    if (/\b(posso|vale a pena|consigo|e viavel)\b.*\b(comprar|investir|gastar|adquirir|parcelar)\b/.test(value) || /\bsimular (?:uma )?(?:compra|investimento)\b/.test(value)) return { intent: "SIMULATE_PURCHASE", confidence: 0.94, entities: { amount, installments: extractInstallments(message) }, period };

    const partyQuery = /\b(quanto|total|valor)\b.*\b(paguei|recebi|gastei|vendi)\b.*\b(para|ao|do|da|de)\b/.test(value);
    if (partyQuery) return { intent: "ASK_PARTY_TOTAL", confidence: 0.92, entities: { party: querySubject(message, "party"), type }, period };
    const categoryQuery = /\b(quanto|total|valor)\b.*\b(gastei|paguei|recebi|faturei)\b.*\b(com|em|categoria)\b/.test(value);
    if (categoryQuery) return { intent: "ASK_CATEGORY_TOTAL", confidence: 0.9, entities: { category: querySubject(message, "category"), type }, period };
    if (/\b(quanto (eu )?gastei|total de despesas|despesas|gastos)\b/.test(value) && !/\b(?:fixa|fixo|recorrente)\b/.test(value)) return { intent: "ASK_EXPENSES", confidence: 0.9, entities: {}, period };
    if (/\b(quanto (eu )?recebi|total de receitas|receitas|faturamento)\b/.test(value) && !type) return { intent: "ASK_REVENUE", confidence: 0.9, entities: {}, period };
    if (/\b(lucro|resultado|margem)\b/.test(value)) return { intent: "ASK_PROFIT", confidence: 0.9, entities: {}, period };

    const budgetMatch = message.match(/or[çc]amento\s+(?:de\s+)?(?:r\$\s*)?([\d.,]+)\s+(?:para|em|de)\s+(.+)/i);
    if (budgetMatch || /\b(?:criar|definir|colocar)\b.*\borcamento\b/.test(value)) return { intent: "CREATE_BUDGET", confidence: 0.95, entities: { amount: budgetMatch ? FinanceCore.parseAmount(budgetMatch[1]) : amount, category: budgetMatch?.[2]?.trim() || querySubject(message, "category") }, period };
    if (/\b(?:meus|listar|ver)\s+orcamentos\b/.test(value)) return { intent: "LIST_BUDGETS", confidence: 0.95, entities: {}, period };
    if (/\b(?:remover|excluir|apagar)\b.*\borcamento\b/.test(value)) return { intent: "REMOVE_BUDGET", confidence: 0.95, entities: { category: querySubject(message, "category") || message.replace(/.*or[çc]amento/i, "").trim() }, period };

    const isRecurring = /\b(fix[oa]|recorrente|mensal|todo mes|todo dia|semanal)\b/.test(value);
    if (isRecurring && type) {
      const description = cleanRecurringDescription(message, type);
      return { intent: "CREATE_RECURRING", confidence: 0.94, entities: { type, amount, description, party: extractParty(message, type), category: FinanceCore.resolveCategory(description, type, state.customCategories), dueDay: extractDueDay(message), paymentMethod: extractPaymentMethod(message) }, period };
    }
    if (/\b(recorrencias|gastos fixos|receitas fixas|contas fixas)\b/.test(value)) return { intent: "LIST_RECURRING", confidence: 0.95, entities: {}, period };

    const transactionCue = type && (includesAny(value, [...EXPENSE_VERBS, ...INCOME_VERBS]) || /\b(registrar|cadastrar|lancar|anotar)\b/.test(value));
    if (transactionCue) {
      const description = cleanDescription(message, type);
      return { intent: "CREATE_TRANSACTION", confidence: amount ? 0.96 : 0.88, entities: { type, amount, description, party: extractParty(message, type), category: FinanceCore.resolveCategory(description, type, state.customCategories), date: extractDate(message), paymentMethod: extractPaymentMethod(message), installments: extractInstallments(message) }, period };
    }

    if (amount) return { intent: "CLARIFY_AMOUNT", confidence: 0.65, entities: { amount, description: cleanDescription(message, "expense"), product: commerce.product }, period };
    return { intent: "UNKNOWN", confidence: 0.2, entities: { amount, type, commerce }, period };
  }

  return {
    classify,
    extractAmount,
    extractAllNumericAmounts,
    extractDate,
    extractPaymentMethod,
    extractInstallments,
    extractDueDay,
    inferType,
    cleanDescription,
    cleanRecurringDescription,
    extractParty,
    extractQuantity,
    extractStockQuantity,
    extractStockProductName,
    extractUnitPrice,
    extractProductName,
    extractCommerce,
    parseQuantityUnitProduct,
    extractRecipeDeclaration,
    extractRecipeIngredient,
    extractProductionCommand,
    periodFromText,
    parseNumberWords,
  };
})();
