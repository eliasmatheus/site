# Arquitetura

## Stack

- **Astro** (saída estática) com **ilhas React** e **TypeScript** estrito.
- **three.js** via npm, importado dinamicamente só pela cena que usa (hoje só a sapata).
- CSS puro com custom properties; nada de framework de CSS pesado. CSS Modules ou `<style>` do Astro.
- Testes: Vitest para lógica pura (modelos, timeline), Playwright para fluxos e screenshots em desktop e mobile.
- Deploy estático (Cloudflare Pages ou Vercel). Domínio eliasmatheus.com.br. O texto que hoje está no domínio vai para uma subpágina.

Rotas: `/` (jornada), `/work` (projetos, sem jornada), `/work/<projeto>` depois.

## Engine de scroll

O protótipo (`World.dc.html`, função `frame()` e `locate()`) já resolve o modelo. Reescrever como módulo TypeScript independente de framework:

- Scroll nativo do documento, sem scroll-jacking e sem biblioteca de smooth scroll. Altura do documento = soma das durações + 100vh.
- Palco `position: sticky` em tela cheia, com `perspective`. Cada cena é uma camada absoluta posicionada no espaço (x, y, z).
- Linha do tempo: cada cena tem `dwell` (px de scroll em que a câmera fica parada nela) e entre cenas há `travel` (voo). No protótipo: TRAVEL = 1000 px, distância em z entre cenas = 3000.
- Um único loop `requestAnimationFrame` lê `scrollY`, calcula T, e escreve só CSS custom properties e transforms: `--p` (progresso 0 a 1 dentro da cena), `--r` (aproximação), transform, opacidade, visibility.
- A cena ativa fica com `transform: none` e `pointer-events: auto` (no protótipo, transforms 3D no pai quebravam os cliques; não repita). Cenas distantes ficam `visibility: hidden`.
- Cenas se inscrevem na engine com `{ id, dwell, position, onEnter, onLeave, onProgress }`. O React de cada cena só re-renderiza em mudanças de passo (beat), nunca a cada frame.
- Implementado (Fase 1): `src/engine/timeline.ts` (TS puro: `locate`, progresso, câmera), `src/engine/layers.ts` (estilo de cada camada por modo) e `src/engine/engine.ts` (loop). Ganchos: `onNear` (uma vez, quando a câmera chega a uma cena de distância: carregar código e assets), `onShow`/`onHide` (camada visível ou não: ligar e desligar loops de render), `onEnter`/`onLeave` (cena ativa) e `onProgress` (a cada frame, só enquanto visível).
- As cenas ficam em `src/scenes/registry.ts` (ordem, `dwell`, posição e `load` opcional com import dinâmico). O markup de cada cena é um componente Astro estático; só o controlador (`load`) roda no cliente.
- As camadas são irmãs sem `preserve-3d`, então o navegador pinta na ordem do DOM. A engine dá `z-index` decrescente (cenas anteriores ficam mais perto da câmera, logo por cima).
- Camadas que não são a ativa recebem `inert` (sem foco nem clique).
- Sem JS, as cenas viram seções normais em sequência (classe `js` no `<html>` liga o palco antes da primeira pintura).
- `onEnter` antecipado (uma cena antes) é o gatilho do lazy load de assets e código pesado.
- Hash/âncora por cena (`/#structures`) e header com progresso. A primeira cena fica sem hash.
- A jornada pode começar abaixo de outro conteúdo (a landing em `/`). A engine mede onde o root começa no documento (`origin`) e trabalha com `scrollY - origin`. Enquanto o visitante está acima, as camadas ficam paradas (`onHide`), o hash não muda e só os primeiros controladores são pré-carregados a três telas de distância. Com `entry`, o root sobrepõe a última tela antes dele (`margin-top: -100vh`) e o palco fica preso nela, aparecendo num fade; enquanto o fade não termina, o palco não recebe cliques. `onStage(inView)` avisa quando a jornada cobre a tela (header aparece, o céu da landing para).
- **Paradas (`src/engine/pacing.ts`, 26/11/2026):** o scroll nativo com inércia (trackpad, swipe no celular) fazia passar cenas inteiras de uma vez. Uma cena pode declarar `stops` no registro (pontos do dwell, 0 a 1). Dentro de uma sequência de paradas, cada gesto leva a exatamente uma parada: a roda, o swipe e as setas/espaço disparam um deslize curto (550 a 1100 ms) até a próxima, e o resto do gesto (a inércia) é absorvido. Um scroll que pularia para dentro da sequência para na primeira parada; um swipe que começa a até uma tela dela também. Depois da última parada o scroll volta a ser nativo, então nada trava. No toque, a página acompanha o dedo até a parada seguinte; um swipe de longe segue nativo e a inércia é cortada na primeira parada que cruzar (no iOS, cortando o scroll com `overflow: hidden` por um frame; não verificado em aparelho). A barra de rolagem e scrolls programáticos (hash, testes) não passam pelas paradas. Hoje só a The Call usa (uma fala ou ação por gesto).
- **Um renderer WebGL vivo por vez (`src/engine/renderers.ts`, 30/11/2026):** o iOS Safari mata a página que segura contextos WebGL demais, e a jornada vai passar de 12 cenas, quase todas com WebGL. A página tem um único contexto vivo, que a engine passa de cena em cena. Uma cena com WebGL declara `gl: true` no registro e recebe dois ganchos: `onBuild` (agora ela é a dona do contexto: montar o renderer) e `onFree` (devolver já: desenhar um último quadro, guardar como still, `dispose` e perder o contexto). A dona é a cena com WebGL visível mais perto da câmera; num voo entre duas, o contexto passa um pouco depois da metade (folga de 0,15 para os dois lados, para não remontar a cada scroll parado no meio). Cena fora da tela nunca segura contexto, e a antiga sempre libera antes de a nova montar. `src/scenes/gl-slot.ts` cuida do canvas: ao liberar, copia o último quadro para um canvas 2D por cima (o still, com todos os atributos do canvas, inclusive o `data-astro-cid-*` do CSS escopado, e preso por estilo inline em `absolute; inset: 0; 100% x 100%`) e põe um canvas novo embaixo (um canvas que perdeu o contexto nunca ganha outro); ao voltar, o still cobre a remontagem e sai no primeiro quadro novo. Antes do primeiro build, a imagem parada da própria cena (CSS) faz esse papel. Remontar é uma tarefa longa (contexto, shaders, texturas), então a remontagem não acontece no meio do voo: espera a câmera pousar na cena (gancho `onRest`) ou o scroll ficar 300 ms parado (`src/scenes/settle.ts`); o primeiro build de cada cena segue como era. A Horizon guarda fora do renderer a qualidade que baixou num aparelho lento, e uma falha de build vale só até o próximo `onBuild`. Fora da jornada vale a mesma regra: a nebulosa da landing roda o shader uma vez num canvas próprio, copia para um canvas 2D e perde o contexto; se a largura muda (rotação) enquanto uma cena da jornada é dona do contexto, a nova pintura espera ela soltar (`onRenderer` da engine, evento `journey:gl`). Cena nova com WebGL: `gl: true`, `onBuild`/`onFree`/`onRest`, canvas que preenche a camada (`position: absolute; inset: 0`) e programas pequenos, que compilam rápido. Coberto por `src/engine/renderers.test.ts` (a política) e `tests/e2e/renderers.spec.ts` (a jornada inteira, ida e volta, conta contextos vivos; o still tem o tamanho e a posição do canvas; o contexto devolvido recebeu o `webglcontextlost` do navegador e o canvas morto saiu da página; a landing não abre contexto enquanto a jornada tem um). O que o teste não prova: se o iOS solta a vaga e a memória do contexto na hora, sem esperar o GC. Isso só se vê num iPhone real.
- Modos do palco: `fly` (desktop, voo 3D, travel 1000 px), `stack` (mobile, scale + blur + fade, travel 600 px) e `fade` (reduced motion, só crossfade, travel 400 px). Trocar de modo mantém o visitante no mesmo ponto da jornada.

