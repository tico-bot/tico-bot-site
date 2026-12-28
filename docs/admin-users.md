# Aba Usuários — Administração Global

A busca e a ficha foram separadas em partes de código próprias: `04a-user-directory-part.js` e `04b-user-profile-part.js`. As ações de saldo, transferência, XP e inventário mantêm os handlers existentes de `04-panel-part.js` e `05-panel-part.js`.

A interface utiliza `adminHeaders`, componentes do painel, modais de confirmação, helpers de formatação e o design system já existentes. A busca aguarda 300 ms após a digitação, cancela solicitações antigas e a seleção carrega apenas a ficha escolhida. Ao sair da sessão, os dados temporários são limpos.

As rotas, limites e critérios de identidade do backend estão documentados em `Tico-Bot/docs/features/admin-user-directory.md`.

Para validar, execute `npm run validate`. O teste `tests/admin-users-directory.test.js` cobre busca, troca de ficha, cancelamento, confirmações e a fronteira do bundle.
