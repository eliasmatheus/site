# The fall: o espaço onde o passado vive (v4)

Protótipo antigo: `reference/prototype/the-fall.html`. Quadros 15b, 16 e 17 do concept art (`reference/handoff/2026-11-29-concept-art/`) e o plano da prova de movimento do Astra (`reference/handoff/2026-12-14-prova-de-movimento/PLANO.md`), aprovado pelo Elias em 14/12/2026.

## Intenção

Depois do buraco negro, o visitante cai dentro de um tesseract onde o passado é um lugar: uma malha de vigas de madeira em faixas, carvão, marrom e creme, com estantes acesas nos nós e salas quentes em profundidade. A queda é livre e sem controle até o centro; ali ele flutua sem peso, e a navegação muda. Homenagem ao interior do tesseract de Interestelar com vigas, nós e salas originais: estilo próprio, sem assets do filme, sem falas dele e nada que pareça endosso. O rosto real do Elias não aparece aqui.

## Paradas (v4)

| parada | o que se vê | como chega |
|---|---|---|
| F (16) | a boca plana do tesseract a 12 unidades, olhar para baixo, roll de 8°, campo 72/92. A malha passa das bordas, os quatro nós em volta do vão, o vão central livre. | a costura vinda da Horizon (E, 15b), sem corte |
| G (17) | afloat no centro, (0, −150, 0), olhando a diagonal, roll 0, campo 84/104. Uma sala com piso, mesa e estante em perspectiva. "Here, the past is a place you can visit." só depois de 15 s no relógio do plano (12 s no antigo), sobre uma sombra. | piloto de 4 s a partir de F |
| as memórias | o curso antigo: a diagonal pela grade, quatro brechas (2020, o deserto, as estruturas, a escolha) | um gesto cada |
| o primeiro computador, a íris, o save e o menu | como antes | um gesto cada |

O que vem antes de F (A a E) é da Horizon: `docs/cenas/horizon.md`, "Prova de movimento". A primeira sala explorável fica para a #36.

## A queda (F → G)

Tudo sai de `tesseractPose` em `src/scenes/passage/pose.ts`, pelo segundo da passagem (`fallS` em `src/scenes/passage/timing.ts`), o mesmo relógio da Horizon:

- x = z = 0 o tempo todo, eixo local −Y desde E. Altura por cúbica monotônica: 30 em E, 21 na costura, 12 em F, a boca (y = 0) em 9,02 s, perto de −130 em 10,95 s, freio nos últimos 120 ms até −150 em 11,14 s.
- O giro: o roll vai de 16° em E a 8° em F e completa cerca de meia volta até 10,42 s, parando no ângulo em que o alto da tela aponta para a diagonal. Daí o olhar sobe por quaternion (slerp, sem inverter) até a vista de navegação em 11,48 s.
- O balanço: depois do freio, um rebote de exatamente 0,6 unidade e 2,6° de roll no pico, em 11,4 s, um retorno menor em sentido contrário (cerca de um quarto) e nada em G (`swayAt`). A oscilação amortecida é normalizada pelo pico real, achado numericamente (revisão do Astra: antes passava para 0,652 e 2,826°).
- Campo de visão por cúbica monotônica: 64/84 em E, 68/88 na costura, 72/92 em F, 82/102 em 10,95 s, 84/104 em G. Sem passada extra de lente na queda: a lente grande-angular (barril) entra no primeiro deslize depois de G.
- V (fluxo) alonga os rastros das vigas e E (exposição) é o ganho antes do tone mapping, as mesmas curvas da Horizon. A luz mostrada segue a curva pelo tempo real, com as rampas da tabela na volta.
- A navegação existente (curso antigo, paralaxe do ponteiro, velocidade abrindo o campo) só volta a partir de G, entrando aos poucos no primeiro deslize. `aim` em `view.ts` não tem mais tombo: a queda livre é da passagem.

`beats.ts`: F é o progresso 0, G é `G_AT` (0,2), com o piloto `FALL_AUTOPILOT` (4 s). De G em diante, `course` leva o progresso da cena para o progresso antigo a partir de onde a queda livre terminava (`FREE` no caminho), então as brechas, o computador, a íris e o save continuam como eram.

## Um renderer para as duas cenas

