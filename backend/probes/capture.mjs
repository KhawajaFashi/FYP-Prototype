import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
const child=spawn('tcpdump',['-p','-i','any','-n','-s','256','-U','-c','2000','-w','/tmp/normal.pcap','tcp'],{stdio:['ignore','ignore','pipe']});
let errors='';child.stderr.on('data',b=>errors+=b.toString());
const timer=setTimeout(()=>child.kill('SIGINT'),10000);
child.on('error',e=>{clearTimeout(timer);console.error(e.message);process.exitCode=1;});
child.on('exit',async code=>{clearTimeout(timer);if(code!==0){console.error(errors);process.exitCode=1;return;}const data=await readFile('/tmp/normal.pcap');if(data.length>1048576)throw Error('Capture too large');console.log(JSON.stringify({pcap:data.toString('base64'),captureStatistics:errors.slice(-1200)}));});
