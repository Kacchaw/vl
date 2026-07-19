import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.resolve(import.meta.dirname, "..");
let checks = 0;

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function check(condition, message) {
  assert.ok(condition, message);
  checks += 1;
}

function exists(relativePath) {
  check(fs.existsSync(path.join(root, relativePath)), `Arquivo ausente: ${relativePath}`);
}

[
  "package.json",
  "package-lock.json",
  "capacitor.config.json",
  "desktop/main.cjs",
  "desktop/preload.cjs",
  "web/index.html",
  "web/local-auth.js",
  "web/local-auth.css",
  "web/goals.js",
  "web/goals.css",
  "web/icons/vertice-glyph.svg",
  "web/icons/vertice-mark.svg",
  "web/native-app.js",
  "web/native-app.css",
  "android/gradlew",
  "android/app/build.gradle",
  "android/app/src/main/AndroidManifest.xml",
  ".github/workflows/gerar-aplicativos.yml",
  "LEIA-PRIMEIRO.md",
  "COMO-GERAR-APK-E-EXE-NO-GITHUB.md",
  "MIGRAR-DADOS-DO-SITE.md",
].forEach(exists);

const pkg = JSON.parse(read("package.json"));
check(pkg.version === "4.0.0", "Versão do pacote incorreta");
check(pkg.productName === "Vértice", "Nome comercial do aplicativo incorreto");
check(pkg.main === "desktop/main.cjs", "Entrada Electron incorreta");
check(pkg.dependencies["@capacitor/android"] === "8.4.2", "Capacitor Android não fixado");
check(pkg.devDependencies.electron === "43.1.1", "Electron não fixado");
check(pkg.build.win.target.some((item) => item.target === "nsis"), "Instalador NSIS ausente");
check(pkg.build.win.target.some((item) => item.target === "portable"), "Versão portátil ausente");
check(pkg.build.nsis.deleteAppDataOnUninstall === false, "Desinstalação apagaria dados locais");

const capacitor = JSON.parse(read("capacitor.config.json"));
check(capacitor.appId === "br.com.fluxoia.app", "ID Android incorreto");
check(capacitor.webDir === "web", "Diretório web incorreto");

const electron = read("desktop/main.cjs");
check(electron.includes("contextIsolation: true"), "Isolamento Electron ausente");
check(electron.includes("nodeIntegration: false"), "Integração Node insegura");
check(electron.includes("sandbox: true"), "Sandbox Electron ausente");
check(electron.includes('ipcMain.handle("fluxo:save-file"'), "Salvamento nativo Windows ausente");
check(electron.includes("path.basename"), "Nome de arquivo Windows não é sanitizado");
check(electron.includes("isInternalAppUrl"), "Páginas legais internas não são tratadas");
check(electron.includes('app.setPath("userData", path.join(app.getPath("appData"), "Fluxo IA"))'), "Atualização Windows não preserva os dados da versão anterior");

const native = read("web/native-app.js");
check(native.includes("FluxoNativeDownloads"), "Adaptador de arquivos nativos ausente");
check(native.includes('directory: "DOCUMENTS"'), "Backup em Documentos Android ausente");
check(native.includes("plugins.Share"), "Compartilhamento Android ausente");
check(native.includes("backButton"), "Botão voltar Android ausente");
check(native.includes("StatusBar"), "Barra de status Android ausente");

const html = read("web/index.html");
check(html.includes("Vértice 4.0"), "Versão visível incorreta");
check(html.includes('id="tab-goals"'), "Área de objetivos e metas ausente");
check(html.includes('id="goalModal"'), "Editor de objetivos e metas ausente");
check(html.includes('src="goals.js"') && html.includes('href="goals.css"'), "Módulo de metas não está carregado");
check(html.includes('src="native-app.js"'), "Script nativo não carregado");
check(html.indexOf('src="native-app.js"') < html.indexOf('src="app.js"'), "Adaptador nativo carrega tarde demais");
check(html.includes('id="authScreen"'), "Tela de acesso local ausente");
check(html.includes('id="authCreatePanel"'), "Criação de usuário ausente");
check(html.includes('id="authLoginPanel"'), "Login com usuário e senha ausente");
check(html.includes('id="authResetPanel"'), "Redefinição segura de acesso ausente");
check(html.includes('class="app-shell" inert'), "Aplicativo não inicia bloqueado");
check(html.indexOf('src="local-auth.js"') < html.indexOf('src="app.js"'), "Autenticação carrega tarde demais");
check(html.includes("guided-tutorial.js"), "Tutorial acompanhado ausente");
check(html.includes("interactive-reports.js"), "Gráficos interativos ausentes");
check(html.includes("profile-interface.js"), "Interfaces por perfil ausentes");

const manifest = read("android/app/src/main/AndroidManifest.xml");
check(manifest.includes('android:usesCleartextTraffic="true"'), "Acesso opcional a IA local Android bloqueado");
check(manifest.includes('android:allowBackup="true"'), "Backup Android desativado");

