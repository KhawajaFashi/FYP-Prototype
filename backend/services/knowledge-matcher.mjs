import semver from 'semver';
import {createHash} from 'node:crypto';
import {PackageError} from '../../shared/archive.mjs';

const protocol=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const same=(a,b)=>String(a||'').toLowerCase()===String(b||'').toLowerCase();
const condition=(id,label,status,evidence=[])=>({id,label,status,evidence});
const identity=e=>({name:e.name,packageName:e.packageName||null,version:e.version??null,kind:e.kind,source:e.source,confidence:e.confidence,evidence:e.evidence});

// Conservative numeric ranges: suffixes at a comparison boundary are uncertain,
// because an app's "-build" suffix is not necessarily a SemVer prerelease.
export function versionInRange(value,range){
 if(range.unknown===true||typeof value!=='string'||value.length>256)return null;
 const current=semver.parse(value.replace(/^[vV](?=\d)/,''));if(!current)return null;
 const expression=range.semver||(range.equal?'='+range.equal:[range.minInclusive?'>='+range.minInclusive:'',range.maxExclusive?'<'+range.maxExclusive:''].filter(Boolean).join(' '));
 if(!expression||!semver.validRange(expression))return null;
 const parsed=new semver.Range(expression);
 if(current.prerelease.length){
  for(const set of parsed.set)for(const comparator of set){const b=comparator.semver;if(typeof b==='object'&&b.major===current.major&&b.minor===current.minor&&b.patch===current.patch&&(!b.prerelease.length||b.version!==current.version))return null;}
 }
 const candidate=current.prerelease.length&&!expression.includes('-')?current.major+'.'+current.minor+'.'+current.patch:current.version;
 return semver.satisfies(candidate,expression,{includePrerelease:true});
}

export function validateKnowledgeInput(snapshot){
 if(snapshot?.schemaVersion!==1||!Array.isArray(snapshot.assets)||snapshot.assets.length>20||!Array.isArray(snapshot.links)||snapshot.links.length>500||!Array.isArray(snapshot.observations)||snapshot.observations.length>1200||!snapshot.runId||!Number.isFinite(Date.parse(snapshot.capturedAt)))throw new PackageError('A valid Phase 2 discovery snapshot is required.',409,'KNOWLEDGE_INPUT');
 const ids=new Set();
 for(const a of snapshot.assets){if(typeof a.id!=='string'||ids.has(a.id)||!Array.isArray(a.endpoints)||!Array.isArray(a.interfaces))throw new PackageError('Discovery asset evidence is invalid.',409,'KNOWLEDGE_INPUT');ids.add(a.id);}
 if(snapshot.links.some(l=>!ids.has(l.source)||!ids.has(l.target)))throw new PackageError('Discovery contains an unresolved topology link.',409,'KNOWLEDGE_INPUT');
 return snapshot;
}

