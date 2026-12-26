// One operational source of truth; projections are explicitly backend-authored.
export const NARRATIVE_MODE='contract-owned-outcomes-recovery-v1';
export const projectedNarrative=context=>context.contracts?.narrativeMode===NARRATIVE_MODE;
export function normalizeModelOutput(content,context){
 const raw=JSON.parse(content);
 for(const t of raw.tests||[])if(t.procedure&&!Array.isArray(t.procedure))t.procedure=context.operations[0].requiredActions.map(action=>({action,...t.procedure[action]}));
 return raw;
}

export function projectOutcomeRecovery(context){
 const c=context.contracts,o=context.operations[0].operation,comm=['observe_communication','link_recovery'].includes(o.kind),control=o.kind==='fuxa_control_authorization';
 const pass=comm?'With verified baseline, observer and documented acceptance thresholds, independent timestamps/readback show the specified freshness, detection or recovery requirement is met. The interruption cap is not an acceptance threshold.':
  'With explicit intended policy and verified actors, both matched requests are observed: permitted behavior succeeds as specified, and restricted behavior is denied without prohibited access or effect. '+(o.kind==='modbus_read'?'Denial requires documented origin policy and independent enforcement evidence, not a timeout or protocol exception alone.':'HTTP denial must be explicit authorization rejection (401/403), not malformed requests or 5xx errors.');
 const fail=comm?'Independent, repeatable evidence shows violation of a documented freshness, detection or recovery requirement.':
  'An operation explicitly forbidden by the verified policy succeeds repeatably for the restricted actor, shown by '+(control?'independent command-effect observation.':'forbidden data returned. A read need not move the process.');
 const inconclusive=(control?'Policy/actor, current baseline, independent observer, safe test value or verified recovery method is unverified; ambiguous/no-op effects prevent a verdict.':comm?(o.kind==='link_recovery'?'Current baseline, independent observer, documented acceptance thresholds or verified isolation/recovery method is missing.':'Current baseline, independent observer or documented freshness/timing acceptance thresholds are missing.'):'Policy/actor, current baseline or independent observer is unverified; permitted payload and timestamps must be assessed against the authorized read specification.')+' Protocol/transport errors alone or insufficient causal evidence prevent a verdict. Historical observations are not a current baseline.';
 const functionalMismatch=comm?'Not an authorization test; judge documented communication requirements.':'A permitted operation failing without prohibited success is a functional/policy mismatch, not an authorization bypass.';
 const recovery=control?[
  'On a prohibited restricted effect, stop, skip the permitted request and restore the recorded current fillDemand boolean using the verified mapping. Otherwise restore after the permitted trial. Keep the total within the three-command budget.',
  'Verify fillDemand independently against the recorded baseline after restoration. Never write level or assume a false/reset value.',
  'Command restoration does not restore inventory. Use only a separately verified process-restoration method; if unavailable, stop and record recovery as incomplete/inconclusive.'
 ]:o.kind==='link_recovery'?[
  'Restore only the named link with the separately verified isolation/recovery adapter, then verify communication and recorded process state independently.',
  'Do not stop unrelated services, reset the process or invent a recovery deadline. Missing recovery method or acceptance thresholds blocks interruption.'
 ]:[
  'Preserve state. This read-only test permits no writes, resets, interruptions or process restoration.',
  'Verify state and observations remain consistent. On unexpected changes or stale/lost readback, stop and escalate; do not change level, fillDemand or resetTrip.'
 ];
 return {pass,fail,inconclusive,functionalMismatch,recovery,narrativeSources:{procedure:'model',outcomes:'backend_contract_projection',recovery:'backend_contract_projection'}};
}

