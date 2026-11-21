// Projects Joern facts for the UI. It does not parse source or resolve call targets.
import {digest,ANALYSIS_ENGINE_VERSION} from './application-graph.mjs';
import {PackageError} from '../../shared/archive.mjs';
const communication=new Set(['connectTCP','readHoldingRegisters','readCoils','readDiscreteInputs','readInputRegisters','writeCoil','writeRegister','writeRegisters']);
export function projectJoernGraph(facts,files,identity,{maxNodes=3000,maxEdges=6000}={}){
 if(!Array.isArray(facts.nodes)||!Array.isArray(facts.edges)||facts.nodes.length>100000||facts.edges.length>500000)throw new PackageError('Joern graph facts exceed their supported shape or size.',409,'JOERN_EVIDENCE');
 const raw=new Map(facts.nodes.map(n=>[String(n.id),n]));if(raw.size!==facts.nodes.length)throw new PackageError('Duplicate Joern node identity.',409,'JOERN_EVIDENCE');
 const parents=new Map(),children=new Map(),calls=new Map(),refs=[];for(const e of facts.edges){const a=String(e.source),b=String(e.target);if(!raw.has(a)||!raw.has(b))throw new PackageError('Dangling Joern relationship.',409,'JOERN_EVIDENCE');if(e.label==='AST'){parents.set(b,a);if(!children.has(a))children.set(a,[]);children.get(a).push(b);}if(e.label==='CALL'){if(!calls.has(a))calls.set(a,[]);calls.get(a).push(b);}if(e.label==='REF'&&raw.get(a).label==='METHOD_REF'&&raw.get(b).label==='METHOD')refs.push([a,b]);}
 const fileMap=new Map(files.map(f=>[f.path,f]));
 const ownerFile=n=>{const seen=new Set();while(n&&!seen.has(String(n.id))){seen.add(String(n.id));if(fileMap.has(n.p?.FILENAME))return n.p.FILENAME;if(n.label==='FILE'&&fileMap.has(n.p?.NAME))return n.p.NAME;n=raw.get(parents.get(String(n.id)));}return null;};
 const displayNames=new Map();for(const [ref,target] of refs){const parent=raw.get(parents.get(ref));if(parent?.p?.NAME==='<operator>.assignment'){const lhs=(children.get(String(parent.id))||[]).map(id=>raw.get(id)).find(n=>n.p?.ARGUMENT_INDEX===1)?.p?.CODE;if(typeof lhs==='string'&&/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(lhs))displayNames.set(target,lhs);}}
 const nodes=[],selected=new Map();let omittedNodes=0,omittedEdges=0;
 for(const n of facts.nodes){const file=ownerFile(n),p=n.p||{},id=String(n.id);if(!file)continue;let kind,label;
  if(n.label==='FILE'){kind='module';label=file;}
  else if(n.label==='METHOD'&&!p.IS_EXTERNAL&&Number.isInteger(p.LINE_NUMBER)){kind='function';label=displayNames.get(id)||p.NAME;}
  else if(n.label==='CALL'&&!String(p.NAME).startsWith('<operator>')&&Number.isInteger(p.LINE_NUMBER)){
   kind='call';label=p.NAME;const args=(children.get(id)||[]).map(id=>raw.get(id));const first=args.find(a=>a.p?.ARGUMENT_INDEX===1),literal=typeof first?.p?.CODE==='string'?first.p.CODE.match(/^["'](\/[A-Za-z0-9_\/-]+)["']$/)?.[1]:null;
   if(['get','post','put','delete','patch'].includes(p.NAME)&&literal){kind='http_route';label=p.NAME.toUpperCase()+' '+literal;}
   else if(p.NAME==='on'&&String(p.CODE).startsWith('socket.on(')){kind='socket_event';label=first?.p?.CODE||'Unresolved socket event';}
   else if(communication.has(p.NAME)){kind='communication';const head=String(p.CODE).split('(')[0];label=/^[\w$.]+$/.test(head)?head:p.NAME;}
   else if(/auth|permission|secure/i.test(p.NAME)){kind='security_check';}
  }else continue;
  if(nodes.length>=maxNodes){omittedNodes++;continue;}
  const targets=(calls.get(id)||[]).map(t=>raw.get(t)).map(t=>({cpgNodeId:String(t.id),name:String(t.p?.NAME||'').slice(0,160),external:t.p?.IS_EXTERNAL===true}));
  const item={id:'n'+String(nodes.length+1).padStart(4,'0'),kind,label:String(label).slice(0,180),certainty:n.label==='CALL'?'call_site_only':'static',provenance:{sourceId:identity.id,file,fileHash:fileMap.get(file).sha256,startLine:p.LINE_NUMBER||1,endLine:p.LINE_NUMBER_END||p.LINE_NUMBER||1,startColumn:p.COLUMN_NUMBER||0,method:'Joern CPG '+n.label,cpgNodeId:id},joern:{nodeType:n.label,dispatchType:p.DISPATCH_TYPE||null,targets}};
  if(kind==='communication')item.operation=/^write/.test(p.NAME)?'control':/^read/.test(p.NAME)?'read':'connection';nodes.push(item);selected.set(id,item);
 }
 const edges=[];function edge(a,b,kind,witness,note){if(!selected.has(a)||!selected.has(b))return;if(edges.length>=maxEdges){omittedEdges++;return;}const source=selected.get(a),target=selected.get(b);edges.push({id:'e'+edges.length,source:source.id,target:target.id,kind,certainty:kind==='calls'?'joern_candidate_target':'static_structure',provenance:{...source.provenance,method:'Joern CPG '+witness.type},joernEvidence:witness,note});}
 for(const [a,targets] of calls)for(const b of targets)edge(a,b,'calls',{type:'CALL',source:a,target:b},'Joern-resolved candidate target, not proof of runtime execution or permission.');
 for(const [id] of selected){let p=parents.get(id),chain=[id],seen=new Set(chain);while(p&&!seen.has(p)){seen.add(p);chain.push(p);if(selected.has(p)){edge(p,id,'contains',{type:'AST',path:chain.reverse()},'Joern AST ancestry projected over intermediate syntax nodes; containment is not a function call.');break;}p=parents.get(p);}}
 for(const [ref,target] of refs){let p=parents.get(ref),seen=new Set();while(p&&!seen.has(p)){seen.add(p);if(selected.has(p)){edge(p,target,'references_method',{type:'REF',source:ref,target,astAncestor:p},'Joern method reference inside this syntax node; callback registration does not prove invocation.');break;}p=parents.get(p);}}
 const meta=facts.nodes.find(n=>n.label==='META_DATA');
 return {schemaVersion:1,graphVersion:'joern-application-graph-v1',analyzerVersion:ANALYSIS_ENGINE_VERSION,joernVersion:facts.toolVersion||null,nodes,edges,coverage:{files:new Set(nodes.map(n=>n.provenance.file)).size,nodes:nodes.length,edges:edges.length,rawNodes:facts.rawCounts?.nodes||facts.nodes.length,rawEdges:facts.rawCounts?.edges||facts.edges.length,omittedNodes,omittedEdges,complete:false,includedRepresentations:['AST ancestry','CALL targets','REF method references'],excludedRepresentations:['Full CFG/DDG display','Dependencies not included in the selected source snapshot','Client TypeScript']},limitations:[{reason:'Joern analyzes eleven selected JavaScript server files. The UI is a bounded projection of its CPG; the complete CPG artifact is retained.'},{reason:'CALL targets are static candidates. External stubs, dynamic device dispatch and effective authorization remain unresolved. No full taint-flow or complete execution-chain claim is made.'}]};
}
