import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
const root=process.cwd(),output=path.join(root,'output/fuxa-evaluation-ui');
await mkdir(output,{recursive:true});
const {_electron}=createRequire(path.join(root,'frontend/package.json'))('playwright');
const profile=await mkdtemp(path.join(os.tmpdir(),'crucible-fuxa-evaluation-'));
const env={...process.env,CRUCIBLE_BACKEND_URL:'http://127.0.0.1:5000',CRUCIBLE_DATA_DIR:profile,CRUCIBLE_TEST_HIDE:'1'};delete env.ELECTRON_RUN_AS_NODE;
let desktop;const proof={executedPlanActions:0,modelCalls:0,checks:[]};
try{
 desktop=await _electron.launch({args:['--force-device-scale-factor=1',path.join(root,'frontend')],env,timeout:45000});
 const page=await desktop.firstWindow(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(30000);
 await page.getByText('Backend connected',{exact:true}).waitFor();
 const records=await (await fetch('http://127.0.0.1:5000/api/sandboxes')).json();
 const id='5db6f2eb-1d47-4182-8e41-27c5d5f78286',record=records.sandboxes.find(s=>s.id===id);
 await page.getByRole('button',{name:/^Sandboxes/}).click();
 await page.getByRole('button',{name:record.name,exact:true}).click();
 await page.getByRole('tab',{name:'AI planning',exact:true}).click();
 await page.getByRole('tab',{name:'Evidence',exact:true}).click();
 await page.getByText(/Model review: No scheduler state/).waitFor();
 assert.match(await page.locator('#planning-pane').innerText(),/Model review:.*scheduler/);
 await page.screenshot({path:path.join(output,'saved-plan-review.png'),fullPage:true});
 proof.checks.push('Historical saved plan displays explicit model review notes without regeneration.');
 await desktop.evaluate(async({BrowserWindow},file)=>{await BrowserWindow.getAllWindows()[0].loadFile(file);},path.join(root,'output/fuxa-evaluation-2026-12-11-live/report.html'));
 await page.getByRole('heading',{name:'FUXA baseline evaluation',exact:true}).waitFor();
 assert.match(await page.locator('body').innerText(),/not a planning-accuracy score/);
 await page.screenshot({path:path.join(output,'evaluation-report-wide.png'),fullPage:true});
 await desktop.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(720,900));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:path.join(output,'evaluation-report-compact.png'),fullPage:true});
 assert.deepEqual(errors,[]);proof.checks.push('HTML report renders at wide and compact sizes without overflow or renderer errors.');proof.passed=true;
}catch(error){proof.error=error.stack;process.exitCode=1;console.error(error);}finally{
 if(desktop)await desktop.close();
 if(path.dirname(profile)===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('crucible-fuxa-evaluation-'))await rm(profile,{recursive:true,force:true});
 await writeFile(path.join(output,'verification.json'),JSON.stringify(proof,null,2));
}
