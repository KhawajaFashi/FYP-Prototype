export function discoveryEvidenceCoverage(snapshot){
 const origins=(snapshot.scope?.origins||[]).map(o=>({id:o.service,expectedCandidatePaths:o.endpointCount,
  reportedPaths:(snapshot.observations||[]).filter(p=>p.originId===o.service).length,
  failed:(snapshot.errors||[]).some(e=>e.originId===o.service)}));
 for(const o of origins)o.completeWithinCandidateScope=!o.failed&&o.reportedPaths>=o.expectedCandidatePaths;
 const passive=snapshot.passive;
 const sequence=passive?.captureEndedAt&&snapshot.activeStartedAt?Date.parse(passive.captureEndedAt)<=Date.parse(snapshot.activeStartedAt):null;
 return {schemaVersion:1,scope:'bounded_owned_candidate_matrix',observationsAsOf:snapshot.capturedAt,exhaustiveNetworkCoverage:false,
  origins,missingOrFailedOrigins:origins.filter(o=>!o.completeWithinCandidateScope).map(o=>o.id),
  passive:{status:!passive?'not_collected':passive.errors?.length?'partial':'collected',observationCount:passive?.observations?.length??null,endedAt:passive?.captureEndedAt||null,finishedBeforeActiveProbes:sequence,silenceMeansAbsence:false},
  endpoints:snapshot.assets.flatMap(a=>a.endpoints.map(e=>({assetId:a.id,endpointId:e.id,protocol:e.protocol.name,confirmedFrom:e.checkedFrom||[],confirmation:e.protocol.name==='TCP'?'tcp_connect_only':'read_only_protocol_response',authorization:'not_tested'}))),
  limitations:['Coverage is relative to the authored candidate matrix, not all possible addresses, ports or protocols.','Zero passive observations are bounded-window silence, not proof of absence or isolation.','Successful protocol responses do not establish an identity or authorization policy.','Zones and Purdue roles remain configured interpretations.']};
}
