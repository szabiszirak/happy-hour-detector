#!/usr/bin/env node
// Havi ár-frissítés (C): node scripts/extract-prices.mjs <menus-raw mappa> <data mappa>
// A fetch-menus.mjs letöltött szövegéből az Anthropic API (ANTHROPIC_API_KEY) kiolvassa az italárakat, a
// price-extract-lib.mjs pedig csak a forrásszöveggel szó szerint alátámasztott tételeket tartja meg.
// Kimenet: data/website-prices.json (a változott helyek régi itallapja a `_previous` alatt – kocsmárosú helyen az app
// ebből jóváhagyást kér). Kulcs nélkül nem csinál semmit (a munkafolyamat ilyenkor kihagyja a lépést).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { buildPrompt, mergeWebsitePrices, numberedText, parseModelJson, verifiedDrinks } from "./price-extract-lib.mjs";

const [rawDir = "menus-raw", dataDir = "data"] = process.argv.slice(2);
const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.PRICE_MODEL || "claude-sonnet-5-5";
if (!KEY) {
  console.log("Nincs ANTHROPIC_API_KEY – az ár-kiolvasás kimarad.");
  process.exit(0);
}

async function ask(prompt) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(`${process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com"}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 8000, temperature: 0, messages: [{ role: "user", content: prompt }] }),
    });
    if (r.ok) {
      const j = await r.json();
      return (j.content ?? []).map((c) => c.text ?? "").join("");
    }
    if (r.status === 429 || r.status >= 500) {
      await new Promise((res) => setTimeout(res, 5000 * (attempt + 1)));
      continue;
    }
    const err = new Error(`API hiba: ${r.status} ${(await r.text()).slice(0, 200)}`);
    if (r.status === 401 || r.status === 403) err.fatal = true; // rossz / nem Anthropic-kulcs: nincs értelme folytatni
    throw err;
  }
  throw new Error("API: túl sok próbálkozás");
}

const index = JSON.parse(readFileSync(join(rawDir, "index.json"), "utf8"));
const fetchedAt = String(index.fetchedAt).slice(0, 10);
const extracted = {};
const report = [];
for (const site of index.results) {
  const pages = (site.pages ?? []).filter((p) => p.prices > 0);
  if (!pages.length) continue;
  const files = pages
    .filter((p) => existsSync(join(rawDir, p.file)))
    .map((p) => {
      const text = readFileSync(join(rawDir, p.file), "utf8");
      return { file: p.file.split("/").pop(), url: p.url, text, lines: text.split("\n") };
    });
  if (!files.length) continue;
  try {
    const answer = await ask(buildPrompt(site.names?.[0] ?? site.host, numberedText(files)));
    const entries = parseModelJson(answer);
    for (const placeId of site.placeIds) {
      const { drinks, rejected } = verifiedDrinks(placeId, entries, files, fetchedAt);
      if (drinks.length) extracted[placeId] = drinks;
      report.push(`${site.host}: ${entries.length} javaslat → ${drinks.length} ellenőrzött, ${rejected.length} elvetve`);
    }
  } catch (e) {
    report.push(`${site.host}: HIBA ${e.message}`);
    if (e.fatal) {
      console.error("Az API elutasította a kulcsot (401/403) – a titok nem érvényes Anthropic API-kulcs. Semmi nem változott.");
      process.exit(1);
    }
  }
}

const file = join(dataDir, "website-prices.json");
const prev = JSON.parse(readFileSync(file, "utf8"));
const { data, changed, added } = mergeWebsitePrices(prev, extracted, fetchedAt);
writeFileSync(file, JSON.stringify(data, null, 1) + "\n");
const summary = `## Havi ár-frissítés (${fetchedAt}, ${MODEL})\n\n- ${Object.keys(extracted).length} helynél ellenőrzött itallap\n- ${changed} helynél változott az ár (kocsmárosú helyen jóváhagyásra vár)\n- ${added} új hely\n\n${report.map((r) => `- ${r}`).join("\n")}\n`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, summary, { flag: "a" });
