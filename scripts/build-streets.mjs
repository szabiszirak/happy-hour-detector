// Utcanév-index a keresőhöz: a térkép csempéiből (public/map/mvp.pmtiles, „roads” réteg) minden elnevezett út,
// egyszerűsített vonallal. Kimenet: data/streets.json – az app csak akkor tölti be, ha valaki utcára keres.
// Futtatás: node scripts/build-streets.mjs [pmtiles] [kimenet]  (a térkép frissítése után újra kell futtatni)
import { writeFileSync, openSync, readSync, closeSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { PMTiles } from "pmtiles";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { buildStreetIndex } from "./streets-lib.mjs";

const file = process.argv[2] ?? "public/map/mvp.pmtiles";
const out = process.argv[3] ?? "data/streets.json";

/** pmtiles-forrás helyi fájlból (a csomag FileSource-a böngészős File-t vár). */
class NodeFileSource {
  constructor(path) {
    this.path = path;
  }
  getKey() {
    return this.path;
  }
  async getBytes(offset, length) {
    const fd = openSync(this.path, "r");
    const buf = Buffer.alloc(length);
    readSync(fd, buf, 0, length, offset);
    closeSync(fd);
    return { data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + length) };
  }
}

const pm = new PMTiles(new NodeFileSource(file));
const header = await pm.getHeader();
const z = header.maxZoom;
const tileXY = (lat, lng) => {
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const y = Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
  return [x, y];
};
const [x0, y0] = tileXY(header.maxLat, header.minLon);
const [x1, y1] = tileXY(header.minLat, header.maxLon);

const segments = []; // { name, line: [[lat,lng],…] }
for (let x = x0; x <= x1; x++) {
  for (let y = y0; y <= y1; y++) {
    const t = await pm.getZxy(z, x, y);
    if (!t) continue;
    let data = new Uint8Array(t.data);
    if (data[0] === 0x1f && data[1] === 0x8b) data = gunzipSync(data);
    const vt = new VectorTile(new Pbf(data));
    const roads = vt.layers.roads;
    if (!roads) continue;
    for (let i = 0; i < roads.length; i++) {
      const f = roads.feature(i);
      const name = f.properties.name;
      if (!name || typeof name !== "string") continue;
      const geo = f.toGeoJSON(x, y, z).geometry;
      const lines = geo.type === "LineString" ? [geo.coordinates] : geo.type === "MultiLineString" ? geo.coordinates : [];
      for (const l of lines) segments.push({ name, line: l.map(([lng, lat]) => [lat, lng]) });
    }
  }
}

const bbox = { minLat: header.minLat, maxLat: header.maxLat, minLng: header.minLon, maxLng: header.maxLon };
const index = buildStreetIndex(segments, { bbox, toleranceM: 8 });
const json = JSON.stringify({ _info: "Utcanév-index a térkép csempéiből (scripts/build-streets.mjs). Ne szerkeszd kézzel.", bbox, streets: index });
writeFileSync(out, json + "\n");
console.log(`${index.length} utca (${segments.length} szakasz, z${z}), ${(json.length / 1024).toFixed(0)} KB → ${out}`);
