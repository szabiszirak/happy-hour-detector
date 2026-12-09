let pending = null;
export function loadStreetIndex() {
    pending ?? (pending = import("../../data/streets.json").then((m) => m.default.streets));
    return pending;
}
