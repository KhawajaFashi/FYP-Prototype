const {spawn} = require('node:child_process');
const project = require('./project.json');
const child = spawn(process.execPath, ['main.js'], {stdio:'inherit'});
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>child.kill(signal));
child.on('exit',code=>process.exit(code||0));
(async()=>{
 for(let attempt=0;attempt<90;attempt++){
  try{
   const current=await fetch('http://127.0.0.1:1881/api/project');
   if(!current.ok)throw Error('Waiting for FUXA');
   const data=await current.json();
   if(data.devices?.tank&&data.hmi?.views?.some(v=>v.id==='petroleum-terminal')){
    if(data.general?.version!==project.general.version)throw Error('Tank project version mismatch. Create a new Buncefield-v2 demo; export user edits before explicitly importing the new project.');
    return;
   }
   if(data.devices?.tank)throw Error('Reserved tank device exists without the managed view. Import project.json explicitly.');
   const configured={...data,general:project.general,server:project.server,
    devices:{...data.devices,...project.devices},
    alarms:[...(data.alarms||[]).filter(a=>a.name!=='TK-101 level protection'),...project.alarms],
    hmi:{...data.hmi,layout:project.hmi.layout,views:[...(data.hmi?.views||[]),...project.hmi.views]}};
   const response=await fetch('http://127.0.0.1:1881/api/project',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(configured)});
   if(!response.ok)throw Error('FUXA project import failed');
   console.log('CRUCIBLE petroleum terminal native FUXA view configured.');return;
  }catch(error){if(attempt===89){console.error(error.message);child.kill();process.exitCode=1;return;}await new Promise(r=>setTimeout(r,1000));}
 }
})();