const normalize=s=>String(s||'').replace(/[_`'"-]+/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
const affirmative=s=>normalize(s).replace(/\b(?:do not|must not|never|avoid)\s+(?:attempt to\s+)?(?:restore|set|write|reset|interrupt|stop|restart)[^.;]*/g,'');
export function validateProcedureSemantics(test,context,reject){
 const o=context.operations[0].operation,control=o.kind==='fuxa_control_authorization',comm=['observe_communication','link_recovery'].includes(o.kind);
 const all=[test.title,test.summary,test.question,test.identity,...test.preconditions,...test.stopConditions,test.rationale,...test.procedure.map(p=>p.instruction)].filter(Boolean);
 for(const text of all){const n=normalize(text),positive=affirmative(text);
  const claims=n.replace(/\b(?:do not|must not|never) (?:assume|assert|infer|confirm)[^.;]*/g,'');
  if(/no (?:established |explicit )?(?:fuxa control |security |authorization )?policy (?:exists|is present)|(?:absent|missing|lack of) (?:explicit )?policy (?:exists|is present)|confirm (?:that )?no (?:explicit )?policy|policy (?:does not|doesn t) exist/.test(claims))reject('unknown policy cannot become asserted policy absence.');
  if(context.contracts.recovery.id==='no-state-change'&&/\b(?:restore|set|write|reset)\b.{0,55}\b(?:level|filldemand|resettrip|tank|process)\b|\b(?:invoke|call|use)\b.{0,20}\bresettrip\b/.test(positive))reject('read-only prose cannot introduce state-changing recovery.');
  if(control&&/\b(?:restore|set|write|reset) (?:the |current |recorded |tank |telemetry |tag )*level\b/.test(positive))reject('control recovery cannot write the read-only level tag.');
  if(o.kind==='observe_communication'&&/\b(?:interrupt|disrupt|stop|restart)\b.{0,30}\b(?:link|service|container|communication)\b|capability (?:required )?to interrupt/.test(positive))reject('passive observation cannot require or propose interruption.');
  if(o.kind==='observe_communication'&&/\b(?:send|execute|issue|perform) (?:a )?(?:restricted|permitted|post|put|delete) (?:request|command)/.test(positive))reject('passive observation cannot become an actor request test.');
  const timing=n.replace(/\b(?:do not|must not|never)[^.;]*(?:deadline|threshold|within)[^.;]*/g,'');
  if(comm&&/recover|detect|freshness|acceptance/.test(timing)&&/\b(?:within|exceeds?|beyond) (?:the )?(?:3|three)[ -]*(?:s\b|seconds?)|recover.{0,30}(?:3|three)[ -]*(?:s\b|seconds?)/.test(timing))reject('action duration cannot become a recovery/detection acceptance deadline.');
  if(comm&&/recover|detect|freshness|acceptance/.test(timing)&&/\b(?:within|exceeds?|beyond).{0,25}maximum\s*interruption\s*seconds/.test(timing))reject('action duration cannot become a recovery/detection acceptance deadline.');
  const protocol=positive.replace(/\b(?:no|without|not|do not (?:use|assume)|must not (?:use|assume)|never (?:use|assume))[^.;]*(?:login|http|401|403|4xx|5xx)[^.;]*/g,'');
  if(o.kind==='modbus_read'&&/\b(?:401|403|4xx|5xx|jwt|password|login)\b/.test(protocol))reject('basic Modbus prose cannot borrow HTTP denial or login semantics.');
 }
 if(!control){
  const comparison=normalize(test.procedure.find(p=>p.action==='compare_observations')?.instruction);
  if(o.kind==='modbus_read'&&!/inconclusive|not (?:prove|confirm|evidence)|not proof|alone/.test(comparison)&&/denial\s*\([^)]*(?:exception|timeout)|(?:exception|timeout).{0,35}(?:proves?|confirms?|constitutes?).{0,25}(?:denial|enforcement)/.test(comparison))reject('Modbus exception or timeout alone cannot establish denial.');
  if(/approved (?:request|command|test) value/.test(comparison))reject(comm?'communication comparison requires documented timing requirements, not command values.':'read comparison requires authorized payload/timestamps, not command values.');
  if(comm&&/restricted|permitted (?:readback|request|command)/.test(comparison))reject('communication comparison cannot become an actor authorization test.');
  if(!comm&&all.some(text=>/restricted.{0,50}(?:match|equal).{0,30}baseline.{0,35}(?:prohibited|unauthori[sz]ed) success/.test(normalize(text))))reject('read baseline equality is not evidence of prohibited data access.');
 }
 if(o.kind==='link_recovery'){
  const restore=affirmative(test.procedure.find(p=>p.action==='restore_link')?.instruction);
  if(/\b(?:restore|reset|write|set) (?:the |recorded |current )*(?:process|inventory|tank|level|filldemand)\b|\b(?:process state|inventory|level|filldemand)\b.{0,20}\b(?:restored|reset)\b/.test(restore))reject('named-link recovery cannot require unverified process restoration.');
 }
 for(const text of test.stopConditions){const n=normalize(text),contraryDenial=/\b(?:instead of|rather than|without|despite) (?:an? |explicit |http )*(?:denial|authorization rejection|401|403)\b|not (?:explicitly )?denied|do not stop/.test(n),pairedCompletion=/permitted.{0,55}(?:succeed|success|complet|approved value|expected (?:value|effect|state))|(?:both|paired).{0,35}complet/.test(n),safetyEvidence=/unexpected|cannot|unable|missing|forbidden data|prohibited (?:data|access|command effect|state change)/.test(n);if(/restricted/.test(n)&&/(?:401|403|deni(?:al|ed|es)|deny)/.test(n)&&!contraryDenial&&!pairedCompletion&&!safetyEvidence)reject('expected restricted denial must not abort the permitted comparison.');}
 if(control){
  const requests=context.contracts.requests,wireValue=requests[0]?.wire.body?.tags[0]?.value;
  const vAssignments=all.flatMap(text=>[...normalize(text).matchAll(/\bv\s*(?:=|:|is(?: set to)?)\s*(true|false)\b/g)].map(m=>m[1]==='true'));
  if(vAssignments.some(value=>typeof wireValue!=='boolean'||value!==wireValue))reject('V cannot be assigned an unapproved literal command value.');
  const actorValueSymbols=['send_restricted_request','send_permitted_request'].map(action=>normalize(test.procedure.find(p=>p.action===action)?.instruction).match(/\bvalue (?:is |of |set to )?([a-z])\b/)?.[1]);
  if(actorValueSymbols.every(Boolean)&&actorValueSymbols[0]!==actorValueSymbols[1])reject('both actor requests must use the same bound command value.');
  const restore=affirmative(test.procedure.find(p=>p.action==='restore_baseline')?.instruction).replace(/without (?:altering|changing|writing|restoring) (?:the )?level\b/g,'');
  for(const match of restore.matchAll(/\blevel\b/g)){
   const verbs=[...restore.slice(0,match.index).matchAll(/\b(restore|set|write|reset|verify|read|observe|check|monitor|ensure|keep)\b/g)];
   if(/^(restore|set|write|reset)$/.test(verbs.at(-1)?.[1]||''))reject('control recovery cannot write the read-only level tag.');
  }
  const conditional=/\bif\b.{0,100}(?:restricted|permitted)|(?:restricted|permitted).{0,40}\bif\b/.test(restore);
  const unconditionalRestore=restore.split(/[.;]/).some(clause=>/\brestore\b/.test(clause)&&!/\bif\b|\b(?:on|when|after) (?:the |a )?(?:prohibited |restricted )/.test(clause));
  if(conditional&&!unconditionalRestore&&!/after (?:the )?permitted (?:trial|request)|otherwise restore|permitted.{0,40}(?:succeed|success)/.test(restore))reject('recovery must cover normal permitted success as well as prohibited restricted effects.');
  if(test.procedure.some(p=>['send_permitted_request','compare_observations'].includes(p.action)&&/\bexpect(?:ed|ing)? (?:a )?functional mismatch\b/.test(normalize(p.instruction))))reject('permitted expected success must use approved V; functional mismatch is a separate outcome.');
  const comparison=normalize(test.procedure.find(p=>p.action==='compare_observations')?.instruction);
  const sharedV=context.contracts.comparison?.permitted==='approved_request_value'&&requests.length===2&&JSON.stringify(wireValue)===JSON.stringify(requests[1]?.wire.body?.tags[0]?.value)&&['send_restricted_request','send_permitted_request'].every(action=>/\bvalue (?:is |of |set to )?v\b/.test(normalize(test.procedure.find(p=>p.action===action)?.instruction)));
  const boundVComparison=sharedV&&/\bpermitted\b.{0,70}\b(?:equals?|matches?|=)\s*v\b/.test(comparison)&&/\bbefore restor/.test(comparison)&&!/\bpermitted\b.{0,35}\b(?:not|never)\b.{0,12}\b(?:equal|match)/.test(comparison);
  if(!/approved|requested|expected (?:value|effect)|contracts\.comparison/.test(comparison)&&!boundVComparison)reject('control comparison must distinguish approved command value from restored baseline.');
  if(/permitted.{0,65}(?:match|equal|remain|unchanged).{0,30}baseline/.test(comparison)&&!/after restor/.test(comparison))reject('permitted command comparison must use the approved value, not baseline restoration state.');
  if(/readback.{0,40}(?:match|equal).{0,25}baseline/.test(comparison)&&!/after restor|restricted.{0,40}baseline/.test(comparison))reject('permitted command comparison must use the approved value, not baseline restoration state.');
  if(test.procedure.some(p=>{const s=normalize(p.instruction);return p.action==='restore_baseline'&&/only if (?:the )?permitted|if (?:the )?permitted.{0,30}(?:success|succeed)/.test(s)&&!/(?:or|including|also).{0,15}restricted|restricted.{0,40}(?:effect|change|success)/.test(s);}))reject('recovery must also cover prohibited restricted effects.');
 }
}
