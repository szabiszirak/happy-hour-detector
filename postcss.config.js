// A QR-rendelés stíluslapja (src/components/order/order.css) a `.sas` konténerre korlátozva, hogy ne ütközzön
// a térképes alkalmazás azonos nevű osztályaival (.top, .card, .btn, .sheet …).
import prefixer from "postcss-prefix-selector";

export default {
  plugins: [
    prefixer({
      prefix: ".sas",
      includeFiles: [/order\.css$/],
      transform(prefix, selector, prefixed) {
        if ([":root", "html", "body", "#root"].includes(selector)) return prefix;
        if (selector === prefix || selector.startsWith(`${prefix} `) || selector.startsWith(`${prefix}.`) || selector.startsWith(`${prefix}:`)) return selector;
        return prefixed;
      },
    }),
  ],
};
