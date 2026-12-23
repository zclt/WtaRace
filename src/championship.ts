// Campeonato: uma corrida em cada pista, na ordem do menu, com pontos somados. Não depende do navegador.
import { TRACKS, type TrackDef } from './track.ts';

/** Pontos do 1º ao 6º lugar em cada corrida. */
export const POINTS = [10, 6, 4, 3, 2, 1];

export interface Standing { name: string; /** Pontos em cada corrida já feita. */ races: number[]; total: number; }

export class Championship {
  /** Ordem de chegada (nomes) de cada corrida já feita. */
  readonly results: string[][];

  constructor(results: string[][] = []) { this.results = results; }

  get done(): boolean { return this.results.length >= TRACKS.length; }
  /** Número da próxima corrida, a partir de 1. */
  get round(): number { return Math.min(this.results.length + 1, TRACKS.length); }
  get track(): TrackDef { return TRACKS[this.round - 1]; }

  add(order: string[]): void { if (!this.done) this.results.push(order); }

  /** Mais pontos primeiro. Empate: mais vitórias, depois mais 2ºs lugares e assim por diante; por fim, a corrida mais recente. */
  standings(names: string[]): Standing[] {
    const places = (n: string) => this.results.map((r) => r.indexOf(n));
    const rows = names.map((name) => {
      const at = places(name), races = at.map((p) => POINTS[p]);
      return { name, at, races, total: races.reduce((a, b) => a + b, 0) };
    });
    rows.sort((a, b) => {
      if (a.total !== b.total) return b.total - a.total;
      for (let p = 0; p < POINTS.length; p++) {
        const d = b.at.filter((q) => q === p).length - a.at.filter((q) => q === p).length;
        if (d) return d;
      }
      return (a.at.at(-1) ?? 0) - (b.at.at(-1) ?? 0);
    });
    return rows.map(({ name, races, total }) => ({ name, races, total }));
  }

  save(): string { return JSON.stringify({ tracks: TRACKS.map((t) => t.id), results: this.results }); }

  /** Retoma um campeonato guardado, mesmo que o jogo tenha ganhado pistas no fim da lista; se não servir (outras pistas ou pilotos), começa um novo. */
  static load(text: string, names: string[]): Championship {
    try {
      const d = JSON.parse(text) as { tracks: string[]; results: string[][] };
      const same = (a: string[], b: string[]) => a.length === b.length && a.every((v) => b.includes(v)) && new Set(a).size === a.length;
      if (d.tracks.length > 0 && d.tracks.every((id, i) => id === TRACKS[i]?.id) && d.results.length < TRACKS.length && d.results.every((r) => same(r, names))) {
        return new Championship(d.results);
      }
    } catch { /* nada guardado */ }
    return new Championship();
  }
}
