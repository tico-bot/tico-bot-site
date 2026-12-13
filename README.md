# Tico Platform

Monorepo do website e dos testes do Tico Bot. O backend de produção — recursos sociais, TicoBox, Stories, avatares e visualizações — está unificado no repositório `tico-media-api`. O processo WhatsApp permanece num serviço independente.

## Estrutura

- apps/website/: única fonte do frontend (HTML, CSS, JavaScript e imagens).
- apps/api/: cópia de referência das rotas sociais e testes de compatibilidade; não é um serviço Render independente.
- tests/: testes de arquitectura e comportamento do website.
- tools/: compilação, validação e pré-visualização local.
- docs/: arquitectura e procedimentos operacionais.
- dist/: artefacto gerado pelo build; nunca editar ou versionar manualmente.

Não existem cópias de páginas ou assets na raiz. O código-fonte fica em apps/; apenas o resultado compilado é publicado.

## Desenvolvimento do website

Requisitos: Node.js 22 ou superior.

    npm run build
    npm run check
    npm run preview

O preview local fica disponível em http://127.0.0.1:4173. O build compila o painel administrativo, copia os recursos públicos e valida referências locais.

O GitHub Actions publica exclusivamente dist/ no GitHub Pages. A workflow está em .github/workflows/pages.yml.

## Backend unificado

O serviço ativo está no repositório `tico-media-api`. É nele que se executa a API local e de produção: integra as rotas sociais que permanecem espelhadas em `apps/api/`, além dos endpoints nativos de mídia. A porta local padrão é 3101.

Para executar localmente, use o repositório `tico-media-api`, configure nele `MONGO_URI`, `MONGODB_SOCIAL_URI`, `JWT_SECRET`, `BOT_INTERNAL_API_URL` e `BOT_BRIDGE_SECRET`, e execute `npm ci`, `npm run check`, `npm test` e `npm start`. Não use a base de dados de produção em testes locais e nunca versione ficheiros `.env`.

## Integração com o bot

O frontend mantém a API do Tico Bot separada para operações próprias do bot. TicoBox, Stories e recursos de mídia usam a origem única `https://tico-media-api.onrender.com/api`. O backend unificado comunica com o processo do bot por uma ponte interna assinada com HMAC-SHA256, timestamp e nonce; não inicia o WhatsApp nem carrega o socket ou a sessão do bot.

## Qualidade e validação

- npm test: executa os testes do website e da API.
- npm run api:check: verifica a sintaxe dos módulos principais do backend.
- npm run api:audit: audita dependências de produção da API.
- npm run validate: executa build, verificações, todos os testes e auditoria.

Antes de publicar, execute npm run validate. A workflow de CI usa esse mesmo comando.
