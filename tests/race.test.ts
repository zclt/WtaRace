import test from 'node:test';
import assert from 'node:assert/strict';
import { BAY_LEN, bayAt, BAYS, DESERT, FOREST, ghostAt, MINE, ORBITAL, PARK, PIT, PIT_WALL, RASTRO, RUINS, SHORE, SKYLINE, SNOW, Track, TRACKS, WEST } from '../src/track.ts';
import { LAPS, NITROS, Race, REFILL, RIVALS } from '../src/sim.ts';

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
  const serra = new Track(SNOW), patch = SNOW.patches!.find((p) => p.x === 0)!;
  const cross = (def: typeof SNOW, steer: number) => {
    const r = new Race(new Track(def)), p = r.player;
    r.cars.splice(0, RIVALS.length); r.update(4);
    p.dist = patch.from - 5; p.x = 0; p.v = 50; p.gear = 4; p.vx = 0; p.steer = 0;
    r.controls.gas = true; r.controls.steer = steer;
    let skid = 0, early = 0;
    for (let i = 0; i < 90; i++) { r.update(1 / 60); skid = Math.max(skid, Math.abs(p.skid)); if (i === 25) early = p.vx; }
    return { v: p.v, skid, early };
  };
  const dry = cross({ ...SNOW, patches: [] }, 0), wet = cross(SNOW, 0);
  console.log(`saída da mancha: ${(dry.v * 3.6).toFixed(0)} km/h no seco, ${(wet.v * 3.6).toFixed(0)} km/h na neve`);
  assert.ok(wet.v < dry.v - 5 && wet.skid > 0.05 && dry.skid === 0);
  assert.ok(cross(SNOW, -1).early > cross({ ...SNOW, patches: [] }, -1).early + 1, 'volante deveria responder menos');
  const r = new Race(serra); r.update(4);
  r.player.slip = 1; r.player.dist = 150; r.player.v = 30;
  for (let i = 0; i < 120; i++) r.update(1 / 60);
  assert.equal(r.player.slip, 0);
});

test('neve: longe da largada e do box, e manchas parciais deixam asfalto livre', () => {
  const serra = new Track(SNOW);
  for (const p of SNOW.patches!) {
    assert.ok(p.from > PIT.end + 30 && p.to < serra.length - 60);
    if (p.x) for (let s = p.from; s <= p.to; s++) assert.ok(!serra.patchAt(s, -Math.sign(p.x) * 2), `sem saída em s=${s}`);
  }
});

