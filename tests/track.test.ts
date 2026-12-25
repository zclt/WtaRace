import test from 'node:test';
import assert from 'node:assert/strict';
import { CASTLE, DESCENT, DREAD, HORROR, INFINITY, ISLAND, islandWater, JUNGLE, jungleWater, OCEAN, oceanLand, ORBIT, ORBITAL, RASTRO, rastroWater, SHORE, SKYLINE, skylineWater, Terrain, Track, TRACKS, PIT, WILDS, newSample, shoulderDrop } from '../src/track.ts';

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
    if (def.bridge && Math.abs(j * t.ds - (def.bridge[0] + def.bridge[1]) / 2) < 110) continue;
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

test('O Infinito: um só cruzamento, com altura livre para passar embaixo da ponte', () => {
  const t = new Track(INFINITY), [a, b] = INFINITY.bridge!, near: number[] = [];
  let crossings = 0;
  for (let i = 0; i < t.n; i++) for (let j = i + 60; j < t.n; j++) {
    if (t.n - j + i < 60) continue;
    const p = i + 1, q = (j + 1) % t.n;
    const side = (u: number, v: number, w: number) => Math.sign((t.px[v] - t.px[u]) * (t.pz[w] - t.pz[u]) - (t.pz[v] - t.pz[u]) * (t.px[w] - t.px[u]));
    if (Math.hypot(t.px[i] - t.px[j], t.pz[i] - t.pz[j]) > 34) continue;
    // Onde os trechos se sobrepõem, o de cima tem de ser a ponte
    near.push(t.py[j] - t.py[i]);
    assert.ok(t.onBridge(j * t.ds) && !t.onBridge(i * t.ds), `sobreposição fora da ponte em s=${(j * t.ds).toFixed(0)}`);
    if (side(i, p, j) !== side(i, p, q) && side(j, q, i) !== side(j, q, p)) crossings++;
  }
  console.log(`altura livre ${Math.min(...near).toFixed(1)} m, ponte de ${b - a} m`);
  assert.equal(crossings, 1);
  assert.ok(Math.min(...near) > 9);
});

test('Ilha da Magia: a ponte é reta, fica alta sobre a baía, e só ela passa sobre a água', () => {
  const t = new Track(ISLAND), g = new Terrain(t), [a, b] = ISLAND.bridge!, p = newSample();
  let wet = 0;
  for (let s = 0; s < t.length; s += 4) {
    t.at(s, p);
    const ground = g.at(p.x, p.z);
    if (t.onBridge(s)) {
      assert.ok(Math.abs(t.k[t.index(s)]) < 1 / 400, `curva na ponte em s=${s}`);
      if (ground < 0) { wet += 4; assert.ok(p.y > 14, `ponte baixa em s=${s}`); }
    } else assert.ok(ground > 2 && islandWater(p.x, p.z) < 0, `pista na água em s=${s}`);
  }
  console.log(`ponte de ${b - a} m, ${wet} m sobre a água`);
  assert.ok(wet > 330);
});

test('Coração da Amazônia: muitas curvas e ladeiras, água só sob a ponte, e os trechos na ordem', () => {
  const t = new Track(JUNGLE), g = new Terrain(t), p = newSample();
  let bends = 0, hills = 0, turn = 0, rise = 0, wet = 0;
  for (let s = 0; s < t.length; s += 4) {
    const i = t.index(s), k = Math.abs(t.k[i]) > 1 / 120 ? Math.sign(t.k[i]) : 0, up = Math.abs(t.ty[i]) > 0.05 ? Math.sign(t.ty[i]) : rise;
    if (k && k !== turn) bends++;
    if (up !== rise) hills++;
    turn = k; rise = up;
    t.at(s, p);
    if (t.onBridge(s)) {
      assert.ok(Math.abs(t.k[i]) < 1 / 400, `curva na ponte em s=${s}`);
      if (g.at(p.x, p.z) < 0) wet += 4;
    } else assert.ok(g.at(p.x, p.z) > 2 && jungleWater(p.x, p.z) < -14, `pista na água em s=${s}`);
  }
  console.log(`${bends} curvas, ${hills} subidas e descidas, ${wet} m sobre a água`);
  assert.ok(bends >= 18 && hills >= 12 && wet > 30);
  let last = PIT.end + 100;
  for (const [a, b] of [WILDS.tunnel, WILDS.village, JUNGLE.bridge!, WILDS.mine, WILDS.burn]) { assert.ok(a > last && b > a); last = b; }
  assert.ok(last < t.length - 100);
});

