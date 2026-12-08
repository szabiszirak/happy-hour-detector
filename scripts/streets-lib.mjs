// Utcanév-index építése a csempékből kinyert útszakaszokból (tiszta függvények, tesztelve: streets-lib.test.mjs).

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;

/** Kis távolságokra elég pontos (equirectangular) távolság méterben. */
export function distM(a, b) {
  const x = rad(b[1] - a[1]) * Math.cos(rad((a[0] + b[0]) / 2));
  const y = rad(b[0] - a[0]);
  return Math.hypot(x, y) * R;
}

/** Pont távolsága egy szakasztól (méter), helyi síkvetületben. */
function pointSegM(p, a, b) {
  const k = Math.cos(rad(p[0]));
  const ax = (a[1] - p[1]) * k, ay = a[0] - p[0];
  const bx = (b[1] - p[1]) * k, by = b[0] - p[0];
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy) * rad(1) * R;
}

/** Ramer–Douglas–Peucker egyszerűsítés (tűrés méterben). */
export function simplify(line, tolM) {
  if (line.length <= 2) return line.slice();
  let maxD = 0, idx = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const d = pointSegM(line[i], line[0], line[line.length - 1]);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD <= tolM) return [line[0], line[line.length - 1]];
  const left = simplify(line.slice(0, idx + 1), tolM);
  return [...left.slice(0, -1), ...simplify(line.slice(idx), tolM)];
}

/** A csempehatáron szétvágott vonalak összefűzése (végpont ≈ kezdőpont, 2 m-en belül). */
export function mergeLines(lines, eps = 2) {
  const rest = lines.filter((l) => l.length >= 2).map((l) => l.slice());
  const out = [];
  while (rest.length) {
    let cur = rest.pop();
    let grown = true;
    while (grown) {
      grown = false;
      for (let i = 0; i < rest.length; i++) {
        const l = rest[i];
        const [s, e] = [cur[0], cur[cur.length - 1]];
        let next = null;
        if (distM(e, l[0]) <= eps) next = [...cur, ...l.slice(1)];
        else if (distM(e, l[l.length - 1]) <= eps) next = [...cur, ...l.slice(0, -1).reverse()];
        else if (distM(s, l[l.length - 1]) <= eps) next = [...l, ...cur.slice(1)];
        else if (distM(s, l[0]) <= eps) next = [...l.slice().reverse(), ...cur.slice(1)];
        if (next) { cur = next; rest.splice(i, 1); grown = true; break; }
      }
    }
    out.push(cur);
  }
  return out;
}

const inBox = (p, b) => p[0] >= b.minLat && p[0] <= b.maxLat && p[1] >= b.minLng && p[1] <= b.maxLng;
const round5 = (v) => Math.round(v * 1e5) / 1e5;

/**
 * Szakaszok ({ name, line: [[lat,lng],…] }) → utcák: { n: név, l: [[lat,lng,lat,lng,…], …] }.
 * Névenként egy bejegyzés (az azonos nevű, távoli szakaszokat a kereső együtt kezeli).
 * Csak a térkép kivágásába (bbox) belelógó szakaszok; összefűzés, egyszerűsítés, kerekítés.
 */
export function buildStreetIndex(segments, { bbox, toleranceM = 8 } = {}) {
  const byName = new Map();
  for (const s of segments) {
    const name = s.name.trim();
    if (!name || s.line.length < 2) continue;
    if (bbox && !s.line.some((p) => inBox(p, bbox))) continue;
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(s.line);
  }
  const out = [];
  for (const [name, lines] of [...byName].sort((a, b) => a[0].localeCompare(b[0], "hu"))) {
    const l = mergeLines(lines)
      .map((line) => simplify(line, toleranceM))
      .map((line) => line.flatMap(([la, ln]) => [round5(la), round5(ln)]));
    out.push({ n: name, l });
  }
  return out;
}
