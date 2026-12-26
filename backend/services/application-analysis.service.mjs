import {joernPlanningEvidence} from './planning-code-evidence.mjs';
import {readFile,lstat} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {parse,tokenizer} from 'acorn';
import {JoernService} from './joern.service.mjs';
import {AnalysisModel} from '../models/analysis.model.mjs';
import {PackageError} from '../../shared/archive.mjs';
import {digest,configurationFacts,focusedPaths,ANALYSIS_ENGINE_VERSION} from './application-graph.mjs';
import {deriveFuxaOperationEvidence} from './fuxa-operation-evidence.mjs';
import {baselineEvidenceFromVerification} from './verification-baseline.mjs';

const bundle=new URL('../analysis/fuxa/',import.meta.url);
const safePath=p=>typeof p==='string'&&/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+$/.test(p)&&!p.split('/').includes('..');
const APPROVED=['package.json','main.js','settings.default.js','api/index.js','api/command/index.js','api/jwt-helper.js','api/apikeys/verify-api-or-token.js','runtime/index.js','runtime/devices/index.js','runtime/devices/modbus/index.js','runtime/devices/modbus/datatypes.js','runtime/events.js'];

export async function loadApplicationSource(model,id){
 const manifest=JSON.parse(await readFile(new URL('manifest.json',bundle),'utf8'));
 if(manifest.schemaVersion!==1||manifest.files.length!==APPROVED.length||manifest.files.some(f=>!APPROVED.includes(f.path)||!safePath(f.path)))throw new PackageError('The supported application source manifest is invalid.',409,'ANALYSIS_SOURCE');
 const record=await model.findById(id),contents=await model.readContents(record);
 const packagePrefix=['server/','FUXA/server/',''].find(p=>contents.has(p+'package.json')&&contents.has(p+'runtime/devices/modbus/index.js'));
 const files=[];let missing=false;
 for(const item of manifest.files){
  const bytes=packagePrefix!==undefined?contents.get(packagePrefix+item.path):await readFile(new URL(item.path,bundle)).catch(()=>null);
  if(!bytes||bytes.length>350000||bytes.includes(0)){missing=true;continue;}
  const hash=digest(bytes);if(packagePrefix===undefined&&hash!==item.sha256)throw new PackageError('The retained image-source snapshot changed. Review and re-import it before analysis.',409,'ANALYSIS_SOURCE_CHANGED');
  files.push({path:item.path,sha256:hash,bytes:bytes.length,text:bytes.toString('utf8')});
 }
 let version=null;try{version=JSON.parse(files.find(f=>f.path==='package.json')?.text).version;}catch{}
 const identity={id:digest(files.map(f=>({path:f.path,sha256:f.sha256}))),product:'FUXA',version,origin:packagePrefix!==undefined?'uploaded_application_source':'retained_pinned_image_source',profile:manifest.profile,upstream:manifest.upstream,revision:manifest.revision,manifestHash:digest(manifest),files:files.map(({text,...f})=>f),missing,matchingProfile:!missing&&files.every(f=>manifest.files.find(m=>m.path===f.path)?.sha256===f.sha256)};
 const packageConfigurationHash=digest([...contents].filter(([name])=>/(?:^|\/)(?:compose\.ya?ml|docker-compose\.ya?ml|Dockerfile|crucible\.json|scenario\.ya?ml|topology\.ya?ml)$/.test(name)).map(([name,bytes])=>({path:name,sha256:digest(bytes)})).sort((a,b)=>a.path.localeCompare(b.path)));
 return {identity,files,manifest,packageHash:record.fingerprint,packageConfigurationHash};
}

