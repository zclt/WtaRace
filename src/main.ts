import { ColorManagement, InstancedMesh, LinearSRGBColorSpace, LineSegments, Material, Mesh, PerspectiveCamera, Points, Scene, Texture, WebGLRenderer } from 'three';
import { Championship } from './championship.ts';
import { Sound } from './audio.ts';
import { Fleet } from './car.ts';
import { Hud } from './hud.ts';
import { rivalList, trackCards, trackInfo } from './menu.ts';
import { HOP, Race } from './sim.ts';
import { City } from './city.ts';
import { Desert } from './desert.ts';
import { Dino } from './dino.ts';
import { Forest } from './forest.ts';
import { Horror } from './horror.ts';
import { Island } from './island.ts';
import { Jungle } from './jungle.ts';
import { Mine } from './mine.ts';
import { Ocean } from './ocean.ts';
import { Orbit } from './orbit.ts';
import { Park } from './park.ts';
import { Party } from './party.ts';
import { Rain } from './rain.ts';
import { Rastro } from './rastro.ts';
import { Ruins } from './ruins.ts';
import { Smoother } from './smooth.ts';
import { Skyline } from './skyline.ts';
import { Snow } from './snow.ts';
import { fullscreen, HANDHELD, Touch, touching } from './touch.ts';
import { newSample, shoulderDrop, Track, TRACKS, type TrackDef } from './track.ts';
import { West } from './west.ts';
import { Coast, type World } from './world.ts';
import './style.css';

// As cores já são finais: sem conversão por pixel, menos trabalho para o vídeo.
ColorManagement.enabled = false;

const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = LinearSRGBColorSpace;
const smoother = new Smoother(renderer);

const camera = new PerspectiveCamera(62, 1, 0.5, 700);
const hud = new Hud();
const party = new Party();
const sound = new Sound();

type Mode = 'menu' | 'race' | 'paused' | 'results' | 'champion';
let mode: Mode = 'menu';
let autoGear = true;

// ---------- Pistas: só uma fica montada, para não acumular memória ----------
interface Stage { track: Track; scene: Scene; world: World; fleet: Fleet; }
function stageFor(def: TrackDef): Stage {
  const track = new Track(def), scene = new Scene();
  const world = new { coast: Coast, city: City, snow: Snow, mine: Mine, desert: Desert, forest: Forest, rain: Rain, west: West, dino: Dino, ruins: Ruins, park: Park, island: Island, jungle: Jungle, ocean: Ocean, horror: Horror, rastro: Rastro, orbit: Orbit, skyline: Skyline }[def.theme](scene, track);
  return { track, scene, world, fleet: new Fleet(new Race(track).cars, def.theme, scene) };
}
/** Devolve a memória de vídeo da pista. As peças comuns aos carros voltam sozinhas no próximo desenho. */
function discard(old: Scene): void {
  old.traverse((o) => {
    if (!(o instanceof Mesh || o instanceof Points || o instanceof LineSegments)) return;
    o.geometry.dispose();
    if (o instanceof InstancedMesh) o.dispose();
    for (const m of [o.material].flat() as Material[]) {
      for (const v of Object.values(m)) if (v instanceof Texture) v.dispose();
      m.dispose();
    }
  });
}
const load = (key: string): string => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
const save = (key: string, v: string): void => { try { localStorage.setItem(key, v); } catch { /* sem armazenamento */ } };
let { track, scene, world, fleet } = stageFor(TRACKS.find((d) => d.id === load('wtarace.track')) ?? TRACKS[0]);
let race = new Race(track);
const names = race.cars.map((c) => c.name);

// ---------- Campeonato ----------
let cupMode = load('wtarace.mode') === 'cup';
let champ = Championship.load(load('wtarace.cup'), names);
const saveCup = () => save('wtarace.cup', champ.save());

