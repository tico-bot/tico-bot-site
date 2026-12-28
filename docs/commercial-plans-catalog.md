# Catálogo público de planos

O site comercial usa o catálogo de preços do Tico-Bot em vez de manter uma segunda tabela de preços. A API pública, somente para consulta, é **GET /api/public/plans**. Ela não cria pedidos, não confirma Pix, não usa sessão nem retorna chaves, números de telefone ou identificadores privados.

O arquivo **apps/website/assets/data/commercial-plans.json** é um snapshot gerado pelo mesmo exportador da API. Ele permite construir e exibir o site no GitHub Pages mesmo quando a API do bot está desligada. Não deve ser editado manualmente.

## Sincronização

A fonte canônica é **src/config/tico-billing-plans.js** no Tico-Bot; o cálculo de descontos reutiliza **src/services/tico-billing/renovacao.js**. O serviço **src/services/tico-billing/public-catalog.js** projeta explicitamente os campos comerciais públicos.

Nos checkouts usuais em Windows, execute na raiz de Tico-Bot:

```powershell
node src/scripts/export-commercial-plans.cjs --write ..\..\Web\Tico-Bot-Site\apps\website\assets\data\commercial-plans.json
node src/scripts/export-commercial-plans.cjs --check ..\..\Web\Tico-Bot-Site\apps\website\assets\data\commercial-plans.json
```

Em outro layout, informe o caminho correspondente ao snapshot. A execução sem argumentos produz JSON em stdout. O exportador é determinístico, sem datas dinâmicas ou segredos.

Sempre regenere e valide o snapshot após mudar a configuração comercial. A comparação de igualdade roda automaticamente nos testes quando os dois repositórios estiverem disponíveis no layout adjacente. O CI independente do Site valida a versão, o formato, os dados públicos e os valores comerciais aprovados do snapshot sem exigir acesso ao repositório do Bot. O build estático copia o JSON como asset.

## Contrato v1

- Moeda BRL e valores inteiros em centavos.
- Planos Básico, Tico VIP e Tico VIP Comunidade, com benefícios, quantidade de grupos, indicação recomendada e valor original quando aplicável.
- A matriz usa as chaves estáveis `benefitKeys` e a cadeia `inheritsPlan` (Básico → VIP → Comunidade), não a redação das descrições. Respostas antigas sem as chaves são ignoradas em favor do snapshot atualizado.
- Preços de pacotes de 1, 2, 3, 6 e 12 meses vêm diretamente do cálculo do bot.
- Transferência de grupo e informação de confirmação manual.
- Uso privado gratuito.
- Confirmação de pagamento e contratação online não fazem parte desta API.
