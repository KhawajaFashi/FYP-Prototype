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
  await assert.rejects(restarted.save({name:'demo',environment:'web',filename:'demo2.zip',archiveBytes}),/already saved/);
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

test('concurrent saves and renamed copies of the same files cannot create duplicate applications', async t => {
  const store = new ApplicationStore(await temporary(t));
  const archiveBytes = await zip({'compose.yaml': 'services: {}', 'app/index.html': 'Original'});
  const results = await Promise.allSettled([
    store.save({name: 'First', environment: 'web', archiveBytes}),
    store.save({name: 'first', environment: 'web', archiveBytes}),
    store.save({name: 'Different name', environment: 'web', archiveBytes})
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal((await store.list()).length, 1);
  assert.match(results[1].reason.message, /already saved/);
  assert.match(results[2].reason.message, /already saved/);
});

test('packages saved before fingerprints were introduced still reject a renamed duplicate', async t => {
  const directory = await temporary(t), store = new ApplicationStore(directory);
  const archiveBytes = await zip({'compose.yaml': 'services: {}'});
  const saved = await store.save({name: 'Legacy', environment: 'web', archiveBytes});
  delete saved.fingerprint;
  await writeFile(path.join(directory, saved.id, 'metadata.json'), JSON.stringify(saved));
  await assert.rejects(new ApplicationStore(directory).save({name: 'Renamed', environment: 'web', archiveBytes}), /already saved as "Legacy"/);
  assert.equal((await store.list()).length, 1);
});

test('valid packages with many long Unicode filenames remain readable after saving', async t => {
  const directory = await temporary(t), store = new ApplicationStore(directory);
  const files = {'compose.yaml': 'services: {}'};
  const prefix = Array.from({length: 6}, () => '测试'.repeat(35)).join('/') + '/';
  for (let i = 0; i < 2400; i++) files[prefix + i + '.txt'] = '';
  const saved = await store.save({name: 'Large file index', environment: 'web', archiveBytes: await zip(files)});
  const metadata = await readFile(path.join(directory, saved.id, 'metadata.json'));
  assert.ok(metadata.length > 2 * 1024 * 1024);
  assert.equal((await new ApplicationStore(directory).list())[0].entries.length, 2401);
});
