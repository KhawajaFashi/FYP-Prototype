import {createHash} from 'node:crypto';
import {PackageError} from '../../shared/archive.mjs';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail=()=>{throw new PackageError('Rebuild Analysis with current Joern graph evidence before planning.',409,'PLANNING_CODE_UNAVAILABLE');};

// Retrieve actual adjacent CPG relationships, never join the reviewed locations into a call chain.
export function joernPlanningEvidence(analysis){
 const graph=analysis.graph,selected=new Set(analysis.paths.flatMap(p=>p.nodeIds)),edges=[];
 for(const id of selected){
  const edge=graph.edges.find(e=>e.source===id&&e.kind==='calls'&&e.joernEvidence)||graph.edges.find(e=>e.source===id&&e.joernEvidence);
  if(edge&&!edges.some(e=>e.id===edge.id))edges.push(edge);
 }
 const bounded=edges.slice(0,24),needed=new Set(bounded.flatMap(e=>[e.source,e.target]));
 const body={sourceId:analysis.source.id,graphVersion:graph.graphVersion,
  nodes:graph.nodes.filter(n=>needed.has(n.id)).map(n=>({id:n.id,label:n.label,certainty:n.certainty,provenance:n.provenance})),
  edges:bounded.map(e=>({id:e.id,source:e.source,target:e.target,kind:e.kind,certainty:e.certainty,joernEvidence:e.joernEvidence})),
  omittedEdges:graph.edges.length-bounded.length};
 return structuredClone({...body,sha256:hash(body)});
}

export function selectJoernEvidence(code,refs){
 const evidence=code.graphEvidence;if(!evidence||code.engine?.name!=='Joern'||code.engine.sourceId!==code.sourceId)fail();
 const {sha256,...body}=evidence;
 if(hash(body)!==sha256||body.sourceId!==code.sourceId||body.graphVersion!=='joern-application-graph-v1')fail();
 const byId=new Map(body.nodes.map(n=>[n.id,n])),files=new Map(code.source.files.map(f=>[f.path,f.sha256]));
 for(const e of body.edges){
  const a=byId.get(e.source),b=byId.get(e.target);
  for(const n of [a,b])if(!n||n.provenance.sourceId!==code.sourceId||files.get(n.provenance.file)!==n.provenance.fileHash||!n.provenance.cpgNodeId)fail();
  const proof=e.joernEvidence;
  if(!proof||!['CALL','AST','REF'].includes(proof.type))fail();
  if(proof.type==='AST'&&(!Array.isArray(proof.path)||proof.path[0]!==a.provenance.cpgNodeId||proof.path.at(-1)!==b.provenance.cpgNodeId))fail();
  if(proof.type==='REF'&&(proof.astAncestor!==a.provenance.cpgNodeId||proof.target!==b.provenance.cpgNodeId))fail();
  if(proof.type==='CALL'&&(proof.source!==a.provenance.cpgNodeId||proof.target!==b.provenance.cpgNodeId))fail();
 }
 const edges=body.edges.filter(e=>refs.has(e.source)||refs.has(e.target)).slice(0,3),needed=new Set(edges.flatMap(e=>[e.source,e.target]));
 return {sha256,graphVersion:body.graphVersion,
  nodes:body.nodes.filter(n=>needed.has(n.id)).map(n=>({id:n.id,label:n.label,cpgNodeId:n.provenance.cpgNodeId,file:n.provenance.file,line:n.provenance.startLine})),edges,
  omittedEdges:body.omittedEdges+body.edges.length-edges.length,
  qualification:'Sampled Joern CALL/AST/REF facts only. Static candidate targets and syntax/reference edges are not runtime execution, authorization, taint flow or a complete call chain. Missing edges remain unknown.'};
}
