import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp,mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {createBackend} from '../backend/app.mjs';
import {runDocker} from '../backend/services/docker-client.mjs';
import JSZip from 'jszip';

const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
if(!process.argv.includes('--fuxa-only') && !process.argv.includes('--monitor-only')) {
  for(const option of ['--monitor-only','--fuxa-only']) {
    const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),option],{stdio:'inherit',windowsHide:true});
    if(child.error)throw child.error;
    if(child.status!==0)process.exit(child.status||1);
  }
  const runs=await Promise.all(['monitor','fuxa'].map(async name=>JSON.parse(await readFile(path.join(root,'docs/upload-evidence',name+'.json'),'utf8'))));
  await writeFile(path.join(root,'docs/upload-evidence/latest.json'),JSON.stringify({at:new Date().toISOString(),checks:runs.flatMap(run=>run.checks),runs},null,2));
  process.exit(0);
}
const require=createRequire(path.join(root,'frontend/package.json'));
const {_electron}=require('playwright');
const temporary=await mkdtemp(path.join(root,'.upload-audit-'));
const evidence={at:new Date().toISOString(),checks:[]};
const evidenceDir=path.join(root,'docs/upload-evidence');await mkdir(evidenceDir,{recursive:true});
let server,desktop,service,id,hostTarget;
const errors=[];
const fuxaOnly=process.argv.includes('--fuxa-only');
async function check(name,task){await task();evidence.checks.push({name,passed:true});console.log('PASS '+name);}
async function eventually(task,timeout=45000){let error;for(let elapsed=0;elapsed<timeout;elapsed+=1000){try{return await task();}catch(failure){error=failure;await delay(1000);}}throw error;}
try {
  const backend=await createBackend({sandboxRoot:path.join(temporary,'sandboxes')});service=backend.service;
  server=backend.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const url=`http://127.0.0.1:${server.address().port}`;
  async function api(route,method='GET'){
    const response=await fetch(url+'/api'+route,{method,signal:AbortSignal.timeout(180000)});
    const data=await response.json();if(!response.ok)throw new Error(JSON.stringify(data));return data;
  }
  const env={...process.env,CRUCIBLE_BACKEND_URL:url,CRUCIBLE_DATA_DIR:path.join(temporary,'desktop'),CRUCIBLE_TEST_HIDE:'1'};delete env.ELECTRON_RUN_AS_NODE;
  desktop=await _electron.launch({args:[path.join(root,'frontend')],env,timeout:45000});
  const page=await desktop.firstWindow();page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push(error.message));
  await page.getByText('Backend connected',{exact:true}).waitFor();
  if(!fuxaOnly) {
  await check('User uploads an application-only folder without topology or scenario files',async()=>{
    await desktop.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]});},path.join(root,'samples/pipeline-monitor'));
    await page.getByRole('button',{name:'Add application',exact:true}).click();
    await page.getByRole('tab',{name:'Select folder',exact:true}).click();
    await page.getByRole('button',{name:'Choose folder',exact:true}).click();
    await page.locator('#app-name').fill('Uploaded pipeline monitor');
    await page.getByRole('button',{name:'Review package',exact:true}).click();
    await page.getByRole('button',{name:'Save application',exact:true}).click();
    await page.getByRole('button',{name:'View application',exact:true}).click();
    assert.equal((await service.model.findAll()).length,0);
  });
  await check('Desktop staging enforces the fixed industrial deployment mode',async()=>{
    await page.getByRole('button',{name:'Stage package',exact:true}).click();
    await page.getByRole('button',{name:'Start sandbox',exact:true}).waitFor();
    const [record]=await service.model.findAll();id=record.id;evidence.sandboxId=id;
    assert.equal(record.deploymentMode,'fixed-industrial');
    assert.ok(!record.files.includes('topology.yaml') && !record.files.includes('scenario.yaml'));
  });
  await check('Starting the upload provisions the application inside the fixed industrial lab',async()=>{
    await page.getByRole('button',{name:'Start sandbox',exact:true}).click();
    await page.getByText('Application communication verified',{exact:true}).waitFor({timeout:180000});
    const record=await service.model.findById(id);
    assert.equal(record.requiredServices.length,4);
    assert.equal(record.application.service,'uploaded-application');
    assert.equal(record.connectionVerification.status,'application_verified');
    evidence.initialVerification=record.connectionVerification;
  });
  let containers=await service.runtime.containers(id);
  const app=containers.find(c=>c.service==='uploaded-application');
  const plc=containers.find(c=>c.service==='plc');
  const conduit=containers.find(c=>c.service==='modbus-conduit');
  const endpoint=containers.find(c=>c.service==='ingress-uploaded-application-8080');
  const applicationURL=`http://127.0.0.1:${endpoint.publishers['8080/tcp'][0].HostPort}`;
  const readApplication=async()=>{
    const response=await fetch(applicationURL+'/crucible/infrastructure',{signal:AbortSignal.timeout(5000)});
    const data=await response.json();assert.equal(response.status,200);return data;
  };
  await check('The native application viewer displays readings fetched by the uploaded application',async()=>{
    const next=desktop.waitForEvent('window');
    await page.getByRole('button',{name:'Open application',exact:true}).click();
    const target=await next;await target.waitForLoadState();
    await target.getByText('Connected to industrial infrastructure',{exact:true}).waitFor();
    const result=await readApplication();assert.equal(result.modbus.pressureKpa,5000);
    await target.screenshot({path:path.join(evidenceDir,'uploaded-application.png'),fullPage:true});
    assert.equal(await target.evaluate(()=>typeof window.crucible),'undefined');await target.close();
  });
  await check('Application containers join only their private network and the intended control zone',async()=>{
    const details=JSON.parse((await runDocker(['inspect',app.id])).stdout)[0];
    const names=Object.keys(details.NetworkSettings.Networks);
    assert.ok(names.some(name=>name.endsWith('_control')));
    assert.ok(!names.some(name=>name.endsWith('_field') || name.endsWith('_operations') || name.endsWith('_crucible-ingress')));
    assert.equal(details.Config.User,'1000:1000');assert.equal(details.HostConfig.Privileged,false);assert.equal(details.HostConfig.ReadonlyRootfs,true);assert.ok(details.Mounts.every(m=>m.Type!=='bind'));
    const plcDetails=JSON.parse((await runDocker(['inspect',plc.id])).stdout)[0];
    const fieldIP=Object.values(plcDetails.NetworkSettings.Networks)[0].IPAddress;
    await runDocker(['exec',app.id,'node','-e',`const n=require('net');const s=n.connect(502,${JSON.stringify(fieldIP)});s.setTimeout(1500);s.on('connect',()=>process.exit(1));s.on('error',()=>process.exit(0));s.on('timeout',()=>{s.destroy();process.exit(0)})`]);
  });
  await check('Uploaded application cannot reach a controlled host-side target',async()=>{
    hostTarget=http.createServer((_q,s)=>s.end('controlled test'));hostTarget.listen(0,'0.0.0.0');await new Promise(resolve=>hostTarget.once('listening',resolve));
    await runDocker(['exec',app.id,'node','-e',`fetch('http://host.docker.internal:${hostTarget.address().port}',{signal:AbortSignal.timeout(2000)}).then(()=>process.exit(1)).catch(()=>process.exit(0))`]);
    await new Promise(resolve=>hostTarget.close(resolve));hostTarget=null;
  });
  await check('A real process change is reflected in the uploaded application',async()=>{
    await runDocker(['exec',plc.id,'python','-c',"from pymodbus.client import ModbusTcpClient;c=ModbusTcpClient('127.0.0.1',port=502);assert not c.write_register(0,9000).isError();c.close()"]);
    await eventually(async()=>{const data=await readApplication();assert.equal(data.modbus.pressureKpa,9000);assert.equal(data.modbus.flowM3h,0);});
    assert.equal((await api(`/sandboxes/${id}/verify`,'POST')).status,'application_verified');
  });
  await check('A network-only success is not reported as application integration',async()=>{
    const record=await service.model.findById(id);
    await service.model.updateMetadata(id,{application:{...record.application,verificationPath:'/missing-verification'}});
    const result=await api(`/sandboxes/${id}/verify`,'POST');assert.equal(result.status,'network_verified');assert.equal(result.application.status,'unconfirmed');
    await service.model.updateMetadata(id,{application:record.application});
  });
  await check('Losing the PLC connection makes the application fail and verification report failure',async()=>{
    await runDocker(['stop',conduit.id]);
    assert.equal((await fetch(applicationURL+'/health')).status,503);
    const verification=await api(`/sandboxes/${id}/verify`,'POST');assert.equal(verification.status,'failed');assert.equal(verification.network.modbus.ok,false);evidence.disconnectedPLC=verification;
    assert.equal((await api(`/sandboxes/${id}/runtime`)).runtimeStatus,'degraded');
    await runDocker(['start',conduit.id]);
    await eventually(async()=>assert.equal((await api(`/sandboxes/${id}/verify`,'POST')).status,'application_verified'),60000);
  });
  await check('The generic application runs without SCADA and reports application loss accurately',async()=>{
    assert.ok(!containers.some(c=>c.service==='fuxa'||c.service==='operations'));
    await runDocker(['stop',app.id]);
    const response=await fetch(url+`/api/sandboxes/${id}/verify`,{method:'POST'});assert.equal(response.status,409);
    assert.equal((await response.json()).code,'APPLICATION_NOT_RUNNING');
    await runDocker(['start',app.id]);
    await eventually(async()=>assert.equal((await api(`/sandboxes/${id}/verify`,'POST')).status,'application_verified'),60000);
  });
  await check('The desktop can rerun and display infrastructure verification',async()=>{
    await page.getByRole('button',{name:'Check status',exact:true}).click();
    await page.getByRole('button',{name:'Verify infrastructure connection',exact:true}).click();
    await page.getByText('Application communication verified',{exact:true}).waitFor();
    await page.screenshot({path:path.join(evidenceDir,'desktop-verification.png'),fullPage:true});
  });
  await check('Reset recreates the fixed lab and reconnects the uploaded application at baseline',async()=>{
    const result=await api(`/sandboxes/${id}/reset`,'POST');assert.equal(result.runtimeStatus,'running');assert.equal(result.connectionVerification.status,'application_verified');
    assert.equal(result.connectionVerification.network.modbus.readings.pressureKpa,5000);
  });
  await check('Deleting the sandbox removes application and infrastructure but preserves the local upload',async()=>{
    await page.getByRole('button',{name:'Check status',exact:true}).click();
    await page.getByRole('button',{name:'Remove sandbox',exact:true}).click();
    await page.evaluate(()=>document.querySelector('[data-action="refresh"]').click());
    await delay(800);
    await page.getByRole('button',{name:'Yes, remove',exact:true}).click();
    await page.locator('#toast').filter({hasText:'Staged sandbox removed.'}).waitFor({timeout:180000});
    assert.deepEqual(await service.runtime.containers(id),[]);
    assert.equal((await page.evaluate(()=>window.crucible.applications.list())).length,1);id=null;
  });
  }
  if(fuxaOnly) {
  await check('A ZIP upload deploys actual FUXA as the application under test',async()=>{
    const fixture=path.join(root,'samples/uploaded-fuxa');const zip=new JSZip();
    for(const file of await readdir(fixture))zip.file(file,await readFile(path.join(fixture,file)));
    const archive=path.join(temporary,'uploaded-fuxa.zip');await writeFile(archive,await zip.generateAsync({type:'nodebuffer'}));
    await desktop.evaluate(({dialog},filename)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[filename]});},archive);
    await page.getByRole('button',{name:/^Applications/}).click();
    await page.getByRole('button',{name:'Add application',exact:true}).click();
    await page.getByRole('button',{name:'Browse files',exact:true}).click();
    await page.getByRole('button',{name:'Review package',exact:true}).waitFor({state:'visible'});
    await eventually(async()=>assert.equal(await page.getByRole('button',{name:'Review package',exact:true}).isEnabled(),true));
    await page.locator('#app-name').fill('Uploaded FUXA');
    await page.getByRole('button',{name:'Review package',exact:true}).click();
    await page.getByRole('button',{name:'Save application',exact:true}).click();
    await page.getByRole('button',{name:'View application',exact:true}).click();
    await page.getByRole('button',{name:'Stage package',exact:true}).click();
    await page.getByRole('button',{name:'Start sandbox',exact:true}).waitFor();
    const record=(await service.model.findAll()).find(record=>record.name==='Uploaded FUXA');id=record.id;evidence.uploadedFuxaId=id;
    await page.getByRole('button',{name:'Start sandbox',exact:true}).click();
    await page.getByText('Application communication verified',{exact:true}).waitFor({timeout:180000});
    const result=(await service.model.findById(id)).connectionVerification;
    assert.equal(result.application.response.adapter,'fuxa');assert.equal(result.status,'application_verified');
    evidence.uploadedFuxa=result;
  });
  let dashboard, uploaded, plc, conduit;
  const openDashboard=async()=>{
    const next=desktop.waitForEvent('window');
    await page.getByRole('button',{name:'Open process dashboard',exact:true}).click();
    dashboard=await next;dashboard.setDefaultTimeout(20000);dashboard.on('pageerror',error=>errors.push(error.message));
    await dashboard.getByText('Live connection',{exact:true}).waitFor({timeout:60000});
  };
  const pressure=async value=>{
    await dashboard.locator('#pressure-input').fill(String(value));
    await dashboard.getByRole('button',{name:'Apply pressure',exact:true}).click();
    await dashboard.getByText('Confirmed by controller readback.',{exact:false}).waitFor({timeout:20000});
  };
  await check('The single process dashboard reads the uploaded FUXA across the operations conduit',async()=>{
    const live=await service.runtime.containers(id);
    plc=live.find(c=>c.service==='plc');uploaded=live.find(c=>c.service==='uploaded-application');conduit=live.find(c=>c.service==='modbus-conduit');
    assert.equal(live.length,7);assert.ok(!live.some(c=>c.service==='fuxa'||c.service==='ingress-fuxa-1881'));
    assert.equal((await service.model.findById(id)).requiredServices.length,7);
    const record=await service.model.findById(id);assert.equal(record.application.dashboardSource,'uploaded');
    await openDashboard();assert.equal(await dashboard.locator('#source').textContent(),'Uploaded FUXA');
    assert.equal(await dashboard.locator('#pressure').textContent(),'5,000');assert.equal(await dashboard.locator('#flow').textContent(),'600');
    assert.equal(await dashboard.evaluate(()=>typeof window.crucible),'undefined');
  });
  await check('Dashboard pressure commands pass through uploaded FUXA and cause a real PLC trip',async()=>{
    await pressure(9000);
    await eventually(async()=>{assert.equal(await dashboard.locator('#valve').textContent(),'Closed');assert.equal(await dashboard.locator('#flow').textContent(),'0');assert.equal(await dashboard.locator('#alarm').textContent(),'Active');});
    const proof=await runDocker(['exec',plc.id,'python','-c',"import json;from pymodbus.client import ModbusTcpClient;c=ModbusTcpClient('127.0.0.1',port=502);print(json.dumps({'pressure':c.read_holding_registers(0,count=1).registers[0],'flow':c.read_holding_registers(1,count=1).registers[0],'valve':c.read_coils(1,count=1).bits[0],'alarm':c.read_coils(2,count=1).bits[0]}));c.close()"]);
    evidence.dashboardTrip=JSON.parse(proof.stdout);assert.deepEqual(evidence.dashboardTrip,{pressure:9000,flow:0,valve:false,alarm:true});
    await dashboard.screenshot({path:path.join(evidenceDir,'dashboard-trip.png'),fullPage:true});
  });
  await check('Only the uploaded FUXA supplies SCADA and verification has no reference dependency',async()=>{
    await pressure(5000);
    const result=await api(`/sandboxes/${id}/verify`,'POST');
    assert.equal(result.status,'application_verified');assert.equal(result.source.service,'uploaded-application');
    assert.equal(result.network.scada.service,'uploaded-application');
    assert.equal(await dashboard.locator('#source').textContent(),'Uploaded FUXA');
  });
  await check('Pump off and on produce controller-calculated valve and flow changes',async()=>{
    await dashboard.getByRole('button',{name:'Turn pump off',exact:true}).click();
    await eventually(async()=>{assert.equal(await dashboard.locator('#pump-state').textContent(),'Requested off');assert.equal(await dashboard.locator('#flow').textContent(),'0');assert.equal(await dashboard.locator('#valve').textContent(),'Closed');assert.equal(await dashboard.locator('#alarm').textContent(),'Clear');});
    await dashboard.getByRole('button',{name:'Turn pump on',exact:true}).click();
    await eventually(async()=>{assert.equal(await dashboard.locator('#pump-state').textContent(),'Requested on');assert.equal(await dashboard.locator('#flow').textContent(),'600');assert.equal(await dashboard.locator('#valve').textContent(),'Open');});
  });
  await check('Invalid inputs and arbitrary tag writes are rejected before reaching FUXA',async()=>{
    const result=await dashboard.evaluate(async()=>{
      const requests=[{pressureKpa:-1},{pressureKpa:20001},{pressureKpa:1.5},{pumpDemand:'off'},{tripKpa:1}];
      return Promise.all(requests.map(async body=>(await fetch('/api/controls',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).status));
    });assert.deepEqual(result,[400,400,400,400,400]);
    assert.equal(await dashboard.locator('#pressure').textContent(),'5,000');
  });
  await check('PLC communication loss marks values stale, disables controls and recovers',async()=>{
    await runDocker(['stop',conduit.id]);
    await dashboard.getByText('Connection lost',{exact:true}).waitFor({timeout:30000});
    assert.equal(await dashboard.getByRole('button',{name:'Apply pressure',exact:true}).isDisabled(),true);
    assert.equal(await dashboard.locator('#pressure').textContent(),'5,000');
    assert.match(await dashboard.locator('#connection-error').textContent(),/last-known/);
    await dashboard.screenshot({path:path.join(evidenceDir,'dashboard-disconnected.png'),fullPage:true});
    await runDocker(['start',conduit.id]);await dashboard.getByText('Live connection',{exact:true}).waitFor({timeout:60000});
  });
  await check('Loss of the only FUXA is detected while the PLC remains available',async()=>{
    await runDocker(['stop',uploaded.id]);await dashboard.getByText('Connection lost',{exact:true}).waitFor({timeout:30000});
    const live=await service.runtime.containers(id);assert.equal(live.find(c=>c.service==='plc').state,'running');
    const failed=await fetch(url+`/api/sandboxes/${id}/verify`,{method:'POST'});assert.equal(failed.status,409);assert.equal((await failed.json()).code,'APPLICATION_NOT_RUNNING');
    await runDocker(['exec',plc.id,'python','-c',"from pymodbus.client import ModbusTcpClient;c=ModbusTcpClient('127.0.0.1',port=502);assert not c.read_holding_registers(0,count=4).isError();c.close()"]);evidence.onlyFuxaFailure={applicationState:'stopped',verificationCode:'APPLICATION_NOT_RUNNING',independentPlcRead:true};
    await runDocker(['start',uploaded.id]);await dashboard.getByText('Live connection',{exact:true}).waitFor({timeout:60000});
  });
  await check('The dashboard retains operations-zone isolation while controls use the permitted path',async()=>{
    const live=await service.runtime.containers(id);const ops=live.find(c=>c.service==='operations');
    const details=JSON.parse((await runDocker(['inspect',ops.id])).stdout)[0];
    assert.ok(Object.keys(details.NetworkSettings.Networks).every(name=>name.endsWith('_operations')));
    const plcInfo=JSON.parse((await runDocker(['inspect',plc.id])).stdout)[0];
    const fieldIP=Object.values(plcInfo.NetworkSettings.Networks)[0].IPAddress;
    await runDocker(['exec',ops.id,'node','-e',`const s=require('net').connect(502,${JSON.stringify(fieldIP)});s.setTimeout(1500);s.on('connect',()=>process.exit(1));s.on('error',()=>process.exit(0));s.on('timeout',()=>{s.destroy();process.exit(0)});`]);
  });
  await check('Desktop reset restores pressure, pump and dashboard connection to the uploaded FUXA',async()=>{
    await pressure(9000);await dashboard.close();
    await page.getByRole('button',{name:'Check status',exact:true}).click();
    await page.getByText('Maintenance',{exact:true}).click();
    await page.evaluate(()=>{window.confirm=()=>true;});
    await page.getByRole('button',{name:'Reset to baseline',exact:true}).click();
    await page.locator('#toast').filter({hasText:'Sandbox restored to baseline.'}).waitFor({timeout:180000});
    await eventually(async()=>{const record=await service.model.findById(id);assert.equal(record.connectionVerification?.status,'application_verified');assert.equal(record.connectionVerification.network.modbus.readings.pressureKpa,5000);},180000);
    await page.getByRole('button',{name:'Open process dashboard',exact:true}).waitFor({timeout:180000});
    await openDashboard();
    assert.equal(await dashboard.locator('#pressure').textContent(),'5,000');assert.equal(await dashboard.locator('#pump-state').textContent(),'Requested on');assert.equal(await dashboard.locator('#alarm').textContent(),'Clear');assert.equal(await dashboard.locator('#source').textContent(),'Uploaded FUXA');
    await dashboard.screenshot({path:path.join(evidenceDir,'process-dashboard.png'),fullPage:true});
    await dashboard.setViewportSize({width:800,height:850});assert.equal(await dashboard.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await dashboard.screenshot({path:path.join(evidenceDir,'dashboard-compact.png'),fullPage:true});await dashboard.close();
    assert.equal((await api(`/sandboxes/${id}/verify`,'POST')).status,'application_verified');
    await api(`/sandboxes/${id}`,'DELETE');id=null;
  });
  }
  assert.deepEqual(errors,[]);
} catch(error) {
  evidence.error=error.stack;process.exitCode=1;console.error(error);
  if(id && service)try{evidence.failureLogs=await service.runtime.logs(id);}catch(failure){evidence.logError=failure.message;}
} finally {
  if(id && service)try{await service.remove(id);}catch(error){evidence.cleanupError=error.message;}
  if(desktop)await desktop.close();
  if(server)await new Promise(resolve=>server.close(resolve));
  if(hostTarget)await new Promise(resolve=>hostTarget.close(resolve));
  const evidenceFile=path.join(evidenceDir,fuxaOnly?'fuxa.json':'monitor.json');
  await writeFile(evidenceFile,JSON.stringify(evidence,null,2));
  console.log('Upload acceptance evidence: '+evidenceFile);
}
