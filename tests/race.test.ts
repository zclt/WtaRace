import test from 'node:test';
import assert from 'node:assert/strict';
import { MINE, PIT, SNOW, Track, TRACKS } from '../src/track.ts';
import { LAPS, Race } from '../src/sim.ts';

const track = new Track();
const run = (r: Race, until: () => boolean, dt = 1 / 30, max = 600) => {
  while (!until() && r.time < max) r.update(dt);
};

for (const def of TRACKS) test(def.name + ': corrida completa: todos terminam, param no box e ficam na pista', () => {
  const r = new Race(new Track(def));
  r.demo = true;
  const stops = new Map<string, number>(), was = new Map<string, boolean>();
  let off = 0, n = 0;
  run(r, () => {
    for (const c of r.cars) {
      if (c.refuel && !was.get(c.name)) stops.set(c.name, (stops.get(c.name) ?? 0) + 1);
      was.set(c.name, c.refuel);
      n++; if (c.offroad) off++;
      assert.ok(Number.isFinite(c.v + c.x + c.dist));
      assert.ok(c.finish || c.fuel > 0, `${c.name} ficou sem combustível`);
    }
    return r.cars.every((c) => c.finish > 0);
  });
  for (const c of r.ranking()) console.log(c.name, c.finish.toFixed(1), 'melhor', c.bestLap.toFixed(1), 'paradas', stops.get(c.name), 'nitros', c.nitros);
  console.log(`fora da pista ${((off / n) * 100).toFixed(2)}%`);
  assert.ok(r.cars.every((c) => c.finish > 100 && c.lapsDone === LAPS && (stops.get(c.name) ?? 0) >= 1));
  assert.ok(off / n < 0.03);
  const f = r.cars.map((c) => c.finish);
  assert.ok(Math.max(...f) - Math.min(...f) < 30, 'corrida pouco disputada');
});

test('sem frear nem virar, a pessoa não vence', () => {
  const r = new Race(track);
  r.controls.gas = true;
  run(r, () => r.cars.some((c) => c.finish > 0));
  assert.equal(r.player.finish, 0);
});

test('sem combustível o carro ainda anda devagar', () => {
  const r = new Race(track);
  r.update(4); r.player.fuel = 0; r.player.v = 60; r.controls.gas = true;
  for (let i = 0; i < 600; i++) { r.player.x = 0; r.update(1 / 60); }
  assert.ok(r.player.v > 10 && r.player.v < 20, `v=${r.player.v}`);
});

test('câmbio manual: preso na 1ª não passa do limite; trocando, acelera', () => {
  const speed = (shift: boolean) => {
    const r = new Race(track);
    r.autoGear = false; r.controls.gas = true;
    while (r.time < 9) { r.update(1 / 60); r.player.x = 6; if (shift && r.rpm(r.player) > 0.95) r.shift(1); }
    return r.player.v;
  };
  const a = speed(false), b = speed(true);
  console.log(`1ª marcha ${(a * 3.6).toFixed(0)} km/h, trocando ${(b * 3.6).toFixed(0)} km/h`);
  assert.ok(a < 20 && b > 35);
});

test('nitro acelera, gasta uma carga e tem limite de 3', () => {
  const r = new Race(track);
  r.update(4);
  assert.ok(r.useNitro()); assert.equal(r.player.nitros, 2);
  assert.ok(!r.useNitro(), 'não acumula');
  r.player.nitros = 0; r.player.nitroT = 0;
  assert.ok(!r.useNitro());
});

test('resultado não depende muito do FPS', () => {
  const t = [1 / 60, 1 / 20].map((dt) => {
    const r = new Race(track); r.demo = true;
    run(r, () => r.player.lapsDone >= 1, dt);
    return r.player.bestLap;
  });
  console.log('1ª volta a 60 e 20 FPS', t.map((v) => v.toFixed(2)).join(' / '));
  assert.ok(Math.abs(t[0] - t[1]) < 2);
});

