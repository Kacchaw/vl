/** Professional inventory and technical-sheet analytics. Pure functions only. */
var InventoryProfessional = (() => {
  const DAY = 86400000;
  const activeProducts = (state) => (state.products || []).filter((p) => p.active !== false && p.trackStock === true);
  const nonReversed = (m) => !m.reversedAt && !m.isReversal;
  function movementConsumption(state, productId, days = 30, now = new Date()) {
    const since = now.getTime() - days * DAY;
    const movements = (state.stockMovements || []).filter((m) => m.productId === productId && nonReversed(m) && m.type === "out" && new Date(m.date).getTime() >= since);
    const quantity = movements.reduce((sum, m) => sum + Number(m.quantity || 0), 0);
    return { quantity, dailyAverage: quantity / Math.max(1, days), movements: movements.length };
  }
  function reorderAnalysis(state, product, now = new Date()) {
    const consumption = movementConsumption(state, product.id, 30, now);
    const lead = Math.max(0, Number(product.leadTimeDays || 0));
    const safety = Math.max(Number(product.safetyStock || 0), 0);
    const calculatedPoint = consumption.dailyAverage * lead + safety;
    const reorderPoint = Math.max(Number(product.reorderPoint || 0), Number(product.minStock || 0), calculatedPoint);
    const target = Math.max(reorderPoint + consumption.dailyAverage * Math.max(7, lead), Number(product.minStock || 0) * 2);
    const current = Number(product.stockQuantity || 0);
    const suggestion = Math.max(0, target - current);
    const daysCover = consumption.dailyAverage > 0 ? current / consumption.dailyAverage : null;
    return { consumption, reorderPoint, target, suggestion, daysCover, shouldReorder: current <= reorderPoint + 1e-9 };
  }
  function productHealth(state, product, now = new Date()) {
    const analysis = reorderAnalysis(state, product, now);
    const last = (state.stockMovements || []).filter((m) => m.productId === product.id && nonReversed(m)).sort((a,b)=>new Date(b.date)-new Date(a.date))[0];
    const idleDays = last ? Math.floor((now - new Date(last.date)) / DAY) : null;
    const deadStock = Number(product.stockQuantity || 0) > 0 && (idleDays == null || idleDays >= 90);
    const margin = Number(product.unitPrice || 0) > 0 ? ((Number(product.unitPrice) - Number(product.costPrice || 0)) / Number(product.unitPrice)) * 100 : null;
    return { ...analysis, idleDays, deadStock, margin };
  }
  function inventoryDashboard(state, now = new Date()) {
    const rows = activeProducts(state).map((product) => ({ product, ...productHealth(state, product, now) }));
    return {
      rows,
      reorder: rows.filter((row) => row.shouldReorder).sort((a,b)=>b.suggestion-a.suggestion),
      deadStock: rows.filter((row) => row.deadStock),
      lowMargin: rows.filter((row) => row.margin != null && row.margin < 20),
      withoutCost: rows.filter((row) => Number(row.product.costPrice || 0) <= 0),
      withoutLocation: rows.filter((row) => !row.product.location),
    };
  }
  function recipeEconomics(state, recipe) {
    const output = (state.products || []).find((p) => p.id === recipe.productId);
    if (!output || typeof Store === "undefined") return null;
    const req = Store.productionRequirements(state, recipe, recipe.yieldQuantity);
    const unitCost = req.totalCost / Math.max(0.000001, Number(recipe.yieldQuantity || 1));
    const salePrice = Number(output.unitPrice || 0);
    const unitMargin = salePrice - unitCost;
    const marginPercent = salePrice > 0 ? unitMargin / salePrice * 100 : null;
    const capacity = typeof LocalActionEngine !== "undefined" ? LocalActionEngine.productionCapacity(state, recipe) : null;
    return { req, output, unitCost, salePrice, unitMargin, marginPercent, capacity };
  }
  function professionalIdeas(state) {
    const dashboard = inventoryDashboard(state);
    const ideas = [];
    if (dashboard.reorder.length) ideas.push({ level:"high", title:"Planejar reposição", text:`${dashboard.reorder.length} item(ns) atingiram o ponto de reposição.` });
    if (dashboard.deadStock.length) ideas.push({ level:"medium", title:"Reduzir estoque parado", text:`${dashboard.deadStock.length} item(ns) estão sem giro há 90 dias ou mais.` });
    if (dashboard.withoutCost.length) ideas.push({ level:"high", title:"Completar custos", text:`${dashboard.withoutCost.length} item(ns) não possuem custo confiável.` });
    const recipes = (state.recipes || []).filter(r=>r.active!==false).map(r=>({recipe:r,economics:recipeEconomics(state,r)})).filter(x=>x.economics);
    const unprofitable = recipes.filter(x=>x.economics.salePrice>0 && x.economics.unitMargin<=0);
    if (unprofitable.length) ideas.push({ level:"high", title:"Revisar fichas sem margem", text:`${unprofitable.length} produto(s) têm preço menor ou igual ao custo calculado.` });
    return ideas;
  }
  return { movementConsumption, reorderAnalysis, productHealth, inventoryDashboard, recipeEconomics, professionalIdeas };
})();