test('Travessia Oceânica: em terra só na ilha; o resto é ponte sobre o mar, com o túnel bem abaixo da água', () => {
  const t = new Track(OCEAN), g = new Terrain(t), p = newSample(), [a, b] = OCEAN.tunnel!;
  let land = 0, deep = 0;
  for (let s = 0; s < t.length; s += 4) {
    t.at(s, p);
    if (!t.onBridge(s)) { land += 4; assert.ok(oceanLand(p.x, p.z) > 20 && g.at(p.x, p.z) > 2, `pista no mar em s=${s}`); continue; }
    if (s > a && s < b) { if (p.y < -11.8) deep += 4; assert.ok(p.y - g.at(p.x, p.z) > 3.2, `túnel enterrado em s=${s}`); }
    else assert.ok(p.y > 3.9, `ponte dentro da água em s=${s}`);
  }
  console.log(`${land} m na ilha, ${b - a} m de túnel, ${deep} m com paredes de vidro`);
  assert.ok(land < t.length * 0.2 && deep > 450);
  // Altura para o navio passar embaixo do vão estaiado
  assert.ok(t.at(921, p).y > 28 && Math.abs(t.k[t.index(921)]) < 1 / 400);
});

test('Noite do Terror: campo aberto em volta da pista, castelo no alto e trechos na ordem', () => {
  const t = new Track(HORROR), g = new Terrain(t), p = newSample();
  let last = PIT.end;
  for (const [a, b] of [DREAD.corn, DREAD.village, DREAD.wolves, DREAD.castle, DREAD.maize]) { assert.ok(a > last && b > a); last = b; }
  assert.ok(last < t.length - 100);
  let high = 0, near = Infinity;
  for (let s = 0; s < t.length; s += 10) {
    t.at(s, p);
    const h = Math.hypot(p.tx, p.tz);
    near = Math.min(near, Math.hypot(p.x - CASTLE.x, p.z - CASTLE.z));
    for (const x of [-60, -40, 40, 60]) high = Math.max(high, g.at(p.x - (p.tz / h) * x, p.z + (p.tx / h) * x) - p.y);
  }
  console.log(`terreno até ${high.toFixed(1)} m acima da pista, castelo a ${near.toFixed(0)} m`);
  assert.ok(high < 4 && near > CASTLE.r + 30);
  assert.ok(g.at(CASTLE.x, CASTLE.z) > 28);
});

test('Serra do Rio do Rastro: desce quase 100 m em zigue-zague, com os trechos na ordem, rio só sob a ponte e túnel subindo', () => {
  const t = new Track(RASTRO), g = new Terrain(t), p = newSample(), [from, to] = RASTRO.bridge!, [a, b] = RASTRO.tunnel!;
  let last = PIT.end;
  for (const [i, j] of [DESCENT.lookout, DESCENT.mist, DESCENT.falls, DESCENT.village, [from, to], [a, b]]) { assert.ok(i > last && j > i); last = j; }
  assert.ok(last < t.length - 100);
  const top = t.at(DESCENT.lookout[0], p).y, low = t.at(DESCENT.village[0], p).y;
  let rise = 0, turns = 0, was = 0;
  for (let s = 600; s < DESCENT.falls[0]; s += 2) {
    rise = Math.max(rise, t.at(s, p).ty);
    const k = t.k[t.index(s)], way = Math.abs(k) > 1 / 60 ? Math.sign(k) : 0;
    if (way && way !== was) { turns++; was = way; }
  }
  console.log(`desce ${(top - low).toFixed(0)} m, com ${turns} curvas fechadas para lados alternados`);
  assert.ok(top - low > 85 && rise < 0.002 && turns >= 4);
  for (let s = 0; s < t.length; s += 4) if (!t.onBridge(s)) assert.ok(rastroWater(t.at(s, p).x, p.z) < -12, `pista no rio em s=${s}`);
  t.at((from + to) / 2, p);
  assert.ok(rastroWater(p.x, p.z) > 5 && p.y - g.at(p.x, p.z) > 8, 'a ponte passa sobre o rio');
  assert.ok(t.at(b, p).y - t.at(a, newSample()).y > 15 && Math.abs(t.k[t.index((a + b) / 2)]) < 1 / 400);
});

