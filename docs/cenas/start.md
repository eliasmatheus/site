# Start

A primeira tela da jornada e a ponte até a órbita (issue #48). Quadros-alvo: 04, 05 e 05b em `reference/handoff/2026-11-29-concept-art/keyframes/` (fora do repositório). Plano visual do Astra em `reference/handoff/2026-12-14-lancamento/PLANO.md` e camadas em `assets/` com o `INDEX.md` (também fora do repositório).

## Paradas (`src/start/stops.ts`)

Desde 15/12/2026 (pedido do Elias, depois da versão aprovada pelo Astra) a Start é uma tela de seleção de personagem, como nos videogames: um preview do personagem e do mundo. A caminhada literal até o foguete saiu. Três paradas, um gesto (ou o "Start the journey") cada. Cada passo é um ponto de não retorno com a própria duração (`START_AUTOPILOT`); rolar para cima rebobina.

| Parada | Progresso | O que é | Piloto |
| --- | --- | --- | --- |
| Primeira tela (03) | 0 | Quem ele é e o convite | |
| Base (05 sem chama) | 0,5 | Personagem selecionado, jogo começando: as palavras saem, ele olha para a esquerda, gira em dois passos curtos de pivô (0,4 s) e sai do quadro pela esquerda, passada natural e pés no chão. Assim que ele sai, um mergulho curto no preto (0,14 s de ida, 0,16 s de volta) e a base à noite, o foguete na plataforma, sem chama | 1,6 s |
| Decolagem (05) | 1 | A câmera desliza de lado. O núcleo acende e ilumina por baixo as torres e o corpo, o vapor sai atrás das torres e baixo na frente, o reflexo desce pela água; de 42% em diante o foguete sobe acelerando até o nariz a 12% da tela (25% no celular) | 3 s |

O corte acontece quando ele já saiu: 1,2 s depois do gesto no desktop e 0,95 s no celular, onde ele começa mais perto da borda (`cut` em `launch.ts`). Na base e na decolagem, depois de 600 ms parado, aparece embaixo no centro, acima da área segura, uma seta fina e "Scroll to continue" (ou "Swipe up to continue" num aparelho de toque), em 200 ms. O próximo gesto a esconde; voltando a uma parada, ela volta. Sem botão novo. Na porta e em 0 o convite já existe (`.start-next` e `data-next` no controlador, `src/scenes/start/controller.ts`, com o CSS dele: nada disso pesa na landing).

Rolando para cima a partir da base, a imagem mergulha no preto, volta ao platô e ele entra de volta pela esquerda, gira e fica de frente, no lugar dele, com as palavras.

O gesto seguinte à decolagem é o voo para a Earth departure (`ARRIVE`): a lente inclina para cima atrás do foguete, vapor e praia saem por baixo, a chama vira uma brasa entre as estrelas e termina no motor da nave de anel. Ver "A emenda com a Earth departure".

Tudo sai do progresso, ida e volta: `src/start/walk.ts` (a saída) e `src/start/launch.ts` (o lançamento), TS puro, dizem onde está cada coisa em cada ponto. Nada corre num relógio próprio. A única espera é a do modelo 3D atrasado na primeira visita: até a base ele alcança a rolagem no ritmo do piloto (`catchUp`); depois dela a imagem está onde a rolagem está.

Saiu nesta rodada: a caminhada até a borda e a descida pela trilha (o passo para a torre, a câmera inclinando, a costa entrando sob a névoa, a moita cobrindo o viajante, a limpeza do terreno antigo), as camadas `path-wide.webp` e `path-tall.webp`, os stills A e B e os testes `launch.test.ts` e `walk.test.ts`, que descreviam essa descida. O que segue abaixo sobre a descida é histórico.

## Camadas

Quatro passadas no mesmo WebGL (`src/start/main.ts`), compostas num alvo e postas na tela uma vez (plano do Astra de 15/12/2026):

1. **O platô** (o shader de sempre): céu e terra pintados, estrelas reais (`skyTarget`, a mesma câmera celeste), mar, luzes da base. Desenhado sempre, até a saída para a Earth: atrás da costa ele é o céu. Da borda em diante a lente gira a câmera celeste junto com a pintura (as estrelas reais andam com as pintadas) e fecha nela de B para C. Acima do horizonte da costa a terra do platô vira o próprio céu dele (duas linhas logo acima do horizonte da pintura, bem desfocadas, com o trecho do Sol trocado pelo que há dos lados, para não virar um pilar de luz). O poente perde a luz de A até C: em B ainda há a faixa âmbar no horizonte, em C é azul profundo.
2. **A costa e a decolagem** (`src/start/coast3d.ts`), com a câmera perspectiva do viajante (30° na vertical, centro óptico no horizonte da costa). A costa é projetada no chão (praia, mar) e num fundo distante (os morros), a partir de um projetor que é a câmera em C: dali ela é a pintura pixel por pixel. Acima da linha do relevo (uma curva por formato em `launch.ts`, `ridge`, suavizada em 1 px) ela é recortada e o céu do platô aparece. Torres, bandeira e deck são planos cortados de `pad.webp` na profundidade da base; o foguete é um corpo de revolução do perfil de `rocket.webp` (núcleo e dois propulsores), com normais radiais. Vapor, jato, brilho e reflexo: ver "A decolagem".
3. **A frente** (`src/start/front.ts`), pré-multiplicada, só antes do corte: o viajante e o primeiro plano do platô (a copa da árvore, o capim, as pedras). Depois do corte ela e o viajante não são desenhados.
4. **O acabamento**, uma vez sobre tudo: o mergulho no preto do corte, a vinheta e um grão só.

O viajante 3D é renderizado no quadro da pintura estendido para baixo (`HERO_EXT`, 1,35: os pés dele ficam abaixo da pintura). Depois da borda ele continua andando no clipe (a distância acumulada move o clipe) e a passada de frente o põe na trilha: pés numa curva de chão, escala decrescente (geométrica de A a B, até 30% da altura dele em B ao topo da trilha). O chão 3D sob os pés (`ledge.ts`) some quando a trilha sobe.

A troca do platô para a costa acontece de A para B, ancorada na base: o platô desliza até a base dele ficar onde a plataforma da costa vai aparecer, e a costa vem junto, como um mundo só. Uma base por vez: a do platô sai com o platô, a costa entra sem plataforma e só então a plataforma aparece no mesmo lugar. A borda de baixo da pintura nunca aparece: a trilha sobe antes de a lente inclinar (`uncovered` no teste).

### Arquivos (`public/models/start/launch/`, do Astra, 14/12/2026)

| Arquivo | px | KB | Uso |
| --- | --- | ---: | --- |
| `coast-wide.webp` / `coast-tall.webp` | 1920×1080 / 1080×1920 | 168 / 141 | A costa à noite, sem base. Graduada de âmbar (B) a azul (C) no shader |
| `path-wide.webp` / `path-tall.webp` | 1600×640 / 900×960 | 87 / 71 | A trilha e o capim de 04, com alfa, encostada embaixo (71% ou 54% da tela) |
| `pad.webp` | 768×512 | 53 | Torres vermelhas e brancas, bandeira, luzes fixas |
| `rocket.webp` | 128×640 | 14 | O foguete branco, motores embaixo |
| `light.webp` | 512×1024 | 20 | Atlas: só o jato (256, 0, 256, 512, motor no alto) é usado agora. Lido com mipmap, oito texels para dentro da célula |
| `vapor-32.webp` | 256×128 | 57 | Do Astra (15/12/2026): ruído periódico em três campos, WebP sem perdas. Remontado num `Data3DTexture` 32³ (fatia z na coluna z % 8 e linha z / 8, do canto de cima à esquerda, sem conversão de cor nem inversão), repetido e com filtro linear. R é a densidade; G e B deslocam a amostra em até 0,08 do volume |

`steam-back.webp` e `steam-front.webp` saíram: o vapor é volumétrico.

Encaixes (do `INDEX.md`, em `launch.ts`, `WIDE` e `TALL`): pés em B a (34%, 87%) ou (50%, 94%); a trilha seguida até x local 49% ou 96%, a moita a partir de x local 700 ou 600 (só a borda direita do caminho cobre o viajante, porque o chão também é opaco); centro de baixo da plataforma em C e D a (68%, 54,3%) ou (64%, 57,1%), altura 21,5% ou 13,9% da tela (guardado em pixels da costa, para valer em qualquer proporção); foguete no centro da plataforma, motores a 88% da altura dela, altura 92% dela.

Carga: nada na landing e nada antes do primeiro gesto na cena. Na primeira vez que o progresso passa de 0, o renderer pede só a forma de tela em uso: costa, trilha, plataforma e foguete (322 KB largo, 279 KB alto), depois a ignição (o atlas da luz e o volume do vapor, 77 KB). No total, 399 KB largo ou 356 KB alto por visita. Até as camadas de um passo estarem decodificadas e na GPU, a imagem segura o último passo que consegue desenhar (a borda, depois o embarque) e congela o tempo daquele trecho; quando elas chegam, a imagem segue dali no ritmo do próprio passo, sem recuperar o atraso num quadro. Mais de um passo atrás (voltando da Earth, por exemplo), os stills cobrem e a imagem vai direto ao ponto da rolagem. Se uma camada falha, os stills assumem para sempre. Uma tela que muda de forma pede a outra variante.

### A decolagem (C → D, 3 s)

Tudo é função do progresso, lido como o tempo que o piloto já tocou do passo (`stepTime` em `walk.ts`: a engine desliza de parada a parada como um smoothstep no tempo). Por isso volta igual ao rolar para cima.

- **Câmera.** Desliza de lado até a base andar 1% da largura (a praia próxima anda uns 4%, os morros quase nada). O horizonte fica parado e as verticais continuam verticais (o centro óptico muda, a câmera não gira).
- **Núcleo, de 0 a 20%.** Acende e ilumina por baixo as torres, o deck e o corpo do foguete, caindo com a distância. O halo do atlas saiu: o brilho agora é contínuo, com dithering, sem anéis.
- **Vapor, de 10% a 100%.** Três volumes (dois atrás das torres, um baixo na frente, este 0,25 s depois), integrados em meia resolução, 12 amostras por raio (8 no celular), pelo `vapor-32`. As bordas dos elipsoides são comidas pelo ruído em duas oitavas. Advecção para os lados junto ao chão e para cima nas bordas, núcleo âmbar por dentro, sombra azul da noite. Continua enrolando depois que o foguete passa pelas torres.
- **Subida, de 42% a 100%.** Aceleração contínua a partir do repouso, o jato preso ao motor, até o nariz a 12% da tela (25% no celular).
- **Reflexo.** Só na água (onde a cor da costa é mar, não areia nem espuma), do pé da base até a margem próxima, quebrado pelas ondas pintadas na própria costa e pelo `sea-flow` do platô.

Sem GPU e com movimento reduzido nada disso roda: os stills A a D (refeitos em 15/12/2026) cobrem.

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

Do plano de 15/12/2026 (Start e lançamento):

- **A árvore ficou** (decisão do Elias, 15/12/2026, no lugar da seção 01 do plano): a copa voltou e só a folhagem foi consertada. Ela é lida com o alfa e os mipmaps originais (sem o reforço de contraste que endurecia as folhas pequenas) e ondula pouco, nos pixels da própria pintura: nada no tronco, um ou dois pixels nas pontas dos galhos. No celular a cópia semitransparente presa no topo saiu: a copa fica no lugar dela e se dissolve na noite junto com o topo da pintura (quase não aparece). A placa de espera ganhou o `fg.webp` (parado), no mesmo lugar, para a copa não surgir na troca. Essa camada é posta pelo controlador (o CSS dele chega com o código da cena, não com a landing) e o arquivo não entra no `preload`: nada da jornada é pedido antes de entrar.
- **O pivô** é IK de duas juntas nas pernas sobre o clipe de respiração (`turnOnFeet` em `main.ts`): os pés seguem a pose de `walk.ts`, o pé de apoio gira sobre a planta no lugar, o quadril passa uns 4,5 cm para o lado dele e desce um pouco. Não há clipe de passo novo.
- **A revelação da costa** é uma frente em tela, de baixo para cima, com névoa, que depois do horizonte continua até o alto da tela: torres e foguete entram com ela, na mesma máscara que apaga a base pintada do platô.
- **O céu do platô atrás da costa** não é o céu original abaixo do horizonte dele: é uma faixa feita de duas linhas do céu logo acima do horizonte, desfocadas. Sem isso a terra dele apareceria entre o céu e a costa.

Da #48:

- Em B a base fica a cerca de 70% da largura num desktop 16:10, não 78%: com esta costa, mais à direita abriria um buraco à esquerda. A compressão da lente de B para C é então quase só o zoom (0,92 para 1) e a saída da trilha. No celular a costa só desliza até onde cobre a tela, e a base fica a uns 56% em vez de 50%.
- A troca do platô para a costa é uma dissolução ancorada na base, não um casamento de perspectiva: as duas pinturas não têm a mesma câmera. A trilha cobre a borda de baixo, mas o céu e o mar se fundem.
- O reflexo era recortado abaixo da plataforma; desde 15/12/2026 ele usa a cor da costa como máscara de água.

## Revisão Astra da #132, rodada 1 (14/12/2026)

- **Volta da Earth com GPU:** a Start solta o contexto quando a Horizon o pega, e o último quadro dela virava o still (o céu vazio do fim da inclinação). Na volta, esse céu aparecia, depois o poente (o renderer reconstruído ainda sem as camadas) e a base apagada. Agora o renderer marca `data-caught` só quando desenha o passo pedido; sem isso, os stills A a D cobrem a cena, e na saída para a órbita eles apagam junto com o jato. A inclinação também afunda a costa só até 35% da tela (`DEPART_DROP`), nunca um céu vazio. Medido com GPU, voltando da Horizon até D: luma mínima 0,128 no desktop e 0,142 no celular (antes, cerca de 0,06), sem quadro do poente.
- **Um foco de motor:** o jato e o halo apagam de 0,02 a 0,12 do voo (`JET_OUT`) enquanto a brasa acende no bocal; ela só sai para o motor da nave depois (`EMBER_GO`, 0,14 a 0,38). Sem GPU o still D apaga no mesmo trecho.
- **Reflexo só na água:** termina na linha da costa abaixo da plataforma (`shore`, 990 px da costa larga e 1400 da alta), com fade no último décimo. Os stills D foram reexportados.

## Revisão Astra da #132, rodada 2 (14/12/2026)

- **Um quadro opaco por vez:** quando os stills estão na tela (sem GPU, ou com a pintura ainda sem alcançar o passo), a placa e o canvas da pintura não são desenhados a partir de A. Os stills dissolvem como um quadro só (o contêiner), então na saída para a órbita nem o viajante no poente (sem GPU) nem a base de um quadro congelado (volta com GPU) aparecem por baixo.
- **A brasa no recorte do still:** o still D é a cena a 1600 por 900 (ou 900 por 1600), recortado em cover e centrado. Com os stills na tela, a brasa nasce no bocal desse recorte (`stillNozzle` em `launch.ts`), não no da cena ao vivo: a 1440 por 900 são 28 px de diferença. `stills.test.ts` confere nas próprias imagens que o jato desce desse bocal.

## Revisão Astra da #139 (15/12/2026)

- **Terreno antigo na descida:** a terra do platô acima do horizonte da costa agora some sob a mesma frente que traz a costa, adiantada pela altura entre os dois horizontes (e mais duas larguras da névoa): quando a água da costa chega ao horizonte, não sobra praia nem base antiga acima dela. Abaixo do horizonte, o terreno antigo que a frente de limpeza passou e a costa ainda não cobriu fica sob a névoa (sem as luzes da base). A faixa do céu é a linha logo acima do horizonte do platô, nítida onde encontra as nuvens e cada vez mais desfocada até o horizonte da costa.
- **Jato:** para no deck (linha 478 de `pad.webp`); não atravessa mais a ilha nem a água. O reflexo é só o do shader da água.
- **Indicação com camadas atrasadas:** o timer de 600 ms só começa quando a imagem desenhada chegou à parada (`arrived` em `main.ts`, que avisa o controlador quando chega). Com as camadas atrasadas 11 s, ela não aparece em A segurada nem durante a caminhada retomada; aparece ao chegar em B.
- **Placa presa em execuções simultâneas:** reproduzido com três sessões ao mesmo tempo num `http.server` do Python: as falhas de rede dele sob concorrência (`ERR_CONNECTION_RESET`) derrubavam o import do controlador, uma textura da pintura ou o modelo, e nada pedia de novo, então a cena ficava na placa para sempre. Agora o controlador pede de novo o módulo da pintura, e a pintura pede de novo imagens, modelo, camadas e volume (três tentativas, depois os stills). O import do próprio controlador, feito pelo `Stage.astro`, ficou sem nova tentativa (e, no Chromium, repetir um import dinâmico que falhou não busca o arquivo de novo, então a nova tentativa do módulo da pintura pelo controlador vira uma requisição só e cai nos stills): ela custava 36 bytes no script da landing (142.228 contra 142.192), e a landing não pode piorar. Fica para o Elias decidir. Com `astro preview`, 12 de 12 sessões ficaram prontas, quatro de cada vez, gravando, uma rodada com CPU 4x mais lenta. Quando o próprio script da página não carrega, não há o que recuperar sem recarregar.
- **Prefetch perto da porta (herdado):** ao chegar perto da porta, a intenção já pede o controlador, o three.js, `bg.webp`, `traveller.webp` e o still da Horizon (`engine.ts`, #98). Fica como está, fora do escopo; as camadas novas e o `fg.webp` da placa esperam a entrada.

## Revisão Astra da #139, rodada 3 (15/12/2026)

- **Tela preta depois das tentativas:** quando os stills assumem (uma camada que nunca chega, ou máquina lenta), a montagem para de desenhar e nunca mais marca `data-caught` (`handOver` em `main.ts`). Antes, o quadro seguinte punha `data-caught` de novo: os stills sumiam e o canvas continuava escondido por `data-still`. Com `pad.webp`, `light.webp` ou `bg.webp` abortados nas três tentativas, A a D mostram os stills nos dois tamanhos.
- **Indicação sobre os stills:** quando os stills são donos da imagem (sem WebGL, fallback, movimento reduzido ou pintura mais de um passo atrás), a parada é a da rolagem; a checagem de chegada vale só para a pintura viva.
- **Bordas do primeiro plano na descida:** os blocos recortados do `fg.webp` (encosta à esquerda, canto embaixo à direita) só combinavam com o platô; agora somem sob a mesma névoa da clareira, um pouco à frente dela (`front.ts`).

## Tela de seleção (15/12/2026, pedido do Elias)

- Stills: dois por forma, `still-base-*` e `still-lift-*` (`scripts/start-stills.mjs`). Sem GPU, a base dissolve sobre a placa no fim da saída (progresso 0,36 a 0,48) e a decolagem sobre o próprio passo; com movimento reduzido os pilotos são cortes e os stills também.
- Carga: na primeira vez que o progresso passa de 0, a costa, a plataforma e o foguete (sem a trilha), depois a ignição. Enquanto não chegam, a imagem segura o platô vazio logo antes do mergulho (`holdFor` em `launch.ts`).
- A landing não piorou: `perf/measure.sh`, mediana de 5, score 100, LCP 904 ms, 142.079 B (o script do palco e o CSS da Start ficaram menores).


## Noite costeira (15/12/2026, direção do Astra escolhida pelo Elias)

Direção em `reference/handoff/2026-12-15-start-igloo/` (`YSURIA.md`, "Revisão da Start"; `ANALISE.md`, "Folhagem"; assets e `LEIAME.md` em `assets-noite/`, todos fora do repositório).

- **Hierarquia.** No repouso só o nome, "Software engineer · Brazil" e "Start the journey →", embaixo à esquerda nos dois tamanhos, na Space Grotesk que o site já carrega. Saíram a ficha (Origin, Home, Current quest, Skills), o capítulo ("To the stars") e o segundo link de Work; Work fica no cabeçalho. O link tem 44 px de altura e contorno de foco. Cores do Astra: nome `#F7F4EC`, apoio `#CFD9D8`, ação `#FFDCAC` (hover `#FFF2D8`, foco `#FFD28A`), sombra local `#020B0E` a 65%. O texto some no primeiro quarto da saída (durante o pivô), antes de ele andar sobre a região dele. A Start não importa mais Cinzel nem Fraunces: o CSS da landing ficou 606 B (gzip) menor. A indicação "Scroll to continue" usa a mesma sans.
- **Folhagem.** Toda planta do platô é pintura (`fg.webp` novo, uma copa e uma faixa baixa com alfa limpo). O capim instanciado não é criado no platô (`createLedge(..., false)`); `grass.ts` continua para o laboratório. Sem capim, o chão termina 1,5 m atrás dele (antes 2,9 m), para a borda não aparecer acima da faixa pintada; o chão ficou verde-escuro quase preto e com a luz da noite. A pedra isolada à direita saiu; as outras ficam afundadas. A placa CSS não recebe mais a `fg.webp` por cima: `traveller.webp` já traz o viajante e a folhagem juntos.
- **Luz.** A receita do Astra (`NIGHT` em `main.ts`): hemisfério `#9C8FB8`/`#3C2A1A` 0,35; preenchimento frio `#8F9CD6` 0,62; chave âmbar `#FFA864` 9 atrás dele, à direita e baixa; recorte `#FFC48A` 6; rebote `#C98A52` 0,5; env 0,14 sobre o fundo novo e exposição do viajante 0,65. Na pintura, a névoa do vale ficou fria (0,08, 0,20, 0,23, mistura até 0,1), o véu do pôr do sol saiu, os brilhos aleatórios do mar caíram de 0,8 para 0,12 e as luzes da base foram para as posições da pintura nova, com 40% da intensidade. No celular, o degradê do topo (`#01090f`, `#02141d` em 40cqh, transparente em 51cqh) passou para cima do viajante na placa, e a noite do shader usa as mesmas cores.
- **O reflexo da base no visor.** Um ponto pequeno só no material do visor (`visorGlint`), refletindo a direção da base na pintura, sem passe novo e sem luz no resto do traje. Ele reforça o ponto especular que a chave já desenha no mesmo lugar, anda com a cabeça e apaga quando a cabeça vira para a esquerda (a força segue a direção do olhar). Sem partículas.
- **O corte.** Abre perto da plataforma acesa, o que ele estava olhando (`close` em `launch.ts`: 1,45 no desktop, 1,3 no celular), e a lente se abre para a costa inteira nos primeiros 40% da decolagem, antes de o foguete subir (`CLOSE_OUT`). Pivô, caminhada curta, corte em 1,2 s e 0,95 s, clique igual à rolagem, indicação de rolar e volta não mudaram. Os stills da base foram regerados com esse enquadramento; os da decolagem são os do Astra (já compensam a brasa). `start-stills.mjs` agora esconde a barra de desenvolvimento do Astro.
- **Landing.** Build de produção, cache frio, cinco pares alternados de Lighthouse mobile em `/`, main `ec248cf` contra esta branch: score 100 e 100, LCP 906 e 908 ms (medianas), CLS 0 e 0, TBT 0 e 0, 142.130 e 141.314 B, 9 e 9 requisições, as mesmas URLs.

O que difere da direção: o enquadramento do celular continua o de antes (pintura em 60% da altura, capacete perto da metade da tela), porque aumentar o viajante alongaria a saída; o desktop também mantém a posição atual, como o Astra pediu para testar primeiro. A base da costa depois do corte é a do lançamento (torres vermelhas e brancas, bandeira), não a da pintura da seleção.

### Conformidade da #140, rodada 1 (15/12/2026, Gemini no lugar do Astra)

Relatório em `reference/journal/capturas/2026-12-15/start-noite/gemini/REVISAO.md`; gravações novas em `start-noite/r2/`.

- **B1, contraste no celular.** A sombra atrás do texto ficava atrás do canvas (o `::before` com `z-index: -1` caía no contexto do palco); agora `.who` tem `isolation: isolate`. No celular a pintura ocupa 90% da altura (`ph`), com o viajante cortado na mochila (`hx` −12%) e a base a 92% da largura (`bx`): o capacete fica perto de 35% da altura. Atrás do texto, o chão escurece em toda a largura até o fim da tela. Pior pixel atrás de cada linha: de 8,7:1 a 12,5:1 no celular (com WebGL e na placa sem GPU), de 7,2:1 a 13:1 no desktop e em 960 × 900.
- **B2, o texto na saída.** Some em um décimo do passo (0,31 s), dentro do pivô de 0,4 s; os links saem junto (`data-walked` a partir de 0,1).
- **D1, a base no visor.** O ponto quente embaixo no vidro é o reflexo da luz de rebote. Ela e o reflexo da pintura no visor (35%, só no vidro) seguem a direção da cabeça: o ponto anda quando ele vira e apaga quando ele olha para a esquerda. O brilho por shader da rodada anterior saiu (quase não aparecia).
- **D2.** "Scroll to continue" tem uma sombra local: 5,3:1 sobre a espuma no desktop, 12:1 no celular.
- **D3.** Uma pintura noturna não passa mais pela transição antiga do poente para o índigo: o céu petróleo continua atrás da costa depois do corte. Os stills foram refeitos; a compensação da brasa nos de decolagem (19 px no largo, 10 no alto) está agora no `start-stills.mjs`.
- **D4.** Os pretos do viajante sobem para o petróleo da noite (`front.ts`), não para o malva do poente.
- **D5.** Nome menor (até 3 rem) e mais à esquerda (3vw). Em 960 × 900 ele ainda passa sobre a perna, sobre a sombra.
- **O1 a O3.** `rocks.glb` não é mais baixado no chão curto; o fundo residual e as variáveis de dourado saíram.
- **Landing:** cinco pares alternados contra a main, medianas iguais (score 100, LCP 905 ms, CLS 0,0072, TBT 0), 141.314 contra 142.130 B, as mesmas 9 requisições.

A placa de espera (`traveller.webp`) ainda tem os pretos do render do Astra; a diferença para o 3D aparece só na troca.
