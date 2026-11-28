// Asztalhoz kötött QR-token. 128 bit véletlen, base64url (22 karakter). A szerveren csak a lenyomatát tároljuk,
// így adatszivárgásnál sem lehet belőle QR-kódot gyártani; a kocsmáros bármikor lecserélheti (régi kód megszűnik).

const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export const TOKEN_BYTES = 16;
export const TOKEN_LENGTH = 22;
const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

/** Véletlen bájtokból token. A véletlenforrást (crypto.getRandomValues / randomBytes) a hívó adja. */
export function encodeToken(bytes: Uint8Array): string {
  if (bytes.length !== TOKEN_BYTES) throw new Error(`A tokenhez ${TOKEN_BYTES} bájt kell.`);
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 6) {
      out += B64URL[(value >>> (bits - 6)) & 63];
      bits -= 6;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += B64URL[(value << (6 - bits)) & 63];
  return out;
}

export const isValidToken = (t: unknown): t is string => typeof t === "string" && TOKEN_RE.test(t);

/** A QR-kódba írt cím: <alap>#/t/<token>. A token a hash részben van, így nem kerül szervernaplóba / Referer-be. */
export function tableUrl(baseUrl: string, token: string): string {
  if (!isValidToken(token)) throw new Error("Érvénytelen token.");
  return `${baseUrl.replace(/#.*$/, "").replace(/\/?$/, "/")}#/t/${token}`;
}

/** Token kiolvasása egy címből vagy hash-ből („#/t/<token>”). Bármi más → null. */
export function parseTableToken(urlOrHash: string): string | null {
  const m = urlOrHash.match(/#\/t\/([A-Za-z0-9_-]+)(?:[/?].*)?$/);
  return m && isValidToken(m[1]) ? m[1] : null;
}
