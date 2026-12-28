# Atualização do catálogo de comandos

A página pública `comandos.html` consulta o catálogo do Tico em
`/api/public/commands`, com fallback para o snapshot gerado em
`apps/website/assets/data/command-catalog.json`.

Não edite o JSON ou mantenha uma segunda tabela de comandos. No checkout do
Tico-Bot, altere a documentação central
`src/config/tico-command-docs.js` e regenere o snapshot:

```powershell
node src/scripts/export-command-catalog.cjs --write ../../Web/Tico-Bot-Site/apps/website/assets/data/command-catalog.json
```

O exportador também aceita `--check` para validar igualdade. Os testes de ambos
os repositórios conferem formato e segurança do catálogo; quando o checkout
adjacente está disponível, comparam também o snapshot com o exportador.

O catálogo não executa comandos e não amplia permissões. Não publica comandos
exclusivos do administrador global. Os menus de grupo são documentados para
usuários com permissões reais no próprio grupo.
