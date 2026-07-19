/**
 * Integração do Vértice com Android (Capacitor) e Windows (Electron).
 * Mantém o funcionamento web como fallback e adiciona salvamento nativo.
 */
(() => {
  function capacitorPlatform() {
    try {
      if (globalThis.Capacitor?.isNativePlatform?.()) return globalThis.Capacitor.getPlatform?.() || "android";
    } catch (_) {}
    return location.protocol === "capacitor:" ? "android" : null;
  }

  const platform = globalThis.FluxoDesktop?.platform || capacitorPlatform() || "web";
  const isNative = platform !== "web";
  const plugins = globalThis.Capacitor?.Plugins || {};

  function toBase64(content) {
    const bytes = new TextEncoder().encode(String(content ?? ""));
    const chunkSize = 0x8000;
    let binary = "";
    for (let index = 0; index < bytes.length; index += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
    }
    return btoa(binary);
  }

  async function saveOnAndroid({ filename, content, mimeType }) {
    const Filesystem = plugins.Filesystem;
    if (!Filesystem?.writeFile) throw new Error("NATIVE_FILESYSTEM_UNAVAILABLE");
    const payload = {
      path: `Vertice/${String(filename).replace(/[\\/:*?"<>|]+/g, "-")}`,
      data: toBase64(content),
      directory: "DOCUMENTS",
      recursive: true,
    };
    let file;
    try {
      file = await Filesystem.writeFile(payload);
    } catch (_) {
      file = await Filesystem.writeFile({ ...payload, directory: "CACHE" });
    }
    if (plugins.Share?.share && file?.uri) {
      try {
        await plugins.Share.share({
          title: "Arquivo do Vértice",
          text: "Salve ou compartilhe sua cópia de segurança.",
          url: file.uri,
          dialogTitle: "Salvar arquivo do Vértice",
        });
      } catch (_) {
        // O arquivo já foi salvo em Documentos mesmo se o usuário fechar o compartilhamento.
      }
    }
    return { saved: true, path: file?.uri || payload.path, mimeType };
  }

  globalThis.FluxoNativeDownloads = Object.freeze({
    async save(payload) {
      if (platform === "windows" && globalThis.FluxoDesktop?.saveFile) {
        return globalThis.FluxoDesktop.saveFile(payload);
      }
      if (platform === "android") return saveOnAndroid(payload);
      throw new Error("NATIVE_SAVE_UNAVAILABLE");
    },
  });

  function markInstalled() {
    document.documentElement.dataset.nativePlatform = platform;
    document.body.classList.toggle("native-app", isNative);
    const badge = document.querySelector("#installStatusBadge");
    const button = document.querySelector("#installAppBtn");
    const description = document.querySelector("#installDescription");
    const message = document.querySelector("#installMsg");
    if (!isNative) return;
    if (badge) {
      badge.textContent = platform === "android" ? "Android instalado" : "Windows instalado";
      badge.className = "status-badge positive";
    }
    if (button) button.hidden = true;
    if (description) description.textContent = "Você está usando o aplicativo instalado. Os dados permanecem neste aparelho.";
    if (message) message.textContent = "Não é necessário instalar novamente.";
  }

  async function configureAndroid() {
    if (platform !== "android") return;
    try {
      await plugins.StatusBar?.setBackgroundColor?.({ color: "#0b1731" });
      await plugins.StatusBar?.setStyle?.({ style: "LIGHT" });
    } catch (_) {}
    try {
      await plugins.SplashScreen?.hide?.();
    } catch (_) {}
    try {
      await plugins.App?.addListener?.("backButton", () => {
        const openModal = document.querySelector(".modal-backdrop:not([hidden])");
        if (openModal) {
          openModal.querySelector("[data-close-modal], #tutorialCloseBtn, #closeTransactionModal")?.click();
          return;
        }
        const active = document.querySelector(".tab-panel.active")?.id?.replace("tab-", "");
        if (active && active !== "dashboard") {
          globalThis.switchTab?.("dashboard");
          return;
        }
        plugins.App?.exitApp?.();
      });
    } catch (_) {}
  }

  globalThis.FluxoNativeApp = Object.freeze({ platform, isNative });
  document.addEventListener("DOMContentLoaded", () => {
    markInstalled();
    configureAndroid();
  });
})();
