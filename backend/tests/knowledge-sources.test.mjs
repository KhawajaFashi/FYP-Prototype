import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {compileSourceCatalog} from '../services/knowledge-sources.mjs';
import {loadKnowledgeCatalog,validateCatalog} from '../services/knowledge-catalog.mjs';
import {versionInRange,matchSecurityKnowledge} from '../services/knowledge-matcher.mjs';
const base=JSON.parse(await readFile(new URL('../knowledge/catalog.json',import.meta.url)));
const manifest=JSON.parse(await readFile(new URL('../knowledge/source-manifest.json',import.meta.url)));
const stix=JSON.parse(await readFile(new URL('../knowledge/'+manifest.stix.file,import.meta.url)));
const advisories=JSON.parse(await readFile(new URL('../knowledge/'+manifest.advisories.file,import.meta.url)));
const compile=(b=stix,a=advisories)=>compileSourceCatalog(base,b,a,{importedAt:manifest.importedAt,manifest});
test('official snapshots produce all 29 advisories and two explicitly selected ATT&CK ICS mappings',async()=>{
 const c=await loadKnowledgeCatalog();assert.equal(c.records.filter(r=>r.type==='advisory').length,29);assert.equal(c.records.length,32);
 assert.equal(c.records.filter(r=>r.selector.mappingUncertain).length,0);assert.ok(c.records.filter(r=>r.type==='technique_context').every(r=>r.upstream.stixId.startsWith('attack-pattern--')));
 assert.ok(c.sources.filter(s=>s.reviewType==='automated_official_import').every(s=>s.sourceHash?.length===64));
});
test('withdrawn advisories are excluded and revoked ATT&CK mappings fail closed',()=>{
 const a=structuredClone(advisories);a[0].withdrawn_at='2026-12-01';assert.equal(compile(stix,a).records.length,31);
 const b=structuredClone(stix);for(const o of b.objects)if(o.type==='attack-pattern'&&o.external_references?.some(e=>e.external_id==='T0836'))o.revoked=true;assert.throws(()=>compile(b),/Missing or ambiguous/);
});
test('duplicate or foreign advisory provenance and executable standard-range records are rejected',()=>{
 assert.throws(()=>compile(stix,[...advisories,advisories[0]]),/duplicate/);
 const a=structuredClone(advisories);a[0].html_url='https://example.com/fake';assert.throws(()=>compile(stix,a),/Invalid/);
 const c=compile();c.records.find(r=>r.selector.affected?.semver).command='bad';assert.throws(()=>validateCatalog(c),/Executable/);
});
test('npm SemVer handles bounded ranges and keeps uncertain release suffixes unknown',()=>{
 assert.equal(versionInRange('1.3.4',{semver:'<= 1.3.4'}),true);assert.equal(versionInRange('1.3.5',{semver:'<= 1.3.4'}),false);
 assert.equal(versionInRange('1.3.6-3032',{semver:'<= 1.3.4'}),false);assert.equal(versionInRange('1.3.4-build',{semver:'<=1.3.4'}),null);
 assert.equal(versionInRange('1.3.0-2773',{semver:'=1.3.0-2773'}),true);assert.equal(versionInRange('1.3.0-2774',{semver:'=1.3.0-2773'}),null);
 assert.equal(versionInRange('latest',{semver:'*'}),null);
});
test('current Zeek discovery can be enriched without mutation, scans, or inferred exploitability',async()=>{
 const snapshot=JSON.parse(await readFile(new URL('../../docs/phase2-evidence/zeek/snapshot.json',import.meta.url)));
 snapshot.isStale=false;const before=JSON.stringify(snapshot);
 const report=matchSecurityKnowledge(snapshot,await loadKnowledgeCatalog(),{runId:'11111111-1111-4111-8111-111111111111'});
 assert.equal(JSON.stringify(snapshot),before);
 assert.equal(report.summary.records,32);assert.equal(report.summary.confirmedVulnerabilities,0);
 assert.ok(report.results.filter(r=>r.applicability.mappingUncertain).every(r=>r.status==='insufficient_information'));
 assert.equal(report.boundaries.networkProbing,false);assert.equal(report.boundaries.aiPlanning,false);assert.equal(report.boundaries.attackExecution,false);
 const passiveOnly=structuredClone(snapshot);for(const a of passiveOnly.assets){a.declaredPorts=[];a.endpoints=[];}
 const context=matchSecurityKnowledge(passiveOnly,await loadKnowledgeCatalog(),{runId:'11111111-1111-4111-8111-111111111111'});
 assert.ok(context.results.some(r=>r.recordId==='MODBUS-PROTOCOL-CONTEXT'&&r.conditions.some(c=>c.evidence.some(e=>e.source==='Zeek'))));
});

