import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeZeek} from '../services/passive-discovery.mjs';
const inventory={assets:[{id:'app',interfaces:[{ipv4:'172.20.0.2'}]},{id:'plc',interfaces:[{ipv4:'172.20.0.3'}]}]};
const row={'id.orig_h':'172.20.0.2','id.resp_h':'172.20.0.3','id.resp_p':502,ts:1,uid:'abc',orig_pkts:3,resp_pkts:3,conn_state:'SF'};
test('Zeek connection and Modbus evidence maps only to unambiguous owned assets',()=>{
 assert.equal(normalizeZeek(JSON.stringify(row),inventory)[0].target,'plc');assert.equal(normalizeZeek(JSON.stringify({...row,func:'READ_HOLDING_REGISTERS'}),inventory)[0].kind,'modbus');
 assert.deepEqual(normalizeZeek(JSON.stringify({...row,'id.resp_h':'8.8.8.8'}),inventory),[]);
 assert.deepEqual(normalizeZeek(JSON.stringify({...row,conn_state:'S0',resp_pkts:0}),inventory),[]);
});
test('Zeek exported evidence excludes payloads and unknown addresses',()=>{
 const out=normalizeZeek(JSON.stringify({...row,password:'never-export',body:'private'}),inventory);assert.ok(!JSON.stringify(out).includes('never-export'));assert.ok(!JSON.stringify(out).includes('private'));
 assert.deepEqual(normalizeZeek(JSON.stringify(row),{assets:[...inventory.assets,inventory.assets[0]]}),[]);
});
