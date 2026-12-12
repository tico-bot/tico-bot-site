# Estudo do PPP Tico — base para integração no site

**Estado:** estudo concluído; documento de referência. Nenhum handler ou modelo do bot foi alterado nesta etapa.

## 1. O que é o PPP

O PPP Tico é uma rede social de descoberta e compatibilidade entre participantes dos grupos em que o Tico está presente. Cada pessoa pode manter um perfil por grupo. Os perfis elegíveis entram numa rede comum entre grupos, mas a disponibilidade depende de o bot e o participante continuarem no grupo de origem.

O ciclo principal é: cadastro do perfil → descoberta de outro perfil → escolha PEGO, PENSO ou PASSO → Match quando há PEGO recíproco → consulta privada do Match. A publicação do Match no grupo é anónima.

## 2. Persistência e modelos MongoDB

Os dados estão separados em quatro coleções, com timestamps:

- **PPPPerfil / `ppp_perfis`:** grupo de origem, JID do dono e identificadores PN/LID, código público de 8 caracteres, nome (máx. 32), idade declarada (13–100), faixa (13–17 ou 18+), bio (máx. 160), sexo, género, orientação, preferências, filtro de idade, preferência de foto, lista de bloqueados e estado ativo. A foto personalizada fica em `fotoCustom`, com `select: false`.
- **PPPAcao / `ppp_acoes`:** grupo relacionado, avaliador e aliases, perfil do avaliador, pessoa avaliada, código do perfil e escolha `pega`, `pensa` ou `passa`. Há índice único que impede repetir a mesma avaliação no mesmo contexto.
- **PPPMatch / `ppp_matches`:** grupo do anúncio, chave única do par, participantes e códigos dos dois perfis, estado ativo. A chave é gerada de forma independente da ordem dos participantes.
- **PPPDenuncia / `ppp_denuncias`:** grupo, denunciante, denunciado, código, motivo (máx. 300) e estado `pendente`, `analisada` ou `descartada`.

Os índices e as validações de modelo impedem códigos duplicados, perfis duplicados do mesmo utilizador no mesmo grupo, escolhas fora do conjunto permitido e incoerência entre idade e faixa etária.

## 3. Comandos e fluxos existentes

### Perfil e preferências

- `regppp <idade> [apelido]`: cria perfil dentro do grupo; idade mínima 13; um perfil por pessoa/grupo.
- `nomeppp`, `idadeppp`, `pppbio`, `generoppp`: alteram dados do perfil no grupo de origem.
- `fotoppp`: usa foto do WhatsApp, foto enviada/respondida ou opção sem foto.
- `interesseppp`, `filtroppp`, `sexoppp`, `numeroppp`: preferências sensíveis são configuradas no privado do Tico e aplicadas aos perfis ativos da pessoa.
- `sairppp`: remove o perfil e os registos associados de ações, Matches e denúncias.

### Descoberta e Match

- `ppp` / `pegopensopasso`: publica um perfil elegível no grupo.
- `pego <ID>`, `penso <ID>`, `passo <ID>`: regista uma única escolha por pessoa/perfil. PASSO retira o perfil das sugestões futuras; PENSO e PEGO também contam como avaliação já feita.
- Dois PEGO recíprocos criam um Match. O aviso no grupo não mostra nomes, códigos ou números.
- `matchs`, `mepegam` e consulta de estatísticas são privadas; a identidade do Match só é mostrada aos próprios participantes.
- `vercontato <ID>`: entrega contacto apenas após Match ativo, com ambos os perfis adultos, autorização explícita dos dois e presença confirmada nos grupos de origem.
- `verppp <ID>` e os rankings consultam perfis da mesma faixa etária; os rankings mostram até 10 nomes e contagens, sem telefone.
- `denunciar <ID> <motivo>`: é enviado no privado, exige motivo com pelo menos 8 caracteres, limita a 3 denúncias por 24 horas e bloqueia automaticamente o perfil denunciado nos perfis ativos do denunciante.

### Menus

