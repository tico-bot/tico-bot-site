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

- npm run build: gera os arquivos públicos em dist/.
- npm run check: valida as referências e o conteúdo publicado.
- npm run preview: inicia o preview local em 127.0.0.1:4173.

O GitHub Pages recebe somente dist/. Código da API, arquivos de ambiente, testes e ferramentas nunca fazem parte do artefato público.

## Ligação ao Tico no Render ou localmente

O frontend permite alternar entre as duas instâncias sem alterar ficheiros:

- Render: https://tico-bot-mt64.onrender.com/api.
- Local: http://127.0.0.1:3000/api, disponibilizada pelo servidor HTTP do processo Tico.

No site público, o modo Render é o padrão. Para usar o bot que está neste computador, inicie o Tico localmente e seleccione **Conectar Tico local** no indicador de API. O navegador pode pedir autorização de acesso à rede local; permita-a para o site. Depois da verificação, a preferência local fica guardada neste navegador. Use **Voltar ao Render** para regressar à instância hospedada.

Quando o próprio website é aberto em localhost ou 127.0.0.1, a configuração selecciona a API local por padrão. O preview local usa a porta 4173 e o bot local usa a porta 3000. O serviço local precisa de estar em execução para o modo local funcionar.

Os links temporários trycloudflare continuam restritos aos links mágicos da página de perfil. Não são usados pelo Ranking, jogos, Admin nem pelas restantes páginas.

## API independente

A API independente está em apps/api e escuta em 3101 por padrão. Ela é o serviço preparado para a migração da lógica HTTP para um processo separado; não é o endpoint local utilizado pelo selector de instância acima.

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

Gere um BOT_BRIDGE_SECRET aleatório de pelo menos 32 caracteres e configure exactamente o mesmo segredo no serviço do bot e no serviço da API. Na API, BOT_INTERNAL_API_URL deve apontar para o endpoint interno do bot.

A URL de produção do frontend continua a usar a API do serviço Tico até a nova instância independente ser implantada, validada com o banco e testada. O blueprint da API está em render.yaml na raiz do monorepo; o blueprint do bot recebe apenas a variável BOT_BRIDGE_SECRET.

## Validação

npm run validate executa build, verificação do artefacto estático, testes do frontend e testes do backend. A implantação do Pages publica apenas dist/. A API independente é implantada separadamente no Render.
