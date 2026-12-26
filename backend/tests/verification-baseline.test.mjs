import test from 'node:test';import assert from 'node:assert/strict';
import {decodeCommandCoils,qualifyCommandBaseline,baselineEvidenceFromVerification} from '../services/verification-baseline.mjs';
const frame=()=>Buffer.from([0x43,0x53,0,0,0,6,1,1,3,0b00000101,0b10010001,0]);
test('command baseline decodes bounded Modbus coil evidence without writes',()=>{
 const c=decodeCommandCoils(frame());assert.equal(c.fillDemand,true);assert.equal(c.drawDemand,false);assert.equal(c.automatic,true);assert.equal(c.fillRunning,true);assert.equal(c.highAlarm,true);assert.equal(c.plantOnline,true);
});
test('foreign protocol/unit/function/length frames cannot become baseline facts',()=>{
 for(const [offset,value] of [[0,0],[2,1],[5,7],[6,2],[7,5],[8,2]]){const b=frame();b[offset]=value;assert.throws(()=>decodeCommandCoils(b));}assert.throws(()=>decodeCommandCoils(frame().subarray(0,11)));
});
test('unstable commands or disagreement remain inconclusive and never approve execution',()=>{
 const before=decodeCommandCoils(frame()),tags={fillDemand:1,drawDemand:0,automatic:1,level:50,scan:4},window={startedAt:'2026-12-11T00:00:00Z',endedAt:'2026-12-11T00:00:01Z'};
 const b=qualifyCommandBaseline(before,before,tags,window);assert.equal(b.status,'observed_stable');assert.equal(b.safeFixtureVerified,false);assert.equal(b.executionApproved,false);assert.equal(qualifyCommandBaseline(before,{...before,fillDemand:false},tags,window).status,'inconclusive');assert.equal(qualifyCommandBaseline(before,before,{...tags,fillDemand:null},window).status,'inconclusive');
 const saved=baselineEvidenceFromVerification({commandBaseline:b});assert.equal(saved.status,'historical_observation');assert.equal(saved.commands.fillDemand,true);assert.equal(saved.executionApproved,false);assert.equal(baselineEvidenceFromVerification({commandBaseline:{...b,commands:{fillDemand:'true'}}}).status,'unusable_observation');
});
