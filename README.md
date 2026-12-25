# WTA Race

Corrida 3D no navegador: 4 voltas contra 5 rivais do computador, em dezoito pistas. Jogue em
https://zclt.github.io/WtaRace/, no computador ou no celular.

| # | Pista | Lugar | O que exige cuidado |
| --- | --- | --- | --- |
| 1 | Costa do Coqueiral | Litoral, de dia | |
| 2 | Cidade Lua Cheia | Cidade, à noite | |
| 3 | Serra da Aurora | Montanhas geladas, ao amanhecer | Neve na pista |
| 4 | Mina do Breu | Mina abandonada, toda dentro da montanha | Desmoronamentos e trechos escuros |
| 5 | Deserto Escaldante | Dunas e pirâmides | Areia na pista |
| 6 | Floresta Assustadora | Noite sem lua | Fantasmas que atravessam a pista |
| 7 | O Infinito | Um 8 com ponte, na chuva | |
| 8 | Off Road | Estrada de terra no Velho Oeste | Poças |
| 9 | Vale dos Dinossauros | Sequoias gigantes na neblina, com meteoros no céu | Névoa nos bosques |
| 10 | Terra Devastada | Cidade em ruínas, ao pôr do sol | Pedras, paredes e buracos |
| 11 | Parque das Luzes | Parque de diversões à noite, com fogos de artifício | Balões e pipoca |
| 12 | Ilha da Magia | Florianópolis no fim da tarde: Beira-Mar Norte, ponte Hercílio Luz e SC-403 | |
| 13 | Coração da Amazônia | Floresta fechada, de dia, com túnel de árvores, terra indígena, garimpo e queimada | Fumaça da queimada |
| 14 | Travessia Oceânica | Ponte contínua em alto-mar, em dia de sol, com um túnel submerso de vidro | |
| 15 | Noite do Terror | Campo aberto e milharais sob a lua vermelha, com zumbis, lobisomens e vampiros | |
| 16 | Serra do Rio do Rastro | Serra catarinense no fim da tarde: mirante, descida em zigue-zague, cachoeiras, vila e túnel | Pedras, neblina, asfalto molhado e brita |
| 17 | Estação Orbital | Pista suspensa na borda do espaço, com a Terra embaixo e o sol nascendo | Destroços, meteoros, gelo e lombadas de baixa gravidade |
| 18 | Costa dos Arranha-Céus | Metrópole à beira-mar em tarde de sol, inspirada em Balneário Camboriú, com um trecho da BR-101 | Areia na orla e obras no centro |

Há dois modos, escolhidos no menu:

- **Corrida**: uma corrida avulsa na pista que você escolher.
- **Campeonato**: uma corrida em cada pista, na ordem acima, valendo 10, 6, 4, 3, 2 e 1 ponto. A classificação aparece
  depois de cada corrida. No empate, vale quem tem mais vitórias, depois mais segundos lugares e assim por diante e,
  por fim, a corrida mais recente. O progresso fica guardado entre as corridas.

Na chegada, o 1º lugar ganha fogos de artifício, o 2º, confete e o 3º, serpentina. Do 4º em diante, só um "É, tá bom".

## Jogar

No navegador, abra https://zclt.github.io/WtaRace/. Para jogar sem internet, abra `dist/index.html` com dois cliques: é um
arquivo único, sem servidor. Se a pasta `dist` não existir, rode `npm install` e `npm run build`.

| Tecla | Ação |
| --- | --- |
| ↑ ↓ ou W S | Acelerar e frear |
| ← → ou A D | Virar |
| Espaço | Nitro (3 por corrida) |
| E / Q | Subir / descer marcha (câmbio manual) |
| P ou Esc | Pausar |
| M | Som |
| F | Contador de FPS |

### No celular

Abra https://zclt.github.io/WtaRace/ no navegador do celular. No menu, a opção Toque escolhe os controles:

- **Duas mãos** (padrão): botões de virar à esquerda e de acelerar, frear e nitro à direita.
- **Uma mão**: um direcional circular no canto direito. Para a frente acelera, para trás freia, para os lados
  vira, e as direções se combinam. Quanto mais para o lado, mais o carro vira. O nitro e as marchas ficam ao lado dele,
  ao alcance do mesmo polegar.

Som e pausa ficam no alto. Funciona em pé, mas é melhor com o celular deitado. No Android a corrida abre em tela cheia. No iPhone, para jogar em tela cheia, use Compartilhar > Adicionar à Tela de Início.
Trocar de aplicativo pausa a corrida.

### Rivais

| Piloto | Personalidade | Como corre |
| --- | --- | --- |
| Bia Maré | Técnica | A mais rápida nas curvas, não erra e evita contato |
| Téo Caju | Agressivo | Motor forte; joga o carro em cima de quem está ao lado |
| Nando Brisa | Estrategista | Guarda o nitro para o fim e só abastece o que falta |
| Rita Trovão | Arrojada | A mais veloz nas retas, gasta o nitro cedo e erra mais |
| Caio Muralha | Defensivo | Fecha a porta para quem vem atrás |

