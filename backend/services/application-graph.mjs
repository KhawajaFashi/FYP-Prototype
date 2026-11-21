import {parse} from 'acorn';
import * as walk from 'acorn-walk';
import {createHash} from 'node:crypto';
import path from 'node:path';

export const digest=value=>createHash('sha256').update(typeof value==='string'||Buffer.isBuffer(value)?value:JSON.stringify(value)).digest('hex');
export const ANALYSIS_ENGINE_VERSION='joern-source-analysis-v1';
const expression=n=>n?.type==='Identifier'?n.name:n?.type==='Literal'?String(n.value):n?.type==='MemberExpression'?expression(n.object)+'.'+expression(n.property):'<dynamic>';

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
 return defs.map(p=>{const selected=p.selectors.map(s=>select(...s));return {id:p.id,title:p.title,nodeIds:selected.filter(Boolean).map(n=>n.id),steps:selected.filter(Boolean).map(n=>({nodeId:n.id,label:n.label,kind:n.kind,certainty:n.certainty})),status:selected.every(Boolean)?'reviewed_static_path':'incomplete',relationships:'Focused code locations selected from Joern CPG facts. Graph edges retain Joern CALL/AST/REF evidence; this ordered view is not a proven complete call chain.',unresolved:['Runtime device receiver selection','Effective actor identity and authorization','Whether a particular request reaches the operation'],provenance:selected.filter(Boolean).map(n=>n.provenance)};});
}
