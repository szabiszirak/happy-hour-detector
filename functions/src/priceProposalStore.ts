// Ár-jelzések Firestore-portja: minden művelet egy tranzakcióban fut (olvasások előbb, írások utána),
// így két egyidejű szavazat nem írja felül egymást.
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { ProposalPort } from "../../src/domain/priceProposalService";
import type { OwnerIndex, PlaceOwner } from "../../src/domain/ownership";
import type { PriceProposal } from "../../src/domain/priceProposals";
import type { Place } from "../../src/domain/types";

/** Firestore nem fogad undefined mezőt. */
const clean = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export function proposalPort(db: Firestore, tx: Transaction): ProposalPort {
  return {
    async getPlace(id) {
      const s = await tx.get(db.doc(`places/${id}`));
      return s.exists ? ({ ...(s.data() as Omit<Place, "id">), id: s.id } as Place) : undefined;
    },
    async setPlaceDrinks(id, drinks) {
      tx.update(db.doc(`places/${id}`), { drinks: clean(drinks) });
    },
    async getOwners() {
      const q = await tx.get(db.collection("owners"));
      const out: OwnerIndex = {};
      q.docs.forEach((d) => (out[d.id] = { ...(d.data() as PlaceOwner), placeId: d.id }));
      return out;
    },
    async getProposal(id) {
      const s = await tx.get(db.doc(`priceProposals/${id}`));
      return s.exists ? ({ ...(s.data() as PriceProposal), id: s.id }) : undefined;
    },
    async listOpen(placeId) {
      let q = db.collection("priceProposals").where("status", "==", "open");
      if (placeId) q = q.where("placeId", "==", placeId);
      return (await tx.get(q)).docs.map((d) => ({ ...(d.data() as PriceProposal), id: d.id }));
    },
    async putProposal(p) {
      tx.set(db.doc(`priceProposals/${p.id}`), clean(p));
    },
    async addHistory(h) {
      tx.set(db.doc(`priceHistory/${h.id}`), clean(h));
    },
    newId: (kind) => db.collection(kind === "proposal" ? "priceProposals" : kind === "history" ? "priceHistory" : "places").doc().id,
    now: () => Date.now(),
  };
}
