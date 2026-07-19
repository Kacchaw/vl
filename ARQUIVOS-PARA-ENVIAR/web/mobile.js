/** Recursos específicos da versão mobile/PWA. */
(() => {
  let deferredInstallPrompt = null;
  const isNative = () => Boolean(globalThis.FluxoNativeApp?.isNative);
  const isStandalone = () => isNative() || window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

  function setInstallState(status, message, tone = "neutral") {
    const badge = document.getElementById("installStatusBadge");
    const msg = document.getElementById("installMsg");
    if (badge) {
      badge.textContent = status;
      badge.className = `status-badge ${tone}`;
    }
    if (msg) msg.textContent = message || "";
  }

  function updateInstallUi() {
    const button = document.getElementById("installAppBtn");
    const description = document.getElementById("installDescription");
    if (!button) return;

    if (isStandalone()) {
      button.hidden = true;
      setInstallState("Instalado", "O Vértice já está instalado neste aparelho.", "positive");
      if (description) description.textContent = "O aplicativo está instalado e pode ser aberto diretamente pela tela inicial.";
      return;
    }

    if (deferredInstallPrompt) {
      button.hidden = false;
      button.disabled = false;
      setInstallState("Disponível", "Toque em instalar para adicionar o aplicativo à tela inicial.", "positive");
      return;
    }

    button.hidden = false;
    button.disabled = false;
    if (isIos()) {
      button.textContent = "Ver como instalar";
      setInstallState("Instalação manual", "No iPhone ou iPad, use Compartilhar e escolha “Adicionar à Tela de Início”.", "warning");
    } else {
      button.textContent = "Instalar aplicativo";
      setInstallState("Pendente", "Abra esta página por HTTPS no Chrome ou Edge para habilitar a instalação.", "neutral");
    }
  }

  async function installApp() {
    if (isStandalone()) return;
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const result = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (result.outcome === "accepted") setInstallState("Instalando", "A instalação foi autorizada.", "positive");
      else setInstallState("Cancelado", "A instalação foi cancelada. Você pode tentar novamente depois.", "neutral");
      updateInstallUi();
      return;
    }
    if (isIos()) {
      alert("No Safari, toque no botão Compartilhar e depois em “Adicionar à Tela de Início”.");
      return;
    }
    alert("Para instalar, abra o Vértice por um endereço HTTPS no Chrome ou Edge e use a opção “Instalar aplicativo” do navegador.");
  }

  function updateNetworkState() {
    const banner = document.getElementById("networkBanner");
    if (!banner) return;
    banner.hidden = navigator.onLine;
  }

  async function registerServiceWorker() {
    if (isNative()) return;
    if (!("serviceWorker" in navigator)) return;
    try {
      const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            const toast = document.getElementById("toast");
            if (toast) {
              toast.textContent = "Uma atualização do aplicativo está pronta. Feche e abra novamente para aplicar.";
              toast.className = "toast success";
              toast.hidden = false;
            }
          }
        });
      });
    } catch (error) {
      console.warn("Service Worker indisponível:", error);
    }
  }

  function applyShortcut() {
    const params = new URLSearchParams(location.search);
    const tab = params.get("tab");
    const action = params.get("action");
    if (["dashboard", "finance", "goals", "sales", "stock", "production", "more", "parties", "reports", "agent", "settings"].includes(tab) && typeof window.switchTab === "function") {
      window.switchTab(tab);
    }
    if (action === "new" && typeof window.openTransactionModal === "function") window.openTransactionModal();
    if (action === "sale") document.getElementById("openSaleBtn")?.click();
    if (history.replaceState && location.search) history.replaceState({}, "", location.pathname);
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    updateInstallUi();
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    updateInstallUi();
  });
  window.addEventListener("online", updateNetworkState);
  window.addEventListener("offline", updateNetworkState);
  window.addEventListener("fluxo-ready", applyShortcut, { once: true });

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("installAppBtn")?.addEventListener("click", installApp);
    updateInstallUi();
    updateNetworkState();
    registerServiceWorker();
    const persistenceRequest = navigator.storage?.persist?.();
    persistenceRequest?.catch?.(() => false);
  });
})();
