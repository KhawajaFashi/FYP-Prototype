import {html,renderCodeGraph,renderNodeInspector,installGraphInteraction,selectGraph} from './analysis-graph.js';
import {renderTopology} from './discovery.js';
const labels={conditions_verified:'Context match',potentially_relevant:'Potentially relevant',not_applicable:'Excluded',insufficient_information:'Needs review'};
const conditionLabels={supported:'Supported',not_supported:'Does not match',unknown:'Unknown'};
const time=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(d):'Not recorded';};
const list=value=>Array.isArray(value)?value:[];
const count=(report,key)=>report?.summary?.[key]||0;
const badge=(text,tone='neutral')=>`<span class="analysis-badge ${tone}">${html(text)}</span>`;
const safeURL=value=>{try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}};
export function contextRefreshMessage(report){
 const reasons=new Set(report?.staleReasons||[]);
 if(report?.sourceReviewOverdue||[...reasons].some(r=>/catalog|advisory_review/.test(r)))return 'Security sources need review before this context can be current.';
 if(report?.codeContext?.available===false)return report.codeContext.runtime?.unavailable||'The application source could not be matched to deployment.';
 if(reasons.has('newer_discovery'))return 'A newer discovery is available. Refresh analysis to bring the context up to date.';
 return 'Refresh analysis to collect current discovery and rebuild the context in one step.';
}
export function analysisStatus({report,discovery,analysis,error,busy}={}){
 if(busy)return {label:'Analysing',tone:'working',message:null};
 if(error)return {label:'Needs attention',tone:'attention',message:error};
 if(!report)return {label:discovery?'Discovery available':'Not analysed',tone:'neutral',message:null};
 const captured=discovery?.capturedAt||report.discovery?.capturedAt,expired=Number.isFinite(Date.parse(captured))&&Date.now()-Date.parse(captured)>300000;
 const different=discovery?.runId&&report.discovery?.runId!==discovery.runId;
 const stale=report.isStale||report.discovery?.isStale||discovery?.isStale||expired||different||analysis?.isStale;
 if(report.sourceReviewOverdue)return {label:'Source review needed',tone:'attention',message:'The security-source review has expired. Review the catalog before relying on these results.'};
 if(!report.codeContext?.available)return {label:'Source check needed',tone:'attention',message:contextRefreshMessage(report)};
 if(stale)return {label:'Refresh needed',tone:'attention',message:'This is a saved snapshot. Refresh analysis to bring discovery and security context up to date.'};
 if((discovery?.status||report.discovery?.status)!=='complete')return {label:'Limited evidence',tone:'attention',message:'Some discovery checks are incomplete. Refresh analysis to retry.'};
 return {label:'Context ready',tone:'ready',message:null};
}
export function renderKnowledge(report){
 if(!report)return '';
 const relevant=count(report,'conditions_verified')+count(report,'potentially_relevant');
 return `<div class="analysis-metrics"><div><span>Assets</span><strong>${report.summary?.assets??list(report.assets).length}</strong><small>In the recorded environment</small></div><div><span>Relevant context</span><strong>${relevant}</strong><small>Matches to inspect</small></div><div><span>Needs review</span><strong>${count(report,'insufficient_information')}</strong><small>Missing or conflicting information</small></div><div><span>Source check</span><strong class="metric-word">${report.codeContext?.available?'Matched':'Limited'}</strong><small>${report.codeContext?.available?'Selected files match deployment':'Open evidence for details'}</small></div></div><div class="analysis-preview-grid"><button class="analysis-preview" data-view="graph"><span class="preview-icon">&#9678;</span><span><strong>Explore the application</strong><small>View code connections or industrial topology.</small></span><span aria-hidden="true">&#8599;</span></button><button class="analysis-preview" data-view="security"><span class="preview-icon">&#9671;</span><span><strong>Review security context</strong><small>${relevant} relevant &middot; ${count(report,'not_applicable')} excluded</small></span><span aria-hidden="true">&#8599;</span></button></div><div class="analysis-summary-note"><strong>What is ready?</strong><p>Deployment facts, code relationships and reviewed security sources are connected. Open a result to see its evidence and unknowns.</p></div><p class="analysis-footnote">Context matches are not confirmed vulnerabilities. AI planning and execution are separate.</p>`;
}
export function renderApplicationGraph(report,options={}){return renderCodeGraph(report,options);}
function renderDiscoverySummary(snapshot){
 const assets=snapshot.summary?.assets??list(snapshot.assets).length,links=list(snapshot.links).filter(l=>l.status==='observed_connection').length;
 return `<div class="analysis-metrics"><div><span>Assets</span><strong>${assets}</strong><small>Discovery snapshot</small></div><div><span>Observed links</span><strong>${links}</strong><small>Recorded normal traffic</small></div><div><span>Source analysis</span><strong class="metric-word">Pending</strong><small>Not built yet</small></div><div><span>Security context</span><strong class="metric-word">Pending</strong><small>Not matched yet</small></div></div><div class="analysis-preview-grid"><button class="analysis-preview" data-view="assets"><span class="preview-icon">&#9638;</span><span><strong>Explore assets</strong><small>Inspect recorded software and endpoints.</small></span><span>&#8599;</span></button><button class="analysis-preview" data-view="graph" data-graph-mode="network"><span class="preview-icon">&#9678;</span><span><strong>View the network</strong><small>See the industrial topology.</small></span><span>&#8599;</span></button></div><p class="analysis-footnote">Discovery is available. Run analysis to add matching source and security context.</p>`;
}
function renderSecurityDetail(report,result,tab='details',conditionIndex=null){
 if(!result)return `<div class="inspector-empty"><h3>Choose a result</h3><p>See why it matters, what is known and what still needs checking.</p></div>`;
 const unknown=list(result.conditions).filter(c=>c.status==='unknown'&&c.evaluation!=='not_evaluated_version_excluded');
 const nav=`<div class="inspector-tabs" role="tablist" aria-label="Result details">${['details','evidence','sources'].map(t=>`<button role="tab" aria-selected="${t===tab}" tabindex="${t===tab?0:-1}" data-detail-tab="${t}">${t[0].toUpperCase()+t.slice(1)}</button>`).join('')}</div>`;
 let body='';
 if(tab==='details')body=`<p class="inspector-description">${html(result.summary)}</p>${list(result.reasons).length?`<h4>Why this result</h4><ul class="compact-list">${result.reasons.map(r=>`<li>${html(r)}</li>`).join('')}</ul>`:''}<div class="unknown-count">${unknown.length?`${unknown.length} condition${unknown.length===1?'':'s'} still unknown`:'Applicability conditions reviewed'}</div><button class="text-button" data-detail-tab="evidence">Inspect evidence &rarr;</button><h4>Next validation</h4><p>${html(result.verification||'Review the remaining deployment and access conditions.')}</p>${result.codeCoverage?`<p class="quiet">${html(result.codeCoverage)}</p>`:''}`;
 if(tab==='evidence'){
 const selected=list(result.conditions)[conditionIndex];
 body=`${result.upstream?.versionNote?`<p class="small-notice">${html(result.upstream.versionNote)}</p>`:''}<h4>Prerequisites</h4><div class="condition-list">${list(result.conditions).map((c,i)=>`<div><span>${html(c.label)}</span>${badge(c.evaluation==='not_evaluated_version_excluded'?'Version excluded':conditionLabels[c.status]||c.status,c.status==='unknown'?'attention':'neutral')}${list(c.evidence).length?`<button class="text-button" data-condition="${i}">View evidence</button>`:''}</div>`).join('')||'<p>No individual prerequisites recorded.</p>'}</div>${selected?`<pre class="evidence-json">${html(JSON.stringify(selected.evidence,null,2))}</pre>`:''}${list(result.codeReferences).length?`<h4>Related code</h4>${result.codeReferences.map(r=>`<button class="text-button" data-path="${html(r.pathId)}">${html(r.pathId.replaceAll('_',' '))} &rarr;</button>`).join('')}`:''}<p class="quiet">Source checks and configuration declarations do not prove effective permission or exploitability.</p>`;
 }
 if(tab==='sources'){
 const sources=list(report.sources).filter(s=>list(result.sourceIds).includes(s.id));
 body=sources.map(s=>renderSource(s)).join('')||`<p>Source references: ${list(result.sourceIds).map(html).join(', ')||'None recorded'}</p>`;
 }
 return `<div class="inspector-heading">${badge(labels[result.status]||result.status,result.status==='insufficient_information'?'attention':'neutral')}<h3>${html(result.title)}</h3><span class="quiet">${html(result.assetId)}${list(result.identifiers).length?' &middot; '+result.identifiers.map(html).join(', '):''}</span></div>${nav}<div class="inspector-body">${body}</div>`;
}
function renderSource(source){const url=safeURL(source.url);return `<article class="source-item"><strong>${html(source.title)}</strong><p>${html(source.publisher||'Reviewed source')} &middot; ${time(source.reviewedAt)}</p>${url?`<span class="source-domain">${html(new URL(url).hostname)}</span><button class="text-button" data-copy-source="${html(url)}">Copy source link</button>`:'<span class="quiet">No supported source URL</span>'}</article>`;}
function renderAssets(state){
 const assets=list(state.discovery?.assets||state.report?.assets),query=state.assetQuery.toLowerCase();const rows=assets.filter(a=>[a.name,a.service,...list(a.software?.entries).map(e=>e.name)].join(' ').toLowerCase().includes(query));
 const selected=assets.find(a=>a.id===state.assetId);
 return `<div class="pane-heading"><div><h3>Asset inventory</h3><p>${assets.length} recorded assets</p></div><label class="analysis-search"><span class="sr-only">Search assets</span><input type="search" data-search="assets" placeholder="Find an asset" value="${html(state.assetQuery)}"></label></div><div class="analysis-split"><div class="analysis-list-scroll"><table class="analysis-table"><thead><tr><th>Asset</th><th>Software</th><th>Status</th></tr></thead><tbody>${rows.map(a=>{const app=list(a.software?.entries).find(e=>e.kind==='application')||list(a.software?.entries)[0];return `<tr class="${a.id===state.assetId?'selected':''}"><td><button data-asset="${html(a.id)}"><strong>${html(a.name||a.service)}</strong><small>${html(a.role?.value||a.service)}${a.management?' &middot; gateway':''}</small></button></td><td>${app?`${html(app.name)}<small>${html(app.version||'Unknown version')}</small>`:'<span class="quiet">Not identified</span>'}</td><td>${badge(a.health==='healthy'?'Healthy':a.state,a.state==='running'?'ready':'neutral')}</td></tr>`;}).join('')||'<tr><td colspan="3">No assets match your search.</td></tr>'}</tbody></table></div><aside class="analysis-inspector" aria-label="Asset details">${selected?`<div class="inspector-heading"><span class="eyebrow">${selected.management?'Gateway':'Industrial asset'}</span><h3>${html(selected.name||selected.service)}</h3></div><dl class="compact-facts"><dt>Service</dt><dd>${html(selected.service)}</dd><dt>Zone</dt><dd>${[...new Set(list(selected.interfaces).map(i=>i.zone).filter(Boolean))].map(html).join(', ')||'Not assigned'}</dd><dt>Addresses</dt><dd>${list(selected.interfaces).map(i=>html(i.ipv4||'Not assigned')).join('<br>')}</dd><dt>Endpoints</dt><dd>${list(selected.endpoints).map(e=>`${html(e.protocol?.name||'TCP')} :${html(e.port)}`).join('<br>')||'Not confirmed'}</dd></dl><h4>Software evidence</h4>${list(selected.software?.entries).map(e=>`<div class="software-fact"><strong>${html(e.name)} ${html(e.version)}</strong><small>${html(e.source?.replaceAll('_',' ')||'Unknown source')}</small></div>`).join('')||'<p class="quiet">No version evidence.</p>'}${list(selected.deviceConfigurations).length?`<button class="text-button" data-action="asset-more" aria-expanded="${state.assetMore}">Connection settings ${state.assetMore?'&uarr;':'&darr;'}</button>${state.assetMore?selected.deviceConfigurations.map(d=>`<div class="software-fact"><strong>${html(d.name||d.id)}</strong><small>${html(d.protocol)} &middot; ${html(d.endpoint?.host||'No endpoint')}${d.endpoint?.port?':'+html(d.endpoint.port):''}</small><small>${html(d.tagCount||0)} configured tags</small></div>`).join(''):''}`:''}`:'<div class="inspector-empty"><h3>Select an asset</h3><p>Inspect its addresses, endpoints and software.</p></div>'}</aside></div>`;
}
function empty(title,description,button=''){return `<div class="analysis-empty"><span class="empty-symbol">&#9678;</span><h3>${html(title)}</h3><p>${html(description)}</p>${button}</div>`;}
function renderSecurity(state){
 const report=state.report;if(!report)return empty('No security context yet','Run analysis to connect discovery to reviewed security sources.');
 const all=list(report.results),groups={relevant:all.filter(r=>['conditions_verified','potentially_relevant'].includes(r.status)),review:all.filter(r=>r.status==='insufficient_information'),excluded:all.filter(r=>r.status==='not_applicable')};
 const rows=groups[state.securityFilter].filter(r=>[r.title,r.assetId,...list(r.identifiers)].join(' ').toLowerCase().includes(state.securityQuery.toLowerCase()));const pageSize=5,pages=Math.max(1,Math.ceil(rows.length/pageSize));state.securityPage=Math.min(state.securityPage,pages-1);const page=rows.slice(state.securityPage*pageSize,state.securityPage*pageSize+pageSize);const selected=all.find(r=>(r.id||r.recordId+'|'+r.assetId+'|'+r.linkId)===state.resultId);
 return `<div class="pane-heading"><div><h3>Security context</h3><p>Applicability to this environment, not confirmed vulnerabilities.</p></div><label class="analysis-search"><span class="sr-only">Search security context</span><input type="search" data-search="security" value="${html(state.securityQuery)}" placeholder="Find a topic or advisory"></label></div><div class="filter-pills" role="group" aria-label="Security result filter">${[['relevant','Relevant'],['review','Needs review'],['excluded','Excluded']].map(([id,label])=>`<button aria-pressed="${state.securityFilter===id}" data-filter="${id}">${label}<span>${groups[id].length}</span></button>`).join('')}</div><div class="analysis-split"><div class="security-results"><div class="analysis-list-scroll">${page.map(r=>{const id=r.id||r.recordId+'|'+r.assetId+'|'+r.linkId;return `<button class="security-result ${id===state.resultId?'selected':''}" data-result="${html(id)}"><span><strong>${html(r.title)}</strong><small>${html(r.assetId)}${list(r.identifiers).length?' &middot; '+r.identifiers.map(html).join(', '):''}</small></span>${badge(labels[r.status]||r.status,r.status==='insufficient_information'?'attention':'neutral')}</button>`;}).join('')||'<div class="inspector-empty"><h3>No matching results</h3><p>Try another filter or search.</p></div>'}</div><div class="list-pagination"><span>${rows.length?state.securityPage*pageSize+1:0}&ndash;${Math.min((state.securityPage+1)*pageSize,rows.length)} of ${rows.length}</span><button class="text-button" data-page="previous" ${!state.securityPage?'disabled':''}>Previous</button><button class="text-button" data-page="next" ${state.securityPage>=pages-1?'disabled':''}>Next</button></div></div><aside class="analysis-inspector" aria-label="Security result details">${renderSecurityDetail(report,selected,state.detailTab,state.conditionIndex)}</aside></div>`;
}
export async function runAnalysisWorkflow(api,id,onStage=()=>{},isActive=()=>true){
 const active=()=>{if(!isActive())throw Error('Workflow closed.');};
 active();onStage(1);const discovery=await api.discover(id);active();
 if(discovery.status!=='complete')throw Error('Discovery did not finish all checks. Review the evidence and refresh analysis to retry.');
 onStage(2,{discovery});let analysis=await api.analyzeApplication(id);active();onStage(3,{discovery,analysis});
 const report=await api.buildKnowledge(id);active();if(report.codeContext?.analysisRunId!==analysis.runId)analysis=await api.applicationAnalysis(id);active();
 return {discovery,analysis,report};
}
function renderGraphView(state){
 return `<section class="graph-workspace ${state.nodeId?'has-selection':''}"><div class="graph-view-actions"><button class="secondary-button" data-action="graph-large" aria-expanded="${!!state.graphLarge}">${state.graphLarge?'Exit large view':'Expand graph'} <span aria-hidden="true">${state.graphLarge?'&#8601;':'&#8599;'}</span></button></div>${renderGraphContent(state)}</section>`;
}
function renderGraphContent(state){
 const choices=`<div class="segmented-control" role="group" aria-label="Graph type"><button data-graph-mode="code" aria-pressed="${state.graphMode==='code'}">Application code</button><button data-graph-mode="network" aria-pressed="${state.graphMode==='network'}">Industrial network</button></div>`;
 if(state.graphMode==='network')return choices+(state.discovery?`<div class="network-graph-panel">${renderTopology(state.discovery)}<div class="graph-key"><span><i class="call"></i>Observed traffic</span><span>Probe confirmed</span><span>Dashed: configured only</span></div><p class="quiet">Network evidence from ${time(state.discovery.capturedAt)}. This is separate from the source-code graph.</p></div>`:empty('No topology yet','Run analysis to discover the industrial network.'));
 if(!state.analysis)return choices+empty(state.graphLoading?'Loading application graph':'No application graph yet',state.graphError||'Run analysis to create the source graph.',state.graphError?'<button class="secondary-button" data-action="load-graph">Try again</button>':'');
 const report=state.analysis,query=state.graphQuery.toLowerCase();const found=query?report.graph.nodes.filter(n=>[n.label,n.provenance.file].join(' ').toLowerCase().includes(query)).slice(0,7):[];
 const toolbar=`<div class="graph-controls"><label><span class="sr-only">Graph focus</span><select data-graph-focus aria-label="Graph focus">${report.paths.map(p=>`<option value="${html(p.id)}" ${p.id===state.pathId&&!state.focusId?'selected':''}>${html(p.title)}</option>`).join('')}${state.focusId?'<option value="custom" selected>Selected node</option>':''}</select></label><div class="graph-search"><label class="analysis-search"><span class="sr-only">Find a graph node</span><input type="search" data-search="graph" placeholder="Find a function or file" value="${html(state.graphQuery)}" autocomplete="off"></label>${query?`<div class="graph-search-results" role="listbox" aria-label="Matching graph nodes">${found.map(n=>`<button role="option" data-focus-node="${html(n.id)}"><strong>${html(n.label)}</strong><small>${html(n.provenance.file)}:${n.provenance.startLine}</small></button>`).join('')||'<p>No matching nodes</p>'}</div>`:''}</div></div>`;
 const node=report.graph.nodes.find(n=>n.id===state.nodeId);
 return `${choices}${toolbar}<div class="analysis-split graph-split"><div class="graph-surface">${renderApplicationGraph(report,{pathId:state.pathId,focusId:state.focusId,expanded:state.expanded,selectedId:state.nodeId})}</div><aside class="analysis-inspector graph-inspector" aria-label="Graph node details">${renderNodeInspector(node,{excerpt:state.excerpt,error:state.excerptError})}</aside></div>`;
}
function renderEvidence(state){
 const report=state.report,snapshot=state.discovery,graph=state.analysis;let content='';
 if(state.evidenceTab==='sources')content=report?`<div class="pane-heading"><div><h3>Reviewed sources</h3><p>${list(report.sources).length} source records &middot; ${report.catalog?.reviewCoverage?.reviewed||0} advisory prerequisites reviewed</p></div></div><div class="source-grid">${list(report.sources).map(renderSource).join('')}</div>`:empty('No reviewed context yet','Run analysis to match the recorded environment to sources.');
 if(state.evidenceTab==='run'){
 const engine=graph?.graph?.engine||report?.codeContext?.engine,resources=graph?.graph?.resources||report?.codeContext?.resources;
 content=`<h3>Run details</h3><div class="tool-cards"><div><strong>Nmap</strong><span>${html([...new Set(list(snapshot?.scope?.engines).map(e=>e.version))].join(', ')||'No engine record')}</span><small>Bounded active checks</small></div><div><strong>Zeek</strong><span>${html(snapshot?.passive?.version||'No capture record')}</span><small>Normal traffic capture</small></div><div><strong>Joern</strong><span>${html(engine?.version||'No graph record')}</span><small>${engine?.cacheHit?'Reused matching source':'On-demand source analysis'}</small></div></div><dl class="technical-facts"><dt>Discovery recorded</dt><dd>${time(snapshot?.capturedAt||report?.discovery?.capturedAt)}</dd><dt>Discovery run</dt><dd>${html(snapshot?.runId||report?.discovery?.runId||'Not recorded')}</dd><dt>Context run</dt><dd>${html(report?.runId||'Not recorded')}</dd><dt>Source revision</dt><dd>${html(graph?.source?.id||report?.codeContext?.sourceId||'Not recorded')}</dd><dt>Graph run</dt><dd>${html(graph?.runId||report?.codeContext?.analysisRunId||'Not recorded')}</dd><dt>Source verification</dt><dd>${html(graph?.runtime?.fileVerification||report?.codeContext?.runtime?.fileVerification||'Not recorded')}</dd>${resources?`<dt>Recorded analysis time</dt><dd>${Number(resources.wallSeconds).toFixed(1)} s</dd><dt>CPU</dt><dd>${Number(resources.containerCpuSeconds).toFixed(1)} core-seconds</dd><dt>Peak container memory</dt><dd>${(Number(resources.containerPeakBytes)/1048576).toFixed(1)} MiB</dd>`:''}</dl><p class="quiet">Resource figures describe the saved cold analysis. Reusing the graph does not rerun Joern.</p>${graph?.runtime?.unavailable?`<p class="small-notice">${html(graph.runtime.unavailable)}</p>`:''}`;
 }
 if(state.evidenceTab==='connections'){
 const observed=list(snapshot?.links).filter(l=>l.status==='observed_connection');
 const rows=state.connectionMode==='observed'?observed.map(l=>({from:l.source,to:l.target,endpoint:l.protocol+' :'+l.port,result:'Observed traffic'})):list(snapshot?.observations).map(o=>({from:o.originId,to:o.assetId,endpoint:(o.protocol?.name||'TCP')+' :'+o.port,result:o.state}));
 const pages=Math.max(1,Math.ceil(rows.length/10));state.connectionPage=Math.min(state.connectionPage,pages-1);const shown=rows.slice(state.connectionPage*10,state.connectionPage*10+10);
 content=`<div class="pane-heading"><div><h3>Communication evidence</h3><p>Observed application traffic is separate from active reachability checks.</p></div></div><div class="filter-pills"><button data-connection-mode="observed" aria-pressed="${state.connectionMode==='observed'}">Observed traffic<span>${observed.length}</span></button><button data-connection-mode="checks" aria-pressed="${state.connectionMode==='checks'}">Active checks<span>${list(snapshot?.observations).length}</span></button></div><div class="connection-evidence-table"><table class="analysis-table"><thead><tr><th>From</th><th>To</th><th>Endpoint</th><th>Evidence</th></tr></thead><tbody>${shown.map(r=>`<tr><td>${html(r.from)}</td><td>${html(r.to)}</td><td>${html(r.endpoint)}</td><td>${html(r.result)}</td></tr>`).join('')||'<tr><td colspan="4">No records in this snapshot.</td></tr>'}</tbody></table></div><div class="list-pagination"><span>${rows.length} records</span><button class="text-button" data-connection-page="previous" ${!state.connectionPage?'disabled':''}>Previous</button><button class="text-button" data-connection-page="next" ${state.connectionPage>=pages-1?'disabled':''}>Next</button></div><p class="quiet">A successful probe shows reachability from its origin at that time. It does not prove actor permission or normal traffic.</p>`;
 }
 if(state.evidenceTab==='limits')content=`<h3>Coverage and limits</h3><ul class="coverage-list">${[...new Set([...list(report?.limitations),...list(graph?.limitations)])].map(s=>`<li>${html(s)}</li>`).join('')||'<li>No analysis recorded yet.</li>'}</ul><p class="small-notice">Context matches do not confirm vulnerabilities. Unknown conditions remain unknown. AI planning and attack execution are separate.</p>`;
 return `<div class="inspector-tabs evidence-tabs" role="tablist" aria-label="Evidence categories">${[['sources','Sources'],['connections','Connections'],['run','Run details'],['limits','Coverage']].map(([id,label])=>`<button role="tab" aria-selected="${id===state.evidenceTab}" tabindex="${id===state.evidenceTab?0:-1}" data-evidence-tab="${id}">${label}</button>`).join('')}</div><div class="evidence-content">${content}</div>`;
}
export function mountKnowledge({sandbox,container,onPlan}){
 if(container.analysisController)return container.analysisController;
 const api=window.crucible.sandboxes;
 const state={view:'summary',report:null,discovery:null,analysis:null,error:null,busy:false,loading:true,phase:0,graphLarge:false,graphMode:'code',pathId:'industrial_read',nodeId:null,focusId:null,expanded:[],graphQuery:'',graphLoading:false,graphError:null,excerpt:null,excerptError:null,assetId:null,assetQuery:'',assetMore:false,securityFilter:'relevant',securityPage:0,securityQuery:'',resultId:null,detailTab:'details',conditionIndex:null,evidenceTab:'sources',connectionMode:'observed',connectionPage:0,exportOpen:false};
 let epoch=0,graphEpoch=0,destroyed=false;
 const alive=()=>!destroyed&&container.isConnected;
 const views=[['summary','Summary'],['assets','Assets'],['security','Security'],['graph','Graph'],['evidence','Evidence']];
 container.classList.add('analysis-shell');container.setAttribute('aria-label','Environment analysis');
 function banner(){const status=analysisStatus(state);if(!status.message)return '';return `<div class="analysis-banner ${status.tone}" role="status"><span class="banner-icon">!</span><span>${html(status.message)}</span><button class="text-button" data-action="diagnostics">Details</button></div>`;}
 function render(){
  if(!alive())return;
  const active=document.activeElement,inside=container.contains(active),search=inside?active.dataset?.search:null,selection=search?active.selectionStart:null;
  const focusedTab=inside&&active.getAttribute('role')==='tab'?{view:active.dataset.view,detail:active.dataset.detailTab,evidence:active.dataset.evidenceTab}:null;
  const focusedGraphSelect=inside&&active.matches('[data-graph-focus]');
  const status=analysisStatus(state);
  container.innerHTML=`<header class="analysis-header"><div><span class="eyebrow">Environment intelligence</span><div class="analysis-title"><h2>Analysis</h2><span id="analysis-status">${badge(status.label,status.tone)}</span></div><p>Discover assets. Connect code. Review what matters.</p></div><div class="analysis-actions">${onPlan?'<button class="secondary-button" data-action="plan">Plan security tests</button>':''}<div class="export-control"><button class="secondary-button" data-action="export-menu" aria-expanded="${state.exportOpen}" ${state.busy||!state.report&&!state.discovery?'disabled':''}>Export <span aria-hidden="true">&#8964;</span></button>${state.exportOpen?`<div class="export-menu"><button data-action="export-context" ${!state.report?'disabled':''}>Security context JSON</button><button data-action="export-discovery" ${!state.discovery?'disabled':''}>Discovery JSON</button></div>`:''}</div><button class="primary-button" id="run-analysis" data-action="run" ${state.busy||sandbox.runtimeStatus&&!['running','unverified','degraded','discovering','analyzing_source','building_knowledge'].includes(sandbox.runtimeStatus)?'disabled':''}>${state.busy?'<span class="analysis-spinner" aria-hidden="true"></span> Analysing':state.report?'Refresh analysis':'Run analysis'}</button></div></header><div id="analysis-banner">${banner()}</div><div id="analysis-progress" role="status" aria-live="polite">${state.busy?`<ol class="analysis-steps">${['Discover assets','Analyse source','Build context'].map((label,i)=>`<li class="${state.phase===i+1?'active':state.phase>i+1?'done':''}"><span>${state.phase>i+1?'&#10003;':i+1}</span>${label}</li>`).join('')}</ol>`:''}</div><nav class="analysis-tabs" role="tablist" aria-label="Analysis views">${views.map(([id,label])=>`<button role="tab" aria-label="${label}" id="analysis-tab-${id}" aria-controls="analysis-content" aria-selected="${state.view===id}" tabindex="${state.view===id?0:-1}" data-view="${id}">${label}${id==='security'&&count(state.report,'insufficient_information')?`<span class="tab-count">${count(state.report,'insufficient_information')}</span>`:''}</button>`).join('')}</nav><section class="analysis-pane ${state.view}" id="analysis-content" role="tabpanel" aria-labelledby="analysis-tab-${state.view}">${renderPane()}</section><div class="analysis-live" role="status" aria-live="polite">${html(state.notice||'')}</div>`;
  installGraphInteraction(container);
  if(state.graphLarge&&state.view==='graph')showLargeGraph();
  if(search){const input=container.querySelector(`[data-search="${search}"]`);if(input){input.focus({preventScroll:true});if(selection!==null)input.setSelectionRange(selection,selection);}}
  else if(focusedGraphSelect)container.querySelector('[data-graph-focus]')?.focus({preventScroll:true});
  else if(focusedTab){const selector=focusedTab.view?'[data-view="'+focusedTab.view+'"]':focusedTab.detail?'.inspector-tabs [data-detail-tab="'+focusedTab.detail+'"]':'[data-evidence-tab="'+focusedTab.evidence+'"]';container.querySelector(selector)?.focus({preventScroll:true});}
 }
 function renderPane(){
  if(state.view==='summary'&&state.busy&&!state.report)return empty('Building your snapshot','Discovery, code analysis and security matching run in order. Progress appears above.');
  if(state.view==='summary')return state.report?renderKnowledge(state.report):state.discovery?renderDiscoverySummary(state.discovery):empty(state.loading?'Loading saved analysis':'Understand your environment',state.loading?'Checking for an existing snapshot.':'One run discovers the environment, builds the application graph and prepares security context.',state.loading?'':'<button class="text-button" data-action="run">Run your first analysis &rarr;</button>');
  if(state.view==='assets')return state.discovery||state.report?renderAssets(state):empty('No assets recorded','Run analysis to discover assets and their connections.');
  if(state.view==='security')return renderSecurity(state);
  if(state.view==='graph')return renderGraphView(state);
  return renderEvidence(state);
 }
 function showLargeGraph(){
  if(container.querySelector('.graph-large-dialog'))return;
  const workspace=container.querySelector('.graph-workspace');if(!workspace)return;
  const dialog=document.createElement('dialog');dialog.className='graph-large-dialog';dialog.setAttribute('aria-label','Expanded graph');
  dialog.append(workspace);container.append(dialog);
  dialog.addEventListener('cancel',event=>{event.preventDefault();event.stopPropagation();closeLargeGraph();});
  dialog.showModal();
 }
 function closeLargeGraph(){
  const dialog=container.querySelector('.graph-large-dialog');state.graphLarge=false;
  if(dialog){const workspace=dialog.querySelector('.graph-workspace');if(workspace)container.querySelector('.analysis-pane.graph')?.append(workspace);dialog.close();dialog.remove();}
  const button=container.querySelector('[data-action="graph-large"]');if(button){button.innerHTML='Expand graph <span aria-hidden="true">&#8599;</span>';button.setAttribute('aria-expanded','false');button.focus({preventScroll:true});}
 }
 function chooseView(view){if(!views.some(([id])=>id===view))return;if(view!=='graph')state.graphLarge=false;state.view=view;state.exportOpen=false;render();container.querySelector('#analysis-tab-'+view)?.focus({preventScroll:true});if(view==='graph'&&state.graphMode==='code'&&!state.analysis)loadGraph();}
 async function loadGraph(){
  if(state.graphLoading)return;const generation=++graphEpoch,operationEpoch=epoch;state.graphLoading=true;state.graphError=null;render();
  try{const value=await api.applicationAnalysis(sandbox.id);if(generation!==graphEpoch||operationEpoch!==epoch||!alive())return;state.analysis=value;}
  catch(error){if(generation===graphEpoch&&operationEpoch===epoch&&alive())state.graphError=error.code==='NO_ANALYSIS'?'No application graph has been recorded. Run analysis to create it.':error.message;}
  finally{if(generation===graphEpoch&&operationEpoch===epoch){state.graphLoading=false;render();}}
 }
 async function run(){
  if(state.busy)return;const generation=++epoch;++graphEpoch;state.graphLoading=false;state.busy=true;state.loading=false;state.error=null;state.exportOpen=false;state.notice='';state.phase=1;if(state.report)state.report={...state.report,isStale:true};render();
  try{
   const {discovery,analysis,report}=await runAnalysisWorkflow(api,sandbox.id,(phase,result)=>{state.phase=phase;if(result?.discovery)state.discovery=result.discovery;if(result?.analysis)state.analysis=result.analysis;render();},()=>alive()&&generation===epoch);
   state.discovery=discovery;state.analysis=analysis;state.report=report;
   if(!alive()||generation!==epoch)return;state.notice='Analysis complete. No attacks were executed.';state.assetId=state.assetId||discovery.assets?.find(a=>a.id==='uploaded-application')?.id||discovery.assets?.[0]?.id;
  }catch(error){if(alive()&&generation===epoch)state.error=error.message;}
  finally{if(generation===epoch){state.busy=false;state.phase=0;render();}}
 }
 async function exportData(type){if(state.busy)return;state.exportOpen=false;state.notice='';render();try{const result=await (type==='context'?api.exportKnowledge(sandbox.id):api.exportDiscovery(sandbox.id));if(alive()){state.notice=result.cancelled?'Export cancelled.':'Export saved.';container.querySelector('.analysis-live').textContent=state.notice;}}catch(error){if(alive()){state.error=error.message;render();}}}
 function inspectNode(id){state.nodeId=id;container.querySelector('.graph-workspace')?.classList.add('has-selection');state.excerpt=null;state.excerptError=null;container.querySelectorAll('[data-graph-node]').forEach(n=>{const selected=n.dataset.graphNode===id;n.classList.toggle('selected',selected);n.setAttribute('aria-pressed',String(selected));});updateInspector();}
 function updateInspector(){const target=container.querySelector('.graph-inspector'),node=state.analysis?.graph.nodes.find(n=>n.id===state.nodeId);if(target)target.innerHTML=renderNodeInspector(node,{excerpt:state.excerpt,error:state.excerptError});}
 container.addEventListener('click',async event=>{
  const button=event.target.closest('button,[data-graph-node]');if(!button||button.disabled)return;const d=button.dataset;
  if(d.view){if(d.graphMode)state.graphMode=d.graphMode;chooseView(d.view);return;}
  if(d.copySource){try{await navigator.clipboard.writeText(d.copySource);state.notice='Source link copied.';}catch{state.notice='Could not copy the source link.';}const notice=container.querySelector('.analysis-live');if(notice)notice.textContent=state.notice;return;}
  if(d.action==='graph-large'){if(state.graphLarge)closeLargeGraph();else{state.graphLarge=true;button.innerHTML='Exit large view <span aria-hidden="true">&#8601;</span>';button.setAttribute('aria-expanded','true');showLargeGraph();}return;}
  if(d.action==='plan'){onPlan?.();return;}
  if(d.action==='run'){run();return;}
  if(d.action==='export-menu'){state.exportOpen=!state.exportOpen;render();if(state.exportOpen)container.querySelector('.export-menu button:not([disabled])')?.focus();return;}
  if(d.action==='export-context'){exportData('context');return;}
  if(d.action==='export-discovery'){exportData('discovery');return;}
  if(d.action==='load-graph'){loadGraph();return;}
  if(d.action==='diagnostics'){state.evidenceTab='run';chooseView('evidence');return;}
  if(d.asset){state.assetId=d.asset;state.assetMore=false;render();return;}
  if(d.action==='asset-more'){state.assetMore=!state.assetMore;render();return;}
  if(d.filter){state.securityFilter=d.filter;state.securityPage=0;state.resultId=null;state.detailTab='details';render();return;}
  if(d.result){state.resultId=d.result;state.detailTab='details';state.conditionIndex=null;render();return;}
  if(d.detailTab){state.detailTab=d.detailTab;state.conditionIndex=null;render();return;}
  if(d.condition!==undefined){state.conditionIndex=Number(d.condition);render();return;}
  if(d.page){state.securityPage+=d.page==='next'?1:-1;render();return;}
  if(d.evidenceTab){state.evidenceTab=d.evidenceTab;render();return;}
  if(d.connectionMode){state.connectionMode=d.connectionMode;state.connectionPage=0;render();return;}
  if(d.connectionPage){state.connectionPage+=d.connectionPage==='next'?1:-1;render();return;}
  if(d.graphMode){state.graphMode=d.graphMode;render();if(d.graphMode==='code'&&!state.analysis)loadGraph();return;}
  if(d.path){state.pathId=d.path;state.focusId=null;state.expanded=[];state.nodeId=null;state.graphMode='code';chooseView('graph');return;}
  if(d.graphNode){inspectNode(d.graphNode);return;}
  if(d.focusNode){state.focusId=d.focusNode;state.nodeId=d.focusNode;state.expanded=[];state.graphQuery='';render();return;}
  if(d.expandNode){if(selectGraph(state.analysis,{pathId:state.pathId,focusId:state.focusId,expanded:state.expanded}).nodes.length>=32){state.excerptError='This view is limited to 32 nodes. Search for a different function to explore another area.';updateInspector();return;}state.expanded=[...new Set([...state.expanded,d.expandNode])];render();return;}
  if(d.inspectCode){const id=d.inspectCode,generation=epoch;button.disabled=true;try{const result=await api.retrieveCode(sandbox.id,[id]);if(alive()&&generation===epoch&&state.nodeId===id){state.excerpt=result.items.map(i=>`${i.reference.file}:${i.reference.startLine}\n\n${i.snippet}`).join('\n');state.excerptError=null;updateInspector();}}catch(error){if(alive()&&generation===epoch&&state.nodeId===id){state.excerptError=error.message;updateInspector();}}finally{if(button.isConnected)button.disabled=false;}}
 });
 container.addEventListener('input',event=>{const type=event.target.dataset.search;if(!type)return;if(type==='assets')state.assetQuery=event.target.value;if(type==='security'){state.securityQuery=event.target.value;state.securityPage=0;}if(type==='graph')state.graphQuery=event.target.value;render();});
 container.addEventListener('change',event=>{if(event.target.matches('[data-graph-focus]')&&event.target.value!=='custom'){state.pathId=event.target.value;state.focusId=null;state.expanded=[];state.nodeId=null;state.excerpt=null;render();}});
 container.addEventListener('keydown',event=>{
  const node=event.target.closest('[data-graph-node]');if(node&&['Enter',' '].includes(event.key)){event.preventDefault();inspectNode(node.dataset.graphNode);return;}
  if(event.key==='Escape'&&state.exportOpen){event.preventDefault();event.stopPropagation();state.exportOpen=false;render();container.querySelector('[data-action="export-menu"]')?.focus();return;}
  const button=event.target.closest('[role=tab]');if(!button||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const tabs=[...button.closest('[role=tablist]').querySelectorAll('[role=tab]')],i=tabs.indexOf(button),index=event.key==='Home'?0:event.key==='End'?tabs.length-1:(i+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;const target=tabs[index],data={...target.dataset};target.click();const key=data.view?'view':data.detailTab?'detail-tab':'evidence-tab';const value=data.view||data.detailTab||data.evidenceTab;container.querySelector(`[data-${key}="${value}"]`)?.focus();
 });
 render();
 const initialEpoch=epoch;
 Promise.allSettled([api.discovery(sandbox.id),api.knowledge(sandbox.id)]).then(results=>{
  if(!alive()||epoch!==initialEpoch)return;state.loading=false;
  if(results[0].status==='fulfilled'){state.discovery=results[0].value;state.assetId=state.discovery.assets?.find(a=>a.id==='uploaded-application')?.id||state.discovery.assets?.[0]?.id;}
  if(results[1].status==='fulfilled')state.report=results[1].value;
  for(const result of results)if(result.status==='rejected'&&!['NO_DISCOVERY','NO_KNOWLEDGE','ENOENT'].includes(result.reason.code))state.error=result.reason.message;
  render();
 });
 const timer=setInterval(()=>{if(!alive()){clearInterval(timer);return;}const target=container.querySelector('#analysis-status');if(target){const status=analysisStatus(state);target.innerHTML=badge(status.label,status.tone);container.querySelector('#analysis-banner').innerHTML=banner();}},30000);
 const controller={run,chooseView,acceptResults:result=>{if(!alive()||state.busy)return;++epoch;++graphEpoch;Object.assign(state,result,{loading:false,graphLoading:false,error:null,nodeId:null,focusId:null,expanded:[],excerpt:null,notice:'Analysis complete. No attacks were executed.'});render();},getState:()=>state,destroy:()=>{destroyed=true;++epoch;++graphEpoch;clearInterval(timer);}};container.analysisController=controller;return controller;
}
export function openKnowledge({sandbox,showModal}){const dialog=showModal('');dialog.classList.add('analysis-dialog');dialog.setAttribute('aria-label','Environment analysis');dialog.innerHTML='<button class="icon-button analysis-close" aria-label="Close analysis">&times;</button><div class="analysis-mount"></div>';dialog.querySelector('.analysis-close').addEventListener('click',()=>dialog.close());const controller=mountKnowledge({sandbox,container:dialog.querySelector('.analysis-mount')});dialog.addEventListener('close',()=>controller.destroy(),{once:true});return dialog;}
