const $=id=>document.getElementById(id);
let connected=false,busy=false,last=null,pollTimer;
const controlButtons=['apply-pressure','pump-on','pump-off'];
function buttons(){for(const id of controlButtons)$(id).disabled=busy||!connected;}
function render(data){
  connected=true;last=data;
  const p=data.process;
  $('connection').textContent='Live connection';$('connection').className='badge online';
  $('connection-error').hidden=true;document.querySelector('.metrics').classList.remove('stale');
  $('source').textContent=data.source.label;
  $('updated').textContent='Last read '+new Date(data.observedAt).toLocaleTimeString();
  $('pressure').textContent=p.pressureKpa.toLocaleString();$('flow').textContent=p.flowM3h.toLocaleString();
  $('valve').textContent=p.valveOpen?'Open':'Closed';$('alarm').textContent=p.highPressureAlarm?'Active':'Clear';
  $('alarm').classList.toggle('alarm-active',p.highPressureAlarm);
  $('threshold').textContent='Trips at '+p.tripKpa.toLocaleString()+' kPa';
  $('pump-state').textContent=p.pumpDemand?'Requested on':'Requested off';$('scan').textContent=p.scan;
  $('pump-on').setAttribute('aria-pressed',String(p.pumpDemand));$('pump-off').setAttribute('aria-pressed',String(!p.pumpDemand));
  buttons();
}
function disconnected(message){
  connected=false;$('connection').textContent='Connection lost';$('connection').className='badge offline';
  $('connection-error').textContent=message+(last?' The cards show last-known readings, not live values.':'');$('connection-error').hidden=false;
  document.querySelector('.metrics').classList.add('stale');
  $('updated').textContent=last?'Last known '+new Date(last.observedAt).toLocaleTimeString():'No readings available';buttons();
}
async function request(url,options){const r=await fetch(url,{...options,signal:AbortSignal.timeout(15000),cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'The request could not be completed.');return data;}
async function refresh(){
  if(!busy)try{const wasOffline=!connected;render(await request('/api/process'));if(wasOffline){$('command-result').textContent='Fresh readings received. Simulation controls are ready.';$('command-result').className='command-result';}}
  catch(error){disconnected(error.message);}
  pollTimer=setTimeout(refresh,1000);
}
async function control(input){
  if(busy||!connected)return;
  busy=true;buttons();$('command-result').className='command-result';$('command-result').textContent='Sending through FUXA and waiting for fresh controller readback…';
  try{render(await request('/api/controls',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}));$('command-result').textContent='Confirmed by controller readback. Watch the process response above.';}
  catch(error){$('command-result').textContent=error.message;$('command-result').className='command-result error';disconnected('The last command could not be confirmed. Refreshing process readings.');}
  finally{busy=false;buttons();}
}
$('pressure-form').addEventListener('submit',event=>{event.preventDefault();if(event.target.reportValidity())control({pressureKpa:Number($('pressure-input').value)});});
$('pump-on').addEventListener('click',()=>control({pumpDemand:true}));$('pump-off').addEventListener('click',()=>control({pumpDemand:false}));
window.addEventListener('beforeunload',()=>clearTimeout(pollTimer));refresh();
