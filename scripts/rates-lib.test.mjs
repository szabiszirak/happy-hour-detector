import { describe, expect, it } from "vitest";
import { parseMnbRates } from "./rates-lib.mjs";

const INNER = `<MNBCurrentExchangeRates><Day date="2026-12-08"><Rate unit="1" curr="EUR">368,57</Rate><Rate unit="100" curr="JPY">219,05</Rate><Rate unit="1" curr="USD">339,79</Rate></Day></MNBCurrentExchangeRates>`;
const SOAP = `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><GetCurrentExchangeRatesResponse xmlns="http://www.mnb.hu/webservices/"><GetCurrentExchangeRatesResult>${INNER.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</GetCurrentExchangeRatesResult></GetCurrentExchangeRatesResponse></s:Body></s:Envelope>`;

describe("MNB-árfolyamok feldolgozása", () => {
  it("SOAP-válaszból (escape-elt belső XML): dátum, EUR, USD", () => {
    expect(parseMnbRates(SOAP)).toEqual({ date: "2026-12-08", rates: { EUR: 368.57, USD: 339.79 } });
  });
  it("egységre vetít (100 JPY)", () => {
    expect(parseMnbRates(INNER, ["JPY"])).toEqual({ date: "2026-12-08", rates: { JPY: 2.1905 } });
  });
  it("hiányzó deviza vagy hibás válasz → null", () => {
    expect(parseMnbRates(INNER, ["EUR", "GBP"])).toBeNull();
    expect(parseMnbRates("<html>hiba</html>")).toBeNull();
    expect(parseMnbRates(undefined)).toBeNull();
    expect(parseMnbRates(`<Day date="2026-12-08"><Rate unit="1" curr="EUR">abc</Rate></Day>`, ["EUR"])).toBeNull();
  });
});
