'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.TICO_CHECK_DIST ? path.resolve(process.env.TICO_CHECK_DIST) : path.join(ROOT, 'dist');
const failures = [];

function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}

function resolveLocal(fromFile, reference) {
  const clean = reference.split(/[?#]/, 1)[0];
  if (!clean) return null;

  let decoded;
  try {
    decoded = decodeURIComponent(clean);
  } catch {
    failures.push('URL local inválida em ' + path.relative(DIST, fromFile) + ': ' + reference);
    return null;
  }

  return decoded.startsWith('/')
    ? path.join(DIST, decoded.replace(/^\/+/, ''))
    : path.resolve(path.dirname(fromFile), decoded);
}

function isInsideDist(target) {
  const relative = path.relative(DIST, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function validateHtml(file) {
  const html = fs.readFileSync(file, 'utf8');
  const relative = path.relative(DIST, file);

  if (/<script\b(?![^>]*\bsrc\s*=)[^>]*>/i.test(html)) failures.push(relative + ': JavaScript inline encontrado.');
  if (/<style\b/i.test(html)) failures.push(relative + ': CSS inline encontrado.');
  if (/\son[a-z]+\s*=/i.test(html)) failures.push(relative + ': manipulador inline de evento encontrado.');

  for (const match of html.matchAll(/\s(?:src|href|action)\s*=\s*["']([^"']+)["']/gi)) {
    const reference = match[1].trim();
    if (!reference || /^(?:https?:|data:|mailto:|tel:|javascript:|blob:|#|\/\/)/i.test(reference)) {
      if (/^javascript:/i.test(reference)) failures.push(relative + ': URL javascript: não permitida.');
      continue;
    }

    const target = resolveLocal(file, reference);
    if (!target) continue;
    if (!isInsideDist(target)) {
      failures.push(relative + ': referência sai da pasta publicada: ' + reference);
      continue;
    }
    if (!fs.existsSync(target) && !fs.existsSync(target + '.html')) {
      failures.push(relative + ': recurso local não encontrado: ' + reference);
    }
  }
}

function validateCss(file) {
  const css = fs.readFileSync(file, 'utf8');
  const relative = path.relative(DIST, file);

  for (const match of css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)) {
    const reference = match[2].trim();
    if (!reference || /^(?:https?:|data:|#|\/\/)/i.test(reference)) continue;
    const target = resolveLocal(file, reference);
    if (target && (!isInsideDist(target) || !fs.existsSync(target))) {
      failures.push(relative + ': recurso CSS local não encontrado: ' + reference);
    }
  }

  for (const match of css.matchAll(/@import\s+(?:url\()?['"]([^'"]+)['"]\)?/gi)) {
    const reference = match[1].trim();
    if (/^(?:https?:|data:|\/\/)/i.test(reference)) continue;
    const target = resolveLocal(file, reference);
    if (target && (!isInsideDist(target) || !fs.existsSync(target))) {
      failures.push(relative + ': import CSS local não encontrado: ' + reference);
    }
  }
}

function validateJavaScript(file) {
  try {
    new vm.Script(fs.readFileSync(file, 'utf8'), { filename: path.relative(DIST, file) });
  } catch (error) {
    failures.push(path.relative(DIST, file) + ': erro de sintaxe — ' + error.message);
  }
}

function main() {
  if (!fs.existsSync(DIST)) {
    console.error('Pasta dist/ ausente. Execute npm run build primeiro.');
    process.exitCode = 1;
    return;
  }

  const files = walk(DIST);
  const htmlFiles = files.filter(file => file.endsWith('.html'));
  const cssFiles = files.filter(file => file.endsWith('.css'));
  const jsFiles = files.filter(file => file.endsWith('.js'));

  for (const file of htmlFiles) validateHtml(file);
  for (const file of cssFiles) validateCss(file);
  for (const file of jsFiles) validateJavaScript(file);

  if (!fs.existsSync(path.join(DIST, 'favicon.ico'))) failures.push('favicon.ico ausente.');
  if (!fs.existsSync(path.join(DIST, 'favicon.png'))) failures.push('favicon.png ausente.');
  if (fs.existsSync(path.join(DIST, 'tests')) || fs.existsSync(path.join(DIST, 'tools'))) {
    failures.push('Testes ou ferramentas internas foram incluídos no build público.');
  }
  if (fs.existsSync(path.join(DIST, 'assets/js/admin/page'))) {
    failures.push('Partes internas do painel administrativo foram publicadas.');
  }
  for (const privatePath of ['apps', 'node_modules', '.env', 'package.json', 'render.yaml']) {
    if (fs.existsSync(path.join(DIST, privatePath))) failures.push('Conteúdo privado incluído no website: ' + privatePath);
  }

  if (failures.length) {
    console.error('Validação falhou com ' + failures.length + ' problema(s):');
    for (const failure of failures) console.error(' - ' + failure);
    process.exitCode = 1;
    return;
  }

  console.log('Validação do site concluída.');
  console.log('HTML: ' + htmlFiles.length + ' | CSS: ' + cssFiles.length + ' | JavaScript: ' + jsFiles.length);
  console.log('Referências locais, sintaxe, HTML sem inline handlers e conteúdo público verificados.');
}

main();
