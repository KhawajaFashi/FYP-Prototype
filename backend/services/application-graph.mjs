import {parse} from 'acorn';
import * as walk from 'acorn-walk';
import {createHash} from 'node:crypto';
import path from 'node:path';

export const digest=value=>createHash('sha256').update(typeof value==='string'||Buffer.isBuffer(value)?value:JSON.stringify(value)).digest('hex');
export const ANALYSIS_ENGINE_VERSION='fuxa-source-analysis-v2';
const SAFE=/^[a-zA-Z0-9_./:@ -]{1,180}$/;
export function expression(n){
 if(!n)return '';if(n.type==='Identifier')return n.name;if(n.type==='ThisExpression')return 'this';
 if(n.type==='MemberExpression')return expression(n.object)+(n.computed?'[*]':'.'+expression(n.property));
 return n.type==='Literal'&&typeof n.value==='string'&&SAFE.test(n.value)?n.value:'<dynamic>';
}
const fun=n=>['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(n.type);
const communication=new Set(['connectTCP','readHoldingRegisters','readCoils','readDiscreteInputs','readInputRegisters','writeCoil','writeRegister','writeRegisters']);
const clip=s=>String(s).slice(0,180);

// Parses text only. Never imports, evaluates or executes analyzed modules.
export function extractApplicationGraph(files,identity,{maxNodes=1600,maxEdges=2400}={}){
 let declaredDependencies={};try{declaredDependencies=JSON.parse(files.find(f=>f.path==='package.json')?.text).dependencies||{};}catch{}
 const nodes=[],edges=[],limitations=[],trees=new Map(),functions=new Map(),declarations=new Map(),requires=new Map(),exported=new Map();let omittedNodes=0,omittedEdges=0;
 const add=n=>{if(nodes.length>=maxNodes){omittedNodes++;return null;}nodes.push(n);return n;};
 const edge=(source,target,kind,provenance,certainty='static',note=null)=>{if(!source||!target)return;if(edges.length>=maxEdges){omittedEdges++;return;}edges.push({id:'e'+edges.length,source:source.id||source,target:target.id||target,kind,certainty,provenance,note});};
 const refs=(file,n)=>({sourceId:identity.id,file:file.path,fileHash:file.sha256,startLine:n.loc.start.line,endLine:n.loc.end.line,startColumn:n.loc.start.column,method:'Acorn 8.15.0 AST'});
 const owner=(anc)=>{for(let i=anc.length-2;i>=0;i--)if(fun(anc[i]))return functions.get(anc[i]);return null;};
 for(const file of files.filter(f=>f.path.endsWith('.js')).sort((a,b)=>a.path.localeCompare(b.path))){
  let ast;try{ast=parse(file.text,{ecmaVersion:'latest',sourceType:'script',locations:true});}catch{limitations.push({file:file.path,reason:'Unsupported syntax or invalid JavaScript; not analyzed'});continue;}
  trees.set(file.path,{file,ast});const module=add({id:'file:'+file.path,kind:'module',label:file.path,provenance:refs(file,ast),certainty:'static'});const defs=[];declarations.set(file.path,defs);requires.set(file.path,new Map());
  walk.fullAncestor(ast,(n,anc)=>{
   if(fun(n)){
    const par=anc.at(-2);let name=n.id?.name|| (par?.type==='VariableDeclarator'?expression(par.id):par?.type==='AssignmentExpression'?expression(par.left):par?.type==='Property'?expression(par.key):'callback@'+n.loc.start.line);
    const item=add({id:file.path+':'+n.start,kind:'function',label:clip(name),provenance:refs(file,n),certainty:'static'});
    functions.set(n,item);if(item){defs.push({ast:n,node:item,anc:anc.slice()});edge(module,item,'contains',item.provenance);}
   }
  });
 }
 // Definitions are now known; registration/call relationships can reference callbacks.
 for(const {file,ast} of trees.values()){
  const module=nodes.find(n=>n.id==='file:'+file.path),defs=declarations.get(file.path),aliases=requires.get(file.path);
  const scopeFor=anc=>{for(let i=anc.length-2;i>=0;i--)if(fun(anc[i]))return anc[i];return null;};
  const resolve=(name,anc)=>{const scopes=[...anc.filter(fun).reverse(),null];for(const scope of scopes){if(scope?.params.some(p=>p.type==='Identifier'&&p.name===name))return null;const d=defs.find(d=>d.node.label===name&&scopeFor(d.anc)===scope);if(d)return d.node;}return null;};
  walk.fullAncestor(ast,(n,anc)=>{
   const prov=refs(file,n),from=owner(anc)||module;
   if(n.type==='CallExpression'){
    const call=expression(n.callee),last=call.split('.').at(-1);const args=n.arguments;
    if(call==='require'){
     const target=args[0]?.type==='Literal'&&typeof args[0].value==='string'?args[0].value:null;
     const dep=add({id:file.path+':dependency:'+n.start,kind:'dependency',label:target&&SAFE.test(target)?target:'Dynamic module',declaredVersion:declaredDependencies[target]||null,versionQualification:'Manifest declaration only; not dependency runtime or transitive coverage',certainty:target?'static':'unresolved',provenance:prov});edge(module,dep,'imports',prov,target?'static':'unresolved');
     if(target&&anc.at(-2)?.type==='VariableDeclarator')aliases.set(expression(anc.at(-2).id),target);
    }
    if(n.callee.type==='MemberExpression'&&['get','post','put','delete','patch'].includes(last)&&args[0]?.type==='Literal'&&typeof args[0].value==='string'&&args[0].value.startsWith('/')){
     const route=add({id:file.path+':route:'+n.start,kind:'http_route',label:last.toUpperCase()+' '+clip(args[0].value),certainty:'static',provenance:prov});edge(module,route,'declares_route',prov);
     for(const a of args.slice(1)){const handler=functions.get(a)||resolve(expression(a),anc);if(handler)edge(route,handler,'registers_handler',prov);else if(a.type==='Identifier'){const middleware=add({id:file.path+':middleware:'+a.start,kind:'middleware',label:a.name,certainty:'unresolved',provenance:refs(file,a)});edge(route,middleware,'registers_middleware',prov,'static','Registration established; runtime binding not resolved here');}}
    }
    if(call==='socket.on'){
     const event=add({id:file.path+':event:'+n.start,kind:'socket_event',label:expression(args[0]),certainty:args[0]?.type==='Literal'?'static':'inferred',provenance:prov});edge(module,event,'registers_event',prov);const handler=functions.get(args[1]);if(handler)edge(event,handler,'registers_handler',prov);
    }
    if(n.callee.type==='Identifier'){
     const target=resolve(call,anc);if(target)edge(from,target,'calls',prov);
    }
    if(communication.has(last)||['axios.get','axios.post','fetch','http.request','https.request'].includes(call)){
     const cp=add({id:file.path+':communication:'+n.start,kind:'communication',label:call,operation:/write/.test(last)?'control':/^read/.test(last)?'read':'connection',certainty:'static',provenance:prov});edge(from,cp,'invokes_communication',prov,'static','Call site exists; runtime selection, success and authorization are separate facts');
    }
    if(/auth|permission|secure|isSocketWriteAuthorized/i.test(call)){
     const guard=add({id:file.path+':guard:'+n.start,kind:'security_check',label:clip(call),certainty:'static',provenance:prov});edge(from,guard,'contains_check',prov,'static','Check location only; dominance, effective settings and bypass resistance are not proved');
    }
    if(call.includes('[*]')){
     const dyn=add({id:file.path+':dynamic:'+n.start,kind:'dynamic_call',label:clip(call),certainty:'unresolved',provenance:prov});edge(from,dyn,'dynamic_dispatch',prov,'unresolved','Computed receiver cannot be resolved by this bounded analysis');
    }
   }
   if(n.type==='MemberExpression'&&/^(req\.(body|query|params)|message\.var|data\.property)/.test(expression(n))){
    const input=add({id:file.path+':input:'+n.start,kind:'input_reference',label:clip(expression(n)),certainty:'static',provenance:prov});edge(input,from,'input_in_function',prov,'inferred','Syntactic reference inside function; not a complete taint or validation proof');
   }
  });
 }
 // Resolve explicit require aliases to exported named functions. Ambiguous receivers stay unresolved.
 for(const {file,ast} of trees.values())walk.simple(ast,{AssignmentExpression(n){if(expression(n.left)==='module.exports'&&n.right.type==='ObjectExpression')for(const prop of n.right.properties||[]){if(prop.type==='Property'&&prop.value.type==='Identifier'){const def=declarations.get(file.path).find(d=>d.node.label===prop.value.name);if(def)exported.set(file.path+':'+expression(prop.key),def.node);}}}});
 for(const {file,ast} of trees.values())walk.fullAncestor(ast,(n,anc)=>{
  if(n.type!=='CallExpression'||n.callee.type!=='MemberExpression'||n.callee.computed)return;
  const alias=expression(n.callee.object),relative=requires.get(file.path).get(alias);if(!relative?.startsWith('.'))return;
  const candidate=path.posix.normalize(path.posix.join(path.posix.dirname(file.path),relative));const resolved=[candidate+'.js',candidate+'/index.js',candidate].find(x=>trees.has(x));const target=exported.get(resolved+':'+expression(n.callee.property));if(target)edge(owner(anc)||nodes.find(n=>n.id==='file:'+file.path),target,'calls_imported',refs(file,n));
 });
 const ids=new Map(nodes.map((n,i)=>[n.id,'n'+String(i+1).padStart(4,'0')]));
 for(const n of nodes)n.id=ids.get(n.id);for(const e of edges){e.source=ids.get(e.source);e.target=ids.get(e.target);}
 return {schemaVersion:1,graphVersion:'application-graph-v2',analyzerVersion:ANALYSIS_ENGINE_VERSION,nodes,edges,coverage:{files:trees.size,nodes:nodes.length,edges:edges.length,omittedNodes,omittedEdges,complete:false},limitations:[...limitations,{reason:'Bounded JavaScript server analysis. Dynamic dispatch, middleware bindings, closures, full taint flow and client TypeScript are not comprehensively resolved.'}]};
}

// Only literal, approved booleans are exposed. Secrets and arbitrary settings never enter context.
export function configurationFacts(text){
 const facts={};let ast;try{ast=parse(text,{ecmaVersion:'latest',sourceType:'script',locations:true});}catch{return {facts,unresolved:true};}
 walk.simple(ast,{AssignmentExpression(n){if(expression(n.left)!=='module.exports'||n.right.type!=='ObjectExpression')return;for(const prop of n.right.properties){const key=expression(prop.key);if(['secureEnabled','secureOnlyEditor','nodeRedEnabled','nodeRedUnsafeModules'].includes(key)&&prop.value?.type==='Literal'&&typeof prop.value.value==='boolean')facts[key]={value:prop.value.value,line:prop.loc.start.line,kind:'static_configuration_literal'};}}});return {facts,unresolved:true};
}

export function focusedPaths(graph){
 const select=(file,kind,label)=>graph.nodes.find(n=>n.provenance.file===file&&n.kind===kind&&n.label===label);
 const defs=[
  {id:'industrial_read',title:'Industrial read polling',selectors:[['runtime/devices/modbus/index.js','function','this._polling'],['runtime/devices/modbus/index.js','function','_readMemory'],['runtime/devices/modbus/index.js','communication','client.readHoldingRegisters']]},
  {id:'native_control',title:'Native FUXA control request',selectors:[['runtime/index.js','socket_event','Events.IoEventTypes.DEVICE_VALUES'],['runtime/index.js','function','isSocketWriteAuthorized'],['runtime/devices/index.js','function','setDeviceValue'],['runtime/devices/modbus/index.js','function','this.setValue'],['runtime/devices/modbus/index.js','function','_writeMemory'],['runtime/devices/modbus/index.js','communication','client.writeCoil']]},
  {id:'http_read',title:'HTTP cached tag read',selectors:[['api/command/index.js','http_route','GET /api/getTagValue'],['runtime/devices/index.js','function','getTagValue']]},
  {id:'http_control',title:'HTTP control request',selectors:[['api/command/index.js','http_route','POST /api/setTagValue'],['runtime/devices/index.js','function','setTagValue'],['runtime/devices/modbus/index.js','function','this.setValue']]}
 ];
 return defs.map(p=>{const selected=p.selectors.map(s=>select(...s));return {id:p.id,title:p.title,nodeIds:selected.filter(Boolean).map(n=>n.id),steps:selected.filter(Boolean).map(n=>({nodeId:n.id,label:n.label,kind:n.kind,certainty:n.certainty})),status:selected.every(Boolean)?'reviewed_static_path':'incomplete',relationships:'Source-reviewed path outline; dynamic device selection is inferred, not a proven complete call chain.',unresolved:['Runtime device receiver selection','Effective actor identity and authorization','Whether a particular request reaches the operation'],provenance:selected.filter(Boolean).map(n=>n.provenance)};});
}