// ---------- Qualidade adaptável: muda só a resolução interna. O nível 0 também desliga a suavização dos contornos ----------
const LEVELS = [0.5, 0.5, 0.6, 0.75, 0.9, 1];
let level = 2, ceiling = LEVELS.length - 1, floor = 0, slow = 0, patience = 4, frames = 0, spent = 0, good = 0, fps = 0, before = 0;
// Telas de celular têm pontos bem menores: ali a escala parte de até 2 pontos por pixel da página.
const DENSITY = HANDHELD ? Math.min(2, devicePixelRatio) : 1;
let viewW = 0, viewH = 0;
function resize(): void {
  const w = viewW = innerWidth, h = viewH = innerHeight, r = LEVELS[level] * DENSITY;
  const W = Math.max(1, Math.round(w * r)), H = Math.max(1, Math.round(h * r));
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  smoother.resize(W, H);
  smoother.on = level > 0;
  camera.aspect = w / Math.max(1, h);
  camera.fov = lens(62);
  camera.updateProjectionMatrix();
  if (mode === 'paused') smoother.render(scene, camera);
}
/** Com a tela em pé, abre o ângulo para a pista caber na largura. */
function lens(fov: number): number {
  return camera.aspect >= 1 ? fov : Math.min(88, 2 * Math.atan(Math.tan(fov * Math.PI / 360) / camera.aspect) * 180 / Math.PI);
}
function quality(dt: number): void {
  frames++; spent += dt;
  if (spent < 1.5) return;
  fps = frames / spent;
  frames = spent = 0;
  if (before) {
    // Se baixar a resolução não ajudou, o limite não é o vídeo: volta e fica.
    if (fps < before * (level ? 1.08 : 1.03)) { floor = ceiling = level = level + 1; resize(); }
    before = 0;
  } else if (fps < (level === 1 ? 48 : 45) && level > floor) { before = fps; ceiling = level = level - 1; good = 0; resize(); }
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
  hud.show('champion', m === 'champion');
  hud.show('touch', m === 'race');
  if (m !== 'race') touch.clear();
  const first = document.querySelector<HTMLElement>('.screen:not([hidden]) .primary');
  first?.focus({ preventScroll: touching() });
}
function newRace(demo: boolean): void {
  race = new Race(track, 1 + Math.floor(Math.random() * 1e6));
  race.demo = demo;
  race.autoGear = demo || autoGear;
  if (demo) race.time = -0.01;
  camX = race.player.x;
  finishedAt = 0;
  party.stop();
  hud.finale(0);
}
function startRace(): void {
  sound.start();
  fullscreen();
  newRace(false);
  hud.message(cupMode ? `Corrida ${champ.round} de ${TRACKS.length}` : 'Prepare-se!', 0.6, clockNow);
  setMode('race');
}
function toMenu(): void { newRace(true); showTrack(); setMode('menu'); }
/** Mostra o aviso, espera ele aparecer na tela e só então faz o trabalho pesado. */
let busy = false;
function loading(work: () => void): void {
  if (busy) return;
  busy = true;
  $('loading').hidden = false;
  requestAnimationFrame(() => setTimeout(() => {
    try { work(); } finally { busy = false; $('loading').hidden = true; last = performance.now(); }
  }));
}
/** Vai para a pista da vez do campeonato e larga. */
function startRound(): void {
  sound.start();
  fullscreen();
  if (champ.track === track.def) startRace();
  else loading(() => { setTrack(champ.track, false); startRace(); });
}
function newCup(): void { champ = new Championship(); saveCup(); startRound(); }
function setCupMode(on: boolean): void {
  cupMode = on;
  save('wtarace.mode', on ? 'cup' : 'single');
  if (!on) {
    const chosen = TRACKS.find((d) => d.id === load('wtarace.track')) ?? TRACKS[0];
    if (chosen !== track.def) { loading(() => { setTrack(chosen); setMode('menu'); }); return; }
  }
  showTrack();
}
const recordKey = () => (track.def.theme === 'coast' ? 'wtarace.lap' : 'wtarace.lap.' + track.def.id);
function showTrack(): void {
  hud.setTrack(track);
  trackInfo(track, Number(load(recordKey())) || 0);
  $('modeSingle').setAttribute('aria-pressed', String(!cupMode));
  $('modeCup').setAttribute('aria-pressed', String(cupMode));
  hud.show('tracks', !cupMode);
  hud.show('trackInfo', !cupMode);
  hud.show('cup', cupMode);
  hud.show('fresh', cupMode && champ.results.length > 0);
  $('play').textContent = !cupMode ? 'Correr' : champ.results.length ? `Continuar: corrida ${champ.round} de ${TRACKS.length}` : 'Começar campeonato';
  if (cupMode) {
    $('trackName').textContent = 'Campeonato';
    $('trackNote').textContent = '';
    $('trackNo').textContent = `Próxima corrida: ${champ.track.name}`;
    hud.cup('cup', champ, race.cars);
  }
  for (const d of TRACKS) $('track-' + d.id).setAttribute('aria-pressed', String(d === track.def));
  document.body.classList.toggle('cupmode', cupMode);
}
function setTrack(def: TrackDef, remember = true): void {
  if (def === track.def) return;
  discard(scene);
  ({ track, scene, world, fleet } = stageFor(def));
  if (remember) save('wtarace.track', def.id);
  // Pista nova, medição nova: a qualidade volta a se ajustar.
  ceiling = LEVELS.length - 1; patience = 4;
  floor = slow = frames = spent = good = before = 0;
  newRace(true);
  showTrack();
}
function setGearMode(auto: boolean): void {
  autoGear = auto;
  $('gearAuto').setAttribute('aria-pressed', String(auto));
  $('gearManual').setAttribute('aria-pressed', String(!auto));
  document.body.classList.toggle('manual', !auto);
}
$('play').onclick = () => (cupMode ? startRound() : startRace());
$('fresh').onclick = newCup;
$('modeSingle').onclick = () => setCupMode(false);
$('modeCup').onclick = () => setCupMode(true);
$('again').onclick = () => { if (!cupMode) startRace(); else if (champ.done) showChampion(); else startRound(); };
$('chAgain').onclick = newCup;
$('chMenu').onclick = toMenu;
$('restart').onclick = startRace;
$('resume').onclick = () => { sound.start(); fullscreen(); setMode('race'); };
$('quit').onclick = toMenu;
$('back').onclick = () => { if (cupMode && champ.done) showChampion(); else toMenu(); };
rivalList();
trackCards((d) => { if (d !== track.def) loading(() => { setTrack(d); setMode('menu'); $('track-' + d.id).focus(); }); });
$('gearAuto').onclick = () => setGearMode(true);
$('gearManual').onclick = () => setGearMode(false);
function setHands(one: boolean): void {
  $('touchStick').setAttribute('aria-pressed', String(one));
  $('touchButtons').setAttribute('aria-pressed', String(!one));
  document.body.classList.toggle('onehand', one);
}
// Só guarda o que a pessoa escolheu. A chave antiga, wtarace.touch, guardava também o padrão de antes: não vale como escolha.
const pickHands = (one: boolean) => { setHands(one); save('wtarace.hands', one ? 'one' : 'two'); };
$('touchStick').onclick = () => pickHands(true);
$('touchButtons').onclick = () => pickHands(false);
setHands(load('wtarace.hands') === 'one');

