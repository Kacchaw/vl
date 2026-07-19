/**
 * Vértice — Inteligência local.
 * Camada complementar de compreensão em português brasileiro.
 * Não acessa rede e não altera dados: apenas normaliza, interpreta e planeja.
 */
const LocalIntelligence = (() => {
  const normalize = FinanceCore.normalize;
  const baseClassify = LocalFinanceEngine.classify.bind(LocalFinanceEngine);

  const TYPO_MAP = new Map(Object.entries({
    estoke: "estoque", estoquee: "estoque", estoqe: "estoque", estoqe: "estoque",
    despeza: "despesa", despezas: "despesas", dispesa: "despesa", dispesas: "despesas",
    recita: "receita", reseita: "receita", rescebi: "recebi", recebir: "recebi",
    paguei: "paguei", pagei: "paguei", paguei: "paguei", pago: "pago",
    prodozi: "produzi", produsir: "produzir", produzii: "produzi", producaoo: "producao",
    picole: "picole", picoles: "picoles", picoleis: "picoles", picolés: "picoles",
    funcinario: "funcionario", funcionarioo: "funcionario", funconario: "funcionario",
    enerjia: "energia", eletrecidade: "eletricidade", internete: "internet",
    qnto: "quanto", qtos: "quantos", qtas: "quantas", qnt: "quanto",
    cx: "caixa", cxs: "caixas", und: "unidade", unid: "unidade", unids: "unidades",
    pct: "pacote", pcts: "pacotes", lt: "litro", lts: "litros",
    cancela: "cancelar", cancele: "cancelar", desfaz: "desfazer",
  }));

  const NUMBER_UNITS = {
    zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
    seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
    treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16,
    dezassete: 17, dezessete: 17, dezoito: 18, dezenove: 19,
  };
  const NUMBER_TENS = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
  const NUMBER_HUNDREDS = { cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
  const NUMBER_TOKENS = new Set([...Object.keys(NUMBER_UNITS), ...Object.keys(NUMBER_TENS), ...Object.keys(NUMBER_HUNDREDS), "mil", "milhao", "milhoes", "e"]);

  const WEEKDAYS = { domingo: 0, segunda: 1, "segunda-feira": 1, terca: 2, "terca-feira": 2, quarta: 3, "quarta-feira": 3, quinta: 4, "quinta-feira": 4, sexta: 5, "sexta-feira": 5, sabado: 6 };

  function smartNormalize(value) {
    const words = normalize(value).replace(/[’`´]/g, "'").split(/\s+/).filter(Boolean);
    return words.map((word) => TYPO_MAP.get(word) || word).join(" ")
      .replace(/\bnaum\b/g, "nao")
      .replace(/\bto\b/g, "estou")
      .replace(/\bpra\b/g, "para")
      .replace(/\bpro\b/g, "para o")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseIntegerWords(raw) {
    const tokens = smartNormalize(raw).split(/\s+/).filter(Boolean);
    let total = 0;
    let group = 0;
    let found = false;
    for (const token of tokens) {
      if (token === "e") continue;
      if (token in NUMBER_UNITS) { group += NUMBER_UNITS[token]; found = true; continue; }
      if (token in NUMBER_TENS) { group += NUMBER_TENS[token]; found = true; continue; }
      if (token in NUMBER_HUNDREDS) { group += NUMBER_HUNDREDS[token]; found = true; continue; }
      if (token === "mil") { total += (group || 1) * 1000; group = 0; found = true; continue; }
      if (token === "milhao" || token === "milhoes") { total += (group || 1) * 1_000_000; group = 0; found = true; continue; }
      break;
    }
    return found ? total + group : null;
  }

  function parseNumberWordsBR(raw) {
    const value = smartNormalize(raw);
    if (!value) return null;
    const decimalMatch = value.match(/^(.*?)\s+(?:reais?|real)?\s*e\s*(.*?)\s+centavos?$/);
    if (decimalMatch) {
      const whole = parseIntegerWords(decimalMatch[1]) || 0;
      const cents = parseIntegerWords(decimalMatch[2]);
      return cents == null ? null : whole + Math.min(99, cents) / 100;
    }
    const commaMatch = value.match(/^(.*?)\s+(?:virgula|ponto)\s+(.*?)$/);
    if (commaMatch) {
      const whole = parseIntegerWords(commaMatch[1]);
      const decimal = parseIntegerWords(commaMatch[2]);
      if (whole == null || decimal == null) return null;
      const digits = String(decimal).length;
      return whole + decimal / (digits <= 1 ? 10 : 100);
    }
    return parseIntegerWords(value.replace(/\b(reais?|real|unidades?|itens?)\b/g, " ").trim());
  }

  function numericCandidates(text) {
    const source = String(text || "");
    const regex = /(?:r\$\s*)?(?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi;
    const output = [];
    let match;
    while ((match = regex.exec(source))) {
      const amount = FinanceCore.parseAmount(match[0]);
      if (Number.isFinite(amount)) output.push({ raw: match[0], amount, index: match.index, end: regex.lastIndex });
    }
    return output;
  }

  function extractMoney(text) {
    const source = String(text || "");
    const normalized = smartNormalize(source);
    const explicit = source.match(/r\$\s*(\d[\d.,]*)/i) || source.match(/(\d[\d.,]*)\s*(?:reais?|real|conto)\b/i);
    if (explicit) {
      const amount = FinanceCore.parseAmount(explicit[1]);
      if (amount != null && amount >= 0) return amount;
    }
    const words = normalized.match(/((?:(?:zero|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzentos|trezentos|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos|mil|milhao|milhoes|e)\s+){0,12})(?:reais?|real)(?:\s+e\s+((?:(?:zero|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|e)\s*)+)\s+centavos?)?/);
    if (words?.[0]) {
      const amount = parseNumberWordsBR(words[0]);
      if (amount != null) return amount;
    }
    const candidates = numericCandidates(source);
    if (!candidates.length) return null;
    const unitPattern = /^\s*(?:kg|g|gramas?|quilos?|l|lt|litros?|ml|un|und|unidades?|caixas?|cx|pacotes?|pct)\b/i;
    const scored = candidates.map((candidate, position) => {
      const before = normalized.slice(Math.max(0, candidate.index - 30), candidate.index);
      const after = normalized.slice(candidate.end, candidate.end + 25);
      let score = position * 0.1;
      if (/r\$/i.test(candidate.raw)) score += 10;
      if (/^\s*(?:reais?|real|conto)\b/.test(after)) score += 9;
      if (/\b(?:por|total|custou|custo|valor|preco|paguei|recebi|deu|ficou|foi)\s*$/.test(before)) score += 6;
      if (unitPattern.test(after)) score -= 8;
      return { ...candidate, score };
    }).sort((a, b) => b.score - a.score || b.index - a.index);
    const selected = scored[0];
    return selected && selected.score > -4 ? selected.amount : null;
  }

  function extractFirstWordNumber(text) {
    const value = smartNormalize(text);
    const tokens = value.split(/\s+/);
    const gathered = [];
    for (const token of tokens) {
      if (!NUMBER_TOKENS.has(token)) {
        if (gathered.length) break;
        continue;
      }
      gathered.push(token);
    }
    return gathered.length ? parseIntegerWords(gathered.join(" ")) : null;
  }

  function extractQuantityUnitProduct(text, state = {}) {
    const source = String(text || "").trim();
    const corrected = smartNormalize(source);
    const numeric = corrected.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|quilos?|quilogramas?|g|gramas?|l|lt|litros?|ml|mililitros?|un|und|unidades?|itens?|caixas?|cx|pacotes?|pct)?\s+(?:de\s+)?(.+?)(?=\s+(?:por|a|ao|para|no|na|hoje|ontem|amanha|porque|que|do|da)\b|[?.,;:]|$)/i);
    let quantity = numeric ? FinanceCore.parseAmount(numeric[1]) : null;
    let unit = numeric?.[2] || "unidade";
    let product = numeric?.[3] || "";
    if (!numeric) {
      const wordPrefix = corrected.match(/^((?:(?:zero|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzentos|trezentos|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos|mil|e)\s+)+)(kg|quilos?|g|gramas?|litros?|l|ml|unidades?|caixas?|pacotes?)?\s*(?:de\s+)?(.+)$/);
      if (wordPrefix) {
        quantity = parseIntegerWords(wordPrefix[1]);
        unit = wordPrefix[2] || "unidade";
        product = wordPrefix[3] || "";
      }
    }
    product = String(product)
      .replace(/\b(?:porque|pois|para fazer|para produzir|para fabricar)\b.*$/i, "")
      .replace(/\b(?:em estoque|para estoque|no estoque|do estoque|cada|por unidade)\b.*$/i, "")
      .replace(/\b(?:reais?|real)\b.*$/i, "")
      .replace(/\s+/g, " ").trim();
    const resolved = resolveProduct(state, product);
    return {
      quantity: Number.isFinite(quantity) ? quantity : null,
      unit: FinanceCore.normalizeUnit(unit || resolved?.unit || "unidade"),
      product: resolved?.name || FinanceCore.titleCase(product),
      productId: resolved?.id || null,
    };
  }

  function resolveProduct(state, raw) {
    const value = smartNormalize(raw).replace(/\b(?:meu|minha|meus|minhas|o|a|os|as|produto|produtos)\b/g, " ").replace(/\s+/g, " ").trim();
    if (!value) return null;
    const aliases = state.memories?.productAliases || {};
    const aliasTarget = aliases[value];
    const products = (state.products || []).filter((item) => item.active !== false);
    if (aliasTarget) {
      const matched = products.find((item) => item.id === aliasTarget || smartNormalize(item.name) === smartNormalize(aliasTarget));
      if (matched) return matched;
    }
    const singular = value.replace(/s$/, "");
    return products.find((item) => {
      const name = smartNormalize(item.name);
      const nameSingular = name.replace(/s$/, "");
      return name === value || nameSingular === singular || name.includes(value) || value.includes(name);
    }) || null;
  }

  function parseRelativeDate(text, reference = new Date(), { future = false } = {}) {
    const value = smartNormalize(text);
    const date = new Date(reference);
    date.setHours(12, 0, 0, 0);
    if (/\banteontem\b/.test(value)) date.setDate(date.getDate() - 2);
    else if (/\bontem\b/.test(value)) date.setDate(date.getDate() - 1);
    else if (/\bamanha\b/.test(value)) date.setDate(date.getDate() + 1);
    else if (/\bsemana passada\b/.test(value)) date.setDate(date.getDate() - 7);
    else if (/\bmes passado\b/.test(value)) date.setMonth(date.getMonth() - 1);
    const daysAhead = value.match(/\bdaqui\s+(\d+|[a-z\s]+?)\s+dias?\b/);
    if (daysAhead) {
      const quantity = FinanceCore.parseAmount(daysAhead[1]) ?? parseIntegerWords(daysAhead[1]);
      if (quantity != null) date.setDate(date.getDate() + quantity);
    }
    const explicit = String(text || "").match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/);
    if (explicit) {
      const year = explicit[3] ? Number(explicit[3].length === 2 ? `20${explicit[3]}` : explicit[3]) : date.getFullYear();
      const parsed = new Date(year, Number(explicit[2]) - 1, Number(explicit[1]), 12);
      if (Number.isFinite(parsed.getTime())) return parsed.toISOString();
    }
    const dayOfMonth = value.match(/\bdia\s+(\d{1,2})\b/);
    if (dayOfMonth) {
      const day = Math.min(31, Math.max(1, Number(dayOfMonth[1])));
      date.setDate(day);
      if (future && date < reference) date.setMonth(date.getMonth() + 1);
    }
    for (const [label, weekday] of Object.entries(WEEKDAYS)) {
      if (!new RegExp(`\\b${label}\\b`).test(value)) continue;
      let delta = weekday - date.getDay();
      if (future) { if (delta <= 0) delta += 7; }
      else if (delta > 0) delta -= 7;
      date.setDate(date.getDate() + delta);
      break;
    }
    return date.toISOString();
  }

  function reasonFromText(text) {
    const value = smartNormalize(text);
    if (/derrete|derretimento/.test(value)) return "derretimento";
    if (/venc|validade/.test(value)) return "vencimento";
    if (/quebr|avaria|danific/.test(value)) return "avaria";
    if (/degust|amostra/.test(value)) return "degustação";
    if (/funcionario|equipe/.test(value)) return "uso de funcionário";
    if (/consumo interno|uso interno/.test(value)) return "consumo interno";
    if (/producao|produzir|fabricar|fazer/.test(value)) return "consumo de produção";
    if (/perdi|perda|estrag/.test(value)) return "perda";
    return "";
  }

  function extractPurchase(text, state) {
    const value = smartNormalize(text);
    if (!/\b(comprei|compramos|adquiri|chegaram|recebi)\b/.test(value)) return null;
    if (!/\b(?:caixas?|pacotes?|kg|quilos?|gramas?|litros?|ml|unidades?|itens?|estoque)\b/.test(value)) return null;
    const afterVerb = value.replace(/^.*?\b(?:comprei|compramos|adquiri|chegaram|recebi)\b\s*/, "");
    const parsed = extractQuantityUnitProduct(afterVerb, state);
    const totalAmount = extractMoney(text);
    if (!parsed.product && !parsed.quantity) return null;
    const partyMatch = String(text).match(/\b(?:do|da|de|com o fornecedor|com a fornecedora)\s+([\p{L}\d][\p{L}\d\s.&'-]{1,80}?)(?=\s+(?:por|a prazo|no pix|em dinheiro|hoje|ontem)\b|[?.,;:]|$)/iu);
    return {
      ...parsed,
      totalAmount,
      unitCost: totalAmount && parsed.quantity ? totalAmount / parsed.quantity : null,
      party: partyMatch?.[1] ? FinanceCore.titleCase(partyMatch[1]) : "",
      paymentStatus: /\b(a prazo|para pagar|fiado|boleto|vence)\b/.test(value) ? "pending" : /\b(paguei|pix|dinheiro|debito|a vista)\b/.test(value) ? "paid" : null,
      date: parseRelativeDate(text),
    };
  }

  function extractCorrection(text) {
    const value = smartNormalize(text);
    if (!/\b(na verdade|corrige|corrigir|troca|muda|mudar|era|foi)\b/.test(value)) return null;
    const correction = {};
    const amount = extractMoney(text);
    const qty = extractQuantityUnitProduct(String(text).replace(/^.*?\b(?:na verdade|corrige|corrigir|troca|muda|mudar)\b\s*/i, ""));
    if (amount != null && /\b(valor|reais?|custou|total|foi|era)\b/.test(value)) correction.amount = amount;
    if (qty.quantity != null && /\b(unidades?|itens?|caixas?|pacotes?|kg|litros?|quantidade|foram|eram)\b/.test(value)) {
      correction.quantity = qty.quantity;
      correction.unit = qty.unit;
    }
    if (/\b(ontem|anteontem|amanha|hoje|sexta|quinta|quarta|terca|segunda|sabado|domingo|dia\s+\d+)\b/.test(value)) correction.date = parseRelativeDate(text);
    const productMatch = String(text).match(/\b(?:produto|item|insumo)\s+(?:para|por|é|e)\s+(.+)$/i);
    if (productMatch) correction.product = FinanceCore.titleCase(productMatch[1]);
    return Object.keys(correction).length ? correction : null;
  }

  function classifyEnhanced(text, state = {}) {
    const original = String(text || "");
    const value = smartNormalize(original);
    const lastProduct = state.memories?.lastEntity?.type === "product" ? state.memories.lastEntity.name : "";

    const aliasMatch = original.match(/^\s*(.+?)\s+(?:é|e)\s+(?:o\s+)?mesmo\s+que\s+(.+?)\s*$/i);
    if (aliasMatch) return { intent: "REMEMBER_PRODUCT_ALIAS", confidence: 0.99, entities: { alias: aliasMatch[1].trim(), product: aliasMatch[2].trim() } };

    if (/\b(desfaz|desfazer|desfaça|desfaca|reverter|voltar)\b.*\b(ultimo|ultima|lancamento|producao|baixa|movimentacao|acao)\b/.test(value)) {
      return { intent: "UNDO_LAST_OPERATION", confidence: 0.99, entities: {}, period: LocalFinanceEngine.periodFromText(original) };
    }
    if (/\b(lotes?|historico de producao|producoes realizadas)\b/.test(value)) return { intent: "LIST_PRODUCTION_LOTS", confidence: 0.96, entities: {} };
    if (/\b(valor|quanto vale)\b.*\bestoque\b/.test(value)) return { intent: "ASK_STOCK_VALUE", confidence: 0.97, entities: {} };

    const inventoryCount = value.match(/(?:sistema|estoque)\s+(?:mostra|diz|marca)\s+(\d+(?:[.,]\d+)?)\b.*?\b(?:contei|tenho|achei)\s+(\d+(?:[.,]\d+)?)\s+(.+)$/);
    if (inventoryCount) {
      const product = resolveProduct(state, inventoryCount[3])?.name || FinanceCore.titleCase(inventoryCount[3]);
      return { intent: "ADJUST_STOCK", confidence: 0.99, entities: { product, quantity: FinanceCore.parseAmount(inventoryCount[2]), reason: "contagem de inventário" } };
    }

    const purchase = extractPurchase(original, state);
    if (purchase && (purchase.quantity || purchase.totalAmount)) return { intent: "PURCHASE_WITH_STOCK", confidence: 0.98, entities: purchase };

    if (/\b(perdi|perda|estragou|estragaram|derreteu|derreteram|vencido|venceram|avaria|quebrou|quebraram)\b/.test(value)) {
      const parsed = extractQuantityUnitProduct(value.replace(/^.*?\b(?:perdi|perda|estragou|estragaram|derreteu|derreteram|vencido|venceram|avaria|quebrou|quebraram)\b\s*/, ""), state);
      return { intent: "REGISTER_LOSS", confidence: 0.98, entities: { ...parsed, product: parsed.product || lastProduct, reason: reasonFromText(original), date: parseRelativeDate(original) } };
    }

    if (/\b(usei|consumi|retirei|peguei|gastei)\b/.test(value) && /\b(?:caixas?|pacotes?|kg|quilos?|gramas?|litros?|ml|unidades?|itens?)\b/.test(value) && !/\b(?:reais?|real|r\$)\b/.test(value)) {
      const parsed = extractQuantityUnitProduct(value.replace(/^.*?\b(?:usei|consumi|retirei|peguei|gastei)\b\s*/, ""), state);
      return { intent: "REGISTER_INTERNAL_CONSUMPTION", confidence: 0.96, entities: { ...parsed, product: parsed.product || lastProduct, reason: reasonFromText(original) || "consumo interno", date: parseRelativeDate(original) } };
    }

    const capacityBefore = value.match(/\bquant(?:os|as|o)\s+(.+?)\s+(?:consigo|posso|da para)\s+(?:produzir|fazer|fabricar|preparar)\b/);
    const capacityAfter = value.match(/\bquant(?:os|as|o)\b.*\b(?:consigo|posso|da para)\b.*\b(?:produzir|fazer|fabricar|preparar)\b\s+(.+?)(?:[?.,;:]|$)/);
    const capacityProduct = capacityBefore?.[1] || capacityAfter?.[1] || lastProduct;
    if (capacityBefore || capacityAfter) return { intent: "ASK_PRODUCTION_CAPACITY", confidence: 0.98, entities: { product: resolveProduct(state, capacityProduct)?.name || FinanceCore.titleCase(String(capacityProduct || "").replace(/[?.,;:]+$/g, "")) } };

    if (/\bquanto\b.*\b(?:custa|gasto|vou gastar|sai)\b.*\b(?:produzir|fazer|fabricar)\b/.test(value)) {
      const parsed = extractQuantityUnitProduct(value.replace(/^.*?\b(?:produzir|fazer|fabricar)\b\s*/, ""), state);
      return { intent: "ASK_PRODUCTION_COST", confidence: 0.98, entities: { ...parsed, product: parsed.product || lastProduct } };
    }

    if (/\b(?:e se|se eu)\b.*\b(?:vender|cobrar|aumentar|baixar)\b.*\b(?:por|para|a)\b/.test(value)) {
      return { intent: "SIMULATE_PRICE_CHANGE", confidence: 0.93, entities: { product: resolveProduct(state, original)?.name || lastProduct, unitPrice: extractMoney(original) } };
    }

    if (/\b(conta a pagar|para pagar|vou pagar|vence)\b/.test(value)) {
      const base = baseClassify(original, state);
      if (base.intent === "CREATE_TRANSACTION" || base.intent === "CREATE_RECURRING") {
        base.entities.status = "pending";
        base.intent = base.intent === "CREATE_RECURRING" ? base.intent : "CREATE_PAYABLE";
        return base;
      }
    }
    if (/\b(conta a receber|para receber|vai me pagar|cliente deve)\b/.test(value)) {
      const base = baseClassify(original, state);
      base.entities = { ...(base.entities || {}), type: "income", status: "pending" };
      base.intent = "CREATE_RECEIVABLE";
      return base;
    }

    if (/^(?:mais|adiciona|coloca)\s+(\d+(?:[.,]\d+)?)\b/.test(value) && lastProduct) {
      return { intent: "STOCK_ENTRY", confidence: 0.92, entities: { product: lastProduct, quantity: FinanceCore.parseAmount(RegExp.$1) } };
    }
    if (/^(?:tira|retira|baixa)\s+(\d+(?:[.,]\d+)?)\b/.test(value) && lastProduct) {
      return { intent: "STOCK_EXIT", confidence: 0.92, entities: { product: lastProduct, quantity: FinanceCore.parseAmount(RegExp.$1), reason: "ajuste por conversa" } };
    }
    if (/\bquanto (?:ainda )?(?:tenho|resta|sobrou)\b|\bquanto tem (?:dele|desse produto)\b/.test(value) && lastProduct && !/dinheiro|saldo|caixa/.test(value)) {
      return { intent: "ASK_STOCK", confidence: 0.93, entities: { product: lastProduct } };
    }
    if (/\bquanto (?:custa|e o preco) (?:dele|desse produto|ele)\b/.test(value) && lastProduct) {
      return { intent: "ASK_PRODUCT_PRICE", confidence: 0.93, entities: { product: lastProduct } };
    }

    const base = baseClassify(original, state);
    const money = extractMoney(original);
    if (["CREATE_TRANSACTION", "CREATE_RECURRING", "SIMULATE_PURCHASE", "SIMULATE_HIRING"].includes(base.intent) && !base.entities?.amount && money != null) base.entities.amount = money;
    if (base.entities?.date) base.entities.date = parseRelativeDate(original);
    if (base.intent === "CLARIFY_AMOUNT" && money != null && !/\b(paguei|gastei|recebi|vendi|comprei|despesa|receita|preco|custa)\b/.test(value)) {
      const noun = original.replace(/r\$?\s*\d[\d.,]*|\d[\d.,]*\s*(?:reais?|real)/gi, " ").replace(/[?.,;:]/g, " ").trim();
      return { intent: "AMBIGUOUS_BUSINESS_EVENT", confidence: 0.78, entities: { product: FinanceCore.titleCase(noun), amount: money } };
    }
    if (base.intent === "UNKNOWN" && money != null) {
      const noun = original.replace(/r\$?\s*\d[\d.,]*|\d[\d.,]*\s*(?:reais?|real)/gi, " ").replace(/[?.,;:]/g, " ").trim();
      if (noun) return { intent: "AMBIGUOUS_BUSINESS_EVENT", confidence: 0.72, entities: { product: FinanceCore.titleCase(noun), amount: money } };
    }
    return base;
  }

  LocalFinanceEngine.classify = classifyEnhanced;
  LocalFinanceEngine.extractAmount = extractMoney;
  LocalFinanceEngine.extractDate = parseRelativeDate;

  return {
    smartNormalize,
    parseNumberWordsBR,
    extractMoney,
    extractQuantityUnitProduct,
    parseRelativeDate,
    reasonFromText,
    extractPurchase,
    extractCorrection,
    resolveProduct,
    classifyEnhanced,
  };
})();
