// Mérési pontok (eseménynapló) – egyelőre SEMMIT nem küld és nem tárol.
// A felhasználó kérése: „mindenről adatot szeretnék gyűjteni” – a részleteket (mit, hova, hozzájárulás, GDPR)
// később egyeztetjük. Addig a funkciók itt jelzik az eseményeket, és egy jóváhagyott „sink” bekötésével
// (és a felhasználó hozzájárulásával) indulhat a gyűjtés. Személyes adatot (név, e-mail, pontos hely) ne adjunk át.
export type TelemetryEvent =
  | "favorite_add"
  | "favorite_remove"
  | "place_share"
  | "party_draw"
  | "party_redraw"
  | "party_reveal"
  | "game_start"
  | "game_finish"
  | "truth_dare_spin"
  | "hh_notify"
  | "theme_change"
  | "view_change";

type Sink = (event: TelemetryEvent, props: Record<string, string | number | boolean>) => void;
let sink: Sink | null = null;

/** Később: a hozzájárulás után egy jóváhagyott adatgyűjtő bekötése. */
export function setTelemetrySink(s: Sink | null) {
  sink = s;
}

export function track(event: TelemetryEvent, props: Record<string, string | number | boolean> = {}) {
  try {
    sink?.(event, props);
  } catch {
    /* a mérés soha nem törheti el az appot */
  }
}
