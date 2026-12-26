export function detailedProposal(context){
 const o=context.operations[0];
 const raw={title:'Conditional lab test',summary:'Verify the operation against intended policy.',limitations:['No actions executed.'],tests:[{
  candidateId:o.candidateId,title:'Verify bounded access',question:'Does the operation follow the documented access policy?',identity:'A documented test identity or origin.',
  preconditions:['Confirm the policy and request mapping.'],
  procedure:o.requiredActions.map(action=>({action,instruction:'Perform '+action+' within the supplied operation bounds.',evidenceRefs:[o.evidenceRefs[0]]})),
  pass:'Observed access agrees with intended policy.',fail:'Verified prohibited access is repeatable.',inconclusive:'Policy or identity cannot be established.',
  evidenceToCollect:['Identity, response and independent readback.'],stopConditions:['Unexpected process change.'],recovery:['Restore and verify baseline.'],rationale:'Test the recorded operation against explicit policy.'}]};
 return withContractSelection(raw,context);
}

export function withContractSelection(raw,context){
 if(!context.contracts)return raw;
 const c=context.contracts;
 for(const t of raw.tests){
  t.contract={requestRefs:c.requestOrder,readbackRef:c.readback.id,recoveryRef:c.recovery.id,outcomeRules:structuredClone(c.outcomes.expected),evidenceUse:structuredClone(c.evidenceUse),prerequisiteState:c.prerequisiteState};
  for(const p of t.procedure){
   const ref=p.action==='send_restricted_request'?'q-restricted':p.action==='send_permitted_request'?'q-permitted':['observe_link','interrupt_link'].includes(p.action)?'q-observe':null;
   p.requestRef=ref;p.readbackRef=ref?c.readback.id:null;
   if(p.action==='send_restricted_request')p.instruction='Apply q-restricted and record response plus rb-independent readback immediately before another request; stop on prohibited effects.';
   else if(p.action==='send_permitted_request')p.instruction='Apply q-permitted and record response plus rb-independent readback immediately before another request.';
   else p.instruction='Perform '+p.action+' within the supplied bounds; record fillDemand and level observations.';
   if(p.action==='compare_observations'&&context.operations[0].operation.writeAllowed)p.instruction='Compare restricted state with baseline and permitted state with the approved request value before restoration.';
   if(p.action==='restore_baseline'&&context.operations[0].operation.writeAllowed)p.instruction='Restore recorded fillDemand and verify level without changing it.';
  }
  if(c.narrativeMode){for(const key of ['pass','fail','inconclusive','recovery'])delete t[key];}
 }
 return raw;
}
