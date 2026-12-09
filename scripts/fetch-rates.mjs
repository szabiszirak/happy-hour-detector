// Napi MNB-középárfolyam (EUR, USD) → data/exchange-rates.json. GitHub Actionsben fut (a „Napi árfolyam” munkafolyamat).
//   node scripts/fetch-rates.mjs [data-mappa]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { MNB_ENDPOINT, MNB_SOAP_BODY, parseMnbRates } from "./rates-lib.mjs";

const dataDir = process.argv[2] ?? "data";
const file = join(dataDir, "exchange-rates.json");
const res = await fetch(MNB_ENDPOINT, {
  method: "POST",
  headers: { "content-type": "text/xml; charset=utf-8", soapaction: "http://www.mnb.hu/webservices/MNBArfolyamServiceSoap/GetCurrentExchangeRates" },
  body: MNB_SOAP_BODY,
});
const parsed = parseMnbRates(await res.text());
if (!res.ok || !parsed) {
  console.error(`Az MNB-árfolyam nem olvasható (HTTP ${res.status}).`);
  process.exit(1);
}
const prev = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
if (prev?.date === parsed.date && JSON.stringify(prev.rates) === JSON.stringify(parsed.rates)) {
  console.log(`Nincs változás (${parsed.date}).`);
  process.exit(0);
}
const out = {
  _info: "MNB hivatalos középárfolyam (https://www.mnb.hu/arfolyamok), 1 egység = ennyi forint. Napi frissítés: .github/workflows/fetch-rates.yml",
  source: "MNB",
  date: parsed.date,
  fetchedAt: new Date().toISOString(),
  rates: parsed.rates,
};
writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
console.log(`Árfolyam ${parsed.date}: 1 EUR = ${parsed.rates.EUR} Ft, 1 USD = ${parsed.rates.USD} Ft`);
