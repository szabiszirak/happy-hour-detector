import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t, ft } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_RADIUS_M, isAllRadius } from "../domain/searchArea";
import { linesBounds } from "../domain/streetSearch";
import { THEME } from "../theme";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useApp } from "../context";
import { AREA_BOUNDS, AREA_CORNERS, AREAS, centroid, groupNearby } from "../domain/geo";
import { cheapestBeer } from "../domain/pricing";
import { groupLook, markerVisual } from "../domain/mapVisual";
import { addBaseLayer } from "./baseLayer";
/** Ettől a nagyítástól a kocsmák neve is kiíródik a jelölők mellé. */
const NAME_ZOOM = 17;
/** Jelölőszínek – a CSS-változókkal egyezően (--hh, --ok, --closed). */
export { MARKER_COLORS } from "../theme";
export function MapView({ highlightIds, pickMode, onPick, accuracy, recenterKey = 0, radiusM, openOnly, pricedOnly = false, partyTarget, focusKey = 0, streetFocus = null }) {
    const { places, now, pos, openPlace } = useApp();
    const el = useRef(null);
    const map = useRef(null);
    const markers = useRef(null);
    const me = useRef(null);
    const acc = useRef(null);
    const area = useRef(null);
    const lastRadius = useRef(radiusM);
    const [base, setBase] = useState(null);
    const pickRef = useRef({ pickMode, onPick });
    pickRef.current = { pickMode, onPick };
    // térkép létrehozása egyszer
    useEffect(() => {
        if (!el.current || map.current)
            return;
        const m = L.map(el.current, { zoomControl: false, attributionControl: true });
        m.attributionControl.setPrefix(false);
        L.control.zoom({ position: "bottomright" }).addTo(m);
        m.fitBounds(L.latLngBounds(AREA_BOUNDS.map((p) => [p.lat, p.lng])), { padding: [10, 10] });
        // alaptérkép: letöltött Budapest-térkép → MVP-kivágás → csempeszerver → vázlat
        let alive = true;
        addBaseLayer(m).then((k) => alive && setBase(k));
        // kocsmanevek nagy nagyításon
        const syncZoomClass = () => el.current?.classList.toggle("zoom-names", m.getZoom() >= NAME_ZOOM);
        m.on("zoomend", syncZoomClass);
        syncZoomClass();
        for (const a of AREAS) {
            L.polygon(a.polygon.map((p) => [p.lat, p.lng]), { color: THEME.corner, weight: 1.5, dashArray: "6 6", fillColor: THEME.mint, fillOpacity: 0.03, interactive: false }).addTo(m);
        }
        // Sarokpontok: csak a pont látszik; a név egérrel rámutatva vagy rákoppintva jelenik meg (így kizoomolva sem zsúfolt).
        // A látható pont kicsi, ezért egy nagyobb, átlátszó kör fogadja az egeret / az ujjat.
        // Koppintás / kattintás „rögzíti” a nevet (érintőképernyőn a koppintás után azonnal jön egy mouseout is),
        // ami a térképre koppintásig, nagyításig vagy egy másik sarokig marad.
        const cornerHits = [];
        let pinned = null;
        for (const c of AREA_CORNERS) {
            L.circleMarker([c.at.lat, c.at.lng], { radius: 3, color: THEME.corner, fillOpacity: 1, interactive: false }).addTo(m);
            const hit = L.circleMarker([c.at.lat, c.at.lng], {
                radius: 12, stroke: false, fillOpacity: 0, bubblingMouseEvents: false, className: "corner-hit",
            })
                .bindTooltip(c.name, { direction: "top", className: "corner-label", offset: [0, -6] })
                .addTo(m);
            hit.off("mouseout", hit.closeTooltip);
            hit.on("mouseout", () => pinned !== hit && hit.closeTooltip());
            hit.on("click", () => {
                if (pinned && pinned !== hit)
                    pinned.closeTooltip();
                pinned = hit;
                hit.openTooltip();
            });
            cornerHits.push(hit);
        }
        m.on("click zoomstart", () => {
            pinned = null;
            cornerHits.forEach((h) => h.closeTooltip());
        });
        markers.current = L.layerGroup().addTo(m);
        m.on("click", (e) => {
            if (pickRef.current.pickMode)
                pickRef.current.onPick(e.latlng.lat, e.latlng.lng);
        });
        map.current = m;
        // a térkép mérete változhat (nézetváltás mobilon, ablakméret) – a Leafletnek szólni kell
        const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => m.invalidateSize()) : null;
        if (ro && el.current)
            ro.observe(el.current);
        return () => {
            alive = false;
            ro?.disconnect();
            m.remove();
            map.current = null;
        };
    }, []);
    // kocsma-jelölők
    useEffect(() => {
        const g = markers.current;
        if (!g)
            return;
        g.clearLayers();
        const opts = { center: pos, radiusM, openOnly, pricedOnly, now, highlightIds };
        const RANK = { "open-ring": 3, normal: 2, muted: 1, dimmed: 0 };
        const STATE_RANK = { active: 2, open: 1, closed: 0 };
        const z = (look, state) => RANK[look] * 1000 + STATE_RANK[state] * 250;
        // Az egymáshoz nagyon közeli helyek (pl. azonos cím) egy jelölőt kapnak, a nevek egymás alatt.
        for (const group of groupNearby(places, 25)) {
            if (group.length === 1) {
                const p = group[0];
                const v = markerVisual(p, opts);
                const beer = cheapestBeer(p, now);
                // A térképen nincs fizetős kiemelés (a kocsmák megjelenése nem megvehető).
                const cls = `look-${v.look}`;
                // Ár csak akkor kerül a jelölőre, ha van adat; különben kis pötty a hely állapotának színével.
                const html = beer
                    ? `<div class="pin pin-${v.state} ${cls}">${v.state === "active" ? "<span class='pin-dot'></span>" : ""}${ft(beer.price).replace(" Ft", "")}</div>`
                    : `<div class="dot dot-${v.state} ${cls}"><span class="dot-name">${escapeHtml(p.name)}</span></div>`;
                const icon = L.divIcon({ className: "", html, iconSize: [0, 0] });
                L.marker([p.location.lat, p.location.lng], { icon, title: p.name, zIndexOffset: z(v.look, v.state) })
                    .bindTooltip(p.name, { direction: "top", offset: [0, beer ? -26 : -8], className: "pin-label" })
                    .on("click", () => openPlace(p.id))
                    .addTo(g);
                continue;
            }
            const visuals = group.map((p) => markerVisual(p, opts));
            const look = groupLook(visuals);
            const lead = visuals.filter((v) => v.look === look).reduce((a, b) => (STATE_RANK[b.state] > STATE_RANK[a.state] ? b : a));
            const items = group
                .map((p, i) => {
                const beer = cheapestBeer(p, now);
                const price = beer ? ` · ${ft(beer.price)}` : "";
                return `<span class="dot-name-item look-${visuals[i].look}" data-id="${escapeHtml(p.id)}"><i class="mini-dot mini-${visuals[i].state}"></i>${escapeHtml(p.name)}${price}</span>`;
            })
                .join("");
            const html = `<div class="dot dot-${lead.state} dot-group look-${look}"><span class="dot-count">${group.length}</span><span class="dot-names">${items}</span></div>`;
            const at = centroid(group.map((p) => p.location));
            const icon = L.divIcon({ className: "", html, iconSize: [0, 0] });
            // Kis nagyításon a csoportra koppintva választó jön fel; nagyban a nevekre lehet koppintani.
            const chooser = document.createElement("div");
            chooser.className = "group-chooser";
            group.forEach((p, i) => {
                const b = document.createElement("button");
                b.innerHTML = `<i class="mini-dot mini-${visuals[i].state}"></i>${escapeHtml(p.name)}`;
                if (!visuals[i].matches)
                    b.className = "no-match";
                b.onclick = () => {
                    m.closePopup();
                    openPlace(p.id);
                };
                chooser.appendChild(b);
            });
            const m = map.current;
            L.marker([at.lat, at.lng], { icon, title: group.map((p) => p.name).join(" · "), zIndexOffset: z(look, lead.state) + 100 })
                .bindTooltip(group.map((p) => p.name).join(" · "), { direction: "top", offset: [0, -10], className: "pin-label" })
                .bindPopup(chooser, { closeButton: false, className: "group-popup", offset: [0, -6] })
                .on("click", (e) => {
                const hit = e.originalEvent.target?.closest?.("[data-id]");
                if (hit?.dataset.id) {
                    e.target.closePopup();
                    openPlace(hit.dataset.id);
                }
            })
                .addTo(g);
        }
    }, [places, now, highlightIds, openPlace, pos, radiusM, openOnly, pricedOnly]);
    // keresési kör a referenciapont körül; sugárváltáskor a térkép rááll a körre
    useEffect(() => {
        const m = map.current;
        if (!m)
            return;
        const all = isAllRadius(radiusM);
        if (!area.current)
            area.current = L.circle([pos.lat, pos.lng], {
                radius: all ? DEFAULT_RADIUS_M : radiusM,
                color: THEME.radius,
                weight: 1.5,
                dashArray: "4 6",
                fillColor: THEME.radius,
                fillOpacity: 0.07,
                interactive: false,
            }).addTo(m);
        else if (!all)
            area.current.setLatLng([pos.lat, pos.lng]).setRadius(radiusM);
        // „Összes”: nincs kör; a térkép a teljes területre áll
        if (all)
            area.current.remove();
        else if (!m.hasLayer(area.current))
            area.current.addTo(m);
        if (lastRadius.current !== radiusM) {
            lastRadius.current = radiusM;
            if (all)
                m.fitBounds(L.latLngBounds(AREA_BOUNDS.map((p) => [p.lat, p.lng])), { padding: [10, 10] });
            else
                m.fitBounds(area.current.getBounds(), { padding: [16, 16], maxZoom: 17 });
        }
    }, [pos, radiusM]);
    // saját pozíció
    useEffect(() => {
        const m = map.current;
        if (!m)
            return;
        if (!me.current) {
            me.current = L.circleMarker([pos.lat, pos.lng], {
                radius: 8,
                color: "#fff",
                weight: 3,
                fillColor: THEME.me,
                fillOpacity: 1,
            })
                .bindTooltip("Itt vagy", { direction: "top", offset: [0, -8] })
                .addTo(m);
        }
        else
            me.current.setLatLng([pos.lat, pos.lng]);
        // pontossági kör
        if (accuracy && accuracy > 0) {
            if (!acc.current)
                acc.current = L.circle([pos.lat, pos.lng], {
                    radius: accuracy,
                    color: THEME.me,
                    weight: 1,
                    fillColor: THEME.me,
                    fillOpacity: 0.12,
                    interactive: false,
                }).addTo(m);
            else
                acc.current.setLatLng([pos.lat, pos.lng]).setRadius(accuracy);
        }
        else if (acc.current) {
            acc.current.remove();
            acc.current = null;
        }
    }, [pos, accuracy]);
    // a térkép a helyedre ugrik (első GPS-találat, vagy a 📍 gomb)
    const posRef = useRef(pos);
    posRef.current = pos;
    useEffect(() => {
        const m = map.current;
        if (!m || recenterKey === 0)
            return;
        m.setView([posRef.current.lat, posRef.current.lng], Math.max(m.getZoom(), 16), { animate: true });
    }, [recenterKey]);
    useEffect(() => {
        el.current?.classList.toggle("picking", pickMode);
    }, [pickMode]);
    // Party Mode: a kisorsolt hely kiemelése és a vonal hozzá
    const partyLayer = useRef(null);
    useEffect(() => {
        const m = map.current;
        if (!m)
            return;
        partyLayer.current?.remove();
        partyLayer.current = null;
        if (!partyTarget)
            return;
        const g = L.layerGroup([
            L.polyline([
                [pos.lat, pos.lng],
                [partyTarget.lat, partyTarget.lng],
            ], { color: THEME.mint, weight: 2, dashArray: "4 8", opacity: 0.85, interactive: false }),
            L.circleMarker([partyTarget.lat, partyTarget.lng], { radius: 16, color: THEME.mint, weight: 3, fillOpacity: 0, className: "party-ring", interactive: false }),
        ]).addTo(m);
        partyLayer.current = g;
    }, [partyTarget, pos]);
    useEffect(() => {
        const m = map.current;
        if (!m || focusKey === 0 || !partyTarget)
            return;
        m.invalidateSize();
        m.fitBounds(L.latLngBounds([
            [posRef.current.lat, posRef.current.lng],
            [partyTarget.lat, partyTarget.lng],
        ]), { padding: [60, 60], maxZoom: 17 });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [focusKey]);
    // utcakeresés: a talált utca LED-csík jellegű kiemelése + ráközelítés
    const streetLayer = useRef(null);
    useEffect(() => {
        const m = map.current;
        if (!m)
            return;
        streetLayer.current?.remove();
        streetLayer.current = null;
        if (!streetFocus)
            return;
        const latlngs = streetFocus.lines.map((l) => {
            const pts = [];
            for (let i = 0; i + 1 < l.length; i += 2)
                pts.push([l[i], l[i + 1]]);
            return pts;
        });
        const g = L.layerGroup([
            L.polyline(latlngs, { color: THEME.mint, weight: 12, opacity: 0.22, lineCap: "round", interactive: false }),
            L.polyline(latlngs, { color: THEME.mint, weight: 4, opacity: 0.95, lineCap: "round", className: "street-glow", interactive: false }),
        ]).addTo(m);
        streetLayer.current = g;
        // a keret az utcát és (ha nincs rajta kocsma) a legközelebbi kocsmát is mutatja
        const extra = (streetFocus.include ?? []).map((p) => [p.lat, p.lng]);
        const b = linesBounds([...streetFocus.lines, ...extra]);
        if (b) {
            m.invalidateSize();
            m.fitBounds(L.latLngBounds([b[0].lat, b[0].lng], [b[1].lat, b[1].lng]), { padding: [40, 40], maxZoom: 17 });
        }
    }, [streetFocus?.key]); // eslint-disable-line react-hooks/exhaustive-deps
    return (_jsxs("div", { className: "map-wrap", children: [_jsx("div", { ref: el, className: "map" }), base === "sketch" && _jsx("div", { className: "map-note", children: t("Vázlatos alaptérkép (demó)") }), base === "mvp" && _jsx("div", { className: "map-note", children: t("Térkép: csak a négyszög környéke") })] }));
}
function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