test('neve: tira velocidade, demora a obedecer ao volante e some no asfalto', () => {
  const serra = new Track(SNOW), patch = SNOW.snow!.find((p) => p.x === 0)!;
  const cross = (def: typeof SNOW, steer: number) => {
    const r = new Race(new Track(def)), p = r.player;
    r.cars.splice(0, 3); r.update(4);
    p.dist = patch.from - 5; p.x = 0; p.v = 50; p.gear = 4; p.vx = 0; p.steer = 0;
    r.controls.gas = true; r.controls.steer = steer;
    let skid = 0, early = 0;
    for (let i = 0; i < 90; i++) { r.update(1 / 60); skid = Math.max(skid, Math.abs(p.skid)); if (i === 25) early = p.vx; }
    return { v: p.v, skid, early };
  };
  const dry = cross({ ...SNOW, snow: [] }, 0), wet = cross(SNOW, 0);
  console.log(`saída da mancha: ${(dry.v * 3.6).toFixed(0)} km/h no seco, ${(wet.v * 3.6).toFixed(0)} km/h na neve`);
  assert.ok(wet.v < dry.v - 5 && wet.skid > 0.05 && dry.skid === 0);
  assert.ok(cross(SNOW, -1).early > cross({ ...SNOW, snow: [] }, -1).early + 1, 'volante deveria responder menos');
  const r = new Race(serra); r.update(4);
  r.player.slip = 1; r.player.dist = 150; r.player.v = 30;
  for (let i = 0; i < 120; i++) r.update(1 / 60);
  assert.equal(r.player.slip, 0);
});

test('neve: longe da largada e do box, e manchas parciais deixam asfalto livre', () => {
  const serra = new Track(SNOW);
  for (const p of SNOW.snow!) {
    assert.ok(p.from > PIT.end + 30 && p.to < serra.length - 60);
    if (p.x) for (let s = p.from; s <= p.to; s++) assert.ok(!serra.snowAt(s, -Math.sign(p.x) * 2), `sem saída em s=${s}`);
  }
});

for (const def of TRACKS) test(def.name + ': a pessoa abastece no lado do box, e só nele', () => {
  const side = def.pitSide ?? 1;
  assert.equal(side, def === SNOW ? -1 : 1);
  for (const x of [11, -11]) {
    const r = new Race(new Track(def)), p = r.player;
    r.cars.splice(0, 3); r.update(4);
    p.dist = PIT.start + 5; p.x = x; p.v = 15; p.fuel = 0.3; r.controls.gas = true;
    let stopped = false;
    for (let i = 0; i < 900; i++) { if (!p.refuel) p.x = x; r.update(1 / 60); stopped ||= p.refuel; }
    assert.equal(stopped, x * side > 0);
  }
});

const rockTrack = new Track(MINE);
for (const rock of MINE.rocks!) for (const x of [rock.side * 5, -rock.side * 3.8]) {
  const blocked = x * rock.side > 0;
  test(`pedras em ${rock.from} m: ${blocked ? 'param o carro, que escorrega para o lado livre e segue' : 'a metade livre passa sem perder velocidade'}`, () => {
    const r = new Race(rockTrack), p = r.player;
    r.cars.splice(0, 3); r.update(4);
    p.dist = rock.from - 30; p.x = x; p.v = 50; p.gear = 4; r.controls.gas = true;
    let slowest = 99, time = 0;
    while (p.dist < rock.to + 10 && time < 15) {
      const old = p.dist;
      r.update(1 / 60); time += 1 / 60;
      if (!blocked) p.x = x;
      slowest = Math.min(slowest, p.v);
      assert.ok(p.dist >= old - 0.01);
      if (p.dist > rock.from - 1 && p.dist < rock.to) assert.ok(p.x * rock.side < 0, `dentro da pedra, x=${p.x}`);
    }
    console.log(`passou em ${time.toFixed(1)} s, mínima ${(slowest * 3.6).toFixed(0)} km/h`);
    assert.ok(time < 6);
    assert.ok(blocked ? slowest < 6 : slowest > 45);
  });
}

test('pedras: os rivais desviam em todas as voltas', () => {
  const r = new Race(rockTrack);
  r.demo = true;
  let hits = 0;
  run(r, () => {
    for (const c of r.cars) for (const k of MINE.rocks!) {
      const s = rockTrack.wrap(c.dist);
      if (s > k.from - 4 && s < k.to && c.v < 15) hits++;
    }
    return r.cars.every((c) => c.finish > 0);
  });
  assert.equal(hits, 0);
});

test('mina: há trechos com e sem luminárias, e as pedras ficam longe da largada e do box', () => {
  const dark = MINE.dark!.reduce((a, [b, c]) => a + c - b, 0) / rockTrack.length;
  assert.ok(dark > 0.3 && dark < 0.6);
  assert.equal(MINE.rocks!.length, 2);
  for (const k of MINE.rocks!) assert.ok(k.from > PIT.end + 60 && k.to < rockTrack.length - 100);
});
