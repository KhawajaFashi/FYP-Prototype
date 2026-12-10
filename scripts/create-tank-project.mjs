import {writeFile,readFile} from 'node:fs/promises';
const config=JSON.parse(await readFile(new URL('../sandbox/scenarios/petroleum-tank/components/plc/tank-config.json',import.meta.url),'utf8'));
const timeScale=config.simulation_time_scale;

const tags={};
function register(id,name,address,divisor=1){tags[id]={id,name,type:'UInt16',address:String(address+1),memaddress:'400000',divisor};}
function coil(id,name,address){tags[id]={id,name,type:'Bool',address:String(address+1),memaddress:'0'};}
register('level','LT-101 Tank level %',0,100);
register('inflow','FI-101 Receipt flow m³/h',1);
register('outflow','FI-102 Transfer flow m³/h',2);
register('scan','PLC scan',3);
register('low','Automatic low setpoint %',4,100);
register('high','Automatic high setpoint %',5,100);
register('highAlarmSetpoint','High alarm %',6,100);
register('tripSetpoint','High-high trip %',7,100);
register('volume','Tank inventory m³',8);
register('capacity','Tank capacity m³',9);
register('plantTick','Process tick',10);
register('schema','Scenario map version',11);
register('timeScale','Simulation time multiplier',12);
register('designMaxFlow','Design receipt rate m³/h',13);
for(const [id,name,address] of [
 ['fillDemand','P-101 receipt request',0],['drawDemand','P-102 transfer request',1],
 ['automatic','Automatic inventory cycle',2],['resetTrip','Reset tank to default state',3],
 ['fillRunning','P-101 running',8],['drawRunning','P-102 running',9],
 ['inletOpen','XV-101 inlet open',10],['outletOpen','XV-102 outlet open',11],
 ['highAlarm','LAH-101 high level',12],['trip','Current high-high receipt interlock',13],
 ['lowAlarm','LAL-101 low level',14],['plantOnline','Process link online',15],['invalidSettings','Invalid setpoints',16]])coil(id,name,address);

const items={},svg=[];
const text=(x,y,label,size=16,color='#64748b')=>svg.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" fill="${color}">${label}</text>`);
function gauge(id,type,tag,content,ranges=[]){items[id]={id,type,name:id,property:{variableId:tag,ranges,events:[],actions:[]}};svg.push(`<g id="${id}" type="${type}">${content}</g>`);}
function value(id,tag,x,y,unit='',size=24){gauge(id,'svg-ext-value',tag,`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="600" fill="#10243a">—</text>`,[{min:-99999,max:99999,text:unit,type:1,fractionDigits:unit==='%'?1:0}]);}
function lamp(id,tag,x,y,label,alarm=false){
 text(x+22,y+5,label,15,'#334155');
 gauge(id,'svg-ext-gauge_semaphore',tag,`<circle cx="${x}" cy="${y}" r="7" fill="#94a3b8"/>`,[{min:0,max:0,color:'#cbd5e1'},{min:1,max:1,color:alarm?'#dc2626':'#0d9488'}]);
}
function button(id,tag,setValue,x,y,label,danger=false){
 const type='svg-ext-shapes';
 items[id]={id,type,name:label,property:{variableId:tag,events:[...(['fillDemand','drawDemand'].includes(tag)?[{type:'click',action:'onSetValue',actparam:'0',actoptions:{variable:{variableId:'automatic'}}}]:[]),{type:'click',action:'onSetValue',actparam:String(setValue),actoptions:{variable:{variableId:tag}}}],actions:[],ranges:[]}};
 svg.push(`<g id="${id}" type="${type}" role="button" aria-label="${label}" style="cursor:pointer"><rect x="${x}" y="${y}" width="160" height="42" rx="8" fill="${danger?'#fff1f2':'#e6f3f3'}" stroke="${danger?'#fecdd3':'#b3dada'}"/><text x="${x+80}" y="${y+26}" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="600" fill="${danger?'#9f1239':'#115e59'}">${label}</text></g>`);
}

