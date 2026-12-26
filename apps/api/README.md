# Tico Site API

API HTTP independente do website. A API utiliza o mesmo MongoDB e os mesmos segredos de sessão da API anterior durante a migração, preservando contas, sessões JWT e dados existentes.

## Estrutura

- src/app.js: composição Express, CORS, cabeçalhos e rotas.
- src/server.js: validação de ambiente, conexão MongoDB e ciclo de vida HTTP.
- src/routes/api.js: contratos HTTP existentes do site.
- src/services/bot-bridge.js: cliente HTTPS assinado entre a API e o bot.
- src/models/: modelos Mongoose utilizados pela API.
- src/utils/: identidade, carteira, OTP, inventário e funções partilhadas.
- src/data/admin-inventory-catalogs.json: catálogo do inventário; não inicia handlers do WhatsApp.

## Configuração local

1. Copie .env.example para .env.
2. Configure MONGO_URI com um banco de desenvolvimento.
3. Configure JWT_SECRET com um segredo de desenvolvimento de, pelo menos, 32 caracteres.
4. Configure BOT_INTERNAL_API_URL e BOT_BRIDGE_SECRET para o endpoint interno do bot de desenvolvimento.
5. Execute npm install dentro de apps/api.
6. Execute npm start. A API escuta em http://127.0.0.1:3101.

Não use o banco de produção para testes locais. Não copie arquivos de sessão do WhatsApp para este serviço.

## Migração de produção

O novo serviço deve receber o mesmo MONGO_URI, JWT_SECRET, ADMIN_KEY, CONTAS_KEY e OTP_SECRET usados pela API anterior, para preservar a compatibilidade. Os valores devem ser configurados diretamente no painel do provedor, nunca commitados.

BOT_BRIDGE_SECRET é um segredo aleatório compartilhado apenas entre este serviço e o processo do bot. Configure o mesmo valor nos dois serviços. BOT_INTERNAL_API_URL deve apontar para o endpoint interno HTTPS do serviço do bot; mantenha o valor alinhado com o blueprint render.yaml e com a configuração do serviço do bot.

A URL pública atualmente configurada no frontend permanece apontando para a API antiga até a nova instância ser implantada, testada com o mesmo banco e validada. Só então a configuração de produção do frontend deve ser alterada.

## Segurança da ponte

As requisições internas usam HMAC-SHA256 sobre timestamp, nonce, método, caminho e hash do corpo. O bot rejeita assinaturas inválidas, requisições expiradas e nonces repetidos. A API não recebe o socket do WhatsApp nem carrega o código de inicialização do bot.

## Painel administrativo de cobrança

A rota `/api/admin/billing` disponibiliza os dados do sistema de planos e assinaturas exclusivamente a sessões validadas por `adminAuth`:

- `POST /overview`: indicadores de pagamentos, assinaturas, vencimentos, VIP permanente e recebimentos do mês.
- `POST /payments`: histórico paginado com filtros por estado, tipo e pesquisa.
- `POST /subscriptions`: mensalidades activas/vencidas e grupos com VIP permanente.
- `POST /payment-action`: aprovação ou recusa de um pedido em conferência manual.

A API do Site encaminha estas operações para os endpoints `/internal/bot/billing/*` através da ponte HMAC. O serviço do bot consulta as colecções de cobrança já existentes e reutiliza o fluxo administrativo canónico para aprovar/recusar; não existe uma segunda fonte de assinaturas. A confirmação do PIX continua manual. A aprovação só é disponibilizada quando o processo do bot está online.
