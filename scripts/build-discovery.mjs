import {runDocker} from '../backend/services/docker-client.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../backend/probes',import.meta.url));
const result=await runDocker(['build','--file',fileURLToPath(new URL('../sandbox/discovery/Dockerfile',import.meta.url)),'--tag','crucible-discovery:nmap-7.99-v1',root],{timeout:600000});
console.log(result.stdout+result.stderr.slice(-2000));
