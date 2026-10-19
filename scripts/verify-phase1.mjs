// The Phase 1 acceptance command runs the current upload and industrial workflow,
// rather than a separate obsolete deployment containing a second SCADA.
import {spawnSync} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const child=spawnSync(process.execPath,[fileURLToPath(new URL('./verify-upload-flow.mjs',import.meta.url))],{stdio:'inherit',windowsHide:true});
if(child.error)throw child.error;
if(child.status!==0)process.exit(child.status||1);
const report=JSON.parse(await readFile(new URL('../docs/upload-evidence/latest.json',import.meta.url),'utf8'));
if(report.runs?.some(run=>run.error||run.cleanupError)||report.checks.some(check=>!check.passed))throw new Error('Acceptance evidence contains failures.');
await mkdir(new URL('../docs/phase1-evidence/',import.meta.url),{recursive:true});
await writeFile(new URL('../docs/phase1-evidence/latest.json',import.meta.url),JSON.stringify({...report,scope:'Single uploaded FUXA and isolated controller infrastructure',source:'docs/upload-evidence/latest.json'},null,2));
console.log('Phase 1 acceptance evidence updated.');
