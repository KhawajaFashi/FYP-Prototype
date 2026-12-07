import {requestWithDeadline} from '../../shared/http-request.mjs';
import {PackageError} from '../../shared/archive.mjs';

export class PlanningClient {
 constructor({url=process.env.CRUCIBLE_PLANNER_URL||'http://127.0.0.1:8001',fetchImpl=requestWithDeadline}={}){
  const parsed=new URL(url);if(parsed.protocol!=='http:'||!['127.0.0.1','localhost','planner'].includes(parsed.hostname)||parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash)throw Error('Use a configured local planner URL.');
  this.url=url.replace(/\/$/,'');this.fetch=fetchImpl;
 }
 async request(route,body){
  let response;
  try{response=await this.fetch(this.url+route,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(body?510000:10000)});}
  catch{throw new PackageError('The local AI planner is unavailable or timed out. Start the planner and Ollama; no substitute plan was generated.',503,'PLANNER_UNAVAILABLE');}
  let value;try{const text=await response.text();if(text.length>150000)throw Error();value=JSON.parse(text);if(!value||typeof value!=='object'||Array.isArray(value))throw Error();}catch{throw new PackageError('The planner returned an unreadable response. No plan was accepted.',502,'PLAN_PROVIDER_RESPONSE');}
  if(!response.ok)throw new PackageError(value.detail?.message||'The local planner could not generate a plan.',response.status,value.detail?.code||'PLANNER_PROVIDER_ERROR');
  return value;
 }
 status(){return this.request('/v1/status');}
 generate(input){return this.request('/v1/plan',input);}
}
