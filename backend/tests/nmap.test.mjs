import test from 'node:test';
import assert from 'node:assert/strict';
import {nmapArguments,parseNmap} from '../probes/nmap-engine.mjs';
const xml=body=>`<?xml version="1.0"?><!DOCTYPE nmaprun><nmaprun scanner="nmap" version="7.99"><host><address addr="172.20.0.2" addrtype="ipv4"/><ports>${body}</ports></host><runstats><finished exit="success"/></runstats></nmaprun>`;
test('Nmap arguments are bounded private TCP connect targets without scripts or version payloads',()=>{
 const args=nmapArguments('172.20.0.2',[8080,502,502]);assert.ok(args.includes('-sT'));assert.ok(args.includes('--unprivileged'));assert.equal(args.at(-1),'172.20.0.2');assert.equal(args[args.indexOf('-p')+1],'502,8080');
 for(const flag of ['-sV','-O','-A','--script'])assert.ok(!args.includes(flag));
 for(const address of ['127.0.0.1','8.8.8.8','172.32.0.1','172.20.0.2;id','::1'])assert.throws(()=>nmapArguments(address,[502]));
 for(const ports of [[0],[65536],['502'],[]])assert.throws(()=>nmapArguments('172.20.0.2',ports));
});
test('Nmap XML preserves open, closed and filtered outcomes without calling a port number an OT protocol',()=>{
 const result=parseNmap(xml('<port protocol="tcp" portid="502"><state state="open"/></port><port protocol="tcp" portid="8080"><state state="filtered"/></port>'),'172.20.0.2',[502,8080]);
 assert.equal(result.version,'7.99');assert.equal(result.states.get(502).state,'open');assert.equal(result.states.get(8080).state,'unreachable');assert.equal(result.states.get(8080).nmapState,'filtered');assert.ok(!result.states.get(502).protocol);
});
test('compressed closed results are accepted only when they account for all missing scoped ports',()=>{
 assert.equal(parseNmap(xml('<extraports state="closed" count="2"/>'),'172.20.0.2',[502,8080]).states.size,2);
 assert.equal(parseNmap(xml('<extraports state="closed" count="1"/>'),'172.20.0.2',[502,8080]).states.size,0);
});
test('foreign, duplicate, failed, entity and out-of-scope scan output is rejected',()=>{
 assert.throws(()=>parseNmap(xml('<port protocol="tcp" portid="22"><state state="open"/></port>'),'172.20.0.2',[502]));
 assert.throws(()=>parseNmap(xml('').replace('172.20.0.2','172.20.0.3'),'172.20.0.2',[502]));
 assert.throws(()=>parseNmap(xml('').replace('exit="success"','exit="error"'),'172.20.0.2',[502]));
 assert.throws(()=>parseNmap('<!ENTITY bad SYSTEM "file:///etc/passwd">'+xml(''),'172.20.0.2',[502]));
 const port='<port protocol="tcp" portid="502"><state state="open"/></port>';assert.throws(()=>parseNmap(xml(port+port),'172.20.0.2',[502]));
});
