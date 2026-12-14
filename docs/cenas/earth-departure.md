# Earth departure (05b): a partida da Terra

Quadros-alvo: `05b-earth-departure-desktop.jpeg` e `05b-earth-departure-phone.jpeg` em `reference/handoff/2026-11-29-concept-art/keyframes/` (fora do repositório). Revisão e ficha de camadas em `REVISAO-2026-12-10-GEMINI.md`, na mesma pasta.

## Intenção

Um respiro depois da largada. A nave de anel deixa a órbita próxima da Terra em silêncio, entre a decolagem (a Start, que termina com o foguete no ar, quadro 05) e o planeta em contraluz (a Horizon). Sem quest. É o primeiro plano no vácuo e abre as barras de cinema do Ato I no desktop.

## Decisões do Elias que valem aqui (10/12/2026)

- Órbita próxima. No desktop, a curva da Terra no quadrante inferior direito e o terço esquerdo livre para o texto.
- No celular, a Terra sobre a América do Sul e o litoral norte do Brasil; a costa de Alcântara com terra à esquerda e mar à direita.
- A nave de anel é pequena, igual à do 07 (é o mesmo desenho, `src/scenes/ship.ts`, que a Horizon usa).
- Letterbox no desktop do 05b ao 09, entrando suave na saída do 05. No celular não existe (a Horizon também perdeu as barras finas que tinha no celular).
- Clicar no botão tem o mesmo efeito que rolar (vale pelo pacer: o "Start the journey" anda um gesto; o `href` agora aponta para `#earth`).

## Beats (`src/scenes/earth/beats.ts`)

Três paradas, um gesto cada:

1. `ARRIVE` (0,14): a Terra perto, a nave saindo do limbo. "Leaving home."
2. `DRIFT` (0,5): a nave se afasta, a Terra recua. "It gets small fast."
3. `REST` (0,86): o repouso, sem texto. A Terra menor (cerca de 0,86 do tamanho), a nave pequena no escuro.

### Os voos: uma dissolução em tela cheia, pelo preto (revisão da PR #107, 12/12/2026)

Antes, os voos para dentro e para fora da cena eram os da engine: a camada voava em profundidade como um cartão de cantos arredondados sobre a vinheta do palco. Na entrada, a Terra acesa aparecia como cartão com o título do Start por cima; na saída, o escuro do CSS só chegava perto do fim, e a Horizon surgia como um cartão flutuante com o título. Parecia uma página rolando.

Agora a cena tem `dissolve: true` no registro (`src/engine/layers.ts`, coberto por `layers.test.ts`): nos voos de e para ela, nos três modos (desktop, celular, reduced motion), as duas camadas ficam paradas em tela cheia, sem transform nem cantos, a de trás sempre inteira. A cena com `dissolve` é dona do escuro:

- **Entrada (da Start, desde a #48, 14/12/2026):** sem preto. Na primeira metade do voo a Start some por cima da Terra já acesa (o `.dark` não tem mais parcela de entrada, nem sobre o still). A Start toca a própria saída nesse meio voo (a lente inclina atrás do foguete, ver `docs/cenas/start.md`) e a brasa do palco leva a chama até o motor da nave no primeiro quadro (`driveAt` em `frame.ts`). A nave da Terra espera a brasa chegar: o still da nave e o canvas dela seguem `--d`, o deslocamento da câmera que a engine passa a cada camada, e só aparecem no último décimo da primeira metade, quando a brasa apaga no motor. Na segunda metade a Terra toca o que vem antes de `ARRIVE`: as barras fecham até a primeira parada, e "Leaving home." espera a nave se distinguir (`LINE_IN`, 0,1). Antes havia, no meio desse voo, um trecho de tela preta (4 de 41 posições abaixo de 0,04 de luma no desktop, 5 de 41 no celular).
- **Saída (para a Horizon):** na primeira metade a Terra fica inteira enquanto toca o que vem depois de `REST` e escurece até 0,72 (`FADE_OUT`, 0,88 a 0,97; o progresso chega a 1 no meio do voo). Na segunda metade ela some e revela a primeira parada da Horizon, já com o título e as barras.

O Saturno amanhece depois, no gesto seguinte, no mesmo lugar onde estava a Terra (massa à direita, terço esquerdo livre). Um corte seco Terra → Saturno exigiria que a primeira parada da Horizon abrisse acesa, o que desfaria a abertura no escuro de 09/12; fica registrado como opção.

### Letterbox contínuo do 05b ao 09

As barras da Terra e as da Horizon têm o mesmo tamanho (2,39:1, só desktop, sem reduced motion). A Horizon agora já abre com `data-cutscene` no markup e o controlador o mantém até a boca do wormhole (`p < MOUTH_AT`): as barras ficam do título da Horizon até o mergulho no túnel (09), sem sair no meio. Antes elas só apareciam com o planeta aceso e saíam no caminho para o wormhole.

O escuro e as barras saem direto do `--p` da engine em CSS (`Earth.astro`), então tocam com o scroll nos dois sentidos, sobre o still e sobre o renderer.

## Câmera e luz (`frame.ts`)

A Terra é uma esfera de raio 1 em eixos geográficos. A câmera fica sobre um ponto da superfície e olha para fora do centro, de modo que o disco caia embaixo à direita. Dois enquadramentos, `WIDE` e `TALL`, misturados entre 0,7 e 1,3 de proporção:

- Desktop: sobre 17° S, 41° W, a 4 raios, teleobjetiva (`fov` 0,293). O disco tem 0,88 altura de raio e o centro fora da tela embaixo à direita, como no quadro.
- Celular: sobre 24° S, 57° W, a 7 raios, norte para cima, disco de 0,5 altura de raio com o centro abaixo da tela. A América do Sul aparece quase inteira (Caracas, Recife, Lima e o Rio na tela, testado), com o Caribe junto ao limbo.
- Alcântara: fica na boca da baía de São Marcos, com o continente a oeste e o mar aberto a leste. Com o norte para cima, oeste é esquerda e leste é direita. O teste lê o próprio mapa (um ponto de terra a oeste, um de mar a leste) e exige que, na tela, o mar fique à direita da terra e que essa separação seja principalmente horizontal (mais que o dobro da vertical), em todas as paradas. Na versão anterior a costa aparecia com o mar em cima e a terra embaixo, e o teste aceitava isso.
- O recuo é a câmera subindo (4 → 4,64 e 7 → 8,14 raios), a uma taxa constante por beat, inclusive nos voos.
- O Sol fica parado no mundo, vindo de perto da câmera, de cima e da direita: a face quase toda de dia, como no quadro (antes, uma faixa escura larga cobria o terço esquerdo do disco e a terra ao lado ficava bege). O brilho âmbar fica no limbo em cima à direita (`glowAt`, 72° no desktop e 58° no celular): direção de arte, não de física, curto e quente, sem risco anamórfico (que é do 06).

## Camadas

- **Estrelas:** o catálogo real da Horizon (`horizon/starfield.ts`), escondido atrás da Terra; ganhou uma chave para não escurecer estrelas atrás de anéis que a Terra não tem, e um `dispose`.
- **Terra:** um programa de tela cheia em WebGL1 (`shader.ts`): raio contra esfera, o mapa (chão + nuvens), terminador suave, brilho do Sol no mar aberto, névoa azul até o limbo.
- **Atmosfera:** a casca fina fora do limbo, prata-azulada do lado do Sol e apagada na sombra.
- **Nave:** o desenho 2D da Horizon em versão de perto (`detail` em `src/scenes/ship.ts`): anel grosso com quatro raios e o cubo, a espinha passando do anel até o módulo do motor, o bocal e uma chama curta e quente que respira. O anel gira (uma volta a cada 40 s). No desktop o motor fica à direita, voltado para a Terra, e a nave sobe para a esquerda; no celular o motor fica à esquerda e ela sobe para a direita, como nos quadros. Na Horizon (06 e 07) a nave continua no desenho simples, pequena.
- **Moldura e texto:** HTML e CSS.

## O mapa (`texture.ts`, `scripts/earth-texture.mjs`)

Blue Marble da NASA, domínio público, das cópias da Wikimedia Commons:

- chão, sem nuvens (24000×12000): https://commons.wikimedia.org/wiki/File:Whole_world_-_land_and_oceans_12000.jpg (arquivo: https://upload.wikimedia.org/wikipedia/commons/8/8f/Whole_world_-_land_and_oceans_12000.jpg; origem: NASA Visible Earth, https://visibleearth.nasa.gov/view_rec.php?vev1id=11656);
- nuvens (8192×4096): https://commons.wikimedia.org/wiki/File:Land_ocean_ice_cloud_hires.jpg (arquivo: https://upload.wikimedia.org/wikipedia/commons/6/6b/Land_ocean_ice_cloud_hires.jpg).

O site credita discretamente: "Earth: NASA Blue Marble", em letra pequena no canto inferior direito da cena (`src/content/earth.ts`). O script recorta só o que cada enquadramento vê, com folga para a deriva, e guarda as nuvens no alfa (como céu limpo, para o WebP não borrar o chão; com `exact`). Dois arquivos, potência de dois para ter mipmaps:

| Mapa | Tamanho | Recorte | Orçamento | No ar |
| --- | --- | --- | --- | --- |
| `day-tall.webp` (proporção < 4:5) | 1024×1024 | 124° W a 20° E, 62° N a 48° S | 320 KB | 309 KB |
| `day-wide.webp` | 2048×1024 | 136° W a 32° E, 64° N a 34° S | 640 KB | 572 KB |

Cada visitante baixa um só. `frame.test.ts` confere que todo ponto em cena, em nove proporções de tela e em todo o progresso, cai dentro do mapa da proporção, com 2° de folga (a deriva da Terra vai e volta 2°, para nunca sair do mapa). O script falha acima do orçamento.

Carga: só quando o renderer é construído, o que exige a jornada e a cena na tela (a landing nunca pede; `landing-intent.spec.ts` inclui `/images/earth` e `/textures/`). Decodificação fora da main thread; o envio para a GPU (com mipmaps) só com a imagem parada há 0,3 s. Até o mapa subir, o still fica por cima do canvas. Se o arquivo falhar, o still fica. Uma tela que muda de forma (tablet girado) pega o outro mapa, trocado quando sobe.

## Still e fallback

`public/images/earth/first-frame-wide.webp` (58 KB) e `-tall.webp` (44 KB): o próprio primeiro quadro do renderer, salvo, com a nave numa camada à parte (`ship-wide.webp` e `ship-tall.webp`, de `scripts/earth-ship-layer.mjs`), que some de 0,92 a 0,97 do progresso como a nave do canvas. É o que aparece antes do renderer, sem WebGL, com WebGL por CPU e sem JS. Com JS, a imagem só é pedida quando a câmera chega a uma cena de distância (o controlador marca `data-near`; antes disso o CSS não tem `background-image`), então o palco acordando não a baixa antes da hora.

Depois de uma remontagem, até o mapa voltar à GPU, a nave não é desenhada: o still do quadro anterior fica sozinho, com a nave dele (antes, a nave nova aparecia por cima do still velho).

## Regras do engine

- Um renderer por vez: `gl: true`, `onBuild`/`onFree`/`onRest`; a remontagem espera o voo assentar (`settle`); o último quadro vira still no `onFree`.
- Liberação: programa, shaders, buffer, mapa(s) e estrelas apagados antes de perder o contexto.
- Governador de qualidade: o mesmo da Horizon (`horizon/quality.ts`), só resolução (1 no desktop, 0,85 no toque, até 0,4).
- Reduced motion: nada corre no relógio (anel, motor, deriva parados) e um quadro igual não é redesenhado; sem barras (como a Horizon), sem clarão.

## Aceite

- [x] Composição dos quadros 05b no desktop e no celular (testes de geometria).
- [x] Três beats, sem quest, botão = rolagem.
- [x] Letterbox só no desktop, do 05b ao túnel.
- [x] Assets só na jornada, com orçamento e fallback.
- [ ] Medir num iPhone real.

## O que ainda difere dos quadros

- A Terra é física. No desktop os continentes ainda ficam maiores do que no quadro, que mostra meio globo (das Américas à África) num disco do mesmo tamanho; aparecem o Caribe, o norte da América do Sul, o Atlântico e a borda da África. No celular a América do Sul aparece quase inteira, mas o disco é um pouco menor que o do quadro (0,5 contra 0,6 altura de raio) para ela caber na largura.
- A nave é desenhada em 2D: tem espinha, módulo e chama, mas não o volume nem a luz do quadro. Na Horizon ela segue no desenho simples.
- O céu em volta do brilho âmbar fica um pouco mais claro que no quadro.
- A saída para o 06 escurece até 0,72, nunca até o preto (ver "Os voos"). A Horizon está sendo refeita em outra PR.