## Mobile

Não é a versão desktop encolhida. A narrativa é a mesma; a encenação muda. Breakpoint principal: largura < 768 px ou `pointer: coarse`.

- **Voo**: em vez de viagem 3D longa, transições curtas de profundidade (scale + blur + fade) entre cenas empilhadas. Menos camadas no DOM ao mesmo tempo.
- **Layout**: texto da cena no topo, área interativa no meio, controles numa bottom sheet. Nada de painel por cima de painel (ver `reference/screens/2026-11-24-mobile-footing.png`: o perfil do solo cobre o HUD e o texto disputa com o 3D).
- **Toque**: alvos de no mínimo 44 px. Gestos de arrastar não podem brigar com o scroll: área interativa com `touch-action: none` só enquanto o usuário segura um controle; fora disso o scroll passa.
- **Alternativas de controle**: onde no desktop se arrasta no 3D, no mobile pode haver sliders na bottom sheet que fazem o mesmo.
- **Texto**: corpo mínimo de 16 px; títulos com `clamp()`.
- **Vídeo e WebGL**: pixel ratio limitado a 2, sombras desligadas, pausar render fora da cena. Um contexto WebGL vivo por vez na página inteira (ver "Um renderer WebGL vivo por vez" acima).
- Testar sempre em iPhone Safari real (ou ao menos WebKit no Playwright) e um Android médio.

