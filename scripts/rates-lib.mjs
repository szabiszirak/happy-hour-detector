// MNB hivatalos (közép)árfolyamok – a webszolgáltatás XML-válaszának feldolgozása (tiszta függvények, tesztelve).

/** A SOAP-kérés törzse: GetCurrentExchangeRates (az aznapi, vagy a legutóbbi munkanapi árfolyamok). */
export const MNB_ENDPOINT = "http://www.mnb.hu/arfolyamok.asmx";
export const MNB_SOAP_BODY = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetCurrentExchangeRates xmlns="http://www.mnb.hu/webservices/"/></soap:Body></soap:Envelope>`;

const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/**
 * A válaszból (a SOAP-borítékban escape-elt XML, vagy maga a belső XML) a nap dátuma és a kért devizák
 * egy egységre vetített forint-árfolyama. Hibás / hiányos válaszra null.
 */
export function parseMnbRates(xml, wanted = ["EUR", "USD"]) {
  const inner = unescape(String(xml ?? ""));
  const day = /<Day\s+date="(\d{4}-\d{2}-\d{2})"\s*>([\s\S]*?)<\/Day>/.exec(inner);
  if (!day) return null;
  const rates = {};
  const re = /<Rate\s+([^>]*)>([^<]+)<\/Rate>/g;
  let m;
  while ((m = re.exec(day[2]))) {
    const curr = /curr="([A-Z]{3})"/.exec(m[1])?.[1];
    const unit = Number(/unit="(\d+)"/.exec(m[1])?.[1] ?? 1);
    const value = Number(m[2].trim().replace(/\s/g, "").replace(",", "."));
    if (curr && wanted.includes(curr) && Number.isFinite(value) && value > 0 && unit > 0) rates[curr] = Math.round((value / unit) * 10000) / 10000;
  }
  if (!wanted.every((c) => rates[c])) return null;
  return { date: day[1], rates };
}
