// Runs only in a disposable, network-none FUXA image. No real devices or user DB.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),Module=require('module'),assert=require('assert/strict');
const root='/usr/src/app/FUXA/server',requireFuxa=Module.createRequire(path.join(root,'package.json'));
const express=requireFuxa('express'),bcrypt=requireFuxa('bcryptjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const files=['api/auth/index.js','api/command/index.js','api/index.js','api/jwt-helper.js','api/apikeys/verify-api-or-token.js'];
const sourceHashes=Object.fromEntries(files.map(p=>[p,hash(fs.readFileSync(path.join(root,p)))]));
const apiFile=path.join(root,'api/index.js'),instrumented=new Module(apiFile);
instrumented.filename=apiFile;instrumented.paths=Module._nodeModulePaths(path.dirname(apiFile));
// Export the original closure unchanged, injecting only its fixture runtime.
instrumented._compile(fs.readFileSync(apiFile,'utf8')+'\nmodule.exports.fixtureSetRuntime=x=>runtime=x; module.exports.fixtureVerifyGroups=verifyGroups;',apiFile);
const jwt=requireFuxa('./api/jwt-helper'),auth=requireFuxa('./api/auth'),command=requireFuxa('./api/command');
const accounts=[{username:'fixture_permitted',groups:-1},{username:'fixture_restricted',groups:0}];
const passwords=accounts.map(()=>crypto.randomBytes(24).toString('hex'));
const rows=accounts.map((a,i)=>({...a,password:bcrypt.hashSync(passwords[i],6)}));
let value=true,writeCalls=0;const ledger=[];
const runtime={project:{},settings:{secureEnabled:true,userRole:false},logger:{info(){},error(){},warn(){}},events:{emit(){}},apiKeys:{getApiKeys:async()=>[]},
 users:{findOne:async q=>rows.filter(u=>u.username===q.username),getUserCache:id=>rows.find(u=>u.username===id)},
 scriptsMgr:{isAuthorisedByScriptName:()=>false},devices:{getTagValue:id=>({id,value:id==='fillDemand'?value:55}),setTagValue:async(id,v)=>{assert.equal(id,'fillDemand');assert.equal(typeof v,'boolean');value=v;writeCalls++;return true;}}};
jwt.init(true,crypto.randomBytes(48).toString('hex'),60);instrumented.exports.fixtureSetRuntime(runtime);
auth.init(runtime,jwt.secretCode,60,false);command.init(runtime,requireFuxa('./api/apikeys/verify-api-or-token')(runtime),instrumented.exports.fixtureVerifyGroups);
const app=express();app.use(express.json());app.use(auth.app());app.use(command.app());
(async()=>{
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
 const request=async(method,route,token,body)=>{const r=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(token?{'x-access-token':token}:{})},...(body?{body:JSON.stringify(body)}:{})});const text=await r.text();return {status:r.status,text};};
 try{
  const tokens=[];for(let i=0;i<rows.length;i++){const r=await request('POST','/api/signin',null,{username:rows[i].username,password:passwords[i]});assert.equal(r.status,200);tokens.push(JSON.parse(r.text).data.token);}
  const query='/api/getTagValue?ids='+encodeURIComponent(JSON.stringify(['fillDemand','level']));
  for(const [id,token,status] of [['fixture_permitted',tokens[0],200],['fixture_restricted',tokens[1],401],['anonymous',null,401],['invalid_token','invalid.fixture.token',401]]){const r=await request('GET',query,token);assert.equal(r.status,status);ledger.push({actor:id,method:'GET',route:'/api/getTagValue',status:r.status});}
  for(const [id,token,status] of [['fixture_restricted',tokens[1],401],['fixture_permitted',tokens[0],200]]){const r=await request('POST','/api/setTagValue',token,{tags:[{id:'fillDemand',value:false}]});assert.equal(r.status,status);const independentReadback=value;assert.equal(independentReadback,id==='fixture_permitted'?false:true);ledger.push({actor:id,method:'POST',route:'/api/setTagValue',value:false,status:r.status,immediateReadback:independentReadback,observer:'direct_fixture_state'});}
  await request('POST','/api/setTagValue',tokens[0],{tags:[{id:'fillDemand',value:true}]});assert.equal(value,true);assert.equal(writeCalls,2);
  const malformed=await request('GET','/api/getTagValue?ids=fillDemand,level',tokens[0]);assert.equal(malformed.status,400);
  runtime.settings.secureEnabled=false;const disabled=await request('GET',query,null);assert.equal(disabled.status,200);runtime.settings.secureEnabled=true;
  const badLogin=await request('POST','/api/signin',null,{username:rows[0].username,password:'incorrect'});assert.equal(badLogin.status,401);
  console.log(JSON.stringify({schemaVersion:1,status:'verified_ephemeral_route_fixture',verifiedAt:new Date().toISOString(),sourceHashes,
   policy:{id:'fuxa-isolated-policy-v1',secureEnabled:true,userRole:false,session:{signIn:{method:'POST',route:'/api/signin'},header:'x-access-token'},identities:accounts.map(a=>({id:a.username,group:a.groups,authenticated:true,readAllowed:a.groups===-1,controlAllowed:a.groups===-1})),rules:'Only fixture_permitted may use the reviewed tag-read/write routes. fixture_restricted, anonymous and invalid tokens are denied.'},
   checks:{realSignIn:true,realTokenMiddleware:true,originalVerifyGroups:true,realCommandHandlers:true,malformedIdsRejected:malformed.status,wrongPasswordRejected:badLogin.status,securityDisabledAnonymousRead:disabled.status,restored:value===true,deviceWriteCalls:writeCalls},ledger,
   readback:{observer:'direct_fixture_state',independentOfHttp:true,independentPlc:false},execution:{liveOtWrites:0,liveDeploymentAccountsChanged:0},
   qualification:'Real FUXA sign-in/middleware/permission/command code with injected in-memory users, script authorization=false and devices. Original verifyGroups closure exported for instrumentation. Accounts/sessions exist only during this isolated probe. Not full deployment, real PLC, persistent credentials or a current deployment permission proof.'}));
 }finally{await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