- `src/scenes/the-fall/world.ts` desenha a passagem inteira do tesseract: a esfera e a fenda (D), o domo sob as botas (E), a boca (F), a queda e o curso antigo.
- A Horizon cria esse renderer no preto entre C e D e o passa para The fall na costura (`src/scenes/passage/session.ts`): ao perder o contexto, a cena estaciona o renderer; a que ganha o adota, e os canvas trocam de lugar (`exchange` em `src/scenes/gl-slot.ts`). Nada é reconstruído, a pose, a projeção, o ganho, a semente e a malha são os mesmos, e nenhum quadro se perde. Quem adota marca a camada como pronta antes, para o CSS mostrar o canvas sem fade.
- Num link direto para `#the-fall` (sem Horizon antes), The fall constrói o próprio renderer, como antes, e desenha a costura sozinha.
- three.js e o código do mundo vêm de um único import dinâmico compartilhado (`worldModule`). A malha (cerca de 0,2 s de CPU) é calculada uma vez por página (`latticeFor`) e aquecida quando o visitante chega à passagem, antes do preto.

## A malha

`src/scenes/the-fall/lattice.ts`, pura e com semente fixa:

- Passo de referência 10 (`CELL`). A boca é uma camada plana de vigas nos dois sentidos em y = 0, cortada em volta do poço; os postes vão da boca para baixo, nada fica acima dela.
- **Nós** (`nodes`): blocos onde os postes cruzam as vigas, na boca até 45 unidades do eixo (os quatro mais perto do vão emolduram a entrada) e, em profundidade, mais densos perto do poço. Ordenados do mais perto do eixo, para os níveis de detalhe cortarem os de longe.
- **Salas** (`rooms`): nós abertos para o eixo, cada uma com piso, teto, paredes, uma estante de livros, uma mesa e uma luminária. As primeiras são as que se veem de G, à frente na diagonal; depois, salas nas paredes do poço, alternando lados ao longo da queda.
- As regras de sempre continuam testadas em `lattice.test.ts`: nada no caminho da câmera (agora também acima da boca, por onde a câmera chega), nada entre o caminho e uma memória, nada cortando uma memória. Postes, vigas e ripas que cairiam dentro de uma sala saem.

O desenho (`world.ts`), sem luzes nem texturas na malha, um draw instanciado por grupo (vigas, ripas, nós, salas):

- **Vigas**: carvão e marrons em faixas ao longo do comprimento, creme numa faixa ou outra, bordas claras, rastros de luz quente que crescem com V. A luz das memórias continua vazando nelas.
- **Nós**: blocos escuros com moldura clara e fileiras de estantes acesas.
- **Salas**: madeira iluminada pela luminária, lombadas de livros na estante, a luminária acesa.
- **O domo**: um só vertex shader dobra a malha sobre a esfera fora de um raio plano (`flat`), que cresce de 0 em E até cobrir tudo em F. A curvatura some de dentro para fora e os quatro nós em volta do vão ficam onde estão. Até a boca ficar plana, a malha só aparece dentro da esfera (`clip`), sem atravessar a casca. Assim que a casca some, a boca perto do eixo (18 unidades, antes da dobra, `keep`) não é cortada: os quatro nós em volta do vão aparecem inteiros desde E, e só a malha distante continua recortada.
- **A esfera** (D): raio 60, topo na boca, três raios longe no largo e 3,6 no retrato (a três raios ela passava da largura de um celular de 390 px), casca carvão com costuras discretas, fenda marfim (cheia de luz enquanto é fina; larga, abre para a malha) e um brilho que passa da borda ao longo do plano da fenda. Estrelas em volta, que somem ao entrar.
- **As botas**: pernas e botas simples presas à câmera, em E, saindo por baixo até a costura.
- As memórias e a poeira ficam fora da esfera e só aparecem da boca para dentro.

## Degradação

- **Sem GPU ou WebGL por software:** F e G usam os stills da passagem (`public/images/passage/f-…`, `g-…`); da primeira memória ao primeiro computador, os stills de antes (`public/images/the-fall/stop-1…5`, o antigo `stop-0`, do título no alto do poço, não é mais usado). Um de cada vez, só no formato atual, só depois de o visitante entrar na cena, o anterior até o decode, sem resposta atrasada. Na costura, uma cópia da última imagem da Horizon (E, já decodificada) fica até F decodificar, então a tela nunca cai no degradê. A tela retrô continua abrindo.
- **Movimento reduzido:** a engine corta entre as paradas; sem giro, balanço, poeira andando ou rastros.
- **Celular, níveis de detalhe** (`PHONE` em `world.ts`): DPR 1,25, 480 pontos de poeira, 192 nós e 8 salas. A cada janela de 1 s medida, duas seguidas abaixo de 50 fps descem um nível: DPR 1, 240, 96 e 4; depois DPR 0,85, 120, 64 e 2, sem lente. O nível fica até o renderer ser liberado. No desktop a mesma regra, com números maiores (`DESKTOP`). Sem sombras dinâmicas; tudo compila no preto (`renderer.compile`).
- Nada é carregado ou antecipado em `/`: o mundo só é pedido quando a jornada chega à passagem.

