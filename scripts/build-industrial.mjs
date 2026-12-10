import {buildVerifiedFuxa} from './fuxa-source-build.mjs';
import path from 'node:path';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {runDocker} from '../backend/services/docker-client.mjs';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const scenario = path.join(root, 'sandbox/scenarios/oil-gas-pipeline');
const source = path.resolve(process.env.SCASS_ROOT || path.join(root, '../FYP Testing/SCASS'));
const endpoint = await readFile(path.join(source, 'General-PLC/code/modbus_server.py'));
await writeFile(path.join(scenario, 'components/plc/scass_modbus_server.py'), endpoint);
const provenance = {upstream: 'https://github.com/NS-unina/SCASS', component: 'General-PLC/code/modbus_server.py', sha256: createHash('sha256').update(endpoint).digest('hex'), adaptations: ['separate coil/register data blocks', 'pipeline process loop', 'HTTP health endpoint', 'non-root container'], protocol: 'Modbus/TCP', port: 502};
await writeFile(path.join(scenario, 'scass-provenance.json'), JSON.stringify(provenance, null, 2));
for (const component of ['plc', 'fuxa', 'operations', 'gateway']) {
  console.log(`Building trusted pipeline ${component} image…`);
  if(component==='fuxa'){await buildVerifiedFuxa({tag:'crucible-pipeline-fuxa:phase1',context:path.join(scenario,'components/fuxa'),buildArgs:['--label',`io.crucible.scass-source=${provenance.sha256}`]});continue;}
  const result = await runDocker(['build', '-t', `crucible-pipeline-${component}:phase1`, '--label', `io.crucible.scass-source=${provenance.sha256}`, path.join(scenario, 'components', component)], {timeout: 600000});
  console.log(result.stderr.slice(-1200));
}
console.log('Pipeline images ready. SCASS provenance recorded.');
