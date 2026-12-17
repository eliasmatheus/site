# Horizon: o buraco negro

Protótipo: `reference/prototype/black-hole.html` (v5: wormhole, Cinematic Off-axis, lens flare no cursor, queda em primeira pessoa).

## Intenção

Abrir a jornada com algo de tirar o fôlego e que mostre o tom do site: um buraco negro calculado no navegador, com a luz curvada em volta dele e o disco de gás passando na frente. A cena usa uma nave própria, sem nomes, trilha ou imagens de terceiros.

## Beats (por scroll)

1. **Saturno e o wormhole** (atualizado em 13/12/2026, ver "Saturno devolve a escala à viagem" no fim): a cena abre em Saturno contra a luz, já aceso, com a nave da Terra. "The long version starts far from here." só fica na primeira parada. A câmera passa pelo anel, por baixo dele e segue até um ponto que vira a esfera do wormhole. O buraco negro não aparece aqui: o que vem depois é surpresa. A esfera enche a tela e a câmera entra num túnel azul-escuro com faíscas quentes.
2. **Parada brusca:** tranco e clarão, longe do buraco negro.
3. **Chegada ao hoje:** a câmera se aproxima até o enquadramento Off-axis e aparece "Meet Elias.".
4. "Every story has a point of no return." A câmera desce até a órbita sobre o disco (quadro 12).
5. **A passagem** (desde 15/12/2026, ver "Prova de movimento" no fim): da órbita (A) à queda sobre o tesseract (E), cinco paradas com pilotos. Os instrumentos, os alertas, a vinheta vermelha e o clarão saíram. O voo depois de E é a costura com The fall, sem corte.

## Visual

- Disco com movimento rápido perto do buraco, riscos e grumos que derivam, brilho difuso em volta (luz espalhada pelo gás) e borda fria azulada.
- Anel de fótons: uma linha fina, quente e brilhante colada na borda da sombra, calculada pelo parâmetro de impacto de cada raio.
- Flares de lente: brilho, risco anamórfico horizontal e reflexos fantasmas a partir do lado mais brilhante do disco.

## Interação no cursor: lens flare

- O cursor é a fonte de luz de um lens flare no estilo dos títulos de Duna (só a estética): núcleo âmbar quente, bloom largo, risco anamórfico horizontal com pontas verde-azuladas, reflexos fantasmas espelhados pelo centro da tela, uma lâmina ciano e poeira dourada flutuando.
- Sem cursor (celular), o flare descansa no lado mais brilhante do disco.

## Em espera (pin, 25/11/2026)

- **Planeta gasoso no cursor:** segue o cursor com atraso proporcional à dilatação do tempo, perde gás para o buraco, gira devagar e avermelha perto do horizonte. Não ficou bom na prática. O código está no protótipo atrás de `PLANET = false`.
- Sem quest no Horizon por enquanto.

## Técnica

