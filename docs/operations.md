# Operação e manutenção

## Requisitos

- Node.js 22 ou superior.
- npm compatível com a versão de Node instalada.
- MongoDB de desenvolvimento para executar a API independente.
- Processo Tico Bot local na porta 3000 apenas quando se pretende testar a ligação local do website.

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

## API local

1. Copiar apps/api/.env.example para apps/api/.env.
2. Preencher as variáveis obrigatórias com credenciais de desenvolvimento.
3. Executar npm run api:install.
4. Executar npm run api:start.
5. Verificar http://127.0.0.1:3101/health.

Não copiar segredos de produção para o ambiente local. Não usar dados de produção em testes destrutivos.

### Social-Tico e TicoBox

O TicoBox requer `MONGODB_SOCIAL_URI` configurada na API, apontando para o banco Social-Tico (`social_tico`). A mesma conexão do armazenamento de avatares é reutilizada; o TicoBox mantém coleções próprias (`ticoboxquestions`, `ticoboxstories`, `ticoboxsettings`, `ticoboxreports`) e o bucket GridFS `ticoStories`. A API cria/verifica os índices dos modelos ao inicializar o acesso ao módulo.

Sem `MONGODB_SOCIAL_URI`, as rotas do TicoBox respondem como indisponíveis e não desviam os dados para o banco principal. Em produção, configure essa variável como segredo no ambiente do serviço da API, sem copiar a URI para o frontend ou para arquivos versionados. O upload aceita JPG, PNG e WebP até 5 MB e converte para WebP; não altere o limite apenas no frontend, pois a validação do servidor é obrigatória.

## Publicação

O GitHub Actions executa a validação e publica o conteúdo de dist/. A API é implantada separadamente a partir de apps/api/ usando o blueprint render.yaml.

Variáveis secretas devem ser configuradas no painel do provedor. Nunca inserir valores reais em ficheiros versionados, documentação, testes ou frontend.

## Regras de manutenção

- Editar fontes em apps/website/ e apps/api/, nunca em dist/.
- Manter dependências da API no package e lockfile próprios.
- Adicionar testes para alterações de contratos, autenticação e regras de negócio.
- Preservar URLs públicas e testar os redireccionamentos de compatibilidade.
- Executar npm run validate antes de cada publicação.