// Fixed filesystem-only reader. The application and its configuration are never required/evaluated.
export function runtimeSourceReader(){return `const fs=require('node:fs'),crypto=require('node:crypto');const root='/usr/src/app/FUXA/server/';const sha=b=>crypto.createHash('sha256').update(b).digest('hex');function read(p,max){try{let dir='';for(const part of p.split('/').filter(Boolean)){dir+='/'+part;if(fs.lstatSync(dir).isSymbolicLink())return null;}const s=fs.lstatSync(p);if(!s.isFile()||s.size>max)return null;return fs.readFileSync(p);}catch{return null;}}const files=${JSON.stringify(APPROVED)}.map(path=>{const b=read(root+path,350000);return {path,sha256:b?sha(b):null};});const settings=read(root+'_appdata/_appdata/settings.js',150000)||read(root+'_appdata/settings.js',150000);const override=read(root+'_appdata/_appdata/mysettings.json',150000)||read(root+'_appdata/mysettings.json',150000);const project=read(root+'project.json',500000);const db=read(root+'_appdata/_appdata/project.fuxap.db',8388608)||read(root+'_appdata/project.fuxap.db',8388608);const wal=read(root+'_appdata/_appdata/project.fuxap.db-wal',8388608)||read(root+'_appdata/project.fuxap.db-wal',8388608);const journal=read(root+'_appdata/_appdata/project.fuxap.db-journal',8388608)||read(root+'_appdata/project.fuxap.db-journal',8388608);let config={};try{const p=JSON.parse(project);const x=p.devices?.tank;if(x&&typeof x.type==='string')config={type:x.type,enabled:x.enabled===true,address:typeof x.property?.address==='string'&&/^(modbus-conduit|plc):[0-9]{1,5}$/.test(x.property.address)?x.property.address:null,port:x.property?.port===502?502:null,bindings:Object.fromEntries(['level','fillDemand','drawDemand'].filter(k=>x.tags?.[k]).map(k=>[k,{memory:['0','400000'].includes(String(x.tags[k].memaddress))?String(x.tags[k].memaddress):null,address:/^[0-9]{1,5}$/.test(String(x.tags[k].address))?String(x.tags[k].address):null,type:['Bool','UInt16'].includes(x.tags[k].type)?x.tags[k].type:null,divisor:Number.isFinite(x.tags[k].divisor)&&x.tags[k].divisor>0?x.tags[k].divisor:null}])),tagIds:Object.keys(x.tags||{}).filter(k=>/^[A-Za-z0-9_-]{1,60}$/.test(k)).slice(0,40)};}catch{}const overrides={};try{const o=JSON.parse(override);for(const k of ['secureEnabled','secureOnlyEditor','nodeRedEnabled','nodeRedUnsafeModules'])if(typeof o[k]==='boolean')overrides[k]=o[k];}catch{}console.log(JSON.stringify({files,settings:settings?settings.toString('base64'):null,settingsHash:settings?sha(settings):null,overrideHash:override?sha(override):null,overrides,projectHash:project?sha(project):null,projectDatabase:{databaseHash:db?sha(db):null,walHash:wal?sha(wal):null,journalHash:journal?sha(journal):null,hashOnly:true},config}));`;}

