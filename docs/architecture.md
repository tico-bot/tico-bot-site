# Arquitectura do Tico Platform

## Visão geral

A arquitetura separa três contextos de execução: frontend estático, backend HTTP unificado e processo WhatsApp. As rotas sociais e de TicoBox são incorporadas ao serviço Tico Media API; não existe um serviço Site API separado.

    apps/website (fonte)
           |
           v
    tools/build-site.cjs
           |
           v
        dist/ --------------------> GitHub Pages

    Repositório tico-media-api ---> Serviço Node.js no Render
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

### Backend — repositório tico-media-api

O serviço ativo mantém um único processo HTTP e uma única origem pública. Incorpora os módulos sociais e TicoBox antes mantidos em `apps/api/`, junto dos endpoints de mídia. As rotas são organizadas em `src/site-api/` e `src/routes/`, com modelos e serviços próprios.

- `MONGO_URI`: conexão com o banco principal, usado por perfis, autenticação e dados de conta.
- `MONGODB_SOCIAL_URI`: conexão separada com Social-Tico, usada pelos buckets GridFS `profileAvatars` e `ticoStories`.
- `BOT_INTERNAL_API_URL` e `BOT_BRIDGE_SECRET`: ponte HMAC para funções que precisam conversar com o processo do bot.

O serviço não importa o inicializador do bot, handlers do WhatsApp ou ficheiros de sessão. A API geral do bot continua sendo uma origem separada para as operações próprias do bot. Localmente, o backend unificado usa `http://127.0.0.1:3101/api`; em produção, `https://tico-media-api.onrender.com/api`.

#### TicoBox

O TicoBox é um módulo social isolado, com páginas próprias (`ticobox.html` e `perguntas.html`), scripts e folhas de estilo separados. No backend unificado, os contratos ficam em `src/site-api/routes/api.ticobox.js`, `api.ticobox-stories.js` e `api.ticobox-public.js`; persistência e tratamento de imagens ficam em `src/site-api/services/ticobox-store.js` e nos modelos `TicoBox*`. A conexão é partilhada com o serviço Social-Tico, usando o bucket GridFS dedicado `ticoStories`; perguntas, respostas, Stories e imagens não são guardados no banco principal.

Os únicos formatos de Story são texto, foto e cartão de pergunta. Stories expiram em 24 horas. Fotografias aceitam JPG, PNG e WebP, têm limite de 5 MB e dimensões máximas de 4096 × 4096 pixels; são validadas, redimensionadas e convertidas para WebP antes do armazenamento. O link público cria perguntas anônimas: a coleção não guarda identidade, IP, user-agent ou referenciador do remetente. A leitura do feed é limitada ao próprio perfil e a seguidores aceitos, respeitando bloqueios.

### Ferramentas e testes

- tools/build-site.cjs constrói o artefacto estático.
- tools/check-site.cjs valida HTML, CSS, JavaScript, referências e exclusão de conteúdo privado.
- tools/preview-server.cjs serve apenas o conteúdo compilado.
- tests/ verifica contratos, segurança e arquitectura do website.
- Os testes das rotas sociais espelhadas ficam em `apps/api/src/` neste repositório; os mesmos módulos e os testes de integração unificada são executados no repositório `tico-media-api`.

## Artefacto e publicação

dist/ é descartável e é recriado integralmente em cada build. Não recebe alterações manuais nem contém fontes, testes, ferramentas, segredos ou dependências.

A workflow .github/workflows/pages.yml executa npm run validate e envia somente dist/ ao GitHub Pages. Por isso, não se mantêm páginas, assets ou configurações Jekyll duplicadas na raiz.

## Regras para alterações estruturais

Ao mover ficheiros, actualizar no mesmo conjunto de alterações os imports, referências HTML/CSS, scripts do package, build e testes. Não remover redireccionamentos públicos sem uma migração explícita das URLs.

## Contagem de mensagens do ranking

O ranking global soma apenas as estatísticas persistidas de grupos (carteiras com JID de grupo). Para aliases PN/LID oficialmente relacionados, usa o maior contador por grupo, conforme a política de consolidação existente de carteiras, e soma os grupos distintos. O total global é calculado do mesmo conjunto de participantes antes de aplicar o limite.

O comando `/rankativo` ordena os membros atuais do grupo pela mesma contagem de mensagens. Os detalhes de texto, comandos, mídia e outras atividades permanecem separados, pois são histórico local da instância. O contador global de usuário, que pode incluir conversas privadas, não corrige nem substitui a contagem de grupos.

A atualização web é sujeita ao cache do ranking e o horário de atualização deve ser considerado ao comparar os valores. Não foi realizada migração ou alteração dos dados históricos; registros legados não atribuíveis a um grupo não são redistribuídos.

## Painel administrativo (Lote 10)

O shell de administração usa `admin-platform.css` sobre os componentes específicos já existentes. O seletor de API continua centralizado em `api-config.js` e é montado no cabeçalho. As partes do bundle permanecem ordenadas no build, com o módulo de grupos em `01a-group-part.js`. As consultas de grupos e advertências têm estados independentes e descartam respostas de uma sessão anterior. Um erro não é apresentado como zero; o painel mantém apenas valores previamente confirmados na sessão, sinalizando a falha e oferecendo nova tentativa. As ações administrativas preservam os controles de autorização do servidor, confirmação manual do Pix e bloqueio adicional de contas.
