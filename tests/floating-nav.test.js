"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const website = path.join(__dirname, "..", "apps", "website");
const pages = [
  { file: "index.html", active: "Ranking", hrefs: ["index.html", "perfil.html", "ppp.html", "buscar.html", "Jogos/cassino.html"] },
  { file: "perfil.html", active: "Perfil", hrefs: ["index.html", "perfil.html", "ppp.html", "buscar.html", "Jogos/cassino.html"] },
  { file: "ppp.html", active: "PPP", hrefs: ["index.html", "perfil.html", "ppp.html", "buscar.html", "Jogos/cassino.html"] },
  { file: "buscar.html", active: "Buscar", hrefs: ["index.html", "perfil.html", "ppp.html", "buscar.html", "Jogos/cassino.html"] },
  { file: "usuario.html", hrefs: ["index.html", "perfil.html", "ppp.html", "buscar.html", "Jogos/cassino.html"] },
  { file: "Jogos/corrida.html", active: "Cassino", hrefs: ["../index.html", "../perfil.html", "../ppp.html", "../buscar.html", "cassino.html"] },
  { file: "Jogos/slots.html", active: "Cassino", hrefs: ["../index.html", "../perfil.html", "../ppp.html", "../buscar.html", "cassino.html"] },
  { file: "Jogos/minas.html", active: "Cassino", hrefs: ["../index.html", "../perfil.html", "../ppp.html", "../buscar.html", "cassino.html"] },
  { file: "Jogos/cara-ou-coroa.html", active: "Cassino", hrefs: ["../index.html", "../perfil.html", "../ppp.html", "../buscar.html", "cassino.html"] },
  { file: "admin.html", active: "Admin", hrefs: ["index.html", "perfil.html", "ppp.html", "buscar.html", "Jogos/cassino.html", "admin.html"] },
  { file: "login.html", hrefs: ["index.html", "perfil.html", "ppp.html", "buscar.html", "Jogos/cassino.html"] },
  { file: "cadastro.html", hrefs: ["index.html", "perfil.html", "ppp.html", "buscar.html", "Jogos/cassino.html"] },
  { file: "recuperar.html", hrefs: ["index.html", "perfil.html", "ppp.html", "buscar.html", "Jogos/cassino.html"] },
  { file: "Jogos/cassino.html", active: "Cassino", hrefs: ["../index.html", "../perfil.html", "../ppp.html", "../buscar.html", "cassino.html"] },
];