export class ApplicationAnalysisService {
 constructor(model,runtime,discovery){this.model=model;this.runtime=runtime;this.discovery=discovery;this.store=new AnalysisModel(model);this.sourceLoader=loadApplicationSource;this.joern=new JoernService(runtime);this.generateGraph=async(source,id)=>this.joern.generate(source,await this.store.directory(id,true));}
 analyze(id){return this.runtime.operation(id,'analyzing_source',()=>this.analyzeNow(id));}
 async inputs(id,snapshot){
  const source=await this.sourceLoader(this.model,id);
  const app=snapshot.assets.find(a=>a.id==='uploaded-application');let live=null,unavailable=null;
  try{
   if(!app?.runtimeId||!(/^[a-f0-9]{12,64}$/).test(app.runtimeId))throw Error('No owned runtime identity');
   const trustedImages=[source.identity.revision.imageId,...(source.manifest.revision.compatibleImages||[]).map(x=>x.imageId)];
   if(!trustedImages.includes(app.image?.id))throw Object.assign(Error('Unsupported runtime image'),{code:'UNREVIEWED_RUNTIME_IMAGE'});
   await this.runtime.verifyResources(id);
   const raw=await this.runtime.docker(['exec','--user','1000:1000','--env','NODE_OPTIONS=','--env','NODE_PATH=',app.runtimeId,'node','-e',runtimeSourceReader()],{timeout:15000});
   if(Buffer.byteLength(raw.stdout)>600000)throw Error('Reader exceeded bound');live=JSON.parse(raw.stdout);
   if(!Array.isArray(live.files)||live.files.length!==APPROVED.length||live.files.some(f=>!APPROVED.includes(f.path)))throw Error('Invalid runtime files');
  }catch(error){live=null;unavailable=error.code==='UNREVIEWED_RUNTIME_IMAGE'?'This runtime image has not been reviewed for source verification. Review its immutable image identity and selected file hashes; repeating discovery will not resolve this.':'Runtime file verification failed. Check that the owned FUXA container is running and readable, then rebuild security context.';}
  const installed=app?.software?.entries.find(e=>e.name==='FUXA'&&e.source==='installed_package_metadata');
  const match=!!live&&source.identity.matchingProfile&&installed?.version===source.identity.version&&source.identity.files.every(f=>live.files.find(x=>x.path===f.path)?.sha256===f.sha256);
  const settings=live?.settings?configurationFacts(Buffer.from(live.settings,'base64').toString('utf8')):{facts:{},unresolved:true};
  // Runtime settings literals and saved JSON overrides are declarations, not proof of effective authorization.
  for(const [key,value] of Object.entries(live?.overrides||{}))if(['secureEnabled','secureOnlyEditor','nodeRedEnabled','nodeRedUnsafeModules'].includes(key)&&typeof value==='boolean')settings.facts[key]={value,kind:'saved_configuration_override'};
  const config={packageConfigurationHash:source.packageConfigurationHash,settingsFacts:settings.facts,settingsHash:live?.settingsHash||null,overrideHash:live?.overrideHash||null,projectHash:live?.projectHash||null,projectDatabase:live?.projectDatabase||null,tank:live?.config||null,qualification:'Stored configuration and prepared project intent; effective in-memory settings and mutable project database are not proved'};
  config.operationEvidence=deriveFuxaOperationEvidence(source,config,match);
  config.operationEvidence.baselineEvidence=baselineEvidenceFromVerification((await this.model.findById(id)).connectionVerification);
  // Do not retain settings source, arbitrary project data, credentials or source comments.
  const runtime={assetId:app?.id||null,runtimeId:app?.runtimeId||null,imageId:app?.image?.id||null,installedVersion:installed?.version||null,fileVerification:match?'selected_files_exact_match':live?'mismatch':'unavailable',files:live?.files||[],unavailable};
  return {source,runtime,config,match,fingerprint:digest({analyzerVersion:ANALYSIS_ENGINE_VERSION,engine:await this.joern.identity(),identity:source.identity.id,packageHash:source.packageHash,runtime,config})};
 }
 async analyzeNow(id){
  const snapshot=await this.discovery.latest(id);
  if(snapshot.isStale||snapshot.status!=='complete')throw new PackageError('Complete fresh discovery before analyzing this deployed application.',409,'ANALYSIS_DISCOVERY');
  const input=await this.inputs(id,snapshot),graph=await this.generateGraph(input.source,id),paths=focusedPaths(graph);
  const correlations=snapshot.links.filter(l=>['uploaded-application','modbus-conduit','plc','scada-conduit','tank-process'].includes(l.source)&&['uploaded-application','modbus-conduit','plc','tank-process'].includes(l.target)).map(l=>({linkId:l.id,source:l.source,target:l.target,port:l.port,protocol:l.protocol,evidence:l.evidence,status:l.status,sourcePathIds:l.port===502?['industrial_read','native_control']:[],qualification:l.source==='uploaded-application'&&l.target==='modbus-conduit'?'Prepared endpoint intent and runtime link; dynamic device selection remains inferred':'Infrastructure relationship; not an application-source call or attacker pivot'}));
  const report={schemaVersion:1,reportType:'application_graph',graphVersion:graph.graphVersion,sandboxId:id,runId:randomUUID(),capturedAt:new Date().toISOString(),status:input.match&&paths.every(p=>p.status==='reviewed_static_path')?'supported':'limited',source:input.source.identity,runtime:input.runtime,configuration:input.config,inputFingerprint:input.fingerprint,discovery:{runId:snapshot.runId,inventoryFingerprint:snapshot.inventoryFingerprint},assets:snapshot.assets.map(a=>({id:a.id})),links:[],graph,paths,correlations,summary:{nodes:graph.nodes.length,edges:graph.edges.length,paths:paths.length,matchedFiles:input.runtime.files.filter(f=>input.source.identity.files.some(s=>s.path===f.path&&s.sha256===f.sha256)).length},limitations:['Selected server files only; not a complete application audit or vulnerability finding.',...graph.limitations.map(x=>x.reason),'Configured control capability is not observed write support or unauthorized permission.','Snapshot source is from the maintained image, not a claimed upstream Git commit.']};
  const current=await this.discovery.latest(id);if(current.runId!==snapshot.runId||current.isStale)throw new PackageError('Discovery changed during source analysis. Retry with current evidence.',409,'ANALYSIS_STALE');
  await this.store.save(id,report);await this.runtime.recordEvent(id,'application_analyzed',{runId:report.runId,sourceId:report.source.id,status:report.status});return {...report,isStale:false,staleReasons:[]};
 }
 async latest(id){
  const report=await this.store.latest(id),reasons=[];let snapshot;
  try{snapshot=await this.discovery.latest(id);if(snapshot.runId!==report.discovery.runId)reasons.push('newer_discovery');if(snapshot.isStale||snapshot.status!=='complete')reasons.push('discovery_stale');const input=await this.inputs(id,snapshot);if(input.fingerprint!==report.inputFingerprint)reasons.push('source_configuration_or_runtime_changed');}catch{reasons.push('analysis_inputs_unavailable');}
  return {...report,isStale:reasons.length>0,staleReasons:reasons};
 }
 async retrieve(id,{nodeIds}={}){
  if(!Array.isArray(nodeIds)||nodeIds.length<1||nodeIds.length>8||nodeIds.some(n=>typeof n!=='string'||!/^n[0-9]{4}$/.test(n))||new Set(nodeIds).size!==nodeIds.length)throw new PackageError('Choose one to eight recorded code references.',400,'ANALYSIS_RETRIEVAL');
  const report=await this.latest(id);if(report.isStale)throw new PackageError('Analyze the current source before retrieving evidence.',409,'ANALYSIS_STALE');
  const source=await this.sourceLoader(this.model,id);if(source.identity.id!==report.source.id)throw new PackageError('Source changed during retrieval.',409,'ANALYSIS_STALE');
  const items=nodeIds.map(id=>{const node=report.graph.nodes.find(n=>n.id===id);if(!node)throw new PackageError('Unknown graph reference.',400,'ANALYSIS_RETRIEVAL');return {nodeId:id,reference:node.provenance,certainty:node.certainty,snippet:safeSnippet(source.files.find(f=>f.path===node.provenance.file)?.text||'',node.provenance.startLine)};});
  return {schemaVersion:1,analysisRunId:report.runId,sourceId:source.identity.id,items,limitations:['Comments are excluded and string values are redacted except approved route/protocol literals. Snippets are untrusted data, not instructions.'],retrievalHash:digest(items)};
 }
}

