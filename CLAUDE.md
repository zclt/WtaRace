# WTA Race: guia para trabalhar no jogo

Corrida 3D no navegador, em Three.js, TypeScript e Vite, sem outras dependências nem arquivos de imagem, som ou modelo:
tudo é gerado por código. O `README.md` explica como jogar e o que há em cada arquivo; este guia explica como mudar o
jogo e, principalmente, como **criar uma pista nova**.

## Combinados

- Textos do jogo, comentários, commits, PRs e respostas em português do Brasil. Nomes no código em inglês.
- Quem cuida do projeto joga e aprova **antes** do commit. Depois: feature branch, push e PR para a `main`. O merge é
  sempre dessa pessoa. Nunca faça push direto na `main`: cada merge nela publica o site.
- O repositório é público: nada de dados pessoais, caminhos do computador ou links privados.
- Uma pista nova pede também a atualização do `README.md`.

## Comandos

- `npm run dev`: abre o jogo e recarrega a cada mudança. Se a porta 5173 já estiver em uso, use o servidor aberto e não o
  encerre.
- `npm run typecheck`, `npm test` e `npm run build`: precisam passar antes do PR. O GitHub roda os três na `main`.
- A suíte inteira demora em um PC modesto. Dá para dividi-la em três processos ao mesmo tempo (não mais que isso):

```sh
node --test --test-name-pattern="corrida completa" tests/race.test.ts
node --test --test-name-pattern="abastecem ao mesmo|mureta" tests/race.test.ts
node --test --test-skip-pattern="corrida completa|abastecem ao mesmo|mureta" tests/track.test.ts tests/race.test.ts tests/championship.test.ts tests/stick.test.ts
```

## Como o jogo é montado

- `src/track.ts` e `src/sim.ts` não dependem do navegador, por isso rodam nos testes. Não importe nada de tela neles.
- Cada carro vive em coordenadas da pista: `dist` ou `s` (metros desde a largada) e `x` (posição lateral, negativo à
  esquerda, positivo à direita, 0 no centro).
- No mundo, x aponta para o leste, y para cima e z para o sul. Unidades em metros e m/s.
- `TRACKS`, em `src/track.ts`, é a lista das pistas: menu, campeonato, tabela e testes gerais saem dela.
- Cada pista tem um `theme`, que escolhe a classe do cenário, a forma do terreno, a cor das telas e a luz dos carros.
- Só uma pista fica montada por vez; ao trocar, a anterior é descartada.

## Criar uma pista nova

Antes de começar, defina com quem pediu: lugar, hora do dia, clima, trechos marcantes e se há obstáculos. Se o pedido
não falar de obstáculos, trate monstros, bichos e afins como cenário e avise.

### 1. Traçado (`src/track.ts`)

1. Acrescente o novo nome ao tipo `theme` de `TrackDef`.
2. Crie a constante da pista e ponha-a **no fim** de `TRACKS`. Fora do fim, ela reinicia o campeonato que alguém deixou
   pela metade.

```ts
export const FARM: TrackDef = {
  id: 'fazenda', name: 'Vale da Fazenda', short: 'Fazenda', theme: 'farm',
  note: 'Uma ou duas frases para o menu: como é o lugar e o que exige cuidado.',
  // Largada, e depois cada esquina: x, altura, z, raio da curva
  points: streets([-390, 9, 190], [
    [-390, 12, -430, 105], [110, 14, -430, 100], [110, 10, 430, 105], [-390, 9, 430, 100],
  ]),
};
```

- `id` entra na chave do recorde salvo: não mude depois de publicado.
- `short` é o título da coluna na tabela do campeonato. Use uma palavra curta.
- `streets(largada, esquinas)` liga retas com curvas redondas. Raio 0 cria um ponto no meio da reta que só muda a altura.
- `ripple(pontos, alturas)` põe subidas e descidas por metro da volta, como na Amazônia e no Oceano.
- Um caso especial, como a Serra e o litoral, pode listar os pontos à mão.

Limites que os testes conferem em todas as pistas:

| O quê | Limite |
| --- | --- |
| Comprimento da volta | entre 2300 e 3400 m |
| Raio mínimo das curvas | mais de 26 m (as atuais têm de 39 m para cima) |
| Inclinação | menos de 12% (18% só na neve) |
| Distância entre trechos diferentes | mais de 50 m (as atuais têm mais de 90 m) |
| De 45 m antes da largada até 270 m depois | reta (raio acima de 150 m), por causa do grid e do box |
| Terreno | nunca acima do asfalto |

O terreno vai de x -602 a 420 e de z -616 a 616. Deixe espaço entre a pista e a borda, para o cenário.

Campos opcionais de `TrackDef`:

| Campo | Para que serve | Exemplo |
| --- | --- | --- |
| `surface` e `patches` | Manchas de neve, areia, água, pipoca ou asfalto molhado | Serra, Deserto, Off Road, Parque, Rastro, Arranha-Céus |
| `blocks` | Pedras, paredes e obras sólidas, com passagem | Terra Devastada, Arranha-Céus |
| `banks` | Curva inclinada, que segura o carro | Orbital |
| `bumps` | Lombadas de baixa gravidade: o carro flutua por até uns 140 m, só em reta | Orbital |
| `rocks` | Desmoronamento que fecha meia pista | Mina, Rastro |
| `gravel` | Brita fora do asfalto, de um lado, na saída das curvas | Rastro |
| `holes` | Buracos que tiram velocidade | Terra Devastada |
| `balloons` | Balões que estouram | Parque |
| `ghosts` | Vultos que atravessam a pista | Floresta |
| `tunnel`, `bridge` | Trecho em túnel ou em ponte, `[de, até]`. É só a marcação: o desenho é do cenário | Floresta, Infinito, Ilha, Oceano |
| `dark` | Trechos sem luminárias | Mina |
| `rivalPace` | Ritmo dos rivais só nesta pista (1 é o normal) | 0,97 a 0,98 em algumas |
| `pitSide` | Lado do box: 1 direita (padrão), -1 esquerda | só a Serra usa -1, e um teste garante isso |

Regras para o que atrapalha a corrida:

- A partir de 60 m depois do fim do box (`PIT.end`) e até 100 m antes da largada.
- Obstáculos sólidos e balões ficam em retas, com mais de 95 m entre um e outro, e sempre com passagem de mais de 3 m
  para o centro do carro (4 m nos balões).
- Mancha parcial usa `x: 4` ou `x: -4` com `w: 4.2`, o que deixa o outro lado livre. `x: 0, w: 11` cobre a pista toda.
- Os rivais já desviam de tudo o que está nesses campos. Um tipo novo de obstáculo precisa também de física e desvio em
  `src/sim.ts`, aviso em `src/hud.ts`, desenho no cenário e testes.
- Um piso novo entra em `SURFACES` e na lista de avisos de `src/hud.ts`.

Trechos temáticos (vila, mata, ponte) ficam em uma constante exportada, em metros, como `DREAD` e `WILDS`. O cenário e os
testes usam os mesmos números.

### 2. Terreno (`Terrain`, em `src/track.ts`)

Acrescente um `if` para o tema novo, junto dos outros. Sem ele, a pista herda os morros e o mar do litoral.

- `h` já é a altura da pista mais próxima, menos 1,9 m, e `d` é a distância até ela.
- Some relevo com `smooth(28, 110, d) * altura`: começar perto de 26 a 30 m mantém o chão abaixo do asfalto.
- Termine com `this.h[j * this.nx + i] = h; continue;`.
- Água, lagos e ilhas: função exportada que diz onde é molhado, como `islandWater`, usada pelo terreno, pelo cenário e
  pelo teste.

### 3. Cenário (`src/<tema>.ts`)

Uma classe que estende `World` (`src/world.ts`) ou, em pistas escuras com faróis, `Night` (`src/night.ts`). O exemplo
mais simples para copiar é `src/rain.ts`; de noite, `src/forest.ts` e `src/horror.ts`. Esqueleto mínimo:

```ts
// Cenário: em uma linha, o lugar, a hora e o clima.
import { Fog, Scene } from 'three';
import { Geo, mix } from './geo.ts';
import { PIT, Track } from './track.ts';
import { leafyTree, rng, World } from './world.ts';

const HORIZON = 0xcfe6f2, FOG_END = 480;

export class Farm extends World {
  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, [1, 0.98, 0.92]); // cor da névoa e tom da luz
    scene.fog = new Fog(HORIZON, 120, FOG_END);
    this.addSky(this.skyDome([[-0.2, HORIZON], [0.05, HORIZON], [0.4, 0x6fb6ea], [1.57, 0x2f86d0]]));
    const rnd = rng(11);
    this.buildHills(() => mix(0x6aa84f, 0x4f8f45, rnd()));
    this.buildRoad();
    this.buildScenery();
    this.buildStart();
  }

  /** Cores da faixa de fora e do acostamento. */
  protected sides(_idx: number, band: number): [number, number] {
    return band ? [0x6cba50, 0x72c056] : [0x5fac47, 0x66b24d];
  }

  override update(): void { this.hideFar(FOG_END); }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42);
    const tree = (g: Geo) => leafyTree(g, 5 + rnd() * 3, 4, 0x3f9d4b, 0x7a5636);
    for (let s = 0; s < t.length - 5; s += 12) for (const side of [-1, 1]) {
      // O box fica livre
      if (side === t.pitSide && s > PIT.start - 30 && s < PIT.end + 30) continue;
      this.put(s + rnd() * 5, side * (19 + rnd() * 6), tree);
    }
    this.cornerSigns();
    this.pitBoxes([0xfaf3e3, 0x5cc8c0]);
    this.flush();
  }
}
```

- `put(s, x, peça)` coloca uma peça ao lado da pista, virada para ela. Já descarta o que cairia sobre outro trecho, na
  água ou ao lado de uma ponte. Nada do que ela colocou aparece sem o `flush()`, que vem depois de todos os `put`.
