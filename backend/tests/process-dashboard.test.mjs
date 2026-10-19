import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createProcessService,validateControl} from '../../sandbox/scenarios/oil-gas-pipeline/components/operations/process.service.mjs';
import {createOperationsServer} from '../../sandbox/scenarios/oil-gas-pipeline/components/operations/server.mjs';
function fixture(){
 let time=100000,scan=1,pressure=5000,pump=true,advances=true,writeWorks=true,requests=[];
 return {
   setTime(value){time=value;},setAdvances(value){advances=value;},setWriteWorks(value){writeWorks=value;},requests,
   options:{now:()=>time,wait:async()=>{time+=500;if(advances)scan++;},source:'uploaded',service:'uploaded-application',fetchImpl:async(url,options)=>{
     requests.push({url,options});
     if(options?.method==='POST'){
       if(writeWorks){const tag=JSON.parse(options.body).tags[0];if(tag.id==='pressure')pressure=tag.value;else pump=tag.value;}
       return new Response(null,{status:200});
     }
     return Response.json(Object.entries({pressure,flow:pump&&pressure<8000?600:0,scan,trip:8000,pump,valve:pump&&pressure<8000,alarm:pressure>=8000}).map(([id,value])=>({id,value,ts:time})));
   }}
 };
}
test('simulation controls permit only bounded pressure and explicit pump demand',()=>{
 assert.deepEqual(validateControl({pressureKpa:9000}),{id:'pressure',value:9000});
 assert.deepEqual(validateControl({pumpDemand:false}),{id:'pump',value:false});
 for(const input of [{pressureKpa:-1},{pressureKpa:20001},{pressureKpa:1.5},{pressureKpa:'9000'},{pumpDemand:'off'},{pumpDemand:true,pressureKpa:5000},{id:'trip',value:1},{url:'http://host'},null])assert.throws(()=>validateControl(input),error=>error.status===400);
});
test('dashboard writes through the selected FUXA and confirms process readback',async()=>{
 const f=fixture();const service=createProcessService(f.options);
 const high=await service.control({pressureKpa:9000});assert.equal(high.command.confirmed,true);assert.equal(high.process.highPressureAlarm,true);assert.equal(high.process.flowM3h,0);assert.equal(high.source.kind,'uploaded');
 const normal=await service.control({pressureKpa:5000});assert.equal(normal.process.valveOpen,true);
 const stopped=await service.control({pumpDemand:false});assert.equal(stopped.process.valveOpen,false);assert.equal(stopped.process.flowM3h,0);
 assert.ok(f.requests.filter(r=>r.options?.method==='POST').every(r=>r.url==='http://scada-conduit:8080/api/setTagValue'));
});
test('cached readings are rejected even when FUXA returns HTTP 200 and fresh timestamps',async()=>{
 const f=fixture();const service=createProcessService(f.options);await service.read();f.setTime(106000);
 await assert.rejects(service.read(),/stale/);
});
test('write HTTP 200 cannot masquerade as confirmed controller action',async()=>{
 const f=fixture();f.setWriteWorks(false);const service=createProcessService(f.options);
 await assert.rejects(service.control({pressureKpa:9000}),/not confirmed/);
});
test('SCADA failures and malformed tags do not become valid zero readings',async()=>{
 await assert.rejects(createProcessService({fetchImpl:async()=>{throw Error('connection');}}).read(),/Cannot reach/);
 await assert.rejects(createProcessService({fetchImpl:async()=>Response.json([])}).read(),/tags are missing/);
});
test('HTTP controls reject cross-origin, arbitrary fields and non-JSON requests',async t=>{
 const f=fixture();const server=createOperationsServer({processService:createProcessService(f.options)}).listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const post=(body,headers={})=>fetch(base+'/api/controls',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 assert.equal((await post({pressureKpa:9000},{Origin:'https://unrelated.example'})).status,403);
 assert.equal((await post({pumpDemand:true},{'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await post({tripKpa:1})).status,400);
 assert.equal((await post({pressureKpa:9000},{'Content-Type':'text/plain'})).status,415);
 const ok=await post({pumpDemand:false});assert.equal(ok.status,200);assert.equal((await ok.json()).process.pumpDemand,false);
 assert.equal((await fetch(base+'/styles.css')).status,200);
});
