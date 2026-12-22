// Allineamento dei filmati alla linea del tempo.
import assert from "node:assert/strict";
import test from "node:test";
import { EVENT_CAMERAS } from "../src/forense/cameras.ts";
import { FILMS, playRate, videoTime, withAnchor } from "../src/forense/films.ts";

const film = (id: string) => FILMS.find((f) => f.id === id)!;
const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test("filmati: un solo riferimento più la cadenza della copia", () => {
  const z = film("zapruder");
  // copia a velocità reale: 18,3 fotogrammi = 1 secondo
  near(videoTime(z, [{ t: 20, z: 313 }], 18.3, 313 - 18.3)!.t, 19);
  // copia che mostra un fotogramma di pellicola per ogni immagine a 30 fps
  near(videoTime(z, [{ t: 20, z: 313 }], 30, 343)!.t, 21);
  // Bronson gira a 12 fps: 18,3 fotogrammi Zapruder sono un secondo, quindi 12 dei suoi
  near(videoTime(film("bronson"), [{ t: 5, z: 296 }], 12, 296 + 18.3)!.t, 6);
});

test("filmati: due o più riferimenti danno la cadenza vera", () => {
  const z = film("zapruder");
  const a = withAnchor(withAnchor([], { t: 13, z: 313 }), { t: 4, z: 133 });
  near(videoTime(z, a, 99, 223)!.t, 8.5);
  near(videoTime(z, a, 99, 333)!.t, 14); // oltre l'ultimo punto prosegue la retta
  near(videoTime(z, withAnchor(a, { t: 23, z: 413 }), 99, 363)!.t, 18);
  assert.equal(withAnchor(a, { t: 12, z: 313 }).length, 2);
});

test("filmati: fuori ripresa, senza riferimenti o con riferimenti rovesciati non si inventa nulla", () => {
  const z = film("zapruder");
  assert.equal(videoTime(z, [{ t: 20, z: 313 }], 18.3, 100), null);
  assert.equal(videoTime(z, [], 18.3, 313), null);
  assert.equal(videoTime(z, [{ t: 20, z: 133 }, { t: 10, z: 313 }], 18.3, 200), null);
  // un riferimento in una ripresa non vale per un'altra: la cinepresa si è fermata
  const d = film("dorman");
  assert.equal(videoTime(d, [{ t: 2, z: d.takes[0]!.keys[0]!.z }], 16.8, d.takes[1]!.from + 5), null);
});

test("filmati: velocità di riproduzione entro i limiti del browser", () => {
  near(playRate(1 / 18.3, 0.25, 18.3)!, 0.25);
  assert.equal(playRate(1 / 18.3, 0.01, 18.3), null);
});

test("filmati: schede coerenti", () => {
  for (const f of FILMS) {
    if ("event" in f.camera) assert.ok(EVENT_CAMERAS.some((c) => "event" in f.camera && c.id === f.camera.event), f.id);
    for (const t of f.takes) for (const k of t.keys) assert.ok(k.z >= t.from && k.z <= t.to, `${f.id}: ${k.label}`);
  }
});
