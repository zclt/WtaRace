import test from 'node:test';
import assert from 'node:assert/strict';
import { Championship, POINTS } from '../src/championship.ts';
import { Race } from '../src/sim.ts';
import { Track, TRACKS } from '../src/track.ts';

const N = ['A', 'B', 'C', 'D', 'E', 'F'];

test('campeonato: passa por todas as pistas em ordem, soma pontos e termina', () => {
  const c = new Championship(), seen: string[] = [];
  while (!c.done) { seen.push(c.track.id); c.add(N); }
  assert.deepEqual(seen, TRACKS.map((t) => t.id));
  assert.deepEqual(c.standings(N).map((s) => s.total), POINTS.map((p) => p * TRACKS.length));
  c.add(N);
  assert.equal(c.results.length, TRACKS.length);
});

test('campeonato: empate decide por vitórias e depois pela corrida mais recente', () => {
  const wins = new Championship([['A', 'B', 'C', 'D', 'E', 'F'], ['C', 'B', 'D', 'E', 'A', 'F']]); // A e B empatam em 12, A tem uma vitória
  assert.deepEqual(wins.standings(N).map((s) => s.name + s.total), ['C14', 'A12', 'B12', 'D7', 'E5', 'F2']);
  const last = new Championship([['A', 'B', 'C', 'D', 'E', 'F'], ['B', 'A', 'D', 'C', 'F', 'E']]);
  assert.deepEqual(last.standings(N).map((s) => s.name), ['B', 'A', 'D', 'C', 'F', 'E']);
});

test('campeonato: guarda e retoma; dado estranho começa um novo', () => {
  const c = new Championship([['B', 'A', 'C', 'D', 'F', 'E']]);
  assert.deepEqual(Championship.load(c.save(), N).results, c.results);
  const older = JSON.stringify({ tracks: TRACKS.slice(0, 4).map((t) => t.id), results: c.results });
  assert.deepEqual(Championship.load(older, N).results, c.results, 'pistas novas no fim não apagam o campeonato em andamento');
  for (const bad of ['', '{', 'null', c.save().replace('"B"', '"Z"'), c.save().replace('"B"', '"A"'), c.save().replace(TRACKS[0].id, 'x')]) {
    assert.equal(Championship.load(bad, N).results.length, 0);
  }
});

test('campeonato: o resultado calculado na chegada é o mesmo da corrida que continua', () => {
  const r = new Race(new Track(TRACKS[0]));
  r.demo = true;
  while (!r.cars.some((c) => c.finish)) r.update(1 / 30);
  const before = JSON.stringify(r.cars), order = r.outcome();
  assert.equal(JSON.stringify(r.cars), before);
  assert.ok(order.every((c) => c.finish > 0));
  while (r.cars.some((c) => !c.finish)) r.update(1 / 30);
  assert.deepEqual(order.map((c) => c.name), r.ranking().map((c) => c.name));
});