// ---------- Teclado e toque ----------
const keys = new Set<string>();
addEventListener('keydown', (e) => {
  const game = mode === 'race';
  if (game && /^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  press(e.code);
});
function press(code: string): void {
  const game = mode === 'race';
  if (code === 'KeyM') { sound.toggle(); $('mute').classList.toggle('off', sound.muted); }
  if (code === 'KeyF') $('fps').hidden = !$('fps').hidden;
  if (code === 'KeyP' || code === 'Escape') {
    if (game) setMode('paused');
    else if (mode === 'paused') setMode('race');
  }
  if (!game) return;
  if (code === 'Space') race.useNitro();
  if (code === 'KeyE') race.shift(1);
  if (code === 'KeyQ') race.shift(-1);
}
const touch = new Touch(press);
addEventListener('keyup', (e) => keys.delete(e.code));
function away(): void { keys.clear(); touch.clear(); if (mode === 'race' && !race.demo) setMode('paused'); }
addEventListener('blur', away);
// No celular, trocar de aplicativo ou sair da tela cheia (gesto de voltar) também pausa.
document.addEventListener('visibilitychange', () => { sound.sleep(document.hidden); if (document.hidden) away(); });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && touching()) away(); });
const down = (...k: string[]) => k.some((c) => keys.has(c) || touch.has(c));

