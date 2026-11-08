import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {sourceHash,compileSourceCatalog} from '../backend/services/knowledge-sources.mjs';
import {validateCatalog} from '../backend/services/knowledge-catalog.mjs';
const root=fileURLToPath(new URL('../backend/knowledge/',import.meta.url));
const urls={stix:'https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/ics-attack/ics-attack.json',advisories:'https://api.github.com/repos/frangoteam/FUXA/security-advisories?state=published&per_page=100'};
async function download(url,max){const response=await fetch(url,{redirect:'error',headers:{Accept:'application/vnd.github+json','User-Agent':'CRUCIBLE-FYP'},signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('Official source HTTP '+response.status);let size=0;const chunks=[];for await(const b of response.body){size+=b.length;if(size>max)throw Error('Source size limit');chunks.push(b);}return {bytes:Buffer.concat(chunks),link:response.headers.get('link')};}
let stix,advisories;
if(process.argv[2]==='--from-files'){
 if(process.argv.length!==5)throw Error('Supply STIX and advisory files');stix=await readFile(process.argv[3]);advisories=await readFile(process.argv[4]);
}else{
 const fetched=await download(urls.stix,12000000);stix=fetched.bytes;
 const records=[];let complete=false;
 for(let page=1;page<=5;page++){const r=await download(urls.advisories+'&page='+page,2000000);const values=JSON.parse(r.bytes);if(!Array.isArray(values))throw Error('Unexpected advisory response');records.push(...values);if(!r.link?.includes('rel="next"')){complete=true;break;}}
 if(!complete)throw Error('Advisory pagination limit; nothing published');advisories=Buffer.from(JSON.stringify(records));
}
if(stix.length>12000000||advisories.length>5000000)throw Error('Source file limit');
const importedAt=new Date().toISOString(),generation=sourceHash(Buffer.concat([stix,advisories])).slice(0,24);
const manifest={schemaVersion:1,importedAt,generation,stix:{url:urls.stix,file:`sources/${generation}/ics-attack.json`,sha256:sourceHash(stix)},advisories:{url:urls.advisories,file:`sources/${generation}/fuxa-advisories.json`,sha256:sourceHash(advisories)}};
manifest.stix.datasetVersion=JSON.parse(stix).objects.find(o=>o.type==='x-mitre-collection')?.x_mitre_version||null;
const base=JSON.parse(await readFile(path.join(root,'catalog.json'),'utf8'));
const compiled=validateCatalog(compileSourceCatalog(base,JSON.parse(stix),JSON.parse(advisories),{importedAt,manifest}));
const directory=path.join(root,'sources',generation);await mkdir(directory,{recursive:true});
await writeFile(path.join(directory,'ics-attack.json'),stix);await writeFile(path.join(directory,'fuxa-advisories.json'),advisories);
const temp=path.join(root,'source-manifest.next.json');await writeFile(temp,JSON.stringify(manifest,null,2));await rename(temp,path.join(root,'source-manifest.json'));
console.log(JSON.stringify({revision:compiled.revision,records:compiled.records.length,sources:compiled.sources.length,importedAt,generation}));
