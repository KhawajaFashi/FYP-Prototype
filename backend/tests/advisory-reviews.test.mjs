import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {loadKnowledgeCatalog} from '../services/knowledge-catalog.mjs';import {compileSourceCatalog} from '../services/knowledge-sources.mjs';import {validateReviews} from '../services/advisory-reviews.mjs';import {matchSecurityKnowledge} from '../services/knowledge-matcher.mjs';
import {KnowledgeService} from '../services/knowledge.service.mjs';
const file=path=>new URL('../knowledge/'+path,import.meta.url),base=JSON.parse(await readFile(file('catalog.json'))),manifest=JSON.parse(await readFile(file('source-manifest.json'))),advisories=JSON.parse(await readFile(file(manifest.advisories.file))),stix=JSON.parse(await readFile(file(manifest.stix.file))),reviews=JSON.parse(await readFile(file('advisory-reviews.json'))),catalog=await loadKnowledgeCatalog();
const snapshot=version=>({schemaVersion:1,sandboxId:'11111111-1111-4111-8111-111111111111',runId:'22222222-2222-4222-8222-222222222222',capturedAt:new Date().toISOString(),status:'complete',scope:{applicationService:'app'},assets:[{id:'app',interfaces:[],endpoints:[],declaredPorts:[],software:{entries:[{name:'FUXA',packageName:'fuxa-server',kind:'application',version,source:'installed_package_metadata'}]}}],links:[],observations:[]});
const run=v=>matchSecurityKnowledge(snapshot(v),catalog,{runId:'33333333-3333-4333-8333-333333333333'});
const versions={
'6jmq-9p92-9r5x':'1.3.4','w872-7vc8-p4x3':'1.3.4','grrr-5wwq-jq58':'1.3.4','f8wq-2vj9-59jq':'1.3.4','pmp3-h22v-22vv':'1.3.3','f2c8-x9gv-37m8':'1.3.3',
'5h5x-9h7x-23f4':'1.3.2','cqww-jqx5-p32v':'1.3.2','8gwj-g6fx-96jr':'1.3.1','rh5p-m38p-2w75':'1.3.2','wrg6-49wh-46pw':'1.3.2','rg7m-xwqc-mjw6':'1.3.2',
'8ghr-w65f-j3qr':'1.3.1','h9fj-c2qr-76g2':'1.3.1','w86f-rf9w-h3x6':'1.3.1','r9g5-7q8j-958c':'1.3.0-2773','q3w6-q3hc-c5x6':'1.3.0','rg3m-cfq7-g6h6':'1.3.0','fwcm-rqvw-j3p7':'1.3.0','p69w-mmfv-xrfj':'1.2.11',
'c8m8-3jcr-6rj5':'1.2.11','68m5-5w2h-h837':'1.2.10','c869-jx4c-q5fc':'1.2.9','ggxw-g3cp-mgf8':'1.2.9','88qh-cphv-996c':'1.2.9','32cc-x95p-fxcg':'1.2.9','v4p5-w6r3-2x4f':'1.2.9','c5gq-4h56-4mmx':'1.2.9','vwcg-c828-9822':'1.2.9'};
test('all eight unresolved package records have individual content-bound FUXA mappings',()=>{
 assert.equal(catalog.reviewCoverage.reviewed,29);assert.equal(catalog.reviewCoverage.resolvedPackageMappings,8);assert.deepEqual(catalog.reviewCoverage.needsReview,[]);
 for(const id of ['f8wq-2vj9-59jq','cqww-jqx5-p32v','8gwj-g6fx-96jr','rh5p-m38p-2w75','wrg6-49wh-46pw','rg7m-xwqc-mjw6','p69w-mmfv-xrfj','vwcg-c828-9822']){const r=catalog.records.find(r=>r.identifiers.includes('GHSA-'+id));assert.equal(r.selector.mappingUncertain,false);assert.equal(r.upstream.reviewedAdvisorySha256.length,64);assert.ok(r.upstream.mappingReason);}
});
for(const [id,version] of Object.entries(versions))test('reviewed prerequisites for GHSA-'+id+' remain unverified deployment facts',()=>{
 const result=run(version).results.find(r=>r.identifiers.includes('GHSA-'+id));assert.ok(result);assert.equal(result.status,id==='p69w-mmfv-xrfj'?'insufficient_information':'potentially_relevant');
 const prerequisites=result.conditions.filter(c=>c.requirementSourceIds);assert.ok(prerequisites.length>=3);assert.ok(prerequisites.every(c=>c.reviewed&&c.status==='unknown'));assert.equal(result.vulnerabilityConfirmed,false);
});
test('current release excludes 28 version ranges and preserves the contradictory advisory as uncertain',()=>{
 const results=run('1.3.6-3032').results;assert.equal(results.filter(r=>r.status==='not_applicable').length,28);assert.equal(results.filter(r=>r.status==='insufficient_information').length,1);
 assert.ok(results.filter(r=>r.status==='not_applicable').every(r=>r.conditions.some(c=>c.evaluation==='not_evaluated_version_excluded')));
 const conflict=results.find(r=>r.identifiers.includes('GHSA-p69w-mmfv-xrfj'));assert.ok(conflict.upstream.versionConflict);assert.ok(conflict.conditions.some(c=>c.id==='source_version_consistency'&&c.status==='unknown'));
});
test('source changes invalidate the exact mapping and review; unrelated applications get no FUXA advisories',()=>{
 const changed=structuredClone(advisories);const a=changed.find(a=>a.ghsa_id==='GHSA-wrg6-49wh-46pw');a.description+=' Vendor amendment';
 const c=compileSourceCatalog(base,stix,changed,{importedAt:manifest.importedAt,manifest,reviews});assert.ok(c.reviewCoverage.needsReview.includes(a.ghsa_id));assert.equal(c.records.find(r=>r.identifiers.includes(a.ghsa_id)).selector.mappingUncertain,true);
 const s=snapshot('1.3.2');s.assets[0].software.entries[0].name='Other';s.assets[0].software.entries[0].packageName='other';assert.equal(matchSecurityKnowledge(s,catalog,{runId:'x'}).results.filter(r=>r.type==='advisory').length,0);
});
test('duplicate, foreign and executable review records are rejected',()=>{
 const duplicate=structuredClone(reviews);duplicate.reviews.push(duplicate.reviews[0]);assert.throws(()=>validateReviews(duplicate));
 const foreign=structuredClone(reviews);foreign.reviews[0].sourceUrl='https://example.com';assert.throws(()=>validateReviews(foreign));
 const executable=structuredClone(reviews);executable.reviews[0].prerequisites[0].command='not allowed';assert.throws(()=>validateReviews(executable));
});
test('an incomplete review set makes saved context stale rather than silently current',()=>{
 const s=snapshot('1.3.6-3032'),r=run('1.3.6-3032');s.runId=r.discovery.runId;
 const c={...catalog,reviewCoverage:{...catalog.reviewCoverage,needsReview:['GHSA-wrg6-49wh-46pw']}};
 const service=new KnowledgeService({directory:'unused'},{},{});
 assert.ok(service.qualify(r,s,c).staleReasons.includes('advisory_reviews_incomplete'));
});
