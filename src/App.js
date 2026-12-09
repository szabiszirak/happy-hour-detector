import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { PrefsSwitch } from "./components/Prefs";
import { t as tr, loc } from "./i18n";
import { withoutClosed } from "./domain/closure";
import { withOwnerPriority } from "./domain/ownerPricing";
import { pendingWebsiteUpdate, withWebsiteReview } from "./domain/websiteUpdate";
import { WEBSITE_PREVIOUS } from "./data/seed";
import { useLinkedMenuDrinks } from "./components/useLinkedMenuDrinks";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { auth } from "./auth/auth";
import { createRepo } from "./data";
import { Ctx } from "./context";
import { DEFAULT_POSITION, formatDistance, isInsideArea } from "./domain/geo";
import { classifyError, classifyFix } from "./domain/location";
import { DEFAULT_FILTER, searchDrinks } from "./domain/search";
import { happyHourStatus } from "./domain/happyHour";
import { describeProfile } from "./domain/tasteProfile";
import { describeBudgets } from "./domain/priceBudget";
import { livePromotionIndex } from "./domain/pricing";
import { ClaimFlow } from "./components/ClaimFlow";
import { OwnerDashboard } from "./components/OwnerDashboard";
import { ReviewPanel } from "./components/ReviewPanel";
import { Avatar, AvatarPicker, useAvatarSettings } from "./components/Avatar";
import { capabilities } from "./domain/account";
import { clearAccountMode, loadAccountMode, saveAccountMode } from "./auth/accountMode";
/** Kocsmáros fiókban nincs ízlésprofil-kérdés – semleges profil a listák számításához. */
const NEUTRAL_PROFILE = { version: 3, categories: [], prefs: {}, budgets: {}, completedAt: 0 };
import { LoginScreen, Onboarding } from "./components/Onboarding";
import { MapView, MARKER_COLORS } from "./components/MapView";
import { DrinksTab, HappyHourTab, PlacesTab } from "./components/Lists";
import { FilterBar } from "./components/FilterBar";
import { DEFAULT_RADIUS_M } from "./domain/searchArea";
import { PlaceSheet } from "./components/PlaceSheet";
import { PlaceEditor } from "./components/PlaceEditor";
import { OwnerInbox } from "./components/OwnerInbox";
import { PartyBanner, PartyModeSheet } from "./components/PartyMode";
import { useFavorites, useStoredPref } from "./data/favorites";
import { track } from "./data/telemetry";
import { parseTheme, parseViewMode, VIEW_LABEL } from "./domain/uiPrefs";
import { parsePlaceHash } from "./domain/share";
import { activeFavoriteHH, hhNotificationText, newlyStarted } from "./domain/hhNotify";
const DAY_NAMES = ["Hétfő", "Kedd", "Szerda", "Csütörtök", "Péntek", "Szombat", "Vasárnap"];
/** Idő-szimuláció a demóhoz: „mi lenne péntek 17:30-kor?” */
function simulatedDate(sim) {
    const real = new Date();
    if (!sim)
        return real;
    const d = new Date(real);
    const curIso = ((real.getDay() + 6) % 7) + 1;
    d.setDate(real.getDate() + (sim.day - curIso));
    const [h, m] = sim.time.split(":").map(Number);
    d.setHours(h, m, 0, 0);
    return d;
}
export default function App() {
    const [repo, setRepo] = useState(null);
    const [user, setUser] = useState(undefined);
    const [profile, setProfile] = useState(undefined);
    const [editProfile, setEditProfile] = useState(false);
    const [initErr, setInitErr] = useState(null);
    const [accountMode, setAccountModeState] = useState(loadAccountMode);
    const [freshLogin, setFreshLogin] = useState(false);
    const setAccountMode = useCallback((m) => {
        saveAccountMode(m);
        setAccountModeState(m);
    }, []);
    useEffect(() => {
        createRepo().then(setRepo).catch((e) => {
            console.error(e);
            setInitErr(tr("Nem sikerült csatlakozni az adatbázishoz."));
        });
        return auth.onChange(setUser);
    }, []);
    useEffect(() => {
        if (!repo || !user) {
            setProfile(user === null ? null : undefined);
            return;
        }
        let live = true;
        repo.getProfile(user.uid).then((p) => live && setProfile(p ?? null));
        return () => {
            live = false;
        };
    }, [repo, user]);
    if (initErr)
        return _jsx("div", { className: "center error", children: initErr });
    if (!repo || user === undefined)
        return _jsx("div", { className: "center muted", children: tr("Betöltés…") });
    if (!user)
        return (_jsx(LoginScreen, { mode: auth.mode, onLogin: async (n, m) => {
                // előbb a fiók, hogy kocsmárosként ne villanjon fel az ízlésprofil-kérdés
                setAccountMode(m);
                setFreshLogin(true);
                await auth.signInWithGoogle(n);
            } }));
    if (profile === undefined)
        return _jsx("div", { className: "center muted", children: tr("Betöltés…") });
    const saveProfile = async (p) => {
        await repo.saveProfile(user.uid, p);
        setProfile(p);
        setEditProfile(false);
    };
    // vendég fiókban az első belépéskor ízlésprofil-kérdések; kocsmáros fiókban nincs rá szükség
    if (!profile && accountMode === "guest")
        return _jsx(Onboarding, { name: user.displayName, onDone: saveProfile, avatarSlot: _jsx(AvatarPicker, { repo: repo, user: user }) });
    return (_jsxs(_Fragment, { children: [_jsx(Main, { repo: repo, user: user, profile: profile ?? NEUTRAL_PROFILE, onEditProfile: () => setEditProfile(true), accountMode: accountMode, setAccountMode: setAccountMode, openOwnerOnStart: freshLogin && accountMode === "owner", onSignOut: async () => {
                    clearAccountMode();
                    setAccountModeState("guest");
                    setFreshLogin(false);
                    await auth.signOut();
                } }), editProfile && profile && (_jsx("div", { className: "onb-overlay", role: "dialog", "aria-label": tr("Ízlésprofil módosítása"), children: _jsx(Onboarding, { name: user.displayName, initial: profile, onCancel: () => setEditProfile(false), onDone: saveProfile }) }))] }));
}
function Main({ repo, user, profile, onEditProfile, accountMode, setAccountMode, openOwnerOnStart, onSignOut, }) {
    const [allPlaces, setPlaces] = useState([]);
    const [reports, setReports] = useState([]);
    const [tab, setTab] = useState("places");
    const [filter, setFilter] = useState(DEFAULT_FILTER);
    const [pos, setPos] = useState(DEFAULT_POSITION);
    const [openId, setOpenId] = useState(null);
    const [draft, setDraft] = useState(null);
    const [pick, setPick] = useState(null);
    const [sim, setSim] = useState(null);
    const [tick, setTick] = useState(0);
    const [menu, setMenu] = useState(false);
    const [toastMsg, setToastMsg] = useState(null);
    const [geo, setGeo] = useState({ kind: "idle" });
    const [radiusM, setRadiusM] = useState(DEFAULT_RADIUS_M);
    const [openOnly, setOpenOnly] = useState(false);
    const [pricedOnly, setPricedOnly] = useState(false);
    const [recenterKey, setRecenterKey] = useState(0);
    const [owners, setOwners] = useState({});
    const [promotions, setPromotions] = useState([]);
    const [closures, setClosures] = useState({});
    const [proposals, setProposals] = useState([]);
    const menuDrinks = useLinkedMenuDrinks();
    // a „bezárt”-nak jelölt helyek kikerülnek (térkép, listák, keresés); kocsmárosú helyen az ő árai (és a
    // QR-étlap) elsődlegesek – a rangsor, a keresés és az adatlap is ezt látja
    // kocsmárosú helyen a honlap szerinti árváltozás jóváhagyásra vár (addig a korábbi ár látszik)
    const websiteUpdates = useMemo(() => {
        const out = {};
        for (const p of allPlaces) {
            const u = pendingWebsiteUpdate(p, !!owners[p.id], WEBSITE_PREVIOUS[p.id]);
            if (u)
                out[p.id] = u;
        }
        return out;
    }, [allPlaces, owners]);
    const storedById = useMemo(() => new Map(allPlaces.map((p) => [p.id, p])), [allPlaces]);
    const storedPlace = useCallback((id) => storedById.get(id), [storedById]);
    const places = useMemo(() => withoutClosed(allPlaces, closures).map((p) => withOwnerPriority(withWebsiteReview(p, websiteUpdates[p.id]), !!owners[p.id], menuDrinks[p.id])), [allPlaces, closures, owners, menuDrinks, websiteUpdates]);
    const [myClaims, setMyClaims] = useState([]);
    const [claimPlaceId, setClaimPlaceId] = useState(null);
    const [ownerOpen, setOwnerOpen] = useState(openOwnerOnStart);
    const [ownerAccount, setOwnerAccount] = useState(undefined);
    /** „Válaszd ki a helyed” sáv a kocsmáros felületről indítva. */
    const [pickClaim, setPickClaim] = useState(false);
    const [avatarOpen, setAvatarOpen] = useState(false);
    const avatarSettings = useAvatarSettings(repo, user.uid);
    const [reviewOpen, setReviewOpen] = useState(false);
    const reviewer = useMemo(() => repo.reviewer(user), [repo, user]);
    const [favorites, toggleFavorite] = useFavorites(user.uid);
    const [theme, setTheme] = useStoredPref("hhd.theme", parseTheme);
    const [viewMode, setViewMode] = useStoredPref("hhd.view", parseViewMode);
    const [hhNotify, setHhNotify] = useStoredPref("hhd.hhNotify", (r) => (r === "on" ? "on" : "off"));
    const [partyOpen, setPartyOpen] = useState(false);
    const [party, setParty] = useState(null);
    const [streetFocus, setStreetFocus] = useState(null);
    const [focusKey, setFocusKey] = useState(0);
    const hhPrev = useRef(null);
    const followRef = useRef(true); // kézi megadás után nem írjuk felül a GPS-szel
    const watchRef = useRef(null);
    const firstFixRef = useRef(true);
    useEffect(() => repo.subscribePlaces(setPlaces), [repo]);
    useEffect(() => repo.subscribeReports(setReports), [repo]);
    useEffect(() => repo.subscribeOwners(setOwners), [repo]);
    useEffect(() => repo.subscribePriceProposals(setProposals), [repo]);
    useEffect(() => repo.subscribePromotions(user, setPromotions), [repo, user]);
    useEffect(() => repo.subscribeClosureDecisions(setClosures), [repo]);
    useEffect(() => repo.subscribeMyClaims(user.uid, setMyClaims), [repo, user.uid]);
    useEffect(() => repo.subscribeOwnerAccount(user.uid, setOwnerAccount), [repo, user.uid]);
    const [reviews, setReviews] = useState([]);
    useEffect(() => repo.subscribeReviews(setReviews), [repo]);
    useEffect(() => {
        const t = setInterval(() => setTick((x) => x + 1), 30000);
        return () => clearInterval(t);
    }, []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const now = useMemo(() => simulatedDate(sim), [sim, tick]);
    const toast = useCallback((m) => {
        setToastMsg(m);
        setTimeout(() => setToastMsg(null), 2600);
    }, []);
    const openPlace = useCallback((id) => setOpenId(id), []);
    const openClaim = useCallback((id) => {
        setOpenId(null);
        setPickClaim(false);
        setClaimPlaceId(id);
    }, []);
    const openOwnerDashboard = useCallback(() => {
        setOpenId(null);
        setOwnerOpen(true);
    }, []);
    const caps = useMemo(() => capabilities(accountMode, user.uid, ownerAccount, owners), [accountMode, user.uid, ownerAccount, owners]);
    const switchMode = (m) => {
        setMenu(false);
        setPickClaim(false);
        setOwnerOpen(m === "owner");
        setAccountMode(m);
        toast(m === "owner" ? tr("Kocsmáros fiókra váltottál.") : tr("Vendég fiókra váltottál."));
    };
    // A fizetett kiemelési időszak valós időhöz kötött (az időpont-szimuláció nem hosszabbítja / indítja el).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const livePromos = useMemo(() => livePromotionIndex(promotions, places, owners, Date.now()), [promotions, places, owners, tick]);
    const ctx = {
        repo, user, profile, places, reports, now, pos, setPos, openPlace, toast, radiusM, setRadiusM, openOnly, setOpenOnly, pricedOnly, setPricedOnly, closures, proposals, websiteUpdates, storedPlace,
        owners, promotions, livePromos, myClaims, openClaim, accountMode, ownerAccount, caps, openOwnerDashboard, reviews,
        favorites, toggleFavorite,
        showStreet: (s) => {
            if (!s)
                return setStreetFocus(null);
            if (viewMode === "list")
                setViewMode("split");
            setStreetFocus({ ...s, key: Date.now() });
        },
    };
    // téma: a <html data-theme> attribútum (a QR-rendelés képernyői sötétek maradnak)
    useEffect(() => {
        document.documentElement.dataset.theme = theme;
    }, [theme]);
    // megosztott helylink (…/#/hely/<id>): betöltéskor és hash-váltáskor megnyitja az adatlapot
    useEffect(() => {
        const check = () => {
            const id = parsePlaceHash(location.hash);
            if (id && places.some((p) => p.id === id)) {
                setOpenId(id);
                history.replaceState(null, "", location.pathname + location.search);
            }
        };
        check();
        window.addEventListener("hashchange", check);
        return () => window.removeEventListener("hashchange", check);
    }, [places]);
    // „Most happy hour van” – a kedvencekre, valós időben, csak az induláskor
    useEffect(() => {
        if (hhNotify !== "on") {
            hhPrev.current = null;
            return;
        }
        if (!places.length)
            return; // még töltődik – különben az első valódi mérés „indulásnak” látszana
        const realNow = new Date();
        // az összes helyet követjük, így egy most megjelölt kedvenc (ahol már tart a HH) nem „indul” újra
        const current = activeFavoriteHH(places, places.map((p) => p.id), realNow);
        const started = newlyStarted(hhPrev.current, current).filter((id) => favorites.includes(id));
        hhPrev.current = current;
        for (const id of started) {
            const p = places.find((x) => x.id === id);
            if (!p)
                continue;
            const text = hhNotificationText(p, realNow);
            toast(text);
            track("hh_notify", { placeId: id });
            try {
                if ("Notification" in window && Notification.permission === "granted")
                    new Notification("Happy Hour", { body: text, tag: `hh-${id}` });
            }
            catch {
                /* egyes böngészőkben csak service workerből lehet */
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [places, favorites, hhNotify, tick]);
    const toggleHhNotify = async () => {
        if (hhNotify === "on") {
            setHhNotify("off");
            toast(tr("Happy hour értesítés kikapcsolva."));
            return;
        }
        if (!favorites.length)
            toast(tr("Előbb jelölj meg kedvenceket (♡ az adatlapon) – azokra szólunk."));
        try {
            if ("Notification" in window && Notification.permission === "default")
                await Notification.requestPermission();
        }
        catch {
            /* ignore */
        }
        setHhNotify("on");
        const sys = "Notification" in window && Notification.permission === "granted";
        toast(sys ? tr("Szólunk, ha egy kedvenc helyeden indul a happy hour.") : tr("Szólunk az appban, ha egy kedvenceden indul a happy hour (amíg nyitva van)."));
    };
    const timeLabel = sim ? `${tr(DAY_NAMES[sim.day - 1])} ${sim.time}` : null;
    const highlight = useMemo(() => {
        if (tab === "places")
            return undefined;
        if (tab === "hh")
            return new Set(places.filter((p) => happyHourStatus(p, now).kind !== "none").map((p) => p.id));
        return new Set(searchDrinks(places, { ...filter, maxDistanceM: radiusM }, pos, now, profile).map((o) => o.place.id));
    }, [tab, places, filter, pos, now, profile, radiusM]);
    /** Helymeghatározás indítása: a böngésző ilyenkor kér engedélyt (első alkalommal). */
    const startWatch = useCallback(() => {
        if (!("geolocation" in navigator)) {
            setGeo({ kind: "unavailable" });
            return;
        }
        if (watchRef.current !== null)
            navigator.geolocation.clearWatch(watchRef.current);
        setGeo({ kind: "asking" });
        firstFixRef.current = true;
        try {
            watchRef.current = navigator.geolocation.watchPosition((g) => {
                const fix = { lat: g.coords.latitude, lng: g.coords.longitude };
                const { usePosition, status } = classifyFix(fix, Math.round(g.coords.accuracy));
                if (!followRef.current)
                    return; // kézzel megadott hely marad
                setGeo(status);
                if (usePosition) {
                    setPos(fix);
                    if (firstFixRef.current)
                        setRecenterKey((k) => k + 1); // első találatnál a térkép odaugrik
                }
                firstFixRef.current = false;
            }, (err) => setGeo(classifyError(err.code)), { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
        }
        catch {
            setGeo({ kind: "unavailable" });
        }
    }, []);
    // Megnyitáskor elkérjük a helyet, és séta közben követjük.
    useEffect(() => {
        startWatch();
        return () => {
            if (watchRef.current !== null)
                navigator.geolocation?.clearWatch(watchRef.current);
        };
    }, [startWatch]);
    /** 📍 gomb: követés vissza + a térkép a helyedre ugrik; letiltás esetén kézi megadás. */
    const locate = () => {
        if (geo.kind === "denied") {
            toast(tr("A helyhozzáférés le van tiltva. A böngésző címsorában (🔒) engedélyezheted – addig koppints a térképre, hol vagy."));
            setPick("position");
            return;
        }
        if (geo.kind === "unavailable") {
            followRef.current = true;
            startWatch();
            setPick("position");
            return;
        }
        followRef.current = true;
        if (geo.kind === "tracking")
            setRecenterKey((k) => k + 1);
        else
            startWatch();
    };
    const onPick = (lat, lng) => {
        if (pick === "position") {
            followRef.current = false;
            setPos({ lat, lng });
            setGeo({ kind: "manual" });
            toast(tr("Helyed beállítva."));
        }
        else if (pick === "newPlace") {
            if (!isInsideArea({ lat, lng })) {
                toast(tr("Az app egyelőre csak a jelölt területeken belüli helyeket kezeli."));
                return;
            }
            setDraft({
                id: `p${Date.now().toString(36)}`,
                name: "",
                address: "",
                location: { lat: +lat.toFixed(6), lng: +lng.toFixed(6) },
                vibes: [],
                drinks: [],
                happyHours: [],
            });
        }
        setPick(null);
    };
    const open = places.find((p) => p.id === openId);
    return (_jsx(Ctx.Provider, { value: ctx, children: _jsxs("div", { className: "app", children: [_jsxs("header", { className: "top", children: [_jsxs("div", { className: "brand", children: [_jsx("span", { className: "logo", children: "\uD83C\uDF7A" }), _jsxs("div", { children: [_jsx("strong", { children: tr("Happy Hour Detector") }), _jsx("span", { className: "muted small", children: tr("Pest a Róbert Károly – Hungária – Könyves Kálmán körútig · Buda Óbudától Albertfalváig · Margitsziget") })] })] }), _jsx(PrefsSwitch, {}), repo.mode === "demo" && _jsx("span", { className: "demo-badge", children: tr("DEMÓ") }), accountMode === "owner" && (_jsxs("button", { className: "mode-chip", onClick: () => setOwnerOpen(true), title: tr("Kocsmáros felület"), children: [tr("🏪 Kocsmáros"), _jsxs("span", { className: "mode-chip-long", children: [" ", tr("fiók")] })] })), accountMode === "owner" && caps.managedPlaceIds.length > 0 && (_jsx(OwnerInbox, { uid: user.uid, owners: owners, places: places, reports: reports, proposals: proposals, websiteUpdates: websiteUpdates, now: now.getTime(), onOpenPlace: setOpenId })), _jsx("button", { className: "avatar", onClick: () => setMenu((m) => !m), "aria-label": tr("Menü"), children: _jsx(Avatar, { user: user, settings: avatarSettings, size: 34 }) }), menu && (_jsxs("div", { className: "menu", onMouseLeave: () => setMenu(false), children: [_jsxs("div", { className: "menu-head", children: [_jsx(Avatar, { user: user, settings: avatarSettings, size: 40 }), _jsx("strong", { children: user.displayName })] }), _jsxs("p", { children: [_jsx("span", { className: `mode-label ${accountMode}`, children: accountMode === "owner" ? tr("🏪 Kocsmáros fiók") : tr("🍺 Vendég fiók") }), _jsx("br", {}), accountMode === "guest" ? (_jsxs("span", { className: "muted small", children: [tr("Ízlés:"), " ", describeProfile(profile), describeBudgets(profile) && (_jsxs(_Fragment, { children: [_jsx("br", {}), tr("Keret:"), " ", describeBudgets(profile)] }))] })) : (_jsx("span", { className: "muted small", children: ownerAccount ? ownerAccount.contactEmail : tr("A kocsmáros fiók még nincs létrehozva") }))] }), accountMode === "guest" ? (_jsxs(_Fragment, { children: [_jsx("button", { onClick: onEditProfile, children: tr("Ízlésprofil módosítása") }), _jsx("button", { onClick: () => switchMode("owner"), children: tr("🏪 Váltás kocsmáros fiókra") })] })) : (_jsxs(_Fragment, { children: [_jsxs("button", { onClick: () => {
                                                setMenu(false);
                                                setOwnerOpen(true);
                                            }, children: [tr("🏪 Kocsmáros felület"), caps.managedPlaceIds.length ? " ✓" : myClaims.some((c) => c.status === "pending") ? tr(" · függőben") : ""] }), _jsx("button", { onClick: () => switchMode("guest"), children: tr("🍺 Váltás vendég fiókra") })] })), reviewer && (_jsxs("button", { onClick: () => {
                                        setMenu(false);
                                        setReviewOpen(true);
                                    }, children: ["\uD83D\uDEE1\uFE0F ", tr(reviewer.label)] })), repo.reset && (_jsx("button", { onClick: async () => {
                                        await repo.reset();
                                        setMenu(false);
                                        toast(tr("Demó adatok visszaállítva."));
                                    }, children: tr("Demó adatok visszaállítása") })), _jsx("button", { onClick: () => {
                                        setMenu(false);
                                        setAvatarOpen(true);
                                    }, children: tr("📷 Profilkép") }), _jsx("button", { onClick: toggleHhNotify, children: hhNotify === "on" ? tr("🔔 HH-értesítés a kedvencekre: be") : tr("🔕 HH-értesítés a kedvencekre: ki") }), _jsx("button", { onClick: () => {
                                        const t = theme === "light" ? "dark" : "light";
                                        setTheme(t);
                                        track("theme_change", { theme: t });
                                    }, children: theme === "light" ? tr("🌙 Sötét téma") : tr("☀️ Világos téma") }), _jsx("button", { onClick: onSignOut, children: tr("Kijelentkezés") })] }))] }), _jsxs("div", { className: `layout view-${viewMode}`, children: [_jsxs("div", { className: "map-col", children: [_jsx(MapView, { highlightIds: highlight, pickMode: pick !== null, onPick: onPick, accuracy: geo.kind === "tracking" ? geo.accuracy : undefined, radiusM: radiusM, openOnly: openOnly, pricedOnly: pricedOnly, recenterKey: recenterKey, partyTarget: party ? places.find((p) => p.id === party.placeId)?.location : undefined, focusKey: focusKey, streetFocus: streetFocus }), party && !partyOpen && _jsx(PartyBanner, { pick: party, onOpen: () => setPartyOpen(true), onClear: () => setParty(null) }), _jsx(GeoChip, { geo: geo, onClick: locate }), pick && (_jsxs("div", { className: "pick-banner", children: [pick === "position" ? tr("Koppints oda, ahol most vagy") : tr("Koppints a térképen az új hely helyére"), _jsx("button", { className: "mini", onClick: () => setPick(null), children: tr("Mégse") })] })), _jsxs("div", { className: "map-tools", children: [_jsx("button", { className: "fab", onClick: locate, title: tr("Saját hely"), children: "\uD83D\uDCCD" }), _jsx("button", { className: "fab", onClick: () => setPick("newPlace"), title: tr("Új hely beküldése"), children: "\uFF0B" }), _jsx("button", { className: "fab party-fab", onClick: () => setPartyOpen(true), title: tr("Party Mode – meglepetés kocsma"), children: "\uD83C\uDFB2" })] }), _jsxs("div", { className: "legend", children: [_jsxs("span", { children: [_jsx("i", { style: { background: MARKER_COLORS.active } }), " ", tr("HH most")] }), _jsxs("span", { children: [_jsx("i", { style: { background: MARKER_COLORS.open } }), " ", tr("nyitva")] }), _jsxs("span", { children: [_jsx("i", { style: { background: MARKER_COLORS.closed } }), " ", tr("zárva / ismeretlen")] }), _jsxs("span", { children: [_jsx("i", { className: "legend-faded" }), " ", tr("körön kívül")] })] })] }), _jsxs("main", { className: "panel", children: [_jsxs("div", { className: "timebar", children: [_jsx("span", { children: "\uD83D\uDD52" }), _jsxs("select", { value: sim ? sim.day : 0, onChange: (e) => {
                                                const day = Number(e.target.value);
                                                setSim(day === 0 ? null : { day, time: sim?.time ?? "17:30" });
                                            }, children: [_jsxs("option", { value: 0, children: [tr("Most ("), now.toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" }), ")"] }), DAY_NAMES.map((n, i) => (_jsx("option", { value: i + 1, children: tr(n) }, n)))] }), sim && _jsx("input", { type: "time", value: sim.time, onChange: (e) => e.target.value && setSim({ ...sim, time: e.target.value }) }), sim && _jsx("span", { className: "muted small", children: tr("szimulált időpont") })] }), pickClaim && accountMode === "owner" && (_jsxs("div", { className: "claim-pick-banner", role: "status", children: [_jsxs("span", { children: ["\uD83C\uDFEA ", _jsx("strong", { children: tr("Válaszd ki a helyed") }), " ", tr("a térképen vagy a Kocsmák listában, majd az adatlapján koppints az"), " ", _jsx("b", { children: tr("Ez az én helyem") }), " ", tr("gombra.")] }), _jsx("button", { className: "mini", onClick: () => setPickClaim(false), children: tr("Mégse") })] })), _jsx(FilterBar, { farAway: geo.kind === "faraway", timeLabel: timeLabel }), _jsxs("nav", { className: "tabs", role: "tablist", children: [_jsx("button", { role: "tab", "aria-selected": tab === "places", className: tab === "places" ? "on" : "", onClick: () => setTab("places"), children: tr("📍 Kocsmák") }), _jsx("button", { role: "tab", "aria-selected": tab === "hh", className: tab === "hh" ? "on" : "", onClick: () => setTab("hh"), children: tr("🍻 Happy Hour") }), _jsx("button", { role: "tab", "aria-selected": tab === "drinks", className: tab === "drinks" ? "on" : "", onClick: () => setTab("drinks"), children: tr("🍺 Piák & árak") })] }), tab === "places" ? _jsx(PlacesTab, {}) : tab === "hh" ? _jsx(HappyHourTab, {}) : _jsx(DrinksTab, { filter: filter, setFilter: setFilter }), repo.mode === "demo" && (_jsx("p", { className: "fine pad", children: tr("A helyek valódiak (© OpenStreetMap közreműködők + webes források). Árak és happy hour csak a helyek saját honlapjáról vagy a kocsmárostól – kitalált idősáv nincs. Demó mód: amit felviszel, csak ebben a böngészőben tárolódik.") }))] })] }), _jsx("div", { className: "view-switch", role: "group", "aria-label": tr("Nézet"), children: ["map", "split", "list"].map((v) => (_jsxs("button", { className: viewMode === v ? "on" : "", "aria-pressed": viewMode === v, onClick: () => {
                            setViewMode(v);
                            track("view_change", { view: v });
                        }, children: [v === "map" ? "🗺️" : v === "list" ? "☰" : "◧", " ", tr(VIEW_LABEL[v])] }, v))) }), partyOpen && (_jsx(PartyModeSheet, { pick: party, setPick: setParty, onClose: () => setPartyOpen(false), onShowOnMap: () => {
                        setPartyOpen(false);
                        if (viewMode === "list")
                            setViewMode("split");
                        setFocusKey((k) => k + 1);
                    } })), open && _jsx(PlaceSheet, { place: open, onClose: () => setOpenId(null) }), draft && _jsx(PlaceEditor, { place: draft, onClose: () => setDraft(null) }), claimPlaceId && caps.canClaim && places.find((p) => p.id === claimPlaceId) && (_jsx(ClaimFlow, { place: places.find((p) => p.id === claimPlaceId), myClaims: myClaims, onClose: () => setClaimPlaceId(null) })), ownerOpen && accountMode === "owner" && (_jsx(OwnerDashboard, { myClaims: myClaims, onClose: () => setOwnerOpen(false), onPickPlace: () => {
                        setOwnerOpen(false);
                        setTab("places");
                        setPickClaim(true);
                    } })), reviewOpen && reviewer && _jsx(ReviewPanel, { api: reviewer, onClose: () => setReviewOpen(false) }), avatarOpen && (_jsx("div", { className: "sheet-backdrop", onClick: () => setAvatarOpen(false), children: _jsxs("div", { className: "sheet", onClick: (e) => e.stopPropagation(), role: "dialog", "aria-label": tr("Profilkép"), children: [_jsxs("div", { className: "sheet-head", children: [_jsxs("div", { className: "sheet-title", children: [_jsx("h2", { children: tr("Profilkép") }), _jsx("p", { className: "muted small", children: tr("Ha nem állítasz be képet, a neved kezdőbetűje látszik.") })] }), _jsx("button", { className: "icon-btn", onClick: () => setAvatarOpen(false), "aria-label": tr("Bezárás"), children: "\u2715" })] }), _jsx(AvatarPicker, { repo: repo, user: user, onMessage: toast })] }) })), toastMsg && _jsx("div", { className: "toast", children: toastMsg })] }) }));
}
/** Állapotjelző a térkép tetején: hol tart a helymeghatározás. */
function GeoChip({ geo, onClick }) {
    let text = null;
    let tone = "";
    switch (geo.kind) {
        case "asking":
            text = tr("📍 Helyed meghatározása…");
            break;
        case "tracking":
            text = tr("📍 Követünk · ±{accuracy} m", { accuracy: geo.accuracy });
            tone = "ok";
            break;
        case "faraway":
            text = tr("Messze vagy ({p0} a területtől) · a Kálvin térhez mérünk", { p0: formatDistance(geo.distance) });
            tone = "warn";
            break;
        case "manual":
            text = tr("📍 Kézzel megadott hely · követés bekapcsolása");
            break;
        case "denied":
            text = tr("Helyhozzáférés letiltva – koppints ide");
            tone = "warn";
            break;
        case "unavailable":
            text = tr("Nem érem el a helyed – koppints ide");
            tone = "warn";
            break;
    }
    if (!text)
        return null;
    return (_jsx("button", { className: `geo-chip ${tone}`, onClick: onClick, children: text }));
}