`menuppp` tem três secções Native Flow: Cadastro e Perfil; Descoberta e Matches; Rankings e Segurança. Os cartões de perfil também suportam botões PEGO/PENSO/PASSO no modo interativo, com fallback para mensagem tradicional.

## 4. Regras de elegibilidade e privacidade observadas

1. **Separação etária:** perfis 13–17 só são descobertos por perfis 13–17; perfis 18+ só por 18+. A regra é aplicada na consulta e na validação dos modelos.
2. **Idade:** a idade é autodeclarada. O próprio menu do bot informa que o Tico não a verifica. Não deve ser apresentada no site como idade verificada.
3. **Orientação e contacto:** orientação sexual e autorização de partilha de contacto só podem ser guardadas para perfis 18+.
4. **Contacto:** oculto por padrão; só é revelado em privado, em Match ativo, com consentimento mútuo de adultos. Ambos precisam continuar nos grupos de origem.
5. **Preferências:** filtro de idade e género não são mostrados nos cartões públicos; a compatibilidade é recíproca.
6. **Identidade:** PN/LID são associados por aliases internos. O código PPP é o identificador público; JIDs e telefones não devem ser enviados em respostas públicas.
7. **Descoberta:** remove duplicados da mesma pessoa em grupos diferentes, exclui perfis já avaliados e respeita bloqueios dos dois lados; confirma participação nos grupos de origem.
8. **Foto:** imagem enviada é validada, redimensionada para 640×640 WebP e comprimida; entrada até 8 MB e resultado até 360 KB.

## 5. Lacunas encontradas no código atual

Estas diferenças devem ser consideradas explicitamente antes da integração:

- A idade continua sendo autodeclarada. A separação 13–17/18+ é implementada, mas não é verificação de idade.
- Há um handler `handleBloqueio` exportado, mas `bloquearppp` não está na lista de comandos do dispatcher e não aparece no menu. Hoje o bloqueio é acionado automaticamente pela denúncia; o comando autónomo não está ligado.
- `handleFiltroIdade` (intervalo numérico, como 14–17) está implementado e testado, mas o dispatcher chama apenas `handleFiltroFaixa` por `filtroppp` (+18/-18/limpar). O menu só anuncia esse filtro por faixa.
- O modelo de denúncias possui estados de moderação, mas não encontrei fluxo PPP que liste, analise ou altere denúncias; no momento, o código cria denúncias e apaga-as ao sair do PPP.
- O campo `sexo` existe no modelo e há `handleSexoPPP` em `ppp.detalhes.js`, mas o dispatcher associa `sexoppp` a `handleOrientacao`. O menu, coerentemente, descreve `sexoppp` como orientação; o campo separado sexo não tem comando ativo identificado.

## 6. Diretrizes para o site

- **Fonte de verdade:** usar os modelos e regras do projeto principal `D:\Projects\Project\Bots\Tico-Bot`; a camada HTTP fica em `src/routes` do backend principal, conforme a decisão já estabelecida. Não criar cópia dos modelos PPP nem uma segunda base/implementação paralela em `tico-bot-site\apps\api`.
- **Autenticação:** reutilizar a sessão/JWT atual. O backend deriva o utilizador autenticado de `req.user` e resolve os aliases PN/LID internamente. Nunca aceitar `userJid`, identidade, código de proprietário ou grupo como autoridade vinda do browser.
- **Autorização:** cada consulta/alteração deve ser limitada aos perfis do utilizador autenticado; validar participação no grupo de origem sempre que a operação depender disso. Não confiar em filtros de faixa etária enviados pelo frontend.
- **DTO público:** expor apenas código, apelido, idade declarada, campos de apresentação autorizados, bio e foto. Não expor JIDs, telefone, lista de aliases, bloqueados, preferências privadas ou documentos Mongo completos.
- **DTO privado:** preferências, consentimento de contacto, matches, estatísticas e denúncias só podem ser devolvidos ao próprio titular ou a um moderador autorizado, conforme o caso.
- **Ações atómicas:** prevenir avaliações duplicadas e Matches duplicados no servidor; o estado da interface não é suficiente para impor essas regras.
- **Fotos:** validar tipo/tamanho no servidor, reusar a rotina de processamento segura e evitar devolver o Buffer cru fora de uma rota privada/adequada.
- **Moderação:** a área web não deve mostrar denúncias a utilizadores comuns. A análise exige permissões administrativas explícitas e trilha de auditoria.

