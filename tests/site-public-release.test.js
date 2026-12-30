'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
test('public release excludes experimental Tico Criaturas without modifying local preview',()=>{
 const preview=path.join(root,'dist','criaturas.html');
 const before=fs.existsSync(preview)?fs.readFileSync(preview):null;
 const result=spawnSync(process.execPath,[path.join(root,'tools','build-site.cjs'),'--check-public-release'],{cwd:root,encoding:'utf8'});
 assert.equal(result.status,0,result.stdout+'\n'+result.stderr);
 assert.match(result.stdout,/rotas em pr.via exclu.das/i);
 if(before)assert.deepEqual(fs.readFileSync(preview),before);
 else assert.equal(fs.existsSync(preview),false);
 const workflow=fs.readFileSync(path.join(root,'.github','workflows','pages.yml'),'utf8');
 assert.ok(workflow.indexOf('npm run build:release')<workflow.indexOf('actions/upload-pages-artifact'));
 const vercel=JSON.parse(fs.readFileSync(path.join(root,'vercel.json'),'utf8'));assert.equal(vercel.buildCommand,'npm run build:release');
});
