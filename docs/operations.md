# Operação e manutenção

## Requisitos

- Node.js 22 ou superior.
- npm compatível com a versão de Node instalada.
- MongoDB de desenvolvimento para executar o backend unificado.
- Processo Tico Bot local na porta 3000 apenas quando se pretende testar a ponte interna do website.

## Comandos

| Objectivo | Comando |
|---|---|
| Construir o website | npm run build |
| Verificar o artefacto | npm run check |
| Pré-visualizar | npm run preview |
| Testar website e API | npm test |
| Verificar sintaxe da API | npm run api:check |
| Auditar dependências da API | npm run api:audit |
| Validar antes de publicar | npm run validate |

## Backend local

O serviço HTTP local deve ser iniciado a partir do repositório `tico-media-api`, não de `apps/api/` neste monorepo.

1. Copiar `.env.example` para `.env` no repositório `tico-media-api`.
2. Preencher as variáveis obrigatórias com credenciais exclusivas de desenvolvimento.
3. Executar `npm ci`, `npm run check` e `npm test`.
4. Iniciar com `npm start`.
5. Verificar `http://127.0.0.1:3101/health`.

Não copiar segredos de produção para o ambiente local. Não usar dados de produção em testes destrutivos.

### Social-Tico e TicoBox

O TicoBox usa a conexão Social-Tico (`MONGODB_SOCIAL_URI`) já partilhada com o armazenamento de avatares. Mantém coleções próprias (`ticoboxquestions`, `ticoboxstories`, `ticoboxsettings`, `ticoboxreports`) e o bucket GridFS `ticoStories`. O backend cria/verifica os índices dos modelos ao inicializar o acesso ao módulo.

Sem `MONGODB_SOCIAL_URI`, as rotas do TicoBox respondem como indisponíveis e não desviam os dados para o banco principal. Em produção, configure essa variável como segredo no ambiente do único serviço Tico Media API, sem copiar a URI para o frontend ou para arquivos versionados. O upload aceita JPG, PNG e WebP até 5 MB e converte para WebP; não altere o limite apenas no frontend, pois a validação do servidor é obrigatória.

## Publicação

O GitHub Actions executa a validação e publica o conteúdo de `dist/` no GitHub Pages. O backend unificado é implantado pelo repositório `tico-media-api`; este monorepo não define nem publica um segundo serviço Site API.

Variáveis secretas devem ser configuradas no painel do provedor. Nunca inserir valores reais em ficheiros versionados, documentação, testes ou frontend.

## Regras de manutenção

- Editar o frontend em `apps/website/` e manter `apps/api/` sincronizado como cópia de referência dos módulos sociais; nunca editar `dist/`.
- Alterações de backend em produção devem ser feitas e validadas no repositório `tico-media-api`, que contém o serviço unificado e seu próprio package/lockfile.
- Adicionar testes para alterações de contratos, autenticação e regras de negócio.
- Preservar URLs públicas e testar os redireccionamentos de compatibilidade.
- Executar npm run validate antes de cada publicação.