for (const def of TRACKS) test(def.name + ': a pessoa abastece no lado do box, e só nele', () => {
  const side = def.pitSide ?? 1;
  assert.equal(side, def === SNOW ? -1 : 1);
  for (const x of [11, -11]) {
    const r = new Race(new Track(def)), p = r.player;
    r.cars.splice(0, RIVALS.length); r.update(4);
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
    r.cars.splice(0, RIVALS.length); r.update(4);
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

const ruins = new Track(RUINS);
const alone = (dist: number, x: number, v: number) => {
  const r = new Race(ruins), p = r.player;
  r.cars.splice(0, RIVALS.length); r.update(4);
  Object.assign(p, { dist, x, v, gear: 4, vx: 0, steer: 0 });
  r.controls.gas = true; r.events.length = 0;
  return r;
};

test('terra devastada: obstáculos nas retas, longe da largada e do box, com espaço para desviar', () => {
  assert.ok(ruins.gates.length >= 8 && RUINS.holes!.length >= 10);
  for (const kind of ['wall', 'rubble']) assert.ok(ruins.gates.some((g) => g.kind === kind));
  let last = -Infinity;
  for (const g of ruins.gates) {
    assert.ok(g.from > PIT.end + 60 && g.to < ruins.length - 100);
    assert.ok(g.from - last > 95, `pouco tempo para trocar de lado em s=${g.from}`);
    last = g.to;
    // Largura livre para o centro do carro: pelo menos um carro e meio de folga
    assert.ok(g.lanes.length > 0 && g.lanes.every(([a, b]) => b - a > 3), `passagem estreita em s=${g.from}`);
    for (let s = g.from - 40; s < g.to + 5; s += 5) assert.ok(Math.abs(ruins.k[ruins.index(s)]) < 1 / 150, `obstáculo em curva, s=${s}`);
    for (const h of RUINS.holes!) assert.ok(h.s < g.from - 45 || h.s > g.to + 30, `buraco perto demais do obstáculo em s=${h.s}`);
  }
  for (const h of RUINS.holes!) {
    assert.ok(h.s > PIT.end + 60 && h.s < ruins.length - 100);
    assert.ok(Math.max(7 + h.x, 7 - h.x) - h.r - 0.7 > 3, `sem saída no buraco em s=${h.s}`);
  }
});

test('terra devastada: bater em qualquer obstáculo para o carro, que escorrega para uma passagem e segue', () => {
  for (const g of ruins.gates) for (let x = -6; x <= 6; x += 1.5) {
    const free = g.lanes.some(([a, b]) => x >= a && x <= b), r = alone(g.from - 25, x, 45), p = r.player;
    let slowest = 99, time = 0;
    while (p.dist < g.to + 8 && time < 15) {
      r.update(1 / 60); time += 1 / 60;
      if (free) p.x = x;
      slowest = Math.min(slowest, p.v);
      if (p.dist > g.from && p.dist < g.to) assert.ok(g.lanes.some(([a, b]) => p.x >= a - 0.01 && p.x <= b + 0.01) || Math.abs(p.x) > 7, `dentro do obstáculo em s=${g.from}, x=${p.x}`);
    }
    assert.ok(time < 7, `preso em s=${g.from}, x=${x}`);
    if (free) assert.ok(slowest > 40, `a passagem deveria estar livre em s=${g.from}, x=${x}`);
    else if (g.lanes.every(([a, b]) => x < a - 0.8 || x > b + 0.8)) assert.ok(slowest < 6, `deveria bater em s=${g.from}, x=${x}`);
  }
});

test('buraco: tira velocidade uma vez, sem parar o carro; ao lado não muda nada', () => {
  for (const h of RUINS.holes!) {
    const pass = (x: number) => { const r = alone(h.s - 8, x, 50); for (let i = 0; i < 30; i++) { r.player.x = x; r.update(1 / 60); } return { v: r.player.v, n: r.events.filter((e) => e === 'hole').length }; };
    const hit = pass(h.x), miss = pass(h.x + (h.x > 0 ? -1 : 1) * (h.r + 0.9));
    assert.equal(hit.n, 1); assert.equal(miss.n, 0);
    assert.ok(hit.v > 30 && hit.v < miss.v * 0.85);
  }
});

test('terra devastada: os rivais passam por todos os obstáculos sem bater e desviam da maioria dos buracos', () => {
  const r = new Race(ruins), was = r.cars.map(() => 0);
  r.demo = true;
  let hits = 0, holes = 0;
  run(r, () => {
    r.cars.forEach((c, i) => {
      const s = ruins.wrap(c.dist);
      if (ruins.gates.some((g) => s > g.from - 6 && s < g.to) && c.v < 15) hits++;
      if (c.hop > was[i]) holes++;
      was[i] = c.hop;
    });
    return r.cars.every((c) => c.finish > 0);
  });
  const total = r.cars.length * LAPS * RUINS.holes!.length;
  console.log(`${holes} buracos em ${total} passagens`);
  assert.equal(hits, 0);
  assert.ok(holes > 0 && holes < total * 0.35);
});

const crossing = (def: typeof SNOW, from: number, x: number, seconds = 1.6) => {
  const r = new Race(new Track(def)), p = r.player;
  r.cars.splice(0, RIVALS.length); r.update(4);
  Object.assign(p, { dist: from - 5, x, v: 60, gear: 5, vx: 0, steer: 0 });
  r.controls.gas = true;
  let skid = 0;
  for (let i = 0; i < seconds * 60; i++) { r.update(1 / 60); skid = Math.max(skid, Math.abs(p.skid)); }
  return { v: p.v, skid };
};

test('areia e poças: tiram velocidade; a poça faz deslizar mais que a areia', () => {
  const full = (def: typeof SNOW) => def.patches!.find((p) => p.x === 0)!.from;
  const sand = crossing(DESERT, full(DESERT), 0), water = crossing(WEST, full(WEST), 0, 0.8);
  const drySand = crossing({ ...DESERT, patches: [] }, full(DESERT), 0), dryWater = crossing({ ...WEST, patches: [] }, full(WEST), 0, 0.8);
  console.log(`areia ${(drySand.v * 3.6).toFixed(0)} → ${(sand.v * 3.6).toFixed(0)} km/h, poça ${(dryWater.v * 3.6).toFixed(0)} → ${(water.v * 3.6).toFixed(0)} km/h`);
  assert.ok(sand.v < drySand.v - 8 && water.v < dryWater.v - 4);
  assert.ok(water.skid > sand.skid * 1.5);
});

for (const def of [DESERT, WEST, PARK, RASTRO, ORBITAL, SKYLINE]) test(def.name + ': manchas longe da largada e do box, e as parciais deixam passagem', () => {
  const t = new Track(def);
  for (const p of def.patches!) {
    assert.ok(p.from > PIT.end + 60 && p.to < t.length - 100);
    if (p.x) for (let s = p.from; s <= p.to; s++) assert.ok(!t.patchAt(s, -Math.sign(p.x) * 2.2), `sem saída em s=${s}`);
  }
});

test('deserto: 3 areias de meia pista, 1 de pista toda e reta para a velocidade máxima', () => {
  assert.deepEqual([DESERT.patches!.filter((p) => p.x).length, DESERT.patches!.filter((p) => !p.x).length], [3, 1]);
  const r = new Race(new Track({ ...DESERT, patches: [] }));
  r.demo = true;
  let top = 0;
  run(r, () => { top = Math.max(top, r.player.v); return r.player.lapsDone >= 1; });
  console.log(`máxima na volta ${(top * 3.6).toFixed(0)} km/h`);
  assert.ok(top > 68);
});

test('fantasma: bater tira velocidade sem parar o carro; passar longe não muda nada', () => {
  const pass = (hit: boolean) => {
    const r = new Race(new Track(FOREST)), p = r.player, g = FOREST.ghosts![0];
    r.cars.splice(0, RIVALS.length); r.update(4);
    while (Math.abs(ghostAt(g, r.time).x) > 0.3) r.update(1 / 60);
    Object.assign(p, { dist: g.s - 3, x: hit ? 0 : 6.5, v: 50, gear: 4 });
    r.events.length = 0;
    r.update(0.15);
    return { v: p.v, event: r.events.includes('ghost') };
  };
  const a = pass(true), b = pass(false);
  console.log(`com fantasma ${(a.v * 3.6).toFixed(0)} km/h, sem ${(b.v * 3.6).toFixed(0)} km/h`);
  assert.ok(a.event && !b.event && a.v > 20 && a.v < b.v * 0.65);
});

test('floresta: fantasmas no meio da volta, longe do túnel, e os rivais desviam da maioria', () => {
  const t = new Track(FOREST), [a, b] = FOREST.tunnel!;
  for (const g of FOREST.ghosts!) assert.ok(g.s > t.length * 0.4 && g.s < t.length * 0.6 && (g.s < a - 100 || g.s > b + 100));
  const r = new Race(t);
  r.demo = true;
  let hits = 0;
  const was = r.cars.map(() => 0);
  run(r, () => { r.cars.forEach((c, i) => { if (c.haunt > was[i]) hits++; was[i] = c.haunt; }); return r.cars.every((c) => c.finish > 0); });
  console.log(`${hits} batidas em ${r.cars.length * LAPS * FOREST.ghosts!.length} passagens`);
  assert.ok(hits > 0 && hits < 30);
});

const park = new Track(PARK);

test('parque: balões nas retas, longe da largada, do box e da pipoca, com passagem larga', () => {
  const rows = park.gates.filter((g) => g.kind === 'balloon');
  assert.equal(new Set(PARK.balloons!.map((o) => o.s)).size, rows.length);
  assert.ok(rows.length >= 8);
  let last = -Infinity;
  for (const g of rows) {
    assert.ok(g.from > PIT.end + 60 && g.to < park.length - 100);
    assert.ok(g.from - last > 90, `fileiras muito próximas em s=${g.from}`);
    last = g.to;
    assert.ok(g.lanes.length > 0 && g.lanes.every(([a, b]) => b - a > 4), `passagem estreita em s=${g.from}`);
    for (let s = g.from - 20; s < g.to + 5; s += 5) assert.ok(Math.abs(park.k[park.index(s)]) < 1 / 110, `balão em curva, s=${s}`);
    for (const p of PARK.patches!) assert.ok(p.to < g.from - 45 || p.from > g.to + 45, `pipoca perto demais do balão em s=${g.from}`);
  }
});

test('balão: estoura uma vez, tira velocidade sem parar o carro, e volta depois', () => {
  const start = () => { const r = new Race(park); r.cars.splice(0, RIVALS.length); r.update(4); r.events.length = 0; r.controls.gas = true; return r; };
  const pass = (r: Race, s: number, x: number) => {
    Object.assign(r.player, { dist: s - 12, x, v: 50, gear: 4, vx: 0, steer: 0, pop: 0 });
    r.events.length = 0;
    for (let i = 0; i < 30; i++) { r.player.x = x; r.update(1 / 60); }
    return { v: r.player.v, n: r.events.filter((e) => e === 'pop').length };
  };
  for (const g of park.gates) for (const [a, b] of g.lanes) assert.equal(pass(start(), g.from + 1, (a + b) / 2).n, 0, `a passagem deveria estar livre em s=${g.from}`);
  for (const o of PARK.balloons!) {
    const r = start(), hit = pass(r, o.s, o.x), again = pass(r, o.s, o.x);
    assert.equal(hit.n, 1); assert.equal(again.n, 0);
    assert.ok(hit.v > 30 && hit.v < again.v * 0.85);
    r.player.dist = o.s + 60; r.player.v = 0; r.controls.gas = false;
    r.update(REFILL);
    r.controls.gas = true;
    assert.equal(pass(r, o.s, o.x).n, 1, 'deveria ter enchido de novo');
  }
  // Dois balões ao mesmo tempo contam como uma batida só
  const two = start(), v = pass(two, 495, -2.9);
  assert.equal(v.n, 2); assert.ok(v.v > 30);
});

test('pipoca: derrapa e tira velocidade', () => {
  const full = PARK.patches!.find((p) => p.x === 0)!.from, on = crossing(PARK, full, 0, 0.9), dry = crossing({ ...PARK, patches: [] }, full, 0, 0.9);
  console.log(`pipoca ${(dry.v * 3.6).toFixed(0)} → ${(on.v * 3.6).toFixed(0)} km/h`);
  assert.ok(on.v < dry.v - 4 && on.skid > 0.05 && dry.skid === 0);
});

test('parque: os rivais desviam da maioria dos balões, e o resultado antecipado não mexe nos da corrida', () => {
  const r = new Race(park), was = r.cars.map(() => 0);
  r.demo = true;
  let hits = 0;
  run(r, () => { r.cars.forEach((c, i) => { if (c.pop > was[i]) hits++; was[i] = c.pop; }); return r.cars.some((c) => c.finish > 0); });
  const before = JSON.stringify(r.popped);
  r.outcome();
  assert.equal(JSON.stringify(r.popped), before);
  const total = r.cars.length * LAPS * park.gates.length;
  console.log(`${hits} batidas em ${total} passagens`);
  assert.ok(hits > 0 && hits < total * 0.25);
});

test('rivais: 5, com nomes, cores e personalidades diferentes, e a pessoa larga em 6º', () => {
  const r = new Race(track);
  assert.equal(r.cars.length, 6);
  for (const key of ['name', 'color', 'label'] as const) assert.equal(new Set(RIVALS.map((s) => s[key])).size, 5);
  assert.equal(r.position(r.player), 6);
});

/** Dois carros sozinhos em uma reta: a pessoa e um rival. */
const pair = (gap: number, dx: number, v: number, vRival: number) => {
  const r = new Race(track), p = r.player, o = r.cars[0];
  r.cars.splice(1, RIVALS.length - 1); r.update(4);
  Object.assign(p, { dist: 400, x: 0, v, gear: 4, vx: 0, steer: 0 });
  Object.assign(o, { dist: 400 + gap, x: dx, v: vRival, gear: 4, vx: 0, steer: 0 });
  r.events.length = 0;
  r.update(1 / 60);
  return { r, p, o };
};

test('batida entre carros: os dois perdem velocidade; por trás, quem bate perde mais', () => {
  const far = pair(30, 5, 50, 50), side = pair(0, 1.7, 50, 50), rear = pair(4, 0, 55, 40), light = pair(4, 0, 42, 40);
  assert.ok(far.p.v > 49 && !far.r.events.includes('bump'));
  assert.ok(side.p.v < 46 && side.o.v < 46 && side.p.v > 35, `lado: ${side.p.v} e ${side.o.v}`);
  assert.ok(side.r.events.includes('bump'));
  assert.ok(rear.o.v < 39 && rear.p.v < rear.o.v && rear.p.v > 20, `trás: ${rear.p.v} e ${rear.o.v}`);
  assert.ok(light.p.v > rear.p.v, 'batida leve deveria tirar menos');
  const once = side.p.v;
  side.p.x = 0; side.o.x = 1.7; side.o.dist = side.p.dist; side.r.update(1 / 60);
  assert.ok(side.p.v > once * 0.95, 'o mesmo toque não pode tirar velocidade duas vezes');
});

test('personalidades: o agressivo bate mais que a técnica, e o estrategista guarda o nitro e abastece menos', () => {
  const near = (i: number) => {
    let hits = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const r = new Race(track, seed * 991), p = r.player, o = r.cars[i];
      r.cars.splice(0, RIVALS.length, o); r.update(4);
      Object.assign(p, { dist: 300, v: 50 }); Object.assign(o, { dist: 300, x: 3.5, v: 50, gear: 4 });
      let was = 0;
      for (let n = 0; n < 180; n++) { p.x = -0.5; p.v = o.v; p.dist = o.dist; r.update(1 / 60); if (p.hit > was) hits++; was = p.hit; }
    }
    return hits;
  };
  const clean = near(0), rough = near(1);
  console.log(`batidas lado a lado: técnica ${clean}, agressivo ${rough}`);
  assert.ok(clean <= 1 && rough >= 6);
  const r = new Race(track); r.demo = true;
  const stop = r.cars.map(() => 0), nando = 2;
  let early = 0;
  run(r, () => { r.cars.forEach((c, i) => { if (c.refuel) stop[i]++; }); if (r.cars[nando].lapsDone < 2) early = NITROS - r.cars[nando].nitros; return r.cars.every((c) => c.finish > 0); });
  assert.equal(early, 0);
  assert.ok(stop[nando] < stop[0] * 0.7, 'quem para na mesma volta e enche o tanque deveria demorar mais');
});

for (const def of TRACKS) test(def.name + ': os 6 carros abastecem ao mesmo tempo, cada um na sua vaga, e voltam à pista', () => {
  const t = new Track(def), side = t.pitSide;
  for (const seed of [7, 91]) {
    const r = new Race(t, seed), was = r.cars.map(() => ({ s: 0, x: 0 })), stops = r.cars.map(() => 0), fueling = r.cars.map(() => false);
    r.demo = true; r.update(4);
    r.cars.forEach((c, i) => Object.assign(c, { dist: t.length - 20 - i * 9, lapsDone: 0, x: i % 2 ? 3 : -3, v: 45, gear: 4, fuel: 0.2 }));
    let together = 0, limit = 0;
    while (r.cars.some((c) => c.dist < t.length + PIT.end + 20) && limit++ < 60 * 60) {
      r.update(1 / 60);
      together = Math.max(together, r.cars.filter((c) => c.refuel).length);
      r.cars.forEach((c, i) => {
        const s = t.wrap(c.dist), x = c.x * side;
        // A mureta nunca é atravessada
        if (s > PIT_WALL.from && s < PIT_WALL.to) {
          assert.ok(x <= PIT_WALL.l - 0.99 || x >= PIT_WALL.r + 0.99, `${c.name} dentro da mureta em s=${s}`);
          if (was[i].s > PIT_WALL.from && was[i].s < s) assert.equal(was[i].x > 8, x > 8, `${c.name} atravessou a mureta`);
        }
        if (c.refuel && !fueling[i]) { stops[i]++; assert.ok(Math.abs(s - bayAt(c.bay)) < 0.2 && Math.abs(x - PIT.bay) < 0.2, `fora da vaga: ${s} ${x}`); }
        fueling[i] = c.refuel; was[i] = { s, x };
      });
      if (r.cars.some((c) => c.bay >= 0)) for (const a of r.cars) for (const b of r.cars) if (a.bay >= 0 && b.bay >= 0 && a !== b) {
        assert.ok(a.bay !== b.bay);
        assert.ok(Math.abs(a.dist - b.dist) > 3.9 || Math.abs(a.x - b.x) > 1.6, `${a.name} por cima de ${b.name}: ${a.dist - b.dist} ${a.x - b.x}`);
      }
    }
    console.log(`todos fora do box em ${(limit / 60).toFixed(1)} s, até ${together} abastecendo juntos`);
    assert.ok(limit < 60 * 45, 'alguém ficou preso no box');
    assert.deepEqual(stops, [1, 1, 1, 1, 1, 1]);
    assert.equal(together, 6);
  }
});

test('box: as vagas ficam dentro da mureta e há uma para cada carro', () => {
  assert.equal(BAYS, RIVALS.length + 1);
  assert.ok(PIT_WALL.from > PIT.start + 15 && PIT_WALL.to < PIT.end - 15);
  assert.ok(bayAt(0) - BAY_LEN / 2 > PIT_WALL.from + 30 && bayAt(BAYS - 1) + BAY_LEN / 2 < PIT_WALL.to - 30);
});

for (const def of [TRACKS[0], SNOW]) test(def.name + ': a mureta segura o carro dos dois lados e quem bate na ponta segue', () => {
  const t = new Track(def), q = t.pitSide;
  const start = (dist: number, x: number, v: number, steer: number, fuel = 1) => {
    const r = new Race(t), p = r.player;
    r.cars.splice(0, RIVALS.length); r.update(4);
    Object.assign(p, { dist, x: x * q, v, gear: 4, vx: 0, steer: 0, fuel });
    r.controls.gas = true; r.controls.steer = steer * q;
    return r;
  };
  // Da pista, virando para o box o tempo todo: encosta, perde velocidade, mas não entra nem para
  const a = start(PIT_WALL.from + 5, 4, 50, 1);
  while (a.player.dist < PIT_WALL.to - 3) { a.update(1 / 60); assert.ok(a.player.x * q < PIT_WALL.l); assert.ok(a.player.v > 6); }
  assert.ok(!a.player.served);
  // Do box, virando para a pista: só sai no fim
  const b = start(PIT_WALL.from + 5, 11, 20, -1);
  while (b.player.dist < PIT_WALL.to - 3) { b.update(1 / 60); assert.ok(b.player.x * q > PIT_WALL.r); assert.ok(b.player.v > 6); }
  while (b.player.dist < PIT.end + 20 && b.time < 60) b.update(1 / 60);
  assert.ok(b.player.x * q < 7);
  // De frente na ponta
  for (const x of [7.4, 8, 8.35, 8.7, 9.3]) {
    const c = start(PIT_WALL.from - 25, x, 40, 0);
    const from = c.time;
    while (c.player.dist < PIT_WALL.from + 20 && c.time - from < 12) c.update(1 / 60);
    assert.ok(c.time - from < 10, `preso na ponta, x=${x}`);
  }
  // Entrar depois da ponta não dá; entrar pela ponta leva até a vaga, mesmo com o acelerador apertado
  const d = start(PIT.start, 9.9, 35, 0, 0.4);
  while (!d.player.refuel && d.time < 30) d.update(1 / 60);
  assert.ok(d.player.refuel && d.player.bay === BAYS - 1);
});

test('serra do rastro: pedras nas retas, longe da largada, do box e entre si, e os rivais desviam delas', () => {
  const t = new Track(RASTRO), r = new Race(t);
  let last = -Infinity, hits = 0;
  assert.equal(RASTRO.rocks!.length, 3);
  for (const k of RASTRO.rocks!) {
    assert.ok(k.from > PIT.end + 60 && k.to < t.length - 100 && k.from - last > 95);
    for (let s = k.from - 25; s < k.to + 5; s += 2) assert.ok(Math.abs(t.k[t.index(s)]) < 1 / 150, `curva junto das pedras em s=${s}`);
    last = k.to;
  }
  r.demo = true;
  run(r, () => {
    for (const c of r.cars) { const s = t.wrap(c.dist); if (c.v < 15 && RASTRO.rocks!.some((k) => s > k.from - 4 && s < k.to)) hits++; }
    return r.cars.every((c) => c.lapsDone >= 2);
  });
  assert.equal(hits, 0);
});

test('brita: só fora do asfalto, na saída das curvas, e segura mais o carro que a grama', () => {
  const t = new Track(RASTRO), bed = RASTRO.gravel![0], mid = (bed.from + bed.to) / 2;
  for (const b of RASTRO.gravel!) {
    assert.ok(b.from > PIT.end && b.to < t.length - 100);
    for (let s = b.from; s < b.to; s += 5) assert.equal(t.surfaceAt(s, b.side * 6), null);
    assert.equal(t.surfaceAt((b.from + b.to) / 2, b.side * 10), 'gravel');
    assert.equal(t.surfaceAt((b.from + b.to) / 2, -b.side * 10), null);
  }
  const slow = (gravel: boolean) => {
    const r = new Race(gravel ? t : new Track({ ...RASTRO, gravel: [] })), p = r.player;
    r.cars.splice(0, RIVALS.length); r.update(4);
    Object.assign(p, { dist: mid - 30, x: bed.side * 10, v: 40, gear: 4, vx: 0, steer: 0 });
    for (let i = 0; i < 45; i++) { r.update(1 / 60); p.x = bed.side * 10; }
    return p.v;
  };
  const [on, off] = [slow(true), slow(false)];
  console.log(`de 144 km/h: ${(on * 3.6).toFixed(0)} na brita, ${(off * 3.6).toFixed(0)} na grama`);
  assert.ok(on < off - 3 && on > 5);
});

test('estação: destroços nas retas, longe da largada, do box, do gelo e entre si, e os rivais desviam deles', () => {
  const t = new Track(ORBITAL), r = new Race(t);
  let last = -Infinity, hits = 0;
  assert.equal(t.gates.length, 4);
  for (const g of t.gates) {
    assert.ok(g.from > PIT.end + 60 && g.to < t.length - 100 && g.from - last > 95);
    assert.ok(g.lanes.length > 0 && g.lanes.every(([a, b]) => b - a > 3));
    for (let s = g.from - 40; s < g.to + 5; s += 2) assert.ok(Math.abs(t.k[t.index(s)]) < 1 / 150, `curva junto dos destroços em s=${s}`);
    for (const p of ORBITAL.patches!) assert.ok(p.to < g.from - 60 || p.from > g.to + 60, `gelo perto demais em s=${p.from}`);
    last = g.to;
  }
  r.demo = true;
  run(r, () => {
    for (const c of r.cars) { const s = t.wrap(c.dist); if (c.v < 15 && t.gates.some((g) => s > g.from - 4 && s < g.to)) hits++; }
    return r.cars.every((c) => c.lapsDone >= 2);
  });
  assert.equal(hits, 0);
});

test('baixa gravidade: rápido, o carro flutua, quase não vira e pousa antes dos meteoros; devagar, só passa por cima', () => {
  const t = new Track(ORBITAL), b = ORBITAL.bumps!.at(-1)!;
  const pass = (v: number, steer = 0, nitro = false) => {
    const r = new Race(t), p = r.player;
    r.cars.splice(0, RIVALS.length); r.update(4);
    Object.assign(p, { dist: b - 4, x: 0, v, gear: 5, vx: 0, steer: 0, nitroT: nitro ? 2.6 : 0 });
    r.controls.gas = true;
    r.controls.steer = steer;
    let high = 0, air = 0, end = 0, side = 0;
    for (let i = 0; i < 240; i++) { r.update(1 / 60); high = Math.max(high, p.air); if (p.air > 0) { air += 1 / 60; end = p.dist; side = Math.abs(p.x); } }
    return { high, air, end, side, events: r.events.filter((e) => e === 'jump' || e === 'land').join() };
  };
  const fast = pass(60), slow = pass(12), boost = pass(85, 0, true), turn = pass(60, 1);
  console.log(`a 216 km/h: ${fast.air.toFixed(1)} s no ar, até ${fast.high.toFixed(1)} m, por ${(fast.end - b).toFixed(0)} m; com nitro, ${(boost.end - b).toFixed(0)} m`);
  assert.ok(fast.air > 1.2 && fast.air < 2.2 && fast.high > 1.4 && fast.events === 'jump,land');
  assert.ok(slow.air === 0 && slow.events === '');
  assert.ok(boost.end < t.gates.find((g) => g.from > b)!.from - 10, 'o carro pousa em cima dos meteoros');
  assert.ok(turn.side > 1 && turn.side < 11 * fast.air * 0.6, `desvio no ar de ${turn.side} m`);
});

test('curva inclinada: segura o carro mais que a mesma curva plana; e o gelo derrapa', () => {
  const drift = (def: typeof SNOW) => {
    const r = new Race(new Track(def)), p = r.player;
    r.cars.splice(0, RIVALS.length); r.update(4);
    Object.assign(p, { dist: 450, x: 0, v: 65, gear: 5, vx: 0, steer: 0 });
    for (let i = 0; i < 45; i++) r.update(1 / 60);
    return p.x;
  };
  const banked = drift(ORBITAL), flat = drift({ ...ORBITAL, banks: [] });
  assert.ok(banked > 0 && banked < flat * 0.8, `${banked} e ${flat}`);
  const full = ORBITAL.patches!.find((p) => p.x === 0)!.from, ice = crossing(ORBITAL, full, 0, 0.8), dry = crossing({ ...ORBITAL, patches: [] }, full, 0, 0.8);
  assert.ok(ice.v < dry.v - 1.5 && ice.skid > 0.02 && dry.skid === 0);
});

test('arranha-céus: obras só no centro, nas retas, longe entre si e da areia, e os rivais desviam delas', () => {
  const t = new Track(SKYLINE), r = new Race(t);
  let last = -Infinity, hits = 0;
  assert.equal(t.gates.length, 3);
  for (const g of t.gates) {
    assert.ok(g.kind === 'works' && g.from > SHORE.center[0] && g.to < SHORE.center[1] && g.from - last > 95);
    assert.ok(g.lanes.length > 0 && g.lanes.every(([a, b]) => b - a > 3));
    for (let s = g.from - 25; s < g.to + 5; s += 2) assert.ok(Math.abs(t.k[t.index(s)]) < 1 / 150, `curva junto das obras em s=${s}`);
    for (const p of SKYLINE.patches!) assert.ok(p.to < g.from - 60 || p.from > g.to + 60, `areia perto demais em s=${p.from}`);
    last = g.to;
  }
  r.demo = true;
  run(r, () => {
    for (const c of r.cars) { const s = t.wrap(c.dist); if (c.v < 15 && t.gates.some((g) => s > g.from - 4 && s < g.to)) hits++; }
    return r.cars.every((c) => c.lapsDone >= 2);
  });
  assert.equal(hits, 0);
});
