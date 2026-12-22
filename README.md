# WTA Race

Corrida 3D no navegador: 4 voltas contra 3 rivais do computador, em quatro pistas: Costa do Coqueiral
(litoral, de dia), Cidade Lua Cheia (cidade, à noite), Serra da Aurora (montanhas geladas, ao amanhecer) e
Mina do Breu (mina abandonada, toda dentro da montanha). Há dois modos, escolhidos no menu:

- **Corrida**: uma corrida avulsa na pista que você escolher.
- **Campeonato**: uma corrida em cada pista, na ordem acima, valendo 10, 6, 4 e 2 pontos. A classificação aparece
  depois de cada corrida. No empate, vale quem tem mais vitórias, depois mais segundos lugares e assim por diante e,
  por fim, a corrida mais recente. O progresso fica guardado entre as corridas.

## Jogar

Abra `dist/index.html` com dois cliques. É um arquivo único, sem servidor nem internet.
Se a pasta `dist` não existir, rode `npm install` e `npm run build`.

| Tecla | Ação |
| --- | --- |
| ↑ ↓ ou W S | Acelerar e frear |
| ← → ou A D | Virar |
| Espaço | Nitro (3 por corrida) |
| E / Q | Subir / descer marcha (câmbio manual) |
| P ou Esc | Pausar |
| M | Som |
| F | Contador de FPS |

O tanque dura cerca de 3 voltas. O BOX fica logo depois da largada, à direita (na Serra da Aurora, à esquerda): entre na faixa
de entrada e o carro para sozinho na vaga verde.

Na Serra da Aurora há neve sobre o asfalto: nela o carro derrapa, freia menos e perde velocidade. Placas
laranja avisam antes. Das 11 manchas, 4 cobrem a pista toda; das outras 7 dá para desviar.

Na Mina do Breu, dois desmoronamentos fecham meia pista: o primeiro à esquerda, na reta da largada, e o segundo
à direita, em um trecho escuro. Placas laranja mostram o lado livre. Quem bate de frente para e escorrega para o
lado livre. Em cerca de 40% da volta não há luminárias, só os faróis.

## Desenvolver

- `npm run dev`: abre o jogo e recarrega a cada mudança
- `npm run build`: gera `dist/index.html`
- `npm test` e `npm run typecheck`: conferem as regras e os tipos

| Arquivo | Conteúdo |
| --- | --- |
| `src/track.ts` | Traçado das pistas e terreno |
| `src/sim.ts` | Física, marchas, nitro, combustível, rivais |
| `src/championship.ts` | Pontos e classificação do campeonato |
| `src/world.ts` | Cenário comum às pistas e o litoral |
| `src/city.ts` | Cenário da cidade à noite |
| `src/snow.ts` | Cenário das montanhas geladas |
| `src/mine.ts` | Cenário da mina, luminárias e faróis |
| `src/car.ts` | Modelo do carro |
| `src/hud.ts`, `src/audio.ts` | Painel e som |
| `src/main.ts` | Câmera, teclado, telas e qualidade automática |