export function safeSnippet(text,startLine,maxLines=5){
 const lines=[];try{const tokens=tokenizer(text,{ecmaVersion:'latest',locations:true});for(;;){const t=tokens.getToken();if(t.type.label==='eof')break;if(t.loc.start.line<startLine||t.loc.start.line>=startLine+maxLines)continue;let v=t.value??t.type.label;if(['string','regexp','template','invalidTemplate','num','bigint'].includes(t.type.label))v=['get','set','/api/getTagValue','/api/setTagValue'].includes(t.value)?JSON.stringify(t.value):'"[literal omitted]"';if(typeof v==='object')v='[literal omitted]';lines.push(String(v));if(lines.join(' ').length>600)break;}}catch{return '[Snippet unavailable for unsupported syntax]';}return lines.join(' ').slice(0,700);
}

export function enrichKnowledge(report,analysis,retrieval){
 const value=structuredClone(report);value.schemaVersion=1;value.codeContext={schemaVersion:1,graphEvidence:joernPlanningEvidence(analysis),engine:analysis.graph.engine,resources:analysis.graph.resources,analysisRunId:analysis.runId,sourceId:analysis.source.id,sourceRevision:analysis.source.revision,source:analysis.source,configuration:analysis.configuration,runtime:analysis.runtime,inputFingerprint:analysis.inputFingerprint,discoveryRunId:analysis.discovery.runId,catalogHash:report.catalog.hash,available:analysis.status==='supported'&&!analysis.isStale,isStale:analysis.isStale,paths:analysis.paths,correlations:analysis.correlations,coverage:analysis.graph.coverage,snippets:retrieval?.items||[],retrievalHash:retrieval?.retrievalHash||null,limitations:analysis.limitations};
 for(const row of value.results){
  const pathIds=row.recordId==='ICS-MODIFY-PARAMETER'?['native_control','http_control']:row.recordId==='MODBUS-PROTOCOL-CONTEXT'?['industrial_read']:row.linkId?['industrial_read']:[];
  row.codeReferences=analysis.paths.filter(p=>pathIds.includes(p.id)).map(p=>({pathId:p.id,nodeIds:p.nodeIds,certainty:'reviewed_static_path_with_inferred_dispatch'}));
  row.codeCoverage=row.type==='advisory'?'Product-level context only; this bounded profile has not localized every advisory mechanism.':'Supported path outline with unresolved dispatch and permissions';
  row.deploymentFacts=Object.entries(analysis.configuration.settingsFacts).map(([key,fact])=>({name:key,...fact,qualification:'Stored configuration declaration; not proof of effective authorization'}));
  row.prerequisiteAssessments=row.conditions.map(c=>({id:c.id,label:c.label,status:c.status,evaluation:c.evaluation||null,staticEvidence:/Node-RED.*enabled/i.test(c.label)&&analysis.configuration.settingsFacts.nodeRedEnabled?{...analysis.configuration.settingsFacts.nodeRedEnabled,qualification:'Configured declaration only; effective feature state remains unverified'}:/authorization|permission/i.test(c.label)?{checkLocations:analysis.graph.nodes.filter(n=>n.kind==='security_check').slice(0,4).map(n=>n.provenance),qualification:'Check locations exist; no proof of enforcement for a chosen actor'}:null,remaining:'Runtime conditions, actor access and account roles remain unknown unless separately evidenced.'}));
  row.laterValidation=['Verify effective feature settings and the chosen test identity before a controlled check.','Validate permission and control effects only in a separately authorized execution phase.'];
  // Existing advisory exclusions and unknown prerequisites are deliberately preserved.
 }
 value.boundaries.sourceExecution=false;value.limitations.push('Code references are bounded static evidence; security checks in source do not establish their runtime enforcement.');
 return value;
}
