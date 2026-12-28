# Meus grupos

A página `grupos.html` reaproveita o design system, auth guard, navegação e configuração de APIs do Tico. O painel global não é reutilizado como sessão ou endpoint.

- `assets/css/pages/group-panel.css`: layout local responsivo e componentes visuais com tokens compartilhados.
- `assets/js/core/group-panel-api.js`: cliente da API de grupos com JWT normal e requisições sem cache.
- `assets/js/pages/group-panel.js`: seleção do grupo, navegação, componentes e estado; cancela leituras antigas ao trocar de seção.
- `tools/build-site.cjs`: inclui a página no artefato compilado.

O contrato HTTP é mantido no repositório Tico-Bot, em `docs/features/group-panel.md`. O site não lê dados diretamente do MongoDB e não usa a sessão do painel global. A autorização final ocorre no backend.

A primeira versão permite consultar grupos autorizados, visão geral, atividade e auditoria Anti-Link; administradores podem configurar filtros e preferências e remover participantes elegíveis, sujeitos às permissões e ao plano do grupo. Não disponibiliza ações administrativas globais.

Para testar, execute `npm run validate` e valide as duas resoluções de tela com dados de teste. A publicação do site depende da implantação prévia das novas rotas do bot.