## 7. Mapa de API a desenhar na próxima etapa

Ainda não implementado. O contrato final deve ser fechado a partir das funções existentes e dos limites de autorização:

- Listar os perfis PPP próprios, por grupo, com estado e dados editáveis.
- Criar perfil num grupo somente após validar utilizador, grupo e participação.
- Atualizar nome, idade dentro da mesma faixa, bio, género, foto e preferências permitidas.
- Desativar/remover perfil de forma consistente com `sairppp` e definir o comportamento dos Matches relacionados.
- Descobrir perfis com filtros/ordenação no servidor; a lista deve respeitar faixa etária, preferências mútuas, bloqueios, avaliações anteriores, duplicados e pertença aos grupos.
- Registar PEGO/PENSO/PASSO, criar Match em caso de reciprocidade e impedir repetição concorrente.
- Consultar Matches e estatísticas de forma privada.
- Partilhar contacto por endpoint privado somente sob as mesmas regras de Match, consentimento e faixa etária.
- Bloquear e denunciar; decidir e implementar o fluxo real de moderação.
- Consultar rankings separados por faixa, com DTO minimizado.

**Atenção à integração de segurança:** como a idade é autodeclarada, a entrada no site não pode transformar automaticamente um perfil em 18+ nem liberar orientação/contacto adulto. Antes de abrir descoberta PPP na web, definir uma política segura de idade/identidade. Recomenda-se não tornar perfis de menores pesquisáveis publicamente nem permitir contacto direto; a eventual experiência 13–17 deve permanecer claramente separada, restrita e sem funções de contacto adulto. As barreiras etárias têm de ser aplicadas no servidor em todas as rotas.

## 8. Estrutura técnica encontrada e validação

Principais ficheiros do bot:
- `src/models/PPPPerfil.js`, `PPPMatch.js`, `PPPAcao.js`, `PPPDenuncia.js`
- `src/utils/ppp.js`
- `src/handlers/diversao/ppp.js`, `ppp.shared.js`, `ppp.perfis.js`, `ppp.configuracoes.js`, `ppp.detalhes.js`, `ppp.interacoes.js`, `ppp.rankings.js`
- `src/handlers/menus/ppp.js` e `src/handlers/utilidade/play-interactive.js`
- O roteador principal chama `pppHandler.handleCommand`; a rota HTTP principal ainda não tem endpoints PPP.

Testes executados diretamente no projeto Tico Bot: **55 testes PPP passaram, 0 falhas**. O estudo não alterou os handlers, os modelos, as coleções ou o processo WhatsApp.


## 9. Esqueleto inicial do site (etapa visual)

Foi criada a página `apps/website/ppp.html`, publicada na raiz do site pelo build. A navegação flutuante global agora inclui PPP, mantendo o atalho Admin condicionado à verificação de sessão.

Estrutura frontend criada:
- `assets/css/pages/ppp.css` e `ppp-sections.css`: apresentação, cartões, estados, responsividade e movimento reduzido.
- `assets/js/ppp/ppp-state.js`: leitura não autoritativa da existência de sessão armazenada.
- `assets/js/ppp/ppp-ui.js`: abas acessíveis, navegação por teclado e seleção de secções.
- `assets/js/pages/ppp.js`: inicialização da página.
- `tests/ppp-ui.test.js`: contratos da página e bloqueio das ações ainda não integradas.

A página possui cinco secções: Visão geral, Meu perfil, Descoberta, Matches e Segurança. Os dados aparecem como indisponíveis/aguardando integração — não são inventados. Os formulários e operações ainda não são enviados a qualquer API.

