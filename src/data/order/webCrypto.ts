// CryptoPort a Web Crypto API-ra (böngésző és Node 20+ egyaránt).
import type { CryptoPort } from "../../domain/order/service";

export const webCrypto: CryptoPort = {
  async sha256Hex(s) {
    const buf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  },
  randomBytes(n) {
    return globalThis.crypto.getRandomValues(new Uint8Array(n));
  },
};
