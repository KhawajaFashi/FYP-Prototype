import {parse} from 'acorn';
import * as walk from 'acorn-walk';
import {createHash} from 'node:crypto';

const member=n=>n?.type==='Identifier'?n.name:n?.type==='MemberExpression'&&!n.computed?member(n.object)+'.'+member(n.property):'';

// Source shape and stored tag semantics, not a second call-resolution engine or runtime auth test.
export function deriveFuxaOperationEvidence(source,configuration,verified){
 const file=source.files.find(f=>f.path==='api/command/index.js');
 const result={schemaVersion:1,status:verified&&source.identity.matchingProfile?'verified_selected_source':'unverified',sourceId:source.identity.id,contracts:[],tagBindings:{},
  identityEvidence:{status:'unknown',accountsObserved:false,rolesVerified:false},
  baselineEvidence:{status:'not_collected',currentTagValues:null,reason:'Source/configuration analysis does not observe a stable process baseline.'},
  impactScope:{control:['uploaded-application','modbus-conduit','plc','tank-process'],basis:'Authored maintained petroleum scenario; not inferred attacker reachability.'},
  limitations:['Source middleware/guard references do not prove enforcement or identify valid accounts.','Stored project tags are declarations; mutable runtime project state and physical effects require independent readback.','Telemetry classification limits this test profile; it does not prove the protocol or application rejects all telemetry writes.']};
 if(result.status==='unverified'||!file)return result;
 if(createHash('sha256').update(file.text).digest('hex')!==file.sha256){result.status='source_bytes_mismatch';return result;}
 let ast;try{ast=parse(file.text,{ecmaVersion:'latest',sourceType:'script',locations:true});}catch{result.status='unsupported_source_syntax';return result;}
 walk.simple(ast,{CallExpression(node){
  const call=member(node.callee),route=node.arguments[0]?.value;
  if(!['commandApp.get','commandApp.post'].includes(call)||!['/api/getTagValue','/api/setTagValue'].includes(route))return;
  const handler=node.arguments.at(-1);if(!['FunctionExpression','ArrowFunctionExpression'].includes(handler?.type))return;
  const members=new Set(),calls=new Set();walk.simple(handler,{MemberExpression:n=>members.add(member(n)),CallExpression:n=>calls.add(member(n.callee))});
  const read=call==='commandApp.get'&&route==='/api/getTagValue'&&members.has('req.query.ids')&&calls.has('JSON.parse')&&calls.has('runtime.devices.getTagValue');
  const write=call==='commandApp.post'&&route==='/api/setTagValue'&&members.has('req.body.tags')&&members.has('tag.id')&&members.has('tag.value')&&calls.has('runtime.devices.setTagValue');
  if(!read&&!write)return;
  result.contracts.push({id:read?'fuxa_tag_read':'fuxa_control_authorization',method:read?'GET':'POST',route,
   requestShape:read?{query:{ids:'JSON-encoded array of configured tag IDs'}}:{body:{tags:[{id:'configured tag ID',value:'value matching declared tag type'}]}},
   middleware:member(node.arguments[1]),guardCalls:[...calls].filter(c=>/checkGroupsFnc|authJwt\.haveAdminPermission|scriptsMgr\.isAuthorised/.test(c)),
   source:{file:file.path,fileHash:file.sha256,line:node.loc.start.line,sourceId:source.identity.id},qualification:'AST-confirmed source route/request shape; effective settings, actor permission and runtime dispatch remain unverified.'});
 }});
 for(const [id,binding] of Object.entries(configuration.tank?.bindings||{}))result.tagBindings[id]={...binding,
  semanticRole:id==='level'?'prepared_scenario_telemetry':['fillDemand','drawDemand'].includes(id)?'prepared_scenario_command':'unclassified',
  evidenceKind:'stored_project_declaration',projectHash:configuration.projectHash};
 if(!result.contracts.length)result.status='unsupported_route_shape';
 return result;
}
