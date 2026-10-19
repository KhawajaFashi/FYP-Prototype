import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createProcessService,ProcessError} from './process.service.mjs';

const assets=new Map([['/',['index.html','text/html; charset=utf-8']],['/dashboard.js',['dashboard.js','text/javascript']],['/styles.css',['styles.css','text/css']]]);
function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));}
export function createOperationsServer({processService=createProcessService()}={}){
  return http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    try{
      if(req.method==='GET' && assets.has(req.url)){
        const [file,type]=assets.get(req.url);const body=await readFile(new URL(file,import.meta.url));res.writeHead(200,{'Content-Type':type});res.end(body);return;
      }
      if(req.method==='GET' && req.url==='/health'){
        // Readiness is distinct from the controller-data freshness shown by the
        // dashboard; the page must stay accessible to explain a PLC failure.
        const response=await fetch('http://scada-conduit:8080/api/project',{signal:AbortSignal.timeout(2000)});
        json(res,response.ok?200:503,{ready:response.ok});return;
      }
      if(req.method==='GET' && req.url==='/api/process'){json(res,200,await processService.read());return;}
      if(req.method==='POST' && req.url==='/api/controls'){
        if(req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin')throw new ProcessError('Use the dashboard to change simulation inputs.',403);
        if(req.headers.origin){let origin;try{origin=new URL(req.headers.origin);}catch{throw new ProcessError('Invalid request origin.',403);}
          if(origin.protocol!=='http:' || !['127.0.0.1','localhost'].includes(origin.hostname))throw new ProcessError('Only local dashboard requests are accepted.',403);
        }
        if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new ProcessError('Send a JSON control request.',415);
        let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>1024)throw new ProcessError('Control request is too large.',413);}
        let input;try{input=JSON.parse(body);}catch{throw new ProcessError('Invalid JSON control request.',400);}
        const result=await processService.control(input);
        console.log(JSON.stringify({event:'simulation_command_confirmed',at:result.observedAt,source:result.source,command:result.command,process:result.process}));
        json(res,200,result);return;
      }
      json(res,404,{error:'This endpoint is not available.'});
    }catch(error){json(res,error.status||503,{connected:false,error:error instanceof ProcessError?error.message:'SCADA connection unavailable. Check service status.'});}
  });
}
if(process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1])createOperationsServer().listen(8080,'0.0.0.0');
