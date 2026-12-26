export function decodeCommandCoils(buffer){
 if(!Buffer.isBuffer(buffer)||buffer.length!==12||buffer.readUInt16BE(0)!==0x4353||buffer.readUInt16BE(2)!==0||buffer.readUInt16BE(4)!==6||buffer[6]!==1||buffer[7]!==1||buffer[8]!==3)throw Error('Invalid command-coil response identity, length or function.');
 const bit=index=>!!(buffer[9+Math.floor(index/8)]&(1<<(index%8)));
 return {fillDemand:bit(0),drawDemand:bit(1),automatic:bit(2),fillRunning:bit(8),drawRunning:bit(9),highAlarm:bit(12),trip:bit(13),lowAlarm:bit(14),plantOnline:bit(15),invalidSettings:bit(16)};
}
export function qualifyCommandBaseline(before,after,tags,window){
 const boolean=v=>v===true||v===1?true:v===false||v===0?false:null;
 const commands=['fillDemand','drawDemand','automatic'];
 const stable=commands.every(k=>before[k]===after[k]);
 const independentAgreement=commands.every(k=>boolean(tags[k])!==null&&boolean(tags[k])===after[k]);
 return {schemaVersion:1,status:stable&&independentAgreement?'observed_stable':'inconclusive',window,
  observer:'CRUCIBLE verification worker in uploaded-application network namespace',
  sources:['Independent Modbus function-1 coil read, unit 1, start 0, count 17','FUXA tag API with advancing scan counter'],
  stable,independentAgreement,samples:{before,after},commands:after,readback:{level:tags.level,scan:tags.scan},safeFixtureVerified:false,processStable:null,executionApproved:false,
  qualification:'Command stability only. Point-in-time observation, not an identity/permission test, stable-process proof or approved future execution baseline. Re-observe before any state-changing test.'};
}
export function baselineEvidenceFromVerification(verification){
 const b=verification?.commandBaseline;
 if(!b||!['observed_stable','inconclusive'].includes(b.status)||!b.commands||!Number.isFinite(Date.parse(b.window?.endedAt)))return {status:'not_collected',currentTagValues:null,reason:'No typed independent command-baseline observation is retained.'};
 const commands={};for(const key of ['fillDemand','drawDemand','automatic']){if(typeof b.commands[key]!=='boolean')return {status:'unusable_observation',currentTagValues:null};commands[key]=b.commands[key];}
 return {status:'historical_observation',observedAt:b.window.endedAt,commands,independentAgreement:b.independentAgreement===true,commandStable:b.stable===true,safeFixtureVerified:false,executionApproved:false,
  qualification:'Historical control-plane verification observer, not attacker permission or a current execution baseline. Re-observe at test time.'};
}
