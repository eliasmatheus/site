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
- Recebe cliques a camada mais perto da câmera, enquanto aparece, inclusive no meio de um voo (no ponto exato do meio, a que sai, que está por cima). Antes (até 09/12/2026) no modo `fly` só a camada com a câmera parada nela recebia cliques: fora de uma parada (barra de rolagem, um deslize, a página parada entre duas) o botão continuava visível e não respondia. O transform fica na própria camada, sem `preserve-3d` no pai, então o clique acerta. As outras recebem `inert` (sem foco nem clique). Um link de seguir nunca aparece numa camada que a câmera já passou: o "Start the journey" sai com as palavras durante a caminhada, com a câmera ainda parada na Start. Coberto por `src/engine/layers.test.ts` e `tests/e2e/journey-buttons.spec.ts`.
- Sem JS, as cenas viram seções normais em sequência (classe `js` no `<html>` liga o palco antes da primeira pintura).
- `onEnter` antecipado (uma cena antes) é o gatilho do lazy load de assets e código pesado.
- Hash/âncora por cena (`/#structures`) e header com progresso. A primeira cena fica sem hash.
- A jornada pode começar abaixo de outro conteúdo (a landing em `/`). A engine mede onde o root começa no documento (`origin`) e trabalha com `scrollY - origin`. Enquanto o visitante está acima, as camadas ficam paradas (`onHide`) e o hash não muda. **Landing primeiro (issue #98, decisão do Elias de 02/12/2026):** sem interação, a landing não baixa nada da jornada, nem código, nem imagens, nem as fontes dela. O palco fica fora do layout (`data-dormant`, `display: none`) e a engine (`waitForIntent`) espera o primeiro sinal de intenção, vigiado por `src/engine/intent.ts`: scroll, roda para baixo, toque, tecla que desce a página (setas, PageDown, espaço, End) ou o ponteiro e o foco na porta (`data-journey-door`). Depois do sinal, quando faltam três telas para a jornada, só a primeira cena (Start) é pré-carregada: o controlador dela, `start/main`, o three.js (~167 KB com gzip) e a placa pintada (`preload` no registro: imagens do primeiro quadro, pedidas com `new Image()`, sem layout, para estarem no cache antes de o palco acordar num fling direto para a jornada). O palco volta ao layout quando a rolagem fica 300 ms parada (`src/scenes/settle.ts`), ou na hora em que a jornada chega à tela: fazer o layout dele no meio de um fling custava um quadro de 4 vsyncs no gate de rolagem do CI. A 1920×1080 isso é o primeiro scroll; a 390 px, cerca de uma tela de scroll, como antes. Chegar à jornada sem sinal (link `/#horizon`, scroll programático) também acorda tudo, e `/journey` não espera nada. Enquanto a pintura da Start não desenhou o primeiro quadro, a cena mostra a placa pintada parada (`bg.webp`, o mesmo arquivo que a pintura carrega), nunca um quadro vazio. O controlador da segunda cena (Horizon) espera a jornada entrar na tela (issue #91). Com `entry`, o root sobrepõe a última tela antes dele (`margin-top: -100vh`) e o palco fica preso nela, aparecendo num fade; enquanto o fade não termina, o palco não recebe cliques. `onStage(inView)` avisa quando a jornada cobre a tela (header aparece, o céu da landing para).
- **Paradas e ritmo:** ver a seção "Ritmo" abaixo (`src/engine/pacing.ts`).
- **Um renderer WebGL vivo por vez (`src/engine/renderers.ts`, 30/11/2026):** o iOS Safari mata a página que segura contextos WebGL demais, e a jornada vai passar de 12 cenas, quase todas com WebGL. A página tem um único contexto vivo, que a engine passa de cena em cena. Uma cena com WebGL declara `gl: true` no registro e recebe dois ganchos: `onBuild` (agora ela é a dona do contexto: montar o renderer) e `onFree` (devolver já: desenhar um último quadro, guardar como still, `dispose` e perder o contexto). A dona é a cena com WebGL visível mais perto da câmera; num voo entre duas, o contexto passa um pouco depois da metade (folga de 0,15 para os dois lados, para não remontar a cada scroll parado no meio). Cena fora da tela nunca segura contexto, e a antiga sempre libera antes de a nova montar. `src/scenes/gl-slot.ts` cuida do canvas: ao liberar, copia o último quadro para um canvas 2D por cima (o still, com todos os atributos do canvas, inclusive o `data-astro-cid-*` do CSS escopado, e preso por estilo inline em `absolute; inset: 0; 100% x 100%`) e põe um canvas novo embaixo (um canvas que perdeu o contexto nunca ganha outro); ao voltar, o still cobre a remontagem e sai no primeiro quadro novo. Antes do primeiro build, a imagem parada da própria cena (CSS) faz esse papel. Remontar é uma tarefa longa (contexto, shaders, texturas), então a remontagem não acontece no meio do voo: espera a câmera pousar na cena (gancho `onRest`) ou o scroll ficar 300 ms parado (`src/scenes/settle.ts`); o primeiro build de cada cena segue como era. A Horizon guarda fora do renderer a qualidade que baixou num aparelho lento, e uma falha de build vale só até o próximo `onBuild`. Fora da jornada, a landing não abre contexto WebGL (a nebulosa que abria saiu em 02/12/2026, issue #91); quem um dia precisar de WebGL fora da jornada terá de esperar a jornada soltar o contexto. Cena nova com WebGL: `gl: true`, `onBuild`/`onFree`/`onRest`, canvas que preenche a camada (`position: absolute; inset: 0`) e programas pequenos, que compilam rápido. Uma cena com mais de um shader de tela cheia troca de programa pelo progresso e desenha um só por quadro, nunca empilha (a Horizon tem dois, a partida e o buraco negro, desde a #31; a troca cai num ponto em que os dois desenham a mesma imagem). Coberto por `src/engine/renderers.test.ts` (a política) e `tests/e2e/renderers.spec.ts` (a jornada inteira, ida e volta, conta contextos vivos; o still tem o tamanho e a posição do canvas; o contexto devolvido recebeu o `webglcontextlost` do navegador e o canvas morto saiu da página; a landing não abre contexto próprio). O que o teste não prova: se o iOS solta a vaga e a memória do contexto na hora, sem esperar o GC. Isso só se vê num iPhone real.
- Modos do palco: `fly` (desktop, voo 3D, passo de 1000 px), `stack` (mobile, scale + blur + fade, passo de 600 px) e `fade` (reduced motion, só crossfade, passo de 400 px). Trocar de modo mantém o visitante no mesmo beat da jornada. Uma cena pode pedir `dissolve` no registro (12/12/2026, a Earth departure): nos voos de e para ela, em qualquer modo, as duas camadas ficam paradas em tela cheia, sem cartão, e a passagem é pelo preto que a própria cena desenha antes da primeira parada e depois da última (`layers.ts`, coberto por `layers.test.ts`; detalhes em `docs/cenas/earth-departure.md`).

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
10. **Ponto de não retorno (piloto automático, #30, 06/12/2026).** Uma cena pode declarar no registro `autopilot: [{ from, to, ms }]`: `from` e `to` são paradas dela, e `ms` é quanto dura. Um gesto para baixo a partir de `from` (ou de um ponto entre `from` e `to`, depois de um rewind parcial) dispara um deslize só até `to`, que dura `ms` em vez de um beat por passo; as paradas no meio não seguram a câmera na ida, só na volta. Enquanto ele toca, gestos para baixo (roda, teclado, swipe) são absorvidos, sem fila; um gesto para cima rebobina até `from` (o header mostra o rewind) e para lá. Se o piloto foi enfileirado por um gesto dado enquanto o deslize ainda ia a caminho de `from` (antes de chegar ao ponto), o gesto para cima volta para a parada de cima, de onde ele veio, e nunca empurra a página para baixo até o ponto. Nada prende: o "Work →", links, âncoras, a barra de rolagem e Home/End soltam o deslize na hora (Home/End passaram a soltar qualquer deslize: no WebKit o scroll suave do End era sobrescrito a cada quadro). No toque, o dedo arrasta a página como antes e, ao soltar, o piloto toca o resto (a duração é proporcional ao que falta); a inércia nativa que cruza uma parada dentro do trecho é cortada ali e o piloto continua dela, partindo da parada que ele mesmo escreveu (o iOS pode ainda não ter aplicado o `scrollTo` feito durante a inércia, e o piloto não pode tomar o `scrollY` velho por um scroll do visitante e parar no meio do túnel). Com reduced motion é um corte de `from` direto para `to`, sem quadro no meio. Quem usa hoje: a Horizon, da boca do wormhole (`MOUTH_AT`) ao fim da calmaria (`CALM_END`), 5 s (`HORIZON_AUTOPILOT` em `beats.ts`). E a Start (09/12/2026), da primeira tela à caminhada do astronauta até a torre, 3,2 s (no registro). É a exceção à regra 3: o resto da jornada continua a um beat por gesto. Coberto por `src/engine/pacing.test.ts` e `timeline.test.ts` (o modelo) e por `tests/e2e/autopilot.spec.ts` (duração entre 0,7 e 2 vezes `ms`, absorção e rewind na roda e no toque, piloto enfileirado antes do ponto, Work, Home, End e barra de rolagem, swipe e inércia nativa, corte com reduced motion); o walk de `tests/e2e/pacing.spec.ts` conta o piloto como um gesto. O que o teste não prova: a inércia real do iOS cortada no meio do túnel. Isso só se vê num iPhone.
11. **Botões de seguir (09/12/2026).** Um link com `data-journey-next` ("Begin the journey" na porta da landing, "Start the journey" na primeira tela) anda exatamente como um gesto de rolagem para baixo: o mesmo deslize, a mesma parada, a mesma fila (um clique duplo ou o Enter segurado contam como um gesto só) (`next()` no pacer, `src/engine/pacing.ts`; o clique é tratado em `src/components/Stage.astro`). Acima da jornada ele vai para a primeira parada. O `href` continua como caminho sem JS ou para abrir em outra aba (Cmd, Ctrl, Shift ou o botão do meio seguem o link). Enquanto o palco aparece por cima da porta (`data-entering`), só esses links do palco recebem clique; o resto continua passando para a porta. Coberto por `tests/e2e/journey-buttons.spec.ts`.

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
- **A landing é a métrica mais importante do site (regra do Elias, 02/12/2026):** nenhuma queda de performance em `/` é aceitável; a jornada pode ser menos rígida. Mudanças no céu da landing são medidas com trace (CDP, CPU 4x mais lenta, 390 px e desktop) antes e depois, além do Lighthouse mobile. O que a issue #91 ensinou: nada que mude a cada quadro pode repintar uma camada grande (máscara CSS, filtro, gradiente animado); nenhuma leitura de layout dentro do quadro; nada de trabalho longo (WebGL, shader) dentro de um gesto. A landing não abre nenhum contexto WebGL (a nebulosa saiu, ver `docs/cenas/landing.md`) e, desde a issue #98, não baixa nada da jornada antes de o visitante mostrar intenção: sem interação, 127 KB (gzip) e 7,8 KB de JS em qualquer tela, contra 381 KB e 178 KB de JS a 1920×1080 antes (as fontes Cinzel e Fraunces da Start e a imagem da Horizon também saíram do carregamento parado).

### Gate da landing (#92, 02/12/2026)

A performance da landing (`/`) é a métrica mais importante do site e não pode cair. Os orçamentos ficam num arquivo só, `perf/budgets.json`, lido pelo CI, pela checagem de produção e pelo relatório. A jornada (`/journey/`) tem orçamentos mais frouxos que só avisam.

| `/` (falha o CI e faz rollback) | Orçamento | Runner do CI em 02/12 (mediana) |
| --- | --- | --- |
| Lighthouse mobile, performance | ≥ 95 | 100 |
| LCP | ≤ 1800 ms | ~0,9 s |
| TBT | ≤ 150 ms | 0 ms |
| CLS | ≤ 0,02 | 0,007 |
| Peso total | ≤ 300 KB | 224 KB |
| JS | ≤ 30 KB | 12 KB |
| Rolagem com CPU 4x mais lenta: quadros acima de 55 ms | ≤ 10% | 0 a 1,6% (16 jobs) |
| Rolagem: p95 do quadro | ≤ 75 ms | 33 a 50 ms |

Os números do Lighthouse são do preset mobile (4G lento e CPU 4x simulados). A coluna da direita veio de três execuções no runner do CI (no Mac os números do Lighthouse são iguais; os da rolagem, não, e o orçamento vale para o runner). Os orçamentos ficam abaixo das metas gerais lá em cima (LCP 2,5 s, JS 100 KB) de propósito: o gate existe para pegar uma piora da landing de hoje, não para aceitar qualquer coisa até o limite. Se uma mudança precisar de mais, sobe o número no `budgets.json` na mesma PR, com o motivo na descrição.

`/journey/` (só aviso): performance ≥ 70, LCP ≤ 6 s (o runner do CI não tem GPU e mede 4,8 s, sempre), TBT ≤ 1,5 s, CLS ≤ 0,1, 4 MB no total, 250 KB de JS.

**Como mede (`perf/`)**

- `perf/measure.sh` roda tudo: Lighthouse CI (`perf/lighthouserc.cjs`) 5 vezes por página e afirma sobre a rodada mediana (`median-run`), então uma rodada ruim não derruba o gate; depois `perf/scroll.ts`; depois `perf/verdict.ts` decide. Sai com 0 (dentro do orçamento), 1 (estourou) ou 2 (**inconclusivo**: o Lighthouse não carregou a página, ela respondeu com status de erro, terminou em outro host, não tem `#door`, ou a rolagem não rolou). Uma tela de erro ou de desafio de bot "estoura" tudo, mas não é a landing: por isso nunca conta como estouro. As regras estão em `perf/verdict-rules.ts`, com testes.
- Limite do quadro longo: 55 ms, não 50. No runner os quadros caem em degraus de vsync (16,7, 33,3, 50,0, 66,7 ms) e 50 ms ficava em cima do degrau de 3 vsyncs: um quadro de 50,0 não contava e um de 50,1 contava. Com 55, só quadros de 4 vsyncs ou mais contam. Em 16 jobs no runner (80 rodadas, 6045 quadros), 9,5% dos quadros caíram exatos em 3 vsyncs (os que oscilavam) e só 0,6% em 4 ou mais; a mediana por job ficou entre 0 e 1,6% e a pior rodada isolada em 7,7%, contra 10%. O p95 ficou em 33 ou 50 ms; 2 das 80 rodadas tiveram 66,7 (4 vsyncs), em cima do antigo limite de 67, por isso o limite do p95 é 75 ms, entre o degrau de 4 vsyncs (66,7) e o de 5 (83,3). Cada rodada grava o histograma de vsyncs no `scroll.json` (`vsyncs`).
- `perf/scroll.ts`: Chromium do tamanho de um iPhone (390 x 844, toque), CPU 4x mais lenta (`Emulation.setCPUThrottlingRate`), um fling de toque de verdade (`Input.synthesizeScrollGesture`) do topo até o fim da porta para a jornada. No runner do CI (Linux) o toque sintético não rola a página; aí o script repete o gesto com a roda do mouse, que também passa pelo compositor, e grava qual usou (`source` no `scroll.json`). Se nenhum dos dois rolar, a medição é inconclusiva em vez de medir uma página parada. Isso pega regressão de main thread durante a rolagem (a #94 provou); não diz como um iPhone de verdade se comporta, que usa WebKit e rolagem de toque. Conta o tempo entre `requestAnimationFrame`s. Cinco carregamentos, mediana. O pior quadro não entra no orçamento porque varia demais (0,5 a 3 s), sempre no começo ou no fim da rolagem: é o céu pintando no primeiro scroll e a jornada pré-carregando perto da porta (desde a #98, só depois do primeiro sinal de intenção). Vale uma issue própria.
- `perf/report.ts` faz a tabela que vai no resumo do job e na issue de produção.
- No CI, o job `perf` usa o mesmo `dist/` do job `check` (layout da #88) e o Chrome do runner. Os relatórios HTML ficam no artefato `lighthouse-reports`.
- Rodar local: `npm run build && CHROME_PATH=<chrome> perf/measure.sh`. `PERF_DEBUG=1` imprime cada quadro da rolagem.

**Produção: rollback automático**

Escolha: um workflow do GitHub Actions (`.github/workflows/production-perf.yml`) que mede o domínio e usa o Instant Rollback da Vercel pela API. Por quê:

- Rolling Releases é só Pro/Enterprise; o projeto está no Hobby.
- A Vercel deste projeto publica commit statuses, não GitHub Deployments, então `deployment_status` nunca dispararia. O gatilho é o `repository_dispatch` que a Vercel manda (`vercel.deployment.promoted`, quando um deploy vira produção).
- Deployment Checks bloqueariam a promoção antes de ir ao ar, mas exigem medir a URL do deploy, que está atrás da Vercel Authentication (`all_except_custom_domains`): mais um segredo (bypass) e mais ajuste no painel. Medir o domínio de produção mede o que o visitante recebe, com um segredo só. O CI já barra quase tudo antes do merge; produção é a rede de segurança.

Fluxo (`.github/workflows/production-perf.yml`):

1. **Gatilhos.** Os `repository_dispatch` da Vercel `vercel.deployment.promoted` e `vercel.deployment.success` (o `success` também vem de preview; o workflow compara o `url` do evento com o deploy que a API diz estar no ar e ignora os outros), e um **agendamento de hora em hora**. A doc da Vercel não garante que um deploy automático da `main` gere `promoted`, e não dá para provar antes do merge (a Vercel só manda esses eventos para workflows que já estão na `main`). O agendamento cobre isso: mede qualquer deploy de produção que ainda não foi medido. Se ele encontra um deploy no ar há mais de 30 min que nenhum evento mediu (e já existe histórico), deixa só um aviso no log do run: como o evento da Vercel não tem chegado, esse é o caminho normal e não abre alerta (#102). Se a medição falhar, o alerta cita o gatilho perdido como contexto. Cada medição grava o evento que a disparou, então o commit mostra se foi `repository_dispatch` ou `schedule`.
2. **Histórico.** Toda medição conclusiva vira um commit status "Production performance" no commit do deploy, com o id do deploy na descrição ("dpl_x within budget (repository_dispatch)"). Um deploy já medido não é medido de novo pelos eventos nem pelo agendamento (só à mão). Quando um deploy medido antes volta ao ar (rollback ou promote), o status é regravado ("live again"), para o histórico saber qual foi o último no ar.
3. **Medição.** `perf/check-production.sh` mede até ter resposta: um `ok` basta; estouro só com **dois estouros conclusivos seguidos**; inconclusivo espera 60 s e tenta de novo, até 4 vezes. Inconclusivo nunca leva a rollback. O veredito vem do `verdict.json`, não só do código de saída: um estouro só conta com exit 1 **e** `verdict.json` dizendo `miss`; se o próprio `verdict.ts` quebrar (JSON truncado, formato inesperado), ele sai com 2 e a tentativa é inconclusiva. O inconclusivo também é gravado no histórico (status `error`): a checagem de hora em hora não mede de novo esse deploy antes de 6 h nem acusa gatilho perdido.
4. **Rollback.** `perf/rollback-plan.ts` (testado) escolhe o alvo pelo histórico, não pela data de criação: o deploy **medido dentro do orçamento em produção mais recentemente**, cujo último veredito ainda é bom. Um deploy que já estourou nunca é alvo, e um deploy que nunca esteve no ar (construído durante um rollback e nunca promovido) não tem medição, então também não. Não faz rollback se outro deploy entrou durante a medição, ou se o deploy no ar já foi medido dentro do orçamento antes (então a regressão não veio dele; isso também impede rollback em cascata). No Hobby a Vercel só aceita voltar para o deploy imediatamente anterior; se ela recusar o alvo, o passo falha e o alerta sai.
5. **Desligado por padrão.** O rollback real só acontece com a variável de repositório `PERF_ROLLBACK=on`. Sem ela, tudo roda e o alerta diz "would roll back to ...". Ligar só depois de ver um evento real de produção funcionando de ponta a ponta.
6. **Alerta.** Todo estouro, medição inconclusiva, falha (token vencido, erro da API, falha ao gravar o status ou ao fazer o rollback), cancelamento ou timeout abre a issue "Production performance alert" mencionando o Elias, ou comenta nela se já estiver aberta. Uma medição dentro do orçamento nunca toca a issue, venha do evento, do agendamento ou da mão. O texto diz logo de cara se houve rollback ou não e por quê. As regras ficam em `perf/alert-rules.ts`, com testes; `perf/alert.ts` as aplica no job `act` e roda igual na máquina local (lê as variáveis de ambiente, imprime as linhas do alerta), sem token; localmente exige Node 22.18 ou mais, que roda TypeScript direto. Uma medição que termina sem dizer `ok` (veredito vazio ou desconhecido) também alerta.
7. **Isolamento.** Três jobs. `live` (pergunta à Vercel o que está no ar e lê o histórico) e `act` (grava a medição, faz o rollback e o alerta) têm os tokens, mas rodam só scripts deste repositório, num checkout novo, sem `npm ci` e com `persist-credentials: false`. `measure` roda o Lighthouse, o Playwright e as dependências deles sem segredo nenhum e com permissão só de leitura, e entrega só o veredito (uma palavra) e um relatório em Markdown, que o `act` só lê com `cat`. Assim, uma dependência comprometida no meio da medição não alcança o `VERCEL_TOKEN` nem pode reescrever o script que o usa. O relatório chega como artefato não confiável: o `act` o baixa fora do checkout (`$RUNNER_TEMP/measure-out`), aceita só um arquivo comum `report.md` (nem diretório, nem symlink), copia o texto e apaga o resto, então nada do artefato pode cair por cima de `perf/rollback.ts`. Limite aceito: um `measure` comprometido ainda pode declarar `miss` e provocar um rollback (com `PERF_ROLLBACK=on`) para o último deploy medido dentro do orçamento; o alvo vem do `live` e do histórico, que ele não alcança.

Depois de um rollback, a Vercel **para de promover sozinha** os novos deploys de produção. Corrigida a regressão, é preciso promover o deploy bom (painel, "Promote", ou `vercel promote <url>`), o que religa os deploys automáticos.

Rodar à mão: Actions → Production performance → Run workflow. `dry_run` (padrão ligado) nunca faz rollback. `force` finge que a landing estourou, para testar o caminho do rollback; sempre dry run, não grava nada (nem medição, nem "live again") e não abre issue.

O que precisa estar configurado:

- Secret `VERCEL_TOKEN`: token da Vercel com escopo só do time `eliasmatheus-projects` e com validade (se vencer, o alerta avisa).
- Variável `PERF_ROLLBACK=on`, só depois de o primeiro evento real de produção aparecer em Actions e o dry run mostrar o alvo certo.
- No ruleset da `main`, o check "Performance (landing gate)" como obrigatório. Sem isso uma PR vermelha ainda pode ser mergeada.
- Se um dia ligar Firewall, Attack Challenge Mode ou BotID na Vercel: a medição vira inconclusiva (alerta, sem rollback); liberar o runner.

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
