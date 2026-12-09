# Tico Platform

Monorepo do website e da API HTTP do Tico. O serviço de WhatsApp continua num repositório e processo independente.

## Organização

- apps/website/: HTML, CSS, JavaScript e imagens públicas do site.
- apps/api/: API Node.js, modelos Mongoose, autenticação, carteira, catálogo de inventário e ponte interna.
- tests/: testes de integração e arquitetura do monorepo.
- tools/: build, validação e preview do website.
- dist/: artefato estático gerado; não é fonte e não deve ser editado manualmente.

O diretório functions do repositório do bot não foi incorporado: é um serviço distinto, com responsabilidades próprias.

## Website

Na raiz do projeto:

- npm run build: gera apenas os arquivos públicos em dist/.
- npm run check: valida as referências e o conteúdo publicado.
- npm run preview: inicia o preview local em 127.0.0.1:4173.

O GitHub Pages recebe somente dist/. Código da API, arquivos de ambiente, testes e ferramentas nunca fazem parte do artefato público.

## API

A API está em apps/api e escuta em 3101 por padrão.

- npm run api:install: instala as dependências da API.
- npm run api:start: inicia o serviço HTTP.
- npm run api:check: verifica a sintaxe dos módulos.
- npm run api:test: executa os testes do backend.

Copie apps/api/.env.example para apps/api/.env e configure um MongoDB de desenvolvimento e segredos de desenvolvimento. Nunca use o banco de produção em testes locais.

## Integração com o bot

O backend do website mantém a lógica HTTP, autenticação, perfil, economia, inventário e jogos. O processo do bot mantém o socket WhatsApp, comandos e eventos.

A comunicação entre ambos ocorre por uma ponte interna assinada com HMAC-SHA256, timestamp, nonce, proteção contra replay e HTTPS em produção. O site API não importa bot.js, não inicia o WhatsApp e não recebe credenciais de sessão.

## Migração de produção

A nova API deve receber os mesmos valores atuais de MONGO_URI, JWT_SECRET, ADMIN_KEY, CONTAS_KEY e OTP_SECRET para preservar os dados e a compatibilidade de autenticação. Configure-os diretamente no provedor, nunca em arquivos versionados.

Gere um BOT_BRIDGE_SECRET aleatório de pelo menos 32 caracteres e configure exatamente o mesmo segredo no serviço do bot e no serviço da API. Na API, BOT_INTERNAL_API_URL deve apontar para o endpoint interno do bot.

A URL de produção do frontend continua apontando para a API existente até a nova instância ser implantada, validada com o banco e testada. O blueprint da API está em render.yaml na raiz do monorepo; o blueprint do bot recebe apenas a variável BOT_BRIDGE_SECRET.

## Validação

npm run validate executa build, verificação do artefato estático, testes do frontend e testes do backend. A implantação do Pages publica apenas dist/. A API é implantada separadamente no Render.