Quando dois carros batem, os dois perdem velocidade e o nitro que estiver aceso. Na batida por trás, quem bate perde mais.
Quem fica para trás da pessoa aperta o ritmo, e quem abre muita vantagem alivia um pouco.
A dificuldade geral é o `PACE`, e o jeito de cada um está em `RIVALS`, os dois em `src/sim.ts`.

### Dicas

O tanque dura cerca de 3 voltas. O BOX fica logo depois da largada, à direita (na Serra da Aurora, à esquerda): uma
mureta separa o box da pista, então só se entra e sai pelas pontas. Entre antes da mureta: perto das vagas verdes o carro
encosta sozinho em uma livre, abastece e volta para a faixa de saída. Há 6 vagas, uma para cada carro.

Na Serra da Aurora há neve sobre o asfalto: nela o carro derrapa, freia menos e perde velocidade. Placas
laranja avisam antes. Das 11 manchas, 4 cobrem a pista toda; das outras 7 dá para desviar.

Na Mina do Breu, dois desmoronamentos fecham meia pista: o primeiro à esquerda, na reta da largada, e o segundo
à direita, em um trecho escuro. Placas laranja mostram o lado livre. Quem bate de frente para e escorrega para o
lado livre. Em cerca de 40% da volta não há luminárias, só os faróis.

No Deserto Escaldante, a areia segura o carro: 3 trechos cobrem meia pista e 1 cobre a pista toda.

Na Floresta Assustadora, fantasmas atravessam a pista no meio da volta. Quem bate em um deles perde quase metade
da velocidade. Mais adiante há um túnel.

O Infinito cruza sobre si mesmo: a primeira passagem vai por baixo da ponte, a segunda por cima. A chuva é só
visual, o carro se comporta como no seco.

No Off Road, dois trechos têm três poças cada. Nelas o carro desliza e perde velocidade.

No Vale dos Dinossauros, a névoa fecha dentro dos dois bosques de sequoias: as placas mostram as curvas. Os dinossauros
ficam na paisagem e não atrapalham a corrida.

Na Terra Devastada, pedras e paredes caídas fecham parte da pista em 10 pontos, sempre nas retas e com passagem livre.
Placas laranja com setas mostram por onde passar. Quem bate de frente para e escorrega para o lado livre. Há também
14 buracos no asfalto: cada um tira cerca de um quarto da velocidade.

No Parque das Luzes, 11 fileiras de balões ocupam parte da pista, sempre com passagem livre. Quem bate estoura o balão e
perde quase um terço da velocidade; ele enche de novo em 9 segundos. Em 8 trechos há pipoca, que faz derrapar: 6 cobrem
meia pista e 2 cobrem a pista toda. Os palhaços ficam fora da pista, acenando.

A Ilha da Magia é inspirada em Florianópolis e não tem obstáculos. As distâncias foram encurtadas para caber em uma
volta; a pista ao lado, com carros no sentido contrário, é só paisagem.

O Coração da Amazônia tem 20 curvas e muitas subidas e descidas, sem obstáculos. A volta passa pela mata fechada, por um
túnel de árvores, por uma aldeia à beira do lago, por uma ponte de madeira, pelo garimpo e pela queimada, onde a fumaça
encurta a visão. A aldeia não representa um povo específico.

A Travessia Oceânica não tem obstáculos. Só a largada e o box ficam em terra, em uma ilha pequena; o resto da volta é
ponte, com um vão estaiado por onde passa um navio de carga, e um túnel de 1 km que desce a 18 m de profundidade. Mais da
metade dele tem paredes de vidro, com baleias, tubarões, raias e cardumes em volta.

A Noite do Terror não tem obstáculos: zumbis, lobisomens e vampiros são só cenário. Pórticos com letreiro anunciam o
milharal, a vila dos mortos, a planície dos lobisomens e a estrada do castelo.

A Serra do Rio do Rastro começa nos campos do alto, com araucárias e torres eólicas, desce quase 100 m em curvas de ida e
volta e sobe de novo por um túnel. Em 3 pontos, sempre em reta, pedras fecham meia pista: esquerda, esquerda e direita.
Placas laranja mostram o lado livre. No meio da descida a neblina encurta a visão. Perto das cachoeiras o asfalto molhado
faz derrapar: 2 manchas cobrem meia pista e 1 cobre a pista toda. Na saída das curvas mais fechadas há brita, que segura
o carro. A pista é inspirada na serra de verdade, com as distâncias encurtadas; os quatis ficam só na beira da estrada.

A Estação Orbital sai da doca, dá a volta no núcleo por um anel inclinado, que segura o carro na curva, e passa por um
túnel de vidro, uma estufa e um campo de painéis solares. Na baixa gravidade, 3 lombadas fazem o carro flutuar por mais de
1 segundo: no ar ele não acelera nem freia, a não ser com nitro, e quase não vira, então alinhe antes. Depois vêm o
mergulho até as nuvens, com aurora, e a subida ao lado do elevador espacial. Em 4 pontos, sempre em reta, pedaços de
satélite e meteoros fecham meia pista: esquerda, direita, direita e esquerda. Das 4 placas de gelo, 3 cobrem meia pista e
1 cobre a pista toda. A estação gira devagar durante a volta, por isso a Terra muda de lugar no céu.