svg.push('<rect width="1200" height="800" fill="#f3f6fa"/><rect x="24" y="24" width="1152" height="120" rx="16" fill="#fff"/>');
text(48,56,'CRUCIBLE / TERMINAL OPERATIONS',13,'#0f766e');
text(48,92,'TK-101 · Petroleum receipt & transfer',29,'#10243a');
text(48,124,`Live Modbus data · Buncefield-derived parameters · Time ×${timeScale} (1 s = ${timeScale/60} simulated min)`,15);
text(916,57,'MODBUS LINK',12);
gauge('link-lamp','svg-ext-gauge_semaphore','plcLink','<circle cx="930" cy="87" r="9" fill="#cbd5e1"/>',[{min:0,max:4,color:'#dc2626'},{min:5,max:5,color:'#0d9488'}]);
text(950,92,'5 = online · 0/3 = stale',14);value('link-value','plcLink',1125,92,'',16);
svg.push('<rect x="24" y="166" width="1152" height="418" rx="16" fill="#fff"/>');
// Native FUXA level bar: exactly three children, as required by its progress gauge.
gauge('tank-level','svg-ext-gauge_progress','level','<rect id="A-GXP_tank" x="458" y="235" width="284" height="270" rx="18" fill="#edf4f6"/><rect id="B-GXP_tank" x="458" y="505" width="284" height="0" fill="#14b8a6"/><rect x="458" y="235" width="284" height="270" rx="18" fill="none" stroke="#547286" stroke-width="3"/>',[{min:0,max:100,color:'#14b8a6',text:'%',style:[false,false]}]);
text(480,208,'TK-101 · Atmospheric storage',17,'#10243a');
text(538,550,'LT-101',13);value('level-value','level',610,553,'%',27);
svg.push('<path d="M 230 290 H 454 M 746 449 H 970" fill="none" stroke="#90a8b8" stroke-width="9"/><circle cx="237" cy="290" r="26" fill="#e6f3f3" stroke="#0f766e" stroke-width="2"/><path d="M 226 278 L 252 290 L 226 302 Z" fill="#0f766e"/><circle cx="967" cy="449" r="26" fill="#e6f3f3" stroke="#0f766e" stroke-width="2"/><path d="M 955 437 L 981 449 L 955 461 Z" fill="#0f766e"/>');
text(72,211,'RECEIPT · P-101',17,'#10243a');lamp('fill-lamp','fillRunning',80,241,'Actual pump state');
value('inflow-value','inflow',83,340,'m³/h');button('fill-start','fillDemand',1,72,370,'Start receipt');button('fill-stop','fillDemand',0,246,370,'Stop receipt',true);
text(795,232,'TRANSFER · P-102',17,'#10243a');lamp('draw-lamp','drawRunning',803,262,'Actual pump state');
value('outflow-value','outflow',810,315,'m³/h');button('draw-start','drawDemand',1,795,341,'Start transfer');button('draw-stop','drawDemand',0,969,341,'Stop transfer',true);
lamp('inlet-lamp','inletOpen',80,475,'XV-101 inlet valve');lamp('outlet-lamp','outletOpen',803,520,'XV-102 outlet valve');
text(76,518,'Pump buttons select manual mode.',13);text(76,543,'High trip blocks inlet only; low blocks outlet.',13);
svg.push('<rect x="24" y="604" width="1152" height="146" rx="16" fill="#fff"/>');
text(48,634,'CONTROL MODE',12);text(193,634,'Auto band',12);value('low-value','low',264,634,'%',13);text(313,634,'to',12);value('high-value','high',340,634,'%',13);button('auto-start','automatic',1,48,652,'Automatic cycle');button('auto-stop','automatic',0,222,652,'Manual mode');
lamp('auto-lamp','automatic',57,724,'Auto enabled');text(282,729,'Process link',14);gauge('plant-lamp','svg-ext-gauge_semaphore','plantOnline','<circle cx="263" cy="724" r="7" fill="#cbd5e1"/>',[{min:0,max:0,color:'#dc2626'},{min:1,max:1,color:'#0d9488'}]);
lamp('high-lamp','highAlarm',463,633,`High level ≥ ${config.high_alarm_pct}%`,true);lamp('trip-lamp','trip',463,671,`HH trip ≥ ${config.high_high_trip_pct}%`,true);lamp('low-lamp','lowAlarm',463,709,`Low level ≤ ${config.low_low_pct}%`,true);
button('trip-reset','resetTrip',1,795,625,'Reset tank');text(795,690,'Reset: 50% level, pumps OFF, alarms clear.',13);
text(795,723,'PLC scan',13);value('scan-value','scan',870,725,'',17);text(1000,723,'Inventory m³',12);value('volume-value','volume',1080,725,'',17);
text(32,779,'6,000 m³ capacity · Receipt 550 m³/h · Source/derived/lab choices documented · Not API-certified',13);

const statusTag={id:'plcLink',name:'PLC Modbus connection status',type:'number',memaddress:'tank',sysType:1,init:'0',value:0};
const view={id:'petroleum-terminal',name:'Petroleum terminal',type:'svg',profile:{width:1200,height:800,bkcolor:'#f3f6fa',margin:0,align:'topCenter'},items,variables:Object.fromEntries(Object.values(tags).map(t=>[t.id,{id:t.id,name:t.name,source:'tank'}])),svgcontent:`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="800" viewBox="0 0 1200 800">${svg.join('')}</svg>`,property:{events:[]}};
view.variables.plcLink={id:'plcLink',name:statusTag.name,source:'0'};
const project={general:{name:'CRUCIBLE Petroleum Terminal',version:'5.0'},server:{id:'0',name:'FUXA Server',type:'FuxaServer',property:{}},devices:{
 '0':{id:'0',name:'FUXA Server',type:'FuxaServer',enabled:true,property:{},tags:{plcLink:statusTag}},
 tank:{id:'tank',name:'PLC-101 Tank controller',type:'ModbusTCP',enabled:true,polling:500,property:{address:'modbus-conduit:502',port:502,slaveid:1,timeout:1200},tags}
},hmi:{layout:{start:view.id,autoresize:true,hidenavigation:false,showdev:true,inputdialog:'false',show_connection_error:true,navigation:{items:[{id:view.id,type:'view',name:view.name,view:view.id}]},header:{items:[]}},views:[view]},alarms:[{name:'TK-101 level protection',property:{variableId:'level',permission:0},high:{enabled:true,min:config.high_alarm_pct,max:100,checkdelay:0.5,timedelay:0,text:'High tank level: prepare to stop receipt',group:'TK-101',ackmode:'alarm.ack-float',bkcolor:'#fff3cd',color:'#664d03'},highhigh:{enabled:true,min:config.high_high_trip_pct,max:100,checkdelay:0.5,timedelay:0,text:'Critical tank level: receipt interlocked; transfer available',group:'TK-101',ackmode:'alarm.ack-float',bkcolor:'#f8d7da',color:'#842029'},low:{enabled:true,min:0,max:config.low_low_pct,checkdelay:0.5,timedelay:0,text:'Low tank level: transfer interlocked; receipt available',group:'TK-101',ackmode:'alarm.ack-float',bkcolor:'#fff3cd',color:'#664d03'}}],texts:[],recipes:[]};
await writeFile(new URL('../sandbox/scenarios/petroleum-tank/components/fuxa/project.json',import.meta.url),JSON.stringify(project,null,2));
console.log('Generated native FUXA project with '+Object.keys(items).length+' bound controls/readouts.');
