# Pesquisa: GLSL Studies e The Last Boring Slide (29/11/2026)

Duas referências que o Elias trouxe:

- **GLSL Studies** (github.com/gokayfem/glsl-studies): 307 shaders procedurais em GLSL ES 3.00 para WebGL2, licença MIT.
- **The Last Boring Slide** (artifact no claude.ai): uma palestra sobre o futuro da IA que finge ser um PowerPoint.

A pergunta: o que surpreende em cada uma, por que funciona e o que dá para trazer para a viagem (`docs/viagem.md`) sem quebrar as regras de `docs/visao.md`.

## 1. The Last Boring Slide

### O que acontece

Abre num template de escritório: fundo branco, Arial, faixa azul no rodapé, "Agenda" com bullets e um gráfico de linha genérico ("AI Progress (Projected)", 2020 a 2070). A nota do apresentador manda ler os bullets devagar e parar de falar. No slide seguinte, o título vira "This slide is bad." e aparece uma caixa de seleção azul, com alças, em volta dos bullets, como se alguém estivesse editando o slide ao vivo.

Daí o slide vira objeto. A folha do gráfico está de pé num salar ao entardecer, com reflexo no chão molhado e pássaros ao fundo. A linha vermelha dos dados sai pelo topo da folha, a folha cresce e vira uma torre de papel, e a câmera sobe com ela até acima das nuvens ("It left the slide in November 2025.").

Cada ideia seguinte ganha um mundo próprio e completo:

| Ideia | Metáfora física |
| --- | --- |
| Ancoragem | Um barco de papel num mar fotorrealista; a câmera mergulha e mostra a âncora; "Let go." com o mar agitado |
| A IA fazendo a pesquisa | Um leque de 26 lâminas em pôster chapado; "The sliver is one." |
| Muitos agentes | Uma tela sozinha no escuro ("One."), depois a Terra à noite com um contador ao vivo: "Since this slide opened they have thought for 10.9 years." |
| Crescimento de 1,5x por passo | Dominós num estúdio com luz de janela; o décimo já tem 38 cm |
| O ano de 2027 | Um calendário de parede em que cada dia é redimensionado pelo progresso; julho estoura e "a year fits in a day" |
| Inteligência como alcance | Uma lanterna no escuro, depois "everyone alive" como um rio de luz |
| Escala da economia | A Terra vista do espaço, com cidades acesas |
| Alinhamento | Um salão de arco e flecha com o alvo; um grau de erro na Lua |
| Dois objetivos | Tela dividida com uma linha que o público arrasta: um mundo cinza de blocos e uma paisagem viva; "Same power. Different aim." |
| O fim | Volta ao template chato: "Any questions?". Depois de alguns segundos, o slide inclina um grau |

### O que surpreende, e por quê

1. **A falsa largada.** Começar pelo formato mais chato do mundo e quebrá-lo cria um contraste que nenhuma abertura bonita alcança. A caixa de seleção azul é o gesto: o público reconhece a interface e entende que alguém está mexendo nela.
2. **O meio vira matéria.** O slide não é a moldura do mundo; ele é uma folha de papel dentro do mundo. O dado literalmente sai da página.
3. **Uma metáfora física por ideia, na escala real.** Nada de gráfico explicando: a âncora puxa o barco, o dominó cai, o dia estoura o calendário. O espectador sente o número antes de lê-lo.
4. **Direção de arte trocada a cada cena, unida pela tipografia.** Fotorrealismo, pôster chapado, isométrico, partículas de luz. O que costura tudo é a mesma fonte grande, alinhada à esquerda, frases curtas, e o mesmo ritmo.
5. **A interface conta a história.** O número da página no canto cresce em Fibonacci (21, 34, 55, ..., 1.597, 4.181) e termina em notação científica (3,5 × 10^52). O cromo vira narrativa sem ninguém comentar.
6. **O tempo do próprio público.** O contador "since this slide opened" usa o tempo real de quem assiste. A cena fica pessoal.
7. **A interação certa, uma vez.** Quase tudo anda sozinho (as notas dizem "Do not touch anything. Let the deck work."). O único gesto livre é arrastar a linha entre os dois mundos, no momento em que a escolha é o assunto.
8. **O retorno com uma diferença.** O fim volta ao template do começo e inclina um grau. Fecha o círculo e lembra a ideia central sem uma palavra.
9. **Tudo é código.** Um arquivo de 5 MB com three.js e shaders próprios (água, nuvens, papel com textura de fibra, desfoque de movimento), sem fotos nem modelos baixados.

### Como é feito (pelo que dá para ler do bundle)

- Cada slide é um objeto com `title`, `beats` (cada beat com `dur`, `hold`, `delay`), `notes` para o apresentador e um `create()` que monta a cena em three.js.
- Os textos são desenhados na cena, com `x`, `y`, `size`, `leading` e `tracking`; os overlays ficam por cima do 3D.
- O URL guarda a cena e o beat (`#tower-3`, `#boat-3`), então dá para recarregar no meio.
- O carregamento imita o do PowerPoint (barra azul num fundo branco), mantendo a piada até o último segundo.

