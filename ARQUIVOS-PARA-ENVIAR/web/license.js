/** Licenciamento comercial offline, sem servidor e sem coleta de dados. */
(() => {
  const config = globalThis.ProductConfig || {};
  const licenseConfig = config.licensing || {};
  const DAY_MS = 24 * 60 * 60 * 1000;
  const memoryStorage = new Map();

  function storageGet(key) {
    try { return localStorage.getItem(key); }
    catch (_) { return memoryStorage.get(key) || null; }
  }

  function storageSet(key, value) {
    try { localStorage.setItem(key, value); }
    catch (_) { memoryStorage.set(key, value); }
  }

  function storageRemove(key) {
    try { localStorage.removeItem(key); }
    catch (_) { memoryStorage.delete(key); }
  }

  function key(suffix) {
    return `${licenseConfig.storagePrefix || "fluxo_ia_comercial_v1"}_${suffix}`;
  }

  function base64UrlToBytes(value) {
    const normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const binary = atob(padded);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  }

  function decodeJson(value) {
    return JSON.parse(new TextDecoder().decode(base64UrlToBytes(value)));
  }

  function pemToBytes(pem) {
    const body = String(pem || "")
      .replace(/-----BEGIN PUBLIC KEY-----/g, "")
      .replace(/-----END PUBLIC KEY-----/g, "")
      .replace(/\s+/g, "");
    if (!body) throw new Error("LICENSE_PUBLIC_KEY_MISSING");
    return Uint8Array.from(atob(body), (character) => character.charCodeAt(0));
  }

  function normalizeCode(code) {
    return String(code || "").trim().replace(/\s+/g, "");
  }

  function validDate(value) {
    const time = value ? new Date(value).getTime() : NaN;
    return Number.isFinite(time) ? time : null;
  }

  async function verify(code, now = Date.now()) {
    const normalized = normalizeCode(code);
    const [prefix, encodedPayload, encodedSignature, ...extra] = normalized.split(".");
    if (prefix !== "FLX1" || !encodedPayload || !encodedSignature || extra.length) {
      return { valid: false, reason: "LICENSE_INVALID_FORMAT" };
    }

    try {
      const publicKey = await crypto.subtle.importKey(
        "spki",
        pemToBytes(licenseConfig.publicKeyPem),
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"],
      );
      const signedData = new TextEncoder().encode(`FLX1.${encodedPayload}`);
      const signature = base64UrlToBytes(encodedSignature);
      const signatureValid = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        publicKey,
        signature,
        signedData,
      );
      if (!signatureValid) return { valid: false, reason: "LICENSE_INVALID_SIGNATURE" };

      const payload = decodeJson(encodedPayload);
      if (payload.version !== 1 || payload.productId !== config.productId || !payload.licenseId || !payload.customer) {
        return { valid: false, reason: "LICENSE_WRONG_PRODUCT" };
      }
      const issuedAt = validDate(payload.issuedAt);
      if (!issuedAt || issuedAt > now + DAY_MS) return { valid: false, reason: "LICENSE_INVALID_DATE" };
      const expiresAt = validDate(payload.expiresAt);
      if (payload.expiresAt && !expiresAt) return { valid: false, reason: "LICENSE_INVALID_DATE" };
      if (expiresAt && now >= expiresAt) return { valid: false, reason: "LICENSE_EXPIRED", payload };
      return { valid: true, payload };
    } catch (_) {
      return { valid: false, reason: "LICENSE_INVALID" };
    }
  }

  function trial(now = Date.now()) {
    let startedAt = validDate(storageGet(key("trial_started_at")));
    if (!startedAt || startedAt > now) {
      startedAt = now;
      storageSet(key("trial_started_at"), new Date(startedAt).toISOString());
    }
    const trialDays = Math.max(1, Number(licenseConfig.trialDays) || 15);
    const expiresAt = startedAt + trialDays * DAY_MS;
    const remainingMs = expiresAt - now;
    return {
      kind: "trial",
      allowed: remainingMs > 0,
      startedAt: new Date(startedAt).toISOString(),
      expiresAt: new Date(expiresAt).toISOString(),
      daysLeft: Math.max(0, Math.ceil(remainingMs / DAY_MS)),
    };
  }

  async function status(now = Date.now()) {
    if (!licenseConfig.enabled) return { kind: "disabled", allowed: true, daysLeft: null };
    const code = storageGet(key("license_code"));
    if (code) {
      const result = await verify(code, now);
      if (result.valid) return { kind: "licensed", allowed: true, code, payload: result.payload, daysLeft: null };
      if (result.reason === "LICENSE_EXPIRED") return { kind: "expired_license", allowed: false, code, payload: result.payload, reason: result.reason, daysLeft: 0 };
    }
    return trial(now);
  }

  async function activate(code) {
    const normalized = normalizeCode(code);
    const result = await verify(normalized);
    if (!result.valid) return result;
    storageSet(key("license_code"), normalized);
    return { valid: true, status: await status(), payload: result.payload };
  }

  function removeLicense() {
    storageRemove(key("license_code"));
  }

  globalThis.LicenseManager = Object.freeze({ verify, status, activate, removeLicense, normalizeCode });
})();
