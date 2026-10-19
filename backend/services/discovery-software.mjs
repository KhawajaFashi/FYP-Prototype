import {clean} from './discovery-inventory.mjs';

// Fixed, read-only collectors. No app-supplied commands, dependency imports,
// package-manager calls, recursive searches or environment enumeration.
export const NODE_IDENTITY_SCRIPT = String.raw`
const fs=require('node:fs');
const packages=[];
for(const file of ['/usr/src/app/FUXA/server/package.json','/usr/src/app/server/package.json','/usr/src/app/package.json','/app/package.json']){
 try{const stat=fs.lstatSync(file);if(!stat.isFile()||stat.size>262144)continue;
 const p=JSON.parse(fs.readFileSync(file,'utf8'));if(typeof p.name==='string'&&typeof p.version==='string'&&p.name.length<=100&&p.version.length<=80)packages.push({name:p.name,version:p.version,path:file});}catch{}
}
console.log(JSON.stringify({runtime:{name:'Node.js',version:process.versions.node},packages}));`;

export const PYTHON_IDENTITY_SCRIPT = String.raw`
import sys,json,sysconfig,importlib.metadata
sys.path.append(sysconfig.get_path('purelib'))
packages=[]
try: packages.append({'name':'pymodbus','version':importlib.metadata.version('pymodbus'),'path':'Python distribution metadata: pymodbus'})
except importlib.metadata.PackageNotFoundError: pass
print(json.dumps({'runtime':{'name':'Python','version':'.'.join(map(str,sys.version_info[:3]))},'packages':packages}))`;

const version=value=>typeof value==='string'&&/^[vV]?\d+(?:[.][0-9A-Za-z]+)*(?:[-+~][0-9A-Za-z.-]+)?$/.test(value)&&value.length<=80?value:null;
const name=value=>typeof value==='string'&&/^[A-Za-z0-9@][A-Za-z0-9@/_.+ -]{0,99}$/.test(value)?value:null;

export function normalizeInstalledIdentity(raw,collector){
 const entries=[];
 if(!raw||typeof raw!=='object')return entries;
 const expected=collector==='node'?'Node.js':'Python';
 if(raw.runtime?.name===expected&&version(raw.runtime.version))entries.push({name:expected,version:version(raw.runtime.version),kind:'runtime',source:'runtime_interpreter',confidence:'direct',evidence:'Version returned by the installed interpreter; application use is not inferred'});
 const paths=new Set(['/usr/src/app/FUXA/server/package.json','/usr/src/app/server/package.json','/usr/src/app/package.json','/app/package.json']);
 for(const p of (Array.isArray(raw.packages)?raw.packages:[]).slice(0,4)){
  if(!name(p?.name)||!version(p.version))continue;
  if(collector==='node'&&!paths.has(p.path))continue;
  if(collector==='python'&&(p.name!=='pymodbus'||p.path!=='Python distribution metadata: pymodbus'))continue;
  entries.push({name:p.name==='fuxa-server'?'FUXA':p.name==='pymodbus'?'Pymodbus':p.name,packageName:p.name,version:version(p.version),kind:collector==='python'?'library':'application',source:'installed_package_metadata',confidence:'reported',evidence:clean(p.path,160)});
 }
 return entries;
}

export async function collectInstalledIdentity(asset,docker){
 if(asset.state!=='running')return {status:'unavailable',reason:'Asset is not running',entries:[]};
 for(const [collector,command] of [['node',['node','-e',NODE_IDENTITY_SCRIPT]],['python',['python','-I','-S','-c',PYTHON_IDENTITY_SCRIPT]]]){
  try{
   const result=await docker(['exec','--user','1000:1000','--env','NODE_OPTIONS=','--env','NODE_PATH=',asset.runtimeId,...command],{timeout:8000});
   if(Buffer.byteLength(result.stdout)>16384)continue;
   const entries=normalizeInstalledIdentity(JSON.parse(result.stdout),collector);
   if(entries.length)return {status:'identified',method:'Owned-container read-only metadata',entries};
  }catch{} // Unsupported runtimes remain unknown; this is not a backend outage.
 }
 return {status:'unknown',reason:'No supported interpreter or readable package metadata',entries:[]};
}

// An HTTP banner is a claim by the service, not proof of its origin or binary.
export function identifyHttpSoftware(protocol){
 const entries=[];
 if(!['HTTP','HTTPS'].includes(protocol?.name))return entries;
 for(const [header,value] of [['Server',protocol.server],['X-Powered-By',protocol.poweredBy]]){
  if(typeof value!=='string')continue;
  const token=/^([A-Za-z][A-Za-z0-9_.+-]{0,49})(?:\/([vV]?\d+[0-9A-Za-z.+~-]{0,79}))?(?:\s|$)/.exec(value.trim());
  if(!token)continue;
  entries.push({name:token[1],version:version(token[2]),kind:'http_component',source:'http_header',confidence:'reported',evidence:`${header}: ${clean(value,120)}`});
 }
 return entries;
}

export function combineSoftware(installed,endpoints){
 const entries=[...(installed?.entries||[])];
 for(const endpoint of endpoints)for(const entry of identifyHttpSoftware(endpoint.protocol)){
  if(!entries.some(e=>e.name===entry.name&&e.version===entry.version&&e.source===entry.source))entries.push({...entry,endpointId:endpoint.id});
 }
 return {status:entries.length?'identified':installed?.status||'unknown',reason:installed?.reason||null,entries,
  notes:['Installed package metadata and HTTP headers are reported evidence, not authenticated binary fingerprints.','An installed interpreter or library does not prove that every application request uses it.','Image tags, project versions, port numbers and configured roles are not software versions.']};
}
