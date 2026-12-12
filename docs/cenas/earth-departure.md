# Earth departure (05b): a partida da Terra

Quadros-alvo: `05b-earth-departure-desktop.jpeg` e `05b-earth-departure-phone.jpeg` em `reference/handoff/2026-11-29-concept-art/keyframes/` (fora do repositório). Revisão e ficha de camadas em `REVISAO-2026-12-10-GEMINI.md`, na mesma pasta.

## Intenção

Um respiro depois da largada. A nave de anel deixa a órbita próxima da Terra em silêncio, entre a caminhada até a torre (a Start, que termina no escuro) e o planeta em contraluz (a Horizon). Sem quest. É o primeiro plano no vácuo e abre as barras de cinema do Ato I no desktop.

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

No voo de chegada (o que vem antes de `ARRIVE`) a imagem sai do escuro que a caminhada deixa (`FADE_IN`, 0,12) e as barras fecham até a primeira parada. No voo de saída (depois de `REST`) a imagem volta ao escuro (`FADE_OUT`, 0,88 a 0,97), que é como a Horizon abre; o Saturno amanhece no mesmo lugar onde estava a Terra (massa à direita, terço esquerdo livre), com as barras do mesmo tamanho (2,39:1). Ou seja: o match-cut passa por um instante de preto. Um corte seco Terra → Saturno exigiria que a primeira parada da Horizon abrisse acesa, o que desfaria a abertura no escuro decidida em 09/12; fica registrado como opção.

O escuro e as barras saem direto do `--p` da engine em CSS (`Earth.astro`), então tocam com o scroll nos dois sentidos, sobre o still e sobre o renderer.

## Câmera e luz (`frame.ts`)

A Terra é uma esfera de raio 1 em eixos geográficos. A câmera fica sobre um ponto da superfície e olha para fora do centro, de modo que o disco caia embaixo à direita. Dois enquadramentos, `WIDE` e `TALL`, misturados entre 0,7 e 1,3 de proporção:

- Desktop: sobre 17° S, 41° W, a 4 raios, teleobjetiva (`fov` 0,293). O disco tem 0,88 altura de raio e o centro fora da tela embaixo à direita, como no quadro.
- Celular: sobre 32° S, 46° W, a 4,5 raios. Alcântara fica no meio da tela, com a costa lendo terra à esquerda e mar à direita (testado).
- O recuo é a câmera subindo (4 → 4,64 e 4,5 → 5,22 raios), a uma taxa constante por beat, inclusive nos voos.
- O Sol fica parado no mundo, vindo de cima e da direita: o lado direito do disco iluminado, o noturno caindo embaixo à esquerda, um brilho quente curto no limbo (sem risco anamórfico, que é do 06).

## Camadas

- **Estrelas:** o catálogo real da Horizon (`horizon/starfield.ts`), escondido atrás da Terra; ganhou uma chave para não escurecer estrelas atrás de anéis que a Terra não tem, e um `dispose`.
- **Terra:** um programa de tela cheia em WebGL1 (`shader.ts`): raio contra esfera, o mapa (chão + nuvens), terminador suave, brilho do Sol no mar aberto, névoa azul até o limbo.
- **Atmosfera:** a casca fina fora do limbo, prata-azulada do lado do Sol e apagada na sombra.
- **Nave:** o mesmo desenho 2D da Horizon, num canvas por cima, com o anel girando (uma volta a cada 40 s) e o motor num ponto quente que respira.
- **Moldura e texto:** HTML e CSS.

## O mapa (`texture.ts`, `scripts/earth-texture.mjs`)

Blue Marble da NASA, domínio público, das cópias da Wikimedia Commons: "Whole world - land and oceans 12000" (24000×12000, sem nuvens) para o chão e "Land ocean ice cloud hires" (8192×4096) para as nuvens. O script recorta só o que cada enquadramento vê, com folga para a deriva, e guarda as nuvens no alfa (como céu limpo, para o WebP não borrar o chão; com `exact`). Dois arquivos, potência de dois para ter mipmaps:

| Mapa | Tamanho | Recorte | Orçamento | No ar |
| --- | --- | --- | --- | --- |
| `day-tall.webp` (proporção < 4:5) | 1024×1024 | 132° W a 4° W, 55° N a 35° S | 320 KB | 298 KB |
| `day-wide.webp` | 2048×1024 | 136° W a 32° E, 64° N a 34° S | 640 KB | 572 KB |

Cada visitante baixa um só. `frame.test.ts` confere que todo ponto em cena, em nove proporções de tela e em todo o progresso, cai dentro do mapa da proporção, com 2° de folga (a deriva da Terra vai e volta 2°, para nunca sair do mapa). O script falha acima do orçamento.

Carga: só quando o renderer é construído, o que exige a jornada e a cena na tela (a landing nunca pede; `landing-intent.spec.ts` inclui `/images/earth` e `/textures/`). Decodificação fora da main thread; o envio para a GPU (com mipmaps) só com a imagem parada há 0,3 s. Até o mapa subir, o still fica por cima do canvas. Se o arquivo falhar, o still fica. Uma tela que muda de forma (tablet girado) pega o outro mapa, trocado quando sobe.

## Still e fallback

`public/images/earth/first-frame-wide.webp` (48 KB) e `-tall.webp` (35 KB): o próprio primeiro quadro do renderer (com a nave), salvo. É o que aparece antes do renderer, sem WebGL, com WebGL por CPU e sem JS.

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

- A Terra é física: perto assim, os continentes ficam maiores do que no quadro, que mostra meio globo (das Américas à África) num disco do mesmo tamanho. No desktop aparecem o Caribe, o norte da América do Sul, o Atlântico e a borda da África; no celular, o norte do Brasil e o Atlântico, não a América do Sul inteira.
- A nave é o desenho 2D simples da Horizon: menor e menos detalhada que a do quadro, e o motor aponta para a Terra (a nave sobe para a esquerda), enquanto no quadro do celular o motor fica à esquerda.
- O brilho quente do Sol no limbo é mais discreto que no quadro.
- A saída para o 06 passa por um instante de preto (ver Beats).
