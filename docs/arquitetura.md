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

- Scroll do documento, sem biblioteca de smooth scroll. Dentro da jornada, um gesto anda um beat (ver "Ritmo" abaixo). Altura do documento = comprimento da linha do tempo + 100vh.
- Palco `position: sticky` em tela cheia, com `perspective`. Cada cena é uma camada absoluta posicionada no espaço (x, y, z).
- Linha do tempo: cada cena lista as suas paradas (`stops`, os beats, pontos do progresso dela de 0 a 1). A jornada é uma fila única de paradas, com o mesmo passo de scroll entre duas seguidas, dentro de uma cena ou no voo entre duas. Distância em z entre cenas = 3000, como no protótipo.
- Um único loop `requestAnimationFrame` lê `scrollY`, calcula T, e escreve só CSS custom properties e transforms: `--p` (progresso 0 a 1 dentro da cena), `--r` (aproximação), transform, opacidade, visibility.
- A cena ativa fica com `transform: none` e `pointer-events: auto` (no protótipo, transforms 3D no pai quebravam os cliques; não repita). Cenas distantes ficam `visibility: hidden`.
- Cenas se inscrevem na engine com `{ id, stops, position, onEnter, onLeave, onProgress }`. O React de cada cena só re-renderiza em mudanças de passo (beat), nunca a cada frame.
- Implementado (Fase 1): `src/engine/timeline.ts` (TS puro: `locate`, progresso, câmera), `src/engine/layers.ts` (estilo de cada camada por modo) e `src/engine/engine.ts` (loop). Ganchos: `onNear` (uma vez, quando a câmera chega a uma cena de distância: carregar código e assets), `onShow`/`onHide` (camada visível ou não: ligar e desligar loops de render), `onEnter`/`onLeave` (cena ativa) e `onProgress` (a cada frame, só enquanto visível).
- As cenas ficam em `src/scenes/registry.ts` (ordem, `stops`, posição e `load` opcional com import dinâmico). O markup de cada cena é um componente Astro estático; só o controlador (`load`) roda no cliente.
- As camadas são irmãs sem `preserve-3d`, então o navegador pinta na ordem do DOM. A engine dá `z-index` decrescente (cenas anteriores ficam mais perto da câmera, logo por cima).
- Camadas que não são a ativa recebem `inert` (sem foco nem clique).
- Sem JS, as cenas viram seções normais em sequência (classe `js` no `<html>` liga o palco antes da primeira pintura).
- `onEnter` antecipado (uma cena antes) é o gatilho do lazy load de assets e código pesado.
- Hash/âncora por cena (`/#structures`) e header com progresso. A primeira cena fica sem hash.
- A jornada pode começar abaixo de outro conteúdo (a landing em `/`). A engine mede onde o root começa no documento (`origin`) e trabalha com `scrollY - origin`. Enquanto o visitante está acima, as camadas ficam paradas (`onHide`), o hash não muda e só a primeira cena (Start) é pré-carregada, quando faltam três telas para a jornada: o controlador dela, `start/main` e o three.js (~167 KB com gzip). Isso acontece na landing, sem clique: a 390 px depois de cerca de uma tela de scroll, a 1440×900 quase de imediato e a 1920×1080 sem scroll nenhum (poucos segundos depois do load). O controlador da segunda cena (Horizon) espera a jornada entrar na tela (issue #91). Adiar também a Start é uma troca na entrada da jornada e fica para outra issue. Com `entry`, o root sobrepõe a última tela antes dele (`margin-top: -100vh`) e o palco fica preso nela, aparecendo num fade; enquanto o fade não termina, o palco não recebe cliques. `onStage(inView)` avisa quando a jornada cobre a tela (header aparece, o céu da landing para).
- **Paradas e ritmo:** ver a seção "Ritmo" abaixo (`src/engine/pacing.ts`).
- **Um renderer WebGL vivo por vez (`src/engine/renderers.ts`, 30/11/2026):** o iOS Safari mata a página que segura contextos WebGL demais, e a jornada vai passar de 12 cenas, quase todas com WebGL. A página tem um único contexto vivo, que a engine passa de cena em cena. Uma cena com WebGL declara `gl: true` no registro e recebe dois ganchos: `onBuild` (agora ela é a dona do contexto: montar o renderer) e `onFree` (devolver já: desenhar um último quadro, guardar como still, `dispose` e perder o contexto). A dona é a cena com WebGL visível mais perto da câmera; num voo entre duas, o contexto passa um pouco depois da metade (folga de 0,15 para os dois lados, para não remontar a cada scroll parado no meio). Cena fora da tela nunca segura contexto, e a antiga sempre libera antes de a nova montar. `src/scenes/gl-slot.ts` cuida do canvas: ao liberar, copia o último quadro para um canvas 2D por cima (o still, com todos os atributos do canvas, inclusive o `data-astro-cid-*` do CSS escopado, e preso por estilo inline em `absolute; inset: 0; 100% x 100%`) e põe um canvas novo embaixo (um canvas que perdeu o contexto nunca ganha outro); ao voltar, o still cobre a remontagem e sai no primeiro quadro novo. Antes do primeiro build, a imagem parada da própria cena (CSS) faz esse papel. Remontar é uma tarefa longa (contexto, shaders, texturas), então a remontagem não acontece no meio do voo: espera a câmera pousar na cena (gancho `onRest`) ou o scroll ficar 300 ms parado (`src/scenes/settle.ts`); o primeiro build de cada cena segue como era. A Horizon guarda fora do renderer a qualidade que baixou num aparelho lento, e uma falha de build vale só até o próximo `onBuild`. Fora da jornada, a landing não abre contexto WebGL (a nebulosa que abria saiu em 02/12/2026, issue #91); quem um dia precisar de WebGL fora da jornada terá de esperar a jornada soltar o contexto. Cena nova com WebGL: `gl: true`, `onBuild`/`onFree`/`onRest`, canvas que preenche a camada (`position: absolute; inset: 0`) e programas pequenos, que compilam rápido. Coberto por `src/engine/renderers.test.ts` (a política) e `tests/e2e/renderers.spec.ts` (a jornada inteira, ida e volta, conta contextos vivos; o still tem o tamanho e a posição do canvas; o contexto devolvido recebeu o `webglcontextlost` do navegador e o canvas morto saiu da página; a landing não abre contexto próprio). O que o teste não prova: se o iOS solta a vaga e a memória do contexto na hora, sem esperar o GC. Isso só se vê num iPhone real.
- Modos do palco: `fly` (desktop, voo 3D, passo de 1000 px), `stack` (mobile, scale + blur + fade, passo de 600 px) e `fade` (reduced motion, só crossfade, passo de 400 px). Trocar de modo mantém o visitante no mesmo beat da jornada.

## Ritmo

Decidido em 02/12/2026 (#86, investigação em `docs/pesquisa/2026-12-02-scroll.md`). Antes, cada cena media o próprio dwell em px, as paradas existiam só na partida da Horizon e as cenas desenhavam a imagem por uma mola com velocidade máxima, separada do texto. Um gesto andava 500 px num trecho e 6000 px no outro, a imagem ficava para trás do texto e a mola pulava trechos para alcançar o scroll. A regra agora vale para toda cena, atual e futura:

1. **Uma cena é uma lista de beats.** No registro, `stops` diz onde a câmera descansa, em pontos do progresso da cena (0 a 1, em ordem, pelo menos um). Não existe mais `dwell` em px: o tamanho de uma cena é o número de beats dela. Um beat é o que o visitante precisa ver parado: uma fala, um take, uma memória, uma tela. Cena sem nada para contar tem um beat só (`[0]`).
2. **Um gesto, um beat, em qualquer lugar.** A roda, um swipe, as setas, PageUp/PageDown e espaço andam exatamente uma parada, para baixo ou para cima, inclusive no voo entre cenas (o passo entre a última parada de uma cena e a primeira da seguinte). O resto do gesto é absorvido, por mais que dure. Um gesto de roda termina numa pausa de 180 ms ou quando muda de sentido; um flick de trackpad inteiro (a rampa do dedo acelerando, o pico e a inércia) é um gesto, e a roda girando sem parar também. Só depois do pico, com a inércia já caindo, um salto bem acima da cauda conta como gesto novo (um flick em cima do outro). Isso vale com ou sem deslize: com reduced motion a inércia não pode cortar beat atrás de beat.
3. **Todo beat leva o mesmo tempo.** O deslize entre duas paradas dura `BEAT_MS` (1 s) e anda em unidades de parada, não em px. Fora da fila de paradas (vindo da landing) a unidade continua no ritmo do passo mais próximo, então a entrada na jornada também é um deslize, com o fade do palco sobre a porta, e nunca um corte. Um gesto no meio de um deslize enfileira a parada seguinte, até `MAX_AHEAD` (2) à frente; o deslize continua com a mesma velocidade, sem recomeçar. Um quadro lento conta no máximo 100 ms: num aparelho lento a história fica mais lenta, mas nenhum beat deixa de ser desenhado.
4. **Um relógio só.** Tudo o que a cena mostra (imagem, texto, HUD, alertas) sai do progresso que a engine passa em `onProgress`. Nada de mola ou limite de velocidade por cena: a suavidade vem do deslize. Animação de ambiente (faíscas, tremor, a lente do operador) pode correr no tempo, mas não pode decidir o que acontece na história.
5. **O voo entre cenas também conta a história.** Na primeira metade do voo a cena que sai toca o que sobra depois da última parada dela (o clarão da Horizon); na segunda metade a que entra toca o que vem antes da primeira parada (o branco que se desfaz na The fall).
6. **A volta é a ida ao contrário.** As mesmas paradas, na ordem inversa, no mesmo tempo. O header mostra o rebobinar sempre que o progresso, contado em beats, diminui.
7. **Nada trava.** Acima da primeira parada (a landing) e depois da última o scroll é nativo; um scroll que entraria na jornada para na primeira parada. A barra de rolagem, os links "Work →", as âncoras (`/#the-fall` vai para a primeira parada da cena) e os scrolls programáticos não passam pelas paradas, e um deslize em andamento solta a página se ela for movida por eles. Trocar de modo (girar o tablet, cruzar 767 px, ligar reduced motion) leva para a parada mais próxima. Em `/` a jornada começa num ponto fracionário da página e o scroll pousa em px inteiros: a menos de 1 px de uma parada, a câmera está nela (`onRest` dispara).
8. **Toque e inércia do iOS.** Dentro da jornada a página acompanha o dedo até a próxima parada e, ao soltar, desliza até ela com a velocidade que o dedo tinha (ou volta, se o dedo andou pouco). Um swipe durante um deslize enfileira a parada seguinte. Um swipe que a página não pode segurar (longe da jornada, ou um `touchmove` que o iOS já não deixa cancelar) rola nativo, e a inércia é cortada na primeira parada que cruzar, enquanto a página ainda estiver andando (no iOS, cortando o scroll com `overflow: hidden` por um frame).
9. **Reduced motion:** cada gesto, de teclado, roda ou trackpad, é um corte direto para a próxima parada, sem deslize.

Cena nova: liste os beats em `stops` (no `beats.ts` da cena, com teste de que cada parada mostra o que deve), desenhe tudo a partir do progresso e deixe o que vem antes da primeira parada e depois da última para os voos. Coberto por `src/engine/timeline.test.ts` e `src/engine/pacing.test.ts` (o modelo) e por `tests/e2e/pacing.spec.ts`, que percorre a jornada inteira para baixo e para cima, rápido e devagar, em `/journey` e vindo da landing em `/`, com flick de trackpad (rampa, pico e inércia, com carimbos de 16 ms), roda, teclado, toque e reduced motion (teclado, trackpad e roda), e verifica que cada gesto anda uma parada, que o scroll desliza quadro a quadro, entrada pela landing incluída, que cada beat aparece uma vez e em ordem e que a volta mostra os mesmos beats ao contrário. O que o teste não prova: a inércia real do iOS e um trackpad ou mouse de verdade (com rolagem suave do Windows, por exemplo). Isso se vê no simulador e no aparelho.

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
- **A landing é a métrica mais importante do site (regra do Elias, 02/12/2026):** nenhuma queda de performance em `/` é aceitável; a jornada pode ser menos rígida. Mudanças no céu da landing são medidas com trace (CDP, CPU 4x mais lenta, 390 px e desktop) antes e depois, além do Lighthouse mobile. O que a issue #91 ensinou: nada que mude a cada quadro pode repintar uma camada grande (máscara CSS, filtro, gradiente animado); nenhuma leitura de layout dentro do quadro; nada de trabalho longo (WebGL, shader) dentro de um gesto. A landing hoje não abre nenhum contexto WebGL (a nebulosa saiu, ver `docs/cenas/landing.md`) mas ainda baixa o three.js: a jornada pré-carrega a primeira cena (Start, com three.js e `start/main`, ~167 KB com gzip) quando faltam três telas para ela, o que numa tela grande acontece sem scroll. O Lighthouse mobile não vê esse preload; um gate de desktop veria.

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
