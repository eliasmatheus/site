# Conteúdo e privacidade

Regras para qualquer texto, imagem ou dado que vá para o site.

## Nomes e marcas

- **Escola do bootcamp de 2020**: não usar o nome no site. No anúncio, conta genérica "frontend.bootcamp". Na página `/work` o nome pode aparecer como empregador (decisão do Elias, 25/11/2026); na jornada, nunca.
- **Amigo do chat de 2020**: sempre "[a friend]". O uso das mensagens está autorizado, o nome não.
- **Clientes e obras de engenharia**: sem nome de cliente, igreja, cidade, número de CREA ou carimbo nas pranchas. As imagens em `public/assets/engineering/` já estão limpas; qualquer nova passa pela mesma limpeza.
- **Homenagens** (Duna, Fallout Shelter, Dota 2, The Sims, Interestelar, Guns N' Roses, Bastardos Inglórios, Pokémon): referência no texto e também visual, quando servir à narrativa (decisão do Elias, 30/11/2026). Salvaguarda: preferir evocação e estilo próprio a copiar logos, personagens ou assets oficiais tal como são, e nada que pareça endosso, patrocínio ou parceria com a marca. Capturas e trilhas oficiais continuam fora.
- **Outras marcas de terceiros** (Instagram, Windows, Chrome, Sublime, PyCharm, VS Code, Ubuntu): só homenagem de estilo e texto. Nada de logos, ícones oficiais, capturas ou trilhas.
- **Rosto do Elias**: o rosto real pode aparecer em momentos-chave da jornada, como o astronauta, um reflexo ou a tela da chamada (decisão do Elias, 30/11/2026). Fora desses momentos ele continua sem rosto.
- **Dados de terceiros** em prints (nomes, telefones, e-mails): sempre substituídos por dados genéricos.

## Fatos

- Não inventar fatos da vida do Elias. Quando o protótipo tem algo ilustrativo, isso está marcado abaixo.
- Ilustrativo e aprovado: o texto do `primeiro.html` ("Olá! Esta é a minha primeira página."); a vírgula como causa do erro do SQLite na cena Tux.
- Decidido: as três opções de curso da cena The Call ficam como estão.

## Tom

Inglês simples, frases curtas, primeira pessoa, honesto. Sem travessões. Sem jargão de marketing.

## Dados de visitantes

- Métricas só pelo Vercel Web Analytics (`@vercel/analytics`, no `src/layouts/Base.astro`): sem cookies e sem dado pessoal, por isso não há banner de consentimento. Qualquer outra ferramenta de rastreamento precisa de decisão do Elias antes.
