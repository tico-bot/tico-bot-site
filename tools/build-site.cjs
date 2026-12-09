'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const DIST = path.join(ROOT, 'dist');

const ROOT_PAGES = [
  'index.html', 'perfil.html', 'admin.html',
  'login.html', 'cadastro.html', 'recuperar.html',
  'cassino.html', 'corrida.html',
];
const GAME_PAGES = ['Jogos/cassino.html', 'Jogos/corrida.html'];
const ADMIN_PARTS = [
  'assets/js/admin/page/01-panel-part.js',
  'assets/js/admin/page/02-panel-part.js',
  'assets/js/admin/page/03-panel-part.js',
  'assets/js/admin/page/04-panel-part.js',
  'assets/js/admin/page/05-panel-part.js',
  'assets/js/admin/page/06-panel-part.js',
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

function publishPagesRoot() {
  // O Pages ainda pode estar configurado para publicar main:/.
  // Mantém na raiz apenas uma cópia estática do dist; o Jekyll exclui
  // as pastas de fonte e do backend através de _config.yml.
  const publicPaths = [
    ...ROOT_PAGES,
    'Jogos',
    'assets',
    'favicon.ico',
  ];

  for (const relativePath of publicPaths) {
    const source = path.join(DIST, relativePath);
    const destination = path.join(ROOT, relativePath);
    fs.rmSync(destination, { recursive: true, force: true });
    fs.cpSync(source, destination, { recursive: true });
  }
}

function countFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).reduce((total, entry) => {
    const fullPath = path.join(directory, entry.name);
    return total + (entry.isDirectory() ? countFiles(fullPath) : 1);
  }, 0);
}

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  for (const page of [...ROOT_PAGES, ...GAME_PAGES, 'favicon.ico']) copyRequiredFile(page);

  const partialsPath = path.join('assets', 'js', 'admin', 'page');
  fs.cpSync(path.join(WEBSITE, 'assets'), path.join(DIST, 'assets'), {
    recursive: true,
    filter(source) {
      return !source.includes(partialsPath);
    },
  });

  buildAdminBundle();
  fs.writeFileSync(path.join(DIST, '.nojekyll'), '', 'utf8');
  publishPagesRoot();

  const assetFiles = countFiles(path.join(DIST, 'assets'));
  console.log('Build concluído: ' + (ROOT_PAGES.length + GAME_PAGES.length)
    + ' páginas e ' + assetFiles + ' assets em dist/.');
}

try {
  build();
} catch (error) {
  console.error('Falha ao construir o site:', error.message);
  process.exitCode = 1;
}
