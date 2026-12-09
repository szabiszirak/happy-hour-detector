import { tx } from "../domain/text";
import type { AppUser, Place, PlacePhoto, Report, TasteProfile } from "../domain/types";
import { applyVote } from "../domain/reports";
import { migrateProfile } from "../domain/tasteProfile";
import {
  addConfirmation,
  checkPlaceEdit,
  documentsExpired,
  isVerifiedOwner,
  reviewClaim,
  validateUpload,
  withdrawClaim,
  type ClaimDocKind,
  type ClaimDocument,
  type OwnerClaim,
  type OwnerIndex,
  type Reviewer,
} from "../domain/ownership";
import { decidePromotion, type DrinkPromotion } from "../domain/pricing";
import { parseOwnerAccount, type OwnerAccount } from "../domain/account";
import { canReview, reviewId, validateReviewDraft, type Review } from "../domain/reviews";
import { AVATAR_LIMITS, parseAvatarSettings, validateAvatarFile, type AvatarPref, type AvatarSettings } from "../domain/avatar";
import type { ProposalResult, Repo, ReviewApi, Unsubscribe } from "./repo";
import type { PriceHistoryEntry, PriceProposal, ProposalInput } from "../domain/priceProposals";
import { decidePriceProposal, submitPriceProposal, sweepPriceProposals, votePriceProposal, type ProposalPort } from "../domain/priceProposalService";
import type { ClosureDecision } from "../domain/closure";
import { seedPlaces, seedReports } from "./seed";
import { mergeSeedPlaces } from "../domain/seedMerge";
import { imagePreview, randomId, squareAvatar } from "./imagePreview";

const KEY = "hhd.demo.v2"; // v2: valódi helyek (v1 a kitalált demó volt)

interface State {
  places: Place[];
  reports: Report[];
  profiles: Record<string, TasteProfile>;
  claims: OwnerClaim[];
  owners: OwnerIndex;
  promotions: DrinkPromotion[];
  ownerAccounts: Record<string, OwnerAccount>;
  avatars: Record<string, AvatarSettings>;
  reviews: Review[];
  closures: Record<string, ClosureDecision>;
  proposals: PriceProposal[];
  priceHistory: PriceHistoryEntry[];
}

/** A demó beépített elbírálója – éles módban nincs ilyen, ott a Firebase `admin` claim kell. */
const DEMO_REVIEWER: Reviewer = { uid: "demo-reviewer", isAdmin: true };

function load(): State | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<State>;
    const now = Date.now();
    return {
      // a beépített lista bővülhetett (új terület / új hely) – a mentett lista mellé betesszük az újakat
      places: s.places ? mergeSeedPlaces(s.places, seedPlaces()).places : seedPlaces(),
      reports: s.reports ?? [],
      profiles: s.profiles ?? {},
      owners: s.owners ?? {},
      promotions: s.promotions ?? [],
      ownerAccounts: s.ownerAccounts ?? {},
      avatars: s.avatars ?? {},
      reviews: s.reviews ?? [],
      closures: s.closures ?? {},
      proposals: s.proposals ?? [],
      priceHistory: s.priceHistory ?? [],
      // adatvédelem: a döntés után 30 nappal az igazolások előnézete törlődik
      claims: (s.claims ?? []).map((c) => (documentsExpired(c, now) ? { ...c, documents: c.documents.map(({ previewUrl: _p, ...d }) => d) } : c)),
    };
  } catch {
    return null;
  }
}

function persist(s: State) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* privát mód / tele a tároló: memóriában fut tovább */
  }
}

const fresh = (): State => ({ places: seedPlaces(), reports: seedReports(), profiles: {}, claims: [], owners: {}, promotions: [], ownerAccounts: {}, avatars: {}, reviews: [], closures: {}, proposals: [], priceHistory: [] });

/** Demó adatréteg: localStorage + memória, azonnali értesítéssel. A jogosultságokat a domain függvényei ellenőrzik. */
export class LocalRepo implements Repo {
  readonly mode = "demo" as const;
  private state: State = load() ?? fresh();
  private subs = new Set<() => void>();