**Limite desta etapa:** nenhum endpoint PPP foi criado ou chamado, e nenhum modelo/handler do bot foi alterado. O esqueleto visual não concede acesso a descoberta, perfis de terceiros, Matches ou contactos. A próxima etapa deve desenhar e testar os endpoints na API principal do Tico Bot, resolver a identidade autenticada no backend e aplicar as barreiras de segurança antes de ativar esses fluxos.


## 10. Implementação inicial da API no backend principal

**Esta secção atualiza e substitui as indicações de “a desenhar / ainda não implementado” das secções 7 e 8.** O código HTTP PPP está montado no backend principal e foi ativado no processo local do Tico Bot após reinício controlado. O frontend local passou a consumir a API com o JWT da sessão do painel.

### Organização no backend principal

- src/routes/api.js: monta o router PPP sob /api/ppp, usando o middleware JWT existente.
- src/routes/api.ppp.js: bootstrap, grupos, CRUD de perfis, descoberta e consulta de Matches.
- src/routes/api.ppp.mutations.js: ações PEGA/PENSA/PASSA, bloqueios, denúncias e contacto.
- src/routes/ppp-api.shared.js: identidade PN/LID, validações, regras de faixa, presença nos grupos e DTOs.
- src/routes/ppp-api.discovery.js: seleção de candidatos, deduplicação, filtros e apresentação de Matches.
- src/routes/api.ppp.test.js: testes novos de segurança e contrato.
- docs/ppp-api.md no repositório do bot: contrato e instruções de ativação.

### Rotas criadas

GET /api/ppp, GET /api/ppp/groups, GET /api/ppp/profiles, POST /api/ppp/profiles, PATCH /api/ppp/profiles/:code, DELETE /api/ppp/profiles/:code, GET /api/ppp/discovery, POST /api/ppp/actions, GET /api/ppp/matches, POST /api/ppp/blocks, POST /api/ppp/reports e GET /api/ppp/contact/:profileCode.

### Barreiras já implementadas

- Exige a sessão JWT do painel e recusa tokens limitados de link de perfil.
- Deriva o dono de req.user; não aceita identidade do dono, JID ou aliases fornecidos pelo browser.
- Confirma a presença atual dos participantes no grupo de origem com o socket do WhatsApp.
- Mantém perfis 13–17 e 18+ separados, incluindo edição, filtros e compatibilidade.
- Restringe orientação sexual e autorização de contacto a perfis adultos.
- Minimiza os DTOs públicos: sem JIDs, PN/LID, telefone, IDs de grupo, bloqueios, preferências privadas ou buffers de imagem.
- Exige Match ativo, dois perfis adultos, consentimento mútuo e permanência nos grupos de origem antes de devolver contacto.
- Aplica limite de denúncias e rate limit específico para PPP.

### Validação feita

- **10/10** testes atuais da API PPP passaram após a ativação.
- **75/75** testes na regressão ampliada anterior (API PPP, autenticação, privacidade e suite PPP) passaram, sem falhas.
- **79/79** testes do website passaram com a interface ligada ao contrato da API.
- npm run validate do site passou: build, verificação HTML/CSS/JS, 79 testes do site, 86 testes da API independente, verificação de sintaxe e auditoria (0 vulnerabilidades).
- node --check passou nos novos módulos PPP e no router principal; npm run check do bot já havia validado 497 arquivos antes dos últimos ajustes de documentação.

### Estado operacional

A API local está ativa no processo Node do Tico Bot. O MongoDB e o WhatsApp reconectaram; GET /api/ppp sem token devolve 401 e o CORS permite o preview local. O frontend está servido em http://127.0.0.1:4173/ppp.html e usa http://127.0.0.1:3000/api no modo Local. Ainda falta o teste end-to-end com uma sessão JWT real da conta do utilizador para listar grupos, criar/editar perfil e testar descoberta/Matches. Nada foi publicado no Render nem no GitHub Pages.


## 11. Limite de um perfil por número de WhatsApp

O cadastro PPP agora verifica a identidade autenticada e seus aliases PN/LID sem restringir a consulta ao grupo selecionado. Assim, um número não pode abrir um segundo perfil ativo ao escolher outro grupo. A API responde HTTP 409 com o código `PROFILE_ALREADY_EXISTS` quando já existe um perfil ativo associado àquele número.

