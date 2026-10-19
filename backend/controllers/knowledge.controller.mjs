import {PackageError} from '../../shared/archive.mjs';

function noInput(req){
 if(Object.keys(req.query||{}).length||req.body!==undefined&&req.body!==null&&(Array.isArray(req.body)||typeof req.body!=='object'||Object.keys(req.body).length))throw new PackageError('Security knowledge uses the saved discovery and reviewed catalog. Custom targets, records, commands and prompts are not accepted.',400,'KNOWLEDGE_SCOPE');
}
export function createKnowledgeController(service){return {
 async build(req,res){noInput(req);res.json(await service.knowledge.build(req.params.id));},
 async latest(req,res){noInput(req);res.json(await service.knowledge.latest(req.params.id));},
 async history(req,res){noInput(req);res.json({runs:await service.knowledge.history(req.params.id)});}
};}
