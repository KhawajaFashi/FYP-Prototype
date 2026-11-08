import {validateReviews,reviewedAdvisory} from './advisory-reviews.mjs';
import {createHash} from 'node:crypto';
import semver from 'semver';
export const sourceHash=bytes=>createHash('sha256').update(bytes).digest('hex');
const aliases=new Set(['fuxa','fuxa-server','@frangoteam/fuxa','frangoteam/fuxa']);
export function compileSourceCatalog(base,bundle,advisories,{importedAt,manifest,reviews=null}){
 if(bundle?.type!=='bundle'||!Array.isArray(bundle.objects)||bundle.objects.length>20000||!Array.isArray(advisories)||advisories.length>500)throw Error('Invalid official source data');
 if(reviews)validateReviews(reviews);
 const coverage={advisories:0,reviewed:0,resolvedPackageMappings:0,needsReview:[],versionConflicts:[]};
 const catalog=structuredClone(base),date=importedAt.slice(0,10);
 catalog.revision='official-'+date+'-'+manifest.stix.sha256.slice(0,8)+'-'+manifest.advisories.sha256.slice(0,8);
 catalog.upstream=manifest;catalog.reviewedAt=date;catalog.importedAt=importedAt;
 const byGhsa=new Map(catalog.records.filter(r=>r.type==='advisory').map(r=>[r.identifiers.find(i=>i.startsWith('GHSA-')),r]));
 catalog.records=catalog.records.filter(r=>r.type!=='advisory');catalog.sources=catalog.sources.filter(s=>!s.url.includes('/security/advisories/'));
 const seen=new Set();
 for(const advisory of advisories){
  if(!/^GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/.test(advisory.ghsa_id)||seen.has(advisory.ghsa_id)||advisory.html_url!==`https://github.com/frangoteam/FUXA/security/advisories/${advisory.ghsa_id}`)throw Error('Invalid or duplicate vendor advisory');seen.add(advisory.ghsa_id);
  if(advisory.withdrawn_at)continue;
  if(!Array.isArray(advisory.vulnerabilities)||advisory.vulnerabilities.length>20||!advisory.vulnerabilities.length)throw Error('Advisory lacks version metadata');
  const review=reviewedAdvisory(advisory,reviews);coverage.advisories++;if(review){coverage.reviewed++;if(review.versionConflict)coverage.versionConflicts.push(advisory.ghsa_id);}else coverage.needsReview.push(advisory.ghsa_id);
  const sourceId='vendor-'+advisory.ghsa_id;
  catalog.sources.push({id:sourceId,publisher:'frangoteam/FUXA via GitHub REST API',title:String(advisory.summary).slice(0,200),url:advisory.html_url,reviewedAt:date,importedAt,updatedAt:advisory.updated_at,reviewType:'automated_official_import',sourceHash:manifest.advisories.sha256});
  for(const [index,v] of advisory.vulnerabilities.entries()){
   const original=byGhsa.get(advisory.ghsa_id),raw=String(v.vulnerable_version_range||''),range=raw.replaceAll(',',' ').trim();
   const aliasKnown=aliases.has(String(v.package?.name||'').toLowerCase());
   const mappingKnown=aliasKnown||Boolean(review);if(!aliasKnown&&review)coverage.resolvedPackageMappings++;
   const valid=range.length<=200&&semver.validRange(range)!==null;
   const record={id:original&&index===0?original.id:advisory.ghsa_id+(index?'-'+index:''),type:'advisory',title:String(advisory.summary).slice(0,200),identifiers:[advisory.ghsa_id,...(advisory.cve_id?[advisory.cve_id]:[])],summary:`Vendor-published advisory. Reported affected versions: ${raw.slice(0,200)||'unspecified'}. Imported metadata is context, not confirmed exploitability.`,selector:{kind:'product',names:['FUXA','fuxa-server','@frangoteam/fuxa'],softwareKind:'application',affected:valid?{semver:range}:{unknown:true},mappingUncertain:!mappingKnown},requiredUnknowns:review?.prerequisites||original?.requiredUnknowns||[{id:'deployment_prerequisites',label:'Advisory-specific configuration and deployment prerequisites require review'},{id:'attacker_access',label:'Actor access and authorization conditions require verification'}],possibleConsequence:'See the vendor advisory; the actual deployment impact has not been verified.',verification:'Review the source prerequisites and installed version. No exploit or application request is executed by this phase.',sourceIds:[sourceId],upstream:{ghsaId:advisory.ghsa_id,package:v.package,rawRange:raw,patchedVersions:v.patched_versions,mappingKnown,rangeSupported:valid,reviewedAdvisorySha256:review?.advisorySha256||null,reviewedAt:review?.reviewedAt||null,mappingReason:review?.mappingReason||null,prerequisitesReviewed:Boolean(review),versionConflict:review?.versionConflict===true,versionNote:review?.versionNote||null,evidenceNote:review?.evidenceNote||null}};
   catalog.records.push(record);
  }
 }
 for(const record of catalog.records.filter(r=>r.type==='technique_context')){
  const techniqueId=record.identifiers.find(i=>/^T\d{4}$/.test(i));
  const objects=bundle.objects.filter(o=>o.type==='attack-pattern'&&!o.revoked&&!o.x_mitre_deprecated&&o.external_references?.some(e=>e.source_name==='mitre-attack'&&e.external_id===techniqueId));
  if(objects.length!==1)throw Error('Missing or ambiguous ATT&CK technique '+techniqueId);
  const object=objects[0],ref=object.external_references.find(e=>e.external_id===techniqueId),source=catalog.sources.find(s=>s.id===record.sourceIds[0]);
  if(ref.url.replace(/\/$/,'')!==source.url.replace(/\/$/,''))throw Error('ATT&CK reference mismatch');
  source.title=object.name+', '+techniqueId;source.sourceVersion=object.x_mitre_version;source.modifiedAt=object.modified;source.stixId=object.id;source.reviewedAt=date;source.reviewType='automated_official_import';source.sourceHash=manifest.stix.sha256;
  record.upstream={stixId:object.id,externalId:techniqueId,version:object.x_mitre_version,modifiedAt:object.modified};
 }
 catalog.reviewCoverage=coverage;
 if(reviews&&manifest.review?.sha256)catalog.revision+='-review-'+manifest.review.sha256.slice(0,8);
 catalog.reviewedAt=[...catalog.sources.map(s=>s.reviewedAt),...catalog.records.filter(r=>r.upstream?.prerequisitesReviewed).map(r=>r.upstream.reviewedAt)].sort()[0];
 return catalog;
}

