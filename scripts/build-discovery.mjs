import {runDocker} from '../backend/services/docker-client.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../backend/probes',import.meta.url));
const result=await runDocker(['build','--file',fileURLToPath(new URL('../sandbox/discovery/Dockerfile',import.meta.url)),'--tag','crucible-discovery:nmap-7.99-v1',root],{timeout:600000});
console.log(result.stdout+result.stderr.slice(-2000));

const capture=await runDocker(['build','-f',fileURLToPath(new URL('../sandbox/discovery/Capture.Dockerfile',import.meta.url)),'-t','crucible-capture:v1',root],{timeout:600000});console.log(capture.stderr.slice(-1000));
const zeek=await runDocker(['pull','zeek/zeek@sha256:3e411089767bdcb3c5e6c07c1326d8bbad95a7a5515c7fc345ca48373ca66366'],{timeout:600000});console.log(zeek.stdout);