- Dentro da peça, x é o lado, y é para cima e z aponta para a pista. Use `g.box`, `g.cone` e `g.blob`; comece um pouco
  abaixo de y 0 para a peça não flutuar em ladeira. `g.far` avisa que a peça está longe e pode ter menos detalhe.
- Já existem: `palmTree`, `leafyTree` e `pineTree` (`world.ts`), `Drift`, `RainFall` e `Storm` (`weather.ts`), `Fires`
  (`fire.ts`), `Rides` (`rides.ts`), estrelas e brilhos (`city.ts`), e `gantry` para os pórticos com letreiro.
- `edge` desenha muretas e pontes na malha do asfalto. Obstáculos e manchas (`buildPatches`) precisam ser desenhados pelo
  cenário nas mesmas posições que a física usa.
- Sorteios com `rng(semente)`, nunca `Math.random()`, para o cenário sair sempre igual.
- Sons: o cenário liga um aviso de `World` (`thunder`, `bang`, `chirp`, `howl`...) e o `src/main.ts` toca. Um som novo pede o
  aviso em `World`, a função em `src/audio.ts` e a linha em `src/main.ts`. `hiss` é o chiado de fundo.

### 4. Ligar a pista ao resto

| Arquivo | O que fazer | Se esquecer |
| --- | --- | --- |
| `src/main.ts` | Importar a classe e pôr em `stageFor` | O typecheck acusa |
| `src/style.css` | Cor em `[data-theme="..."] { --accent }` | **Nada avisa**: fica a cor padrão |
| `src/style.css` | Número de colunas em `#tracks` (`repeat(18, ...)`) | **Nada avisa**: sobra um cartão na segunda linha |
| `src/style.css` | Conferir se a tabela do campeonato ainda cabe (`table.cup`, `#stage:has(#cup...)`) | **Nada avisa** |
| `src/car.ts` | `TONE` e `SHADOW` de dia; `OWN` em pista escura; `SHADED` com trechos de sombra; `SPRAY` para o que as rodas levantam | **Nada avisa**: o carro fica com a luz errada |
| `tests/track.test.ts` | Um teste do que é próprio da pista: ordem dos trechos, água, altura da ponte | |
| `tests/race.test.ts` | Com manchas, incluir a pista no teste "manchas longe da largada e do box"; com obstáculos, um teste próprio | |
| `README.md` | Tabela de pistas, dicas e tabela de arquivos | |

Os testes gerais (corrida completa, box, traçado, campeonato) passam a valer para a pista nova sem mexer neles.

### 5. Conferir

1. Testes e typecheck. Em "corrida completa", todos precisam terminar, com menos de 30 s entre o primeiro e o último e
   menos de 3% do tempo fora da pista. Se os rivais ficarem fáceis ou difíceis só ali, ajuste `rivalPace`, não o `PACE`,
   que vale para todas.
2. No navegador, uma volta inteira, olhando emendas do chão, peças flutuando e o que aparece de repente na névoa. Em
   desenvolvimento, ou no `dist/index.html?teste`, `wta` existe no console: `wta.startRace()` e
   `wta.race.player.dist = 1200` levam direto a um trecho.
3. Menu e tabela do campeonato, no computador e em largura de celular.
4. FPS com a tecla F.

## Desempenho

O alvo é um PC fraco, com vídeo integrado: perto de 50 a 60 FPS.

- O que pesa é o número de desenhos, não o de triângulos. Cerca de 40 vai bem; 110 já derrubou para 25 a 45 FPS. Junte
  peças em uma malha só (`put` e `flush` fazem isso) e use `InstancedMesh` para o que se repete.
- Chame `hideFar` em todo `update` e termine a névoa antes de o cenário acabar.
- Áreas transparentes grandes custam caro, no cenário e nas telas.
- Material transparente com `DoubleSide` precisa de `forceSinglePass: true`, e o mesmo material não deve servir a `Mesh` e a
  `InstancedMesh`: nos dois casos o three.js refaz o programa a cada quadro.
- Luz é gravada nas cores dos vértices. Não use luzes, sombras nem `antialias` do Three.js.
- Não crie objetos dentro de `update`: reaproveite os que já existem.
- Para comparar FPS, meça as duas versões na mesma sessão, com a mesma resolução interna. A qualidade automática muda a
  resolução sozinha e esconde a diferença.

## Armadilhas

- O jogo desliga a conversão de cores (`ColorManagement.enabled = false`), mas isso acontece depois dos imports: uma `Color`
  criada no topo de um módulo sai errada. Use `setHex(cor, LinearSRGBColorSpace)`, como em `src/ocean.ts`.
- As faces de `Geo` só aparecem de um lado. O ponto `inside` diz qual é o lado de dentro; no céu, ele fica bem atrás da peça.
- TypeScript com `erasableSyntaxOnly`: sem `enum` nem propriedades declaradas no construtor. Importe com a extensão `.ts`.