- Shader de fragmento em WebGL1, sem three.js: integra o raio de luz em volta do buraco (passos adaptativos), disco com textura polar em riscos, brilho Doppler.
- Resolução e número de passos caem sozinhos se o aparelho não aguentar.
- Antes do shader, sem WebGL e sem JS: gradientes CSS. Na abertura, um wormhole parado (esfera com núcleo de galáxia e borda clara); depois do túnel, o buraco negro parado (sombra, anel quente e disco achatado). O texto aparece por cima desde a primeira pintura.
- Reduced motion: disco quase parado, sem tremor nem clarão, sem gás caindo. O túnel fica parado (14/12/2026, revisão das PRs #123 e #125): o relógio dele deixa de correr com o tempo e passa a ser função só da posição do scroll (`stillClock` em `clock.ts`). Cada parada mostra um quadro fixo, o mesmo na ida e na volta, e trocar de parada troca o quadro, sem animação contínua. Antes o túnel corria a 0,3 da velocidade e mudava de 24 a 36% dos pixels em meio segundo parado.

## Mobile

- Buraco menos deslocado para não sair da tela, câmera um pouco mais longe.
- O flare segue o dedo enquanto ele toca a tela; o arrasto vertical continua rolando a página.

## Aceite

- [x] LCP < 2,5 s no mobile (texto aparece antes do shader). Lighthouse mobile em `/journey`: 100 / 100 / 100, LCP 0,9 s, TBT 0 ms.
- [ ] 50 fps num celular médio, ou a qualidade cai sozinha. A queda automática existe (resolução, depois passos); falta medir num celular real.
- [x] Nenhuma marca, nome ou imagem de filme.

## Implementação

- Cena: `src/scenes/horizon/` (`Horizon.astro`, `controller.ts`, `beats.ts` com testes, `shader.ts`, `flare.ts`). Copy: `src/content/horizon.ts`. Primeira cena do registro, `dwell` 5200 px.
- O shader só liga no primeiro sinal do visitante (mouse, toque, rolagem, tecla). Até lá, o buraco negro em CSS. Com o timer de 2,5 s do protótipo, o Lighthouse caía para 92 (TBT 240 ms).
- O flare segue o mouse e, no celular, o dedo (eventos de toque continuam durante a rolagem). Sem ponteiro, descansa no lado brilhante do disco.
- HUD da queda abaixo do header da jornada.
- Visibilidade das falas e do HUD vira na hora ao aparecer e só depois do fade ao sumir, para nada vazar quando a camada é escondida.
- A cena seguinte ainda é The Call (a The fall não existe no site). O clarão final faz a ponte.

Prints: `docs/screens/fase-4/horizon-*.jpg`.

## Revisão de 26/11/2026

- A abertura mostrava o buraco negro e estragava a surpresa. Agora é a esfera do wormhole (estilo das referências em `reference/inspiration/2026-11-26-tesseract-wormhole/`, fora do repositório), que cresce com o scroll, vira túnel e só então para no buraco negro.
- **Scroll com massa:** a câmera segue o scroll por uma mola criticamente amortecida (`src/engine/follow.ts`): começa e termina devagar, sem passar do ponto. O texto continua no scroll cru. No túnel, as faíscas aceleram com a velocidade do scroll. Reduced motion desliga a mola.
- Rótulo e aviso sem WebGL não falam mais do buraco negro na abertura.

## Ato I, a partida (26/11/2026, ver `docs/viagem.md`)

- **Linha do tempo:** a partida ocupa o começo do dwell (agora 9500 px) e o buraco negro mantém a linha do tempo dele (`q`), remapeada para depois. Pan até o planeta ficar no centro em 0,08; zoom e voo por baixo dos anéis até 0,18; o ponto que vira wormhole, revelado aos poucos, até a boca em 0,3; o túnel até 0,37; a calmaria até 0,41; o céu parado até 0,46. Os beats e enquadramentos do buraco negro não mudaram, só a posição deles no scroll (`atQ`).
- **Saturno contra a luz** (shader): crescente na borda iluminada, faixas, anéis com a divisão escura, iluminados por trás, a metade da frente sobre o planeta, e a estrela logo além da borda com quatro raios. O flare da tela fica preso à estrela; o pan leva o planeta para a esquerda (a estrela, mais longe, anda menos), então o flare muda. O ponteiro dá um pouco de paralaxe. No celular o planeta fica acima do texto.
- **O voo por baixo dos anéis** (pedido do Elias depois da primeira versão): o pan continua até o planeta ficar no centro; daí a câmera dá zoom, os anéis giram até a horizontal e o planeta sobe e sai do quadro, como se passássemos por baixo dos anéis. A estrela some atrás do planeta enquanto ele a cobre e volta depois.
- **O wormhole revelado aos poucos:** passado o planeta, um ponto minúsculo e brilhante acima do título cresce e desce para o centro. A galáxia de dentro e a borda ganham luz conforme ele chega perto. Perto da borda, as estrelas viram flashes finos.
- **O túnel visto da borda:** o fundo fica em cima e à esquerda, a parede com o universo borrado ondula e passa, faíscas saem do fundo. A tela chacoalha e clarões cortam o túnel.
- **A calmaria:** as faíscas desaceleram até parar, a parede escurece e o fundo se abre. **O céu parado:** estrelas finas, galáxias pequenas e uma nebulosa num canto, sem movimento. Daí o buraco negro aparece (a revelação como estrela vem no Ato II).
- **Sem o tranco** na saída do wormhole: a virada é a calmaria, como na cena descrita.
- **Imagem parada:** Saturno em gradientes CSS (crescente, anel inclinado, estrela). Uma regra antiga do celular pintava o buraco negro em todo `.still`; agora vale só para `.hole`.
- **Landing:** a porta mostrava um buraco negro e dizia "The long one starts at the edge of a black hole.", o que estragava a surpresa. Agora desenha um planeta com anéis contra a luz e diz "The long one starts out past Saturn." (a descrição de `/journey` acompanha).

Não verificado: LCP mobile de `/journey` deu 2,6 s com a máquina carregada (load average 9); medir de novo com a máquina tranquila. O piloto automático do ponto de não retorno veio depois, na #30 (ver o fim deste arquivo).

Prints: `docs/screens/fase-4b/horizon-departure-*.jpg` e `landing-door-planet.jpg`.

## Concept art escolhido (30/11/2026)

Das alternativas, ficam as que mais se aproximam do estilo visual do filme (pacote de 29/11 em `reference/handoff/2026-11-29-concept-art/keyframes/`, fora do repositório):

- **07, por baixo dos anéis:** `07-under-rings-desktop-alt`. O planeta enorme quase todo no escuro, só a borda iluminada por trás, os anéis em arco e a nave minúscula como silhueta. A outra versão mostrava a nave grande contra os anéis claros, mais ilustração e menos escala.
- **08, o wormhole:** `08-wormhole-desktop-alt`. Uma esfera escura e sutil que curva as estrelas e a Via Láctea em volta, como uma lente. A outra tinha uma galáxia espiral nítida dentro, mais cartão-postal. O shader atual (galáxia dentro, borda, lente) deve ir para esse tom: menos galáxia, mais distorção.
- **15b, a aproximação do tesseract:** `15b-tesseract-approach-desktop-alt`. A treliça dourada com estantes acesas nos nós, vista de cima com os pés do astronauta, na paleta âmbar do tesseract do filme. Vira momento próprio (10b em `docs/viagem.md`), entre a esfera com a rachadura e a colmeia cúbica. A outra versão, cinza com fagulhas, repetia a colmeia do quadro 16.

## Ritmo (02/12/2026, #86)

- A mola da câmera saiu (`src/engine/follow.ts` não existe mais). A imagem, o texto, o HUD e os alertas saem do mesmo progresso; a suavidade vem do deslize da engine entre paradas (`docs/arquitetura.md`, "Ritmo").
- Paradas na cena inteira, não só na partida: além das dez da partida, Elias no Off-axis (`atQ(0.36)`), o ponto de não retorno (`atQ(0.6)`), o primeiro alerta (`atQ(0.8)`) e a última fala com os quatro alertas (`LAST_LINE`, `atQ(0.91)`). O clarão não é mais da cena: o voo para a The fall é um corte pelo clarão único do palco (`flash` no registro, revisão Astra de 12/12/2026), sem a cena virar cartão.
- Voltando da queda, os alertas apagam também num corte (antes ficavam acesos se o progresso pulava direto para antes da queda).
- **Piloto automático no túnel (#30, 06/12/2026):** a boca do wormhole é o ponto de não retorno. Um gesto para baixo ali e o túnel e a calmaria tocam sozinhos, em 5 s, até `CALM_END`; o scroll volta ao visitante com o túnel aberto. Rolar para cima no caminho rebobina até a boca. Com reduced motion é um corte da boca para o fim da calmaria. Regra geral em `docs/arquitetura.md`, "Ritmo", item 10.

## Ato II, a estrela e a órbita (#31, 07/12/2026)

Quadros de referência: 11 (o buraco negro) e 12 (o disco visto de cima), no pacote de 29/11.

- **Uma estrela, e não é.** No céu parado depois da calmaria aparece uma estrela, mais forte que as outras, com o flare da lente. Ela fica onde o buraco vai estar no Off-axis, então a revelação acontece no lugar. O próximo gesto a aproxima: a lente começa a curvar as estrelas em volta e o ponto se resolve num disco pequeno com a sombra. O seguinte chega ao Off-axis: a primeira vista nítida é o buraco negro, com "Meet Elias.". Na prática é o mesmo buraco visto de 12000 raios (um ponto menor que um pixel), de 350 raios e de 15 raios no Off-axis. (A primeira versão usava um brilho difuso fora de foco no meio; saiu a pedido do Elias, ver o fim deste arquivo.)
- **A órbita.** Do Off-axis a câmera desce até passar rente ao disco, a 7 raios do centro e menos de um raio acima do gás, com o buraco no alto e o horizonte do disco curvando por baixo dele e subindo pela lente do outro lado. "Every story has a point of no return." fica nas duas paradas da órbita. As nuvens passam cada vez mais rápido; na segunda parada a câmera já anda mais pela órbita e daí solta e cai (a queda continua como era; o fim da queda é a #32).
- **Paradas:** depois do céu parado com a estrela (`DEPARTURE_END`), o brilho (`atQ(GLOW_Q)`, 0,28, nova), Elias (`atQ(ARRIVE_END)`, 0,36, onde já estava), a órbita (`atQ(ORBIT_Q)`, 0,5, nova) e o voo rasante (`atQ(DIVE_START)`, 0,6, onde antes ficava o ponto de não retorno no começo do mergulho). A cena ganhou dois beats; o primeiro alerta e a última fala não mudaram. O ponto de partida antigo, longe (`FAR`), saiu: agora é a estrela.
- **Dois programas que trocam, nunca empilham** (`shader.ts`). O da partida (planeta, wormhole, túnel, céu parado) e o do buraco negro (a luz distante, o ray marching e as nuvens de perto). Cada quadro roda um só: o da partida até o céu parado sumir, o do buraco negro dali em diante. Os dois desenham a luz distante e o céu do buraco do mesmo jeito, e a troca cai num ponto em que nenhum dos dois faz ray marching (o brilho ainda fora de foco), então ela não aparece. O da partida perdeu o ray marching, que só servia ao buraco negro. Onde o navegador compila em paralelo (`KHR_parallel_shader_compile`), o programa do buraco negro só é esperado quando precisa entrar em foco; até lá o da partida dá conta da estrela e do brilho. O catálogo de estrelas reais continua sendo um terceiro programa, só na partida.
- **As nuvens de perto:** só no programa do buraco negro e só perto da câmera (longe elas ficariam menores que um pixel e os riscos de antes continuam). Bancos de nuvem, tufos e fiapos ao longo da órbita, creme no alto e dourado e marrom entre eles, medidos a partir da posição da câmera em volta do buraco (a emenda do ângulo fica do lado oposto, atrás do buraco). A velocidade é animação de ambiente, que cresce com o progresso.
- **O anel de fótons** agora fica atrás do gás que está na frente dele. Antes ele passava por cima do disco; na órbita isso aparecia.
- **Qualidade (`quality.ts`, com testes):** cai sozinha abaixo de 50 fps (antes era abaixo de uns 35): resolução primeiro, depois passos do ray marching. Na partida, a nitidez extra do planeta sai antes; no Ato II ela não aparece, então o primeiro degrau já é resolução. E volta a subir, um degrau por vez, quando 90% do tempo dos últimos 3 s foi de quadros acima de 55 fps: um quadro perdido aqui e ali, normal num celular, não impede (a primeira versão exigia uns 180 quadros seguidos perfeitos e, na prática, nunca subia). Sobe a resolução primeiro, depois os passos, e o bônus do planeta só na partida (no Ato II ele não conta como degrau). Uma subida que não se segura (os quadros voltam a ficar lentos em menos de 10 s) é desfeita, em vez de baixar outra coisa, e a próxima espera o dobro; depois de três dessas a qualidade fica onde assentou. Uma pausa que a página conhece (a aba voltando, a montagem do renderer, a cena voltando à tela) não conta como lentidão, nem os 10 quadros seguintes. Um quadro longo sozinho conta como um quadro lento só: onde o WebGL é desenhado pela CPU (o runner do CI) todo quadro é longo, e a qualidade precisa cair ali; a caminhada lenta do `pacing.spec` depende disso para caber no tempo. No celular a resolução começa em 0,55.
- **Celular:** o buraco fica um pouco mais baixo na tela (o enquadramento em pé cortava a órbita no alto).
- **Sem WebGL:** a imagem parada acompanha: a estrela (ponto, brilho e quatro raios em CSS) até o brilho, o buraco negro no foco e, na órbita, o disco visto de cima (o gás claro embaixo, a sombra no horizonte). Antes o buraco negro aparecia parado logo depois do túnel e estragava a surpresa. A estrela parada fica onde o buraco parado vai estar, também no celular. Se o programa do buraco negro não linkar, as imagens paradas voltam no trecho que precisa dele (e o aviso de "sem WebGL" aparece); a partida continua desenhando.
- **O primeiro sinal:** o código da cena carrega tarde, quando a câmera chega perto, e um sinal dado antes disso (rolar, tocar, tecla) se perdia até o próximo. Agora conta como sinal o visitante já ter clicado, tocado ou digitado na página (`navigator.userActivation`) ou a câmera já estar depois do primeiro quadro da cena. Era a causa da instabilidade do teste sem WebGL no CI.
- **Reduced motion:** as nuvens quase param; os cortes de parada em parada continuam.
- **`beats.ts` e `frame.ts`:** as paradas ficam em `beats.ts`, que o registro de cenas importa e por isso vai junto no script do palco, carregado também na landing. A câmera e os efeitos (`horizonFrame`, instrumentos, falas) foram para `frame.ts`, que só a cena carrega. Com isso o script da landing caiu de 8,5 KB para 7,9 KB (gzip); antes desta separação, a câmera nova do Ato II somava 0,2 KB a ele.

Coberto por `beats.test.ts` (a estrela é um ponto, o brilho fora de foco, o foco no lugar da estrela, a câmera só se aproxima, a órbita rente e acelerando, o que cada parada mostra) e por `tests/e2e/horizon.spec.ts` (sem WebGL, a imagem parada certa atrás do texto em cada momento; com reduced motion, o túnel parado em `TUNNEL_END`). Com os relógios congelados pelo gancho `frozenClock` do build de teste, a comparação em pixels de reduced motion de `tests/e2e/journey-stops.spec.ts` passou a ver o shader inteiro, sem máscara. Os relógios do shader têm teste próprio em `clock.test.ts`. O que o teste não prova: os 50 fps num celular médio. No simulador a GPU é a do Mac; a sensação de verdade fica para um iPhone real.

## Ajustes do Elias na PR #103 (08/12/2026)

Prints dele em `reference/journal/capturas/2026-12-08/pr103-elias-*.png`, fora do repositório; quadros 09 a 12 do pacote de 29/11.

- **Do planeta ao wormhole, um céu só.** Antes, no fim do voo por baixo dos anéis, a imagem trocava para outro céu (estrelas de tela, não as do catálogo), e o gesto seguinte já pousava com o wormhole grande. Agora a câmera do planeta continua voando: o wormhole é um objeto nesse mesmo céu, numa direção um pouco acima do rumo de saída, e a câmera vira para ele enquanto ele cresce. As estrelas reais (o catálogo) e as procedurais são curvadas pela mesma lente em volta da esfera (`lensUv` no shader e a inversa exata no vertex shader de `starfield.ts`). Novas paradas: o ponto minúsculo logo depois da virada (`PLANET_END`) e a esfera pequena (`WORM_SMALL`, 0,285), antes da boca. A volta (rolar para cima) faz o mesmo caminho ao contrário.
- **O disco brilha por dentro.** A emissão cai com o raio a partir da órbita estável mais interna (3 raios de Schwarzschild): `(3/r)^2`, com a temperatura caindo como `r^-3/4` (branco por dentro, dourado, depois um marrom avermelhado fraco). A borda externa se apaga devagar e fica fina, deixando passar as estrelas. As imagens lenteadas, por cima e por baixo da sombra, seguem o mesmo perfil, porque são o mesmo disco visto pelo raio curvo. O brilho difuso em volta acompanha o disco interno. O anel de fótons continua fino e colado à sombra.
- **Sem moiré nas estrias.** O ruído do disco descarta as oitavas menores que um pixel (`fbmAA`): a largura de um pixel no disco sai do caminho percorrido pelo raio e da inclinação com que ele corta o disco (de lado, um pixel cobre muito mais raio).
- **A estrela continua estrela.** Saiu a elipse borrada. O ponto de luz com flare fica até o buraco ter alguns pixels; o mesmo ray marching desenha o buraco de 12000 raios para dentro (os passos crescem com a distância), então a lente já curva o céu em volta antes de a forma aparecer. Na parada do meio (350 raios) há um disco pequeno com a sombra, dentro de uma zona maior de estrelas puxadas pela lente; depois, nítido no Off-axis. O ponto some conforme o disco se resolve (entre 4000 e 250 raios).
- **O céu parado é por direção.** Para a lente poder curvá-lo, o céu do outro lado do wormhole (estrelas finas, uma nebulosa de um lado, galáxias pequenas) virou função da direção (`skyDir`), desenhada igual pelos dois programas. A troca para o programa do buraco negro acontece no céu parado, antes da parada da estrela (`SKY_SWAP`), onde os dois desenham a mesma imagem.

Prints antes e depois: `docs/screens/issue-31/elias-*.jpg`.

## Segunda rodada do Elias na PR #103 (09/12/2026)

Prints dele em `reference/journal/capturas/2026-12-09/elias-*.png`, fora do repositório.

- **Uma sombra só.** Havia dois círculos escuros: o grande, marcado pelo anel de fótons, com estrelas e um cinza dentro, e um menor e mais escuro, deslocado. Causa: os raios que entram com parâmetro de impacto abaixo do crítico (3√3/2) caem no buraco, mas muitos esgotavam os passos do ray marching espiralando antes de chegar ao horizonte e pintavam o céu. O círculo menor era só a parte que chegava ao horizonte, e o cinza, o brilho difuso que eles juntavam no caminho. Agora a captura é decidida pelo parâmetro de impacto (raio entrando com b < 3√3/2 cai, chegue ou não ao horizonte nos passos), e dentro da sombra não há brilho difuso. A sombra é uma só, com borda no anel de fótons.
- **O brilho colado à sombra.** O gás não para na órbita estável mais interna: dentro dela ele cai no buraco, ainda quente. O disco agora começa em ~1,7 raio, com a emissão limitada, e a imagem lenteada (por cima e por baixo) encosta na borda da sombra, sem faixa escura entre os dois. O anel fino só some atrás do gás que o raio cruza antes de passar pelo buraco (o que está na frente); a imagem lenteada de trás não o apaga. Contra o brilho branco ele se funde com a borda.
- **A descida em três gestos.** De "Meet Elias." até rente ao disco eram um gesto só; agora são três, com duas paradas no meio (`DESCENT_Q`, um terço e dois terços do caminho), a câmera andando a mesma distância em cada um. "Meet Elias." fica na primeira parada; "Every story has a point of no return." aparece na segunda, já sobre o disco.
- **Comparação com os quadros 11 e 12** (`docs/screens/issue-31/vs-keyframes-11-12.jpg`). O 11 bate no que foi pedido: uma sombra, a imagem lenteada abraçando a borda, o disco cruzando na frente. Diferenças que ficam: no quadro o anel fino aparece como um traço separado, o disco tem mais textura e uma borda fria azulada. No 12 a câmera do quadro está mais baixa e a imagem lenteada do disco sobe como uma parede à direita; a nossa órbita mostra a sombra em cúpula acima do disco.

## O wormhole e o túnel fiéis aos quadros 08 e 09 (09/12/2026)

O Elias disse que a viagem pelo wormhole estava longe das referências (print dele em `reference/journal/capturas/2026-12-09/elias-wormhole-viagem.png`, fora do repositório). Quadros: `08-wormhole-desktop-alt` (decidido em 30/11), `09-wormhole-tunnel-desktop` e `09-wormhole-tunnel-phone`.

O que diferia antes de mexer:

- **A forma e o momento.** Na parada da boca (`MOUTH_AT`) o `inside` já estava em 0,5: a esfera grande do 08 nunca aparecia, e a tela ia de uma bolha pequena e vítrea, em cima do título, direto para um túnel lavado. Era o print.
- **Dentro da esfera:** uma galáxia dourada com névoa cinza e reflexo de bolha. No 08-alt é quase escuro, com poeira marrom e estrelas, uma lente mais do que uma janela.
- **A borda:** no quadro, uma linha prateada fina, um anel escuro em volta e as estrelas puxadas em arcos. Aqui elas só eram empurradas para fora.
- **O túnel:** neblina cinza-bege, um brilho no alto à esquerda e riscos âmbar. No 09, anéis que passam, o tubo curvando, galáxias estiradas em âmbar e azul-prata, a saída branco-azulada um pouco à direita do centro e a borda do cockpit embaixo. No fim da calmaria a tela ficava cinza chapada.

O que mudou:

- **A boca segura a esfera inteira.** Ela cresce até o tamanho do 08 (raio de 0,27 da altura), à direita do título no desktop e acima dele no celular. O mergulho (`enter`) é o primeiro instante do piloto automático (cerca de 0,7 s): a esfera vai ao centro e enche a tela, e só então o túnel entra. O piloto automático continua de `MOUTH_AT` a `CALM_END`, em 5 s.
- **A esfera do 08-alt.** Por dentro, o céu do outro lado, que é o céu parado onde saímos (`skyDir`, visto pela câmera do buraco negro): reto no centro e dobrado até olhar para trás na borda, com a poeira da nebulosa desse céu. Uma linha prata fina com uma segunda borda mais suave por dentro (a espessura do vidro), um anel escuro em volta e as nossas estrelas puxadas em arcos.
- **O túnel do 09.** Anéis espaçados por igual em profundidade, cada um só um pedaço de volta, o tubo curvando (os anéis de perto centrados mais à esquerda), as paredes com o universo estirado em âmbar de um lado e azul-prata do outro, uma faixa de galáxia passando pelos lados, faíscas saindo do fundo e a saída branco-azulada. Embaixo, a moldura da janela da nave. Na calmaria as paredes escurecem para o azul-marinho, sem o cinza.

Diferenças que ficam, de propósito:

- **Sem a Via Láctea atrás da esfera.** No 08-alt ela cruza o quadro, mas o céu é o real: a direção do wormhole fica a 52° de latitude galáctica, longe da faixa (calculado com o catálogo, conferido por Sirius, Arcturus, Vega e Canopus). A poeira marrom vem do céu do outro lado, dentro da esfera. Se o Elias quiser a faixa, a saída honesta é mover o wormhole para perto do plano galáctico, o que muda a virada da câmera depois do planeta.
- **Sem a nave no 08:** depois dos planos de Saturno a câmera é a do visitante, em primeira pessoa (decisão 9 de `docs/viagem.md`).
- **Acabamento:** os anéis e as galáxias do 09 são pintados, mais lisos e com mais detalhe do que o shader desenha.

Comparação lado a lado: `docs/screens/wormhole-08-09/` (a da revisão 106b em `v3-*.jpg`).

### Segunda rodada, depois da revisão independente da PR #106 (09/12/2026)

A revisão reprovou o visual da primeira rodada (comparações dela em `reference/journal/capturas/2026-12-09/review106-*.jpg`, fora do repositório): o túnel era uma teia de raios e anéis brancos grossos; o quadro de repouso em `CALM_END` era um clarão azul com leque de raios, a mesma composição do print do Elias; a esfera ficava atrás do título em 1440x900 e 1920x1080; o fade do túnel claro sobre a esfera escura dava um salto de brilho; o título ficava por cima dos quadros mais carregados; e o túnel custava bem mais.

- **A esfera ao lado do título, de verdade.** O lugar dela sai da caixa do texto do primeiro beat, medida no DOM (o texto, não o bloco de largura total), relativa ao meio do canvas. Ela fica no espaço livre à direita; onde não cabe (celular, telas mais quadradas), acima do título. A borda é vidro: uma linha fina que pega a luz em dois pontos e some entre eles, uma segunda borda suave por dentro e um reflexo leve. Os arcos de estrelas lenteadas ficam entre 1,01 e 1,35 raio.
- **O mergulho com perspectiva contínua.** A esfera vira a boca do túnel: ela vai ao meio e cresce até a boca (raio 0,74 da altura no desktop, 0,62 no celular), e o túnel aparece dentro dela enquanto cresce, com o universo correndo do lado de fora. Não há mais fade sobre a tela inteira. O título sai quando o mergulho começa.
- **O túnel de vidro.** Faixas acetinadas em volta do tubo, cada uma menor que a anterior, iluminadas pelo fundo branco-azulado; realce de vidro onde a faixa vira para a luz; galáxias esticadas em volta das paredes com faixas de poeira largas; âmbar de um lado e azul-prata do outro. A ondulação das faixas é uma soma de senos: com ruído, apareciam costuras onde o hash da grade dava valores diferentes em células vizinhas. O tranco acende o fundo do túnel em vez de velar a tela.
- **O quadro de repouso.** Na segunda metade da calmaria o fundo se abre para o céu parado: em `CALM_END` vemos o céu com a estrela e o flare, e os últimos anéis do tubo em volta, perto das bordas. É a ponte entre o 09 e o 10. A estrela agora começa a aparecer na calmaria (`TUNNEL_END + 0.01`) e está inteira na parada seguinte, o céu parado sem o tubo.
- **O tempo no piloto automático.** O deslize vai em duas paradas com suavização, então o mergulho ficou mais curto (até `MOUTH_AT + 0.01`) e a calmaria começa em `TUNNEL_END`: o túnel cheio fica na tela de cerca de 1 s a 3 s dos 5 s.
- **Custo.** Cada pixel desenha só o que mostra: o planeta só fora da esfera, o céu do outro lado só dentro dela, o túnel só dentro da boca. O túnel usa 2 fbm e 1 `stars2`, e a faixa de fora, 1 fbm e 1 `stars2`. Medido no mesmo navegador (Chromium com Metal, mediana de 20 quadros, ms por quadro), main, primeira rodada, segunda rodada: no celular (1170x2532), boca 2,06, 1,84, 1,65; mergulho 3,35, 5,47, 2,77; túnel 4,29, 3,90, 1,99; repouso 4,29, 3,96, 2,81. No desktop (1920x1080), túnel 3,11, 2,90, 1,48.
- **Desacoplado do buraco negro.** O lado de dentro da esfera olha numa direção fixa (`FAR_FW`, a do céu parado), não mais na câmera do buraco negro (`holeCam()`).

Comparação: `docs/screens/wormhole-08-09/*-v2.jpg`.

## Abertura no escuro (09/12/2026, substituída em 13/12/2026)

- A primeira parada da Horizon é escura: o filme começa no escuro (`DAWN_END`) e Saturno e a estrela acendem com o primeiro gesto. Antes, a imagem parada do planeta (`.still.planet`) ficava acesa na primeira parada enquanto o shader desenhava preto (`dawn` 0): a cena abria com Saturno e o Sol brilhando, eles sumiam quando o shader assumia e voltavam no primeiro scroll. Agora a imagem parada segue o mesmo amanhecer do shader (`planet * dawn` no controlador e, antes de o controlador carregar, `--p` no CSS), então a parada mostra só o título sobre o escuro, com ou sem shader, e na troca de renderer o still copiado do último quadro também é escuro. Sem JS a imagem fica acesa. Coberto por `tests/e2e/journey-buttons.spec.ts`.

## Revisão 106b e preparo das camadas pintadas (10/12/2026)

Achados da revisão em `reference/journal/capturas/2026-12-10/review106b-*.jpg`; o depois em `prep106-*.jpg` (fora do repositório). O commit do Codex que junta o mergulho e o túnel num tubo só (85b6349) foi para a PR antes destas mudanças.

- **O repouso é o céu da parada seguinte.** Em `CALM_END` a calmaria desenhava uma nebulosa em coordenadas de tela, e a parada seguinte (`DEPARTURE_END`) trocava para o céu por direção, sem ela, e acendia o lens flare. Agora a nebulosa do quadro 10 (poeira azul-acinzentada com uma faixa âmbar, acima da estrela) e as estrelas finas estão em `skyDir`, presas a uma direção: o repouso, o céu parado e a lente do buraco negro veem a mesma nuvem no mesmo lugar (no Off-axis ela aparece curvada em volta do buraco, sutil). A estrela está inteira já no repouso, o risco anamórfico dela é uma função comum aos dois programas (`starStreak`), e o flare da lente só cresce a caminho do brilho (`lens`, de `DEPARTURE_END` a `atQ(GLOW_Q)`). Do repouso para o céu parado só somem os últimos riscos nas bordas. Coberto por `beats.test.ts` (mesma câmera, mesma estrela, sem flare nas duas paradas).
- **A esfera nunca sobre o texto.** O círculo da esfera saiu do controlador para `worm.ts`, com funções puras: o lugar na boca (`wormSpot`), o caminho do ponto até lá, empurrado para fora da caixa do eyebrow e do título pelo lado mais perto, sem salto (`clearOf`), e o mergulho (`wormAt`). Na `WORM_SMALL` ela podia encostar no eyebrow; agora não encosta em nenhum tamanho de tela.
- **O título sai antes de a esfera andar.** No celular, o título ficava por cima da esfera no começo do mergulho: ele saía 0,5 s depois do gesto e levava 0,7 s para sumir, enquanto a esfera já crescia na direção dele. Agora a primeira fala sai no primeiro quadro do piloto automático (`TITLE_LEAVES`, cerca de 0,1 s) com um fade de 0,3 s, e a esfera espera parada até `ENTER_FROM` (cerca de 0,45 s) e enche a tela em `ENTER_END` (cerca de 1 s). `worm.test.ts` refaz o piloto automático no tempo (`glideAt`) e verifica que, em sete tamanhos de tela, a esfera só alcança o texto depois de o fade terminar, e que o mergulho chega à boca do túnel sem salto (centro, raio e `inside` contínuos, e a boca fica onde o túnel é desenhado até o fim do túnel).
- **Nenhuma leitura de layout no quadro.** A caixa do título é medida num `ResizeObserver`, quando as fontes terminam de carregar e quando a cena aparece. O tamanho da cena também vem do observer, então o loop do rAF e o `draw` não leem mais `clientWidth`/`clientHeight`.
- **Números do shader comentados** (túnel, céu da calmaria, faixa de fora, borda da esfera, lado de dentro); o `vec2` morto saiu no commit do tubo único.

### As camadas pintadas do túnel

O Elias decidiu que o túnel usa camadas pintadas pelo Gemini a partir do quadro 09. Chegaram quatro (`wall-color`, 2048x1024, sem emenda nas duas direções; `wall-streaks`, aditiva; `outer-band`, 2048x512; `far-glow`, 512x512); três estão no ar. A `outer-band`, uma faixa de galáxia para fora da boca, saiu na terceira revisão: o céu real não tem faixa nessa direção e a boca agora cresce por cima de tudo (abaixo).

- **No shader** (`tunnel()`, `paintedTunnel()`): u é o ângulo em volta da parede (uma volta, 2048 texels) e v a profundidade do tubo, com π de profundidade por altura de textura para os texels ficarem quadrados, vezes 1,6 para mais anéis. v rola pelo tempo (o mesmo relógio do túnel procedural) e pelo progresso dentro do túnel (`uTubeV`), então rolar para trás e para frente move a parede. Os riscos correm 1,6 vez mais rápido que a parede, esticados 1,75 vez, e o brilho do fundo fica centrado no fim do tubo. A emenda do `atan` (à esquerda do tubo) não aparece: com `OES_standard_derivatives`, cada bloco de 2x2 pixels escolhe entre dois u que pulam em lados opostos (truque de Tarini); sem a extensão, a emenda pode aparecer como uma linha fina.
- **Filtro:** mipmaps trilineares e filtro anisotrópico (até 8x) onde existe. A ponta do tubo encolhe a parede muitas vezes, e sem mipmap ela viraria moiré.
- **Carga:** só quando o renderer é construído, o que exige o visitante na jornada e a Horizon na tela; a landing nunca pede as camadas (`landing-intent.spec.ts` inclui `/textures/`). Os arquivos ficam guardados comprimidos entre renderers; a decodificação é fora da main thread (`createImageBitmap`). O envio para a GPU é de uma camada por quadro, só com a imagem parada há 0,3 s e o túnel fora da tela, então nada aparece de repente no meio do mergulho nem pesa num gesto.
- **Formato e orçamento:** WebP, convertido dos PNGs por `scripts/wormhole-layers.mjs`, que recusa camada com tamanho errado ou acima do orçamento. Orçamento (`layers.ts`, verificado por `layers.test.ts`): parede 360 KB, riscos 160 KB, brilho 32 KB, 552 KB no total. No ar: 129,5, 18,8 e 4,6 KB, 153 KB. Na GPU, com mipmaps, uns 23 MB.
- **Fallback:** o túnel procedural, enquanto as três camadas não estão na GPU ou se um arquivo falhar (a camada que chega depois de o contexto ir embora é fechada, nunca enviada).
- **Liberação:** o `onFree` apaga as texturas antes de devolver o contexto.
- **Padrões de teste:** `node scripts/wormhole-layers.mjs --test` gera padrões (grade, faixas, riscos) no lugar das camadas, para conferir o caminho com outro conjunto.

### Medidas

Shader no mesmo Chromium com Metal, numa máquina carregada (load average entre 20 e 40), mediana de 3 rodadas de 60 quadros cada, ms por quadro, antes (85b6349) e depois. Celular 390x844 a 3x, com a resolução que o controle de qualidade escolheu (842400 px): boca 2,8 e 1,9; mergulho 3,7 e 1,6; túnel 2,3 e 1,8; repouso 3,1 e 1,9. Desktop 1920x1080: túnel 3,5 e 3,9; repouso 4,9 e 4,3. Com as texturas de teste: túnel 2,2 no celular e 3,9 no desktop. As diferenças no desktop ficam dentro do ruído da máquina.

Lighthouse mobile (`perf/measure.sh`, mediana de 5, local), antes e depois: `/` 100 e 100, LCP 903 ms nos dois, TBT 0, 138 KB nos dois, rolagem com 0,9% de quadros longos e p95 de 16,7 ms nos dois. `/journey` 60 e 60, LCP 4,81 s nos dois, TBT 1042 e 1053 ms, 3317 e 3322 KB (+5 KB de JS: o carregador das camadas e a geometria da esfera). O Lighthouse não chega ao túnel; as camadas não entram nesse peso porque só carregam depois da interação.

### As camadas pintadas no ar (11/12/2026)

Chegaram as quatro camadas do Gemini (`reference/handoff/2026-12-10-wormhole-layers/`, fora do repositório, com `LAYERS.md` e um `preview.jpg`). Convertidas pelo script: parede 129,5 KB, riscos 18,8 KB, faixa 44,9 KB, brilho 4,6 KB, 197,7 KB no total, contra 672 KB de orçamento. `LAYERS_LIVE` está ligado: toda jornada as carrega, sempre depois de o renderer ser construído, nunca na landing.

- **Orientação:** em `wall-color` as bandas âmbar e azuis correm na horizontal da imagem e os riscos de `wall-streaks` na vertical. Com u = ângulo e v = profundidade, isso já põe as bandas em anéis em volta do tubo e os riscos correndo para o fundo: não foi preciso girar.
- **Ajustes pelo `LAYERS.md` e pelo quadro 09:** a parede com mais contraste (gama 1,5, ganho 1,7: a pintura é macia e o vidro do 09 é escuro entre as bandas claras), 1,6 vez mais anéis do que os texels quadrados dariam, e uma torção suave de 0,05 de volta que desce o tubo. Os riscos esticados 1,75 vez e correndo a 1,6 vez a velocidade da parede, com força 0,8, somem na calmaria. O brilho do fundo com força 1,25, até 0,32 do raio da boca. A faixa de fora atravessava a tela atrás da boca; saiu na rodada seguinte (abaixo).
- **Enquadramento:** para a faixa aparecer como no 09, a boca no desktop ficou menor e à direita (centro 0,1, raio 0,62 da altura, fundo um pouco à direita do centro dela), e no celular o fundo desceu (0,26 do raio abaixo do centro), como no 09 do celular. O mergulho continua sem salto (`worm.test.ts`).
- **Custo no celular** (mesmo método de antes, máquina com load average perto de 23, mediana de 3 rodadas, ms por quadro, antes e com as camadas): túnel 3,1 e 3,4, repouso 3,6 e 3,4, mergulho 3,8 e 3,1. Dentro do ruído.

Diferenças que ficam: no 09 a parede de perto dobra para fora da boca e a faixa passa por trás dela com distorção; aqui a boca é um círculo limpo com a borda de vidro. As imagens: `reference/journal/capturas/2026-12-11/layers106-*.jpg` e, no repositório, `docs/screens/wormhole-08-09/v4-*.jpg`.

## Terceira revisão independente da PR #106 (11/12/2026)

Achados em `reference/journal/capturas/2026-12-11/review106c-*.jpg`; o depois em `fix106c-*.jpg` (fora do repositório). A esfera (achado 6) fica para depois de o Elias ver.

- **A câmera dentro do tubo.** O túnel só era desenhado dentro do círculo da boca, de raio 0,62 da altura: um alvo chapado visto de frente, com borda dura, cantos pretos e a faixa da galáxia em volta. Agora o túnel tem um enquadramento próprio, fixo na tela (`uTube`: centro e raio da borda de perto, o mesmo 0,62), e a boca cresce no mergulho até passar do canto mais distante da tela (`mouthFor`, raio até o canto mais 0,05). A parede de perto passa das bordas, o ponto de fuga fica à direita do centro como no 09, e não sobra círculo nem canto preto. No celular, as bandas giram um pouco em espiral para o fundo (0,1 de volta por unidade de profundidade), como no 09 do celular.
- **A cabine na tela toda.** O `cockpit()` saiu de dentro do túnel e é aplicado no fim de `departure()`, sobre a imagem inteira, do mergulho até a calmaria abrir.
- **Sem faixa da Via Láctea.** Ela surgia do nada no mergulho, quando `rushing()` entrava com `uIn`. O céu real não tem a faixa nessa direção (o wormhole está a 52° do plano galáctico), então fora da boca fica o mesmo céu de antes do mergulho, e a boca cresce por cima dele. `rushing()` e a camada `outer-band` saíram; ficam três camadas, 153 KB.
- **A saída do túnel.** A calmaria era uma dupla exposição: o túnel desbotava por cima do céu seguinte. Agora a câmera sai pelo fundo: o tubo passa por ela (o túnel aproxima até 14 vezes, cada vez mais rápido) e o fundo abre um buraco para o céu do quadro 10, que cresce até encher a tela em `CALM_END`. A luz do fundo vaza pela abertura e pela borda dela e se apaga na saída, então o buraco não fica um disco escuro. O repouso continua igual ao céu da parada seguinte.
- **O header no celular.** Sobre o túnel claro, o `mix-blend-mode: difference` deixava o "Work →" cinza sobre cinza. Enquanto a Horizon está no túnel, ela marca `data-bright-view` no `html`, e o header perde a mistura e ganha sombra e um véu escuro no topo (CSS em `Horizon.astro`). A landing nunca marca isso. A faixa preta no topo no tranco era a borda da imagem tremida: o tranco agora também aumenta a imagem em 3%.
- **Testes.** `layers.test.ts` com um contexto falso: as camadas só ficam prontas quando todas sobem, um arquivo que falha mantém o túnel procedural, o `dispose` apaga todas as texturas e uma camada que chega depois de o contexto ir embora é descartada. `horizon.spec.ts`, no navegador, lê o `uLayers` que o shader recebe: 1 com as camadas, 0 quando uma falha. O teste de `layersWanted` só conferia uma constante; a chave saiu.

Custo no celular (mesmo método, máquina com load average entre 4 e 8, mediana de 3 rodadas de 60 quadros, ms por quadro, 85b6349 e agora): túnel 1,7 e 1,5; saída (no meio da calmaria) 3,2 e 2,2; mergulho 2,5 e 2,4; boca 2,3 e 2,8 e repouso 2,2 e 2,8, os dois sem mudança de código e dentro da oscilação entre rodadas. Desktop 1920x1080: túnel 3,5 e 3,3; repouso 5,0 e 4,3.

### Ajustes da revisão curta (11/12/2026)

- **Ultrawide.** Em 2560x1080 o buraco da saída crescia centrado no fundo do tubo, à direita, e sobrava um arco do túnel na borda esquerda entre p 0,444 e 0,452. Quando o canto mais distante passa de 1,8 raio do tubo (o de 1440x900), o buraco se desloca para o meio enquanto abre e cresce na mesma proporção, e chega a todos os cantos juntos. Em 16:10 e no celular os dois fatores dão 1 e nada muda.
- **Parede esticada.** No mesmo 2560, entre p 0,37 e 0,42, a parede além da borda de perto (profundidade abaixo de -0,4, que em 1440 e 390 não aparece) virava uma mancha laranja à esquerda: ela agora escurece até 35% ali.
- **Testes.** O teste da camada que chega depois do `dispose` agora confere que nenhuma textura sobe e que cada imagem decodificada é fechada; ele falha sem a guarda que descarta a camada atrasada. A guarda repetida em `upload()` saiu, porque nunca decidia nada. Os e2e das camadas esperam as subidas de fato (`texImage2D` do tamanho das camadas), e não um tempo fixo: o positivo espera as três antes de entrar no túnel; o de falha confere que o pedido de `wall-color` falhou, que as outras duas subiram e que o `uLayers` fica em 0 dentro do túnel.

## Saturno devolve a escala à viagem (13/12/2026, #49 e #109)

Plano do Astra em `reference/journal/revisoes/2026-12-13-astra-saturno-plano/PLANO.md` (fora do repositório), com as revisões de 12 e 13/12. Capturas antes e depois em `reference/journal/capturas/2026-12-13/saturno-nave/`.

### O que mudou

- **A primeira parada já está acesa.** O amanhecer começa em 0,68 (`dawn = 0,68 + 0,32 · smooth(0, DAWN_END, p)`): Saturno contra a luz, o Sol encostado no limbo às 10h e uma única borda creme acesa sobre o hemisfério escuro (um brilho de borda no shader, voltado para o Sol). A imagem parada (`first-frame-{wide,tall}.webp`) é o próprio p = 0 do shader, com a nave e o brilho, sem barras nem HTML. Ela não depende mais de `--p`: fica acesa até o shader desenhar o mesmo quadro (`data-ready`) e, sem WebGL, até a próxima imagem parada (a estrela, em `CALM_END`), então 08 nunca fica vazio.
- **A frase só na primeira parada.** "The long version starts far from here." sai durante o primeiro gesto, presa ao progresso (`--first-alpha = 1 − smooth(TITLE_FADES, TITLE_LEAVES, p)`, de 0,012 a 0,036), sem a transição de opacidade do CSS. Em 0,04 já não há frase. No desktop ela fica à esquerda do planeta (x de 86 a 625 em 1440, centrada na altura); no celular, abaixo do planeta, centrada em 0,675 da altura, nunca acima de 0,571 (o molde do celular de #109). Com movimento reduzido, a frase fica na primeira parada e troca sem voo.
- **A câmera é uma função pura do progresso** (`saturn.ts`, com testes). O operador atrasado só existe da saída para o wormhole em diante; até lá o enquadramento é exato, então o corte não depende da velocidade nem do sentido do gesto.
- **06, o planeta contra a luz.** Três chaves por formato, ajustadas na carga (mínimos quadrados) para o centro e o raio equatorial do plano, com o Sol tangente ao limbo às 10h. O Sol fica no lugar dele no céu (o mesmo `SKY_TURN`): a câmera anda em volta do planeta até vê-lo ali, nunca o contrário. Outros tamanhos escalam os centros pela largura e pela altura e o raio pelo menor fator (desktop: largura/1440 e altura útil entre as barras/602; celular: largura/390 e altura/844).
- **06 para 07, o corte no anel.** De 0,102 a 0,132 a câmera chega perto da borda próxima do anel com uma lente longa. Em 0,132 há um corte para a câmera mais próxima, com a mesma mira, o mesmo roll e a mesma lente: só muda o lugar de onde ela olha, na reta que passa por um ponto da Divisão de Cassini, então a divisão é a mesma linha nos dois quadros (menos de 2 px de diferença em 1440) e todas as estrelas ficam onde estavam. A câmera inclina para baixo no mesmo ritmo dos dois lados (a divisão sobe 9,17 alturas por unidade de progresso, 0,49 da altura no corte, 12° subindo para a direita), então o corte cai no meio de um movimento. O ganho do anel sobe de 0,120 a 0,144, nunca no corte, e a exposição das estrelas não cai abaixo de 0,18 nesse trecho.
- **07, por baixo dos anéis.** Do close (0,1655) uma órbita contínua (raio, altura e ângulo, nunca uma corda por dentro do planeta ou dos anéis) leva ao take alt, com a câmera 40° abaixo do plano dos anéis: o lado próximo dos anéis fica fora do quadro, em cima, e o lado de lá passa atrás do planeta. A curva escura do ventre desce, encontra a faixa e volta a subir, com um crescente fino embaixo, e a nave fica no céu escuro abaixo da faixa (borda externa a 570 de 900 na coluna da nave). A exposição do planeta cai à metade ali, para o globo continuar escuro. A luz fica a do contraluz o tempo todo (o modelo do close do filme mostrava o lado diurno visto de baixo dos anéis).
- **08, a esfera.** O lugar dela na boca não depende mais do título (`wormSpot(aspect)`: 996, 432, raio 234 em 1440 x 900; 195, 344, raio 143 em 390 x 844). O ponto vai de onde a câmera o vê até esse lugar uma vez só (antes o deslocamento era somado duas vezes).
- **A nave** (`ship.ts`, variante `compact`). A mesma de 05b, com a mesma pose e o anel girando no mesmo relógio (`ringPhase`, uma volta a cada 40 s, parado com movimento reduzido). Pequena: contorno grafite de 1,8 px, um arco creme de 120° do lado do Sol (45% na sombra), eixo de −1r a +1,33r, cubo, bloco na popa, motor âmbar fora da elipse e sem cauda; os raios somem de 10 a 7 px e dois pontos opostos no aro continuam mostrando o giro. Ela vai pela tabela do plano (`shipAtProgress`, interpolação cúbica monotônica, 16 a 32 px), passa para a sombra entre 0,178 e 0,208, aponta a proa para onde vai na tela (a tangente do próprio caminho, ver abaixo) e, no mergulho, cresce 12% e sai pelo rodapé enquanto some. Desenhada no canvas 2D que já existia, depois do flare: nada novo para baixar.
- **05b para 06.** O escuro da Terra na saída só chega a 0,72 e a nave da Terra some entre 0,92 e 0,97 do progresso dela (no estilo do canvas, porque o último quadro fica nele quando a Horizon pega o contexto), então as duas naves nunca aparecem juntas no dissolve.
- **Barras.** `data-cutscene` vale até a boca inclusive (`p <= MOUTH_AT`), sempre sem movimento reduzido; no celular continuam sem barras.

### Tabela de p (desktop / celular)

| p | O que se vê | Nave D | Nave C |
|---|---|---|---|
| 0 | Saturno 1040,450 R229 / 195,260 R130, Sol às 10h, frase | 745,348 Ø30 | 135,354 Ø22 |
| 0,040 | Saturno 1020,450 R250 / 195,260 R144, sem frase | 722,377 Ø28 | 157,377 Ø21 |
| 0,099 | Saturno inteiro 760,450 R279 / 195,270 R158 | 639,531 Ø26 | 215,403 Ø20 |
| 0,132 | corte no anel | | |
| 0,1655 | close: a faixa mais fina, a borda de baixo na coluna da nave | 573,562 Ø24 | 235,450 Ø18 |
| 0,2255 | por baixo dos anéis (07) | 482,626 Ø24 | 260,510 Ø18 |
| 0,250 | o ponto | 456,637 Ø23 | 247,536 Ø18 |
| 0,285 | a esfera pequena | 427,644 Ø22 | 196,567 Ø17 |
| 0,350 | a esfera 996,432 R234 / 195,344 R143 | 395,651 Ø21 | 116,582 Ø16 |

### Diferenças que ficam

- O cabeçalho no celular sob os anéis (`data-bright-view` de p até 0,26, item 8 do plano) ficou para a PR do cabeçalho, que mexe em `Header.astro`.
- As câmeras do corte, do close e de 07 foram ajustadas para 1440 x 900 e 390 x 844 e ficam fixas no mundo; em outros tamanhos do mesmo formato a lente é a mesma e a largura visível muda. 06 é ajustado para cada tamanho.
- A fotometria (o brilho da borda às 10h, o ganho do anel visto de baixo) foi ajustada a olho no Chromium com Metal e fica para o teste visual do Astra.
- A tangência do ventre em 07 ficou em 0,45 da altura no desktop e 0,42 no celular, acima dos 0,55 e 0,49 do plano, para a faixa não passar na nave.

### Primeira rodada de correções (13/12/2026, revisão do Astra em 21257a5)

Revisão em `reference/journal/revisoes/2026-12-13-astra-pr127/REVISAO.md`; capturas da ida e da volta em `capturas/2026-12-13/saturno-nave/depois-r1/`.

- **07 perdia o planeta.** A câmera ficava logo acima do plano: a face iluminada dos anéis passava na frente do globo e sobrava uma diagonal de sombra. Agora ela fica 40° abaixo do plano (por formato), com o planeta na frente do lado de lá dos anéis, como no 07-alt. Testado em `saturn.test.ts`: na coluna do meio, de cima para baixo, planeta, anel e céu; a nave sobre o céu.
- **O reflexo piscava no corte.** No celular a câmera de longe via o Sol e a de perto o via atrás dos anéis, então os fantasmas do flare apagavam de uma vez em 0,132 e voltavam no recuo. A cobertura do Sol pelas duas câmeras agora é misturada de 0,128 a 0,136 (`CUT_BLEND`), nos dois sentidos. Testado em `worm.test.ts`.
- **O giro sumia na sombra.** Os dois encontros dos raios com o aro ficam com quase toda a luz na sombra do planeta (o resto do aro continua a 45%), então o giro continua legível em 07.

### O eixo da nave na trajetória (14/12/2026, pedido do Elias)

A proa seguia um ângulo fixo (o de 05b, depois −1,12 no desktop e +1,12 no celular) e, de 0,2255 em diante, virava para o wormhole. Medido contra a tangente do caminho na tela, o desvio era de 40° a 90° até 0,2255 e de 105° a 175° depois: a nave andava de lado e, no fim, de ré. Agora a rotação sai da corda do próprio caminho em ±0,002 de progresso (`shipAtProgress`). O desvio máximo caiu para 1,9° no desktop e 1,0° no celular, nas curvas das marcas, e a proa gira no máximo uns 4° por milésimo de progresso, sem salto no corte. Em 05b a nave da Terra continua com a pose dela. Na troca para Saturno a proa muda de direção dentro do dissolve. A nave da Terra some de 0,92 a 0,97 do progresso dela, no canvas e também na imagem parada (camada própria, abaixo), então as duas não aparecem juntas nem quando a Terra ainda está na imagem parada. Capturas em `capturas/2026-12-14/saturno-eixo/`.

### Terceira revisão do Astra (14/12/2026, 4764b02)

Revisão em `reference/journal/revisoes/2026-12-14-astra-pr127-r3/REVISAO.md`.

- **A primeira pintura com a pose antiga.** As imagens paradas (`first-frame-{wide,tall}.webp`) ainda tinham a nave na pose de antes do eixo novo: ao mover o ponteiro sem rolar, o shader assumia e a nave virava 58° no desktop e 47° no celular. Agora elas saem de um script, `scripts/horizon-stills.mjs` (o p = 0 do shader no build, com a nave e o brilho, sem barras nem HTML, com teto de bytes igual ao das imagens anteriores), que deve rodar de novo sempre que o primeiro quadro mudar. Pesam 11,1 KB e 7,6 KB (antes 11,8 e 8,4). `stills.test.ts` procura o núcleo âmbar do motor na imagem onde `shipAtProgress(0)` o põe e falha se ele estiver do lado oposto: reprova as imagens antigas.
- **Duas naves no dissolve com a Terra na imagem parada.** A nave da Terra fazia parte da imagem parada (`first-frame-*.webp` da Terra), e o fade de 0,92 a 0,97 só chegava ao canvas. `scripts/earth-ship-layer.mjs` tirou a nave da imagem (o céu refeito linha a linha embaixo dela) e a pôs numa camada própria (`ship-{wide,tall}.webp`), sobreposta à imagem com a mesma rampa (`Earth.astro`). Imagem e camada juntas pesam um pouco menos que a imagem antiga (57,6 e 43,7 KB, antes 57,7 e 44,0).

### Saturno, corte do Elias (14/12/2026)

A montagem de 14/12 substitui a tabela de p de 13/12. Cada corte fica entre paradas. A câmera depende do progresso até a saída da cabine, nos dois sentidos. O atraso só começa na aproximação do wormhole.

| Plano | Tempo aproximado | Paradas de Horizon |
| --- | --- | --- |
| Plano geral, Sol e flare à esquerda | 0 a 19,5 s | 0, 0.04, 0.078 |
| Anéis sobre as nuvens, terminador para a esquerda | 19,5 a 36 s | 0.09, 0.118, 0.146 |
| Cubo e braço da nave saem da sombra | 36 a 45 s | 0.155, 0.184 |
| Limbo escuro e nave à direita, diminuindo | 45 a 55 s | 0.194, 0.22 |
| Instrumentos | último corte | 0.227 |

Na cabine a câmera fica parada de `CABIN` (0.224) até `FLY_OUT` (0.23), e a parada 0.227 cai no meio dessa espera, longe do corte e da virada para o wormhole (`saturn.ts`, testado em `saturn.test.ts`). O casco e a ponte são pintados uma vez por progresso e tamanho e copiados nos outros quadros (`onboard.ts`).

Os dois primeiros planos retomam as lentes calibradas do Horizon anterior à #127. No celular o enquadramento é vertical e sem barras. No desktop as barras continuam desde a Terra. O plano do casco mostra em detalhe o anel de quatro braços da partida, desenhado em Canvas 2D. A cabine é um painel próprio com sinal, órbita e atitude. Não há ator, interior de filme nem áudio. A última virada usa o céu de catálogo da própria cena.

Sem WebGL, a primeira imagem fica até a próxima decodificar. O navegador pede só o formato atual, conforme o visitante avança. Refaça as imagens da partida até o túnel com `scripts/horizon-stills.mjs` depois de mudar planos ou paradas. O teste de imagens compara todas as paradas de cada formato. Capturas e vídeos locais em `reference/journal/capturas/2026-12-14/saturno-refino/`.

## Wormhole, entrada e saída (15/12/2026, plano do Astra em `reference/handoff/2026-12-15-casco-e-wormhole/PLANO.md`)

O Elias reportou que a entrada era abrupta (num quadro fora, no seguinte dentro) e que a saída pedia vários gestos até o buraco negro aparecer.

- **Uma coordenada radial só.** O mergulho deixou de ser uma mistura de 0,013 de progresso entre duas projeções. O raio da esfera segue uma cúbica monotônica em log R pelas marcas do plano (`worm.ts`, `ENTRY_P`): 0,35 a esfera na boca (0,26/0,17 da altura), 0,362 (0,34/0,23), 0,378 (0,58/0,36) e 0,393 o raio de `mouthFor`, quando a borda sai da tela. O centro anda com a mesma fração (`entryAt`). O túnel é desenhado no referencial da esfera (`uTube` acompanha o círculo, a borda de perto na mesma fração do raio que na boca) e o fundo dele nasce ancorado no núcleo visto pelo vidro, indo para o lugar final junto com a borda. A abertura se espalha do centro para fora com uma máscara radial suave; entre ela e a borda ficam o vidro e o céu do outro lado. No piloto automático isso dá cerca de 1,65 s de expansão no desktop, com uns 16 quadros em que vidro e parede aparecem juntos.
- **Nave, barras e cabine pelo mesmo progresso.** A nave desce pelo rodapé de 0,35 a 0,372 (`aboard`), as barras de cinema saem com ela pela variável `--bars-out`, sem transição de relógio, e o quadro da janela da cabine sobe de baixo (`cabin`) em vez de aparecer por fade. O tremor começa quando o último canto é engolido e para em 0,42. O ganho E (`gain`, antes do tone mapping) segue as marcas do plano.
- **Um catálogo só.** O catálogo de Saturno é desenhado uma vez num cube map (`starfield.ts`, `bake`; 1024 px por face, 512 em toque) e os dois programas o leem por direção em `skyDir`: pelo vidro, na calmaria, no céu parado e atrás do buraco negro. Uma rotação fixa (`skyTurn` no controller) leva o referencial do buraco negro ao do planeta, com a câmera do céu parado olhando para onde a câmera do planeta olhava ao entrar. Fora da esfera continuam os pontos do catálogo com a lente local, agora escondidos só sob a cabine. As estrelas procedurais (`stars`) ficam só até o cube map existir; a poeira, as estrelas finas sub-pixel e os riscos continuam.
- **Saída em dois gestos até OFF e três até A.** `DEPARTURE_END` saiu das paradas (a constante fica para `atQ`). Depois do piloto: 0,46 → 0,55, a distância segura até a troca de programas (`SKY_SWAP`, 0,49) e cai em log de 12000 a 60 raios, já com sombra e arco dourado (`GLOW_DIST` passou de 350 para 60); os riscos somem no primeiro quinto. 0,55 → 0,60, de 60 a 15 raios, "Meet Elias." no quadro nítido. Depois as duas `DESCENT_Q` e A (`ORBIT_Q`, 0,6875), com o enquadramento de A intocado.
- **Revisão do Astra na #135.** O ponto distante e o risco anamórfico somem quando o raio da sombra chega a 1,5 pixel renderizado (`pointLeft`, no TypeScript e no shader), não só pelo `focus`, então não brilham mais dentro da sombra. As estrelas do catálogo que a lente colocaria dentro da borda da esfera (as que ficam a menos de 0,15 R do centro) são escondidas, contando o tamanho do sprite. O tremor começa em 0,393 e a ampliação que esconde a borda acompanha a amplitude dele, sem degrau de 3%.

### A nave no próprio eixo e fora da abertura (15/12/2026, bugs do Elias)

Capturas do Elias em `reference/journal/capturas/2026-12-15/bugs-elias/` (os arquivos a partir do 04 estão deslocados em um em relação às legendas do README: a abertura é o arquivo 06, os anéis "perfeitos" são o 07, o casco é o 08 e o 09, o voo fora do eixo é o 10 ao 12).

- **Sem nave no primeiro plano.** "The long version starts far from here." é o planeta sozinho: `shipAtProgress` devolve `null` antes de `CUT_AT` e a nave só entra no corte para os anéis. Na ida a nave da Terra some no dissolve (0,92 a 0,97 do progresso dela) e nenhuma outra aparece; na volta ela some no corte. As imagens paradas da abertura (`first-frame-*`, `stop-1-*`, `stop-2-*`) foram refeitas sem ela; `stills.test.ts` deixou de procurar o motor em p = 0.
- **A causa do voo fora do eixo.** A rotação seguia a tangente do caminho no canvas (a correção de 14/12, acima). No plano do limbo (0,194 a 0,22) a câmera faz uma panorâmica para a direita e para cima mais rápida que a nave: ela andava para a esquerda na tela, mas o planeta escorregava ainda mais, então contra o cenário ela ia para a direita e para cima, de ré, com o motor na frente. Na Terra era outra forma da mesma causa: a rotação era um ângulo fixo, escolhido à parte do trajeto.
- **A regra agora.** A nave anda ao longo do próprio eixo de giro, com o motor atrás, e a rotação sempre sai do movimento (`bowAlong` em `ship.ts`). O movimento é o que o visitante vê contra o cenário: no limbo, a posição da nave um instante depois é levada para a vista deste instante (`rayAt` e `project` em `saturn.ts`), o que tira a panorâmica. A proa fica entre 73° e 70° no desktop e entre 46° e 35° no celular ao longo do plano, sem salto. Nos anéis (0,09 a 0,146) a câmera também gira, mas a nave já ia junto do cenário (2° de diferença no desktop, 11° no celular), por isso o plano ficou como estava, a pedido do Elias. O caminho até o wormhole também não mudou.
- **Imagens.** `stop-8-*` e `stop-9-*` foram refeitas com a pose nova. Capturas e vídeos de ida e volta em `reference/journal/capturas/2026-12-15/nave-eixo/`.

### O casco como malha (15/12/2026, plano do Astra)

O Elias achou o plano do casco esquisito (capturas 09 e 10 em `reference/journal/capturas/2026-12-15/bugs-elias/`). Plano do Astra: seção "Casco" de `reference/handoff/2026-12-15-casco-e-wormhole/PLANO.md`. A 08, os anéis de perto, é a régua e não mudou (0,09, 0,118 e 0,146 iguais à #136).

- **Malha no WebGL da cena.** O `drawHull` em Canvas 2D saiu. `hull.ts` monta a nave (anel em tubo octogonal com 32 módulos e juntas de grafite, quatro braços octogonais em cinco seções com juntas, calhas de cabo e pés no anel, cubo largo e baixo com anel de rolamento, colar da porta com dois lábios chanfrados, poço escuro e travas, espinha com dois tanques e o bocal do motor) e a câmera; `hull-gl.ts` desenha depois do céu e das estrelas, com teste de profundidade, no mesmo contexto. Sem asset novo: a geometria é gerada no código.
- **Material.** Alumínio pintado marfim, rugoso (0,55 a 0,75 por painel), painéis desencontrados por fileira com tons diferentes, rebites, placas de serviço mais escuras, radiadores com aletas, mantas foscas acolchoadas e juntas de grafite. Oclusão de contato onde as peças se encostam, rebote âmbar fraco vindo do planeta e só as quinas que pegam o sol chegam a creme. Mesmo tone mapping do céu e ganho E antes dele.
- **Eixo e luz.** O eixo da nave é o rumo dela no fim do plano dos anéis, descontada a panorâmica (`shipAxis`, mesma conta do limbo da #136), proa (a porta) à frente e motor atrás. O sol é o baixo da 08 (`lowSun`). Com esse eixo o sol fica 30° atrás do plano do anel, então a face da proa e o poço ficam sempre na sombra e a luz rasante só pega flancos, cubo e anel. A câmera vai presa ao anel: a nave fica parada na tela e o céu e a luz giram com o progresso (contraluz na 09, luz lateral na 10, 77° de giro entre as duas).
- **Enquadramentos.** Lente de 48° (largo) e 62° (retrato). Marcas por cúbica monotônica em p (`monotone`), sem segundo easing: na 09 centro da porta em (48%, 43%)/(52%, 40%) com 17%/30% da largura, E = 0,78; na 10 em (35%, 35%)/(44%, 36%) com 21%/37%, E = 1. As marcas valem no quadro entre as barras de cinema, como nas capturas do Elias; o celular não tem barras.
- **Os dois cortes por oclusão.** Um módulo passa rente à lente da direita para a esquerda de 0,146 a 0,155 e cobre a tela inteira de 0,1481 a 0,1517 no desktop, cruzando o corte `HULL`. Outro desce do alto de 0,184 a 0,194, cobre de 0,1858 a 0,1909 (cruzando `LIMB`) e sai pela base com a borda de cima mais baixa à direita, então a direita, onde está a nave do limbo, abre primeiro. A face de cada módulo se inclina para o sol, para nunca passar um quadro preto. A nave 2D some atrás do módulo pelo contorno dele na tela (`passCover`) e não existe durante o casco, então nunca há duas naves.
- **A junta na contraluz (revisão do Astra).** Em 0,155 a junta próxima sumia no céu (luminância 3 contra 2). Um preenchimento suave do lado da câmera (`fill` nas marcas, 1 nas duas primeiras e 0 em 0,184) levanta as faces em sombra e põe uma linha fina no chanfro externo das juntas, sem tocar na costura de contato, no poço e no céu. Agora a junta fica em 24 no desktop e 18 no celular, com o céu em 2. Em 0,184 nada muda.
- **Imagens sem WebGL.** `stop-6-*` e `stop-7-*` refeitas com `scripts/horizon-stills.mjs`. As outras paradas não mudaram.

Diferenças do plano:

- **Sem faixa dos anéis ao fundo.** Com o eixo da #136 e o sol da 08, a câmera que olha a porta de frente fica de costas para o planeta. Para os anéis aparecerem atrás seria preciso girar o céu separado da luz, e aí entra o planeta inteiro, não uma faixa. Ficou o céu preto com poucas estrelas (exposição para o metal aceso).
- **O giro do anel segue o progresso, não o relógio.** `ringPhase` é do relógio da página; preso a ele, a câmera nunca congelaria numa parada e a 09 e a 10 teriam luz diferente a cada visita. A nave pequena dos anéis e do limbo continua girando com `ringPhase`.

Capturas e vídeos de ida e volta em `reference/journal/capturas/2026-12-15/casco-e-wormhole/casco/`.

## Wormhole, entrada e saída (15/12/2026, plano do Astra em `reference/handoff/2026-12-15-casco-e-wormhole/PLANO.md`)

O Elias reportou que a entrada era abrupta (num quadro fora, no seguinte dentro) e que a saída pedia vários gestos até o buraco negro aparecer.

- **Uma coordenada radial só.** O mergulho deixou de ser uma mistura de 0,013 de progresso entre duas projeções. O raio da esfera segue uma cúbica monotônica em log R pelas marcas do plano (`worm.ts`, `ENTRY_P`): 0,35 a esfera na boca (0,26/0,17 da altura), 0,362 (0,34/0,23), 0,378 (0,58/0,36) e 0,393 o raio de `mouthFor`, quando a borda sai da tela. O centro anda com a mesma fração (`entryAt`). O túnel é desenhado no referencial da esfera (`uTube` acompanha o círculo, a borda de perto na mesma fração do raio que na boca) e o fundo dele nasce ancorado no núcleo visto pelo vidro, indo para o lugar final junto com a borda. A abertura se espalha do centro para fora com uma máscara radial suave; entre ela e a borda ficam o vidro e o céu do outro lado. No piloto automático isso dá cerca de 1,65 s de expansão no desktop, com uns 16 quadros em que vidro e parede aparecem juntos.
- **Nave, barras e cabine pelo mesmo progresso.** A nave desce pelo rodapé de 0,35 a 0,372 (`aboard`), as barras de cinema saem com ela pela variável `--bars-out`, sem transição de relógio, e o quadro da janela da cabine sobe de baixo (`cabin`) em vez de aparecer por fade. O tremor começa quando o último canto é engolido e para em 0,42. O ganho E (`gain`, antes do tone mapping) segue as marcas do plano.
- **Um catálogo só.** O catálogo de Saturno é desenhado uma vez num cube map (`starfield.ts`, `bake`; 1024 px por face, 512 em toque) e os dois programas o leem por direção em `skyDir`: pelo vidro, na calmaria, no céu parado e atrás do buraco negro. Uma rotação fixa (`skyTurn` no controller) leva o referencial do buraco negro ao do planeta, com a câmera do céu parado olhando para onde a câmera do planeta olhava ao entrar. Fora da esfera continuam os pontos do catálogo com a lente local, agora escondidos só sob a cabine. As estrelas procedurais (`stars`) ficam só até o cube map existir; a poeira, as estrelas finas sub-pixel e os riscos continuam.
- **Saída em dois gestos até OFF e três até A.** `DEPARTURE_END` saiu das paradas (a constante fica para `atQ`). Depois do piloto: 0,46 → 0,55, a distância segura até a troca de programas (`SKY_SWAP`, 0,49) e cai em log de 12000 a 60 raios, já com sombra e arco dourado (`GLOW_DIST` passou de 350 para 60); os riscos somem no primeiro quinto. 0,55 → 0,60, de 60 a 15 raios, "Meet Elias." no quadro nítido. Depois as duas `DESCENT_Q` e A (`ORBIT_Q`, 0,6875), com o enquadramento de A intocado.
- **Revisão do Astra na #135.** O ponto distante e o risco anamórfico somem quando o raio da sombra chega a 1,5 pixel renderizado (`pointLeft`, no TypeScript e no shader), não só pelo `focus`, então não brilham mais dentro da sombra. As estrelas do catálogo que a lente colocaria dentro da borda da esfera (as que ficam a menos de 0,15 R do centro) são escondidas, contando o tamanho do sprite. O tremor começa em 0,393 e a ampliação que esconde a borda acompanha a amplitude dele, sem degrau de 3%.

## Prova de movimento (15/12/2026, #32, #34 e #35)

Plano do Astra em `reference/handoff/2026-12-14-prova-de-movimento/PLANO.md` (fora do repositório, com os animatics 1440x900 e 390x844), aprovado pelo Elias. Da órbita sobre o disco (quadro 12) ao primeiro instante em zero G dentro do tesseract (quadro 17), em sete paradas, uma por gesto. A a E fecham a Horizon; F e G abrem The fall (`docs/cenas/the-fall.md`).

### As paradas e o relógio

- `src/scenes/passage/stops.ts` guarda as paradas no tempo do plano (segundos com gestos seguidos): A 0, B 1, C 3, D 5,5, E 7,5, F 8,5, G 12,5. A Horizon ganhou `PASSAGE_AT` (A é a antiga parada da órbita, `atQ(ORBIT_Q)`; E é o fim da cena, progresso 1). Depois do merge com a #135, a descida até A segue a lente (1,3) e o fluxo dela e, no último passo, interpola até a lente responsiva de A (62° no largo, 78° no retrato) e o fluxo V = 5 e saíram as paradas do mergulho, do alerta e da última fala.
- A→B é um beat de 1 s. B→C (2 s), C→D (2,5 s) e D→E (2 s) são pilotos (`HORIZON_AUTOPILOTS` em `beats.ts`, junto com o do túnel). Os pontos do meio não recebem parada.
- `src/scenes/passage/timing.ts` traduz o progresso da cena (e o deslocamento do voo, `offset`) para segundos. A engine suaviza cada deslize e cada piloto (smoothstep a partir do repouso), então o progresso é "dessuavizado" entre duas paradas: os 300 ms de preto são 300 ms de relógio, não de scroll.
- Uma curva só de fluxo (V, de 0 a 10) e uma de exposição (E, ganho linear antes do tone mapping) cobrem os dois atos, por cúbica monotônica (`curve.ts`, Fritsch e Carlson, sem passar dos extremos), com os pontos da tabela.
- A luz mostrada segue a curva pelo tempo real (`chaseExposure`): na ida acompanha cada rampa; na volta (o rewind dura um beat, mais curto que o piloto) escurece e clareia no máximo no ritmo das rampas da tabela espelhadas. Uma inversão rápida não pisca: o próximo pulso espera a luz assentar.

### O que cada trecho desenha

- **A a C, o ray marcher de sempre.** `holeFraming` em `src/scenes/passage/pose.ts` dá o enquadramento do buraco por segundo: A herda a pose da órbita (com os campos de visão de referência 62/78), B rente ao disco com o olhar 14° para baixo e roll de 6° (68/84), o mergulho a 35° em 1,35 s e o exterior fechando em 1,96 s. O shader do buraco recebeu `uGain` (E). Depois de 2,04 s ele só limpa a tela de preto.
- **A cabine** (`cabin.ts`, 2D sobre o shader): o arco inferior da janela panorâmica, os pilares laterais a partir de B, os colchetes vermelhos de instrumento em B e só um filete deles no exterior preto. A silhueta segura a escala no preto de 2 s e a cabine cai no escuro antes de D.
- **O spray de C** (`spray.ts`, 2D): névoa âmbar em faixa subindo da esquerda para a direita e brasas passando pela lente, mais rápidas com V. Parado, só a névoa deriva. 480 pontos e 64 brasas no celular, 1400 e 160 no desktop. "Eject" fica no arco da janela de 2,65 s a 3,32 s.
- **O preto de 300 ms** entre 3,98 s e 4,28 s é onde a Horizon troca o ray marcher pelo renderer do tesseract (`SWAP_DOWN` 4,18 s na ida, `SWAP_UP` 4,08 s na volta, os dois dentro do preto). A troca só acontece com a luz apagada: num rewind rápido a luz cai primeiro e só então troca. Num corte (âncora, barra de rolagem, reduced motion) troca na hora.
- **D e E, o renderer do tesseract** (`src/scenes/the-fall/world.ts`, o mesmo de The fall): a esfera carvão com a fenda marfim a 69% da largura no desktop e no meio no celular, três raios longe; a fenda abre, a casca some e a malha aparece dobrada como um domo sob as botas do visitante (E, 30 unidades sobre a boca, olhar para baixo, roll de 16°). Detalhes em `docs/cenas/the-fall.md`.

### A costura E → F

- O voo de E para F é uma costura (`seam: true` em The fall, `src/engine/layers.ts`): as duas camadas ficam em tela cheia, paradas e inteiras o voo todo, sem cartão, flash ou fade. O clarão do palco não é mais usado por nenhuma cena.
- Os dois lados leem o mesmo segundo do voo (`seamS`) e avaliam a mesma pose (`tesseractPose`), projeção, ganho, semente e os mesmos quatro nós em volta do vão. Mais que isso: é o mesmo renderer. Quando a engine passa o contexto WebGL para The fall, a Horizon estaciona o renderer e The fall o adota, com canvas e tudo (`src/scenes/passage/session.ts`, `exchange` em `src/scenes/gl-slot.ts`: os dois canvas trocam de lugar no DOM e de atributos, e o contexto vivo vai junto). Nada é reconstruído, então o último quadro fica na tela até o primeiro desenho seguinte e nenhum quadro se perde. Na volta, o caminho é o inverso. Um renderer estacionado que ninguém adota (um salto para longe) é liberado do jeito de sempre, com o still.
- Da troca no preto em diante a camada da Horizon fica transparente (`data-tesseract`), pela posição da passagem e não pelo renderer: num link direto para `#the-fall`, quem desenha a costura é The fall.

### Textos

"Every story has a point of no return." em A, sai até 0,25 s. "Past this line, there is only forward." aparece no caminho para B, na sombra, e sai até 1,18 s. "Eject" de 2,65 s a 3,32 s. As três vêm do relógio da passagem (`passageLines` em `frame.ts`). Os kickers dessas falas saíram. Nenhum aviso nem fala fora dessas.

### Degradação

- **Sem GPU ou WebGL por software:** um WebP por letra e forma (`public/images/passage/<letra>-<wide|tall>.webp`, gerados por `scripts/passage-stills.mjs` a partir da própria cena numa GPU, até 160 KB cada), carregado só quando o visitante chega à passagem e só no formato atual, mantendo o anterior até o decode e descartando resposta atrasada (`createStills`, agora com nomes por chave). Texto no DOM por cima. Nada é marchado embaixo dos stills.
- **Movimento reduzido:** a engine corta entre as sete poses; C mostra "Eject" e o spray parado; sem voo, giro, tremor, fagulhas, flash, apagão ou balanço.
- **Celular:** ver os níveis de detalhe em `docs/cenas/the-fall.md`.

### Medidas (15/12/2026)

- Gravações de ida, volta e segunda ida em 1440×900 (roda na ida, teclado na volta e na segunda ida) e 390×844 (swipe), com GPU, sem GPU e com reduced motion, em `reference/journal/capturas/2026-12-15/prova-de-movimento/` (fora do repositório), com o log de scrollY, texto ativo e fps a cada 100 ms. Os pilotos duram o previsto, 54 a 60 fps no Chromium com GPU do Mac (com a máquina carregada). O preto (luma abaixo de 16,9) aparece só em C→D, por 0,28 s, nas duas idas; na volta a luz limitada não deixa preto. Sem quadro perdido na costura; os únicos intervalos entre quadros acima de 40 ms (50 a 100 ms) caem no preto, na troca do renderer. A malha (cerca de 0,2 s de CPU) é calculada com a página parada numa parada da passagem (`onRest`), nunca dentro de um piloto.
- Lighthouse mobile da landing (`/`, mediana de 5): 100 antes e depois, LCP 904 → 903 ms, TBT 0, CLS 0,007, 142,2 → 142,0 KB. Nada da passagem carrega em `/`.
- Simulador iOS (iPhone 17, Safari): F → G, a volta até C passando pela costura e pelo preto e a segunda ida até G, com swipes sintéticos.

### Diferenças do plano

- O preto de 1,96 s a 2,04 s fica um pouco mais longo que a tabela à vista (a rampa de E cai desde 1,35 s); o exterior é preto, mas a silhueta da cabine e o filete continuam.
- Na volta a engine encurta os pilotos para um beat por parada; a luz preserva as rampas da tabela espelhadas e, por isso, chega depois da câmera.
- As botas e as pernas são geometria simples (cápsulas) num cinza de traje; o quadro 15b é a referência de enquadramento, não de modelo.
- O tremor de B→C é pequeno (até cerca de 3 px no pico de V) e some com reduced motion.

### Revisão do Astra na #137, rodada 1 (15/12/2026)

- **Sem clarão na troca C/D, nos dois sentidos.** O quadro branco vinha do `loseContext()` chamado no mesmo quadro em que o canvas saía da página: o Chromium compunha um quadro da página sem as camadas. Agora o gl slot tira o canvas da página e só perde o contexto dois quadros depois (`loseLater` em `src/scenes/gl-slot.ts`; o renderer do tesseract usa o mesmo caminho em vez de `forceContextLoss`). Durante a troca, o still do quadro que sai fica por cima e o canvas novo fica escondido até o renderer novo ter desenhado e o quadro estar na tela (dois quadros depois do primeiro desenho). Uma capa CSS opaca separada foi testada e descartada: ela própria aparecia como um quadro branco.
- **"Eject" na troca real.** As falas da passagem seguem a imagem que está na tela (`passageCopy`), chamadas também pelo loop: na volta, "Eject" não aparece sobre a esfera enquanto a luz ainda cai, e a rampa de recuperação continua depois que a rolagem para.
- **Movimento reduzido.** No corte de C para D, a parte 2D de C (spray, cabine, "Eject") fica no segundo em que saiu até D aparecer; nenhum quadro escuro. As falas não têm mais transição com reduced motion: saem com o corte, e B e "Eject" nunca aparecem juntos.
- **Contraste de B.** No desktop a linha fica na moldura escura da cabine, embaixo do arco da janela, com um campo escuro sob o texto. No celular ela continua na sombra, com o mesmo campo.
- **Merge com a #135 (wormhole).** Esta PR depende da #135. A descida até A segue a lente (1,3) e o fluxo dela e, no último passo, interpola até a lente responsiva de A e o fluxo V = 5 (`toA` em `frame.ts`). O ganho de antes da órbita é o da #135 (`gainAt`), desenhado como vem; da órbita em diante, o E da passagem com o limitador.

### Revisão do Astra na #137, rodada 2 (15/12/2026)

- **Salto de volta de The fall para antes de A.** Num link direto para `#the-fall` a Horizon adota o renderer do tesseract na volta e nunca tinha desenhado antes, então um salto para a boca do wormhole não contava como corte e a troca esperava a luz cair, que antes de A não cai: a esfera de D ficava na tela até A. Agora, antes de A, a troca de volta para o ray marcher é sempre um corte.
- **Uma fala de cada vez na descida.** "Every story has a point of no return." esperava a fala anterior só pelo progresso e entrava opaca enquanto "Meet Elias." ainda saía (0,7 s de fade). Agora a fala nova espera o fim do fade da que sai (`LINE_FADE_MS`); com reduced motion não há fade nem espera.


## Queda, fresta e traje (15/12/2026, pedido do Elias e plano do Astra em `reference/handoff/2026-12-15-queda-refino/PLANO.md`)

O Elias pediu mais quadros entre o disco rasante e o preto ("essa entrada deve ser suavizada assim como a entrada no wormhole"), um tesseract de longe menos estranho e pernas de qualidade final.

### A queda no buraco negro em três gestos

- **Duas paradas novas, B1 e B2.** A Horizon agora tem sete paradas na passagem: A, B, B1, B2, C, D e E. B→C foi dividido em três partes iguais de progresso, e cada uma é um piloto: B→B1 (1,4 s), B1→B2 (1,6 s) e B2→C (2 s). A, B, C, D e E mantêm o progresso de antes.
- **Dois relógios.** O relógio do plano (`T` em `src/scenes/passage/stops.ts`) ganhou três segundos: C em 6, D em 8,5, E em 10,5, F em 11,5, G em 15,5. Tudo o que já existia a partir do último raio (o spray, o apagão, a troca de renderer, a esfera, a queda, o balanço) continua escrito no relógio antigo (`S`) e lê `s = T − 3` (`legacy` e `planT` em `timing.ts`), aplicado uma vez só. As curvas de V e E seguem a tabela nova em T; "Eject" fica de 5,65 a 6,32.
- **A sombra cresce a partir do recorte do disco.** Entre B e o último raio (4,96 s) o enquadramento do ray marcher (`holeFraming`, `fallTrack` em `pose.ts`) é calculado pela área da janela que a sombra cobre: 35% em B1, 55% em 3,1 s, 78% em B2, 94% em 4,55 s. O raio aparente da sombra é interpolado em log por cúbica monotônica, com tangente zero nas paradas, e a distância da câmera sai dele pela lente (o parâmetro de impacto crítico). O centro da sombra vai para (54%, 42%) em B1 e (50%, 49%) em B2; o campo de visão abre de 68/84° para 70/86°, 72/88° e 74/90°. A câmera sobe sobre o disco enquanto cai, então o gás próximo escorre para baixo e a borda inferior da sombra se revela aos poucos. Como o anel de luz em volta da sombra ocupa área, o modelo plano mira um pouco acima de cada marca (`aimFor`); medido na imagem desenhada, a sombra fica a 38/58/77/95% no desktop e 39/56/79/91% no retrato.
- **O céu e o disco escapam pela própria óptica.** O mesmo ray marcher e o mesmo catálogo de estrelas da #135: chegando perto, a lente leva o céu e os veios contra a borda e para os cantos. Nada de preto multiplicado na tela inteira para simular o avanço; o ganho E da tabela cai só no fim (0,60 em 4,55 s, zero de 4,96 a 5,04 s).
- **A cabine reflete menos** conforme a sombra toma a vista (`shadowCover` em `cabinAt`).
- **A volta pela mesma curva, no mesmo tempo.** Um piloto pode pedir `back` no registro (`Autopilot.back` em `src/engine/timeline.ts`): a volta por ele leva a fração do tempo do próprio piloto, não um beat (`backPace` em `src/engine/pacing.ts`). Só os três pilotos da queda usam; o túnel e a Start continuam com a volta de um beat.

### Diferenças do plano nesta rodada

- As marcas de área da sombra foram calibradas no desenho, não analiticamente; a tolerância de 5 pontos é respeitada em todas, mas em 4,55 s o retrato fica em 91% (3 pontos abaixo).
- O ray marcher já desvia as estrelas e o disco pela lente; não há um campo de estrelas extra nem um efeito separado para "levar os últimos pontos aos cantos".

### Conformidade do Astra na rodada 4 (15/12/2026)

- **Sem círculo cortando as faixas do disco em B1.** A borda vinha da mancha de nuvens próximas da câmera (`uNear`), um círculo de raio 8 em volta dela no plano do disco. Apagar a mancha só mostrava o círculo no meio do caminho; agora ela se alarga com a queda (`uNear` acima de 1 multiplica o raio, até seis vezes em B1), e a borda fica sempre fora do quadro.
- **A borda externa do disco fecha durante a queda** (`uOuter`, de 14 para 6,5 raios em B1 e 5 em B2), o que abre céu escuro dos lados a partir de B2. Antes disso a câmera está dentro do próprio disco e quase toda direção ainda vê gás ou a imagem dobrada dele: seguir duas estrelas sumindo, como no wormhole, continua difícil entre B e B1.
- **/journey isolado.** Cinco rodadas do Lighthouse mobile em cada build, sem nada mais rodando na máquina: main (ec248cf) 78 de mediana, TBT de 111 a 171 ms; esta branch 78 de mediana, TBT de 110 a 148 ms. As tarefas longas da entrada são as mesmas nos dois (o controller da Start, o `main` dela e trabalho não atribuído); a queda de 73 para 69 da rodada anterior veio de medições feitas com outras tarefas na máquina.

## A queda depois do corte do Elias (16/12/2026, análise do Astra em `reference/handoff/2026-12-16-queda-filme/ANALISE.md`)

O Elias reprovou a queda da rodada 4 ("bem diferente do que imaginei") e mandou um corte de uma cena de filme como referência. Nenhum quadro, som ou elemento do filme entra no repositório. Do corte ficam só as forças: perder a luz e continuar caindo, trocar a unidade de medida, o silêncio no corpo, a luz passando de uma superfície a outra e a profundidade descoberta tarde. Mesmas paradas e durações (A a G, `T` em `stops.ts`).

### O rasante (A a B2)

- **Três curvas separadas** (`SKIM` em `src/scenes/passage/pose.ts`): onde a câmera está (altura sobre o gás e lugar na órbita), para onde olha (`lookX`/`lookY`, o olhar desviado do buraco, e o roll) e quão perto está (a distância em log, o tamanho da sombra). O shader ganhou `uLook`: a câmera do ray marcher não precisa mais encarar o centro do buraco. Repouso em cada parada (cúbicas monotônicas com tangente zero).
- **A**: o buraco fica em cima à esquerda, fora do quadro; a sombra corta o alto à esquerda, o horizonte do gás fica em cerca de 70% da altura e o arco encontra o gás em x ≈ 55% (retrato ≈ 48%). Os dois passos de descida anteriores já levam a câmera para lá (distância em log, olhar e ganho).
- **B** desliza rente com roll de 5° e a junção vai a ≈ 62%; **B1** dobra o plano, que sobe pela direita, e o arco vai para o canto; **B2** a sombra toma quase toda a janela e o arco sai pelo canto superior direito; no último raio (4,96 s) céu e disco somem por oclusão.
- **O gás** (`uVein`): um ganho local tira o creme dos topos e abre os canais escuros entre os veios. **A imagem dobrada do disco** (`uBent`) continua abraçando o horizonte de eventos, só mais fina: a luz que realmente contornou o buraco (parâmetro de impacto pequeno) fica a 20%, com o anel de fótons inteiro; a luz que passa longe dele não muda.
- **Sem escada no horizonte do gás.** Decidir "antes ou depois da virada" pelo passo da marcha desenhava degraus na borda distante do gás quando a luz dobrada era atenuada; agora decide pelo próprio ponto de impacto (contínuo). Raios que acabam os passos antes do disco encontram o plano em linha reta. As correções do arco (635ba29) e da emenda das nuvens (6d90560) continuam.
- O céu é o catálogo de Saturno de sempre, a órbita escolhida para que a nebulosa do quadro 10 não fique atrás do rasante; as estrelas reais ficam à direita do arco até a oclusão.

### O intervalo escuro (C e D)

- **Um só escuro.** Saíram o segundo apagão e o jato dourado central. Depois do último raio passam poeira fria e poucos riscos oblíquos de cima à direita para baixo à esquerda, o fluxo sobe a 9 e alivia a 6 em C, e os últimos riscos acabam em 6,8 s (`dustAt`, `src/scenes/passage/spray.ts`). Um reflexo largo atravessa a janela no mesmo sentido (4,6 a 6,2 s) e depois o último, um filete, atravessa o escuro de 6,2 a 8,3 s e termina sobre o tecido das botas (`reflectAt`).
- **Sementes congeladas, rastros pelo relógio**: a posição de cada grão é a semente mais o caminho integrado de V no relógio da passagem. Uma volta desenha a mesma poeira; nada dispara de novo ao cruzar C. Parado, só uma deriva mínima pelo tempo real (nenhuma com movimento reduzido).
- **Dois ganhos** (`timing.ts`): `exposureAt` é o E da tabela do Astra (A 0,82, B 0,76, B1 0,68, B2 0,48, C 0,32, D 0,26, E 0,52, F 0,72, G 0,90) e vale para a luz próxima (cabine, poeira, reflexo, traje); `worldAt` é o do mundo distante, igual até C, 0,08 no segurar e zero só na janela da troca (6,98 a 7,3 s). A troca de renderer espera só o mundo apagar; a luz próxima nunca apaga. A poeira e o reflexo ficam no canvas 2D da Horizon, a camada leve que os dois renderers compartilham, então a troca nunca é uma tela vazia. Se o renderer novo atrasar, o filete fica parado no segundo da troca (o mesmo `holding`) e a volta continua livre.
- **V**: A 3, B 5, B1 7, B2 8, 9 logo depois do último raio, C 6, 0,8 em 6,8 s, 0,3 no segurar, D 0,5, E 3, F 6 e a freada de G como antes.

### Textos e indicador

- Só "Every story has a point of no return." em A. Saíram a repetição em B ("Past this line, there is only forward.") e "Eject". Work e o título em G ficam.
- **Indicador de rolagem em toda parada** (`src/scenes/passage/cue.ts`): parado numa parada de A a G, o "Scroll" começa a voltar em 100 ms e está inteiro em 600 ms (o fade de 0,5 s de sempre), e some assim que a página anda. Na Horizon é o `.hint` de sempre, com a opacidade inline como antes (nenhuma regra nova no CSS que a landing carrega); o da The fall é criado pelo controller (`cueElement`), porque o markup da jornada também vai na landing e `/` não pode ganhar nenhum byte da passagem.

### Diferenças da direção do Astra

- Os ângulos da tabela (mergulho de 12°, olhar 30° abaixo do rasante em B2) foram tratados como intenção. Olhar 30° para baixo em B2 enche a janela de gás; para a sombra ocupar a maior parte da janela com a curva saindo pelo canto, B2 olha um pouco acima do buraco e a distância cai para 2,5 raios. O roll segue a tabela (5°, 12°, 20°).
- O "resto de luz pela moldura" em B2 é o reflexo largo e o brilho da cabine; não há luz nova na moldura.
- Não medi em iPhone real (só Chromium com GPU do Mac, emulação de 390 × 844 e sem GPU). A meta de p95 ≤ 33 ms fica para o aparelho.

### Conformidade do Astra, rodada 1 (17/12/2026)

- **Sem WebGL, nada de tela vazia nem corte seco.** A camada de stills da passagem só sobe quando a primeira imagem decodifica, e sobe por cima do que havia (o still em CSS sem WebGL, ou o último quadro do canvas com WebGL por software): `data-passage-still` mostra a camada (acima do canvas) e `data-passage-covered` esconde o canvas e o 2D só quando ela já está inteira. Saindo da passagem por cima de A, a camada desce de volta sobre o que fica. Entre uma imagem e outra, a nova entra por cima em 0,6 s e a de baixo só sai quando coberta (`src/scenes/the-fall/stills.ts`, `FADE_MS`); voltando no meio da dissolução, a de cima é que sai. Com movimento reduzido, tudo corta na hora. A última imagem da The fall só substitui a da Horizon perto da costura (D e E); em A, partindo de `#the-fall`, ela aparecia no lugar do disco.
- **O reflexo largo espera em B2**: fraco (0,1), parado no canto superior direito por onde o arco saiu, e de 4,6 s em diante atravessa a janela como antes.
- **As duas estrelas do rasante.** O par duplo acima do arco é o mesmo de A até sair da janela pela borda direita, antes de B1 e com o arco ainda longe, não por oclusão: em 1440 px ele passa de x ≈ 990 em A a 1209 em B, 1287 em 1,25 e 1374 em 1,5, e em 1,75 já saiu (separação constante de 32 a 34 px, quadros em `capturas/2026-12-16/nova-queda/r2/estrelas/`, trajetória marcada em `capturas/2026-12-16/nova-queda/astra/r2/trajetoria.png`). A estrela clara de baixo sai pela borda direita da janela logo depois de B, não por oclusão. O enquadramento aceito não foi mexido por isso.

### Gestos durante os pilotos (17/12/2026)

- No simulador iOS, com um gesto a cada ~1,6 s, a ida perdia gestos e a volta não: durante um piloto (de B a C, C a D, D a E, F a G) um gesto para baixo era descartado, e na volta os gestos entravam na fila do glide. Cada ida e volta rápida terminava uma parada acima de A. O descarte vem do pacer de main (`if (down) return` durante um autopiloto), então main tem a mesma assimetria no túnel e na caminhada da Start, só que lá não há pilotos em sequência.
- Agora os pilotos da passagem (`queue` em `src/scenes/horizon/beats.ts` e `FALL_AUTOPILOT`) seguram um gesto, para cima ou para baixo, e o aplicam quando terminam; um gesto no sentido oposto cancela o que está na fila. O mesmo vale para a volta por dentro deles. Com um gesto esperando, o piloto toca o resto em no máximo 600 ms (`HURRY_MS`): sem isso, com pilotos de 2 a 4 s e um gesto a cada 1,6 s, dois gestos caíam no mesmo piloto e o segundo se perdia. O túnel e a Start continuam como eram (um gesto para cima rebobina na hora). Movimento reduzido continua cortando uma parada por gesto.
- O engine montava os spans dos pilotos só com `from`, `to` e `ms` e descartava `back` e `queue`, então nem a volta no ritmo próprio (desde a rodada 4) nem a fila chegavam ao pacer na página. Agora `autopilotSpans(tl, origin)` leva tudo, e o teste de `timeline.test.ts` cobre isso.
- No simulador iOS (iPhone 17), com o build de `e29a5b3`: uma ida e volta rápida (um gesto a cada ~2 s) e uma lenta (~4 s) passam por todas as paradas até a malha e voltam exatamente a A, com cerca de 61 fps. Gravações em `capturas/2026-12-16/nova-queda/r2/ios/fix/`.
- **A pausa na primeira descida fria** (0,43 s no começo de D para E e 0,33 s na chegada a F, só na primeira vez; nenhuma na volta lenta seguinte) não aparece em Chromium. A suspeita é a primeira compilação dos programas do mundo do tesserato no WebKit, que acontece quando o mundo é criado no escuro entre C e D. A volta seguinte reaproveita o que o Safari guardou. Adiantar isso exigiria o contexto WebGL em A, onde ele desenha o disco, então não é uma correção barata e ficou como está.
