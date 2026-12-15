import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Script } from 'node:vm';

const root='app/src/main/', assets=root+'assets/', skill='skills/wortheft-book/';
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r\n','\n');
for(const row of JSON.parse(read('asset-lock.json'))) {
  const file=root+row.path;
  if(file.endsWith('.js')) new Script(read(file),{filename:file});
}

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'book-test-'));
try {
  function run(expected,...args) {
    const p=spawnSync(process.execPath,[skill+'scripts/book.mjs',...args],{encoding:'utf8'});
    assert.equal(p.status,expected,p.stderr+p.stdout);
  }
  const src=path.join(dir,'source.json'),out=path.join(dir,'test.pack.json'),bad=path.join(dir,'invalid.json');
  const save=(file,data)=>fs.writeFileSync(file,JSON.stringify(data));
  const terms={source:'test fixture',license:'test only'};
  const img='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  fs.writeFileSync(path.join(dir,'pixel.png'),Buffer.from(img,'base64'));
  fs.copyFileSync(assets+'effects/hint.wav',path.join(dir,'signal.wav'));
  const draft={packId:'test.a',title:'test',...terms,words:[{externalId:'test.1',word:'Test',meaning:'QA',level:'自选',phrase:'QA',example:'QA',audioId:'signal',imageId:'pixel',imageAlt:'pixel'}],
    resources:[{id:'signal',file:'signal.wav',...terms},{id:'pixel',file:'pixel.png',...terms}]};
  save(src,draft);
  run(0,'build',src,out);
  run(0,'check',out);
  const valid=JSON.parse(read(out));
  assert.equal(valid.words[0].audioId,'signal');
  assert.equal(valid.resources.length,2);
  run(1,'check',out,out);
  run(1,'build',src,out);
  for(const change of [
    p=>p.resources[0].bytes++,
    p=>p.words[0].exampleAudioId='pixel',
    p=>delete p.words[0].license,
    p=>p.words.push(p.words[0]),
    p=>p.resources[0].sha256='0'.repeat(64),
    p=>p.words[0].audioId='pixel',
    p=>p.words[0].audioId='missing',
    p=>delete p.words[0].imageAlt,
    p=>p.words[0].level='unknown'
  ]) {
    const pack=JSON.parse(read(out));change(pack);save(bad,pack);run(1,'check',bad);
  }
  const copy=JSON.parse(read(out));copy.packId='test.b';save(bad,copy);
  run(1,'check',out,bad);
  draft.resources[0].file='../signal.wav';save(src,draft);
  run(1,'build',src,path.join(dir,'unexpected.json'));
  console.log('PASS · assets / validator / PNG / WAV / invalid packs / cross-pack IDs');
} finally {fs.rmSync(dir,{recursive:true,force:true})}
