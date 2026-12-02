// Megjelenési beállítások: téma és (mobilon) a térkép / lista nézet.
export type ThemeName = "dark" | "light";
export type ViewMode = "split" | "map" | "list";

export const parseTheme = (raw: string | null | undefined): ThemeName => (raw === "light" ? "light" : "dark");
export const parseViewMode = (raw: string | null | undefined): ViewMode => (raw === "map" || raw === "list" ? raw : "split");

/** A nézetváltó következő állapota: osztott → csak térkép → csak lista → osztott. */
export const VIEW_LABEL: Record<ViewMode, string> = { split: "Térkép + lista", map: "Térkép", list: "Lista" };
