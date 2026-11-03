import {writeFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
export const ZEEK_IMAGE='zeek/zeek@sha256:3e411089767bdcb3c5e6c07c1326d8bbad95a7a5515c7fc345ca48373ca66366';
const offlineScript=`import sys,subprocess,resource,time,json,pathlib,os
os.chdir('/tmp')
pathlib.Path('normal.pcap').write_bytes(sys.stdin.buffer.read(1048577))
start=time.monotonic()
subprocess.run(['zeek','-C','-r','normal.pcap','LogAscii::use_json=T'],check=True,stdout=sys.stderr)
elapsed=time.monotonic()-start
for name in ['conn.log','modbus.log']:
 p=pathlib.Path(name)
 if p.exists():
  if p.stat().st_size>1048576: raise RuntimeError('Log limit exceeded')
  print(p.read_text())
r=resource.getrusage(resource.RUSAGE_CHILDREN)
print(json.dumps({'zeekResourceUsage':{'cpuSeconds':r.ru_utime+r.ru_stime,'wallSeconds':elapsed,'averageOneCoreCpuPercent':100*(r.ru_utime+r.ru_stime)/elapsed,'peakRssMiB':r.ru_maxrss/1024}}))`;
export function normalizeZeek(text,inventory){
 const rows=text.split('\n').filter(x=>x.startsWith('{')).map(x=>JSON.parse(x));
 const assetsFor=ip=>inventory.assets.filter(a=>a.interfaces.some(i=>i.ipv4===ip));
 return rows.flatMap(r=>{const a=assetsFor(r['id.orig_h']),b=assetsFor(r['id.resp_h']);if(a.length!==1||b.length!==1||!Number.isInteger(r['id.resp_p']))return [];
 if(!r.func&&(!(r.orig_pkts>0&&r.resp_pkts>0)||['S0','REJ','RSTOS0','RSTRH','SH','SHR'].includes(r.conn_state)))return [];return [{source:a[0].id,target:b[0].id,address:r['id.resp_h'],port:r['id.resp_p'],uid:String(r.uid).slice(0,100),timestamp:r.ts,kind:r.func?'modbus':'connection',function:r.func||null,service:r.service||null,state:r.conn_state||null}];}).slice(0,2000);
}
export async function measuredDocker(docker,name,args,options,samples){let done=false;let failure;const promise=docker(args,options).catch(e=>{failure=e;}).finally(()=>done=true);while(!done){try{const r=await docker(['stats','--no-stream','--format','{{json .}}',name],{timeout:10000});samples.push(...r.stdout.trim().split('\n').filter(Boolean).map(JSON.parse));}catch{}if(!done)await delay(250);}const value=await promise;if(failure)throw failure;return value;}
export async function collectPassive({id,runId,inventory,plan,docker,directory}){
 const startedAt=new Date().toISOString(),samples=[],captures=[],errors=[];
 const baseline=await docker(['stats','--no-stream','--format','{{json .}}',...inventory.assets.filter(a=>a.state==='running').map(a=>a.runtimeId)]).catch(()=>({stdout:''}));
 const measured=(name,args,options)=>measuredDocker(docker,name,args,options,samples);
 const jobs=plan.jobs.filter(j=>j.fullMatrix).slice(0,3);
 for(const job of jobs){const name=`crucible_capture_${runId.replaceAll('-','')}_${captures.length}`;
  try{
   const output=await measured(name,['run','--rm','--pull','never','--name',name,'--label',`io.crucible.discovery=${id}`,'--label',`io.crucible.discovery.run=${runId}`,'--network',`container:${job.containerId}`,'--read-only','--cap-drop','ALL','--cap-add','NET_RAW','--security-opt','no-new-privileges','--memory','96m','--cpus','0.25','--pids-limit','32','--tmpfs','/tmp:rw,noexec,nosuid,size=8m','crucible-capture:v1'],{timeout:25000});
   const captured=JSON.parse(output.stdout),pcap=Buffer.from(captured.pcap,'base64');if(pcap.length>1048576)throw Error('Capture size exceeded');
   const file=`${runId}-${job.originId}.pcap`;await writeFile(directory+'/'+file,pcap,{flag:'wx'});
   captures.push({origin:job.originId,file,bytes:pcap.length,statistics:captured.captureStatistics,pcap});
  }catch(e){errors.push({origin:job.originId,message:'Normal-traffic capture incomplete'});}
  finally{try{const [c]=JSON.parse((await docker(['inspect',name])).stdout);if(c.Config.Labels['io.crucible.discovery.run']===runId)await docker(['rm','-f',name]);}catch{}}
 }
 const captureEndedAt=new Date().toISOString(),observations=[];
 for(const c of captures){const name=`crucible_zeek_${runId.replaceAll('-','')}_${c.origin}`;
  try{const result=await measured(name,['run','--rm','-i','--pull','never','--name',name,'--label',`io.crucible.discovery=${id}`,'--label',`io.crucible.discovery.run=${runId}`,'--network','none','--user','1000:1000','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','512m','--cpus','1','--pids-limit','64','--tmpfs','/tmp:rw,noexec,nosuid,size=32m,mode=1777','--entrypoint','python3',ZEEK_IMAGE,'-c',offlineScript],{input:c.pcap,timeout:30000});c.zeekResourceUsage=result.stdout.split('\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l)).find(r=>r.zeekResourceUsage)?.zeekResourceUsage;observations.push(...normalizeZeek(result.stdout,inventory).map(r=>({...r,captureOrigin:c.origin})));}
  catch{errors.push({origin:c.origin,message:'Zeek analysis incomplete'});}
  finally{delete c.pcap;try{const [v]=JSON.parse((await docker(['inspect',name])).stdout);if(v.Config.Labels['io.crucible.discovery.run']===runId)await docker(['rm','-f',name]);}catch{}}
 }
 return {engine:'Zeek',version:'9.0.2',startedAt,captureEndedAt,analysisEndedAt:new Date().toISOString(),separation:'All captures close before active discovery starts; ordinary health checks remain part of baseline traffic.',snaplen:256,maxPacketsPerOrigin:2000,captures,observations,errors,resources:{baseline:baseline.stdout,samples,meaning:'Docker stats samples, not a guaranteed peak; capture/analysis measured separately from the application. CPU is Docker percent, memory includes container accounting.'}};
}




