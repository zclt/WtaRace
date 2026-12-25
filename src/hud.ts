// Painel da corrida e telas, em HTML. Só escreve quando o valor muda.
import { POINTS, type Championship } from './championship.ts';
import { LAPS, NITROS, type Car, type Race } from './sim.ts';
import { oneHand, touching } from './touch.ts';
import { TRACKS, type Track } from './track.ts';

const $ = (id: string) => document.getElementById(id)!;
export const clock = (t: number): string => {
  const c = Math.max(0, Math.floor(t * 100));
  return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
};
export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export class Hud {
  private last = new Map<string, string>();
  private readonly map = $('map') as HTMLCanvasElement;
  private readonly base = document.createElement('canvas');
  private msgUntil = 0;
  private sx = 1; private ox = 0; private oz = 0;
  private track!: Track;

  /** Troca o minimapa e os nomes para a pista escolhida. */
  setTrack(track: Track): void {
    this.track = track;
    $('trackName').textContent = track.def.name;
    $('trackNote').textContent = track.def.note ?? '';
    this.base.width = 0;
    const S = this.map.width, pad = 12;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < track.n; i++) {
      x0 = Math.min(x0, track.px[i]); x1 = Math.max(x1, track.px[i]);
      z0 = Math.min(z0, track.pz[i]); z1 = Math.max(z1, track.pz[i]);
    }
    this.sx = (S - pad * 2) / Math.max(x1 - x0, z1 - z0);
    this.ox = S / 2 - ((x0 + x1) / 2) * this.sx;
    this.oz = S / 2 - ((z0 + z1) / 2) * this.sx;
    this.base.width = this.base.height = S;
    const c = this.base.getContext('2d')!;
    c.lineJoin = 'round';
    for (const [w, color] of [[9, '#1c1e26'], [5, '#ffffff']] as const) {
      c.beginPath(); c.lineWidth = w; c.strokeStyle = color;
      for (let i = 0; i < track.n; i += 6) c.lineTo(track.px[i] * this.sx + this.ox, track.pz[i] * this.sx + this.oz);
      c.closePath(); c.stroke();
    }
    c.fillStyle = '#e8412f';
    c.fillRect(track.px[0] * this.sx + this.ox - 7, track.pz[0] * this.sx + this.oz - 1.5, 14, 3);
  }

  private set(id: string, v: string): void {
    if (this.last.get(id) === v) return;
    this.last.set(id, v);
    $(id).textContent = v;
  }

  private style(id: string, prop: string, v: string): void {
    if (this.last.get(id + prop) === v) return;
    this.last.set(id + prop, v);
    $(id).style.setProperty(prop, v);
  }

  show(id: string, on: boolean): void { $(id).hidden = !on; }

  message(text: string, seconds: number, now: number): void {
    this.set('msg', text);
    this.msgUntil = now + seconds;
  }

  /** Mensagem animada da chegada, letra por letra; 0 esconde. */
  finale(place: number): void {
    const box = $('finale'), text = ['Vitória!', '2º lugar!', '3º lugar!'][place - 1] ?? 'É, tá bom';
    box.hidden = !place;
    if (!place) return;
    this.set('msg', '');
    box.dataset.place = String(Math.min(4, place));
    box.setAttribute('aria-label', `${text} Você chegou em ${place}º`);
    let n = 0;
    box.children[0].replaceChildren(...text.split(' ').map((word) => {
      const w = document.createElement('span');
      for (const ch of word) {
        const i = document.createElement('i');
        i.textContent = ch;
        i.style.setProperty('--n', String(n++));
        w.append(i);
      }
      return w;
    }));
    box.children[1].textContent = ['Você venceu a corrida', 'Foi quase!', 'Você subiu ao pódio'][place - 1] ?? `Você chegou em ${place}º`;
  }

  update(race: Race, now: number): void {
    const p = race.player;
    if (now > this.msgUntil) this.set('msg', '');
    this.set('pos', `${race.position(p)}º`);
    this.set('lap', `${race.lap(p)}/${LAPS}`);
    this.set('time', clock(p.finish || race.time));
    this.set('best', p.bestLap ? clock(p.bestLap) : '--');
    this.set('speed', String(Math.round(p.v * 3.6)));
    this.set('gear', String(p.gear));
    this.set('auto', race.autoGear ? 'AUTO' : 'MANUAL');
    this.style('rpm', 'transform', `scaleX(${Math.min(1, race.rpm(p)).toFixed(2)})`);
    this.style('fuel', 'transform', `scaleX(${p.fuel.toFixed(2)})`);
    this.style('fuel', 'background', p.fuel < 0.25 ? '#ff4a36' : p.fuel < 0.5 ? '#f2c230' : '#46d07f');
    this.set('nitro', '▰'.repeat(p.nitros) + '▱'.repeat(NITROS - p.nitros));

    const s = this.track.wrap(p.dist), gate = this.track.gates.find((g) => g.to > s && g.to - s < 230);
    let hint = '';
    if (race.time > 0 && !p.finish) {
      if (p.refuel) hint = `Abastecendo ${Math.round(p.fuel * 100)}%  •  solte e ${!touching() ? 'aperte ↑' : oneHand() ? 'empurre para a frente' : 'aperte Acelerar'} para sair antes`;
      else if (p.fuel <= 0) hint = 'Sem combustível! Vá devagar até o BOX';
      else if (race.inPit(p) && !p.served && p.fuel < 0.95) hint = p.bay >= 0 ? 'O carro encosta sozinho na vaga livre' : 'Siga em frente até as vagas verdes';
      else if (p.fuel < 0.36) hint = `Combustível baixo: entre no BOX, à ${this.track.pitSide > 0 ? 'direita' : 'esquerda'}, antes da mureta`;
      else if (p.slip > 0.3 && p.lapsDone === 0) hint = { snow: 'Neve! Corrija o volante com calma', sand: 'Areia! Procure o asfalto livre', water: 'Poça! Segure o volante com calma', popcorn: 'Pipoca! Segure o volante com calma', wet: 'Asfalto molhado! Segure o volante com calma', ice: 'Gelo! Segure o volante com calma', gravel: 'Brita! Ela segura o carro: volte para o asfalto' }[p.floor];
      else if (p.haunt > 0) hint = 'Um fantasma atravessou o carro!';
      else if (p.lapsDone === 0 && this.track.def.ghosts && this.track.wrap(this.track.def.ghosts[0].s - this.track.wrap(p.dist)) < 220) hint = 'Fantasmas na pista! Desvie deles';
      else if (p.pop > 0) hint = 'Estourou um balão! O carro perdeu velocidade';
      else if (p.hit > 0) hint = 'Batida! Os dois carros perderam velocidade';
      else if (p.hop > 0) hint = 'Buraco! O carro perdeu velocidade';
      else if (p.lapsDone === 0 && gate) {
        const [a, b] = gate.lanes[0], way = gate.lanes.length > 1 ? 'por um dos lados' : a + b < -1 ? 'pela esquerda' : a + b > 1 ? 'pela direita' : 'pelo meio';
        hint = `${{ wall: 'Parede', rubble: 'Pedras', balloon: 'Balões', satellite: 'Pedaço de satélite', meteor: 'Meteoros', works: 'Obras' }[gate.kind]} na pista! Passe ${way}`;
      } else if (p.lapsDone === 0 && this.track.def.holes?.some((o) => o.s > s && o.s - s < 140)) hint = 'Buracos na pista! Desvie deles';
      else if (p.lapsDone === 0 && this.track.def.bumps?.some((b) => b > s - 40 && b - s < 170)) hint = 'Baixa gravidade! Alinhe o carro antes da lombada: no ar ele quase não vira';
      else if (!race.autoGear && race.rpm(p) > 0.97 && p.gear < 5) hint = `Suba a marcha (${touching() ? '+' : 'E'})`;
    }
    this.set('hint', hint);

    const c = this.map.getContext('2d')!;
    c.clearRect(0, 0, this.map.width, this.map.height);
    c.drawImage(this.base, 0, 0);
    for (const car of race.cars) {
      const i = this.track.index(car.dist);
      c.beginPath();
      c.arc(this.track.px[i] * this.sx + this.ox, this.track.pz[i] * this.sx + this.oz, car.isPlayer ? 6.5 : 5, 0, 7);
      c.fillStyle = hex(car.color); c.fill();
      c.lineWidth = 2; c.strokeStyle = car.isPlayer ? '#ffffff' : '#1c1e26'; c.stroke();
    }
  }

  results(order: Car[], player: Car, record: number, isRecord: boolean, points = false): void {
    this.last.delete('standings');
    this.show('resPts', points);
    this.standings(order, player, points);
    const place = order.indexOf(player) + 1;
    $('resTitle').textContent = place === 1 ? 'Você venceu!' : `Você chegou em ${place}º`;
    $('resRecord').textContent = isRecord ? `Novo recorde de volta em ${this.track.def.name}: ${clock(record)}` : `Recorde de volta em ${this.track.def.name}: ${clock(record)}`;
  }

  /** Tabela final; os rivais que ainda correm entram conforme chegam. */
  standings(order: Car[], player: Car, points = false): void {
    const key = order.map((c) => c.name + c.finish + c.bestLap).join();
    if (this.last.get('standings') === key) return;
    this.last.set('standings', key);
    const rows = order.map((c, i) => {
      const tr = document.createElement('tr');
      if (c === player) tr.className = 'me';
      for (const v of [`${i + 1}º`, c.name, c.finish ? clock(c.finish) : 'na pista', c.bestLap ? clock(c.bestLap) : '--', ...(points ? [`+${POINTS[i]}`] : [])]) {
        const td = document.createElement('td');
        td.textContent = v; tr.append(td);
      }
      (tr.children[1] as HTMLElement).style.borderLeft = `6px solid ${hex(c.color)}`;
      return tr;
    });
    $('resBody').replaceChildren(...rows);
  }

  /** Classificação do campeonato: uma coluna por pista e o total. */
  cup(id: string, champ: Championship, cars: Car[]): void {
    const line = (cell: 'td' | 'th', values: string[]) => {
      const tr = document.createElement('tr');
      for (const v of values) { const e = document.createElement(cell); e.textContent = v; tr.append(e); }
      return tr;
    };
    const head = line('th', ['', 'Piloto', ...TRACKS.map((t) => t.short ?? t.name.split(' ')[0]), 'Total']);
    if (!champ.done) head.children[champ.round + 1].className = 'next';
    $(id + 'Head').replaceChildren(head);
    $(id + 'Head').parentElement!.className = 'cup';
    $(id + 'Body').replaceChildren(...champ.standings(cars.map((c) => c.name)).map((s, i) => {
      const car = cars.find((c) => c.name === s.name)!;
      const tr = line('td', [champ.results.length ? `${i + 1}º` : '', s.name, ...TRACKS.map((_, r) => String(s.races[r] ?? '–')), String(s.total)]);
      if (car.isPlayer) tr.className = 'me';
      (tr.children[1] as HTMLElement).style.borderLeft = `6px solid ${hex(car.color)}`;
      return tr;
    }));
  }
}
