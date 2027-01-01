'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('os três modos de comunicado estão alinhados entre interface, API e modelo', () => {
  const html = read('apps/website/admin.html');
  const frontend = read('apps/website/assets/js/admin/page/07-panel-part.js');
  const api = read('apps/api/src/routes/api.js');
  const model = read('apps/api/src/models/MessageBroadcast.js');

  const expected = [
    ['seguro', 5, 5000],
    ['equilibrado', 2.5, 2500],
    ['rapido', 1, 1000],
  ];

  for (const [mode, seconds, milliseconds] of expected) {
    assert.match(html, new RegExp('data-send-mode="' + mode + '"'));
    assert.match(frontend, new RegExp(mode + ": \\{ label:"));
    assert.ok(frontend.includes('seconds: ' + seconds));
    assert.ok(api.includes(mode + ': ' + milliseconds));
    assert.ok(model.includes("'" + mode + "'"));
  }

  assert.match(frontend, /const sendingMode = broadcastSendingMode/);
  assert.match(frontend, /const API_MENSAGENS = window\.TICO_MEDIA_API_BASE \|\| window\.TICO_SITE_API_BASE \|\| API;/);
  assert.match(frontend, /\/admin\/messages\/broadcasts\/preview/);
  assert.match(frontend, /textContent = data\.preview/);
  assert.equal((frontend.match(/fetch\(API_MENSAGENS \+ '\/admin\/messages\/broadcasts/g) || []).length, 3);
  assert.doesNotMatch(frontend, /fetch\(API \+ '\/admin\/messages\/broadcasts/);
  assert.match(api, /if \(!Object\.hasOwn\(BROADCAST_INTERVALS_MS, sendingMode\)\)/);
  assert.match(api, /sendingMode: job\.sendingMode \|\| 'seguro'/);
});


test('anexo opcional tem prévia única, limite de imagem e envio exclusivamente pela ponte de imagem', () => {
  const html = read('apps/website/admin.html');
  const frontend = read('apps/website/assets/js/admin/page/07-panel-part.js');
  const api = read('apps/api/src/routes/api.js');
  const model = read('apps/api/src/models/MessageBroadcast.js');
  assert.match(html, /id="broadcast-image-input"/);
  assert.match(html, /id="broadcast-preview-image"[\s\S]*id="broadcast-preview-text"/);
  assert.match(frontend, /BROADCAST_IMAGE_MAX_BYTES = 640 \* 1024/);
  assert.match(frontend, /imageBase64:|\{ imageBase64 \}/);
  assert.match(api, /botBridge\.sendImageMessage\(\{ \.\.\.payload, imageBase64: job\.imageBase64 \}\)/);
  assert.match(api, /job\.imageBase64 = null/);
  assert.match(model, /imageBase64: \{[^}]*select: false/);
});
