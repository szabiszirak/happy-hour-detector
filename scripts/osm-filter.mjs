// Mely OSM-elemek kerülnek be kocsmaként. Kocsma / bár / sörkert / klub mindig; kávézó vagy étterem csak akkor,
// ha az OSM szerint italt is mér (bar=yes, drink:*), sörfőzde, vagy a neve bárra utal.
// A névben szereplő „bár” nem mindig kocsma: ételbár, salátabár, kollagénbár, cukrászda – ezek kimaradnak.
export const BARLIKE_NAME = /(b[aá]r\b|bar\b|pub\b|s[öo]r|bor[oó]z|kocsma|tap\s?house|taproom|csapsz|pince|presszó|brewing|wine|jazz)/i;
export const NOT_BARLIKE_NAME = /(ételbár|etelbar|food\s?bar|saláta\s?bár|salad\s?bar|tejbár|kollagén|collagen|cukrászd|smoothie|juice\s?bar|nail\s?bar|brow\s?bar|lash\s?bar|szépség)/i;

export function isBarLike(t) {
  if (["pub", "bar", "biergarten", "nightclub"].includes(t.amenity)) return true;
  if (t.craft === "brewery" || t.bar === "yes" || Boolean(t.brewery)) return true;
  if (t["drink:beer"] === "yes" || t["drink:wine"] === "yes" || t["drink:cocktail"] === "yes") return true;
  const name = t.name ?? "";
  return BARLIKE_NAME.test(name) && !NOT_BARLIKE_NAME.test(name);
}
