# Landing TL;DR (Orbit)

Protótipo: `reference/prototype/landing-orbit.html` (direção Orbit). Conteúdo: `src/content/work.ts`.

## Intenção

Quem está com pressa resolve tudo aqui em 10 segundos: quem é, o que faz, onde trabalhou, projetos e contato. Também é a página que os buscadores leem. Design simples e preciso, com tempero no detalhe.

## Layout

- Desktop: coluna da identidade fixa à esquerda (nome, posicionamento, frase curta, navegação da página, links), registro rolando à direita (About, Experience, Projects). Referência: brittanychiang.com.
- Mobile: uma coluna, sem a navegação lateral.
- Fim da página: a porta para a jornada, com um planeta com anéis e "Begin the journey →". Rolar além dela, ou clicar no link, entra na jornada pela primeira tela (Start).

## Tempero

- Céu escuro com estrelas discretas e leve paralaxe.
- Fundo parado em CSS (02/12/2026, issue #91), com as cores do handoff de design (`reference/handoff/2026-12-02-landing-design/landing-spec.md`, decisão do Elias: só as cores de fundo, o resto do design fica): base sólida `#101419` e `linear-gradient(155deg, #181E24 0%, #101419 55%)` sobre a primeira tela. Sem WebGL. Contraste no ponto mais claro (`#181E24`): texto 13,95, secundário 6,30, corpo 8,22, acento 5,90 (WCAG AA).
- Histórico: até 02/12/2026 havia uma nebulosa no estilo da árvore de habilidades do Skyrim, pintada uma vez em WebGL (1,7 tela de largura, paleta de Duna: Parte Três), com uma vista que deslizava entre pontos do céu por seção e uma luz em volta do mouse (no celular, sob o dedo e uma luz que passeava). O Elias decidiu tirá-la para simplificar a landing: a luz era uma máscara CSS numa cópia da pintura que repintava a camada inteira a cada quadro, e o primeiro scroll ou toque rodava o shader dentro do evento. Era o stutter da issue #91. O código está no histórico do git (`src/landing/nebula.ts`, `view.ts`, `trail.ts`) e na PR #95, que tentou otimizá-la (worker com `OffscreenCanvas`) antes da decisão.
- Um satélite pequeno orbitando ao lado do nome.
- Itens da lista se destacam ao passar o mouse (os outros esmaecem).

## Regras

- Tudo legível sem JS; o canvas de estrelas é decoração.
- O e-mail aparece como texto selecionável, não só como link.
- O parágrafo "About" do protótipo é rascunho: revisar com o Elias antes de publicar. Decidido em 30/11/2026: o texto final e os projetos saem da passada final de copy, com a jornada pronta (#77); até lá fica o texto provisório.

## Aceite

- [x] Lighthouse mobile ≥ 95 em performance, SEO 100, acessibilidade 100. (100 / 100 / 100, LCP 0,9 s, TBT 0 ms, CLS 0,007. Best practices 96 só pelo script do Vercel Analytics, que dá 404 fora da Vercel.)
- [x] Sem JS, a página inteira continua lá.
- [x] Reduced motion: estrelas e satélite parados.
- [x] A porta leva ao Horizon sem clique (pedido do Elias): a jornada continua na mesma página, logo depois da porta. Ao rolar, o wormhole surge num fade por cima da porta (a partir da metade dela) e a jornada começa; o header da jornada só aparece com ela inteira. O link "Begin the journey" anda como um gesto de rolagem: o mesmo deslize, com o fade do palco sobre a porta, até a primeira tela da jornada (a Start), na mesma página (09/12/2026; antes ele abria `/journey`). Sem JS, ou abrindo em outra aba, ele leva a `/journey`, que continua como entrada direta.

## Implementação

- Página: `src/pages/index.astro`. Conteúdo: `src/content/landing.ts` + `src/content/work.ts`. Céu: `src/landing/sky.ts` (estrelas e o planeta da porta, em 2D) e o fundo em CSS (`.backdrop`).
- A jornada está em `/` logo abaixo da porta (componente `src/components/Journey.astro`, com `below`) e também sozinha em `/journey`. `/work` redireciona para `/` (308 na Vercel via `vercel.json`, meta refresh no build estático).
- O céu só liga na primeira interação (mouse, toque, scroll, tecla) ou 3 s depois do load, para não pesar no LCP nem no TBT.
- Estrelas: 200 pontos num canvas do tamanho da tela, com paralaxe vertical leve e cintilar. O planeta e os anéis da porta são desenhados uma vez num canvas fora da tela; a cada quadro só se copia a imagem e se desenha a estrela que pulsa. Tamanhos de tela e do planeta são lidos no resize (`ResizeObserver`), nunca dentro do quadro. O texto do registro tem sombra escura.
- Reduced motion: estrelas e planeta parados, redesenhados só quando a página rola.
- O "About" está em rascunho com fatos que já estão no site (estruturas, igrejas, sondagens, 2020, pagamentos, internet banking, agritech). Revisar com o Elias.

Prints: `docs/screens/fase-4/landing-*.jpg`.
