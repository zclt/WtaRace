import test from 'node:test';
import assert from 'node:assert/strict';
import { Terrain, Track, TRACKS, PIT, newSample, shoulderDrop } from '../src/track.ts';

for (const def of TRACKS) {
const t = new Track(def);

test(def.name + ': comprimento, raio mínimo e inclinação da pista', () => {
  let k = 0, slope = 0;
  for (let i = 0; i < t.n; i++) { k = Math.max(k, Math.abs(t.k[i])); slope = Math.max(slope, Math.abs(t.ty[i])); }
  console.log(`comprimento ${t.length.toFixed(0)} m, raio mínimo ${(1 / k).toFixed(0)} m, inclinação ${(slope * 100).toFixed(1)}%`);
  assert.ok(t.length > 2300 && t.length < 3400);
  assert.ok(1 / k > 26, 'curva mais fechada que o acostamento');
  assert.ok(slope < (def.theme === 'snow' ? 0.18 : 0.12));
});

test(def.name + ': trechos diferentes não se encostam', () => {
  let min = Infinity;
  for (let i = 0; i < t.n; i += 4) for (let j = i + 60; j < t.n; j += 4) {
    if (t.n - j + i < 60) continue;
    min = Math.min(min, Math.hypot(t.px[i] - t.px[j], t.pz[i] - t.pz[j]));
  }
  console.log(`distância mínima entre trechos ${min.toFixed(0)} m`);
  assert.ok(min > 50);
});

test(def.name + ': largada e box ficam em reta', () => {
  for (let s = -45; s < PIT.end; s += 5) assert.ok(Math.abs(t.k[t.index(s)]) < 1 / 150, `curva em s=${s}`);
});

test(def.name + ': terreno nunca cobre o asfalto', () => {
  const g = new Terrain(t), p = newSample();
  let worst = -Infinity;
  for (let s = 0; s < t.length; s += 2) for (let x = -14; x <= 14; x += 2) {
    t.at(s, p);
    const h = Math.hypot(p.tx, p.tz);
    worst = Math.max(worst, g.at(p.x - (p.tz / h) * x, p.z + (p.tx / h) * x) - (p.y + shoulderDrop(x)));
  }
  console.log(`folga mínima ${(-worst).toFixed(2)} m`);
  assert.ok(worst < -0.05);
});
}
