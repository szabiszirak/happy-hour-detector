// „Lehet, hogy bezárt” (2026-12-07): automatikus jelzések + kézi döntés. Egy hely csak akkor tűnik el az appból,
// ha az ellenőrző (admin) a jelzések átnézése után „bezárt”-nak jelöli; addig figyelmeztetés látszik.
import { tx } from "./text";
import type { Place } from "./types";

/** A honlap elérhetősége a havi letöltésekből (data/site-health.json). */
export interface SiteHealth {
  url: string;
  lastCheck: string;
  lastOk?: string;
  consecutiveFails: number;
  firstFailAt?: string;
}

export interface ClosureDecision {
  placeId: string;
  /** closed: bezárt, kikerül az appból · open: átnézve, nyitva van (a jelzés eltűnik). */
  status: "closed" | "open";
  note?: string;
  decidedAt: number;
  decidedBy: string;
}

export type ClosureReason = "osm_missing" | "site_down";

/** Ennyi egymás utáni elérhetetlen havi ellenőrzés után jelzünk. */
export const SITE_DOWN_RUNS = 2;
/**
 * Az első és az utolsó sikertelen ellenőrzés között legalább ennyi nap teljen el: egy kézi újrafuttatás vagy egy
 * rövid leállás (vagy a robotot átmenetileg tiltó honlap) ne jelezzen bezárást.
 */
export const SITE_DOWN_MIN_DAYS = 25;

/** Tartósan elérhetetlen-e a honlap (legalább 2 egymás utáni, legalább 25 nap különbségű sikertelen ellenőrzés). */
export function siteLongDown(h: SiteHealth | undefined): boolean {
  if (!h || h.consecutiveFails < SITE_DOWN_RUNS || !h.firstFailAt) return false;
  return (Date.parse(h.lastCheck) - Date.parse(h.firstFailAt)) / 86_400_000 >= SITE_DOWN_MIN_DAYS;
}

export const CLOSURE_REASON_LABELS: Record<ClosureReason, string> = {
  osm_missing: "eltűnt az OpenStreetMapből",
  site_down: "a honlapja két egymás utáni havi ellenőrzéskor sem volt elérhető",
};

/** Milyen automatikus jelzések szólnak amellett, hogy a hely bezárt. */
export function closureReasons(place: Pick<Place, "id" | "info">, health?: SiteHealth): ClosureReason[] {
  const out: ClosureReason[] = [];
  if (place.info?.missingSince) out.push("osm_missing");
  if (siteLongDown(health)) out.push("site_down");
  return out;
}

/**
 * Gyanús-e most: van jelzés, és nincs olyan „nyitva van” döntés, amely a jelzések után született
 * (a döntés óta újabb hiba ismét gyanússá teszi).
 */
export function isClosureSuspect(place: Pick<Place, "id" | "info">, health: SiteHealth | undefined, decision: ClosureDecision | undefined): boolean {
  if (decision?.status === "closed") return false; // már eldöntve: kikerül
  const reasons = closureReasons(place, health);
  if (reasons.length === 0) return false;
  if (decision?.status !== "open") return true;
  const latestSignal = Math.max(
    place.info?.missingSince ? Date.parse(place.info.missingSince) : 0,
    health?.lastCheck && siteLongDown(health) ? Date.parse(health.lastCheck) : 0,
  );
  return latestSignal > decision.decidedAt;
}

/** A „bezárt”-nak jelölt helyek kikerülnek az appból (a térképről, listákból, keresésből). */
export function withoutClosed<T extends { id: string }>(places: T[], decisions: Record<string, ClosureDecision>): T[] {
  return places.filter((p) => decisions[p.id]?.status !== "closed");
}

/** Felirat a hely lapjára. */
export function closureWarning(reasons: ClosureReason[]): string {
  return tx("Lehet, hogy bezárt: {p0}.", { p0: reasons.map((r) => CLOSURE_REASON_LABELS[r]).join("; ") });
}
