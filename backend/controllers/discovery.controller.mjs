import {PackageError} from '../../shared/archive.mjs';
export function createDiscoveryController(service){return {
 async run(req,res){if(Object.keys(req.query||{}).length || req.body && (Array.isArray(req.body)||typeof req.body!=='object'||Object.keys(req.body).length))throw new PackageError('Discovery targets are selected from this environment automatically. Do not provide hosts, ports or custom commands.',400,'DISCOVERY_SCOPE');res.json(await service.discovery.run(req.params.id));},
 async latest(req,res){res.json(await service.discovery.latest(req.params.id));},
 async history(req,res){res.json({runs:await service.discovery.history(req.params.id)});}
};}
