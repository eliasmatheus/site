# Plano em fases

Cada fase termina com deploy funcionando. Uma cena só conta como pronta quando passa no aceite do seu arquivo em `docs/cenas/` no desktop e no mobile.

## Fase 0 · Fundação

- [x] Projeto Astro + React + TypeScript estrito, ESLint, Prettier, Vitest, Playwright (Chromium e WebKit, viewport desktop 1440 x 900 e mobile 390 x 844).
- [x] Scripts `dev`, `build`, `check`, `test`, `test:e2e`.
- [x] CI no GitHub Actions rodando check, testes e build em cada PR. Desde 14/12/2026 só check, build, os testes do núcleo e o gate de performance; E2E, stills e Vitest de cena ficam parados (`docs/arquitetura.md`, "Testes e verificação").
- [x] Deploy de preview por PR (Cloudflare Pages ou Vercel). Vercel, projeto `eliasmatheus-site` no time `eliasmatheus-projects`, ligado ao repositório (Astro, `npm run build`, `dist/`, Node 22).
- [x] Extrair o copy de `reference/prototype/World.dc.html` para `src/content/` (um arquivo por cena, inglês).
- [x] `src/models/exposure.ts` e `src/models/footing.ts` com testes (ver `docs/modelos.md`).
- [ ] Religar o gate de performance da landing no CI, parado em 26/12/2026 (`docs/arquitetura.md`, "Gate da landing").
- [x] Gate de performance da landing (#92): orçamentos em `perf/budgets.json`, job `perf` no CI que falha quando `/` piora, e checagem depois de cada deploy de produção com rollback automático. Ver `docs/arquitetura.md#performance`.

## Fase 1 · Esqueleto

- [x] Engine de scroll (`src/engine/`) com testes da timeline (`locate`, progresso, cena ativa).
- [x] Palco, header (nome, progresso, QUESTS n/3, "Work →"), registro de cenas, lazy load por proximidade.
- [x] Duas cenas simples para provar o voo: Desert e To be continued.
- [x] Modo mobile da engine e modo reduced motion.
- [x] Página `/work` simples e completa (projetos, experiência, contato). Dá para publicar o domínio já aqui. Feita, com e-mail, LinkedIn e GitHub. O PDF do currículo fica para depois.
- [x] Lighthouse mobile ≥ 90. (Home: 98 performance, 100 acessibilidade, LCP 2,1 s, CLS 0,002.)

## Fase 2 · Abertura

- [x] Prologue completo, com quest.
- [x] The Call.

## Fase 3 · Engenharia

- [x] Structures com a sapata guiada e o layout mobile novo.

## Fase 4 · Nova abertura (decidida em 25/11/2026, ver `docs/visao.md#estrutura`)

Protótipos em `reference/prototype/` (`landing-orbit.html`, `black-hole.html`).

- [x] Landing TL;DR "Orbit" em `/`, com a nebulosa parada no céu, a luz do cursor e a vista deslizando entre as seções (estilo skill tree do Skyrim, paleta de Duna), o conteúdo da `/work` e a porta para a jornada no fim. `/work` passa a redirecionar para ela. A jornada atual foi para `/journey` até o Horizon existir.
- [x] Horizon: wormhole na chegada, buraco negro em WebGL (shader próprio, sem three.js) no enquadramento Off-axis, lens flare no cursor e queda em primeira pessoa. Fallback sem WebGL. (Planeta no cursor em espera.)
- [x] Protótipo do The fall (`reference/prototype/the-fall.html`).
- [x] Cena The fall no site. A câmera não atravessa vigas (testado), uma parada por brecha, e a tela retrô termina num save "Continue?" que leva à The Call. Falta medir num celular médio.
- [x] Confirmar a linha do tempo do computador (versões, anos, specs e memórias) em `docs/cenas/my-computer.md`.
- [x] Protótipo do My computer (`reference/prototype/my-computer.html`).
- [x] Fatia vertical do My computer como pseudo-simulador (2000 → XP): `reference/prototype/os-slice-2000-xp.html`.
- [x] Demais versões no mesmo formato: `reference/prototype/os-95-98.html` (primeiro PC → 98) e `reference/prototype/os-xp-8.html` (XP → 8).
- [ ] Protótipos das outras versões (95, 98, Vista, 7, 8) no mesmo formato.
- [ ] Cena My computer no site (substitui a The Call).
- [x] Ritmo: paradas no engine (um gesto por fala ou ação) e caixas de diálogo por época na The Call, com a montagem em ordem cronológica.
- [x] Prologue (fotografia) sai da abertura e fica guardado até ganhar lugar na linha do tempo. Saiu do registro; código e testes ficam (testes em `describe.skip`), e a quest de exposição saiu da contagem (`JOURNEY_QUESTS`).
- [ ] Sapata: nova interação (protótipo C). O arrasto no 3D é impreciso: perto do ângulo errado aumentar e diminuir quase não se diferenciam, e chegar ao sweet spot leva umas três tentativas. Referência de fluxo: grail-app.com (o scroll continua, a interação é opcional).

## Fase 4b · A viagem (decidida em 26/11/2026, ver `docs/viagem.md`)

A nova narrativa é a direção. O que não fizer mais sentido do que já foi feito pode ser descartado. Uma PR por passo, em stack.

- [x] Horizon v3, a partida: Saturno contra a luz com o flare no pan, o wormhole revelado aos poucos, o túnel visto da borda, a calmaria, o universo parado (Ato I). A porta da landing também troca o buraco negro pelo planeta. Falta medir o LCP com a máquina tranquila.
- [x] Horizon v3, o buraco negro: a estrela que vira buraco negro, a órbita sobre o disco, a queda, a tempestade de partículas e fagulhas, o apagão, a ejeção, a paz (Ato II). A estrela e a órbita entraram na #31 (07/12/2026); da queda até a paz, na prova de movimento (#32, 15/12/2026).
- [x] Piloto automático no ponto de não retorno (engine), com rewind na ida e corte em reduced motion (#30). Primeiro uso: o túnel do wormhole na Horizon, 5 s. Falta ver a inércia num iPhone real.
- [ ] The fall v4, a chegada: a colmeia cúbica, o poço, zero G, a fresta, o quarto do Elias e a interação (Ato III, momentos 11 a 14).
- [ ] The fall v4, a escolha: quartos em todas as direções, a seleção de personagem no notebook (dev, civil, aeronáutico) como quest que falha, o rádio em língua inventada, a missão (Ato III, momentos 15 a 18).
- [ ] O presente e a volta: ponto de inflexão, colapso do tesseract, volta gentil pelo wormhole, prata derretida e Saturno com o CTA de contato ou recomeçar (Ato V). Substitui o "To be continued". Construído antes das salas (decidido em 30/11/2026); na jornada, continua depois delas.
- [ ] As salas do Ato IV: hub de memórias, My computer como primeira sala, Structures e Desert como salas.
- [ ] Tirar a The Call do registro quando a escolha e o My computer existirem.

- [x] Demo "walking skeleton" (27/11/2026): tudo o que existe, ligado mesmo com cortes. A porta da landing abre a primeira tela (`/start`: a base de lançamento no Brasil, pintura 2.5D com o astronauta 3D e mocap do Mixamo). O "Start the journey" faz ele sair andando e corta para a jornada (`/journey`: Horizon v3, The fall, To be continued). Rolar a porta ainda entra direto na jornada. Falta: performance mobile da `/start` (Lighthouse 65; LCP 0,9 s, mas TBT de 9 s pelo WebGL), o céu em camadas, o buraco no peito do traje e a ponte da caminhada até a decolagem.
- [x] A primeira tela entra no fluxo principal (28/11/2026): virou a cena `start` da jornada, entre o currículo (a landing) e Saturno (Horizon). Rolar a porta cai nela; o "Start the journey" faz a caminhada, escurece e pula para `#horizon`; rolar segue voando para Saturno. `/start` redireciona para `/journey`. Em WebGL por CPU ou sem WebGL, a pintura fica parada atrás do texto.
- [x] Botão e rolagem com o mesmo efeito (09/12/2026, decisão do Elias): "Begin the journey" e "Start the journey" andam como um gesto de rolagem (`data-journey-next`, `docs/arquitetura.md`, "Ritmo", item 11). A Start ganhou um segundo beat: o astronauta gira até ficar de frente para a torre de lançamento e caminha até a borda do platô enquanto as palavras saem e a tela escurece, tudo pelo progresso da cena (`src/start/walk.ts`, com testes). É um ponto de não retorno de 3,2 s: um gesto, ou o botão, toca a caminhada inteira, e rolar para cima rebobina. Antes o botão fazia uma caminhada pelo relógio (para a esquerda, e de costas no começo, porque ele andava antes de terminar de girar) e cortava para `#horizon`, enquanto a rolagem voava direto para Saturno. O próximo gesto voa para Saturno, que abre no escuro.
- [x] Earth departure (05b, 11/12/2026): a nave de anel deixa a órbita próxima da Terra entre a caminhada e Saturno, em três beats calmos, sem quest. A Terra em WebGL com o Blue Marble da NASA (mapa só na jornada, com orçamento e still), a nave da Horizon, o letterbox do Ato I começando aqui (só no desktop). Ver `docs/cenas/earth-departure.md`. Em 14/12 (#111) o lado noturno ficou mais escuro, com a luz mais forte no limbo, e as frases passaram a entrar só depois de a anterior sair. Falta medir num iPhone real.
- [x] Revisão Astra, quatro bugs graves (12/12/2026): o voo Horizon → The fall é um corte pelo clarão único do palco, sem cartão; a The fall não deforma mais o CRT na volta; na volta à porta só o convite dela fica na tela; sem GPU, a The fall mostra uma vista parada do poço por parada. Ver `docs/cenas/the-fall.md` e `docs/arquitetura.md`.
- [x] Revisão Astra da #116, três ajustes médios (13/12/2026): no disco do buraco negro o cabeçalho deixa a diferença de cores e põe QUESTS e Work sobre uma base escura discreta, com letras claras estáveis; a primeira frase da Horizon sai quando a panorâmica começa, antes de o crescente de Saturno chegar ao centro; "Every story has a point of no return." ganha um degradê mais fundo no canto inferior esquerdo enquanto está na tela. O degrau no traço do disco fica para a revisão do desenho do disco.
- [x] Revisão Astra da #121, sobras do cabeçalho (13/12/2026): sob os anéis de Saturno (do corte para a vista de baixo do planeta até a nave sair deles) QUESTS e Work ganham a mesma base escura do disco. A base e as letras claras seguem do disco pelo clarão até a malha de The Fall, sem troca de cor no branco, e a diferença de cores volta só quando a íris do primeiro computador abre, sobre a tela escura. Quem pede a base é cada cena, pelo nome (`src/components/header-view.ts`). Capturas em `docs/screens/header-leftovers/`.
- [x] A caminhada até a torre e a decolagem (#48, 14/12/2026, plano visual e camadas do Astra): a Start ganhou quatro paradas depois da primeira tela, um gesto e um piloto automático cada, ida e volta pelo progresso: A, a borda (a caminhada de antes, agora sem o véu escuro); B, a trilha (04), com a lente inclinando para baixo e a costa à noite entrando no lugar do platô; C, o embarque (05 sem chama), ele some atrás da moita e a lente fecha na base; D, a decolagem (05). O voo para a Earth departure segue o foguete: a chama vira uma brasa acima das duas camadas e termina no motor da nave, sem preto, sem cartão, sem dois veículos. Sem GPU e com reduced motion, quatro stills por forma exportados da própria composição. Camadas só depois do primeiro gesto na cena, nada na landing. Ver `docs/cenas/start.md` e `docs/cenas/earth-departure.md`. Falta medir num iPhone real.
- [x] Start e lançamento, bugs do Elias (15/12/2026, plano do Astra): ele gira com os pés (dois passos de pivô, IK nas pernas) e cada parada de A a D mostra "Scroll to continue" depois de 600 ms; a costa entra sob a névoa com o mesmo céu e a mesma câmera (sem grade de estrelas, sem segundo céu, sem salto quando a textura chega); a decolagem tem câmera perspectiva, foguete por revolução e vapor volumétrico. A árvore ficou, só com a folhagem consertada (decisão do Elias). Ver `docs/cenas/start.md`.
- [x] Start como tela de seleção de personagem (15/12/2026, pedido do Elias): ao iniciar, ele vira para a esquerda e sai do quadro em pouco mais de um segundo, e a imagem corta para a base e a decolagem. A caminhada literal até o foguete e a descida pela trilha saíram. Ver `docs/cenas/start.md`.
- [x] Start na noite costeira (15/12/2026, direção do Astra escolhida pelo Elias): só nome, função e "Start the journey →" embaixo à esquerda na sans do site; folhagem só pintada (sem capim 3D no platô); a luz e os assets da noite; o reflexo da base no visor; o corte abre perto da plataforma acesa. A landing ficou 816 B menor, com as mesmas requisições. Ver `docs/cenas/start.md`, "Noite costeira".

- [x] Saturno, corte do Elias (14/12/2026): cinco planos em onze paradas. A nave e os instrumentos são do site. Sem WebGL, cada parada até o túnel tem uma imagem própria. Veja o fim de `docs/cenas/horizon.md`.
- [x] Prova de movimento (#32, #34 e #35, 15/12/2026, plano do Astra): da órbita sobre o disco (12) ao primeiro instante sem peso no tesseract (17), em sete paradas, uma por gesto, com pilotos B→C, C→D, D→E e F→G. Uma curva de fluxo e uma de exposição para os dois atos, preto só nos 300 ms entre 14 e 15, a esfera com a fenda, o domo sob as botas, a costura Horizon → The fall com o mesmo renderer (sem flash e sem frame perdido), a queda com meia volta, nivelamento, freio e balanço. Sem GPU, um WebP por parada; reduced motion corta entre as poses; níveis de detalhe no celular. Ver "Prova de movimento" em `docs/cenas/horizon.md` e `docs/cenas/the-fall.md` (v4). Falta medir num celular médio e num iPhone real. A primeira sala explorável é a #36.
- [x] A nave no próprio eixo (15/12/2026, bugs do Elias): na partida da Terra e no limbo de Saturno a nave anda ao longo do eixo de giro, com o motor atrás, e a rotação sai do movimento visto contra o cenário (no limbo, descontando a panorâmica da câmera). A abertura de Saturno ("The long version starts far from here.") fica sem nave. Os anéis de perto, o casco e o wormhole não mudaram. Veja o fim de `docs/cenas/horizon.md`.
- [x] O casco como malha (15/12/2026, plano do Astra): o close do casco em Saturno virou uma malha no WebGL da cena, com a porta de lábios chanfrados e poço em sombra, painéis variados, alumínio marfim rugoso, oclusão de contato e o sol baixo da 08. Dois módulos rente à lente escondem os cortes para o casco e para o limbo. Os anéis de perto não mudaram. Veja o fim de `docs/cenas/horizon.md`.

### Nova ordem proposta (revisão de direção de arte de 12/12/2026)

A revisão de 12/12 (montagem e direção de arte sobre a main `9363e2c`) mostrou que o viajante se perde nas passagens: some na costa, perde a silhueta entre os planetas e, na queda, a própria tela encolhe. A proposta é mexer na ordem antes de pedir mais detalhe. Os quatro bugs graves da revisão (a queda Horizon ↔ The Fall como cartão, o CRT deformado na volta, os dois convites na volta e o The Fall sem GPU) vão numa PR própria e não entram aqui. O roadmap (#75) continua sendo a referência das issues; esta seção diz em que ordem atacá-las.

1. **A continuidade do M5 antes de ampliar o M1.** Separar o lançamento de #48 do acabamento de #47: primeiro a entrada do astronauta, a ignição e a passagem 05 → 05b → 06 com a nave de #49; o céu em camadas e o mar (#47) vêm depois e deixam de bloquear o lançamento. A falsa largada (#50) pode esperar. Aceite comum: seguir o viajante sem ler uma palavra, na ida e na volta, no desktop e no celular. Nenhum download a mais na landing e nenhuma antecipação do WebGL.
2. **O fim do M1 e a entrada do M2 viram uma prova de movimento.** #32, #34 e #35 compartilham câmera, velocidade e exposição antes de encomendar mais detalhe. Depois, aprovar uma única fresta habitável (#36) antes da multiplicação de salas (#38). O divisor de #40 é testado no próprio enquadramento do notebook de #39, com o gesto vertical livre. O fim (M4) continua antes das salas (M6 a M8), como decidido em `docs/viagem.md`.
3. **#69 e #70 distribuídos por entrega, a partir de agora.** Em #26, o plano marca cada quadro como existente, provisório ou futuro. Cada transição guarda um trecho de ida e volta com scrollY, o tempo até reaparecer uma referência visual, o texto ativo e as barras. Isso se liga a #28 em aparelho real e inclui a renderização sem GPU, o movimento reduzido de #67 e o ensaio final de #68. A redação definitiva fica em #77, mas quando cada frase entra e sai já se corrige em cada entrega.

Ordem resultante:

```
M0 (#26, #28) contínuo, com o registro de ida e volta por transição
M5 parcial: #48 (lançamento, feito) + #49 + 05 → 05b → 06      prova: seguir o viajante sem ler
M1 #32 + M2 #34, #35 juntos                              prova de movimento
M2 #36 (uma fresta) > M3 #38 > #39 com #40
M4 > M6 > M7 > M8, M6 > M9
#47 e #50 quando o lançamento estiver aprovado
M10 fecha o que sobrar de #67, #68, #69, #70 e #77
```

Na produção, cada passagem pode ganhar uma montagem curta fora do site antes do código (ritmo contido e acelerado, vista ao contrário, congelada a cada parada). Nada de vídeo embarcado na landing.

## Fase 5 · A virada

- [ ] The Click (com placeholders de vídeo até os clipes existirem).
- [ ] 2020 no Windows (e versão celular no mobile).
- [ ] Tux.

## Depois

- **Detours:** desvios opcionais em que o Elias explica fatos aleatórios, de forma interativa (ele é muito curioso e adora explicar). Primeiro candidato: por que a discagem soava daquele jeito, o que era cada frequência e como funcionava a internet discada (o som já é gerado por partes no protótipo, então dá para mostrar cada uma ao vivo).

- Currículo em PDF gerado pelo próprio site (um gerador, ou um PDF regenerado a cada atualização do currículo), linkado na página `/work`.
- Próximos capítulos (Interfaces, Method, Worlds, Time, Epilogue; os anos da Rainforest entram na v1 como o andar do frontend do prédio das pivotagens), jogo do CS50, pranchas se desenhando, assistente RAG sobre o próprio site.

## Como pedir ao Claude Code

Exemplos de pedido, um por vez:

- "Leia o CLAUDE.md e os docs, e faça a Fase 0."
- "Implemente a cena 02-structures seguindo docs/cenas/02-structures.md. Comece pelo mobile."
- "Compare a cena Prologue com o protótipo de referência e liste o que falta."
