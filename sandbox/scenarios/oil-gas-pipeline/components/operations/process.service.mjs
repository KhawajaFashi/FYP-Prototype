import {setTimeout as delay} from 'node:timers/promises';

export const TAGS=['pressure','flow','scan','valve','pump','alarm','trip'];
export class ProcessError extends Error {
  constructor(message,status=503){super(message);this.status=status;}
}
export function validateControl(body){
  if(!body || typeof body!=='object' || Array.isArray(body) || Object.keys(body).length!==1)throw new ProcessError('Choose exactly one pressure or pump control.',400);
  if(Object.hasOwn(body,'pressureKpa') && Number.isInteger(body.pressureKpa) && body.pressureKpa>=0 && body.pressureKpa<=20000)return {id:'pressure',value:body.pressureKpa};
  if(Object.hasOwn(body,'pumpDemand') && typeof body.pumpDemand==='boolean')return {id:'pump',value:body.pumpDemand};
  throw new ProcessError('Pressure must be a whole number from 0 to 20,000 kPa; pump demand must be on or off.',400);
}
const bit=value=>value===true || value===1 ? true : value===false || value===0 ? false : null;
export function createProcessService({fetchImpl=fetch,now=Date.now,wait=delay,source='uploaded',service=process.env.SCADA_SERVICE || 'uploaded-application'}={}){
  const upstream='http://scada-conduit:8080';
  let lastScan=null,lastAdvance=0,queue=Promise.resolve();
  async function read(){
    let tags;
    try{
      const response=await fetchImpl(upstream+'/api/getTagValue?ids='+encodeURIComponent(JSON.stringify(TAGS)),{signal:AbortSignal.timeout(2500)});
      if(!response.ok)throw new Error('SCADA request failed');
      tags=await response.json();
    }catch{throw new ProcessError('Cannot reach the selected FUXA. Check its service and connection.');}
    if(!Array.isArray(tags))throw new ProcessError('FUXA returned unreadable process data.');
    const values=Object.fromEntries(tags.map(tag=>[tag.id,tag.value]));
    if(!['pressure','flow','scan','trip'].every(key=>Number.isFinite(values[key])) || ['pump','valve','alarm'].some(key=>bit(values[key])===null))throw new ProcessError('FUXA process tags are missing. Use the configured pipeline project.');
    const time=now();
    if(values.scan!==lastScan){lastScan=values.scan;lastAdvance=time;}
    const scanTag=tags.find(tag=>tag.id==='scan');
    const timestamp=Number(scanTag.ts);
    if(time-lastAdvance>4500 || !Number.isFinite(timestamp) || timestamp<time-5000 || timestamp>time+10000)throw new ProcessError('PLC readings stopped updating. Values are stale; check the controller connection.');
    return {connected:true,source:{kind:source,service,label:'Uploaded FUXA'},observedAt:new Date(time).toISOString(),process:{pressureKpa:values.pressure,flowM3h:values.flow,scan:values.scan,tripKpa:values.trip,pumpDemand:bit(values.pump),valveOpen:bit(values.valve),highPressureAlarm:bit(values.alarm)}};
  }
  async function apply(body){
    const tag=validateControl(body);
    const before=await read();
    try{
      const response=await fetchImpl(upstream+'/api/setTagValue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tags:[tag]}),signal:AbortSignal.timeout(4000)});
      if(!response.ok)throw new Error('Write rejected');
    }catch{throw new ProcessError('FUXA could not confirm the command. Check the readings before retrying.');}
    // A successful HTTP write alone is insufficient: confirm a fresh PLC scan
    // and the actual input as read back through the selected FUXA.
    for(let attempt=0;attempt<14;attempt++){
      await wait(500);
      try{
        const snapshot=await read();const value=tag.id==='pressure'?snapshot.process.pressureKpa:snapshot.process.pumpDemand;
        if(value===tag.value && snapshot.process.scan!==before.process.scan)return {...snapshot,command:{confirmed:true,input:tag.id,value:tag.value}};
      }catch{ /* Retry briefly while FUXA polls the controller. */ }
    }
    throw new ProcessError('The command was sent but fresh PLC readback was not confirmed. Check current readings before retrying.');
  }
  return {read,control(body){validateControl(body);const task=queue.then(()=>apply(body));queue=task.catch(()=>{});return task;}};
}
