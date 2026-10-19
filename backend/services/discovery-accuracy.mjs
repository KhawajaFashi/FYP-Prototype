// Evaluation only: the oracle is authored separately from discovery output.
// It is never fed into discovery or used to fill missing observations.
export function compareSets(expected,actual){
 const truth=new Set(expected),found=new Set(actual);
 const correct=[...found].filter(x=>truth.has(x)).sort();
 const unexpected=[...found].filter(x=>!truth.has(x)).sort();
 const missing=[...truth].filter(x=>!found.has(x)).sort();
 return {expected:truth.size,reported:found.size,truePositives:correct.length,falsePositives:unexpected.length,falseNegatives:missing.length,
  precision:found.size?correct.length/found.size:truth.size?0:null,recall:truth.size?correct.length/truth.size:null,missing,unexpected};
}
export function evaluateDiscovery(snapshot,truth){
 const assets=compareSets(truth.assets,snapshot.assets.map(a=>a.id));
 const memberships=compareSets(truth.memberships,snapshot.assets.flatMap(a=>a.interfaces.filter(i=>i.zone).map(i=>a.id+'|'+i.zone)));
 // A service/port is counted once even if reached through multiple interfaces.
 const endpoints=compareSets(truth.endpoints,snapshot.assets.flatMap(a=>a.endpoints.map(e=>a.id+'|'+e.port+'|'+e.protocol.name)));
 const checkedPaths=new Set(snapshot.observations.map(o=>o.originId+'|'+o.assetId+'|'+o.port));
 const positivePaths=new Set(snapshot.observations.filter(o=>o.state==='open').map(o=>o.originId+'|'+o.assetId+'|'+o.port));
 const pathChecks=(truth.paths||[]).map(p=>({...p,checked:checkedPaths.has(p.key),matches:checkedPaths.has(p.key)&&positivePaths.has(p.key)===p.reachable}));
 // Score only categories for which the oracle defines complete ground truth.
 const software=(truth.software||[]).map(expected=>{
  const asset=snapshot.assets.find(a=>a.id===expected.asset);
  const candidates=(asset?.software?.entries||[]).filter(e=>e.kind===expected.kind);
  return {...expected,identified:candidates.some(e=>e.name===expected.name),versionMatches:candidates.some(e=>e.name===expected.name&&e.version===expected.version),reported:candidates.map(e=>({name:e.name,version:e.version,source:e.source}))};
 });
 const metrics={assets,memberships,endpoints};
 if(truth.links)metrics.verifiedScenarioLinks=compareSets(truth.links,snapshot.links.filter(l=>l.industrialPath&&l.evidence.some(e=>e.kind==='probe'||e.kind==='connection')).map(l=>l.source+'|'+l.target+'|'+l.port));
 const categories=new Set((truth.software||[]).map(e=>e.asset+'|'+e.kind));
 if(categories.size)metrics.softwareIdentities=compareSets((truth.software||[]).map(e=>[e.asset,e.kind,e.name,e.version??'<unknown>'].join('|')),snapshot.assets.flatMap(a=>(a.software?.entries||[]).filter(e=>categories.has(a.id+'|'+e.kind)).map(e=>[a.id,e.kind,e.name,e.version??'<unknown>'].join('|'))));
 return {oracle:truth.name,metrics,pathChecks,software,
  passed:Object.values(metrics).every(m=>m.falsePositives===0&&m.falseNegatives===0)&&pathChecks.every(p=>p.matches)&&software.every(s=>s.identified&&s.versionMatches),
  limitations:['Metrics apply only to this authored scenario and candidate-port scope.','Software checks cover the explicitly expected components; unknown or unscored software is not counted as correct.','A closed or unreachable path is not proof of a particular firewall rule.']};
}
