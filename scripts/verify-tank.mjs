import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp,mkdir,writeFile,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {createBackend} from '../backend/app.mjs';
import {evaluateDiscovery} from '../backend/services/discovery-accuracy.mjs';
import {runDocker} from '../backend/services/docker-client.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const config=JSON.parse(await readFile(path.join(root,'sandbox/scenarios/petroleum-tank/components/plc/tank-config.json'),'utf8'));
const receipt=config.inlet_rate_l_s*3.6,transfer=config.outlet_rate_l_s*3.6;
const {_electron}=createRequire(path.join(root,'frontend/package.json'))('playwright');
const temporary=await mkdtemp(path.join(root,'.tank-audit-'));
const evidenceDir=path.join(root,'docs/tank-evidence/recovery-v4');await mkdir(evidenceDir,{recursive:true});
const evidence={at:new Date().toISOString(),checks:[],numericalRevision:config.numerical_revision,parameters:config,commands:'All operator commands in these checks are real pointer clicks on native FUXA SVG controls.'};
let desktop,server,service,id,fuxa;
async function check(name,fn){console.log('STEP '+name);await fn();evidence.checks.push({name,passed:true});console.log('PASS '+name);}
async function eventually(fn,timeout=30000){let error;for(let elapsed=0;elapsed<timeout;elapsed+=500){try{return await fn();}catch(e){error=e;await delay(500);}}throw error;}
try{
 const backend=await createBackend({sandboxRoot:path.join(temporary,'sandboxes')});service=backend.service;server=backend.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 const env={...process.env,CRUCIBLE_DATA_DIR:path.join(temporary,'desktop'),CRUCIBLE_BACKEND_URL:base,CRUCIBLE_TEST_HIDE:'1'};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await _electron.launch({args:[path.join(root,'frontend')],env,timeout:45000});const page=await desktop.firstWindow();page.setDefaultTimeout(30000);
 await check('Native CRUCIBLE stages and starts the petroleum FUXA application in eight owned services',async()=>{
  await page.getByText('Backend connected',{exact:true}).waitFor();await page.getByRole('button',{name:/^Sandboxes/}).click();await page.getByRole('button',{name:'Add FUXA demo',exact:true}).click();await page.getByRole('button',{name:'Start sandbox',exact:true}).waitFor();
  id=(await service.model.findAll())[0].id;evidence.sandboxId=id;
  await page.getByRole('button',{name:'Start sandbox',exact:true}).click();await page.getByText('Application communication verified',{exact:true}).waitFor({timeout:180000});
  const live=await service.runtime.status(id);assert.equal(live.runtimeStatus,'running');assert.equal(live.containers.length,8);assert.equal((await service.model.findById(id)).application.infrastructure,'petroleum-tank-v1');
 });
 const live=await service.runtime.status(id);const bindings=live.containers.find(c=>c.service==='ingress-uploaded-application-1881').publishers;
 const port=Object.values(bindings).flat().find(p=>p.HostIp==='127.0.0.1').HostPort;const url='http://127.0.0.1:'+port;evidence.fuxaUrl=url;
 const keys=['lowAlarm','level','inflow','outflow','scan','volume','capacity','schema','timeScale','designMaxFlow','fillDemand','drawDemand','fillRunning','drawRunning','automatic','trip','highAlarm','plantOnline','plcLink'];
 async function tags(){const r=await fetch(url+'/api/getTagValue?ids='+encodeURIComponent(JSON.stringify(keys)));assert.equal(r.status,200);return Object.fromEntries((await r.json()).map(t=>[t.id,['lowAlarm','fillDemand','drawDemand','fillRunning','drawRunning','automatic','trip','highAlarm','plantOnline'].includes(t.id)?t.value===true||t.value===1:t.value]));}
 async function click(control){await fuxa.locator('#'+control).click();}
 await check('Native FUXA renders bound tank graphics, actual readings and its Modbus connection indicator',async()=>{
  const window=desktop.waitForEvent('window');await desktop.evaluate(async({BrowserWindow},target)=>{const w=new BrowserWindow({show:false,width:1440,height:1080,webPreferences:{nodeIntegration:false,contextIsolation:true}});await w.loadURL(target);},url+'/home');fuxa=await window;fuxa.setDefaultTimeout(30000);
  await fuxa.addInitScript(()=>{window.__tankToneStarts=0;const start=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...args){window.__tankToneStarts++;return start.apply(this,args);};});
  fuxa.on('pageerror',e=>(evidence.uiErrors||=[]).push(e.message));await fuxa.reload();await fuxa.locator('#tank-level').waitFor();
  await eventually(async()=>{const t=await tags();assert.equal(t.level,50);assert.equal(t.plcLink,5);assert.equal(t.plantOnline,true);assert.ok((await fuxa.locator('#level-value').textContent()).includes('50'));});
  await fuxa.screenshot({path:path.join(evidenceDir,'fuxa-initial.png'),fullPage:true});
 });
 await check('Published capacity, physical flow conversion and explicit time scale agree across process, Modbus and FUXA',async()=>{
  const plant=(await service.runtime.containers(id)).find(c=>c.service==='tank-process');
  const result=await runDocker(['exec',plant.id,'python','-c',"import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:9001/state').read().decode())"]);
  const model=JSON.parse(result.stdout),t=await tags();
  assert.equal(model.capacity_l,6000000);assert.equal(model.volume_l,3000000);
  assert.equal(model.simulation_time_scale,360);assert.equal(model.numerical_revision,config.numerical_revision);
  assert.equal(t.capacity,6000);assert.equal(t.volume,3000);assert.equal(t.schema,3);assert.equal(t.timeScale,360);assert.equal(t.designMaxFlow,890);
  assert.ok((await fuxa.locator('body').textContent()).includes('Time ×360'));
  evidence.numericalContract={model,fuxa:t};
 });
 await check('FUXA receipt pump command reaches PLC and separate process; live level and native tank fill rise',async()=>{
  const before=await tags();await click('fill-start');await eventually(async()=>{const t=await tags();assert.equal(t.fillRunning,true);assert.equal(t.inflow,receipt);assert.ok(t.level>before.level+2);evidence.receipt=t;});
  const height=await fuxa.locator('#B-GXP_tank').getAttribute('height');assert.ok(Number(height)>135);await click('fill-stop');await eventually(async()=>assert.equal((await tags()).inflow,0));
 });
 await check('FUXA transfer pump command produces outlet flow and a falling inventory',async()=>{
  const before=await tags();await click('draw-start');await eventually(async()=>{const t=await tags();assert.equal(t.outflow,transfer);assert.equal(t.drawRunning,true);assert.ok(t.level<before.level-2);evidence.transfer=t;});await click('draw-stop');await eventually(async()=>assert.equal((await tags()).outflow,0));
 });
 await check('Low outlet cutoff permits operator receipt recovery without trapping the tank',async()=>{
  await click('auto-start');await click('draw-start');
  await eventually(async()=>{const t=await tags();assert.equal(t.automatic,false);assert.ok(t.level<=30.6);assert.equal(t.outflow,0);assert.equal(t.lowAlarm,true);evidence.lowCutoff=t;},60000);
  await click('draw-stop');await click('fill-start');await eventually(async()=>{const t=await tags();assert.equal(t.fillRunning,true);assert.ok(t.level>32);});await click('fill-stop');
 });
 await check('Automatic inventory control switches from receipt to transfer at the configured upper setpoint',async()=>{
  await click('auto-start');await eventually(async()=>{const t=await tags();assert.equal(t.automatic,true);assert.equal(t.inflow,0);assert.equal(t.outflow,transfer);assert.ok(t.level>=69&&t.level<=71);evidence.automatic=t;},60000);
  await click('auto-stop');await eventually(async()=>{const t=await tags();assert.equal(t.inflow,0);assert.equal(t.outflow,0);});
 });
 await check('Native FUXA high alarm at 80 percent produces an enabled audible signal before the 90 percent trip',async()=>{
  await fuxa.locator('#crucible-tank-alarm button').click();
  await click('fill-start');await eventually(async()=>{const t=await tags();assert.equal(t.highAlarm,true);assert.equal(t.trip,false);assert.equal(t.inflow,receipt);assert.ok(t.level>=80&&t.level<90);evidence.warning=t;},60000);
  await eventually(async()=>{assert.equal(await fuxa.locator('#crucible-tank-alarm').getAttribute('data-alarm'),'high');assert.equal(await fuxa.locator('#crucible-tank-alarm button').getAttribute('data-sound-state'),'enabled');assert.ok(await fuxa.evaluate(()=>window.__tankToneStarts>0));});
  await fuxa.screenshot({path:path.join(evidenceDir,'fuxa-warning-sound.png'),fullPage:true});
 });
 await check('High trip clears during draining; receipt recovers at 60 percent and at the low cutoff without a manual unlatch',async()=>{
  await click('fill-start');await eventually(async()=>{const t=await tags();assert.equal(t.highAlarm,true);assert.equal(t.trip,true);assert.equal(t.fillDemand,false);assert.equal(t.inflow,0);assert.ok(t.level>=90&&t.level<91);evidence.trip=t;},60000);
  await fuxa.screenshot({path:path.join(evidenceDir,'fuxa-trip.png'),fullPage:true});
  await click('draw-start');await eventually(async()=>{const t=await tags();assert.ok(t.level<=61);assert.equal(t.trip,false);assert.equal(t.highAlarm,false);assert.equal(t.outflow,transfer);evidence.clearedAt60=t;},45000);
  await eventually(async()=>assert.equal(await fuxa.locator('#crucible-tank-alarm').getAttribute('data-alarm'),'clear'));
  await click('draw-stop');const at60=await tags();await click('fill-start');await eventually(async()=>{const t=await tags();assert.equal(t.inflow,receipt);assert.ok(t.level>at60.level+1);});await click('fill-stop');
  await click('draw-start');await eventually(async()=>{const t=await tags();assert.ok(t.level<=30);assert.equal(t.trip,false);assert.equal(t.outflow,0);assert.equal(t.drawDemand,false);evidence.recoveredLow=t;},45000);
  await click('fill-start');await eventually(async()=>{const t=await tags();assert.equal(t.inflow,receipt);assert.ok(t.level>31);});
 });
 await check('One native reset click restores 50 percent, manual mode, stopped requests, defaults and silent cleared alarms',async()=>{
  await click('draw-start');await click('auto-start');await click('trip-reset');
  await eventually(async()=>{const t=await tags();assert.equal(t.level,50);for(const k of ['fillDemand','drawDemand','automatic','trip','highAlarm','lowAlarm'])assert.equal(t[k],false,k);assert.equal(t.inflow,0);assert.equal(t.outflow,0);evidence.operatorReset=t;});
  await eventually(async()=>assert.equal(await fuxa.locator('#crucible-tank-alarm').getAttribute('data-alarm'),'clear'));
  const tones=await fuxa.evaluate(()=>window.__tankToneStarts);await delay(3000);assert.equal(await fuxa.evaluate(()=>window.__tankToneStarts),tones);
  await fuxa.screenshot({path:path.join(evidenceDir,'fuxa-operator-reset.png'),fullPage:true});
 });
 await check('A broken Modbus conduit changes the native FUXA status to offline/stale and recovery restores live scans',async()=>{
  const conduit=(await service.runtime.containers(id)).find(c=>c.service==='modbus-conduit');await runDocker(['stop',conduit.id]);
  await eventually(async()=>{const t=await tags();assert.ok(t.plcLink===0||t.plcLink===3);});
  await eventually(async()=>assert.equal(await fuxa.locator('#link-lamp circle').getAttribute('fill'),'#dc2626'));
  await fuxa.screenshot({path:path.join(evidenceDir,'fuxa-disconnected.png'),fullPage:true});
  await runDocker(['start',conduit.id]);await eventually(async()=>assert.equal((await tags()).plcLink,5),30000);assert.equal((await service.runtime.verify(id)).status,'application_verified');
 });
 await check('Controller failure de-energizes the model through its actuator watchdog',async()=>{
  const controller=(await service.runtime.containers(id)).find(c=>c.service==='plc');const plant=(await service.runtime.containers(id)).find(c=>c.service==='tank-process');
  await click('fill-start');await eventually(async()=>assert.equal((await tags()).inflow,receipt));await runDocker(['stop',controller.id]);await delay(4200);
  const result=await runDocker(['exec',plant.id,'python','-c',"import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:9001/state').read().decode())"]);const stopped=JSON.parse(result.stdout);assert.equal(stopped.inlet_l_s,0);assert.equal(stopped.inlet_open,false);evidence.watchdog=stopped;
  await runDocker(['start',controller.id]);await eventually(async()=>{const t=await tags();assert.equal(t.plcLink,5);assert.equal(t.inflow,0);},30000);
 });
 await check('Process-link failure is distinct from a healthy Modbus link and recovery clears held commands',async()=>{
  const plant=(await service.runtime.containers(id)).find(c=>c.service==='tank-process');await runDocker(['stop',plant.id]);
  await eventually(async()=>{const t=await tags();assert.equal(t.plantOnline,false);assert.equal(t.plcLink,5);});await eventually(async()=>assert.equal(await fuxa.locator('#plant-lamp circle').getAttribute('fill'),'#dc2626'));
  await runDocker(['start',plant.id]);await eventually(async()=>{const t=await tags();assert.equal(t.plantOnline,true);assert.equal(t.fillDemand,false);assert.equal(t.drawDemand,false);assert.equal(t.level,50);});
 });
 await check('Discovery inventories the separate Level-0 process without granting FUXA a direct process path',async()=>{
  await eventually(async()=>assert.equal((await service.runtime.status(id)).runtimeStatus,'running'),45000);
  const deployed=await service.runtime.containers(id);const inspected=JSON.parse((await runDocker(['inspect',...deployed.map(c=>c.id)])).stdout);assert.ok(inspected.every(c=>c.Config.User==='1000:1000'&&c.HostConfig.ReadonlyRootfs&&!c.HostConfig.Privileged&&c.HostConfig.CapDrop.includes('ALL')&&c.Mounts.every(m=>m.Type!=='bind')));const processContainer=inspected.find(c=>c.Config.Labels['com.docker.compose.service']==='tank-process');assert.ok(Object.values(processContainer.NetworkSettings.Ports).every(v=>v===null));
  const d=await service.discovery.run(id);evidence.discovery={summary:d.summary,warnings:d.warnings,errors:d.errors};assert.equal(d.status,'complete');assert.equal(d.assets.length,8);assert.ok(d.assets.find(a=>a.id==='tank-process').endpoints.some(e=>e.port===9001&&e.protocol.name==='HTTP'));
  const denied=d.observations.filter(o=>o.originId==='uploaded-application'&&o.assetId==='tank-process'&&o.port===9001);assert.ok(denied.length);assert.ok(denied.every(o=>o.state!=='open'));const truth=JSON.parse(await readFile(path.join(root,'scripts/fixtures/petroleum-tank-truth.json'),'utf8'));const accuracy=evaluateDiscovery(d,truth);assert.equal(accuracy.passed,true,JSON.stringify(accuracy));evidence.discovery={summary:d.summary,deniedProcessChecks:denied,accuracy};
 });
 await check('Reset restores the documented 50 percent inventory, stopped pumps, native FUXA view and verified communication',async()=>{
  await service.runtime.reset(id);const current=await service.runtime.status(id);const binding=Object.values(current.containers.find(c=>c.service==='ingress-uploaded-application-1881').publishers).flat().find(p=>p.HostIp==='127.0.0.1');
  const fresh='http://127.0.0.1:'+binding.HostPort;await fuxa.goto(fresh+'/home');await fuxa.locator('#tank-level').waitFor();
  const response=await fetch(fresh+'/api/getTagValue?ids='+encodeURIComponent(JSON.stringify(['level','inflow','outflow','trip'])));const state=Object.fromEntries((await response.json()).map(t=>[t.id,t.value]));assert.equal(state.level,50);assert.equal(state.inflow,0);assert.equal(state.outflow,0);assert.ok(state.trip===false||state.trip===0);
  assert.equal((await service.runtime.verify(id)).status,'application_verified');
 });
}catch(error){evidence.error=error.stack;process.exitCode=1;console.error(error);if(fuxa)try{await fuxa.screenshot({path:path.join(evidenceDir,'failure.png'),fullPage:true});}catch{}if(id&&service)try{evidence.logs=await service.runtime.logs(id);}catch{}}
finally{
 if(desktop)await desktop.close();if(id&&service)try{await service.remove(id);}catch(error){evidence.cleanupError=error.message;process.exitCode=1;}
 if(server)await new Promise(r=>server.close(r));await writeFile(path.join(evidenceDir,'latest.json'),JSON.stringify(evidence,null,2));console.log('Tank evidence: '+path.join(evidenceDir,'latest.json'));
}
