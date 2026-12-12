# Arquitectura do Tico Platform

## Visão geral

O repositório separa três contextos de execução: frontend estático, API HTTP e processo WhatsApp.

    apps/website (fonte)
           |
           v
    tools/build-site.cjs
           |
           v
        dist/ --------------------> GitHub Pages

    apps/api ---------------------> Serviço Node.js no Render
           |                           |
           |                           +--> Banco principal (MONGO_URI)
           |                           +--> Social-Tico / GridFS (MONGODB_SOCIAL_URI)
           |
           | ponte interna HMAC
           v
    Processo Tico Bot ------------> WhatsApp

## Limites de responsabilidade

### Website — apps/website/

É a única fonte das páginas públicas:

- assets/css/pages/: estilos específicos de página.
- assets/css/shared/: tokens visuais, temas e componentes partilhados.
- assets/js/core/: configuração de API e navegação global.
- assets/js/auth/: autenticação e recuperação de conta.
- assets/js/games/: lógica dos jogos.
- assets/js/pages/: comportamento e inicialização de páginas.
- assets/js/ppp/: estado e interface isolados do módulo PPP.
- assets/js/admin/: recursos exclusivos do painel administrativo.
- assets/images/: recursos gráficos.

As páginas antigas cassino.html e corrida.html são redireccionamentos de compatibilidade para as páginas integradas em Jogos/.

### API — apps/api/

A API tem package, lockfile, ambiente e ciclo de execução próprios:

- src/config/: configuração e validação do ambiente.
- src/models/: modelos persistidos no MongoDB.
- src/routes/: contratos HTTP.
- src/services/: integrações externas e ponte interna com o bot.
- src/utils/: funções partilhadas e regras auxiliares.
- src/data/: catálogos estáticos usados pela API.

O serviço da API não deve importar o inicializador do bot, handlers do WhatsApp ou ficheiros de sessão.

As rotas de avatar (`/api/user/avatar`) pertencem à mesma API HTTP. Em produção, o site usa a base pública da API do Render; localmente, a prévia usa `http://127.0.0.1:3101/api`. Os ficheiros são guardados no bucket GridFS `profileAvatars` da base `social_tico`, através de `MONGODB_SOCIAL_URI`. Não é necessário criar um segundo serviço de mídia no Render.

### Ferramentas e testes

- tools/build-site.cjs constrói o artefacto estático.
- tools/check-site.cjs valida HTML, CSS, JavaScript, referências e exclusão de conteúdo privado.
- tools/preview-server.cjs serve apenas o conteúdo compilado.
- tests/ verifica contratos, segurança e arquitectura do website.
- Os testes específicos da API ficam próximos dos módulos em apps/api/src/.

## Artefacto e publicação

dist/ é descartável e é recriado integralmente em cada build. Não recebe alterações manuais nem contém fontes, testes, ferramentas, segredos ou dependências.

A workflow .github/workflows/pages.yml executa npm run validate e envia somente dist/ ao GitHub Pages. Por isso, não se mantêm páginas, assets ou configurações Jekyll duplicadas na raiz.

## Regras para alterações estruturais

Ao mover ficheiros, actualizar no mesmo conjunto de alterações os imports, referências HTML/CSS, scripts do package, build e testes. Não remover redireccionamentos públicos sem uma migração explícita das URLs.
