# WTA Race

Corrida 3D no navegador: 4 voltas contra 3 rivais do computador, em duas pistas: Costa do Coqueiral
(litoral, de dia) e Cidade Lua Cheia (cidade, à noite). A pista é escolhida no menu.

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

O tanque dura cerca de 3 voltas. O BOX fica à direita, logo depois da largada: entre na faixa
de entrada e o carro para sozinho na vaga verde.

## Desenvolver

- `npm run dev`: abre o jogo e recarrega a cada mudança
- `npm run build`: gera `dist/index.html`
- `npm test` e `npm run typecheck`: conferem as regras e os tipos

| Arquivo | Conteúdo |
| --- | --- |
| `src/track.ts` | Traçado das pistas e terreno |
| `src/sim.ts` | Física, marchas, nitro, combustível, rivais |
| `src/world.ts` | Cenário comum às pistas e o litoral |
| `src/city.ts` | Cenário da cidade à noite |
| `src/car.ts` | Modelo do carro |
| `src/hud.ts`, `src/audio.ts` | Painel e som |
| `src/main.ts` | Câmera, teclado, telas e qualidade automática |