## Aceite

- [x] Sete paradas, uma por gesto, com os pilotos B→C, C→D, D→E e F→G; liberam na hora em Work, âncora, Home ou End (engine).
- [x] Uma curva de V e uma de E para os dois atos; preto só entre 3,98 s e 4,28 s.
- [x] Costura sem frame perdido: o mesmo renderer nos dois lados.
- [x] Queda com meia volta, nivelamento por quaternion, freio, rebote com duas oscilações decrescentes e flutuar em G; navegação liberada a partir de G.
- [x] Sem GPU, movimento reduzido e níveis de detalhe no celular.
- [x] `lattice.test.ts` passa (o teste da queda livre olha agora até G).
- [ ] Medir os níveis de detalhe num celular médio de verdade (janelas de 1 s).
- [ ] Testar inércia real do iOS num iPhone (o simulador só recebe arrasto sintético).

## Fresta e traje (15/12/2026, pedido do Elias e plano do Astra em `reference/handoff/2026-12-15-queda-refino/PLANO.md`)

Os tempos abaixo estão no relógio do plano (T), com B1 e B2; o código desta cena continua no relógio antigo (s = T − 3, `docs/cenas/horizon.md`).

### O tesseract de longe

- **D.** A esfera (raio 60) ocupa 62% da altura no largo e 74% da largura no retrato, com o centro em (69%, 47%) e (50%, 45%): a distância sai da projeção pela lente de D (54° e 70°). O casco é grafite azulado (#15191F), com juntas de placas discretas em relevo, luz fria rasante do quadrante superior direito e o contorno de baixo perdido na sombra. O halo circular saiu.
- **A fresta.** De baixo à esquerda para cima à direita, 20° da vertical. Em D é um fio marfim de 1 a 3 px, interrompido por travessas, e três vazamentos âmbar de comprimentos diferentes saem para a esquerda, com poeira só nos feixes. De 8,5 a 9,5 s ela abre pelo meio primeiro, até 12% do diâmetro; os lábios mostram a espessura do casco (uma face interna a 2,2 unidades, cortada pela mesma fresta, com a mesma irregularidade) e um chanfro que pega a luz quente de dentro. Uma luz âmbar logo atrás do meio da fresta (a primeira estante) acende a malha que aparece pela abertura e some até F.
- **De 9,5 a 10,5 s** a câmera se aproxima em curva até a altura 30 e roll 16°; em 10,0 a fresta já ocupa metade da largura e os lábios saem pelos lados.
- **Malha contínua.** O recorte circular (`clip`) e o salto de `keep` saíram. Enquanto a casca existe, a malha dobrada fica afundada 2,5 unidades sob ela (`sink`), então nada atravessa a casca e não há globo recortado. Quando a casca sai, o domo se abre: o raio da dobra passa de 60 para 130 até E (`bendR`) e, além de 0,8 rad do topo, a malha segue pela tangente (`skirt`), sem costura. Em E a malha passa da esquerda, da direita e da base.
- **E→F.** Achata do centro para fora como antes; os quatro nós em volta do vão continuam no lugar. As quinas das vigas voltadas para a luz ganham bronze (#986B47) e as outras ficam escuras; cada plano mais distante perde contraste, e as ripas abaixo de um pixel se fundem no escuro.

### As pernas

- **De onde vêm.** A metade de baixo do viajante da Start ("Astronaut" de Jungle Jim, CC BY 4.0, modificado), recortada no Blender por `scripts/passage-legs.py`: as faces com peso médio dos ossos de perna acima de 0,5, soldadas, com o corte sob o quadril fechado, decimadas pela metade, sem coordenadas de textura (os materiais da perna são cores lisas) e com o rig Mixamo. São cerca de 9 100 triângulos e 341,6 KiB em `public/models/passage/legs.glb` (rodada 4 da conformidade), pedido só em /journey, quando o renderer do tesseract é criado (a partir de C). A atribuição continua a da Start.
- **Como aparecem** (`src/scenes/passage/legs.ts`). Numa cena própria, desenhada sobre a malha com a profundidade limpa, com luz quente lateral, um preenchimento frio fraco e as rugosidades do plano (tecido 0,85, esmalte 0,43, borracha 0,75, fita 0,90, ferragens 0,32). O modelo fica preso à câmera, com o quadril fora do quadro e as coxas cortadas pela base. As articulações giram em torno dos eixos do corpo (convertidos para o espaço de cada osso), porque os eixos locais do rig não coincidem com o eixo do joelho.
- **Onde.** O enquadramento foi ajustado na imagem desenhada: em E as pontas ficam em (38%, 60%) e (57%, 55%) no largo e (31%, 69%) e (66%, 61%) no retrato (alvo do plano: (40%, 60%) e (61%, 56%); (33%, 67%) e (68%, 63%)), com as joelheiras no terço inferior e o eixo do vão livre entre elas.
- **Movimento por T** (`legsAt` em `pose.ts`): entram por baixo de 9,7 a 10,3 s, quadril primeiro e botas primeiro no quadro; o joelho esquerdo dobra de 18 a 28° e o direito de 12 a 19° com 120 ms de atraso; as pontas abrem 7° e 11°; um balanço lateral de 3° volta 1° e assenta em E; de 10,65 a 11 s saem por baixo. Sem loop e sem fade.

### Diferenças do plano

- O joelho deste rig responde aos ângulos do plano escalados (cerca de 3,4 vezes no largo e 3,3 no retrato) para as pontas e os joelhos chegarem às posições pedidas; a forma do movimento (18→28°, 12→19°, atraso de 120 ms) é a do plano. O quadril acompanha parte da dobra.
- Não há oclusão assada nas dobras nem mapas novos: as pernas usam os materiais lisos do modelo. A geometria da Start residente não é reaproveitada; o legs.glb é pequeno e só é pedido a partir de C.
- As proporções da perna são as do modelo da Start; não foram esticadas.

### Conformidade do Astra na rodada 4 (15/12/2026)

- **Nada atravessa as placas fechadas.** Enquanto a casca existe, um fragmento da malha além da face interna da casca só fica onde a fresta já abriu (a mesma meia-largura em volta do mesmo meio que o shader da casca usa). O volume fica sob as placas até a borda delas passar, e a malha só sai pela abertura.
- **Vazamentos em leque**, cada um com ângulo, comprimento e largura próprios, com menos poeira; as travessas do fio têm passos irregulares, algumas finas, algumas ausentes.
- **A primeira sala** de verdade (piso, paredes, estante, mesa, luminária) fica logo dentro do casco, atrás do meio da fresta, mais iluminada que as da malha, e a luz âmbar dela vaza para as vigas em volta até F.
- **Em F menos linhas iguais:** menos faixas acesas nas vigas e mais fracas, fios de luz mais fracos, estantes dos nós mais acesas: os nós guiam o olhar.
- **Pernas.** A decimação no Blender não colapsa vértices na borda entre materiais (a lasca na faixa laranja vinha daí); o arquivo ficou com cerca de 9 100 triângulos e 341,6 KiB. Um preenchimento suave vindo do olho e um contorno quente de trás dão volume às joelheiras escuras, a borracha ficou um pouco mais clara, o tecido ganhou uma trama fina e as dobras escurecem por um termo de cavidade. O enquadramento foi refeito com a exigência de cada bota ficar livre do próprio joelho na tela (no retrato a esquerda ficava atrás dele): pontas em (39%, 60%) e (58%, 55%) no largo, (31%, 67%) e (64%, 62%) no retrato.

## O que continua de antes

- **Brechas e memórias** (26/11/2026): pequenos cenários 3D com luz própria, numa cor que o tesseract não tem, que vaza para as vigas (`memories.ts`), ao longo da diagonal, alternando lados. O primeiro computador espera no fim, de frente.
- **Fim** (26/11/2026): a íris pixelada abre na tela do primeiro computador, "LOADING...", "SAVE FILE · LATE 90S" e o menu de RPG ("CONTINUE", "NEW GAME"). O ano ficou "Late 90s" porque a data exata do primeiro computador não está confirmada.
- **Projeção** (revisão Astra de 12/12/2026): o aspecto vem do tamanho que a vista ajustou (`createView` em `view.ts`), certo desde o primeiro quadro de um renderer reconstruído.
- **Ritmo** (02/12/2026, #86): tudo sai do progresso que a engine passa; a suavidade vem do deslize.
- O cabeçalho segue com a base escura da Horizon até a íris abrir (`header-view.ts`).

## Histórico

- v1 (corredor de fios de luz com cartões) e v2 (poço de vigas listradas, tombo saindo do clarão branco) foram descartadas.
- v3 (26/11 a 14/12/2026): queda livre e navegação no mesmo caminho, a câmera tombando sem controle, o voo da Horizon como um corte pelo clarão único do palco (revisão Astra de 12/12/2026) e o título logo depois do branco.
- v4 (15/12/2026, #32, #34 e #35): a prova de movimento. A queda livre virou a passagem F → G, o clarão saiu em favor da costura com um só renderer, a malha ganhou boca plana, nós e salas, e o título foi para G.

## O corpo antes da malha (16/12/2026, análise do Astra em `reference/handoff/2026-12-16-queda-filme/ANALISE.md`)

D deixou de ser uma esfera vista de fora. Depois da troca no escuro a câmera fica alta sobre a casca, sem estrelas, o olhar descendo de 35° a 65° em D (`viewQuat`, `DIST`, `PITCH`, `AZ`, `ROLL` em `pose.ts`). De D a E ela desce sobre o topo da casca e o olhar vai a 80°, roll 8°; de E a F (na costura) vai a 90°, e daí em diante a queda é a de antes. Campo 60/78 em D.

- **A casca não mostra contorno.** As placas ficam no escuro; só a fresta e a luz dela nas placas ao lado aparecem. Em D a fresta é luz fria (`cold`), fora do eixo, abaixo e à esquerda das botas; aquece ao abrir para a primeira estante. Os vazamentos âmbar e as estrelas em volta da esfera saíram (código e geometria).
- **As botas entram antes da malha.** A esquerda de 7,35 a 7,95 s, a direita de 7,62 a 8,3 s (relógio do plano), cada perna pendurada fora do quadro até a sua vez (`inL`, `inR` em `legsAt`); joelhos com 120 ms de atraso e um balanço que assenta em D. Em D a única luz nas pernas é a fria, do lado da fresta; até E a luz quente da primeira fileira vem de baixo (`crack`, `row`). As pernas usam a luz próxima (E), não o ganho do mundo, então a costura do traje fica legível com o mundo a 0,08.
- **A malha aparece por fileiras** (`reveal`, `uReveal` no shader da malha): nada até 9,2 s, a primeira fileira até 9,7 s, as outras por paralaxe enquanto a câmera desce, tudo em F.
- **Uma luz quente na primeira memória em G**: a luz da memória de 2020 passa à cor quente e a 1,8 vez a potência até G, e as vigas em volta recebem a mesma (`warm`). Só muda cor e potência de uma luz que já existe, então nada compila em G.
- Sessão, pernas, malha, costura E–F e freada de G são os de antes. O modelo das pernas continua o da Start (recorte de `scripts/passage-legs.py`); as juntas já são cobertas pelo tecido do modelo. Os braços não entram em quadro no Ato II, então a bandeira não aparece aqui.

### Conformidade do Astra, rodada 1 (17/12/2026)

- **G em retrato.** No celular a mesa do primeiro programa (a primeira memória, a que esquenta) ficava fora do quadro. Em pé, o olhar em G se inclina 5 unidades (a 20 à frente) para ela (`PORTRAIT_LEAN` em `path.ts`, a mesma inclinação na pose de G e no `aim` do percurso antigo) e a inclinação dura até o olhar virar para a própria memória (de 0,43 a 0,49 do caminho), então ela não sai do quadro entre G e a parada dela. A luz dela vai a 2,6 vezes a potência (era 1,8), e a poeira, âmbar no resto do percurso, fica pálida e mais fraca em G para que a memória seja o único lugar quente; ela volta a esquentar até a memória.
- **O indicador de rolagem** da The fall tem uma sombra escura própria e letras um pouco mais claras, legíveis sobre as vigas claras de F e G.
- **Testes de jornada.** A costura passou a ser julgada pelo quadro composto: as duas camadas mostram a mesma imagem, e o que não pode pular é a soma do que aparece das duas (`transitions.test.ts`). As paradas da The fall começam em F (`beats.test.ts`), e as da Horizon seguem a passagem nova: a descida fecha pelo mesmo fator em cada gesto (distância em log), a frase do ponto sem volta vai até A, e no celular o rasante gira mais e usa uma lente mais alta no mesmo lugar. Das 16 falhas antigas da base, 15 continuam (fora desta rodada).
- **Stills.** Os da passagem foram refeitos (B2 com o reflexo, G em pé). Os da The fall não: `scripts/fall-stills.mjs` ainda conta as paradas de antes de F e enquadraria o computador errado.
