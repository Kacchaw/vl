/**
 * Configuração comercial do Vértice.
 *
 * Este arquivo pode ser personalizado antes da publicação sem alterar o
 * restante do aplicativo. Não coloque chaves privadas, senhas ou tokens aqui.
 */
(() => {
  const config = {
    productId: "fluxo-ia",
    name: "Vértice",
    edition: "Aplicativos Android & Windows",
    version: "4.0.0",
    legalVersion: "2026-07-18",
    seller: {
      name: "Fornecedor identificado no comprovante de aquisição",
      supportEmail: "",
      supportWhatsapp: "",
    },
    costs: {
      mandatorySubscription: false,
      mandatoryApi: false,
      mandatoryBackend: false,
    },
    licensing: {
      enabled: true,
      trialDays: 15,
      storagePrefix: "fluxo_ia_comercial_v1",
      publicKeyPem: `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE2EWC8P1ZYvQYg3aCIrZYJ5pCWZ3i
HvEzpwfPTFHsz4eKAg8aO32UZ2d3tZYbJgHsTv9ruAAhm00fravgzODO7Q==
-----END PUBLIC KEY-----`,
    },
  };

  globalThis.ProductConfig = Object.freeze(config);
})();