A página mostra o aviso de limite e oculta o formulário de criação quando já existe perfil. Para transferir o cadastro a outro grupo, o perfil atual precisa ser excluído primeiro; essa operação também remove as ações e Matches associados ao perfil excluído. O limite é aplicado no backend, portanto não depende somente do estado visual do formulário.

A verificação considera os perfis ativos antigos associados aos aliases PN/LID resolvidos pelo servidor. Registros históricos duplicados já existentes permanecem visíveis para que possam ser administrados; eles não permitem criar um novo perfil enquanto houver pelo menos um perfil ativo.


## 12. Perfil único e universal na Rede PPP

Esta etapa substitui a associação do perfil a um grupo específico descrita na etapa anterior.

- O formulário de criação recebe somente apelido e idade declarada; não há seletor de grupo.
- O modelo mantém `grupoId` apenas como campo legado opcional. Os novos perfis são criados sem esse vínculo, e perfis antigos também passam a ser tratados como universais pela API.
- A descoberta usa todos os perfis ativos e valida os candidatos contra a união atual de participantes dos grupos em que o Tico está presente. Não exige que os dois usuários estejam no mesmo grupo.
- O próprio utilizador precisa continuar em pelo menos um grupo em que o Tico esteja presente para utilizar o PPP. Esta é uma condição de acesso à rede, não o grupo de origem do perfil.
- A descoberta seleciona automaticamente o perfil universal; não existe seletor de perfil/grupo na tela.
- Ações, Matches e denúncias novas usam o identificador lógico global `rede-ppp`; registos históricos com IDs de grupos são mantidos e consultados pelos códigos dos perfis.
- A verificação de unicidade continua a procurar o número e todos os aliases PN/LID, independentemente do grupo. O backend rejeita uma nova criação quando há qualquer perfil ativo associado à identidade.

### Compatibilidade com cadastros antigos

Perfis existentes com `grupoId` continuam válidos e são apresentados como universais; não é necessário apagá-los nem fazer uma migração destrutiva. Caso uma identidade já possua mais de um perfil ativo legado, a página lista esses registos e permite administrá-los. Os duplicados não são apagados automaticamente para preservar os dados e relações existentes; devem ser revistos e os excedentes excluídos manualmente.


## 13. Cadastro expandido e fotos no perfil universal

O formulário de criação e o editor agora aproveitam os campos já suportados pelo Tico:
- Apresentação/biografia (até 160 caracteres).
- Sexo (masculino, feminino ou intersexo).
- Identidade de gênero (homem, mulher, não-binário, agênero ou outra identidade com descrição curta).
- Preferência de descoberta por gênero (privada).
- Idade mínima e máxima procuradas, validadas dentro da faixa 13–17 ou 18+.
- Orientação sexual e autorização de partilha de contacto (somente 18+; partilha desligada por padrão).
- Foto do WhatsApp, foto personalizada ou sem foto.

As opções de orientação sexual e partilha de contacto só aparecem a partir dos 18 anos e também são revalidadas no servidor. As preferências e os filtros são exibidos apenas ao dono do perfil; não entram nos cartões públicos. Sexo, gênero, orientação adulta e tipo de foto podem integrar a apresentação pública PPP, seguindo o DTO seguro do backend.

A foto personalizada é redimensionada no navegador para até 640 × 640 e convertida para WebP. O servidor valida o conteúdo real da imagem com Sharp, impõe um limite de 8 MB na entrada e 360 KB na imagem final, e guarda o resultado no campo privado `fotoCustom`. O upload e a leitura usam rotas autenticadas; a leitura verifica presença na rede e compatibilidade etária/de preferências antes de entregar a imagem. As respostas de imagem são `private, no-store`, sem URL pública permanente.

O formulário continua a criar um único perfil universal por número de WhatsApp. Os dados opcionais podem ser deixados em branco, e o mesmo editor permite atualizar posteriormente o cadastro existente.
