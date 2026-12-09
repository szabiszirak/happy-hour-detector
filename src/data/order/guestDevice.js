// A vendég böngészőjének véletlen azonosítója (nem személyes adat). A szerver a hellyel együtt lenyomatolja
// (Order.guestRef), így csak a „visszatérő vendégek” arányához használható, helyek között nem követhető.
import { encodeToken, isValidToken, TOKEN_BYTES } from "../../domain/order/tableToken";
const KEY = "sas.device";
export function guestDeviceId() {
    try {
        const cur = localStorage.getItem(KEY);
        if (isValidToken(cur))
            return cur;
        const id = encodeToken(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
        localStorage.setItem(KEY, id);
        return id;
    }
    catch {
        return undefined;
    }
}
