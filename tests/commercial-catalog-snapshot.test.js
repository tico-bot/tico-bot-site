'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const snapshotFile = path.join(root, 'apps/website/assets/data/commercial-plans.json');
const snapshot = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));

test('snapshot comercial contém apenas dados públicos e a versão de contrato esperada', () => {
  assert.deepEqual(Object.keys(snapshot), [
    'schemaVersion', 'currency', 'privateFree', 'plans', 'transfer', 'payment',
  ]);
  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.currency, 'BRL');
  assert.equal(snapshot.privateFree, true);
  assert.deepEqual(snapshot.payment, { confirmation: 'manual' });
  assert.deepEqual(snapshot.transfer, { amountCents: 199 });
  assert.deepEqual(snapshot.plans.map(plan => plan.id), ['basic', 'support', 'community']);
  assert.deepEqual(snapshot.plans.map(plan => plan.amountCents), [499, 699, 1190]);
  assert.deepEqual(snapshot.plans.map(plan => plan.originalAmountCents), [null, null, 1990]);
  for (const plan of snapshot.plans) {
    assert.deepEqual(Object.keys(plan), [
      'id', 'label', 'amountCents', 'originalAmountCents', 'maxGroups',
      'benefitDescriptions', 'benefitKeys', 'recommended', 'campaignLabel', 'inheritsPlan', 'packages',
    ]);
    assert.ok(plan.label);
    assert.ok(plan.benefitDescriptions.every(item => typeof item === 'string' && item.trim()));
    assert.deepEqual(plan.packages.map(item => item.months), [1, 2, 3, 6, 12]);
    assert.equal(plan.packages[0].amountCents, plan.amountCents);
    for (const item of plan.packages) {
      assert.deepEqual(Object.keys(item), ['months', 'amountCents', 'discountPercent', 'discountAmountCents']);
      assert.ok(Number.isSafeInteger(item.amountCents) && item.amountCents > 0);
      assert.equal(item.discountAmountCents, item.months * plan.amountCents - item.amountCents);
    }
  }
  assert.doesNotMatch(JSON.stringify(snapshot), /(?:ownerJid|inviteCode|PIX_KEY|@s\.whatsapp\.net|@g\.us|pixKey|adminKey|secret|orderKinds)/iu);
});

test('snapshot corresponde ao exportador do Bot quando os dois checkouts são adjacentes', t => {
  const script = path.resolve(root, '../../Bots/Tico-Bot/src/scripts/export-commercial-plans.cjs');
  if (!fs.existsSync(script)) {
    t.diagnostic('Build independente: o snapshot público versionado é a fonte offline.');
    return;
  }
  const original = execFileSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(fs.readFileSync(snapshotFile, 'utf8').replace(/\r\n/g, '\n'), original);
});