## Performance

- LCP < 2,5 s, INP < 200 ms, CLS < 0,1 no mobile. Lighthouse mobile ≥ 90 em performance.
- JS inicial da home < 100 KB gzip. three.js e cenas pesadas por import dinâmico.
- Imagens AVIF com fallback WebP, `srcset`, dimensões fixas. Fontes com `font-display: swap` e subset.
- Canvas e animações param quando a cena não está visível.
- **A landing é a métrica mais importante do site (regra do Elias, 02/12/2026):** nenhuma queda de performance em `/` é aceitável; a jornada pode ser menos rígida. Medido com trace (CDP, CPU 4x mais lenta, 390 px e desktop) antes e depois de cada mudança no céu (issue #91). O que ficou de regra: nada que mude a cada quadro pode repintar uma camada grande (máscara CSS, filtro, gradiente animado); nenhuma leitura de layout dentro do quadro (`getBoundingClientRect`, `clientWidth`, `innerWidth` medidos no resize ou por `ResizeObserver`); estilos escritos só quando mudam; trabalho longo (WebGL) fora do gesto e fora da thread principal. A nebulosa pinta num worker com `OffscreenCanvas` (`src/landing/paint.ts`), que só perde o contexto depois que a página copiou a imagem (o `ImageBitmap` vive na memória do contexto), e espera o scroll ficar 300 ms parado (`src/scenes/settle.ts`): a GPU ainda desenha alguns milhões de pixels de ruído. Sem WebGL em worker, pinta na thread principal, também adiada.

## Acessibilidade

- `prefers-reduced-motion`: sem voo, sem partículas, cenas viram seções com fade simples; quests continuam usáveis.
- Controles acessíveis por teclado (dials com setas, handles com sliders equivalentes).
- Texto alternativo nas fotos; o canvas tem descrição textual equivalente.
- Contraste AA no texto, inclusive sobre o panorama.

## Estado

- Estado de quests (XP) e preferências da câmera em `localStorage` com try/catch.
- Nada de backend nas primeiras fases.

## Organização sugerida

```
src/
  engine/        timeline, loop, registro de cenas (TS puro, testado)
  scenes/
    prologue/    componente, estilos, lógica de exposição
    call/
    structures/  three.js isolado aqui
    desert/
    click/
    win2020/
    tux/
  models/        footing.ts, exposure.ts (puros, com testes)
  content/       textos em inglês por cena (fonte única do copy)
  components/    header, bottom sheet, botões, polaroid
  pages/         index.astro, work.astro
  lab/           experimentos para cenas futuras, só no `astro dev`
public/assets/   imagens
```

## Lab

Decidido em 30/11/2026: o lab fica no repositório (#27). Os experimentos (costa de Alcântara, Terra, nave do anel, visualizador do modelo do astronauta) ficam em `src/lab/`, e as páginas em `src/lab/pages/`, fora de `src/pages/`. Uma integração no `astro.config.mjs` injeta as rotas `/lab/*` só quando o comando é `dev`; o `astro build` não vê essas páginas, então nada do lab chega à produção. O modelo do astronauta (1,8 MB) fica em `src/lab/assets/` e entra por import `?url`, que só o servidor de dev serve. Os modelos de terceiros maiores (`public/models/lab/`, 44 MB) continuam só na máquina, no `.gitignore`, com as fontes em `reference/inspiration/`; sem eles, as páginas da costa e da Terra abrem sem esses modelos. A pesquisa de shaders e do slide está em `docs/pesquisa/`.
