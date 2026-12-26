import {selectJoernEvidence} from './planning-code-evidence.mjs';
import {PackageError} from '../../shared/archive.mjs';

export const CONTEXT_LIMITS={modelWindow:8192,outputReserve:1000,systemSchemaReserve:700,safetyReserve:300,inputEstimateLimit:5800,bytesPerEstimatedToken:3};
const size=value=>Buffer.byteLength(JSON.stringify(value));
const measure=value=>({bytes:size(value),estimatedTokens:Math.ceil(size(value)/CONTEXT_LIMITS.bytesPerEstimatedToken)});
const takeEvidence=entries=>{const kinds=new Set();return (entries||[]).filter(e=>{if(kinds.has(e.kind))return false;kinds.add(e.kind);return true;}).slice(0,4).map(e=>({kind:e.kind,origin:e.origin,checkedAt:e.checkedAt,uid:e.uid,detail:e.detail}));};

export function budgetPlanningContext(context,knowledge){
 const out=structuredClone(context),selected=new Set(context.request.targetAssetIds);
 const original={bytes:size(context),candidates:out.candidates.length,securityRecords:out.securityContext.length};
 const focus=knowledge.codeContext&&context.request.objective==='control_authorization'?new Set(['uploaded-application','modbus-conduit','plc',context.request.originAssetId]):selected;
 out.candidates=out.candidates.filter(c=>focus.has(c.targetAssetId)&&(!c.affectedAssetIds||c.affectedAssetIds.every(id=>selected.has(id))));
 if(knowledge.codeContext&&context.request.objective==='control_authorization')out.candidates=out.candidates.filter(c=>c.action!=='review_link_dependency'&&!(c.action==='assess_read_access'&&c.targetAssetId==='uploaded-application')&&!(c.action==='review_evidence'&&c.targetAssetId==='modbus-conduit'));
 if(out.candidates.some(c=>c.action==='propose_application_control_test'))out.candidates=out.candidates.filter(c=>!['propose_parameter_test','review_evidence'].includes(c.action));
 out.assets=out.assets.filter(a=>focus.has(a.id)||a.id===context.request.originAssetId);out.links=out.links.filter(l=>focus.has(l.source)&&focus.has(l.target));out.knownReachablePaths=out.knownReachablePaths.filter(p=>focus.has(p.target));
 const actionPriority=context.request.objective==='communication_resilience'?{review_link_dependency:0,propose_link_failure_test:1,review_evidence:2,assess_read_access:3,propose_parameter_test:4}:{propose_application_control_test:0,propose_parameter_test:0,propose_link_failure_test:1,assess_read_access:2,review_evidence:3,review_link_dependency:4};
 const priority=c=>actionPriority[c.action]??9;
 if(out.candidates.length>12)out.candidates=out.candidates.slice().sort((a,b)=>priority(a)-priority(b)||a.id.localeCompare(b.id)).slice(0,12);
 out.links=out.links.map(l=>{const evidence=knowledge.links.find(x=>x.id===l.id)?.evidence||[];return {...l,evidenceKinds:[...new Set(evidence.map(e=>e.kind))],evidence:takeEvidence(evidence).filter(e=>e.kind==='passive_zeek'||e.kind==='probe').map(({kind,origin,checkedAt,uid})=>({kind,origin,checkedAt,uid}))};});
 const descriptions={review_evidence:'Review facts and missing prerequisites.',assess_read_access:'Propose a read-access assessment; actor permission is unknown.',review_link_dependency:'Review a link; not an attacker pivot.',propose_parameter_test:'Blocked parameter-test proposal; requires verified prerequisites and separate execution approval.',propose_link_failure_test:'Blocked failure-test proposal; requires recovery and separate execution approval.'};
 out.actionDescriptions=Object.fromEntries(out.candidates.map(c=>[c.action,descriptions[c.action]]));
 out.candidates.forEach(c=>{delete c.description;});
 out.securityContext=out.securityContext.map(r=>{const original=knowledge.results.find(x=>x.id===r.id);return {...r,summary:r.summary.slice(0,150),reasons:original.reasons||[],applicability:original.applicability||null,conflict:original.upstream?.versionNote||null,conditions:r.conditions.map((c,index)=>({...c,...(original.conditions[index]?.evaluation?{evaluation:original.conditions[index].evaluation}:{}),evidence:(original.conditions[index]?.evidence||[]).slice(0,1)}))};});
 const allRows=out.securityContext;
 out.securityContext=out.securityContext.filter(r=>context.request.objective==='communication_resilience'?r.recordId==='ICS-COMMUNICATION-DEPENDENCY'||/MODBUS/.test(r.recordId):context.request.objective==='control_authorization'?r.recordId!=='ICS-COMMUNICATION-DEPENDENCY':true);
 // Repeated applicability/unknown conditions share a record; asset/link evidence remains separately referenced.
 const groups=new Map();
 for(const row of out.securityContext){
  const key=JSON.stringify([row.recordId,row.status,row.conditions.map(c=>({label:c.label,status:c.status,evaluation:c.evaluation})),row.conflict]);
  const current=groups.get(key);if(current){current.relatedAssessmentIds.push(row.id);}else groups.set(key,{...row,relatedAssessmentIds:[row.id]});
 }
 out.securityContext=[...groups.values()];
 out.securityContext.forEach(r=>{delete r.summary;}); // Record descriptions remain in knowledge; full applicability reasons stay here.
 const sourceIds=new Set([...out.securityContext.flatMap(r=>r.sourceIds),...out.candidates.flatMap(c=>c.sourceIds)]);
 out.sources=(knowledge.sources||[]).filter(s=>sourceIds.has(s.id)).map(s=>({id:s.id,title:s.title,url:s.url,publisher:s.publisher,reviewedAt:s.reviewedAt,sha256:s.sha256||s.sourceHash||s.contentHash||null}));
 if(knowledge.discoveryEvidence){const e=knowledge.discoveryEvidence;const active=e.active.filter(o=>focus.has(o.assetId)&&o.originId===context.request.originAssetId).sort((a,b)=>(b.state==='open')-(a.state==='open')).slice(0,2),passive=e.passive.filter(o=>focus.has(o.source)&&focus.has(o.target)).filter((o,i,a)=>a.findIndex(x=>x.kind===o.kind&&x.source===o.source&&x.target===o.target)===i).slice(0,2);out.discoveryEvidence={passiveEngine:e.passiveEngine,engines:e.engines.filter((e,i,a)=>a.findIndex(x=>x.name===e.name&&x.version===e.version)===i),captureEndedAt:e.captureEndedAt,activeStartedAt:e.activeStartedAt,active,passive,sampleOmissions:{active:e.active.length-active.length,passive:e.passive.length-passive.length},limitations:e.limitations};}
 if(knowledge.codeContext){
  const c=knowledge.codeContext;
  if(!c.available||c.isStale||c.catalogHash!==knowledge.catalog.hash||c.discoveryRunId!==knowledge.discovery.runId)throw new PackageError('Analyze matching FUXA source and rebuild current security context before code-aware planning.',409,'PLANNING_CODE_UNAVAILABLE');
  const ids=context.request.objective==='communication_resilience'?['industrial_read']:context.request.objective==='control_authorization'?['native_control']:['http_read'];
  const paths=c.paths.filter(p=>ids.includes(p.id));const refs=new Set(paths.flatMap(p=>p.nodeIds));
  out.codeContext={schemaVersion:2,engine:c.engine,graphEvidence:selectJoernEvidence(c,refs),analysisRunId:c.analysisRunId,sourceId:c.sourceId,sourceVersion:c.source.version,sourceOrigin:c.source.origin,sourceManifestHash:c.source.manifestHash,runtimeVerification:c.runtime.fileVerification,inputFingerprint:c.inputFingerprint,catalogHash:c.catalogHash,discoveryRunId:c.discoveryRunId,
   pathInterpretation:paths[0]?.relationships,unresolved:[...new Set(paths.flatMap(p=>p.unresolved))],
   paths:paths.map(p=>({id:p.id,status:p.status,steps:p.steps?.map((s,i)=>({id:s.nodeId,label:s.label,certainty:s.certainty,fileRef:'f'+[...new Set(paths.flatMap(p=>p.provenance.map(r=>r.file)))].indexOf(p.provenance[i].file),line:p.provenance[i].startLine,cpgNodeId:p.provenance[i].cpgNodeId}))})),
   files:[...new Map(paths.flatMap(p=>p.provenance.map(r=>[r.file,{path:r.file,sha256:r.fileHash}]))).values()].map((f,i)=>({id:'f'+i,...f})),
   configuration:{packageHash:c.configuration.packageConfigurationHash,settingsHash:c.configuration.settingsHash,overrideHash:c.configuration.overrideHash,projectHash:c.configuration.projectHash,projectDatabaseHash:c.configuration.projectDatabase?.databaseHash,facts:c.configuration.settingsFacts,tank:c.configuration.tank?{type:c.configuration.tank.type,enabled:c.configuration.tank.enabled,address:c.configuration.tank.address,port:c.configuration.tank.port,bindings:c.configuration.tank.bindings}:null,qualification:c.configuration.qualification},
   correlations:c.correlations.filter(l=>focus.has(l.source)&&focus.has(l.target)&&l.sourcePathIds.some(id=>ids.includes(id))).map(l=>({linkId:l.linkId,sourcePathIds:l.sourcePathIds,qualification:l.qualification})),
   snippets:c.snippets.filter(s=>refs.has(s.nodeId)).map(s=>({nodeId:s.nodeId,certainty:s.certainty,file:s.reference.file,line:s.reference.startLine,snippet:s.snippet.slice(0,250)})).slice(0,4),retrievalHash:c.retrievalHash,limitations:['Server JavaScript only; client, dependencies and full alias/taint flow excluded. No vulnerability finding or actor permission inferred. Source is an image-file snapshot, not an established Git commit.']};
 }
 // Exclusion IDs are retained. Repeated exclusion prose is represented once.
 out.excludedKnowledge=out.excludedKnowledge.map(({recordId})=>({recordId}));out.exclusionRule='All excludedKnowledge records are outside recorded applicability; never use them as attack premises. An exclusion is not overall safety. Detailed assessments are bound by knowledgeRunId.';
 const reduction={schemaVersion:1,method:'deterministic_objective_regions',limits:CONTEXT_LIMITS,estimateMethod:'UTF-8 JSON bytes / 3 calibrated estimate, not exact tokenization. Actual provider token counts recorded.',original,omitted:{candidateIds:context.candidates.filter(c=>!out.candidates.some(x=>x.id===c.id)).map(c=>c.id),securityAssessmentIds:allRows.filter(r=>!out.securityContext.some(x=>x.relatedAssessmentIds.includes(r.id))).map(r=>r.id),recordDescriptions:true,sourceFiles:knowledge.codeContext?knowledge.codeContext.source.files.length:0,codePathIds:knowledge.codeContext?.paths.filter(p=>!out.codeContext?.paths.some(x=>x.id===p.id)).map(p=>p.id)||[],fullGraphNodes:knowledge.codeContext?.coverage.nodes||0,rawPacketPayloads:true,sourceComments:true},retrieval:'Recorded node IDs only, maximum eight; no paths, shell or model tools',criticalUnknownsPreserved:true};
 out.contextReduction=reduction;
 reduction.unknownQualification='Included unknowns retained; omitted records remain in saved knowledge.';
 if(out.codeContext){out.securityContext.forEach(r=>r.conditions.forEach(c=>{delete c.evidence;}));reduction.omitted.conditionEvidenceExamples=true;}
 const within=()=>measure(out).bytes+(reduction.measurement?0:96)<=CONTEXT_LIMITS.inputEstimateLimit*CONTEXT_LIMITS.bytesPerEstimatedToken;
 if(!within()&&out.codeContext?.graphEvidence.edges.length>1){const g=out.codeContext.graphEvidence;g.omittedEdges+=g.edges.length-1;g.edges=g.edges.slice(0,1);const refs=new Set(g.edges.flatMap(e=>[e.source,e.target]));g.nodes=g.nodes.filter(n=>refs.has(n.id));}
 if(!within()&&out.codeContext){reduction.omitted.snippets=out.codeContext.snippets.slice(1).map(s=>s.nodeId);out.codeContext.snippets=out.codeContext.snippets.slice(0,1);}
 if(!within()&&out.discoveryEvidence){const d=out.discoveryEvidence;d.sampleOmissions.active+=Math.max(0,d.active.length-1);d.sampleOmissions.passive+=Math.max(0,d.passive.length-1);d.active=d.active.slice(0,1);d.passive=d.passive.slice(0,1);}
 if(!within()){
  const before=out.candidates;out.candidates=out.candidates.slice().sort((a,b)=>priority(a)-priority(b)||a.id.localeCompare(b.id)).slice(0,6);reduction.omitted.candidateIds.push(...before.filter(c=>!out.candidates.includes(c)).map(c=>c.id));
 }
 if(!within()){
  // Supporting examples may be retrieved; the status, explanation, conflict and every unknown condition stay.
  reduction.omitted.conditionEvidenceExamples=true;
  out.securityContext.forEach(r=>r.conditions.forEach(c=>{delete c.evidence;}));
 }
 if(!within()){
  const definitions={},ids=new Map();
  for(const c of out.candidates){c.prerequisiteRefs=c.prerequisites.map(text=>{if(!ids.has(text)){const id='p'+(ids.size+1);ids.set(text,id);definitions[id]=text;}return ids.get(text);});delete c.prerequisites;}
  out.prerequisiteDefinitions=definitions;reduction.sharedPrerequisites=true;
 }
 if(!within()){
  const extra=out.links.filter(l=>!knowledge.links.find(x=>x.id===l.id)?.industrialPath);
  out.links=out.links.filter(l=>!extra.includes(l));reduction.omitted.nonindustrialLinkIds=extra.map(l=>l.id);
 }
 if(!within()&&out.codeContext){const c=out.codeContext.configuration;for(const key of ['packageHash','settingsHash','overrideHash','projectHash','projectDatabaseHash'])delete c[key];c.snapshotIdentity='Bound by inputFingerprint and saved knowledgeRunId';reduction.omitted.configurationHashDetails=true;reduction.omitted.snippets=out.codeContext.snippets.map(s=>s.nodeId);out.codeContext.snippets=[];}
 if(!within()&&out.discoveryEvidence){const d=out.discoveryEvidence;d.sampleOmissions.active+=d.active.length;d.sampleOmissions.passive+=d.passive.length;d.active=[];d.passive=[];reduction.omitted.discoveryExamples=true;}
 // Remaining reductions remove duplicate examples/labels, never unknown conditions or reachability rules.
 if(!within()){
  reduction.omitted.linkEvidenceExamples=out.links.filter(l=>l.evidence?.length).map(l=>l.id);out.links.forEach(l=>delete l.evidence);
  out.candidateDefaults={originAssetId:context.request.originAssetId};for(const c of out.candidates){if(c.originAssetId===out.candidateDefaults.originAssetId)delete c.originAssetId;for(const key of ['endpointId','linkId'])if(c[key]===null)delete c[key];}
  reduction.sharedCandidateOrigin=true;
 }
 if(!within()&&out.codeContext&&context.request.objective==='attack_surface'){delete out.codeContext.configuration.tank;reduction.omitted.industrialTagConfiguration=true;}
 if(!within()){out.sources=out.sources.map(({id,url,sha256})=>({id,url,sha256}));reduction.omitted.sourceDisplayMetadata=true;}
 if(!within()){
  const definitions={},ids=new Map();for(const a of out.assets)a.software=a.software.map(sw=>{const key=JSON.stringify(sw);if(!ids.has(key)){const id='sw'+(ids.size+1);ids.set(key,id);definitions[id]=sw;}return {ref:ids.get(key)};});out.softwareDefinitions=definitions;reduction.sharedSoftware=true;
  // Numeric accounting policy stays in code; the model needs the measurement and disclosed omissions.
  delete reduction.limits;delete reduction.estimateMethod;delete reduction.original;delete reduction.retrieval;
 }
 if(!within()){
  out.knownReachablePaths.forEach(p=>p.evidence='Successful Phase 2 probe; actor authorization unknown');
  out.exclusionRule='Excluded records are outside applicability, not overall safety; never use them as attack premises.';
  for(const [key,value] of Object.entries(reduction.omitted))if(Array.isArray(value)&&!value.length)delete reduction.omitted[key];
 }
 reduction.measurement=measure(out);
 // Fixed-width accounting stabilizes bytes after adding the measurement itself.
 for(let i=0;i<3;i++)reduction.measurement=measure(out);
 if(!within()){const error=new PackageError(`The required facts and unknowns exceed the measured planner budget (${measure(out).bytes} bytes). Narrow the targets; no critical uncertainty was silently removed.`,409,'PLANNING_LIMIT');error.budgetBreakdown=Object.fromEntries(Object.entries(out).map(([k,v])=>[k,size(v)]));throw error;}
 for(let i=0;i<3;i++)reduction.measurement=measure(out);
 if(!within())throw new PackageError('Narrow the selected planning scope to fit the reserved model window.',409,'PLANNING_LIMIT');
 return out;
}
