# Conteúdo e privacidade

Regras para qualquer texto, imagem ou dado que vá para o site.

## Nomes e marcas

- **Escola do bootcamp de 2020**: não usar o nome no site. No anúncio, conta genérica "frontend.bootcamp". Na página `/work` o nome pode aparecer como empregador (decisão do Elias, 25/11/2026); na jornada, nunca.
- **Amigo do chat de 2020**: sempre "[a friend]". O uso das mensagens está autorizado, o nome não.
- **Clientes e obras de engenharia**: sem nome de cliente, igreja, cidade, número de CREA ou carimbo nas pranchas. As imagens em `public/assets/engineering/` já estão limpas; qualquer nova passa pela mesma limpeza.
- **Homenagens** (Duna, Fallout Shelter, Dota 2, The Sims, Interestelar, Guns N' Roses, Bastardos Inglórios, Pokémon): referência no texto e também visual, quando servir à narrativa (decisão do Elias, 30/11/2026). Salvaguarda: preferir evocação e estilo próprio a copiar logos, personagens ou assets oficiais tal como são, e nada que pareça endosso, patrocínio ou parceria com a marca. Capturas e trilhas oficiais continuam fora.
- **Outras marcas de terceiros** (Instagram, Windows, Chrome, Sublime, PyCharm, VS Code, Ubuntu): só homenagem de estilo e texto. Nada de logos, ícones oficiais, capturas ou trilhas.
- **Rosto do Elias**: o rosto real pode aparecer em momentos-chave da jornada, como o astronauta, um reflexo ou a tela da chamada (decisão do Elias, 30/11/2026). Fora desses momentos ele continua sem rosto. O rosto no visor substitui a cabeça v2 (decisão do Elias, 19/12/2026): um retrato frontal e a paisagem que o vidro reflete entram no repositório, sem metadados, em `src/proposals/unified/image/visor/`, e só a rota da proposta os baixa. A cabeça v2 saiu e fica só no histórico do git. As fotos originais e os recortes delas seguem fora do git.
- **Dados de terceiros** em prints (nomes, telefones, e-mails): sempre substituídos por dados genéricos.

## Material de empregador (Agility Networks e Rainforest)

O site e o repositório são públicos. Esta seção vale para qualquer texto, imagem ou número que venha do trabalho do Elias como funcionário, a começar pelo legado da Rainforest. Decisões do Elias em 30/11/2026: métricas do repositório podem ser publicadas, e nenhuma tela aparece como captura real. Todo visual é redesenho.

### Linha do tempo

- Agility Networks (2021) e Rainforest (2022) são um projeto só. O produto nasceu na Agility Networks e depois virou uma empresa própria, a Rainforest.
- O período do Elias nesse projeto vai de março de 2021 a julho de 2026.

### Nunca vai a público

Nem no site, nem no repositório, nem em PR, issue ou commit. Nem redesenhado a partir do original.

- Nomes de clientes da empresa e qualquer achado ligado a eles.
- Achados de segurança do próprio produto (falhas, arquivos, trechos, severidades).
- Domínios, IPs, alvos de varredura e contagens reais de achados.
- Nomes e e-mails de colegas, perfis de acesso, datas de login.
- Hosts internos, VPN, ambientes, URLs de review e rotas de API.
- Números de merge request e hashes de commit.
- Handoffs de design e os arquivos do design system (tokens, fontes, componentes).
- Código-fonte literal: templates, serviços, nomes internos de componentes e de stores.
- Os documentos internos de passagem de bastão (handover, apresentação, relatório), nem como arquivo nem como link.
- E-mails ou menções a outros empregadores que aparecem no material.

### Só como redesenho

Feito do zero no estilo do site, sem texto real, sem nomes, sem marca e sem datas exatas.

- **O grafo do git**, antes e depois: só linhas e pontos em SVG.
- **Os sistemas de botão** (quatro viram um): botões genéricos, sem código literal.
- **O gráfico das bibliotecas de UI saindo**: SVG novo a partir das contagens mensais agregadas, com rótulos genéricos ("UI library A, B, C").
- **As barras do bundle** (e a curva de testes): SVG novo, só com os números.
- **A tela de varredura**: só como wireframe abstrato, blocos cinza e colunas, sem texto, sem menu, sem marca.
- **O login**: só como silhueta de layout (card central, depois tela dividida), sem logo.

Exemplos de código, quando houver, são reescritos como padrões genéricos e públicos, nunca copiados do material. Uma captura que parece limpa ainda pode carregar um id de cliente, um e-mail ou um achado real. Por isso a regra não tem exceção.

### Números

A única fonte é a auditoria de agosto de 2026. Número que ela não cobre não é usado, mesmo que apareça em outro material. Quando os materiais divergem, vale o valor da auditoria. Podem ser usados:

- Pacote inicial de 1,22 MB para 81 kB transferidos, 93% menor (de 2025 para 2026).
- Sistemas de botão de 4 para 1. Dependências de produção de 74 para 49.
- Testes de 0 para 2.960, cobertura de 66,4% das linhas, suíte em menos de um minuto ("under a minute").
- 4.686 commits, 68% dos commits humanos do repositório.
- Framework da v8 para a v22.
- 190 componentes na nova camada de dados.
- Tipos exportados de 46 para 939.
- Três idiomas, 2.588 strings.
- 4.627 commits de merge acumulados, depois três meses seguidos com zero.
- 26 documentos e 12 arquivos de regra para manter o app com agentes de IA.

Fora da lista: contagem de releases (inclui o período antes do Elias) e consumo de tokens (não auditado).

### Nomes

- A empresa aparece como empregador. Clientes, colegas e bibliotecas de terceiros não são nomeados até que as decisões em aberto digam o contrário.
- Crédito a colega vai sem nome ("with a teammate"), mas não é omitido.

### Onde fica a análise

A análise do legado e o material de origem ficam fora do repositório, em `reference/handoff/` (no `.gitignore`). Nada dali entra em commit.

## Fatos

- Não inventar fatos da vida do Elias. Quando o protótipo tem algo ilustrativo, isso está marcado abaixo.
- Ilustrativo e aprovado: o texto do `primeiro.html` ("Olá! Esta é a minha primeira página."); a vírgula como causa do erro do SQLite na cena Tux.
- Decidido: as três opções de curso da cena The Call ficam como estão.

## Tom

Inglês simples, frases curtas, primeira pessoa, honesto. Sem travessões. Sem jargão de marketing.

## Dados de visitantes

- Métricas só pelo Vercel Web Analytics (`@vercel/analytics`, no `src/layouts/Base.astro`): sem cookies e sem dado pessoal, por isso não há banner de consentimento. Qualquer outra ferramenta de rastreamento precisa de decisão do Elias antes.
