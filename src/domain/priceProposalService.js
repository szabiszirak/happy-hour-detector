// Ár-jelzések szerveroldali folyamata (Cloud Function és a demó LocalRepo közösen használja).
// A tároló egy kis port: a Firestore-os változat tranzakcióban futtatja a módosítást.
import { tx } from "./text";
import { applyProposal, castVote, createProposal, decideProposal, evaluateProposal, } from "./priceProposals";
/** Lezárt (alkalmazott) jelzés: ár cseréje + ártörténet, majd a jelzés mentése. */
async function finish(port, p) {
    if (p.status === "applied") {
        const place = await port.getPlace(p.placeId);
        if (place) {
            const { drinks, history } = applyProposal(place, p, { now: port.now(), drinkId: port.newId("drink"), historyId: port.newId("history") });
            await port.setPlaceDrinks(place.id, drinks);
            await port.addHistory(history);
        }
    }
    await port.putProposal(p);
    return p;
}
export async function submitPriceProposal(port, who, input) {
    const place = await port.getPlace(input.placeId);
    if (!place)
        return { ok: false, error: tx("Nincs ilyen hely.") };
    const owners = await port.getOwners();
    const r = createProposal(input, { place, uid: who.uid, userName: who.name, ownerUid: owners[place.id]?.uid, open: await port.listOpen(place.id), id: port.newId("proposal"), now: port.now() });
    if (!r.ok)
        return r;
    await port.putProposal(r.value);
    return r;
}
export async function votePriceProposal(port, who, id, vote) {
    const p = await port.getProposal(id);
    if (!p)
        return { ok: false, error: tx("Nincs ilyen jelzés.") };
    const owners = await port.getOwners();
    const now = port.now();
    const r = castVote(p, who.uid, vote, owners[p.placeId]?.uid, now);
    if (!r.ok)
        return r;
    const e = evaluateProposal(r.value, !!owners[p.placeId], now);
    const next = e.status === "open" ? r.value : { ...r.value, status: e.status, decidedBy: e.decidedBy, decidedAt: now };
    return { ok: true, value: await finish(port, next) };
}
export async function decidePriceProposal(port, who, id, accept) {
    const p = await port.getProposal(id);
    if (!p)
        return { ok: false, error: tx("Nincs ilyen jelzés.") };
    const owners = await port.getOwners();
    const r = decideProposal(p, who.uid, { ownerUid: owners[p.placeId]?.uid, isAdmin: who.isAdmin, accept, now: port.now() });
    if (!r.ok)
        return r;
    return { ok: true, value: await finish(port, r.value) };
}
/** Ütemezett (óránkénti) ellenőrzés: lejárat, a 7 nap utáni szavazásos döntés, emlékeztető a kocsmárosnak. */
export async function sweepPriceProposals(port) {
    const owners = await port.getOwners();
    const now = port.now();
    const n = { applied: 0, rejected: 0, expired: 0, reminded: 0 };
    for (const p of await port.listOpen()) {
        const e = evaluateProposal(p, !!owners[p.placeId], now);
        if (e.status !== "open") {
            await finish(port, { ...p, status: e.status, decidedBy: e.decidedBy, decidedAt: now });
            n[e.status]++;
        }
        else if (e.remindOwner) {
            await port.putProposal({ ...p, ownerRemindedAt: now });
            n.reminded++;
        }
    }
    return n;
}
