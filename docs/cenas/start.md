# Start

O arquivo `scripts/start/traveller-base.glb` é o modelo de `76f08c3`, adaptado de [Astronaut, de Jungle Jim](https://skfb.ly/pPBUM) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). O gerador usa os índices de ossos, materiais e malhas dessa versão. A bandeira em `scripts/start/brazil.png` já está rasterizada para a fonte local não alterar a textura.

Com as dependências do projeto instaladas, rode na raiz:

```sh
node scripts/start/traveller.mjs
node scripts/start/traveller.mjs --validate
```

O primeiro comando cria os foles, curva os dedos, ajusta os clipes e aplica a bandeira. Valida antes de gravar em `public/models/start/traveller.glb`. O segundo só valida o arquivo publicado. O aviso sobre a hierarquia do nó 25 vem do modelo de origem.

Depois de alterar o modelo, a câmera, a luz ou o recorte da folhagem, rode `npm run dev -- --port 4392`. Em outro terminal com acesso à GPU, rode `node scripts/start-silhouette.mjs`. O script regenera `public/models/start/painting/traveller.webp` e falha acima de 48.000 bytes.

## O botão e a montagem da costa (issue #114)

**Onde o Start responde.** Vindo da landing, o palco entra por cima da porta com a opacidade subindo de 0 a 1 (`src/engine/engine.ts`, `draw`). As camadas já ficam visíveis um pouco antes, sob um palco ainda em opacidade 0, e a exceção de `pointer-events` do "Start the journey" (`src/components/Stage.astro`) fazia o botão pegar o clique sobre o que ainda parecia a porta. Agora o palco fica `inert` enquanto a opacidade escrita for 0, e também na volta (`data-leaving`, como já era). O botão responde do primeiro ao último quadro em que aparece. O teste é "Start the journey, where it is painted" em `tests/e2e/journey-buttons.spec.ts`.

**A pausa ao montar.** O perfil (CDP, Chromium com GPU) mostrou que a pausa de uns 200 ms era o primeiro quadro da pintura: ele subia todas as texturas (cerca de 75 ms, decodificando as imagens) e esperava todos os shaders ligarem (cerca de 70 ms), na mesma tarefa. O PMREM do traje somava mais uns 70 ms numa tarefa junto com a preparação do modelo. Em `src/start/main.ts`, `warm` faz isso antes do primeiro quadro: uma textura por tarefa (`initTexture`), os shaders com `compileAsync` (KHR_parallel_shader_compile, fora da thread principal), cada cena com o alvo em que desenha, e uma passada do traveller fora da tela para os shaders da sombra. O PMREM ficou em duas tarefas. A placa pintada cobre a espera, e nada novo baixa na landing.

**O que sobrou.** No desktop, a primeira vez que o palco aparece sobre a porta, um quadro de 67 a 83 ms sem script: é a GPU rasterizando e decodificando as imagens CSS da placa. Já existia antes e não é a montagem da pintura. Para medir de novo: intervalo entre callbacks de `requestAnimationFrame` com Chromium com GPU (`--use-angle=metal`), 1440 x 900 com roda e 390 x 844 com toque, um gesto por vez da landing até Saturno e de volta à porta.