  constructor() {
    persist(this.state);
  }

  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    persist(this.state);
    this.subs.forEach((f) => f());
  }

  private watch<T>(select: () => T, cb: (v: T) => void): Unsubscribe {
    let last: T | undefined;
    const run = () => {
      const v = select();
      if (v !== last) {
        last = v;
        cb(v);
      }
    };
    this.subs.add(run);
    run();
    return () => this.subs.delete(run);
  }

  subscribePlaces(cb: (p: Place[]) => void): Unsubscribe {
    return this.watch(() => this.state.places, cb);
  }

  subscribeReports(cb: (r: Report[]) => void): Unsubscribe {
    return this.watch(() => this.state.reports, cb);
  }

  async savePlace(place: Place, by: AppUser) {
    const i = this.state.places.findIndex((p) => p.id === place.id);
    const check = checkPlaceEdit(by.uid, i >= 0 ? this.state.places[i] : undefined, place, this.state.owners);
    if (!check.ok) throw new Error(check.reason);
    const stamped = { ...place, updatedAt: Date.now(), updatedBy: by.displayName };
    const places = [...this.state.places];
    if (i >= 0) places[i] = stamped;
    else places.push(stamped);
    this.set({ places });
  }

  async addReport(report: Omit<Report, "id">) {
    this.set({ reports: [{ ...report, id: randomId("r") }, ...this.state.reports] });
  }

  async voteReport(reportId: string, uid: string, vote: "confirm" | "deny") {
    this.set({ reports: this.state.reports.map((r) => (r.id === reportId ? applyVote(r, uid, vote) : r)) });
  }

  async confirmDrinkPrice(placeId: string, drinkId: string, _uid: string) {
    const now = Date.now();
    this.set({ places: this.state.places.map((p) => (p.id === placeId ? addConfirmation(p, drinkId, now) : p)) });
  }

  async getProfile(uid: string) {
    // régi (v1/v2) profilok automatikus átalakítása v3-ra
    return migrateProfile(this.state.profiles[uid]);
  }

  async saveProfile(uid: string, profile: TasteProfile) {
    this.set({ profiles: { ...this.state.profiles, [uid]: profile } });
  }

  // ---- kocsmáros profil ----

  subscribeReviews(cb: (r: Review[]) => void): Unsubscribe {
    return this.watch(() => this.state.reviews, cb);
  }

  async saveReview(review: Review, by: AppUser) {
    if (review.uid !== by.uid || review.id !== reviewId(review.placeId, by.uid)) throw new Error(tx("Csak a saját értékelésedet mentheted."));
    const check = canReview(by.uid, review.placeId, this.state.owners);
    if (!check.ok) throw new Error(check.reason);
    const errs = validateReviewDraft(review);
    if (Object.keys(errs).length) throw new Error(Object.values(errs)[0]);
    this.set({ reviews: [review, ...this.state.reviews.filter((r) => r.id !== review.id)] });
  }

  async deleteReview(id: string, uid: string) {
    const r = this.state.reviews.find((x) => x.id === id);
    if (!r || r.uid !== uid) throw new Error(tx("Csak a saját értékelésedet törölheted."));
    this.set({ reviews: this.state.reviews.filter((x) => x.id !== id) });
  }

  subscribeAvatar(uid: string, cb: (s: AvatarSettings) => void): Unsubscribe {
    return this.watch(() => this.state.avatars[uid], (raw) => cb(parseAvatarSettings(raw)));
  }

  private setAvatarSettings(uid: string, s: AvatarSettings) {
    this.set({ avatars: { ...this.state.avatars, [uid]: s } });
  }

  async setAvatar(uid: string, file: File) {
    const err = validateAvatarFile({ mime: file.type, size: file.size });
    if (err) throw new Error(err);
    const url = await squareAvatar(file, AVATAR_LIMITS.sizePx, 0.8);
    if (!url) throw new Error(tx("Nem sikerült beolvasni a képet."));
    const next = parseAvatarSettings({ pref: "auto", custom: { url, updatedAt: Date.now() } });
    if (!next.custom) throw new Error(tx("A kép túl nagy a demó tárolójához."));
    this.setAvatarSettings(uid, next);
  }

  async clearAvatar(uid: string) {
    this.setAvatarSettings(uid, { pref: parseAvatarSettings(this.state.avatars[uid]).pref });
  }

  async setAvatarPref(uid: string, pref: AvatarPref) {
    this.setAvatarSettings(uid, { ...parseAvatarSettings(this.state.avatars[uid]), pref });
  }

  subscribeOwnerAccount(uid: string, cb: (a: OwnerAccount | undefined) => void): Unsubscribe {
    return this.watch(() => this.state.ownerAccounts[uid], (raw) => cb(parseOwnerAccount(raw, uid)));
  }

  async createOwnerAccount(account: OwnerAccount) {
    if (!parseOwnerAccount(account, account.uid)) throw new Error(tx("Hiányos kocsmáros fiók."));
    this.set({ ownerAccounts: { ...this.state.ownerAccounts, [account.uid]: account } });
  }

  newId(kind: "claims" | "promotions") {
    return randomId(kind === "claims" ? "c" : "pr");
  }

  subscribeOwners(cb: (o: OwnerIndex) => void): Unsubscribe {
    return this.watch(() => this.state.owners, cb);
  }

  subscribeMyClaims(uid: string, cb: (c: OwnerClaim[]) => void): Unsubscribe {
    let prev: OwnerClaim[] | undefined;
    let mine: OwnerClaim[] = [];
    return this.watch(
      () => {
        if (this.state.claims !== prev) {
          prev = this.state.claims;
          mine = this.state.claims.filter((c) => c.uid === uid);
        }
        return mine;
      },
      cb,
    );
  }

  async uploadClaimDocument(_uid: string, _claimId: string, file: File, kind: ClaimDocKind): Promise<ClaimDocument> {
    const err = validateUpload({ name: file.name, mime: file.type, size: file.size }, 0);
    if (err) throw new Error(err);
    // Demó: csak kicsinyített előnézet és metaadat kerül a böngészőbe, az eredeti fájl nem.
    const doc: ClaimDocument = { id: randomId("f"), kind, name: file.name, mime: file.type, size: file.size, uploadedAt: Date.now() };
    const previewUrl = await imagePreview(file, 480, 0.6);
    return previewUrl ? { ...doc, previewUrl } : doc;
  }

  async submitClaim(claim: OwnerClaim) {
    if (claim.status !== "pending" || claim.reviewedBy) throw new Error(tx("Csak függő igénylés küldhető be."));
    if (!this.state.ownerAccounts[claim.uid]) throw new Error(tx("Helyet igényelni kocsmáros fiókkal lehet."));
    if (this.state.owners[claim.placeId]) throw new Error(tx("Ennek a helynek már van ellenőrzött kocsmárosa."));
    this.set({ claims: [claim, ...this.state.claims.filter((c) => c.id !== claim.id)] });
  }

  async withdrawClaim(claimId: string, uid: string) {
    const now = Date.now();
    this.set({ claims: this.state.claims.map((c) => (c.id === claimId ? withdrawClaim(c, uid, now) : c)) });
  }

  async uploadPlaceIcon(placeId: string, file: File, by: AppUser): Promise<string> {
    if (!isVerifiedOwner(by.uid, placeId, this.state.owners)) throw new Error(tx("Ikont csak a hely ellenőrzött kocsmárosa tölthet fel."));
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(tx("Csak JPG, PNG vagy WebP kép."));
    const url = await squareAvatar(file, 128, 0.85, "#FFFFFF");
    if (!url) throw new Error(tx("Nem sikerült beolvasni a képet."));
    return url;
  }

  async uploadPlacePhoto(placeId: string, file: File, by: AppUser): Promise<PlacePhoto> {
    if (!isVerifiedOwner(by.uid, placeId, this.state.owners)) throw new Error(tx("Fotót csak a hely ellenőrzött kocsmárosa tölthet fel."));
    if (!file.type.startsWith("image/")) throw new Error(tx("Csak kép tölthető fel."));
    const url = await imagePreview(file, 800, 0.7);
    if (!url) throw new Error(tx("Nem sikerült beolvasni a képet."));
    return { id: randomId("ph"), url, addedAt: Date.now() };
  }

  // ---- kiemelések ----

  subscribeClosureDecisions(cb: (d: Record<string, ClosureDecision>) => void): Unsubscribe {
    return this.watch(() => this.state.closures, cb);
  }

  // ---- ár-jelzések: ugyanaz a szolgáltatás fut, mint a szerveren (domain/priceProposalService.ts) ----

  private proposalPort(): ProposalPort {
    return {
      getPlace: async (id) => this.state.places.find((p) => p.id === id),
      setPlaceDrinks: async (id, drinks) => this.set({ places: this.state.places.map((p) => (p.id === id ? { ...p, drinks } : p)) }),
      getOwners: async () => this.state.owners,
      getProposal: async (id) => this.state.proposals.find((p) => p.id === id),
      listOpen: async (placeId) => this.state.proposals.filter((p) => p.status === "open" && (!placeId || p.placeId === placeId)),
      putProposal: async (p) => this.set({ proposals: [...this.state.proposals.filter((x) => x.id !== p.id), p] }),
      addHistory: async (h) => this.set({ priceHistory: [...this.state.priceHistory, h].slice(-500) }),
      newId: (k) => randomId(k === "proposal" ? "pp" : k === "history" ? "ph" : "d"),
      now: () => Date.now(),
    };
  }

  subscribePriceProposals(cb: (p: PriceProposal[]) => void): Unsubscribe {
    // a demóban nincs ütemező: feliratkozáskor és percenként lefut az ellenőrzés (lejárat, 7 napos határidő)
    void sweepPriceProposals(this.proposalPort());
    const t = setInterval(() => void sweepPriceProposals(this.proposalPort()), 60_000);
    const off = this.watch(() => this.state.proposals, (all) => cb(all.filter((p) => p.status === "open" || Date.now() - (p.decidedAt ?? p.createdAt) < 30 * 86_400_000)));
    return () => {
      clearInterval(t);
      off();
    };
  }

  async submitPriceProposal(input: ProposalInput, by: AppUser): Promise<ProposalResult> {
    return submitPriceProposal(this.proposalPort(), { uid: by.uid, name: by.displayName }, input);
  }

  async votePriceProposal(id: string, vote: "up" | "down", by: AppUser): Promise<ProposalResult> {
    return votePriceProposal(this.proposalPort(), { uid: by.uid, name: by.displayName }, id, vote);
  }

  async decidePriceProposal(id: string, accept: boolean, by: AppUser): Promise<ProposalResult> {
    // a demó beépített ellenőrzője adminként is dönthet
    return decidePriceProposal(this.proposalPort(), { uid: by.uid, name: by.displayName, isAdmin: by.uid === DEMO_REVIEWER.uid }, id, accept);
  }

  subscribePromotions(_user: AppUser, cb: (p: DrinkPromotion[]) => void): Unsubscribe {
    return this.watch(() => this.state.promotions, cb);
  }

  async requestPromotion(promo: DrinkPromotion) {
    if (promo.status !== "requested" || promo.activatedBy) throw new Error(tx("Kiemelést csak kérni lehet – aktiválni az elbíráló tud."));
    if (!isVerifiedOwner(promo.requestedBy, promo.placeId, this.state.owners)) throw new Error(tx("Kiemelést csak a hely ellenőrzött kocsmárosa kérhet."));
    this.set({ promotions: [promo, ...this.state.promotions] });
  }

  async cancelPromotionRequest(promoId: string, uid: string) {
    const p = this.state.promotions.find((x) => x.id === promoId);
    if (!p || p.requestedBy !== uid || p.status !== "requested") throw new Error(tx("Csak a saját, még el nem bírált kérésed vonhatod vissza."));
    this.set({ promotions: this.state.promotions.filter((x) => x.id !== promoId) });
  }

  reviewer(_user: AppUser): ReviewApi {
    return {
      label: tx("Ellenőrző (csak demó)"),
      subscribePendingClaims: (cb) => this.watch(() => this.state.claims, (all) => cb(all.filter((c) => c.status === "pending"))),
      documentUrl: async (doc) => doc.previewUrl,
      reviewClaim: async (claimId, decision) => {
        const claim = this.state.claims.find((c) => c.id === claimId);
        if (!claim) throw new Error(tx("Nincs ilyen igénylés."));
        const r = reviewClaim(claim, decision, DEMO_REVIEWER, this.state.owners, Date.now());
        this.set({
          claims: this.state.claims.map((c) => (c.id === claimId ? r.claim : c)),
          owners: r.owner ? { ...this.state.owners, [r.owner.placeId]: r.owner } : this.state.owners,
        });
      },
      decideClosure: async (placeId, status, note) => {
        const d: ClosureDecision = { placeId, status, decidedAt: Date.now(), decidedBy: DEMO_REVIEWER.uid, ...(note ? { note } : {}) };
        this.set({ closures: { ...this.state.closures, [placeId]: d } });
      },
      decidePromotion: async (promoId, decision, note) => {
        this.set({
          promotions: this.state.promotions.map((p) => (p.id === promoId ? decidePromotion(p, decision, DEMO_REVIEWER, Date.now(), note) : p)),
        });
      },
    };
  }

  async reset() {
    const { profiles, ownerAccounts, avatars } = this.state;
    this.set({ ...fresh(), profiles, ownerAccounts, avatars });
  }
}
