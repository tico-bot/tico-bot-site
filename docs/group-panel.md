# Meus grupos

A página `grupos.html` reaproveita o design system, auth guard, navegação e configuração de APIs do Tico. O painel global não é reutilizado como sessão ou endpoint.

- `assets/css/pages/group-panel.css`: layout local responsivo e componentes visuais com tokens compartilhados.
- `assets/js/core/group-panel-api.js`: cliente da API de grupos com JWT normal e requisições sem cache.
- `assets/js/pages/group-panel.js`: seleção do grupo, navegação, componentes e estado; cancela leituras antigas ao trocar de seção.
- `tools/build-site.cjs`: inclui a página no artefato compilado.

O contrato HTTP é mantido no repositório Tico-Bot, em `docs/features/group-panel.md`. O site não lê dados diretamente do MongoDB e não usa a sessão do painel global. A autorização final ocorre no backend.

A pesquisa filtra os grupos autorizados por nome e ignora acentos. Filtrar a lista mantém a seleção e os formulários do grupo aberto. O cabeçalho apresenta o cargo e o total de participantes retornados pelo bot. Moderadores podem consultar visão geral, membros, atividade e auditoria. As seções de segurança, configurações e automações dependem da permissão de configuração retornada pelo servidor.

Execute `npm run validate` na raiz do site. Com Chrome e Playwright disponíveis, execute também `node --test tests/browser/group-panel.cjs`. Se usar o Playwright já instalado no repositório do bot, defina `NODE_PATH` para o diretório `node_modules` desse repositório. O teste usa arquivos locais e intercepta as requisições nas larguras de 1440, 390 e 320 px.
