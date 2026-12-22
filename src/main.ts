import { ColorManagement, LinearSRGBColorSpace, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { Sound } from './audio.ts';
import { CarView } from './car.ts';
import { Hud } from './hud.ts';
import { Race } from './sim.ts';
import { City } from './city.ts';
import { Mine } from './mine.ts';
import { Snow } from './snow.ts';
import { newSample, shoulderDrop, Track, TRACKS, type TrackDef } from './track.ts';
import { Coast, type World } from './world.ts';
import './style.css';

// As cores já são finais: sem conversão por pixel, menos trabalho para o vídeo.
ColorManagement.enabled = false;

const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = LinearSRGBColorSpace;

const camera = new PerspectiveCamera(62, 1, 0.5, 700);
const hud = new Hud();
const sound = new Sound();

type Mode = 'menu' | 'race' | 'paused' | 'results';
let mode: Mode = 'menu';
let autoGear = true;

// ---------- Pistas: cada uma é montada na primeira vez que é escolhida ----------
interface Stage { track: Track; scene: Scene; world: World; views: CarView[]; }
const stages = new Map<string, Stage>();
function stageFor(def: TrackDef): Stage {
  let s = stages.get(def.id);
  if (!s) {
    const track = new Track(def), scene = new Scene();
    const world = new { coast: Coast, city: City, snow: Snow, mine: Mine }[def.theme](scene, track);
    const views = new Race(track).cars.map((c) => new CarView(c.color, def.theme));
    views.forEach((v) => scene.add(v.root));
    stages.set(def.id, (s = { track, scene, world, views }));
  }
  return s;
}
const load = (key: string): string => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
const save = (key: string, v: string): void => { try { localStorage.setItem(key, v); } catch { /* sem armazenamento */ } };
let { track, scene, world, views } = stageFor(TRACKS.find((d) => d.id === load('wtarace.track')) ?? TRACKS[0]);
let race = new Race(track);

// ---------- Qualidade adaptável: muda só a resolução interna ----------
const LEVELS = [0.5, 0.6, 0.75, 0.9, 1];
let level = 1, ceiling = LEVELS.length - 1, floor = 0, slow = 0, patience = 4, frames = 0, spent = 0, good = 0, fps = 0, before = 0;
function resize(): void {
  const w = innerWidth, h = innerHeight, r = LEVELS[level];
  renderer.setPixelRatio(1);
  renderer.setSize(Math.max(1, Math.round(w * r)), Math.max(1, Math.round(h * r)), false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
function quality(dt: number): void {
  frames++; spent += dt;
  if (spent < 1.5) return;
  fps = frames / spent;
  frames = spent = 0;
  if (before) {
    // Se baixar a resolução não ajudou, o limite não é o vídeo: volta e fica.
    if (fps < before * 1.08) { floor = ceiling = level = level + 1; resize(); }
    before = 0;
  } else if (fps < 45 && level > floor) { before = fps; ceiling = level = level - 1; good = 0; resize(); }
  else if (fps > 56 && level < ceiling) { if (++good >= 3) { good = 0; level++; resize(); } }
  else {
    good = 0;
    // Uma medição isolada pode enganar: se continuar lento, tenta baixar de novo, cada vez mais raro.
    if (fps < 45 && level > 0 && ++slow >= patience) { slow = 0; patience *= 2; floor = 0; }
  }
}
addEventListener('resize', resize);
resize();

// ---------- Telas ----------
const $ = (id: string) => document.getElementById(id)!;
function setMode(m: Mode): void {
  mode = m;
  hud.show('menu', m === 'menu');
  hud.show('hud', m === 'race' || m === 'paused');
  hud.show('pause', m === 'paused');
  hud.show('results', m === 'results');
  const first = document.querySelector<HTMLElement>('.screen:not([hidden]) .primary');
  first?.focus();
}
function newRace(demo: boolean): void {
  race = new Race(track);
  race.demo = demo;
  race.autoGear = demo || autoGear;
  if (demo) race.time = -0.01;
  camX = race.player.x;
  finishedAt = 0;
}
function startRace(): void {
  sound.start();
  newRace(false);
  hud.message('Prepare-se!', 0.6, clockNow);
  setMode('race');
}
function toMenu(): void { newRace(true); setMode('menu'); }
function showTrack(): void {
  hud.setTrack(track);
  for (const d of TRACKS) $('track-' + d.id).setAttribute('aria-pressed', String(d === track.def));
}
function setTrack(def: TrackDef): void {
  if (def === track.def) return;
  ({ track, scene, world, views } = stageFor(def));
  save('wtarace.track', def.id);
  // Pista nova, medição nova: a qualidade volta a se ajustar.
  ceiling = LEVELS.length - 1; patience = 4;
  floor = slow = frames = spent = good = before = 0;
  showTrack();
  newRace(true);
}
function setGearMode(auto: boolean): void {
  autoGear = auto;
  $('gearAuto').setAttribute('aria-pressed', String(auto));
  $('gearManual').setAttribute('aria-pressed', String(!auto));
}
$('play').onclick = startRace;
$('again').onclick = startRace;
$('restart').onclick = startRace;
$('resume').onclick = () => setMode('race');
$('quit').onclick = toMenu;
$('back').onclick = toMenu;
for (const d of TRACKS) $('track-' + d.id).onclick = () => setTrack(d);
$('gearAuto').onclick = () => setGearMode(true);
$('gearManual').onclick = () => setGearMode(false);

// ---------- Teclado ----------
const keys = new Set<string>();
addEventListener('keydown', (e) => {
  const game = mode === 'race';
  if (game && /^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyM') sound.toggle();
  if (e.code === 'KeyF') $('fps').hidden = !$('fps').hidden;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (game) setMode('paused');
    else if (mode === 'paused') setMode('race');
  }
  if (!game) return;
  if (e.code === 'Space') race.useNitro();
  if (e.code === 'KeyE') race.shift(1);
  if (e.code === 'KeyQ') race.shift(-1);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (mode === 'race' && !race.demo) setMode('paused'); });
const down = (...k: string[]) => k.some((c) => keys.has(c));

function readKeys(): void {
  const c = race.controls;
  c.steer = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0);
  c.gas = down('ArrowUp', 'KeyW');
  c.brake = down('ArrowDown', 'KeyS');
}

// ---------- Eventos da corrida ----------
let finishedAt = 0;
let clockNow = 0;
function handleEvents(): void {
  for (const e of race.events) {
    if (mode !== 'race') continue;
    switch (e) {
      case 'count': hud.message(String(Math.ceil(-race.time)), 1, clockNow); sound.tone(440, 0.25); break;
      case 'go': hud.message('VAI!', 1, clockNow); sound.tone(880, 0.6); break;
      case 'lap': hud.message(`Volta ${race.player.lapsDone + 1}`, 1.6, clockNow); sound.tune([660, 880]); break;
      case 'lastLap': hud.message('Última volta!', 2, clockNow); sound.tune([660, 880, 660, 880]); break;
      case 'nitro': sound.tone(180, 1.1, 0, 'sawtooth', 900); break;
      case 'bump': sound.tone(120, 0.18, 0, 'square', 50); break;
      case 'pitIn': sound.tune([523, 392]); break;
      case 'pitOut': sound.tune([392, 523, 784]); break;
      case 'shift': sound.tone(300, 0.05); break;
      case 'finish':
        finishedAt = race.time;
        hud.message('Chegada!', 3, clockNow);
        sound.tune(race.position(race.player) === 1 ? [523, 659, 784, 1047, 784, 1047] : [523, 494, 440, 392], 0.16);
        break;
    }
  }
  race.events.length = 0;
}

function showResults(): void {
  const best = race.player.bestLap, key = track.def.theme === 'coast' ? 'wtarace.lap' : 'wtarace.lap.' + track.def.id;
  let record = Number(load(key)) || 0;
  const isRecord = !record || best < record;
  if (isRecord) {
    record = best;
    save(key, String(best));
  }
  hud.results(race.ranking(), race.player, record, isRecord);
  setMode('results');
}

// ---------- Câmera ----------
const a = newSample(), b = newSample();
let camX = 0;
function follow(dt: number): void {
  const p = race.player;
  camX += (p.x - camX) * Math.min(1, dt * 7);
  const back = 7.2 + p.v * 0.018;
  track.at(p.dist - back, a);
  track.at(p.dist + 9, b);
  const ha = Math.hypot(a.tx, a.tz), hb = Math.hypot(b.tx, b.tz), x = camX * 0.92;
  camera.position.set(a.x - (a.tz / ha) * x, a.y + 3 + shoulderDrop(x), a.z + (a.tx / ha) * x);
  // Na serra a câmera não acompanha toda a inclinação: a ladeira aparece mais.
  const level = track.def.theme === 'snow' ? (b.y - a.y) * 0.35 : 0;
  camera.lookAt(b.x - (b.tz / hb) * x, b.y + 1.1 - level, b.z + (b.tx / hb) * x);
  const fov = 60 + p.v * 0.12 + (p.nitroT > 0 ? 7 : 0);
  if (Math.abs(fov - camera.fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
  world.sky.position.copy(camera.position);
  world.update(p.dist, clockNow, p.x);
}

// ---------- Laço principal ----------
let last = performance.now(), hudT = 0;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000, dt = Math.min(0.1, Math.max(0.001, real));
  last = now;
  if (real < 0.5) quality(real);
  if (mode === 'paused') { sound.drive(false, 0, false, 0); hudTick(dt); return; }

  clockNow += dt;
  readKeys();
  race.update(dt);
  handleEvents();
  if (mode === 'menu' && race.player.finish) newRace(true);
  if (mode === 'race' && finishedAt && race.time > finishedAt + 4) showResults();

  race.cars.forEach((c, i) => {
    views[i].update(c, track, clockNow);
    if (world.shade) views[i].tint(world.shade(c.dist, c.x));
  });
  follow(dt);
  const p = race.player;
  const slide = Math.abs(p.steer) * Math.max(0, p.v - 35) * 0.0016;
  sound.drive(mode === 'race', race.time < 0 ? (race.controls.gas ? 0.6 : 0.1) : race.rpm(p), race.controls.gas, p.offroad && p.v > 3 ? 0.16 : Math.max(slide, p.slip * 0.2 * Math.min(1, p.v / 20)));
  hudTick(dt);
  renderer.render(scene, camera);
}
function hudTick(dt: number): void {
  if ((hudT += dt) < 0.125) return;
  hudT = 0;
  if (mode === 'race' || mode === 'paused') hud.update(race, clockNow);
  if (mode === 'results') hud.standings(race.ranking(), race.player);
  if (!$('fps').hidden) {
    const i = renderer.info.render;
    $('fps').textContent = `${fps.toFixed(0)} FPS • ${canvas.width}x${canvas.height} • ${i.calls} desenhos • ${(i.triangles / 1000).toFixed(1)} mil triângulos`;
  }
}

showTrack();
toMenu();
$('loading').remove();
requestAnimationFrame(frame);

// Apoio a testes no navegador (somente em desenvolvimento ou com ?teste).
if (import.meta.env.DEV || location.search.includes('teste')) {
  Object.assign(window, { wta: { get race() { return race; }, get mode() { return mode; }, get fps() { return fps; }, get level() { return LEVELS[level]; }, renderer, camera, startRace, get scene() { return scene; }, get track() { return track; } } });
}
