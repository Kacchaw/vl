/**
 * Catálogo intuitivo: separa insumos, produtos e serviços sem alterar o modelo
 * de dados existente. Funções puras para uso na interface e nos testes.
 */
var CatalogSeparation = (() => {
  const INPUT_KINDS = new Set(["raw_material", "packaging"]);
  const PRODUCT_KINDS = new Set(["finished", "resale"]);
  const MANUFACTURED_KINDS = new Set(["finished"]);

  const KIND_LABELS = {
    raw_material: "Matéria-prima",
    packaging: "Embalagem",
    finished: "Produto fabricado",
    resale: "Produto de revenda",
    service: "Serviço",
  };

  function roleForKind(kind) {
    if (INPUT_KINDS.has(kind)) return "input";
    if (PRODUCT_KINDS.has(kind)) return "product";
    return "service";
  }

  function roleLabel(role) {
    return role === "input" ? "Insumo" : role === "product" ? "Produto" : "Serviço";
  }

  function kindLabel(kind) {
    return KIND_LABELS[kind] || "Item";
  }

  function isInput(product) {
    return Boolean(product && INPUT_KINDS.has(product.kind));
  }

  function isProduct(product) {
    return Boolean(product && PRODUCT_KINDS.has(product.kind));
  }

  function isManufactured(product) {
    return Boolean(product && MANUFACTURED_KINDS.has(product.kind));
  }

  function isService(product) {
    return Boolean(product && product.kind === "service");
  }

  function canBeRecipeOutput(product) {
    return isManufactured(product);
  }

  function canBeRecipeIngredient(product, outputProductId = "") {
    if (!product || product.active === false || product.id === outputProductId || isService(product)) return false;
    // Insumos são a escolha principal. Produtos fabricados podem ser componentes intermediários.
    return isInput(product) || isManufactured(product);
  }

  function productsByRole(state, role = "all") {
    return (state?.products || []).filter((product) => {
      if (product.active === false) return false;
      return role === "all" || roleForKind(product.kind) === role;
    });
  }

  function recipeForProduct(state, productId) {
    return (state?.recipes || []).find((recipe) => recipe.active !== false && recipe.productId === productId) || null;
  }

  function recipesUsingProduct(state, productId) {
    return (state?.recipes || []).filter((recipe) => recipe.active !== false && (recipe.ingredients || []).some((ingredient) => ingredient.productId === productId));
  }

  function relationshipSummary(state) {
    const inputs = productsByRole(state, "input");
    const products = productsByRole(state, "product");
    const manufactured = products.filter(isManufactured);
    const resale = products.filter((product) => product.kind === "resale");
    const recipes = (state?.recipes || []).filter((recipe) => recipe.active !== false);
    const inputsInUse = inputs.filter((product) => recipesUsingProduct(state, product.id).length > 0);
    const productsWithRecipe = manufactured.filter((product) => recipeForProduct(state, product.id));
    return {
      inputs,
      products,
      manufactured,
      resale,
      recipes,
      inputsInUse,
      productsWithRecipe,
      inputsWithoutRecipeUse: inputs.filter((product) => !recipesUsingProduct(state, product.id).length),
      productsWithoutRecipe: manufactured.filter((product) => !recipeForProduct(state, product.id)),
    };
  }

  function recipeReadiness(state, recipe, StoreRef = globalThis.Store) {
    const output = (state?.products || []).find((product) => product.id === recipe?.productId) || null;
    if (!recipe || !output || !StoreRef?.productionRequirements) {
      return { ready: false, output, recipe, shortages: [], reason: "Ficha incompleta" };
    }
    try {
      const requirements = StoreRef.productionRequirements(state, recipe, recipe.yieldQuantity);
      return {
        ready: requirements.shortages.length === 0,
        output,
        recipe,
        requirements,
        shortages: requirements.shortages,
        reason: requirements.shortages.length ? "Faltam insumos" : "Pronto para produzir",
      };
    } catch (error) {
      return { ready: false, output, recipe, shortages: [], reason: error?.message || "Não foi possível calcular" };
    }
  }

  function rolePreset(role) {
    if (role === "input") return { role, kind: "raw_material", title: "Novo insumo" };
    if (role === "service") return { role, kind: "service", title: "Novo serviço" };
    return { role: "product", kind: "finished", title: "Novo produto" };
  }

  return {
    INPUT_KINDS,
    PRODUCT_KINDS,
    KIND_LABELS,
    roleForKind,
    roleLabel,
    kindLabel,
    isInput,
    isProduct,
    isManufactured,
    isService,
    canBeRecipeOutput,
    canBeRecipeIngredient,
    productsByRole,
    recipeForProduct,
    recipesUsingProduct,
    relationshipSummary,
    recipeReadiness,
    rolePreset,
  };
})();
