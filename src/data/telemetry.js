let sink = null;
/** Később: a hozzájárulás után egy jóváhagyott adatgyűjtő bekötése. */
export function setTelemetrySink(s) {
    sink = s;
}
export function track(event, props = {}) {
    try {
        sink?.(event, props);
    }
    catch {
        /* a mérés soha nem törheti el az appot */
    }
}
