export class ProcessError extends Error{constructor(message,status=503){super(message);this.status=status;}}
const keys=['level','inflow','outflow','scan','volume','capacity','fillRunning','drawRunning','automatic','trip','highAlarm','lowAlarm','plantOnline','plcLink','timeScale','schema'];
export function createProcessService({fetchImpl=fetch,now=Date.now}={}){
 let lastScan=null,lastAdvance=0;
 return {async read(){
  let tags;
  try{const response=await fetchImpl('http://scada-conduit:8080/api/getTagValue?ids='+encodeURIComponent(JSON.stringify(keys)),{signal:AbortSignal.timeout(2500)});if(!response.ok)throw Error();tags=await response.json();}catch{throw new ProcessError('Uploaded FUXA is unavailable.');}
  if(!Array.isArray(tags))throw new ProcessError('FUXA returned unreadable tank data.');
  const values=Object.fromEntries(tags.map(t=>[t.id,t.value])),scan=tags.find(t=>t.id==='scan');
  if(!Number.isFinite(values.level)||!Number.isFinite(values.scan)||!values.plantOnline||Number(values.plcLink)!==5)throw new ProcessError('Tank process or PLC link is unavailable. Last readings are stale.');
  if(values.scan!==lastScan){lastScan=values.scan;lastAdvance=now();}
  if(now()-lastAdvance>4000||!Number.isFinite(Number(scan?.ts))||now()-Number(scan.ts)>4000)throw new ProcessError('PLC readings stopped advancing. Last readings are stale.');
  return {connected:true,source:{kind:'uploaded',label:'Uploaded FUXA'},observedAt:new Date(now()).toISOString(),process:values};
 },async control(){throw new ProcessError('Use the native Petroleum terminal view in FUXA to control the pumps.',405);}};
}
