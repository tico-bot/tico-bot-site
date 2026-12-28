# Migração do Tico Bot Site para Vercel

- Endereço público: https://tico-bot-site.vercel.app (sem subdiretório do repositório).
- Configuração versionada: Other, npm run build, saída dist; Node.js >=22 conforme package.json.
- O front-end continua estático. As APIs do bot e mídia permanecem separadas no Render.
- A autorização CORS inclui apenas o domínio exato novo, mantendo temporariamente o GitHub Pages e os endereços de desenvolvimento já autorizados. Não usar wildcard para subdomínios Vercel.
- Links mágicos de perfil preservam parâmetros, validação, expiração e proteção no-referrer.
- O Vercel serve dist/404.html com status 404 para rotas HTML inexistentes. As páginas 403, 500 e 503 são páginas de referência para fluxos próprios; não substituem automaticamente erros da infraestrutura ou das APIs.
- As páginas de erro não dependem de autenticação, JavaScript ou chamadas de rede às APIs.
- Antes de publicar, conferir acesso de convidados, login, perfil, ranking, PPP, suporte e pré-flight CORS dos backends.
- O audit de 28/12 encontrou a API principal do bot no Render respondendo 404; a API mídia e a local negavam CORS do Vercel. A migração do código não substitui o deploy/reinício autorizado desses serviços.
