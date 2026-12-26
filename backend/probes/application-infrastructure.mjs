import net from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';

const settings = JSON.parse(process.env.CRUCIBLE_PROBE_SETTINGS);
const tank=settings.verificationAdapter==='fuxa-tank';
/* COMMAND_BASELINE_HELPERS */
async function readCommandCoils(){
 return new Promise((resolve,reject)=>{
  const socket=net.connect({host:'modbus-conduit',port:502});let buffer=Buffer.alloc(0);
  const fail=error=>{socket.destroy();reject(error);};socket.setTimeout(3500,()=>fail(Error('Command-coil read timed out.')));socket.on('error',fail);
  socket.on('connect',()=>socket.write(Buffer.from([0x43,0x53,0,0,0,6,1,1,0,0,0,17])));
  socket.on('data',chunk=>{buffer=Buffer.concat([buffer,chunk]);if(buffer.length>260)return fail(Error('Command-coil response exceeds bound.'));if(buffer.length<7||buffer.length<buffer.readUInt16BE(4)+6)return;socket.destroy();try{resolve(decodeCommandCoils(buffer));}catch(error){reject(error);}});
  socket.on('end',()=>{if(buffer.length<12)fail(Error('Incomplete command-coil response.'));});
 });
}
async function readModbus() {
  return new Promise((resolve,reject) => {
    const socket = net.connect({host:'modbus-conduit',port:502});
    let buffer = Buffer.alloc(0);
    const fail = error => {socket.destroy();reject(error);};
    socket.setTimeout(3500, () => fail(new Error('PLC response timed out.')));
    socket.on('error', fail);
    socket.on('connect', () => socket.write(Buffer.from([0x43,0x52,0,0,0,6,1,3,0,0,0,tank?14:4])));
    socket.on('data', chunk => {
      buffer = Buffer.concat([buffer,chunk]);
      if (buffer.length > 260) return fail(new Error('Invalid Modbus response length.'));
      if (buffer.length < 7 || buffer.length < buffer.readUInt16BE(4)+6) return;
      socket.destroy();
      const bytes=tank?28:8;
      if (buffer.readUInt16BE(0)!==0x4352 || buffer.readUInt16BE(2)!==0 || buffer[6]!==1 || buffer[7]!==3 || buffer[8]!==bytes || buffer.length!==bytes+9) return reject(new Error('The PLC rejected the register read.'));
      const schema=tank?buffer.readUInt16BE(31):null;
      resolve(tank?{levelPct:buffer.readUInt16BE(9)/100,inflow:buffer.readUInt16BE(11),outflow:buffer.readUInt16BE(13),flowUnit:schema===3?'m³/h':'L/s',scan:buffer.readUInt16BE(15),capacity:buffer.readUInt16BE(27),schema,timeScale:buffer.readUInt16BE(33)}:{pressureKpa:buffer.readUInt16BE(9),flowM3h:buffer.readUInt16BE(11),tripKpa:buffer.readUInt16BE(13),scan:buffer.readUInt16BE(15)});
    });
    socket.on('end', () => {if (buffer.length < (tank?37:17)) fail(new Error('PLC connection closed before a complete response.'));});
  });
}
async function requestJSON(url) {
  const response = await fetch(url,{signal:AbortSignal.timeout(4000)});
  const chunks=[];let size=0;
  for await (const chunk of response.body) {
    size+=chunk.length;if(size>65536) throw new Error('Verification response exceeds 64 KB.');chunks.push(chunk);
  }
  const text=Buffer.concat(chunks).toString('utf8');
  if(!response.ok) throw new Error(`HTTP ${response.status}: ${text.slice(0,150)}`);
  return JSON.parse(text);
}
// A healthy FUXA can need more than one PLC polling cycle at startup. Allow
// bounded settling time while still requiring an advancing controller scan.
async function readFreshTags(endpoint) {
  const map=tags=>Object.fromEntries(tags.map(tag=>[tag.id,tag.value]));
  const first=map(await requestJSON(endpoint));
  const deadline=Date.now()+6500;
  while(Date.now()<deadline) {
    await delay(750);
    const readings=map(await requestJSON(endpoint));
    if(!(tank?Number.isFinite(readings.level)&&Number.isFinite(readings.inflow):Number.isFinite(readings.pressure)&&Number.isFinite(readings.flow))||!Number.isFinite(readings.scan)) throw new Error('SCADA has no usable process readings.');
    if(readings.scan!==first.scan)return readings;
  }
  throw new Error('SCADA process readings are stale: the PLC scan counter did not advance.');
}
const result={checkedAt:new Date().toISOString(),source:{service:settings.service,adapter:settings.verificationAdapter},network:{},application:{status:'not_configured'}};
try {result.network.modbus={ok:true,readings:await readModbus()};}
catch(error) {result.network.modbus={ok:false,error:error.message};}
if(settings.port) {
  try {
    const base=`http://${settings.service}:${settings.port}`;
    let body;
    if(settings.verificationAdapter.startsWith('fuxa')) {
      const baselineStart=tank?new Date().toISOString():null;let beforeCommands=null;
      if(tank)try{beforeCommands=await readCommandCoils();}catch(error){result.commandBaseline={status:'unavailable',reason:error.message};}
      const endpoint=base+'/api/getTagValue?ids='+encodeURIComponent(JSON.stringify(tank?['level','inflow','outflow','scan','plantOnline','capacity','schema','fillDemand','drawDemand','automatic']:['pressure','flow','scan']));
      const tags=await readFreshTags(endpoint);
      result.network.scada={ok:true,service:settings.service,readings:tags};
      if(tank){
        if(beforeCommands)try{const afterCommands=await readCommandCoils();result.commandBaseline=qualifyCommandBaseline(beforeCommands,afterCommands,tags,{startedAt:baselineStart,endedAt:new Date().toISOString()});}catch(error){result.commandBaseline={status:'unavailable',reason:error.message};}
        const after=await readModbus();
        const before=result.network.modbus.readings;
        const consistent=result.network.modbus.ok&&(tags.plantOnline===true||tags.plantOnline===1)&&tags.schema===before.schema&&tags.schema===after.schema&&tags.capacity===after.capacity&&Number.isFinite(tags.scan)&&tags.level>=Math.min(before.levelPct,after.levelPct)-.05&&tags.level<=Math.max(before.levelPct,after.levelPct)+.05;
        result.application={status:consistent?'confirmed':'unconfirmed',response:{connected:consistent,adapter:'fuxa-tank',tank:tags}};
        result.networkPassed=result.network.modbus.ok&&result.network.scada.ok;
        result.status=consistent?'application_verified':result.networkPassed?'network_verified':'failed';
        console.log(JSON.stringify(result));process.exit(0);
      }
      const consistent=result.network.modbus.ok && Number.isFinite(tags.scan)
        && tags.pressure===result.network.modbus.readings.pressureKpa && tags.flow===result.network.modbus.readings.flowM3h;
      body={connected:consistent,modbus:{pressureKpa:tags.pressure,flowM3h:tags.flow},scada:{pressureKpa:tags.pressure},adapter:'fuxa',scan:tags.scan};
    } else body=await requestJSON(base+settings.verificationPath);
    const consistent=body.connected===true && result.network.modbus.ok
      && body.modbus?.pressureKpa===result.network.modbus.readings.pressureKpa
      && body.modbus?.flowM3h===result.network.modbus.readings.flowM3h;
    result.application={status:consistent?'confirmed':'unconfirmed',response:body};
  } catch(error) {if(settings.verificationAdapter.startsWith('fuxa'))result.network.scada={ok:false,service:settings.service,error:error.message};result.application={status:'unconfirmed',error:error.message};}
}
result.networkPassed=result.network.modbus.ok && (!settings.verificationAdapter.startsWith('fuxa') || result.network.scada?.ok===true);
result.status=!result.networkPassed?'failed':result.application.status==='confirmed'?'application_verified':'network_verified';
console.log(JSON.stringify(result));
process.exit(0);
