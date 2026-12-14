# Start

O arquivo `scripts/start/traveller-base.glb` é o modelo de `76f08c3`, adaptado de [Astronaut, de Jungle Jim](https://skfb.ly/pPBUM) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). O gerador usa os índices de ossos, materiais e malhas dessa versão. A bandeira em `scripts/start/brazil.png` já está rasterizada para a fonte local não alterar a textura.

Com as dependências do projeto instaladas, rode na raiz:

```sh
node scripts/start/traveller.mjs
node scripts/start/traveller.mjs --validate
```

O primeiro comando cria os foles, curva os dedos, ajusta os clipes e aplica a bandeira. Valida antes de gravar em `public/models/start/traveller.glb`. O segundo só valida o arquivo publicado. O aviso sobre a hierarquia do nó 25 vem do modelo de origem.

Depois de alterar o modelo, a câmera, a luz ou o recorte da folhagem, rode `npm run dev -- --port 4392`. Em outro terminal com acesso à GPU, rode `node scripts/start-silhouette.mjs`. O script regenera `public/models/start/painting/traveller.webp` e falha acima de 48.000 bytes.
