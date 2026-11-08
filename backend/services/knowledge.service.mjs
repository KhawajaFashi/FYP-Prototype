import {randomUUID} from 'node:crypto';
import {KnowledgeModel} from '../models/knowledge.model.mjs';
import {loadKnowledgeCatalog} from './knowledge-catalog.mjs';
import {matchSecurityKnowledge} from './knowledge-matcher.mjs';

export class KnowledgeService {
 constructor(model,runtime,discovery){
  this.model=model;this.runtime=runtime;this.discovery=discovery;
  this.store=new KnowledgeModel(model);this.loadCatalog=loadKnowledgeCatalog;
 }
 build(id){return this.runtime.operation(id,'building_knowledge',()=>this.buildNow(id));}
 async buildNow(id){
  const [snapshot,catalog]=await Promise.all([this.discovery.latest(id),this.loadCatalog()]);
  const report=matchSecurityKnowledge(snapshot,catalog,{runId:randomUUID()});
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
  const sourceReviewOverdue=Date.now()-Date.parse(catalog.reviewedAt)>catalog.reviewAfterDays*86400000;
  if(sourceReviewOverdue)staleReasons.push('catalog_review_overdue');
  return {...report,isStale:staleReasons.length>0,staleReasons,sourceReviewOverdue};
 }
 async latest(id){
  const report=await this.store.latest(id),catalog=await this.loadCatalog();
  let snapshot=null;try{snapshot=await this.discovery.latest(id);}catch{}
  return this.qualify(report,snapshot,catalog);
 }
 history(id){return this.store.history(id);}
}
