import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {assembleFixedEnvironment} from '../services/fixed-environment.service.mjs';
import {createProcessService} from '../../sandbox/scenarios/petroleum-tank/components/operations/process.service.mjs';

test('prepared tank package receives a separate process service on the field network and exactly one FUXA',async t=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'tank-compose-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 for(const name of ['compose.yaml','crucible.json'])await writeFile(path.join(directory,name),await readFile(new URL('../../samples/uploaded-fuxa-tank/'+name,import.meta.url)));
 const result=await assembleFixedEnvironment(directory,'compose.yaml');
 assert.equal(result.application.infrastructure,'petroleum-tank-v1');assert.equal(Object.keys(result.config.services).length,8);
 assert.deepEqual(result.config.services['tank-process'].networks,['field']);
 assert.equal(result.config.services['tank-process'].ports.length,0);
 assert.ok(!result.config.services['uploaded-application'].networks.field);
 assert.equal(result.config.services['uploaded-application'].image,'crucible-tank-fuxa:phase1-buncefield-v2');
 assert.equal(result.config.services.plc.depends_on['tank-process'].condition,'service_healthy');
});
test('native FUXA project binds real Modbus tags and pointer events, not local animation commands',async()=>{
 const p=JSON.parse(await readFile(new URL('../../sandbox/scenarios/petroleum-tank/components/fuxa/project.json',import.meta.url),'utf8'));
 assert.equal(p.devices.tank.property.address,'modbus-conduit:502');
 assert.equal(p.devices.tank.tags.level.divisor,100);
 assert.match(p.devices.tank.tags.inflow.name,/m³\/h/);
 assert.match(p.devices.tank.tags.volume.name,/m³/);
 assert.equal(p.devices.tank.tags.timeScale.address,'13');
 assert.equal(p.general.version,'5.0');
 const view=p.hmi.views[0];assert.equal(view.id,'petroleum-terminal');
 assert.equal(view.items['fill-start'].property.events[0].action,'onSetValue');
 assert.equal(view.items['fill-start'].property.events.at(-1).actoptions.variable.variableId,'fillDemand');
 assert.equal(view.items['draw-start'].property.variableId,'drawDemand');
 assert.ok(!view.svgcontent.includes('<script'));assert.ok(!view.svgcontent.includes('localhost'));
 assert.ok(view.svgcontent.includes('90%'));
 assert.ok(view.svgcontent.includes('80%'));
 assert.ok(view.svgcontent.includes('Reset tank'));assert.ok(view.svgcontent.includes('50% level, pumps OFF'));
 assert.ok(view.svgcontent.includes('Time ×360'));
});
test('tank operations page rejects stale, disconnected or missing data and has no separate control path',async()=>{
 let now=10000,scan=1,online=true,link=5;
 const process=createProcessService({now:()=>now,fetchImpl:async()=>({ok:true,json:async()=>Object.entries({level:50,scan,plantOnline:online,plcLink:link}).map(([id,value])=>({id,value,ts:now}))})});
 assert.equal((await process.read()).process.level,50);now+=4500;
 await assert.rejects(process.read(),/stale/);scan++;
 assert.equal((await process.read()).connected,true);link=0;await assert.rejects(process.read(),/unavailable/);link=5;online=false;await assert.rejects(process.read(),/unavailable/);
 await assert.rejects(process.control({fillDemand:true}),/native/);
});