function productMatch(asset,record,snapshot){
 const selector=record.selector,all=asset.software?.entries||[];
 const mentions=all.filter(e=>selector.names.some(n=>same(e.name,n)||same(e.packageName,n)));
 const entries=mentions.filter(e=>e.kind===selector.softwareKind&&e.source==='installed_package_metadata');
 const reasons=[],conditions=[];
 if(!entries.length){
  conditions.push(condition('product_identity','Installed product identity','unknown',mentions.map(identity)));
  return {status:'insufficient_information',conditions,reasons:['The required product identity is not established by installed package metadata. Image tags, roles and HTTP banners cannot establish it.']};
 }
 conditions.push(condition('product_identity','Installed product identity','supported',entries.map(identity)));
 const versions=[...new Set(entries.map(e=>e.version??null))];
 const match=record.upstream?.versionConflict||record.selector.mappingUncertain?null:versions.length===1?versionInRange(versions[0],selector.affected):null;
 conditions.push(condition('affected_version','Vendor affected-version condition',match===true?'supported':match===false?'not_supported':'unknown',entries.map(identity)));
 const prerequisites=record.requiredUnknowns.map(c=>({...condition(c.id,c.label,'unknown'),requirementSourceIds:record.sourceIds,reviewed:record.upstream?.prerequisitesReviewed===true,...(match===false?{evaluation:'not_evaluated_version_excluded'}:{})}));
 conditions.push(...prerequisites);
 if(record.upstream?.versionConflict)conditions.push(condition('source_version_consistency','Consistent vendor affected-version evidence','unknown',[{note:record.upstream.versionNote,sourceIds:record.sourceIds}]));
 if(match===false)return {status:'not_applicable',conditions,reasons:['The recorded installed version is outside this advisory\'s affected range. This does not establish that the application is free of other issues.']};
 if(match===null)return {status:'insufficient_information',conditions,reasons:[record.upstream?.versionConflict?'Vendor version fields conflict with the reviewed description; applicability requires clarification.':versions.length>1?'Conflicting installed versions require review.':record.selector.mappingUncertain?'The vendor package mapping is missing or unsupported; manual product review is required.':'The software version is missing, unsupported or ambiguous at the affected-range boundary.']};
 const incoming=snapshot.observations.filter(o=>o.assetId===asset.id&&o.state==='open'&&['HTTP','HTTPS'].includes(o.protocol?.name));
 conditions.push(condition('recorded_http_path','Recorded HTTP reachability from a lab source',incoming.length?'supported':'unknown',incoming.map(o=>({origin:o.originId,address:o.address,port:o.port,checkedAt:o.checkedAt}))));
 reasons.push('Product and affected-version metadata match; deployment/access prerequisites still need verification.');
 return {status:conditions.some(c=>c.status==='unknown')?'potentially_relevant':'conditions_verified',conditions,reasons};
}

function protocolMatch(asset,record,snapshot){
 const endpoints=asset.endpoints.filter(e=>protocol(e.protocol?.name)===protocol(record.selector.protocol));
 const evidence=endpoints.map(e=>({endpointId:e.id,address:e.address,port:e.port,protocol:e.protocol.name,functionCode:e.protocol.functionCode??null,exceptionCode:e.protocol.exceptionCode??null,evidence:e.protocol.evidence}));
 const passive=(snapshot.passive?.observations||[]).filter(o=>o.kind==='modbus'&&o.target===asset.id).slice(0,20);
 evidence.push(...passive.map(o=>({source:'Zeek',uid:o.uid,port:o.port,function:o.function,captureOrigin:o.captureOrigin,timestamp:o.timestamp,evidence:'Observed Modbus message; request/response direction and write authorization are not inferred'})));
 const conditions=[condition('protocol_response','Observed Modbus protocol evidence',evidence.length?'supported':'unknown',evidence)];
 for(const c of record.requiredUnknowns)conditions.push(condition(c.id,c.label,'unknown'));
 return {status:!evidence.length?'insufficient_information':record.requiredUnknowns.length?'potentially_relevant':'conditions_verified',conditions,reasons:[evidence.length?'Modbus has observed protocol evidence. Neither a read response nor a captured message establishes write support or unauthorized access.':'Port 502 is only a candidate; no protocol evidence established Modbus.']};
}

