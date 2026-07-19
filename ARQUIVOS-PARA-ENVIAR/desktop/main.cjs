const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fileURLToPath } = require("node:url");

const APP_ID = "br.com.fluxoia.desktop";
const WEB_ROOT = path.join(__dirname, "..", "web");
let mainWindow = null;

// Mantém o mesmo diretório local da versão Fluxo IA para preservar dados e login após a atualização.
app.setPath("userData", path.join(app.getPath("appData"), "Fluxo IA"));
app.setName("Vértice");
app.setAppUserModelId(APP_ID);

function isExternalUrl(url) {
  return /^https?:\/\//i.test(String(url || ""));
}

function isInternalAppUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "file:") return false;
    const relative = path.relative(WEB_ROOT, fileURLToPath(parsed));
    return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
  } catch (_) {
    return false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: "Vértice",
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 600,
    show: false,
    backgroundColor: "#f4f6fa",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.loadFile(path.join(WEB_ROOT, "index.html"));
  mainWindow.once("ready-to-show", () => mainWindow?.show());

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalUrl(url)) shell.openExternal(url);
    if (isInternalAppUrl(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          parent: mainWindow,
          width: 900,
          height: 760,
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isExternalUrl(url)) return;
    event.preventDefault();
    shell.openExternal(url);
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("fluxo:save-file", async (_event, payload = {}) => {
  const safeName = path.basename(String(payload.filename || "vertice-arquivo.txt"));
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Salvar arquivo do Vértice",
    defaultPath: safeName,
    filters: [
      { name: "Arquivo do Vértice", extensions: [path.extname(safeName).slice(1) || "txt"] },
      { name: "Todos os arquivos", extensions: ["*"] },
    ],
  });
  if (result.canceled || !result.filePath) return { saved: false, canceled: true };
  await fs.writeFile(result.filePath, String(payload.content ?? ""), "utf8");
  return { saved: true, path: result.filePath };
});

ipcMain.handle("fluxo:open-external", async (_event, url) => {
  if (!isExternalUrl(url)) return false;
  await shell.openExternal(url);
  return true;
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
