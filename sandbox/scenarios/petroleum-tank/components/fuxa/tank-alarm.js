/* Browser-only annunciator for the managed tank HMI. Reads FUXA tags; never writes controls. */
(()=>{
 if(window.__crucibleTankAlarm)return;window.__crucibleTankAlarm=true;
 let audio,enabled=false,lastScan=null,advancedAt=0,active='',timer=null;
 const host=document.createElement('aside');host.id='crucible-tank-alarm';
 host.style.cssText='position:fixed;right:16px;bottom:16px;z-index:10000;max-width:340px;background:#fff;border:1px solid #d8e0ea;border-radius:10px;padding:10px 14px;font:14px Arial,sans-serif;color:#243449;box-shadow:0 3px 14px #10243a18;display:none';
 const message=document.createElement('div');message.style.cssText='color:#243449;display:block;line-height:1.4';message.setAttribute('role','status');message.setAttribute('aria-live','polite');
 const button=document.createElement('button');button.type='button';button.textContent='Enable alarm sound';button.dataset.soundState='disabled';
 button.style.cssText='margin-top:6px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;padding:6px 10px;cursor:pointer';host.append(message,button);
 document.addEventListener('DOMContentLoaded',()=>document.body.append(host),{once:true});if(document.body)document.body.append(host);
 function tone(){
  if(!enabled||!active||!audio||audio.state!=='running')return;
  const now=audio.currentTime;
  for(const offset of [0,.28]){const oscillator=audio.createOscillator(),gain=audio.createGain();oscillator.frequency.value=active==='critical'?880:660;gain.gain.setValueAtTime(0,now+offset);gain.gain.linearRampToValueAtTime(.12,now+offset+.02);gain.gain.linearRampToValueAtTime(0,now+offset+.18);oscillator.connect(gain);gain.connect(audio.destination);oscillator.start(now+offset);oscillator.stop(now+offset+.2);}
 }
 function render(text,kind=''){
  const changed=kind!==active;active=kind;message.textContent=text;host.dataset.alarm=kind||'clear';host.style.borderColor=kind?'#dc2626':'#d8e0ea';
  if(changed){if(timer)clearInterval(timer);timer=active?setInterval(tone,2500):null;tone();}
 }
 button.addEventListener('click',async()=>{
  if(enabled){enabled=false;button.textContent='Enable alarm sound';button.dataset.soundState='disabled';return;}
  try{const Context=window.AudioContext||window.webkitAudioContext;audio=audio||new Context();await audio.resume();enabled=audio.state==='running';button.textContent=enabled?'Silence alarm sound':'Enable alarm sound';button.dataset.soundState=enabled?'enabled':'disabled';tone();}catch{button.textContent='Sound unavailable on this device';}
 });
 const yes=x=>x===true||x===1;
 async function poll(){
  try{
   if(!document.querySelector('#tank-level')){host.style.display='none';render('');return;}
   host.style.display='block';
   const ids=['scan','highAlarm','trip','lowAlarm','plantOnline','plcLink'];
   const r=await fetch('/api/getTagValue?ids='+encodeURIComponent(JSON.stringify(ids)),{signal:AbortSignal.timeout(3500)});if(!r.ok)throw Error();
   const data=await r.json();const tags=Object.fromEntries(data.map(t=>[t.id,t.value]));
   if(tags.scan!==lastScan){lastScan=tags.scan;advancedAt=Date.now();}
   if(!yes(tags.plantOnline)||tags.plcLink!==5||!Number.isFinite(tags.scan)||Date.now()-advancedAt>4500){render('Live tank data unavailable');return;}
   if(yes(tags.trip))render('Critical level: inlet blocked at 90%. Transfer remains available above 30%.','critical');
   else if(yes(tags.highAlarm))render('High level: 80% warning. Receipt stops at 90%.','high');
   else if(yes(tags.lowAlarm))render('Low level: outlet blocked at 30%. Receipt remains available.','low');
   else render('Tank level normal');
  }catch{render('Live tank data unavailable');}
  finally{setTimeout(poll,1000);}
 }
 poll();
 window.addEventListener('pagehide',()=>{if(timer)clearInterval(timer);audio?.close();},{once:true});
})();


