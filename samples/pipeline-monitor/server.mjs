import http from 'node:http';
import net from 'node:net';

// This is the user's application: it reads the connection settings injected by
// CRUCIBLE. It has no PLC, SCADA or networking definitions in its own package.
const host=process.env.CRUCIBLE_MODBUS_HOST;
const port=Number(process.env.CRUCIBLE_MODBUS_PORT);
if(!host || !port) throw new Error('Start this application through CRUCIBLE to provide its industrial connection settings.');

function readPLC() {
  return new Promise((resolve,reject)=>{
    const socket=net.connect({host,port});let data=Buffer.alloc(0);
    const fail=error=>{socket.destroy();reject(error);};
    socket.setTimeout(1500,()=>fail(new Error('PLC did not respond')));socket.on('error',fail);
    socket.on('connect',()=>socket.write(Buffer.from([0,7,0,0,0,6,1,3,0,0,0,4])));
    socket.on('data',chunk=>{
      data=Buffer.concat([data,chunk]);
      if(data.length>260) return fail(new Error('Invalid PLC response'));
      if(data.length<7 || data.length<data.readUInt16BE(4)+6) return;
      socket.destroy();
      if(data.length!==17 || data[7]!==3 || data[8]!==8) return reject(new Error('PLC rejected register read'));
      resolve({pressureKpa:data.readUInt16BE(9),flowM3h:data.readUInt16BE(11),tripKpa:data.readUInt16BE(13),scan:data.readUInt16BE(15)});
    });
    socket.on('end',()=>{if(data.length<17)fail(new Error('PLC closed the connection'));});
  });
}
async function readings() {
  const modbus=await readPLC();
  return {connected:true,modbus};
}
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><title>Uploaded pipeline monitor</title><style>body{font:16px system-ui;background:#f5f7fb;color:#20324d;max-width:850px;margin:60px auto;padding:24px}.card{background:white;border:1px solid #dce3ef;border-radius:16px;padding:28px;margin:20px 0}pre{white-space:pre-wrap}p{line-height:1.6}</style><h1>Uploaded pipeline monitor</h1><p>This uploaded application reads the simulated PLC in the fixed CRUCIBLE industrial environment.</p><div class="card"><h2 id="status">Connecting…</h2><pre id="readings"></pre></div><script>async function update(){try{const r=await fetch('/crucible/infrastructure');const d=await r.json();if(!r.ok)throw Error(d.error);document.getElementById('status').textContent='Connected to industrial infrastructure';document.getElementById('readings').textContent=JSON.stringify(d,null,2)}catch(e){document.getElementById('status').textContent='Connection needs attention';document.getElementById('readings').textContent=e.message}}update();setInterval(update,2000)</script></html>`;
http.createServer(async(req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
  if(!['/health','/crucible/infrastructure'].includes(req.url)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type','application/json');
  try {res.end(JSON.stringify(await readings()));}
  catch(error){res.writeHead(503);res.end(JSON.stringify({connected:false,error:error.message}));}
}).listen(Number(process.env.PORT || 8080),'0.0.0.0');