export function matchSecurityKnowledge(snapshot,catalog,{runId,capturedAt=new Date().toISOString()}={}){
 validateKnowledgeInput(snapshot);const results=[],unmatchedRecords=[];
 const qualityLimited=snapshot.isStale===true||snapshot.status!=='complete';
 for(const record of catalog.records){
  const before=results.length;
  function add(assetId,linkId,evaluation){
   if(qualityLimited&&evaluation.status==='conditions_verified'){
    evaluation.status='potentially_relevant';evaluation.conditions.push(condition('fresh_complete_input','Fresh, complete discovery evidence','unknown'));
   }
   const key=record.id+'|'+(linkId||assetId);
   results.push({id:createHash('sha256').update(key).digest('hex').slice(0,24),recordId:record.id,assetId,linkId:linkId||null,type:record.type,title:record.title,identifiers:record.identifiers,upstream:structuredClone(record.upstream||null),summary:record.summary,applicability:structuredClone(record.selector),...evaluation,possibleConsequence:record.possibleConsequence,verification:record.verification,sourceIds:record.sourceIds,vulnerabilityConfirmed:false,assessment:'context_only',inputQualification:qualityLimited?'historical_or_partial':'recorded_current'});
  }
  if(record.selector.kind==='product'){
   for(const asset of snapshot.assets){
    const mentioned=(asset.software?.entries||[]).some(e=>record.selector.names.some(n=>same(e.name,n)||same(e.packageName,n)));
    const unknownMainApp=asset.id===snapshot.scope?.applicationService&&!(asset.software?.entries||[]).some(e=>e.kind==='application'&&e.source==='installed_package_metadata');
    if(mentioned||unknownMainApp)add(asset.id,null,productMatch(asset,record,snapshot));
   }
  }else if(record.selector.kind==='protocol'){
   for(const asset of snapshot.assets.filter(a=>!a.management)){
    if(asset.endpoints.some(e=>protocol(e.protocol?.name)===protocol(record.selector.protocol))||asset.declaredPorts?.includes(record.selector.candidatePort)||asset.endpoints.some(e=>e.port===record.selector.candidatePort)||(snapshot.passive?.observations||[]).some(o=>o.kind==='modbus'&&o.target===asset.id))add(asset.id,null,protocolMatch(asset,record,snapshot));
   }
  }else{
   for(const link of snapshot.links.filter(l=>l.industrialPath)){
    const supported=link.evidence?.some(e=>e.kind==='probe'||e.kind==='connection'||e.kind==='passive_zeek');
    const conditions=[condition('industrial_link','Recorded industrial communication link',supported?'supported':'unknown',[{linkId:link.id,source:link.source,target:link.target,port:link.port,protocol:link.protocol,evidence:link.evidence}]),...record.requiredUnknowns.map(c=>condition(c.id,c.label,'unknown'))];
    add(link.target,link.id,{status:supported?'potentially_relevant':'insufficient_information',conditions,reasons:[supported?'Recorded link evidence makes communication-loss context relevant; interruption capability and its effects are not established.':'This link is configured only; working communication has not been established.']});
   }
  }
  if(results.length===before)unmatchedRecords.push({recordId:record.id,reason:'No matching product, candidate protocol or industrial link was present in this snapshot.'});
 }
 const counts=Object.fromEntries(['conditions_verified','potentially_relevant','not_applicable','insufficient_information'].map(s=>[s,results.filter(r=>r.status===s).length]));
 return {schemaVersion:1,status:qualityLimited?'historical_or_partial':'context_built',reportType:'security_knowledge',sandboxId:snapshot.sandboxId,runId,capturedAt,
  discovery:{runId:snapshot.runId,capturedAt:snapshot.capturedAt,inventoryFingerprint:snapshot.inventoryFingerprint,status:snapshot.status,isStale:snapshot.isStale===true,staleReason:snapshot.staleReason||null},
  catalog:{revision:catalog.revision,hash:catalog.hash,reviewedAt:catalog.reviewedAt,reviewAfterDays:catalog.reviewAfterDays,importedAt:catalog.importedAt||null,upstream:catalog.upstream||null,reviewCoverage:catalog.reviewCoverage||null},
  assets:structuredClone(snapshot.assets),networks:structuredClone(snapshot.networks||[]),links:structuredClone(snapshot.links),
  results,unmatchedRecords,sources:catalog.sources,summary:{records:catalog.records.length,assets:snapshot.assets.length,matches:results.length,...counts,confirmedVulnerabilities:0},
  boundaries:{aiPlanning:false,attackExecution:false,networkProbing:false,arbitraryTargets:false,exhaustiveVulnerabilityCoverage:false},
  limitations:['Match conditions met means the record\'s applicability checks are supported, not that a vulnerability or attack succeeded.','Software metadata and service headers are reported evidence, not authenticated binary provenance.','No attacker starting position, credentials, write authorization or transitive attack path is inferred.','Configured links, protocol probes and Zeek observations retain their original evidence types.','This reviewed starter catalog covers the fixed FUXA/Modbus lab; no match is not a clean bill of health.']};
}