const gradle = read("android/app/build.gradle");
check(gradle.includes("versionCode 400"), "Version code Android incorreto");
check(gradle.includes('versionName "4.0.0"'), "Version name Android incorreta");
check(gradle.includes("FLUXO_ANDROID_KEYSTORE_PATH"), "Configuração de assinatura Android ausente");

const workflow = read(".github/workflows/gerar-aplicativos.yml");
check(workflow.includes("runs-on: ubuntu-latest"), "Job Android ausente");
check(workflow.includes("runs-on: windows-latest"), "Job Windows ausente");
check(workflow.includes("./gradlew assembleRelease"), "Compilação APK comercial ausente");
check(workflow.includes("./gradlew assembleDebug"), "Compilação APK de teste ausente");
check(workflow.includes("FLUXO_ANDROID_KEYSTORE_BASE64"), "Segredo da assinatura Android ausente");
check(workflow.includes("npm run build:windows"), "Compilação Windows ausente");
check(workflow.includes("Vertice-Android-COMERCIAL-v4.0.0.apk"), "APK comercial não é renomeado");
check(workflow.includes("Vertice-Android-TESTE-v4.0.0.apk"), "APK de teste não é identificado");
check(workflow.match(/actions\/upload-artifact@v4/g)?.length === 2, "Publicação dos dois artefatos ausente");

const app = read("web/app.js");
check(app.includes("async function downloadFile"), "Download não suporta adaptador assíncrono");
check(app.includes("FluxoNativeDownloads?.save"), "Download não usa API nativa");
check(app.includes("await downloadFile"), "Exportações não aguardam salvamento nativo");

const product = read("web/product-config.js");
check(product.includes('name: "Vértice"') && product.includes('version: "4.0.0"'), "Configuração comercial desatualizada");
check(product.includes('legalVersion: "2026-07-18"'), "Versão dos documentos legais desatualizada");

const auth = read("web/local-auth.js");
check(auth.includes('const ITERATIONS = 210000'), "Derivação de senha está fraca ou ausente");
check(auth.includes('hash: "SHA-256"'), "PBKDF2 não usa SHA-256");
check(auth.includes('{ name: "AES-GCM" }'), "Criptografia AES-GCM ausente");
check(auth.includes("MAX_ATTEMPTS = 5"), "Limite de tentativas ausente");
check(auth.includes("LOCKOUT_MS = 30000"), "Bloqueio temporário ausente");
check(auth.includes("autoLockMinutes"), "Bloqueio por inatividade ausente");
check(auth.includes('"APAGAR DADOS"'), "Redefinição destrutiva não exige confirmação explícita");

const storage = read("web/storage.js");
check(storage.includes("LocalAuth.protectPayload"), "Dados locais não são criptografados ao salvar");
check(storage.includes("LocalAuth.revealPayload"), "Dados locais não são descriptografados ao abrir");
check(storage.match(/LocalAuth\.protectPayload/g)?.length >= 2, "Cópia pré-importação não é protegida");
check(storage.includes("goals: []") && storage.includes("function sanitizeGoal"), "Persistência de metas ausente");
check(storage.includes("async addGoal") && storage.includes("async updateGoal") && storage.includes("async removeGoal"), "Operações completas de metas ausentes");
check(storage.includes('"productionBatches", "goals", "auditLog"'), "Metas não participam da resolução de conflitos");

const profiles = read("web/profile-interface.js");
check(profiles.includes('allowedTabs: ["dashboard", "finance", "goals", "reports", "settings", "more"]'), "Perfil pessoal expõe o Agente IA ou módulos empresariais");
check(profiles.includes('allowedTabs: ["dashboard", "finance", "goals", "sales", "parties", "reports", "agent", "settings", "more"]'), "Perfil Pro não está especializado");
check(profiles.includes('allowedTabs: ["dashboard", "finance", "goals", "sales", "stock", "production", "parties", "reports", "agent", "settings", "more"]'), "Perfil Gestão está incompleto");
check(profiles.includes('setVisible(document.querySelector("#openAgentBtn"), type !== "personal")'), "Ação do Agente IA não é removida do perfil Pessoal");
check(profiles.includes("Vida financeira") && profiles.includes("Trabalho autônomo") && profiles.includes("Gestão empresarial"), "Identidades dos três públicos estão incompletas");

const adaptive = read("web/adaptive-ui.css");
check(adaptive.includes('data-usage-profile="personal"'), "Tema pessoal ausente");
check(adaptive.includes('data-usage-profile="professional"'), "Tema profissional ausente");
check(adaptive.includes('data-usage-profile="business"'), "Tema empresarial ausente");
check(adaptive.includes("max-width: 1120px") && adaptive.includes("max-width: 1360px") && adaptive.includes("grid-template-columns: 230px"), "Layouts dos públicos não são realmente distintos");
check(adaptive.includes("--brand-950: #08142d") && adaptive.includes("--accent-500: #2f6df6"), "Identidade visual Vértice não está aplicada");