function readKeys(): void {
  const c = race.controls;
  c.steer = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0) + touch.steer;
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
      case 'ghost': sound.tone(900, 0.7, 0, 'sine', 260); sound.tone(620, 0.7, 0.05, 'triangle', 180); break;
      case 'hole': sound.tone(95, 0.22, 0, 'square', 38); sound.tone(210, 0.08, 0.02, 'sawtooth', 90); break;
      case 'pop': sound.pop(); break;
      case 'jump': sound.tone(210, 1.1, 0, 'sine', 560); break;
      case 'land': sound.tone(150, 0.22, 0, 'sine', 55); break;
      case 'pitIn': sound.tune([523, 392]); break;
      case 'pitOut': sound.tune([392, 523, 784]); break;
      case 'shift': sound.tone(300, 0.05); break;
      case 'finish':
        finishedAt = race.time;
        celebrate(race.position(race.player));
        break;
    }
  }
  race.events.length = 0;
}

/** Chegada: fogos para o 1º, confete para o 2º, serpentina para o 3º e, para os demais, só a mensagem. */
function celebrate(place: number): void {
  hud.finale(place);
  party.start(place, scene, clockNow);
  if (place === 1) sound.tune([523, 659, 784, 1047, 784, 1047, 1319], 0.16);
  else if (place === 2) sound.tune([523, 659, 784, 1047], 0.16);
  else if (place === 3) sound.tune([523, 659, 784], 0.16);
  else [392, 370, 349].forEach((hz, i) => sound.tone(hz, i < 2 ? 0.3 : 0.9, i * 0.34, 'triangle', i < 2 ? hz : hz * 0.88));
}

