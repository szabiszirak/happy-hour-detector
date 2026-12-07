// A honlapok elérhetősége a havi letöltésekből (scripts/site-health.mjs → data/site-health.json).
import raw from "../../data/site-health.json";
import type { SiteHealth } from "../domain/closure";

export const SITE_HEALTH = raw as Record<string, SiteHealth>;
