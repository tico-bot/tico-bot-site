'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const DIST = path.join(ROOT, 'dist');
const { ROUTES } = require('../apps/website/assets/js/core/checkout-navigation');
const { RELEASE, DOCUMENTS, PUBLIC_CONTACT } = require('../apps/api/src/config/tico-legal');
const { format: formatPhone } = require('../apps/website/assets/js/core/phone-display.js');
const { assertPublishable, verifyArchive, copyPublishedArchives } = require('./legal-release.cjs');

const ROOT_PAGES = [
  'index.html', 'suporte.html', 'perfil.html', 'usuario.html', 'buscar.html', 'ppp.html', 'admin.html', 'grupos.html', 'studio.html', 'galeria.html', 'agenda.html', 'progresso.html',
  'login.html', 'cadastro.html', 'recuperar.html', 'ticobox.html', 'perguntas.html',
  'cassino.html', 'corrida.html', 'tico.html', 'funcionalidades.html', 'comandos.html', 'planos.html', ROUTES.novidades.href, ROUTES.experimentar.href, ROUTES.status.href, 'contratar.html', 'assinaturas.html',
  ...['juridico','termos','privacidade','politica-assinaturas','diretrizes','cookies','seguranca'].map(key=>ROUTES[key].href),
];
const ERROR_PAGES = ['403.html', '404.html', '500.html', '503.html'];
const GAME_PAGES = ['Jogos/cassino.html', 'Jogos/slots.html', 'Jogos/corrida.html', 'Jogos/minas.html', 'Jogos/cara-ou-coroa.html'];
const ADMIN_PARTS = [
  'assets/js/admin/page/01-panel-part.js',
  'assets/js/admin/page/01a-group-part.js',
  'assets/js/admin/page/02-panel-part.js',
  'assets/js/admin/page/03-panel-part.js',
  'assets/js/admin/page/04-panel-part.js',
  'assets/js/admin/page/04a-user-directory-part.js',
  'assets/js/admin/page/04b-user-profile-part.js',
  'assets/js/admin/page/05-panel-part.js',
  'assets/js/admin/page/06-panel-part.js',
  'assets/js/admin/page/06a-account-blocking-part.js',
  'assets/js/admin/page/06a-ppp-moderation-part.js',
  'assets/js/admin/page/07-panel-part.js',
  'assets/js/admin/page/08-billing-part.js',
  'assets/js/admin/page/09-anti-link-audit-part.js',
  'assets/js/admin/page/10-anti-link-audit-timeline-part.js',
];

function copyRequiredFile(relativePath) {
  const source = path.join(WEBSITE, relativePath);
  const destination = path.join(DIST, relativePath);
  if (!fs.existsSync(source) || !fs.statSync(source).isFile()) {
    throw new Error('Ficheiro obrigatório ausente: ' + relativePath);
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function buildAdminBundle() {
  const chunks = ADMIN_PARTS.map(relativePath => {
    const file = path.join(WEBSITE, relativePath);
    if (!fs.existsSync(file)) throw new Error('Parte do painel ausente: ' + relativePath);
    return fs.readFileSync(file, 'utf8');
  });
  const output = path.join(DIST, 'assets/js/pages/admin.js');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, chunks.join('\n'), 'utf8');

  // As partes são código-fonte e não devem ser publicadas.
  fs.rmSync(path.join(DIST, 'assets/js/admin/page'), { recursive: true, force: true });
}

function addGlobalSelectUI() {
  const newline = String.fromCharCode(10);
  for (const relativePath of [...ROOT_PAGES, ...GAME_PAGES]) {
    const file = path.join(DIST, relativePath);
    let html = fs.readFileSync(file, 'utf8');
    const prefix = relativePath.startsWith('Jogos/') ? '../assets' : 'assets';

    if (!html.includes('custom-selects.css')) {
      html = html.replace('</head>', '  <link rel="stylesheet" href="' + prefix
        + '/css/shared/custom-selects.css" />' + newline + '</head>');
    }
    if (!html.includes('custom-selects.js')) {
      html = html.replace('</head>', '  <script src="' + prefix
        + '/js/core/custom-selects.js" defer></script>' + newline + '</head>');
    }
    fs.writeFileSync(file, html, 'utf8');
  }
}

// Keep the static document navigable without JavaScript. The generated
// public/checkout header uses the same route registry as the member menu.
function canonicalizeCommercialHeaders() {
  const publicPages = ['tico.html','funcionalidades.html','comandos.html','planos.html','novidades.html','experimentar.html','status.html','login.html','cadastro.html','recuperar.html'];
  const clientPages = ['contratar.html','assinaturas.html','suporte.html'];
  for (const page of [...publicPages,...clientPages]) {
    const file=path.join(DIST,page);
    const html=fs.readFileSync(file,'utf8');
    const keys=publicPages.includes(page)?['apresentacao','funcionalidades','comandos','planos']:['planos','assinaturas','grupos','suporte'];
    const active=page==='contratar.html'?'planos.html':page;
    const links=keys.map(key=>{
      const route=ROUTES[key];
      const label=key==='apresentacao'?'Apresentação':route.label;
      return '<a href="'+route.href+'"'+(route.href===active?' aria-current="page"':'')+'>'+label+'</a>';
    }).join('');
    const markup='<nav class="com-nav-links" aria-label="Navegação comercial">'+links+'</nav>';
    const matcher=/<nav class="com-nav-links"[^>]*>[\s\S]*?<\/nav>/;
    if(!matcher.test(html))throw new Error('Cabeçalho comercial ausente: '+page);
    fs.writeFileSync(file,html.replace(matcher,markup),'utf8');
  }
}

function rewriteSpriteReferences() {
  for (const relativePath of [...ROOT_PAGES, ...GAME_PAGES]) {
    const file = path.join(DIST, relativePath);
    const prefix = relativePath.startsWith('Jogos/') ? '../assets' : 'assets';
    const spriteUrl = prefix + '/icons/tico.svg#';
    const html = fs.readFileSync(file, 'utf8')
      .replaceAll('/assets/icons/tico.svg#', spriteUrl);
    fs.writeFileSync(file, html, 'utf8');
  }
}

function countFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).reduce((total, entry) => {
    const fullPath = path.join(directory, entry.name);
    return total + (entry.isDirectory() ? countFiles(fullPath) : 1);
  }, 0);
}

