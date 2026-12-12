# Tico Platform

Monorepo do website e da API HTTP do Tico Bot. O processo WhatsApp permanece num serviço independente.

## Estrutura

- apps/website/: única fonte do frontend (HTML, CSS, JavaScript e imagens).
- apps/api/: API Node.js independente, modelos, rotas, serviços e testes do backend.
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

## API independente

A API está em apps/api/ e tem instalação e lockfile próprios.

1. Copie apps/api/.env.example para apps/api/.env.
2. Configure um MongoDB e segredos exclusivos de desenvolvimento.
3. Instale as dependências com npm run api:install.
4. Inicie com npm run api:start.

A API escuta em 127.0.0.1:3101 por padrão. Nunca use a base de dados de produção em testes locais e nunca versione ficheiros .env.

## Integração com o bot

O frontend pode alternar explicitamente entre a API do Tico no Render e a instância local do bot. Essa ligação é distinta da API independente em apps/api/.

A comunicação da API independente com o processo do bot usa uma ponte interna assinada com HMAC-SHA256, timestamp e nonce. A API não inicia o WhatsApp nem carrega o socket ou a sessão do bot.

## Qualidade e validação

- npm test: executa os testes do website e da API.
- npm run api:check: verifica a sintaxe dos módulos principais do backend.
- npm run api:audit: audita dependências de produção da API.
- npm run validate: executa build, verificações, todos os testes e auditoria.

Antes de publicar, execute npm run validate. A workflow de CI usa esse mesmo comando.