## 2. GLSL Studies

### O que é

Um catálogo de 307 estudos: cada um é um fragment shader autossuficiente que desenha um material ou fenômeno a partir de matemática pura, sem texturas nem malhas. Os grupos vão de pelagem, folhas e terrenos a volumes de luz, óptica, tecido, construção, desgaste e líquidos. Cada arquivo traz a física no cabeçalho (o da ferrofluida explica a instabilidade de Rosensweig e o comprimento de onda crítico), e alguns têm testes numéricos que rodam na própria GPU.

### O que surpreende

1. **Realismo saído de poucas linhas.** O "Nebula pair" tem 38 linhas; o "Twilight limb" (a borda de um planeta contra a luz, com o anel de atmosfera) tem 24. Os maiores ficam em 150 a 450 linhas.
2. **Um controle que percorre um estado.** Vários shaders aceitam `uOpen` (de fechado a aberto), `uTime`, `uPressure` ou `uDilation`: a pinha abre, a pupila dilata, a pegada afunda. Esse é exatamente o formato de uma cena ligada ao progresso do scroll.
3. **Física de verdade.** Luz atravessando meios (transmitância, função de fase, espalhamento duplo), cáusticas calculadas da geometria, halos de gelo pela óptica do prisma. É isso que faz parecer real em vez de "efeito".

### Custo e cuidados

- Os volumes fazem raymarching de 64 a 144 passos por pixel em tela cheia. Num celular médio isso estoura o orçamento de INP e trava a página, como a The fall já mostrou.
- O caminho que já usamos resolve: um shader pesado vivo por vez, resolução reduzida, renderizar uma vez numa textura quando a cena não se mexe, e pôster parado em GPU por CPU (`softwareGl()`) e no mobile fraco.
- A licença é MIT, com dois avisos de terceiros: o hash de David Hoskins e o ACES de Stephen Hill. Quem usar algum estudo mantém o cabeçalho de crédito no arquivo e adiciona os avisos num `THIRD_PARTY_NOTICES.md` do site.
- A CSP atual não atrapalha: o GLSL vive como string dentro do JS com hash.

## 3. O que trazer para o site

Em ordem de impacto. Cada item respeita "uma quest por cena, quem só rola não trava".

### 3.1 O currículo é o slide chato (a porta da landing)

A landing já é o template sóbrio: o resumo para o recrutador, sem jornada. Ela fica como está. A mudança é só no gesto da porta: ao escolher a versão longa, aparece a caixa de seleção azul em volta do resumo, com alças, e a página vira uma folha de papel dentro do mundo da primeira tela (a base de lançamento). A folha fica para trás e o astronauta segue andando.

- É o mesmo truque da falsa largada, com uma vantagem: no site, o chato é real e útil, e quem não quiser a jornada nunca vê a quebra.
- Custo baixo: um overlay em CSS com as alças e a transição para um plano texturizado no 3D da cena `start`.

### 3.2 A escolha de 2011 como uma linha que se arrasta (Ato III, momento 16)

A seleção de personagem já planejada ganha a interação da tela dividida: de um lado, o mundo do Elias engenheiro civil; do outro, o do Elias dev. O visitante arrasta a linha para empurrar o de 2011 para o lado do dev. A linha volta sozinha, com uma mola: ele escolhe a civil mesmo assim. É a quest que falha, e o rádio entra logo depois ("Change that, and you erase the road that brought you here.").

- Guiada: a alça pulsa, há um passo escrito ("Drag him to the other side"), e o botão "show me" faz o arrasto sozinho.
- Funciona igual com o dedo no iPhone.
- O texto "Same person. Different choice." é uma ideia de copy, a revisar com o Elias.

### 3.3 O contador que conta a história (header e HUD)

O número da página que cresce em Fibonacci mostra que o cromo pode narrar. No site:

- Na queda pelo tesseract (Ato III e IV), o progresso do header pode virar o ano: 2026, 2020, 2011, fim dos anos 90, andando para trás conforme as memórias passam. Os anos já estão confirmados em `docs/cenas/my-computer.md` e nas etiquetas da The fall.
- No Horizon, a dilatação do tempo do HUD pode usar o tempo real do visitante: "You have been falling for 1:12. Outside, years went by." É ficção da cena, não um fato sobre o Elias, então não esbarra na regra de não inventar.

### 3.4 Uma metáfora de engenheiro para as pivotagens (Ato V)

A tese do site são as pivotagens no momento certo. Em vez de uma lista (civil, frontend, full stack, AI engineer), uma metáfora física do próprio ofício do Elias: um prédio que sobe andar por andar sobre a sapata que o visitante já conheceu em Structures. Cada andar é uma pivotagem, e o último está em obra. O dominó do deck inspira, mas a imagem é nossa e tem a ver com ele.