const serviceWorker = read("web/sw.js");
check(serviceWorker.includes("vertice-aplicativos-v4.0.0"), "Cache offline desatualizado");
check(serviceWorker.includes('"./local-auth.js"') && serviceWorker.includes('"./local-auth.css"'), "Login não está disponível offline");
check(serviceWorker.includes('"./goals.js"') && serviceWorker.includes('"./goals.css"'), "Metas não estão disponíveis offline");

const goals = read("web/goals.js");
check(goals.includes('personal: [') && goals.includes('professional: [') && goals.includes('business: ['), "Tipos de meta por público ausentes");
check(goals.includes('"financial_reserve"') && goals.includes('"revenue"') && goals.includes('"production"') && goals.includes('"margin"'), "Indicadores essenciais não foram implementados");
check(goals.includes("Analisar com Agente IA") && goals.includes('profile() !== "personal"'), "Agente IA das metas não está restrito a Pro e Gestão");

const goalsState = { company: { usageType: "professional" }, transactions: [], parties: [], productionBatches: [], goals: [] };
const goalsContext = {
  console, state: goalsState,
  document: { addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } },
  window: { addEventListener() {} },
  FinanceCore: {
    currentMonthRange() { const now = new Date(); return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth() + 1, 1) }; },
    allTimeBalance() { return 4200; }, fmtBRL(value) { return `R$ ${value}`; }, normalize(value) { return String(value || "").toLowerCase(); },
  },
  EnterpriseCore: { salesMetrics() { return { revenue: 8000, count: 4, margin: 32, averageTicket: 2000 }; } },
};
goalsContext.globalThis = goalsContext;
vm.runInNewContext(goals, goalsContext, { filename: "goals.js" });
check(goalsContext.VerticeGoals.metricValue({ metric: "revenue", linked: true }, goalsState) === 8000, "Meta ligada ao faturamento calcula valor incorreto");
check(goalsContext.VerticeGoals.progress({ metric: "manual", linked: false, manualValue: 3000, target: 12000 }, goalsState).percent === 25, "Progresso manual da meta está incorreto");
check(goalsContext.VerticeGoals.metricValue({ metric: "margin", linked: true }, goalsState) === 32, "Meta de margem calcula valor incorreto");

const authContext = {
  console,
  crypto: webcrypto,
  TextEncoder,
  TextDecoder,
  Uint8Array,
  btoa,
  atob,
  setInterval,
  clearInterval,
  setTimeout,
  clearTimeout,
  CustomEvent: class CustomEvent {},
  document: { addEventListener() {}, querySelector() { return null; } },
  location: { reload() {} },
  __FLUXO_TEST__: true,
};
authContext.globalThis = authContext;
vm.runInNewContext(auth, authContext, { filename: "local-auth.js" });
const authTest = authContext.LocalAuth.__test;
check(Boolean(authTest), "API interna de teste da autenticação ausente");
check(authTest.normalizeUsername("  Maria.SILVA ") === "maria.silva", "Usuário não é normalizado");
check(authTest.validUsername("maria.silva") && !authTest.validUsername("ma"), "Validação de usuário incorreta");
check(authTest.validPassword("Fluxo2026") && !authTest.validPassword("curta"), "Validação de senha incorreta");
const salt = webcrypto.getRandomValues(new Uint8Array(16));
const credentials = await authTest.deriveCredentials("Fluxo2026", salt, 5000);
const repeated = await authTest.deriveCredentials("Fluxo2026", salt, 5000);
const incorrect = await authTest.deriveCredentials("Outra2026", salt, 5000);
check(authTest.constantTimeEqual(credentials.verifier, repeated.verifier), "Senha correta não produz o mesmo verificador");
check(!authTest.constantTimeEqual(credentials.verifier, incorrect.verifier), "Senha incorreta produz o mesmo verificador");
const protectedSample = await authTest.encryptWithKey({ saldo: 1250, nome: "Maria" }, credentials.key);
check(protectedSample.__fluxoEncrypted === 1 && protectedSample.algorithm === "AES-GCM", "Envelope criptografado inválido");
const revealedSample = await authTest.decryptWithKey(protectedSample, credentials.key);
check(revealedSample.saldo === 1250 && revealedSample.nome === "Maria", "Dados criptografados não são recuperados");
const tamperedSample = { ...protectedSample, data: `${protectedSample.data.slice(0, -4)}AAAA` };
await assert.rejects(() => authTest.decryptWithKey(tamperedSample, credentials.key), /ENCRYPTED_DATA_UNAVAILABLE/);
checks += 1;

const forbiddenNames = [];
function inspect(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (["node_modules", ".git", "build", "dist"].includes(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) inspect(absolute);
    else if (/private[-_. ]?key|chave[-_. ]?privada|\.jks$|\.keystore$/i.test(entry.name)) forbiddenNames.push(absolute);
  }
}
inspect(root);
check(forbiddenNames.length === 0, `Segredos encontrados: ${forbiddenNames.join(", ")}`);

console.log(`OK — ${checks} verificações dos aplicativos passaram.`);
