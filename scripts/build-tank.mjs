import {buildVerifiedFuxa} from './fuxa-source-build.mjs';
import {runDocker} from '../backend/services/docker-client.mjs';
import {fileURLToPath} from 'node:url';
for(const component of ['gateway','plc','fuxa','operations']){
 console.log('Building petroleum tank '+component+'…');
 if(component==='fuxa'){await buildVerifiedFuxa({tag:'crucible-tank-fuxa:phase1-buncefield-v2',context:fileURLToPath(new URL('../sandbox/scenarios/petroleum-tank/components/fuxa',import.meta.url))});continue;}
 const result=await runDocker(['build','-t',component==='gateway'?'crucible-pipeline-gateway:phase1':`crucible-tank-${component}:phase1-buncefield-v2`,fileURLToPath(new URL(`../sandbox/scenarios/petroleum-tank/components/${component}`,import.meta.url))],{timeout:600000});
 console.log(result.stderr.slice(-1000));
}
await import('./build-discovery.mjs');
