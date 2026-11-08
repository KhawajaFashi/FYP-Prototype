const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={conditions_verified:'Match conditions met',potentially_relevant:'Potentially relevant',not_applicable:'Not applicable',insufficient_information:'More information needed'};
const conditionLabels={supported:'Supported by evidence',not_supported:'Does not match',unknown:'Unknown'};

export function renderKnowledge(report){
 const stale=report.isStale||report.discovery.isStale||report.discovery.status!=='complete';
 return `<p class="discovery-notice ${stale?'attention':''}" role="status">${stale?'Historical or incomplete context. Run discovery again and rebuild before using it for current decisions.':'Context matched to the recorded discovery snapshot.'} This report does not confirm vulnerabilities or execute tests.</p>
 <div class="discovery-summary"><div><strong>${report.summary.conditions_verified}</strong><span>Match conditions met</span></div><div><strong>${report.summary.potentially_relevant}</strong><span>Potentially relevant</span></div><div><strong>${report.summary.not_applicable}</strong><span>Not applicable</span></div><div><strong>${report.summary.insufficient_information}</strong><span>Need more information</span></div></div>
 <p class="knowledge-meta">${escape(report.catalog.reviewCoverage?`Advisory prerequisites reviewed: ${report.catalog.reviewCoverage.reviewed}/${report.catalog.reviewCoverage.advisories}. Source version conflicts: ${report.catalog.reviewCoverage.versionConflicts.length}.`:"No source-bound deployment review in this historical context.")}<br>${escape(report.catalog.importedAt?"Official source import: "+report.catalog.importedAt+" · npm SemVer matching · local/offline build":"Legacy reviewed starter catalog")}<br>Discovery ${escape(report.discovery.runId)} · ${escape(report.discovery.capturedAt)}<br>Catalog ${escape(report.catalog.revision)} · reviewed ${escape(report.catalog.reviewedAt)}</p>
 ${report.sourceReviewOverdue?'<p class="discovery-notice attention">The source review is overdue. Refresh the reviewed catalog before relying on this context.</p>':''}
 <section><h3>Matched security context</h3><p>Each item explains its evidence and missing conditions. A technique is possible behavior, not an observed attack. An advisory outside its affected version range is excluded.</p>
 ${report.results.map(result=>`<article class="knowledge-card"><div class="knowledge-card-heading"><strong>${escape(result.title)}</strong><span class="knowledge-label ${escape(result.status)}">${escape(labels[result.status])}</span></div><p>${escape(result.assetId)}${result.linkId?' · Link '+escape(result.linkId):''}${result.identifiers.length?' · '+escape(result.identifiers.join(', ')):''}</p><p>${escape(result.summary)}</p><p>${result.upstream?.versionNote?escape(result.upstream.versionNote):''}</p><p>${result.upstream?.evidenceNote?escape(result.upstream.evidenceNote):''}</p><p>${result.reasons.map(escape).join(' ')}</p><details><summary>Evidence and prerequisites</summary><ul>${result.conditions.map(c=>`<li><strong>${escape(c.label)}</strong> — ${escape(c.evaluation==='not_evaluated_version_excluded'?'Not evaluated: version excluded':conditionLabels[c.status])}${c.evidence.length?`<pre>${escape(JSON.stringify(c.evidence,null,2))}</pre>`:''}</li>`).join('')}</ul><p><strong>Possible consequence:</strong> ${escape(result.possibleConsequence)}</p><p><strong>Verification still needed:</strong> ${escape(result.verification)}</p><p><strong>Sources:</strong> ${escape(result.sourceIds.join(', '))}</p><p>This is context only. Vulnerability confirmed: no.</p></details></article>`).join('')||'<p>No catalog records matched the available facts. This does not establish that the environment is secure.</p>'}</section>
 <details><summary>Reviewed sources (${report.sources.length})</summary>${report.sources.map(source=>`<div class="knowledge-source"><strong>${escape(source.title)}</strong><p>${escape(source.publisher)} · ${source.reviewType==='automated_official_import'?'Imported':'Reviewed'} ${escape(source.reviewedAt)}${source.stixId?' · STIX '+escape(source.stixId):''}</p><p class="knowledge-source-url">${escape(source.url)}</p></div>`).join('')}</details>
 <details><summary>Coverage and phase boundaries</summary><ul>${report.limitations.map(note=>`<li>${escape(note)}</li>`).join('')}</ul><p>AI planning: separate phase. Attack execution: separate phase.</p>${report.unmatchedRecords.map(r=>`<p>${escape(r.recordId)}: ${escape(r.reason)}</p>`).join('')}</details>`;
}

export function openKnowledge({sandbox,showModal}){
 const dialog=showModal('');dialog.classList.add('discovery-modal','knowledge-modal');dialog.setAttribute('aria-label','Security knowledge');
 dialog.innerHTML=`<div class="modal-heading"><div><h2>Security knowledge</h2><p>${escape(sandbox.name)}</p></div><button class="icon-button" id="close-knowledge" aria-label="Close security knowledge">×</button></div><p>Match the saved Phase 2 facts to a reviewed catalog. This does not start discovery, AI planning or attack execution.</p><div class="runtime-controls"><button class="primary-button" id="build-knowledge">Build security context</button><button class="secondary-button" id="export-knowledge" disabled>Export context JSON</button></div><p id="knowledge-progress" role="status">Loading saved context…</p><div id="knowledge-results"></div>`;
 const progress=dialog.querySelector('#knowledge-progress'),content=dialog.querySelector('#knowledge-results'),build=dialog.querySelector('#build-knowledge'),exportButton=dialog.querySelector('#export-knowledge');
 let busy=false,report=null;
 const show=value=>{report=value;if(!dialog.isConnected)return;content.innerHTML=renderKnowledge(report);exportButton.disabled=false;progress.textContent='Showing saved security context.';};
 dialog.querySelector('#close-knowledge').addEventListener('click',()=>dialog.close());
 build.addEventListener('click',async()=>{
  if(busy)return;busy=true;build.disabled=true;exportButton.disabled=true;progress.textContent='Matching the saved assets and topology…';
  try{show(await window.crucible.sandboxes.buildKnowledge(sandbox.id));if(dialog.isConnected)progress.textContent='Security context built. No tests were executed.';}
  catch(error){if(dialog.isConnected)progress.textContent=error.message;}
  finally{busy=false;if(dialog.isConnected){build.disabled=false;exportButton.disabled=!report;}}
 });
 exportButton.addEventListener('click',async()=>{
  exportButton.disabled=true;try{const result=await window.crucible.sandboxes.exportKnowledge(sandbox.id);if(!result.cancelled)progress.textContent='Security context JSON exported.';}catch(error){progress.textContent=error.message;}finally{if(dialog.isConnected)exportButton.disabled=busy||!report;}
 });
 // Do not let an older initial read replace a report built while it was loading.
 build.disabled=true;
 window.crucible.sandboxes.knowledge(sandbox.id).then(show).catch(error=>{if(dialog.isConnected)progress.textContent=error.message;}).finally(()=>{if(dialog.isConnected)build.disabled=false;});
 return dialog;
}
