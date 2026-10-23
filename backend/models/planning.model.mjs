import {DiscoveryModel} from './discovery.model.mjs';
import {PackageError} from '../../shared/archive.mjs';
export class PlanningModel extends DiscoveryModel {
 constructor(model){super(model,{collection:'planning'});}
 validateReport(report){
  if(report?.reportType!=='ai_attack_plan'||report.boundaries?.attackExecution!==false||report.validation?.executionApproved!==false||report.aiGenerated!==true||!Array.isArray(report.steps)||!report.knowledgeRunId||!report.contextHash)throw new PackageError('Saved AI plan is invalid.',409,'PLANNING_UNREADABLE');
 }
 async save(id,report){this.validateReport(report);return super.save(id,report);}
 async latest(id){const report=await super.latest(id);this.validateReport(report);return report;}
}