test('Estação Orbital: trechos na ordem, anel inclinado para dentro, lombadas em reta, e o mergulho desce e volta a subir', () => {
  const t = new Track(ORBITAL), p = newSample(), { ring, glass, garden, solar, float, dive, lift } = ORBIT;
  let last = PIT.end;
  for (const [a, b] of [ring, glass, garden, solar, float]) { assert.ok(a > last && b > a); last = b; }
  assert.ok(dive[0] > float[0] && lift[0] > dive[1] && lift[1] < t.length);
  // Só o anel é inclinado, com o lado de dentro (esquerda) mais baixo
  for (let s = 0; s < t.length; s += 5) {
    const i = t.index(s), tilt = t.tiltAt(s);
    if (s > ring[0] + 40 && s < ring[1] - 40) assert.ok(t.k[i] < 0 && tilt > 0.15 && Math.abs(t.pull[i]) < Math.abs(t.k[i]) * 0.8);
    if (s < PIT.end || s > glass[0] + 20) assert.ok(tilt === 0 && t.pull[i] === t.k[i], `inclinação em s=${s}`);
  }
  for (const b of ORBITAL.bumps!) {
    assert.ok(b > float[0] && b < float[1] && t.bumpAt(b) > 0.5 && t.bumpAt(b + 8) === 0);
    for (let s = b - 30; s < b + 130; s += 5) assert.ok(Math.abs(t.k[t.index(s)]) < 1 / 400, `curva no voo em s=${s}`);
  }
  const top = t.at(float[0], p).y, low = t.at(dive[1] + 30, p).y, end = t.at(lift[1] + 60, p).y;
  console.log(`mergulho de ${(top - low).toFixed(0)} m, subida de ${(end - low).toFixed(0)} m`);
  assert.ok(top - low > 45 && end - low > 45);
});

test('Costa dos Arranha-Céus: trechos na ordem, orla no nível do mar, BR-101 alta e reta, e túnel em curva', () => {
  const t = new Track(SKYLINE), g = new Terrain(t), p = newSample(), { north, center, ramp, highway, woods, jetty } = SHORE, [a, b] = SKYLINE.tunnel!;
  let last = PIT.end;
  for (const [i, j] of [north, center, ramp, highway, [a, b], woods, jetty]) { assert.ok(i >= last && j > i); last = j; }
  assert.ok(last < t.length);
  let shore = Infinity;
  for (let s = 0; s < t.length; s += 4) { t.at(s, p); shore = Math.min(shore, -skylineWater(p.x, p.z)); }
  for (let s = highway[0] + 40; s < highway[1] - 100; s += 5) assert.ok(Math.abs(t.k[t.index(s)]) < 1 / 400, `curva na BR-101 em s=${s}`);
  const up = t.at(highway[0] + 40, p).y - t.at(center[0], p).y, turn = Math.abs(t.k[t.index((a + b) / 2)]);
  console.log(`mar a ${shore.toFixed(0)} m da pista, BR-101 ${up.toFixed(0)} m acima do centro, túnel com raio de ${(1 / turn).toFixed(0)} m`);
  assert.ok(shore > 25 && up > 18 && turn > 1 / 250);
  // A praia acompanha a avenida: areia perto, água mais longe
  for (let s = 0; s < 400; s += 20) {
    t.at(s, p);
    assert.ok(skylineWater(p.x + 120, p.z) > 0 && g.at(p.x + 120, p.z) < 0, `sem mar ao lado da avenida em s=${s}`);
  }
});
