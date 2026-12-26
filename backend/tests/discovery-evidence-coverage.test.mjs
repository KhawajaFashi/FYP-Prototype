import test from 'node:test';import assert from 'node:assert/strict';
import {discoveryEvidenceCoverage} from '../services/discovery-evidence-coverage.mjs';
test('coverage exposes incomplete origins and keeps protocol confirmation distinct from permission',()=>{
 const c=discoveryEvidenceCoverage({capturedAt:'snapshot',scope:{origins:[{service:'app',endpointCount:2},{service:'plc',endpointCount:1}]},observations:[{originId:'app'}],errors:[{originId:'plc'}],assets:[{id:'app',endpoints:[{id:'x:502',protocol:{name:'Modbus/TCP'},checkedFrom:['app']}]}]});assert.deepEqual(c.missingOrFailedOrigins,['app','plc']);assert.equal(c.endpoints[0].authorization,'not_tested');assert.equal(c.endpoints[0].confirmation,'read_only_protocol_response');assert.equal(c.exhaustiveNetworkCoverage,false);
});
test('empty passive observations never mean absent traffic and capture/probe order is explicit',()=>{
 const c=discoveryEvidenceCoverage({assets:[],observations:[],scope:{origins:[]},passive:{errors:[],observations:[],captureEndedAt:'2026-12-11T00:00:00Z'},activeStartedAt:'2026-12-11T00:00:01Z'});assert.equal(c.passive.observationCount,0);assert.equal(c.passive.silenceMeansAbsence,false);assert.equal(c.passive.finishedBeforeActiveProbes,true);assert.equal(c.passive.status,'collected');
});