- Entra no ponto de inflexão (momento 19), antes do colapso do tesseract.
- Datas e cargos só dos fatos de `docs/conteudo-e-privacidade.md`.

### 3.5 O fim volta ao começo, com uma diferença (Ato V, momento 24)

O plano já fecha o círculo em Saturno. O deck mostra o passo a mais: depois de Saturno, o CTA leva de volta ao resumo da landing, igual ao do começo, mas com um detalhe mudado pela jornada (por exemplo, o cargo atual ganha "Next: AI engineer", se o Elias aprovar a copy). Quem chegou ali percebe; quem não chegou não perde nada.

### 3.6 Shaders do catálogo para cada ato

Pontos de partida, não peças prontas. Cada um passa pelo orçamento de mobile antes de entrar.

| Ato e momento | Estudo | Para quê |
| --- | --- | --- |
| I · Saturno contra a luz | `volumes/15_twilight_limb`, `volumes/10_eclipse_shadow` | O anel de atmosfera aceso na borda do planeta e a sombra da estrela atrás dele |
| I · O céu da landing | `volumes/38_nebula_pair`, `volumes/39_zodiacal_dust_disk` | A nebulosa parada e uma faixa de poeira com luz própria |
| I · A nave de anel | `volumes/19_shock_cells` | O jato do motor, com as células de choque |
| II · O disco do buraco negro | `volumes/39_zodiacal_dust_disk`, `volumes/13_auroral_curtain` | Poeira iluminada vista de cima; cortinas de emissão no limite |
| II · A tempestade | `liquids/10_liquid_sheet_breaking_into_ligaments`, `volumes/14_soot_flame` | O "spray de onda batendo" e as fagulhas incandescentes |
| III · A fresta | `optics/09_privacy_microlouver_film`, `optics/02_lenticular_view_selector_sheet` | Um filme que só mostra o quarto num ângulo; uma folha lenticular que troca de imagem conforme o visitante move o cursor ou inclina o celular |
| III · Luz entre as vigas | `volumes/06_slatted_window`, `volumes/03_moving_oculus` | Feixes cortados pelas vigas do tesseract |
| III · A abertura do quarto | `optics/11_overlapping_blades_of_a_variable_iris` | Um diafragma que abre para a memória, ligado ao scroll por `uOpen` |
| IV · Structures | `construction/08_flemish_brick_bond`, `construction/09_wedge_shaped_arch_stones`, `sculpt/17_weldbead`, `wear/12_rust_spread` | Materiais de obra de verdade na sala da engenharia |
| IV · Desert | `terrain/02_dune_sea` | Dunas com cristas de vento, na homenagem a Duna só pelo estilo |
| IV · My computer | `print/05_offset_halftone_rosette`, `print/06_misregistered_colour_separations` | A textura de revista e manual impresso dos anos 90 |
| V · Prata derretida | `materials/08_ferrofluid`, `interfaces/08_ripple_dish` | Picos de metal líquido e as sombras onduladas de cáustica no clarão |

### 3.7 Lições de ofício, para todas as cenas

- **Uma ideia, um mundo, uma frase.** Cada beat do deck tem uma frase grande e um mundo inteiro atrás dela. Confirma os "Princípios de tela" de `docs/viagem.md`.
- **Ritmo explícito.** O formato `dur`, `hold` e `delay` por beat é o mesmo das nossas paradas no engine. Vale escrever o ritmo de cada cena nesses termos no doc da cena.
- **Deixar a cena trabalhar.** O piloto automático no ponto de não retorno já segue essa linha. O deck confirma que funciona quando o resto é calmo.
- **Material conta.** Papel com fibra, água com reflexo, poeira na luz da janela. O detalhe de material é o que faz o mundo parecer construído, e o catálogo de shaders é a fonte disso.

## 4. O que não trazer

- **Nada do conteúdo do deck:** nem os números sobre IA, nem as cenas literais (âncora, dominó, calendário), nem as frases. A inspiração é o formato.
- **Nada que trave o recrutador.** A falsa largada só acontece depois que alguém escolhe a versão longa. A landing e o "Work →" continuam diretos.
- **Nada de 5 MB de uma vez.** O deck pode carregar tudo porque é uma apresentação. O site continua com LCP abaixo de 2,5 s, cada cena carregada perto de ser vista, e three.js só quando precisa.
- **Nada de shader vivo no celular fraco.** Pôster parado, como já fazemos na `start` e na The fall.

## 5. Próximos passos sugeridos

1. O Elias escolhe quais itens da seção 3 entram, e em que ordem.
2. O item escolhido vira uma linha no `docs/plano.md`, dentro da fase em que se encaixa (a porta é da Fase 4b; a escolha de 2011 é da The fall v4).
3. Para os shaders, primeiro um protótipo em `src/lab/` com o estudo rodando no iPhone, medindo o tempo de quadro, antes de entrar numa cena.
