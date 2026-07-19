/**
 * Acesso local e criptografia do Vértice.
 * A senha nunca é salva: PBKDF2 valida o acesso e deriva a chave AES-GCM
 * mantida somente na memória enquanto a sessão está desbloqueada.
 */
(() => {
  const AUTH_KEY = "fluxo_ia_local_auth_v1";
  const STATE_KEY = "financeiro_v1";
  const PRE_IMPORT_KEY = `${STATE_KEY}_pre_import`;
  const ITERATIONS = 210000;
  const MAX_ATTEMPTS = 5;
  const LOCKOUT_MS = 30000;
  const ENVELOPE_VERSION = 1;

  let record = null;
  let encryptionKey = null;
  let unlocked = false;
  let bootPromise = null;
  let initialResolved = false;
  let resolveInitial;
  let lastActivityAt = Date.now();
  let inactivityTimer = null;
  let lockoutTimer = null;
  const initialUnlock = new Promise((resolve) => { resolveInitial = resolve; });

  const $ = (selector) => document.querySelector(selector);

  function bytesToBase64(bytes) {
    let binary = "";
    for (let index = 0; index < bytes.length; index += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    }
    return btoa(binary);
  }

  function base64ToBytes(value) {
    const binary = atob(String(value || ""));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  }

  function normalizeUsername(value) {
    return String(value || "").trim().toLowerCase();
  }

  function validUsername(value) {
    return /^[a-z0-9._@-]{3,60}$/.test(normalizeUsername(value));
  }

  function validPassword(value) {
    const password = String(value || "");
    return password.length >= 8 && /[a-zA-ZÀ-ÿ]/.test(password) && /\d/.test(password);
  }

  function constantTimeEqual(left, right) {
    const a = base64ToBytes(left);
    const b = base64ToBytes(right);
    if (a.length !== b.length) return false;
    let difference = 0;
    for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
    return difference === 0;
  }

  async function deriveCredentials(password, saltBytes, iterations = ITERATIONS) {
    if (!globalThis.crypto?.subtle) throw new Error("SECURE_CRYPTO_UNAVAILABLE");
    const material = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(String(password)),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = new Uint8Array(await crypto.subtle.deriveBits({
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBytes,
      iterations,
    }, material, 512));
    const verifier = bits.slice(0, 32);
    const key = await crypto.subtle.importKey("raw", bits.slice(32, 64), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    return { verifier: bytesToBase64(verifier), key };
  }

  function isEncryptedEnvelope(value) {
    return Boolean(value && typeof value === "object" && value.__fluxoEncrypted === ENVELOPE_VERSION && value.iv && value.data);
  }

  async function encryptWithKey(value, key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = new TextEncoder().encode(JSON.stringify(value));
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
    return {
      __fluxoEncrypted: ENVELOPE_VERSION,
      algorithm: "AES-GCM",
      iv: bytesToBase64(iv),
      data: bytesToBase64(ciphertext),
      updatedAt: new Date().toISOString(),
    };
  }

  async function decryptWithKey(value, key) {
    if (!isEncryptedEnvelope(value)) return value;
    try {
      const plaintext = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: base64ToBytes(value.iv) },
        key,
        base64ToBytes(value.data),
      );
      return JSON.parse(new TextDecoder().decode(plaintext));
    } catch (_) {
      throw new Error("ENCRYPTED_DATA_UNAVAILABLE");
    }
  }

  async function protectPayload(value) {
    if (!encryptionKey || !unlocked) throw new Error("AUTH_REQUIRED");
    return encryptWithKey(value, encryptionKey);
  }

  async function revealPayload(value) {
    if (!isEncryptedEnvelope(value)) return value;
    if (!encryptionKey || !unlocked) throw new Error("AUTH_REQUIRED");
    return decryptWithKey(value, encryptionKey);
  }

  function setMessage(message = "", tone = "") {
    const output = $("#authMessage");
    if (!output) return;
    output.textContent = message;
    output.className = `auth-message ${tone}`.trim();
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) button.dataset.originalLabel = button.textContent;
    button.disabled = busy;
    button.textContent = busy ? label : (button.dataset.originalLabel || button.textContent);
  }

  function showPanel(name) {
    ["loading", "create", "login", "reset"].forEach((panel) => {
      const element = $(`#auth${panel[0].toUpperCase()}${panel.slice(1)}Panel`);
      if (element) element.hidden = panel !== name;
    });
    setMessage("");
  }

  function showLogin(reason = "") {
    showPanel("login");
    const username = $("#loginUsername");
    if (username) username.value = record?.username || "";
    const subtitle = $("#authLoginSubtitle");
    if (subtitle) subtitle.textContent = reason === "inactive"
      ? "A sessão foi bloqueada por inatividade. Digite sua senha para continuar."
      : "Digite seus dados para acessar as informações protegidas neste aparelho.";
    updateLockoutUi();
    setTimeout(() => $("#loginPassword")?.focus(), 50);
  }

  function setAppLocked(locked) {
    const screen = $("#authScreen");
    const shell = $(".app-shell");
    if (screen) screen.hidden = !locked;
    if (shell) {
      shell.inert = locked;
      shell.setAttribute("aria-hidden", locked ? "true" : "false");
    }
    document.body.classList.toggle("auth-locked", locked);
    document.documentElement.dataset.authState = locked ? "locked" : "unlocked";
  }

  function activity() {
    if (unlocked) lastActivityAt = Date.now();
  }

  function startInactivityMonitor() {
    if (inactivityTimer) return;
    ["pointerdown", "keydown", "touchstart", "wheel"].forEach((eventName) => {
      document.addEventListener(eventName, activity, { passive: true });
    });
    inactivityTimer = setInterval(() => {
      const minutes = Number(record?.autoLockMinutes ?? 15);
      if (!unlocked || !minutes) return;
      if (Date.now() - lastActivityAt >= minutes * 60000) lock("inactive");
    }, 15000);
  }

  function unlock(key, reason = "login") {
    encryptionKey = key;
    unlocked = true;
    lastActivityAt = Date.now();
    setAppLocked(false);
    startInactivityMonitor();
    if (!initialResolved) {
      initialResolved = true;
      resolveInitial(currentUser());
    }
    installSettingsCard();
    globalThis.dispatchEvent?.(new CustomEvent("fluxo-auth-unlocked", { detail: { reason, user: currentUser() } }));
  }

  function lock(reason = "manual") {
    if (!record) return;
    encryptionKey = null;
    unlocked = false;
    setAppLocked(true);
    showLogin(reason);
    globalThis.dispatchEvent?.(new CustomEvent("fluxo-auth-locked", { detail: { reason } }));
  }

  async function saveRecord(next) {
    record = { ...next, updatedAt: new Date().toISOString() };
    await MobileKV.set(AUTH_KEY, record);
    return record;
  }

  async function createAccount(event) {
    event.preventDefault();
    const button = $("#createAccountBtn");
    const displayName = String($("#createDisplayName")?.value || "").trim();
    const username = normalizeUsername($("#createUsername")?.value);
    const password = String($("#createPassword")?.value || "");
    const confirmation = String($("#createPasswordConfirm")?.value || "");
    if (displayName.length < 2) return setMessage("Informe o seu nome.", "error");
    if (!validUsername(username)) return setMessage("Use um usuário com 3 a 60 caracteres: letras sem acento, números, ponto, traço, @ ou sublinhado.", "error");
    if (!validPassword(password)) return setMessage("A senha precisa ter pelo menos 8 caracteres, uma letra e um número.", "error");
    if (password !== confirmation) return setMessage("As duas senhas não são iguais.", "error");
    setBusy(button, true, "Criando acesso seguro…");
    try {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const derived = await deriveCredentials(password, salt);
      await saveRecord({
        version: 1,
        username,
        displayName: displayName.slice(0, 60),
        salt: bytesToBase64(salt),
        verifier: derived.verifier,
        iterations: ITERATIONS,
        autoLockMinutes: 15,
        failedAttempts: 0,
        lockUntil: null,
        createdAt: new Date().toISOString(),
      });
      unlock(derived.key, "created");
    } catch (error) {
      console.error("Falha ao criar acesso local:", error);
      setMessage(error.message === "SECURE_CRYPTO_UNAVAILABLE" ? "Este aparelho não oferece a criptografia necessária." : "Não foi possível criar o acesso local.", "error");
    } finally {
      setBusy(button, false);
    }
  }

  function updateLockoutUi() {
    clearInterval(lockoutTimer);
    const button = $("#loginBtn");
    const remaining = Math.max(0, Number(record?.lockUntil || 0) - Date.now());
    if (!remaining) {
      if (button) button.disabled = false;
      return;
    }
    const refresh = () => {
      const seconds = Math.max(0, Math.ceil((Number(record?.lockUntil || 0) - Date.now()) / 1000));
      if (!seconds) {
        clearInterval(lockoutTimer);
        if (button) button.disabled = false;
        setMessage("Você já pode tentar novamente.", "success");
        return;
      }
      if (button) button.disabled = true;
      setMessage(`Muitas tentativas. Aguarde ${seconds} segundo${seconds === 1 ? "" : "s"}.`, "error");
    };
    refresh();
    lockoutTimer = setInterval(refresh, 1000);
  }

  async function authenticate(event) {
    event.preventDefault();
    if (Number(record?.lockUntil || 0) > Date.now()) return updateLockoutUi();
    const button = $("#loginBtn");
    const username = normalizeUsername($("#loginUsername")?.value);
    const password = String($("#loginPassword")?.value || "");
    if (!username || !password) return setMessage("Informe o usuário e a senha.", "error");
    setBusy(button, true, "Verificando…");
    try {
      const derived = await deriveCredentials(password, base64ToBytes(record.salt), Number(record.iterations) || ITERATIONS);
      const valid = username === record.username && constantTimeEqual(derived.verifier, record.verifier);
      if (!valid) {
        const attempts = Number(record.failedAttempts || 0) + 1;
        const shouldLock = attempts >= MAX_ATTEMPTS;
        await saveRecord({ ...record, failedAttempts: shouldLock ? 0 : attempts, lockUntil: shouldLock ? Date.now() + LOCKOUT_MS : null });
        $("#loginPassword").value = "";
        setMessage(shouldLock ? "Muitas tentativas. O acesso foi bloqueado por 30 segundos." : `Usuário ou senha incorretos. Restam ${MAX_ATTEMPTS - attempts} tentativa(s).`, "error");
        if (shouldLock) updateLockoutUi();
        return;
      }
      await saveRecord({ ...record, failedAttempts: 0, lockUntil: null, lastLoginAt: new Date().toISOString() });
      $("#loginPassword").value = "";
      unlock(derived.key);
    } catch (error) {
      console.error("Falha ao autenticar:", error);
      setMessage("Não foi possível validar o acesso neste aparelho.", "error");
    } finally {
      setBusy(button, false);
      if (Number(record?.lockUntil || 0) > Date.now()) updateLockoutUi();
    }
  }

  async function changePassword(currentPassword, nextPassword) {
    if (!record || !unlocked) throw new Error("AUTH_REQUIRED");
    if (!validPassword(nextPassword)) throw new Error("WEAK_PASSWORD");
    const oldCredentials = await deriveCredentials(currentPassword, base64ToBytes(record.salt), Number(record.iterations) || ITERATIONS);
    if (!constantTimeEqual(oldCredentials.verifier, record.verifier)) throw new Error("CURRENT_PASSWORD_INVALID");

    const storedState = await MobileKV.get(STATE_KEY);
    const storedPreImport = await MobileKV.get(PRE_IMPORT_KEY);
    const plainState = await decryptWithKey(storedState, oldCredentials.key);
    const plainPreImport = await decryptWithKey(storedPreImport, oldCredentials.key);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const nextCredentials = await deriveCredentials(nextPassword, salt);
    const nextState = plainState == null ? plainState : await encryptWithKey(plainState, nextCredentials.key);
    const nextPreImport = plainPreImport == null ? plainPreImport : await encryptWithKey(plainPreImport, nextCredentials.key);
    const previousRecord = { ...record };
    try {
      if (nextState != null) await MobileKV.set(STATE_KEY, nextState);
      if (nextPreImport != null) await MobileKV.set(PRE_IMPORT_KEY, nextPreImport);
      await saveRecord({ ...record, salt: bytesToBase64(salt), verifier: nextCredentials.verifier, iterations: ITERATIONS, passwordChangedAt: new Date().toISOString() });
      encryptionKey = nextCredentials.key;
      lastActivityAt = Date.now();
    } catch (error) {
      if (storedState != null) await MobileKV.set(STATE_KEY, storedState);
      if (storedPreImport != null) await MobileKV.set(PRE_IMPORT_KEY, storedPreImport);
      await saveRecord(previousRecord);
      encryptionKey = oldCredentials.key;
      throw error;
    }
  }

  async function updateAutoLock(minutes) {
    const value = [0, 5, 15, 30, 60].includes(Number(minutes)) ? Number(minutes) : 15;
    await saveRecord({ ...record, autoLockMinutes: value });
    lastActivityAt = Date.now();
    return value;
  }

  async function resetLocalAccess() {
    await MobileKV.remove(STATE_KEY);
    await MobileKV.remove(PRE_IMPORT_KEY);
    await MobileKV.remove(AUTH_KEY);
    location.reload();
  }

  function currentUser() {
    if (!record) return null;
    return Object.freeze({
      username: record.username,
      displayName: record.displayName,
      autoLockMinutes: Number(record.autoLockMinutes ?? 15),
      createdAt: record.createdAt,
      lastLoginAt: record.lastLoginAt || null,
    });
  }

  function installSettingsCard() {
    const headerActions = $(".app-header .header-actions");
    if (headerActions && !$("#headerUserBtn")) {
      headerActions.insertAdjacentHTML("afterbegin", `<button aria-label="Bloquear sessão de ${escapeHtml(record?.displayName || record?.username || "usuário")}" class="header-user-button" id="headerUserBtn" title="Bloquear sessão" type="button"><span>${String(record?.displayName || record?.username || "U").slice(0, 1).toUpperCase()}</span></button>`);
      $("#headerUserBtn").addEventListener("click", () => lock("manual"));
    }
    const profileCard = $("#companyUsageTypeInput")?.closest(".content-card");
    if (!profileCard || $("#accessSecuritySection")) return;
    profileCard.insertAdjacentHTML("afterend", `
      <section class="content-card form-card access-security-card" id="accessSecuritySection">
        <div class="section-title-row"><div><p class="eyebrow">Acesso protegido</p><h2>Usuário, senha e bloqueio</h2></div><span class="status-badge positive">Criptografado</span></div>
        <div class="access-user-summary"><span class="access-user-avatar">${String(record?.displayName || record?.username || "U").slice(0, 1).toUpperCase()}</span><div><strong>${escapeHtml(record?.displayName || "Usuário local")}</strong><small>@${escapeHtml(record?.username || "usuario")}</small></div></div>
        <p class="section-description">Os dados são criptografados neste aparelho. A senha não é enviada para a internet e não existe recuperação por e-mail.</p>
        <label class="full-label"><span>Bloquear automaticamente</span><select id="autoLockSelect"><option value="5">Após 5 minutos</option><option value="15">Após 15 minutos</option><option value="30">Após 30 minutos</option><option value="60">Após 1 hora</option><option value="0">Somente manualmente</option></select></label>
        <div class="data-actions access-actions"><button class="button secondary" id="changePasswordToggle" type="button">Alterar senha</button><button class="button secondary" id="lockNowBtn" type="button">Bloquear agora</button></div>
        <form class="password-change-form" hidden id="passwordChangeForm">
          <div class="form-grid two-columns"><label><span>Senha atual</span><input autocomplete="current-password" id="currentPasswordInput" type="password" required></label><label><span>Nova senha</span><input autocomplete="new-password" id="nextPasswordInput" minlength="8" type="password" required></label><label class="full-width"><span>Confirmar nova senha</span><input autocomplete="new-password" id="nextPasswordConfirmInput" minlength="8" type="password" required></label></div>
          <p class="field-help">Use pelo menos 8 caracteres, uma letra e um número.</p>
          <div class="form-footer"><span class="form-message" id="passwordChangeMessage"></span><div class="button-row"><button class="button secondary" id="cancelPasswordChange" type="button">Cancelar</button><button class="button primary" type="submit">Salvar nova senha</button></div></div>
        </form>
      </section>`);
    $("#autoLockSelect").value = String(record?.autoLockMinutes ?? 15);
    $("#autoLockSelect").addEventListener("change", (event) => updateAutoLock(event.target.value));
    $("#lockNowBtn").addEventListener("click", () => lock("manual"));
    $("#changePasswordToggle").addEventListener("click", () => { $("#passwordChangeForm").hidden = false; $("#currentPasswordInput").focus(); });
    $("#cancelPasswordChange").addEventListener("click", () => { $("#passwordChangeForm").hidden = true; $("#passwordChangeForm").reset(); });
    $("#passwordChangeForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = $("#passwordChangeMessage");
      const submit = event.submitter;
      const current = $("#currentPasswordInput").value;
      const next = $("#nextPasswordInput").value;
      const confirmation = $("#nextPasswordConfirmInput").value;
      if (next !== confirmation) { message.textContent = "As novas senhas não são iguais."; message.className = "form-message error"; return; }
      setBusy(submit, true, "Protegendo dados…");
      try {
        await changePassword(current, next);
        message.textContent = "Senha alterada e dados criptografados novamente.";
        message.className = "form-message success";
        event.target.reset();
        setTimeout(() => { event.target.hidden = true; }, 900);
      } catch (error) {
        message.textContent = error.message === "CURRENT_PASSWORD_INVALID" ? "A senha atual está incorreta." : error.message === "WEAK_PASSWORD" ? "A nova senha precisa ter 8 caracteres, uma letra e um número." : "Não foi possível alterar a senha.";
        message.className = "form-message error";
      } finally { setBusy(submit, false); }
    });
  }

  function bindAuthScreen() {
    $("#createAccountForm")?.addEventListener("submit", createAccount);
    $("#loginForm")?.addEventListener("submit", authenticate);
    $("#forgotPasswordBtn")?.addEventListener("click", () => showPanel("reset"));
    $("#cancelResetBtn")?.addEventListener("click", () => showLogin());
    $("#resetAccessForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (String($("#resetConfirmation")?.value || "").trim().toUpperCase() !== "APAGAR DADOS") {
        return setMessage("Digite exatamente APAGAR DADOS para confirmar.", "error");
      }
      const button = event.submitter;
      setBusy(button, true, "Apagando…");
      try { await resetLocalAccess(); }
      catch (_) { setMessage("Não foi possível redefinir o acesso.", "error"); setBusy(button, false); }
    });
    document.querySelectorAll("[data-auth-password-toggle]").forEach((toggle) => {
      toggle.addEventListener("change", () => {
        const panel = toggle.closest("form");
        panel?.querySelectorAll('input[type="password"], input[data-password-visible]').forEach((input) => {
          input.type = toggle.checked ? "text" : "password";
          input.toggleAttribute("data-password-visible", toggle.checked);
        });
      });
    });
  }

  async function bootstrap() {
    if (bootPromise) return bootPromise;
    bootPromise = (async () => {
      setAppLocked(true);
      bindAuthScreen();
      try {
        record = await MobileKV.get(AUTH_KEY) || null;
        if (record?.username && record?.salt && record?.verifier) showLogin();
        else showPanel("create");
      } catch (error) {
        console.error("Falha ao abrir autenticação local:", error);
        showPanel("loading");
        setMessage("Não foi possível abrir o armazenamento seguro deste aparelho.", "error");
      }
    })();
    return bootPromise;
  }

  async function ready() {
    await bootstrap();
    return initialUnlock;
  }

  document.addEventListener("DOMContentLoaded", bootstrap);

  const publicApi = {
    ready,
    lock,
    isLocked: () => !unlocked,
    isEncryptedEnvelope,
    protectPayload,
    revealPayload,
    currentUser,
    changePassword,
    updateAutoLock,
  };

  if (globalThis.__FLUXO_TEST__) {
    publicApi.__test = Object.freeze({
      deriveCredentials,
      encryptWithKey,
      decryptWithKey,
      normalizeUsername,
      validUsername,
      validPassword,
      constantTimeEqual,
    });
  }

  globalThis.LocalAuth = Object.freeze(publicApi);
})();