A Costa dos Arranha-Céus é inspirada em Balneário Camboriú, com as distâncias encurtadas e prédios inventados. A volta sai
da avenida da praia, contorna a roda-gigante, corta o centro em esquinas de 90°, sobe para a BR-101, passa por um túnel em
curva e desce o morro por baixo dos bondinhos até o molhe. Das 3 manchas de areia, todas na beira do mar, 2 cobrem meia
pista e 1 cobre a pista toda. No centro, obras com cones fecham meia pista em 3 pontos: direita, esquerda e direita. A
BR-101 é a reta mais rápida, boa para o nitro, e não tem trânsito: a pista do outro sentido fica vazia.

## Desenvolver

Precisa do Node.js 24 (a versão usada na publicação). Na primeira vez, rode `npm install`.

- `npm run dev`: abre o jogo e recarrega a cada mudança
- `npm run build`: gera `dist/index.html`
- `npm test` e `npm run typecheck`: conferem as regras e os tipos

Cada merge na `main` confere os testes e publica o jogo no GitHub Pages (`.github/workflows/pages.yml`).

### Criar uma pista

O passo a passo está no [CLAUDE.md](CLAUDE.md): limites do traçado, obstáculos, terreno, cenário, tudo o que precisa ser
ligado e como conferir. Ele serve para pessoas e também é lido pelo Claude Code. Em resumo:

1. Traçado e terreno em `src/track.ts`, com a pista no fim da lista `TRACKS`.
2. Cenário em um arquivo próprio, com uma classe que estende `World` (ou `Night`, nas pistas escuras).
3. Ligação em `src/main.ts`, cor e colunas em `src/style.css`, luz do carro em `src/car.ts`.
4. Teste próprio em `tests/track.test.ts` e atualização deste README.

### Arquivos

| Arquivo | Conteúdo |
| --- | --- |
| `src/track.ts` | Traçado das pistas e terreno |
| `src/sim.ts` | Física, marchas, nitro, combustível, rivais |
| `src/championship.ts` | Pontos e classificação do campeonato |
| `src/world.ts` | Cenário comum às pistas e o litoral |
| `src/city.ts` | Cenário da cidade à noite |
| `src/snow.ts` | Cenário das montanhas geladas |
| `src/mine.ts` | Cenário da mina |
| `src/night.ts` | Luminárias e faróis das pistas escuras |
| `src/desert.ts`, `src/forest.ts`, `src/rain.ts`, `src/west.ts` | Cenários do deserto, da floresta, do Infinito e do Off Road |
| `src/dino.ts`, `src/dinosaurs.ts` | Cenário do vale (sequoias, névoa, meteoros) e modelos dos dinossauros |
| `src/ruins.ts`, `src/fire.ts` | Cenário da cidade em ruínas, com os obstáculos, e fogo com fumaça |
| `src/park.ts`, `src/rides.ts` | Cenário do parque (com os balões e a pipoca) e o que se mexe nele: brinquedos, lâmpadas, fogos e confete |
| `src/island.ts` | Cenário de Florianópolis: avenida, ponte, rodovia, dunas e baía |
| `src/jungle.ts` | Cenário da Amazônia: mata, túnel, aldeia, lago, ponte, garimpo, queimada e bichos |
| `src/ocean.ts`, `src/ships.ts`, `src/sealife.ts` | Cenário do alto-mar (ilha, ponte e túnel de vidro), navios e pesqueiros, e os bichos do mar |
| `src/horror.ts`, `src/monsters.ts` | Cenário da Noite do Terror (fazenda, milharais, vila, planície e castelo) e os zumbis, vampiros, lobisomens e morcegos |
| `src/rastro.ts` | Cenário da serra catarinense: campos, mirante, paredões, cachoeiras, rio, vila e túnel |
| `src/orbit.ts` | Cenário da estação espacial: doca, núcleo, túnel, estufa, painéis, nuvens, elevador, e a Terra no céu |
| `src/skyline.ts` | Cenário da metrópole à beira-mar: prédios, praia, roda-gigante, obras, BR-101, túnel, bondinhos e molhe |
| `src/weather.ts` | Neve, poeira, chuva e raios |
| `src/geo.ts` | Peças 3D (caixas, cones, bolas) com a luz gravada nas cores |
| `src/party.ts` | Festa da chegada: fogos, confete e serpentina |
| `src/smooth.ts` | Suavização dos contornos |
| `src/car.ts` | Modelo do carro |
| `src/menu.ts` | Cartões e resumo das pistas no menu |
| `src/hud.ts`, `src/audio.ts` | Painel e som |
| `src/touch.ts`, `src/stick.ts` | Controles de toque, direcional de uma mão e tela cheia no celular |
| `src/main.ts` | Câmera, teclado, telas e qualidade automática |
