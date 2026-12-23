// Menu principal: cartões das pistas e resumo da pista escolhida. Tudo parado, para não pesar sobre a cena 3D.
import { CatmullRomCurve3, Vector3 } from 'three';
import { clock, hex } from './hud.ts';
import { RIVALS } from './sim.ts';
import { TRACKS, type Track, type TrackDef } from './track.ts';

const $ = (id: string) => document.getElementById(id)!;
const SVG = 'http://www.w3.org/2000/svg';

/** Desenho do traçado, visto de cima, em um quadro de 100 x 100. */
function outline(def: TrackDef): string {
  const pts = new CatmullRomCurve3(def.points.map((p) => new Vector3(...p)), true, 'centripetal').getPoints(160);
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const k = 90 / Math.max(x1 - x0, z1 - z0);
  return 'M' + pts.map((p) => `${(50 + (p.x - (x0 + x1) / 2) * k).toFixed(1)} ${(50 + (p.z - (z0 + z1) / 2) * k).toFixed(1)}`).join('L') + 'Z';
}
const outlines = new Map(TRACKS.map((d) => [d, outline(d)]));

/** Cria um cartão por pista, na ordem do campeonato. */
export function trackCards(pick: (def: TrackDef) => void): void {
  $('tracks').replaceChildren(...TRACKS.map((def, i) => {
    const card = document.createElement('button');
    card.id = 'track-' + def.id;
    card.dataset.theme = def.theme;
    const svg = document.createElementNS(SVG, 'svg'), path = document.createElementNS(SVG, 'path');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', outlines.get(def)!);
    svg.append(path);
    const num = document.createElement('small'), name = document.createElement('span');
    num.textContent = String(i + 1);
    name.textContent = def.name;
    card.append(num, svg, name);
    card.onclick = () => pick(def);
    return card;
  }));
}

/** Os rivais, cada um com a cor do carro e a personalidade. */
export function rivalList(): void {
  $('rivals').replaceChildren('Rivais: ', ...RIVALS.map(({ name, label, color }) => {
    const e = document.createElement('span');
    e.textContent = `${name}, ${label}`;
    e.style.setProperty('--car', hex(color));
    return e;
  }));
}

/** Resumo da pista montada; a cor de destaque das telas acompanha a pista. */
export function trackInfo(track: Track, record: number): void {
  document.body.dataset.theme = track.def.theme;
  $('trackNo').textContent = `Pista ${TRACKS.indexOf(track.def) + 1} de ${TRACKS.length}`;
  $('trackPath').setAttribute('d', outlines.get(track.def)!);
  $('trackLength').textContent = `${(track.length / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
  $('trackRecord').textContent = record ? clock(record) : '--';
}