function showResults(): void {
  const best = race.player.bestLap, key = recordKey();
  let record = Number(load(key)) || 0;
  const isRecord = !record || best < record;
  if (isRecord) {
    record = best;
    save(key, String(best));
  }
  if (cupMode) {
    // O resultado vale na hora: os rivais que faltam chegar são calculados à parte.
    const order = race.outcome(), me = order.find((c) => c.isPlayer)!;
    champ.add(order.map((c) => c.name));
    saveCup();
    hud.results(order, me, record, isRecord, true);
    hud.cup('resCup', champ, order);
    $('again').textContent = champ.done ? 'Ver o campeão' : `Próxima: ${champ.track.name}`;
  } else {
    hud.results(race.ranking(), race.player, record, isRecord);
    $('again').textContent = 'Correr de novo';
  }
  hud.show('resCup', cupMode);
  hud.show('back', !(cupMode && champ.done));
  setMode('results');
}
function showChampion(): void {
  const table = champ.standings(names), place = table.findIndex((s) => s.name === race.player.name) + 1;
  $('chTitle').textContent = place === 1 ? 'Você venceu o campeonato!' : `${table[0].name} venceu o campeonato`;
  $('chNote').textContent = place === 1 ? `${table[0].total} pontos em ${TRACKS.length} corridas.` : `Você terminou em ${place}º, com ${table[place - 1].total} pontos.`;
  hud.cup('ch', champ, race.cars);
  // Acabou: o menu já oferece um campeonato novo.
  champ = new Championship();
  saveCup();
  sound.tune(place === 1 ? [523, 659, 784, 1047, 784, 1047, 1319] : [523, 659, 784], 0.16);
  setMode('champion');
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
  // Na curva inclinada e no voo a câmera acompanha o carro, mas não de todo: assim os dois aparecem.
  const ta = track.tiltAt(track.wrap(p.dist - back)), tb = track.tiltAt(track.wrap(p.dist + 9)), fly = p.air * 0.6;
  camera.position.set(a.x - (a.tz / ha) * x, a.y + 3 + shoulderDrop(x) + x * ta + fly, a.z + (a.tx / ha) * x);
  camera.up.set((b.tz / hb) * tb * 0.75, 1, (-b.tx / hb) * tb * 0.75).normalize();
  // Nas serras e na Amazônia a câmera não acompanha toda a inclinação: a ladeira aparece mais.
  const level = track.def.theme === 'snow' || track.def.theme === 'jungle' || track.def.theme === 'rastro' ? (b.y - a.y) * 0.35 : 0;
  camera.lookAt(b.x - (b.tz / hb) * x, b.y + 1.1 - level + x * tb + fly, b.z + (b.tx / hb) * x);
  if (p.hop > 0) camera.position.y += 0.16 * Math.sin((HOP - p.hop) * 26) * (p.hop / HOP);
  const fov = lens(60 + p.v * 0.12 + (p.nitroT > 0 ? 7 : 0));
  if (Math.abs(fov - camera.fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
  world.sky.position.copy(camera.position);
  world.update(p.dist, clockNow, p.x, race.time);
  world.balloons?.(race.popped, race.time, clockNow);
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
  if (mode === 'race' && finishedAt && race.time > finishedAt + 5.5) showResults();

  fleet.update(race.cars, track, clockNow);
  if (world.shade) for (const [i, c] of race.cars.entries()) fleet.views[i].tint(world.shade(c.dist, c.x));
  follow(dt);
  party.update(clockNow, dt, camera);
  if (party.bang) { party.bang = false; sound.firework(); }
  if (world.thunder) { world.thunder = false; if (mode === 'race') sound.thunder(); }
  if (world.bang) { world.bang = false; if (mode === 'race') sound.firework(); }
  if (world.chirp) { world.chirp = false; if (mode === 'race') sound.bird(); }
  if (world.howl) { world.howl = false; if (mode === 'race') sound.howl(); }
  if (world.groan) { world.groan = false; if (mode === 'race') sound.groan(); }
  if (world.cry) { world.cry = false; if (mode === 'race') sound.gull(); }
  const p = race.player;
  const slide = Math.abs(p.steer) * Math.max(0, p.v - 35) * 0.0016;
  sound.drive(mode === 'race', race.time < 0 ? (race.controls.gas ? 0.6 : 0.1) : race.rpm(p), race.controls.gas, p.offroad && p.v > 3 ? 0.16 : Math.max(slide, world.hiss, p.slip * 0.2 * Math.min(1, p.v / 20)));
  hudTick(dt);
  smoother.render(scene, camera);
}
function hudTick(dt: number): void {
  if ((hudT += dt) < 0.125) return;
  hudT = 0;
  // Ao girar o celular, o aviso pode chegar antes do tamanho novo.
  if (innerWidth !== viewW || innerHeight !== viewH) resize();
  if (mode === 'race' || mode === 'paused') hud.update(race, clockNow);
  if (mode === 'results' && !cupMode) hud.standings(race.ranking(), race.player);
  if (!$('fps').hidden) {
    const i = renderer.info.render;
    $('fps').textContent = `${fps.toFixed(0)} FPS • ${canvas.width}x${canvas.height} • ${i.calls} desenhos • ${(i.triangles / 1000).toFixed(1)} mil triângulos`;
  }
}

toMenu();
$('loading').hidden = true;
requestAnimationFrame(frame);

// Apoio a testes no navegador (somente em desenvolvimento ou com ?teste).
if (import.meta.env.DEV || location.search.includes('teste')) {
  Object.assign(window, { wta: { get race() { return race; }, get mode() { return mode; }, get fps() { return fps; }, get champ() { return champ; }, get level() { return LEVELS[level]; }, get smooth() { return smoother.on; }, renderer, smoother, camera, startRace, get scene() { return scene; }, get track() { return track; } } });
}
