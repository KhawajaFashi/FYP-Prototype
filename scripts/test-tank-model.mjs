import {readFile} from 'node:fs/promises';
import {runDocker} from '../backend/services/docker-client.mjs';
const input=await readFile(new URL('../sandbox/scenarios/petroleum-tank/components/plc/test_tank.py',import.meta.url),'utf8');
const result=await runDocker(['run','--rm','-i','--pull','never','--network','none','--read-only','--user','1000:1000','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','128m','--pids-limit','32','--entrypoint','python','crucible-tank-plc:phase1-buncefield-v2','-B','-'],{input,timeout:30000});
console.log(result.stdout+result.stderr);
