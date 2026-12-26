import {randomUUID} from 'node:crypto';
import {KnowledgeModel} from '../models/knowledge.model.mjs';
import {loadKnowledgeCatalog} from './knowledge-catalog.mjs';
import {matchSecurityKnowledge} from './knowledge-matcher.mjs';
import {enrichKnowledge} from './application-analysis.service.mjs';

export class KnowledgeService {
 constructor(model,runtime,discovery,analysis=null){
  this.model=model;this.runtime=runtime;this.discovery=discovery;
  this.store=new KnowledgeModel(model);this.loadCatalog=loadKnowledgeCatalog;
  this.analysis=analysis;
 }
 build(id){return this.runtime.operation(id,'building_knowledge',()=>this.buildNow(id));}
 async buildNow(id){
  const [snapshot,catalog]=await Promise.all([this.discovery.latest(id),this.loadCatalog()]);
  let report=matchSecurityKnowledge(snapshot,catalog,{runId:randomUUID()});
  report.discoveryEvidence={passiveEngine:{name:snapshot.passive?.engine||null,version:snapshot.passive?.version||null},engines:snapshot.scope?.engines||[],activeStartedAt:snapshot.activeStartedAt||null,captureEndedAt:snapshot.passive?.captureEndedAt||null,active:(snapshot.observations||[]).slice(0,120).map(o=>({originId:o.originId,assetId:o.assetId,address:o.address,port:o.port,state:o.state,engine:o.engine,checkedAt:o.checkedAt,protocol:o.protocol?.name})),passive:(snapshot.passive?.observations||[]).slice(0,120).map(o=>({kind:o.kind,source:o.source,target:o.target,port:o.port,uid:o.uid,function:o.function,captureOrigin:o.captureOrigin,timestamp:o.timestamp})),limitations:['Bounded samples of normal traffic and active checks are separate. Silence does not prove isolation; reachability does not prove actor permission.']};
  report.discoveryEvidence.coverage=snapshot.evidenceCoverage||null;
  if(this.analysis){
   let analysis;try{analysis=await this.analysis.latest(id);}catch(error){if(!['NO_ANALYSIS','ENOENT'].includes(error.code))throw error;}
   if(!analysis||analysis.isStale)analysis=await this.analysis.analyzeNow(id);
   const preferred=['isSocketWriteAuthorized','client.readHoldingRegisters','client.writeCoil','POST /api/setTagValue'];
   const selected=analysis.graph.nodes.filter(n=>preferred.includes(n.label)).map(n=>n.id).slice(0,8);
   const retrieval=selected.length?await this.analysis.retrieve(id,{nodeIds:selected}):null;
   report=enrichKnowledge(report,analysis,retrieval);
  }
  await this.store.save(id,report);
  await this.runtime.recordEvent(id,'knowledge_built',{runId:report.runId,discoveryRunId:snapshot.runId,catalogRevision:catalog.revision,summary:report.summary});
  return this.qualify(report,snapshot,catalog);
 }
 qualify(report,snapshot,catalog){
  const staleReasons=[];
  if(!snapshot)staleReasons.push('discovery_unavailable');
  else{
   if(snapshot.runId!==report.discovery.runId)staleReasons.push('newer_discovery');
   if(snapshot.isStale)staleReasons.push(snapshot.staleReason||'discovery_stale');
   if(snapshot.status!=='complete')staleReasons.push('partial_discovery');
  }
  if(report.catalog.hash!==catalog.hash)staleReasons.push('catalog_changed');
  if(catalog.reviewCoverage?.needsReview.length)staleReasons.push('advisory_reviews_incomplete');
  if(this.analysis&&!report.codeContext)staleReasons.push('code_analysis_required');
  const sourceReviewOverdue=Date.now()-Date.parse(catalog.reviewedAt)>catalog.reviewAfterDays*86400000;
  if(sourceReviewOverdue)staleReasons.push('catalog_review_overdue');
  return {...report,isStale:staleReasons.length>0,staleReasons,sourceReviewOverdue,discoveryStaleReason:snapshot?.staleReason||null};
 }
 async latest(id){
  const report=await this.store.latest(id),catalog=await this.loadCatalog();
  let snapshot=null;try{snapshot=await this.discovery.latest(id);}catch{}
  const qualified=this.qualify(report,snapshot,catalog);
  if(this.analysis&&report.codeContext){try{const analysis=await this.analysis.latest(id);qualified.analysisValidation={runId:analysis.runId,inputFingerprint:analysis.inputFingerprint,staleReasons:analysis.staleReasons||[]};if(analysis.isStale||analysis.runId!==report.codeContext.analysisRunId)qualified.staleReasons.push('application_analysis_changed');}catch{qualified.staleReasons.push('application_analysis_unavailable');}qualified.isStale=qualified.staleReasons.length>0;}
  return qualified;
 }
 history(id){return this.store.history(id);}
}
