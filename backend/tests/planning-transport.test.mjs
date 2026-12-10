import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {once} from 'node:events';import {requestWithDeadline} from '../../shared/http-request.mjs';import {PlanningClient} from '../services/planning-client.mjs';
test('planning transport waits for delayed JSON headers and preserves the caller deadline',async t=>{const server=http.createServer((req,res)=>{setTimeout(()=>{if(!res.destroyed){res.setHeader('Content-Type','application/json');res.end('{"ok":true}');}},120);});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));const url='http://127.0.0.1:'+server.address().port;assert.equal(new PlanningClient({url}).fetch,requestWithDeadline);const response=await requestWithDeadline(url,{signal:AbortSignal.timeout(2000)});assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});await assert.rejects(requestWithDeadline(url,{signal:AbortSignal.timeout(20)}),e=>e.name==='AbortError');});

 test('analysis may opt into a bounded larger response without increasing the default plan limit',async t=>{
 const payload=JSON.stringify({graph:'x'.repeat(2*1024*1024+1024)}),server=http.createServer((_req,res)=>{res.setHeader('Content-Type','application/json');res.end(payload);});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));const url='http://127.0.0.1:'+server.address().port;
 await assert.rejects(requestWithDeadline(url,{signal:AbortSignal.timeout(5000)}),/size limit/);
 const response=await requestWithDeadline(url,{maxResponseBytes:16*1024*1024,signal:AbortSignal.timeout(5000)});assert.equal((await response.json()).graph.length,2*1024*1024+1024);
 });
 test('transport rejects unbounded or invalid caller response limits before connecting',async()=>{
 for(const maxResponseBytes of [Infinity,NaN,0,-1,16*1024*1024+1,'large'])await assert.rejects(requestWithDeadline('http://127.0.0.1:1',{maxResponseBytes}),/bounded response limit/);
 });
