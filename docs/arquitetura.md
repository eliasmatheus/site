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
- `perf/scroll.ts`: Chromium do tamanho de um iPhone (390 x 844, toque), CPU 4x mais lenta (`Emulation.setCPUThrottlingRate`), um fling de toque de verdade (`Input.synthesizeScrollGesture`) do topo até o fim da porta para a jornada. No runner do CI (Linux) o toque sintético não rola a página; aí o script repete o gesto com a roda do mouse, que também passa pelo compositor, e grava qual usou (`source` no `scroll.json`). Se nenhum dos dois rolar, a medição é inconclusiva em vez de medir uma página parada. Isso pega regressão de main thread durante a rolagem (a #94 provou); não diz como um iPhone de verdade se comporta, que usa WebKit e rolagem de toque. Conta o tempo entre `requestAnimationFrame`s. Cinco carregamentos, mediana. O pior quadro não entra no orçamento porque varia demais (0,5 a 3 s), sempre no começo ou no fim da rolagem: é o céu pintando a nebulosa no primeiro scroll e a jornada pré-carregando perto da porta. Vale uma issue própria.
- `perf/report.ts` faz a tabela que vai no resumo do job e na issue de produção.
- No CI, o job `perf` usa o mesmo `dist/` do job `check` (layout da #88) e o Chrome do runner. Os relatórios HTML ficam no artefato `lighthouse-reports`.
- Rodar local: `npm run build && CHROME_PATH=<chrome> perf/measure.sh`. `PERF_DEBUG=1` imprime cada quadro da rolagem.

**Produção: rollback automático**

Escolha: um workflow do GitHub Actions (`.github/workflows/production-perf.yml`) que mede o domínio e usa o Instant Rollback da Vercel pela API. Por quê:

- Rolling Releases é só Pro/Enterprise; o projeto está no Hobby.
- A Vercel deste projeto publica commit statuses, não GitHub Deployments, então `deployment_status` nunca dispararia. O gatilho é o `repository_dispatch` que a Vercel manda (`vercel.deployment.promoted`, quando um deploy vira produção).
- Deployment Checks bloqueariam a promoção antes de ir ao ar, mas exigem medir a URL do deploy, que está atrás da Vercel Authentication (`all_except_custom_domains`): mais um segredo (bypass) e mais ajuste no painel. Medir o domínio de produção mede o que o visitante recebe, com um segredo só. O CI já barra quase tudo antes do merge; produção é a rede de segurança.

Fluxo (`.github/workflows/production-perf.yml`):

1. **Gatilhos.** Os `repository_dispatch` da Vercel `vercel.deployment.promoted` e `vercel.deployment.success` (o `success` também vem de preview; o workflow compara o `url` do evento com o deploy que a API diz estar no ar e ignora os outros), e um **agendamento de hora em hora**. A doc da Vercel não garante que um deploy automático da `main` gere `promoted`, e não dá para provar antes do merge (a Vercel só manda esses eventos para workflows que já estão na `main`). O agendamento cobre isso: mede qualquer deploy de produção que ainda não foi medido. Se ele encontra um deploy no ar há mais de 30 min que nenhum evento mediu (e já existe histórico), abre alerta "No deploy event measured...". Cada medição grava o evento que a disparou, então o commit mostra se foi `repository_dispatch` ou `schedule`.
2. **Histórico.** Toda medição conclusiva vira um commit status "Production performance" no commit do deploy, com o id do deploy na descrição ("dpl_x within budget (repository_dispatch)"). Um deploy já medido não é medido de novo pelos eventos nem pelo agendamento (só à mão). Quando um deploy medido antes volta ao ar (rollback ou promote), o status é regravado ("live again"), para o histórico saber qual foi o último no ar.
3. **Medição.** `perf/check-production.sh` mede até ter resposta: um `ok` basta; estouro só com **dois estouros conclusivos seguidos**; inconclusivo espera 60 s e tenta de novo, até 4 vezes. Inconclusivo nunca leva a rollback. O veredito vem do `verdict.json`, não só do código de saída: um estouro só conta com exit 1 **e** `verdict.json` dizendo `miss`; se o próprio `verdict.ts` quebrar (JSON truncado, formato inesperado), ele sai com 2 e a tentativa é inconclusiva. O inconclusivo também é gravado no histórico (status `error`): a checagem de hora em hora não mede de novo esse deploy antes de 6 h nem acusa gatilho perdido.
4. **Rollback.** `perf/rollback-plan.ts` (testado) escolhe o alvo pelo histórico, não pela data de criação: o deploy **medido dentro do orçamento em produção mais recentemente**, cujo último veredito ainda é bom. Um deploy que já estourou nunca é alvo, e um deploy que nunca esteve no ar (construído durante um rollback e nunca promovido) não tem medição, então também não. Não faz rollback se outro deploy entrou durante a medição, ou se o deploy no ar já foi medido dentro do orçamento antes (então a regressão não veio dele; isso também impede rollback em cascata). No Hobby a Vercel só aceita voltar para o deploy imediatamente anterior; se ela recusar o alvo, o passo falha e o alerta sai.
5. **Desligado por padrão.** O rollback real só acontece com a variável de repositório `PERF_ROLLBACK=on`. Sem ela, tudo roda e o alerta diz "would roll back to ...". Ligar só depois de ver um evento real de produção funcionando de ponta a ponta.
6. **Alerta.** Todo estouro, medição inconclusiva, gatilho perdido, falha (token vencido, erro da API, falha ao gravar o status), cancelamento ou timeout abre a issue "Production performance alert" mencionando o Elias, ou comenta nela se já estiver aberta. O texto diz logo de cara se houve rollback ou não e por quê.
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
