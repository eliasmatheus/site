# Start

A primeira tela da jornada e a ponte até a órbita (issue #48). Quadros-alvo: 04, 05 e 05b em `reference/handoff/2026-11-29-concept-art/keyframes/` (fora do repositório). Plano visual do Astra em `reference/handoff/2026-12-14-lancamento/PLANO.md` e camadas em `assets/` com o `INDEX.md` (também fora do repositório).

## Paradas (`src/start/stops.ts`)

Cinco paradas, um gesto (ou o "Start the journey") cada. Cada passo é um ponto de não retorno com a própria duração (`START_AUTOPILOT`); rolar para cima rebobina. Até D a tela é só a imagem: sem barras, sem texto narrativo, sem botão. Work e o HUD global ficam.

| Parada | Progresso | O que é | Piloto |
| --- | --- | --- | --- |
| Primeira tela | 0 | Quem ele é e o convite | |
| A · borda | 0,25 | Ele gira para a torre, anda 1,9 m e para de costas na borda do platô. As palavras saem. O poente continua aceso (o véu de 70% saiu) | 3,2 s |
| B · trilha (04) | 0,5 | A lente fica alta, atrás dele, e inclina para baixo: a trilha sobe por baixo e a costa à noite entra no lugar do platô. Ele desce e fica pequeno | 2,4 s |
| C · embarque (05 sem chama) | 0,75 | Ele sobe a trilha, encolhe e a moita da borda direita cobre as botas e depois o capacete. Só então a lente fecha na base. O âmbar vira azul | 2 s |
| D · decolagem (05) | 1 | O núcleo acende, o vapor abre para os dois lados, o reflexo desce até a areia molhada; depois o foguete sobe até o nariz a 12% da tela (25% no celular) | 1,6 s |

O gesto seguinte é o voo para a Earth departure (E, `ARRIVE`): a lente inclina para cima atrás do foguete, vapor e praia saem por baixo, a chama vira uma brasa entre as estrelas e termina no motor da nave de anel. Ver "A emenda com a Earth departure".

Tudo sai do progresso, ida e volta: `src/start/launch.ts` (TS puro, coberto por `launch.test.ts`) diz onde está cada camada em cada ponto. Nada corre num relógio próprio. A única espera é a do modelo 3D atrasado na primeira visita: até a borda ele alcança a rolagem no ritmo do piloto (`catchUp`); depois da borda ele está onde a rolagem está.

## Camadas

Duas passadas no mesmo WebGL (`src/start/main.ts`):

1. **O platô** (o shader de sempre): céu e terra pintados, estrelas reais, mar, luzes da base. Desenhado enquanto alguma parte dele aparece; quando a costa cobre tudo, não roda mais.
2. **A frente** (`src/start/front.ts`), pré-multiplicada por cima, na ordem do Astra: costa (com o céu continuado acima dela e estrelas pontuais fixas), faixa dourada do reflexo na água, vapor frio atrás da plataforma, plataforma, foguete e jato, halo, vapor baixo com borda quente, trilha, o viajante, a moita sobre ele, a folhagem do platô. Depois a vinheta e o grão, como no platô.

O viajante 3D é renderizado no quadro da pintura estendido para baixo (`HERO_EXT`, 1,35: os pés dele ficam abaixo da pintura). Depois da borda ele continua andando no clipe (a distância acumulada move o clipe) e a passada de frente o põe na trilha: pés numa curva de chão, escala decrescente (geométrica de A a B, até 30% da altura dele em B ao topo da trilha). O chão 3D sob os pés (`ledge.ts`) some quando a trilha sobe.

A troca do platô para a costa acontece de A para B, ancorada na base: o platô desliza até a base dele ficar onde a plataforma da costa vai aparecer, e a costa vem junto, como um mundo só. Uma base por vez: a do platô sai com o platô, a costa entra sem plataforma e só então a plataforma aparece no mesmo lugar. A borda de baixo da pintura nunca aparece: a trilha sobe antes de a lente inclinar (`uncovered` no teste).

### Arquivos (`public/models/start/launch/`, do Astra, 14/12/2026)

| Arquivo | px | KB | Uso |
| --- | --- | ---: | --- |
| `coast-wide.webp` / `coast-tall.webp` | 1920×1080 / 1080×1920 | 168 / 141 | A costa à noite, sem base. Graduada de âmbar (B) a azul (C) no shader |
| `path-wide.webp` / `path-tall.webp` | 1600×640 / 900×960 | 87 / 71 | A trilha e o capim de 04, com alfa, encostada embaixo (71% ou 54% da tela) |
| `pad.webp` | 768×512 | 53 | Torres vermelhas e brancas, bandeira, luzes fixas |
| `rocket.webp` | 128×640 | 14 | O foguete branco, motores embaixo |
| `steam-back.webp`, `steam-front.webp` | 1024×384 | 54 / 51 | Os dois bancos de vapor |
| `light.webp` | 512×1024 | 20 | Atlas: reflexo (0, 0, 256, 512), jato (256, 0, 256, 512, motor no alto), halo (0, 512, 512, 512). Lido sem mipmap, dois texels para dentro de cada célula |

Encaixes (do `INDEX.md`, em `launch.ts`, `WIDE` e `TALL`): pés em B a (34%, 87%) ou (50%, 94%); a trilha seguida até x local 49% ou 96%, a moita a partir de x local 700 ou 600 (só a borda direita do caminho cobre o viajante, porque o chão também é opaco); centro de baixo da plataforma em C e D a (68%, 54,3%) ou (64%, 57,1%), altura 21,5% ou 13,9% da tela (guardado em pixels da costa, para valer em qualquer proporção); foguete no centro da plataforma, motores a 88% da altura dela, altura 92% dela.

Carga: nada na landing e nada antes do primeiro gesto na cena. Na primeira vez que o progresso passa de 0, o renderer pede só a forma de tela em uso: costa, trilha, plataforma e foguete (322 KB largo, 279 KB alto), depois a ignição (luz e vapores, 125 KB). No total, 447 KB largo ou 404 KB alto por visita. Até as camadas de um passo estarem decodificadas e na GPU, a imagem segura o último passo que consegue desenhar (a borda, depois o embarque). Uma tela que muda de forma pede a outra variante.

## Sem GPU e com movimento reduzido

Quatro stills opacos por forma (`public/images/start/still-{a,b,c,d}-{wide,tall}.webp`, 1600×900 e 900×1600), exportados da própria composição, sem HUD, por `scripts/start-stills.mjs`:

```sh
npm run dev -- --port 4392 &
node scripts/start-stills.mjs
```

Precisa de GPU (Chromium headless com ANGLE no Metal). Falha acima de 140 KB (largo) ou 110 KB (alto) cada. No ar em 14/12/2026: 118, 59, 49 e 54 KB largos; 59, 68, 61 e 66 KB altos. Refazer quando a montagem, as camadas ou o viajante mudarem.

- Sem WebGL, ou com WebGL na CPU (`data-still`): a placa pintada na primeira tela e, a partir do primeiro gesto (`data-launch`), cada still dissolve sobre o anterior ao longo do passo que leva a ele, pela rolagem, nos dois sentidos.
- Com reduced motion: os mesmos quadros, por cima da pintura. Os pilotos viram cortes, então cada gesto corta para o still seguinte. Sem voo, sem piloto animado, sem partículas, sem deriva, sem brasa.
- Os stills só são pedidos com `data-launch`, e só a forma em uso (a URL fica numa variável CSS que só vira `background-image` nesses dois casos).

## A emenda com a Earth departure

Antes, a Start escurecia até 70% depois da caminhada e a Earth abria do preto: no meio do voo havia um trecho de tela preta (medido na main `49581ca`: 4 de 41 posições com luma média abaixo de 0,04 no desktop e 5 de 41 no celular, entre 1,35 e 1,55 passo do primeiro quadro; abaixo de 0,1 de 1,05 a 1,70 passo).

Agora:

- No voo D → E a engine dissolve em tela cheia (a Earth tem `dissolve`): na primeira metade a Start some por cima da Earth já acesa. A Start está em 1 e toca a própria saída pelo `offset` da engine: a lente inclina para cima, costa e vapor saem por baixo, o foguete encolhe e some.
- **A brasa** (`data-stage-ember`, em `Stage.astro`) fica acima das duas camadas: o controlador da Start a leva do motor do foguete até o motor da nave da Earth no primeiro quadro dela (`driveAt` em `src/scenes/earth/frame.ts`, pela proporção da tela), e ela some quando chega. A nave da Earth só aparece nesse momento (o still e o canvas dela seguem `--d`), então nunca há dois veículos nem dois motores. Sem GPU a brasa também passa; com reduced motion não.
- Na Earth, o `.dark` não tem mais a parcela de entrada (vale também sobre o still) e "Leaving home." espera a segunda metade do voo, quando a Start já se dissolveu (`LINE_IN`, 0,02).
- A saída para a Horizon não mudou (escurece até 0,72, `FADE_OUT`).

## O viajante

O arquivo `scripts/start/traveller-base.glb` é o modelo de `76f08c3`, adaptado de [Astronaut, de Jungle Jim](https://skfb.ly/pPBUM) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). O gerador usa os índices de ossos, materiais e malhas dessa versão. A bandeira em `scripts/start/brazil.png` já está rasterizada para a fonte local não alterar a textura.

Com as dependências do projeto instaladas, rode na raiz:

```sh
node scripts/start/traveller.mjs
node scripts/start/traveller.mjs --validate
```

O primeiro comando cria os foles, curva os dedos, ajusta os clipes e aplica a bandeira. Valida antes de gravar em `public/models/start/traveller.glb`. O segundo só valida o arquivo publicado. O aviso sobre a hierarquia do nó 25 vem do modelo de origem.

Depois de alterar o modelo, a câmera, a luz ou o recorte da folhagem, rode `npm run dev -- --port 4392`. Em outro terminal com acesso à GPU, rode `node scripts/start-silhouette.mjs`. O script regenera `public/models/start/painting/traveller.webp` e falha acima de 48.000 bytes. Depois, `node scripts/start-stills.mjs` para os stills A a D.

## O botão e a montagem da costa (issue #114)

**Onde o Start responde.** Vindo da landing, o palco entra por cima da porta com a opacidade subindo de 0 a 1 (`src/engine/engine.ts`, `draw`). As camadas já ficam visíveis um pouco antes, sob um palco ainda em opacidade 0, e a exceção de `pointer-events` do "Start the journey" (`src/components/Stage.astro`) fazia o botão pegar o clique sobre o que ainda parecia a porta. Agora o palco fica `inert` enquanto a opacidade escrita for 0, e também na volta (`data-leaving`, como já era). O botão responde do primeiro ao último quadro em que aparece. O teste é "Start the journey, where it is painted" em `tests/e2e/journey-buttons.spec.ts`.

**A pausa ao montar.** O perfil (CDP, Chromium com GPU) mostrou que a pausa de uns 200 ms era o primeiro quadro da pintura: ele subia todas as texturas (cerca de 75 ms, decodificando as imagens) e esperava todos os shaders ligarem (cerca de 70 ms), na mesma tarefa. O PMREM do traje somava mais uns 70 ms numa tarefa junto com a preparação do modelo. Em `src/start/main.ts`, `warm` faz isso antes do primeiro quadro: uma textura por tarefa (`initTexture`), os shaders com `compileAsync` (KHR_parallel_shader_compile, fora da thread principal), cada cena com o alvo em que desenha, e uma passada do traveller fora da tela para os shaders da sombra. O PMREM ficou em duas tarefas. A placa pintada cobre a espera, e nada novo baixa na landing.

**O que sobrou.** No desktop, a primeira vez que o palco aparece sobre a porta, um quadro de 67 a 83 ms sem script: é a GPU rasterizando e decodificando as imagens CSS da placa. Já existia antes e não é a montagem da pintura. Para medir de novo: intervalo entre callbacks de `requestAnimationFrame` com Chromium com GPU (`--use-angle=metal`), 1440 x 900 com roda e 390 x 844 com toque, um gesto por vez da landing até Saturno e de volta à porta.

## Aceite (#48)

- [x] Sem trecho escuro entre a base e a Terra, ida e volta, com e sem GPU, com reduced motion (`tests/e2e/launch.spec.ts`; o caminho com GPU na lane noturna).
- [x] Foguete branco, torres vermelhas e brancas, bandeira, nenhuma chama antes da decolagem (`launch.test.ts`).
- [x] Rolar sem apertar o Start segue até o planeta.
- [x] Reduced motion mantém o conteúdo e tira o voo.
- [ ] Medir num iPhone real.

## O que ainda difere do plano

- Em B a base fica a cerca de 70% da largura num desktop 16:10, não 78%: com esta costa, mais à direita abriria um buraco à esquerda. A compressão da lente de B para C é então quase só o zoom (0,92 para 1) e a saída da trilha. No celular a costa só desliza até onde cobre a tela, e a base fica a uns 56% em vez de 50%.
- A troca do platô para a costa é uma dissolução ancorada na base, não um casamento de perspectiva: as duas pinturas não têm a mesma câmera. A trilha cobre a borda de baixo, mas o céu e o mar se fundem.
- O reflexo é recortado abaixo da plataforma, não por uma máscara de água (não há máscara no handoff).

## Revisão Astra da #132, rodada 1 (14/12/2026)

- **Volta da Earth com GPU:** a Start solta o contexto quando a Horizon o pega, e o último quadro dela virava o still (o céu vazio do fim da inclinação). Na volta, esse céu aparecia, depois o poente (o renderer reconstruído ainda sem as camadas) e a base apagada. Agora o renderer marca `data-caught` só quando desenha o passo pedido; sem isso, os stills A a D cobrem a cena, e na saída para a órbita eles apagam junto com o jato. A inclinação também afunda a costa só até 35% da tela (`DEPART_DROP`), nunca um céu vazio. Medido com GPU, voltando da Horizon até D: luma mínima 0,128 no desktop e 0,142 no celular (antes, cerca de 0,06), sem quadro do poente.
- **Um foco de motor:** o jato e o halo apagam de 0,02 a 0,12 do voo (`JET_OUT`) enquanto a brasa acende no bocal; ela só sai para o motor da nave depois (`EMBER_GO`, 0,14 a 0,38). Sem GPU o still D apaga no mesmo trecho.
- **Reflexo só na água:** termina na linha da costa abaixo da plataforma (`shore`, 990 px da costa larga e 1400 da alta), com fade no último décimo. Os stills D foram reexportados.

## Revisão Astra da #132, rodada 2 (14/12/2026)

- **Um quadro opaco por vez:** quando os stills estão na tela (sem GPU, ou com a pintura ainda sem alcançar o passo), a placa e o canvas da pintura não são desenhados a partir de A. Os stills dissolvem como um quadro só (o contêiner), então na saída para a órbita nem o viajante no poente (sem GPU) nem a base de um quadro congelado (volta com GPU) aparecem por baixo.
- **A brasa no recorte do still:** o still D é a cena a 1600 por 900 (ou 900 por 1600), recortado em cover e centrado. Com os stills na tela, a brasa nasce no bocal desse recorte (`stillNozzle` em `launch.ts`), não no da cena ao vivo: a 1440 por 900 são 28 px de diferença. `stills.test.ts` confere nas próprias imagens que o jato desce desse bocal.
