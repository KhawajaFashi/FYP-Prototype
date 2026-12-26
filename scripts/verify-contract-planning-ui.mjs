import assert from 'node:assert/strict';import path from 'node:path';import os from 'node:os';
import {createRequire} from 'node:module';import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
const root=process.cwd(),output=path.resolve(process.argv[3]||'output/fuxa-contracts-v3/ui');await mkdir(output,{recursive:true});
const evaluationDir=process.argv[2]||'output/fuxa-contracts-v3/evaluation-final';
const report=JSON.parse(await readFile(path.join(evaluationDir,'report.json'),'utf8'));
const comparisonFile=path.resolve(process.argv[4]||'output/fuxa-contracts-v3/comparison/comparison.html');
const comparisonData=JSON.parse(await readFile(path.join(path.dirname(comparisonFile),'comparison.json'),'utf8'));
const release=JSON.parse(await readFile(path.join(evaluationDir,'release-validation.json'),'utf8').catch(()=>'null'));
const released=release?.results.find(r=>r.status==='accepted_for_review');
const source=release?report.results.find(r=>r.id===released?.id):report.results.find(r=>r.validatedTests?.length)||report.results.find(r=>r.proposal);
if(!source)throw Error('No release-accepted real model response is available for display.');
const row={...source,...(released||{})};
const context=JSON.parse(await readFile(path.join(evaluationDir,row.id,'context.json'),'utf8'));
const test={...context.operations[0],...row.proposal.tests[0],...(row.outcomeRecoveryProjection||{}),...(row.validatedTests?.[0]||{}),contractProjection:{source:'backend_verified_operation_contracts',aiAuthoredWireRequests:false,requests:context.contracts.requests,readback:context.contracts.readback,recovery:context.contracts.recovery,outcomes:context.contracts.outcomes,policyEvidence:context.contracts.policyEvidence}};
const profile=await mkdtemp(path.join(os.tmpdir(),'crucible-contract-ui-'));
const env={...process.env,CRUCIBLE_TEST_HIDE:'1',CRUCIBLE_DATA_DIR:profile,CRUCIBLE_BACKEND_URL:'http://127.0.0.1:5000'};delete env.ELECTRON_RUN_AS_NODE;
const {_electron}=createRequire(path.join(root,'frontend/package.json'))('playwright');let desktop;
const proof={temporaryDisplayFixture:true,sourceCase:row.id,sourceStatus:row.status,generationStatus:source.status,releaseValidationApplied:!!release,realModelResponse:true,sourceResponseHash:row.generator.responseHash,storedDeploymentPlanChanged:false,modelCalls:0,liveOtActions:0};
try{
 desktop=await _electron.launch({args:['--force-device-scale-factor=1',path.join(root,'frontend')],env,timeout:45000});
 const page=await desktop.firstWindow(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.getByText('Backend connected',{exact:true}).waitFor();
 await page.evaluate(async({test,facts,status})=>{
  const {renderDetailedTest}=await import('./src/planning.js');
  const main=document.createElement('main');main.style.cssText='max-width:1000px;margin:24px auto;padding:24px;background:white;color:#24364c;overflow-wrap:anywhere';
  const h=document.createElement('h1');h.textContent='Evaluation proposal: '+status+' — not an approved saved plan';main.appendChild(h);
  const section=document.createElement('section');section.innerHTML=renderDetailedTest(test,'procedure',facts)+renderDetailedTest(test,'outcomes',facts)+renderDetailedTest(test,'prerequisites',facts)+renderDetailedTest(test,'references',facts);main.appendChild(section);document.body.replaceChildren(main);document.body.style.overflow='auto';
 },{test,facts:context.facts,status:row.status});
 await page.getByText('Backend request, readback and outcome contracts',{exact:true}).click();
 assert.match(await page.locator('body').innerText(),/aiAuthoredWireRequests/);
 assert.match(await page.locator('body').innerText(),/Immediate readback: rb-independent/);
 await page.screenshot({path:path.join(output,'contract-proposal-wide.png'),fullPage:true});
 await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(720,900));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:path.join(output,'contract-proposal-compact.png'),fullPage:true});
 await desktop.evaluate(async({BrowserWindow},file)=>{const w=BrowserWindow.getAllWindows()[0];w.setSize(1280,900);await w.loadFile(file);},comparisonFile);
 await page.getByRole('heading',{level:1}).waitFor();assert.match(await page.getByRole('heading',{level:1}).innerText(),/FUXA/);
 assert.equal(await page.locator('table tr').count(),(comparisonData.rows?.length||report.results.length)+1);
 await page.screenshot({path:path.join(output,'comparison-wide.png'),fullPage:true});
 await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(720,900));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:path.join(output,'comparison-compact.png'),fullPage:true});
 proof.comparisonReportRendered=true;
 assert.deepEqual(errors,[]);proof.passed=true;
}catch(error){proof.error=error.stack;process.exitCode=1;console.error(error);}finally{
 if(desktop)await desktop.close();
 if(path.dirname(profile)===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('crucible-contract-ui-'))await rm(profile,{recursive:true,force:true});
 await writeFile(path.join(output,'verification.json'),JSON.stringify(proof,null,2));
}
