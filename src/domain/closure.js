// „Lehet, hogy bezárt” (2026-12-07): automatikus jelzések + kézi döntés. Egy hely csak akkor tűnik el az appból,
// ha az ellenőrző (admin) a jelzések átnézése után „bezárt”-nak jelöli; addig figyelmeztetés látszik.
import { tx } from "./text";
/** Ennyi egymás utáni elérhetetlen havi ellenőrzés után jelzünk. */
export const SITE_DOWN_RUNS = 2;
/**
 * Az első és az utolsó sikertelen ellenőrzés között legalább ennyi nap teljen el: egy kézi újrafuttatás vagy egy
 * rövid leállás (vagy a robotot átmenetileg tiltó honlap) ne jelezzen bezárást.
 */
export const SITE_DOWN_MIN_DAYS = 25;
/** Tartósan elérhetetlen-e a honlap (legalább 2 egymás utáni, legalább 25 nap különbségű sikertelen ellenőrzés). */
export function siteLongDown(h) {
    if (!h || h.consecutiveFails < SITE_DOWN_RUNS || !h.firstFailAt)
        return false;
    return (Date.parse(h.lastCheck) - Date.parse(h.firstFailAt)) / 86400000 >= SITE_DOWN_MIN_DAYS;
}
export const CLOSURE_REASON_LABELS = {
    osm_missing: "eltűnt az OpenStreetMapből",
    site_down: "a honlapja két egymás utáni havi ellenőrzéskor sem volt elérhető",
};
/** Milyen automatikus jelzések szólnak amellett, hogy a hely bezárt. */
export function closureReasons(place, health) {
    const out = [];
    if (place.info?.missingSince)
        out.push("osm_missing");
    if (siteLongDown(health))
        out.push("site_down");
    return out;
}
/**
 * Gyanús-e most: van jelzés, és nincs olyan „nyitva van” döntés, amely a jelzések után született
 * (a döntés óta újabb hiba ismét gyanússá teszi).
 */
export function isClosureSuspect(place, health, decision) {
    if (decision?.status === "closed")
        return false; // már eldöntve: kikerül
    const reasons = closureReasons(place, health);
    if (reasons.length === 0)
        return false;
    if (decision?.status !== "open")
        return true;
    const latestSignal = Math.max(place.info?.missingSince ? Date.parse(place.info.missingSince) : 0, health?.lastCheck && siteLongDown(health) ? Date.parse(health.lastCheck) : 0);
    return latestSignal > decision.decidedAt;
}
/** A „bezárt”-nak jelölt helyek kikerülnek az appból (a térképről, listákból, keresésből). */
export function withoutClosed(places, decisions) {
    return places.filter((p) => decisions[p.id]?.status !== "closed");
}
/** Felirat a hely lapjára. */
export function closureWarning(reasons) {
    return tx("Lehet, hogy bezárt: {p0}.", { p0: reasons.map((r) => CLOSURE_REASON_LABELS[r]).join("; ") });
}
