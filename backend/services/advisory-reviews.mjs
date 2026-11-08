import {createHash} from 'node:crypto';
const text=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
export function validateReviews(data){
 if(data?.schemaVersion!==1||!Array.isArray(data.reviews)||data.reviews.length>500)throw Error('Invalid advisory review set');
 const ids=new Set();
 for(const r of data.reviews){
  if(!/^GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/.test(r.ghsaId)||ids.has(r.ghsaId)||r.product!=='FUXA'||r.sourceUrl!==`https://github.com/frangoteam/FUXA/security/advisories/${r.ghsaId}`||!/^[a-f0-9]{64}$/.test(r.advisorySha256)||!/^\d{4}-\d{2}-\d{2}$/.test(r.reviewedAt)||!Number.isFinite(Date.parse(r.reviewedAt))||!text(r.mappingReason,1200)||!Array.isArray(r.prerequisites)||!r.prerequisites.length||r.prerequisites.length>12)throw Error('Invalid advisory review');
  ids.add(r.ghsaId);const conditions=new Set();
  if(!Array.isArray(r.evidenceSections)||!r.evidenceSections.length||r.evidenceSections.length>8||r.evidenceSections.some(s=>!text(s,100)))throw Error('Invalid review evidence sections');
  for(const c of r.prerequisites){if(!/^[a-z][a-z0-9_]{0,79}$/.test(c.id)||conditions.has(c.id)||!text(c.label,300)||Object.keys(c).some(k=>!['id','label'].includes(k)))throw Error('Invalid reviewed prerequisite');conditions.add(c.id);}
  if(Object.keys(r).some(k=>!['ghsaId','advisorySha256','reviewedAt','sourceUrl','product','mappingReason','evidenceSections','prerequisites','versionConflict','versionNote','evidenceNote'].includes(k))||r.versionConflict!==undefined&&typeof r.versionConflict!=='boolean'||['versionNote','evidenceNote'].some(k=>r[k]!==undefined&&!text(r[k],1200)))throw Error('Unsupported review fields');
 }
 return data;
}
export function reviewedAdvisory(advisory,reviews){
 const review=reviews?.reviews.find(r=>r.ghsaId===advisory.ghsa_id);
 return review&&review.advisorySha256===createHash('sha256').update(JSON.stringify(advisory)).digest('hex')?review:null;
}