test("a navegação flutuante está presente nas telas principais, de autenticação e jogos", () => {
  for (const page of pages) {
    const html = fs.readFileSync(path.join(website, page.file), "utf8");
    assert.match(html, /<nav class="tico-floating-nav" hidden/u, page.file + ": a navegação deve iniciar oculta até autenticação");
    const expectedItems = 6;
    assert.equal((html.match(/class="tico-floating-nav__item/g) || []).length, expectedItems, page.file);
    assert.doesNotMatch(html, /tico-floating-nav__label">Corrida<\/span>/u, page.file + ": Corrida deve ser acessada pela central Cassino");
    for (const href of page.hrefs) assert.ok(html.includes('href="' + href + '"'), page.file + ": " + href);
    if (page.active) {
      assert.ok(html.includes(">" + page.active + "</span>"), page.file + ": item ativo");
      assert.match(html, /aria-current="page"/u, page.file + ": aria-current");
    } else {
      assert.doesNotMatch(html, /aria-current="page"/u, page.file + ": sem destino ativo");
    }
    assert.ok(html.includes("floating-nav.css"), page.file + ": folha compartilhada");
  }

  const casino = fs.readFileSync(path.join(website, "Jogos", "cassino.html"), "utf8");
  assert.match(casino, /href="corrida\.html" data-game-link/u, "a Corrida continua disponível dentro da central");
  assert.match(casino, /href="minas\.html" data-game-link/u, "Minas Tico fica disponível dentro da central");
  assert.match(casino, /href="cara-ou-coroa\.html" data-game-link/u, "Cara ou Coroa fica disponível dentro da central");
  assert.doesNotMatch(casino, /<ul class="nav-links">/u, "a navegação horizontal antiga do jogo deve permanecer removida");
});

test("o atalho Admin aparece somente após verificação da permissão em todas as telas", () => {
  const publicFiles = [
    "index.html", "perfil.html", "login.html", "cadastro.html",
    "recuperar.html", "Jogos/corrida.html", "Jogos/slots.html", "Jogos/cassino.html", "Jogos/minas.html", "Jogos/cara-ou-coroa.html",
  ];
  for (const file of publicFiles) {
    const html = fs.readFileSync(path.join(website, file), "utf8");
    assert.match(html, /href="(?:\.\.\/)?admin\.html" hidden/u, file + ": o atalho Admin deve existir inicialmente oculto");
    assert.match(html, /tico-floating-nav__label">Admin<\/span>/u, file + ": o atalho deve ter rótulo acessível");
    assert.ok(html.includes("floating-nav.js"), file + ": deve validar a sessão administrativa no servidor");
  }

  const adminHtml = fs.readFileSync(path.join(website, "admin.html"), "utf8");
  assert.match(adminHtml, /<a class="tico-floating-nav__item[^"]*" href="admin\.html"[^>]* hidden>/u);
  assert.match(adminHtml, /tico-floating-nav__label">Admin<\/span>/u);
  assert.ok(adminHtml.includes("floating-nav.js"), "o controlador de sessão é carregado no Painel Admin");

  const controller = fs.readFileSync(path.join(website, "assets/js/core/floating-nav.js"), "utf8");
  assert.match(controller, /hint\.rel = 'prefetch'/u, "pré-carrega páginas HTML internas antes do clique");
  assert.match(controller, /addEventListener\('pointerover'/u, "pré-carrega ao passar o cursor");
  assert.match(controller, /addEventListener\('touchstart'/u, "pré-carrega ao tocar em dispositivos móveis");
  assert.match(controller, /connection\?\.saveData/u, "respeita a economia de dados");
  assert.ok(controller.includes("/admin/verify"));
  assert.ok(controller.includes("/user/me"), "a navegação deve validar a sessão principal do usuário");
  assert.ok(controller.includes("nav.hidden = !(memberAuthenticated || adminAuthenticated)"), "a barra só aparece com uma sessão autenticada");
  assert.ok(controller.includes("window.sessionStorage.getItem('piro_jwt')"), "a sessão de usuário deve vir do armazenamento temporário");
  assert.ok(controller.includes("window.TICO_API_MODE === 'local'"), "a verificação local deve seguir o modo do Painel ADM");
  assert.ok(controller.includes("window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api'"), "a verificação deve usar a base central da API");
  assert.ok(!controller.includes('http://127.0.0.1:3000/api'), "a navegação não pode contornar a API local do site na porta 3101");
  assert.ok(controller.includes("targetAddressSpace: 'loopback'"), "o navegador deve permitir a requisição à API local");
  assert.ok(controller.includes("data?.ok === true"));
  assert.ok(controller.includes("expiresAt > Date.now()"));
  assert.ok(controller.includes("expirationTimer = window.setTimeout"), "o atalho some quando a sessão expira");
  assert.match(controller, /if \(!authStateResolved\) \{[\s\S]*?nav\.hidden = true/u,
    "a navegação só deve iniciar oculta quando ainda não há estado de sessão");
  assert.match(controller, /function aplicarEstadoAutenticacao\(state\)/u,
    "a barra partilha o estado publicado pela proteção da página");
  assert.match(controller, /if \(!force && window\.TICO_AUTH_STATE\)/u,
    "evita repetir a verificação da sessão em páginas já protegidas");
  assert.match(controller, /lastConfirmedTokens\.user[\s\S]*?lastConfirmedAuthState\.member/u,
    "uma falha temporária deve preservar a sessão de membro anteriormente confirmada");
  assert.match(controller, /lastConfirmedTokens\.admin[\s\S]*?lastConfirmedAuthState\.admin/u,
    "uma falha temporária deve preservar a sessão administrativa anteriormente confirmada");

  const notifications = fs.readFileSync(path.join(website, "assets/js/core/notifications.js"), "utf8");
  assert.doesNotMatch(notifications, /tico-session-verifying/u,
    "a conta no topo não pode ser ocultada enquanto uma sessão já confirmada é revalidada");

  const loginPart = fs.readFileSync(path.join(website, "assets/js/admin/page/01-panel-part.js"), "utf8");
  const restorePart = fs.readFileSync(path.join(website, "assets/js/admin/page/06-panel-part.js"), "utf8");
  assert.ok(loginPart.includes("notificarNavegacaoAdmin()"), "login/logout do Admin notificam a navegação");
  assert.ok(restorePart.includes("notificarNavegacaoAdmin()"), "sessões inválidas restauradas notificam a navegação");
});

test("módulos de navegação, notificações e menções usam a base central da API local", () => {
  const modules = [
    "assets/js/core/floating-nav.js",
    "assets/js/core/notifications.js",
    "assets/js/pages/profile-note-mentions.js",
  ];
  for (const file of modules) {
    const source = fs.readFileSync(path.join(website, file), "utf8");
    assert.ok(source.includes("window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api'"), file + ": usa a base central da API");
    assert.ok(!source.includes("http://127.0.0.1:3000/api"), file + ": não pode chamar diretamente a API interna do bot");
  }
});

test("a barra flutuante é centralizada, arredondada, responsiva e respeita movimento reduzido", () => {
  const css = fs.readFileSync(path.join(website, "assets/css/shared/floating-nav.css"), "utf8");
  assert.match(css, /position:\s*fixed/u);
  assert.match(css, /inset-inline-start:\s*50%/u);
  assert.match(css, /inset-block-end:/u);
  assert.match(css, /border-radius:\s*999px/u, "a barra deve ter formato de cápsula iOS");
  assert.match(css, /width:\s*min\(520px, calc\(100vw - 16px\)\)/u, 'a barra deve ocupar mais largura sem ultrapassar a tela');
  assert.match(css, /flex:\s*1 1 0/u, 'os itens devem distribuir a largura disponível para exibir os nomes');
  assert.match(css, /@media\s*\(max-width:\s*480px\)/u);
  assert.match(css, /\.tico-floating-nav\[hidden\]/u);
  assert.match(css, /body:has\(\.tico-floating-nav:not\(\[hidden\]\)\)/u);
  assert.match(css, /prefers-reduced-motion:\s*reduce/u);
});


test("a troca de seção possui transição entre páginas e animação do item ativo", () => {
  const css = fs.readFileSync(path.join(website, "assets/css/shared/floating-nav.css"), "utf8");
  assert.match(css, /@view-transition\s*\{\s*navigation:\s*auto;/u, "ativa transições entre documentos do mesmo site");
  assert.match(css, /::view-transition-old\(root\)/u, "a página atual tem animação de saída");
  assert.match(css, /::view-transition-new\(root\)/u, "a próxima página tem animação de entrada");
  assert.match(css, /tico-page-leave/u);
  assert.match(css, /tico-page-enter/u);
  assert.match(css, /\.tico-floating-nav__item\.is-active\s*\{\s*animation:/u, "o item selecionado entra com animação");
  assert.match(css, /\.tico-floating-nav__icon\s*\{\s*animation:/u, "o ícone ativo também recebe movimento");
  assert.match(css, /prefers-reduced-motion:\s*reduce/u, "respeita a preferência de movimento reduzido");
  assert.match(css, /::view-transition-new\(root\)[\s\S]*?animation:\s*none !important/u, "desativa a transição de página quando solicitado");
});