function validateLegalRelease() {
  const version=RELEASE.version,status=RELEASE.status;
  if(!/^[A-Za-z0-9._-]{1,64}$/.test(version)||!['draft','active'].includes(status))throw Error('Invalid legal release');
  if(status==='active'&&(!RELEASE.effectiveAt||!Number.isFinite(Date.parse(RELEASE.effectiveAt))))throw Error('Active legal release requires effective date');
  for(const page of ['juridico.html',...DOCUMENTS.map(d=>d.href)]){
    const html=fs.readFileSync(path.join(WEBSITE,page),'utf8');
    if(!html.includes('name="tico-legal-version" content="'+version+'"')||!html.includes('name="tico-legal-status" content="'+status+'"'))throw Error('Legal document version mismatch: '+page);
    if(!html.includes('mailto:'+PUBLIC_CONTACT.email)||!html.includes('https://wa.me/'+PUBLIC_CONTACT.whatsappDigits)||!html.includes(formatPhone(PUBLIC_CONTACT.whatsappDigits)))throw Error('Legal contact mismatch: '+page);
    if(status==='draft'&&!html.includes('name="robots" content="noindex, nofollow"'))throw Error('Unmarked legal draft: '+page);
    if(status==='active'&&(html.includes('legal-draft')||html.includes('name="robots" content="noindex, nofollow"')))throw Error('Draft cannot be active: '+page);
  }
  for(const page of ['cadastro.html','contratar.html','assinaturas.html','perfil.html']){
    const html=fs.readFileSync(path.join(WEBSITE,page),'utf8');
    if(!html.includes('data-legal-version="'+version+'" data-legal-state="'+status+'"'))throw Error('Legal form version mismatch: '+page);
    if(status==='active'&&(html.includes('tico-legal-draft-note')||!html.includes('data-legal-hash="'+RELEASE.documentSetHash+'"')))throw Error('Unverified legal release in form: '+page);
  }
}

function build() {
  validateLegalRelease();
  if(process.argv.includes('--public-release')||process.env.VERCEL==='1'||process.env.VERCEL_ENV){assertPublishable();verifyArchive();}
  if(RELEASE.status==='active')verifyArchive();
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  for (const page of [...ROOT_PAGES, ...GAME_PAGES, ...ERROR_PAGES, 'favicon.ico', 'favicon.png']) copyRequiredFile(page);

  const partialsPath = path.join('assets', 'js', 'admin', 'page');
  fs.cpSync(path.join(WEBSITE, 'assets'), path.join(DIST, 'assets'), {
    recursive: true,
    filter(source) {
      return !source.includes(partialsPath);
    },
  });

  buildAdminBundle();
  canonicalizeCommercialHeaders();
  rewriteSpriteReferences();
  addGlobalSelectUI();
  copyPublishedArchives(DIST);
  fs.writeFileSync(path.join(DIST, '.nojekyll'), '', 'utf8');

  const assetFiles = countFiles(path.join(DIST, 'assets'));
  console.log('Build concluído: ' + (ROOT_PAGES.length + GAME_PAGES.length + ERROR_PAGES.length)
    + ' páginas e ' + assetFiles + ' assets em dist/.');
}

try {
  build();
} catch (error) {
  console.error('Falha ao construir o site:', error.message);
  process.exitCode = 1;
}
