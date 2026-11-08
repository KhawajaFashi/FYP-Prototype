import semver from 'semver';
import {validateReviews} from './advisory-reviews.mjs';
import {compileSourceCatalog,sourceHash} from './knowledge-sources.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const text=(v,max=1200)=>typeof v==='string'&&v.length>0&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v));
const triplet=v=>typeof v==='string'&&/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v);
const sourceAllowed=url=>{
 try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&(
  u.hostname==='github.com'&&/^\/frangoteam\/FUXA\/security\/advisories\/GHSA-[a-z0-9-]+$/.test(u.pathname)||
  u.hostname==='attack.mitre.org'&&/^\/techniques\/T\d{4}(?:\.\d{3})?\/$/.test(u.pathname)||
  u.hostname==='www.modbus.org'&&u.pathname==='/modbus-specifications');
 }catch{return false;}
};
export function validateCatalog(catalog){
 if(catalog?.schemaVersion!==1||!text(catalog.revision,80)||!date(catalog.reviewedAt)||!Number.isInteger(catalog.reviewAfterDays)||catalog.reviewAfterDays<1||catalog.reviewAfterDays>365||!Array.isArray(catalog.sources)||catalog.sources.length>100||!Array.isArray(catalog.records)||catalog.records.length>100)throw Error('Invalid security knowledge catalog.');
 const sources=new Set();
 for(const s of catalog.sources){
  if(!text(s.id,80)||sources.has(s.id)||!text(s.title,200)||!text(s.publisher,100)||!date(s.reviewedAt)||!sourceAllowed(s.url))throw Error('Invalid knowledge source.');sources.add(s.id);
 }
 const ids=new Set();
 for(const r of catalog.records){
  if(!text(r.id,80)||ids.has(r.id)||!['advisory','protocol_context','technique_context'].includes(r.type)||!text(r.title,200)||!text(r.summary)||!text(r.possibleConsequence)||!text(r.verification)||!Array.isArray(r.identifiers)||r.identifiers.some(i=>!text(i,80))||!Array.isArray(r.sourceIds)||!r.sourceIds.length||r.sourceIds.some(id=>!sources.has(id))||!Array.isArray(r.requiredUnknowns)||r.requiredUnknowns.length>12||r.requiredUnknowns.some(c=>!text(c.id,80)||!text(c.label,300)))throw Error('Invalid knowledge record.');
  ids.add(r.id);const s=r.selector;
  if(s?.kind==='product'){
   const range=s.affected;const keys=range&&Object.keys(range);
   const standard=keys?.length===1&&keys[0]==='semver'&&text(range.semver,200)&&semver.validRange(range.semver)!==null;
   const unresolved=keys?.length===1&&keys[0]==='unknown'&&range.unknown===true;
   const legacy=keys?.length&&keys.every(k=>['equal','minInclusive','maxExclusive'].includes(k)&&triplet(range[k]))&&(!range.equal||keys.length===1);
   if(!['application','library','runtime'].includes(s.softwareKind)||!Array.isArray(s.names)||!s.names.length||s.names.some(n=>!text(n,100))||!(standard||unresolved||legacy))throw Error('Invalid product selector.');
  }else if(s?.kind==='protocol'){
   if(s.protocol!=='Modbus/TCP'||s.candidatePort!==502)throw Error('Unsupported protocol selector.');
  }else if(s?.kind!=='industrial_link')throw Error('Unsupported knowledge selector.');
  // The catalog holds descriptions and predicates, never runnable instructions.
  if(['command','commands','payload','exploit','script','prompt','actions'].some(k=>Object.hasOwn(r,k)))throw Error('Executable knowledge records are not supported.');
 }
 return catalog;
}
export async function loadKnowledgeCatalog(){
 const raw=await readFile(new URL('../knowledge/catalog.json',import.meta.url),'utf8');
 if(Buffer.byteLength(raw)>512*1024)throw Error('Security knowledge catalog is too large.');
 let catalog=validateCatalog(JSON.parse(raw));
 let manifest;try{manifest=JSON.parse(await readFile(new URL('../knowledge/source-manifest.json',import.meta.url),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
 if(manifest){
  if(manifest.schemaVersion!==1||!Number.isFinite(Date.parse(manifest.importedAt))||!/^[a-f0-9]{24}$/.test(manifest.generation))throw Error('Invalid knowledge source manifest');
  const sources={};for(const name of ['stix','advisories']){const item=manifest[name];if(item?.file!==('sources/'+manifest.generation+'/'+(name==='stix'?'ics-attack.json':'fuxa-advisories.json'))||!/^[a-f0-9]{64}$/.test(item.sha256))throw Error('Invalid source path/hash');const bytes=await readFile(new URL('../knowledge/'+item.file,import.meta.url));if(bytes.length>12000000||sourceHash(bytes)!==item.sha256)throw Error('Source snapshot integrity check failed');sources[name]=JSON.parse(bytes);}
  let reviews=null;try{const rawReview=await readFile(new URL('../knowledge/advisory-reviews.json',import.meta.url),'utf8');if(Buffer.byteLength(rawReview)>512000)throw Error('Review size limit');reviews=validateReviews(JSON.parse(rawReview));manifest.review={sha256:sourceHash(rawReview),file:'advisory-reviews.json'};}catch(error){if(error.code!=='ENOENT')throw error;}
  catalog=validateCatalog(compileSourceCatalog(catalog,sources.stix,sources.advisories,{importedAt:manifest.importedAt,manifest,reviews}));
 }

 return {...catalog,hash:createHash('sha256').update(JSON.stringify(catalog)).digest('hex')};
}
