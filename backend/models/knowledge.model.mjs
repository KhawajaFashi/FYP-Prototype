import {DiscoveryModel} from './discovery.model.mjs';
import {PackageError} from '../../shared/archive.mjs';

// Reuse the bounded immutable evidence store, in its own sibling collection.
export class KnowledgeModel extends DiscoveryModel {
 constructor(sandboxes){super(sandboxes,{collection:'knowledge'});}
 async save(id,report){this.validateReport(report);return super.save(id,report);}
 async latest(id){const report=await super.latest(id);this.validateReport(report);return report;}
 validateReport(report){
  if(report?.reportType!=='security_knowledge'||typeof report.discovery?.runId!=='string'||!Array.isArray(report.results)||!report.catalog?.hash||report.boundaries?.aiPlanning!==false||report.boundaries?.attackExecution!==false)throw new PackageError('Saved security knowledge is invalid.',409,'KNOWLEDGE_UNREADABLE');
 }
}
