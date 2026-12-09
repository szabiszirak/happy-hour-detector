export const parseTheme = (raw) => (raw === "light" ? "light" : "dark");
export const parseViewMode = (raw) => (raw === "map" || raw === "list" ? raw : "split");
/** A nézetváltó következő állapota: osztott → csak térkép → csak lista → osztott. */
export const VIEW_LABEL = { split: "Térkép + lista", map: "Térkép", list: "Lista" };
