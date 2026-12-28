# Navegação e base visual — Lote 1

A lista de rotas privadas e públicas está no arquivo existente `assets/js/core/checkout-navigation.js`. Ele também expõe `TicoNavigation` e preserva `TicoCheckoutNavigation`, sem duplicar os contratos de contratação. O retorno após login aceita apenas chaves de rota conhecidas; não transporta tokens, convites ou parâmetros arbitrários. Contratar mantém plano/período/pedido validados. Cadastro e recuperação conservam apenas a continuação segura.

A barra existente (`floating-nav.js`) reaproveita o estado da autenticação, notificações e cache, e renderiza os cinco atalhos principais mais o painel **Mais**. A navegação de conta exige sessão comum; o atalho Admin exige verificação administrativa. O acesso e as permissões reais continuam na API. Páginas comerciais mantêm o cabeçalho público já aprovado; Contratar, Assinaturas e Suporte passam a participar da navegação interna. Perguntas anônimas não carregam autenticação nem notificações.

O design system define tokens de acento verde suave e primitivas opt-in para cartões, campos, botões, avisos, diálogos e estados de carregamento. Os módulos antigos permanecem com seus próprios estilos até os lotes correspondentes, evitando sobrescritas globais e novas versões paralelas. As páginas aprovadas mantêm sua composição.

## Lote 2
As páginas comerciais públicas agora carregam o mesmo controlador da barra e da sessão. Não usam auth-guard e não exigem login para visitantes; quando a API confirma a conta, o cabeçalho mostra Minha conta e reutiliza o componente de notificações/identidade. A validação não grava JWT em armazenamento permanente. Falhas temporárias não eliminam a sessão. O Ranking permanece na barra flutuante dos membros e nos links de rodapé ou contexto, sem duplicação no cabeçalho superior.
