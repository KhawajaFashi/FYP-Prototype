import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises';
import { ApplicationStore } from '../electron/services/application-store.mjs';
import { readSelectedFolder } from '../electron/services/file-intake.mjs';
import JSZip from 'jszip';

async function zip(files) { const archive = new JSZip(); for (const [name, text] of Object.entries(files)) archive.file(name, text); return archive.generateAsync({type:'nodebuffer'}); }
async function temporary(t) {
  const root=await mkdtemp(path.resolve('tests/.store-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return root;
}

test('Node storage preserves archive bytes, survives a fresh store instance, and removes only its record',async t=>{
  const directory=await temporary(t);
  const archiveBytes=await zip({'compose.yaml':'services:\n  web:\n    image: nginx:alpine\n','app/index.html':'<h1>Hello</h1>'});
  const store=new ApplicationStore(directory);
  const saved=await store.save({name:' Demo ',environment:'web',filename:'demo.zip',archiveBytes,entries:[{path:'forged.yaml'}]});
  assert.equal(saved.name,'Demo');assert.deepEqual(saved.entries.map(entry=>entry.path),['compose.yaml','app/index.html']);
  assert.deepEqual(await readFile(await store.archivePath(saved.id)),archiveBytes);
  const restarted=new ApplicationStore(directory);
  assert.equal((await restarted.list())[0].id,saved.id);
  await restarted.remove(saved.id);
  assert.deepEqual(await restarted.list(),[]);
});
test('invalid identifiers cannot read or delete outside the application library',async t=>{
  const store=new ApplicationStore(await temporary(t));
  assert.throws(()=>store.location('../outside'),/identifier/);
  await assert.rejects(store.archivePath('../outside'),/identifier/);
  await assert.rejects(store.remove('../outside'),/identifier/);
});
test('required manifests and sensitive file review are independently checked in Node',async t=>{
  const store=new ApplicationStore(await temporary(t));
  for(const [files,environment,pattern] of [
    [{'Dockerfile':'FROM alpine'},'web',/Required package files/],
    [{'compose.yaml':' '},'web',/readable configuration/],
    [{'compose.yaml':'services: {}'},'ics',/Required package files/],
    [{'compose.yaml':'services: {}','.env':'TOKEN=test'},'web',/sensitive-file/]
  ]) await assert.rejects(store.save({name:'Demo',environment,archiveBytes:await zip(files)}),pattern);
  await assert.rejects(store.save({name:'Demo',environment:'web',archiveBytes:Buffer.from('invalid')}),/valid, unencrypted ZIP/);
  const saved=await store.save({name:'Demo',environment:'web',archiveBytes:await zip({'compose.yaml':'services: {}','.env':'TOKEN=test'}),acknowledgedSecrets:true});
  assert.equal(saved.entries.length,2);
});
test('native folder importer preserves relative paths and content',async t=>{
  const root=await temporary(t);await mkdir(path.join(root,'app'));
  await writeFile(path.join(root,'compose.yaml'),'services: {}');await writeFile(path.join(root,'app/main.py'),'print("hello")');
  const result=await readSelectedFolder(root);
  const file=result.files.find(file=>file.path.endsWith('/app/main.py'));
  assert.equal(Buffer.from(file.bytes).toString(),'print("hello")');
  assert.equal(result.files.length,2);
});
