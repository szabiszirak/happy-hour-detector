import { createContext, useContext } from "react";
export const Ctx = createContext(null);
export function useApp() {
    const c = useContext(Ctx);
    if (!c)
        throw new Error("AppCtx hiányzik");
    return c;
}
