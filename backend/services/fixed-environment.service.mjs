import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {validateCompose} from './compose-policy.mjs';
import {PackageError} from '../../shared/archive.mjs';

export const FIXED_SCENARIO_ROOT = fileURLToPath(new URL('../../sandbox/scenarios/oil-gas-pipeline/', import.meta.url));
export const TANK_SCENARIO_ROOT=fileURLToPath(new URL('../../sandbox/scenarios/petroleum-tank/',import.meta.url));
export const INFRASTRUCTURE_SETTINGS = Object.freeze({
  CRUCIBLE_ENVIRONMENT: 'oil-gas-pipeline',
  CRUCIBLE_MODBUS_HOST: 'modbus-conduit', CRUCIBLE_MODBUS_PORT: '502'
});

async function readApplicationSettings(directory, serviceNames, gateways) {
  let settings = {};
  try {
    const text = await readFile(path.join(directory, 'crucible.json'), 'utf8');
    if (Buffer.byteLength(text) > 16384) throw new Error('Application settings are too large.');
    settings = JSON.parse(text);
  } catch (error) {
    if (error.code !== 'ENOENT') throw new PackageError('crucible.json must be a valid JSON object smaller than 16 KB.');
  }
  if (!settings || typeof settings !== 'object' || Array.isArray(settings) || Object.keys(settings).some(key => !['applicationService','applicationPort','verificationPath','verificationAdapter'].includes(key))) throw new PackageError('Use only applicationService, applicationPort, verificationPath and verificationAdapter in crucible.json.');
  const service = settings.applicationService || (serviceNames.includes('application') ? 'application' : serviceNames.length === 1 ? serviceNames[0] : null);
  if (!serviceNames.includes(service)) throw new PackageError('For a multi-service upload, set applicationService in crucible.json to the service being tested.');
  const ports = gateways.filter(g => g.depends_on.includes(service)).map(g => Number(new URL(g.environment.UPSTREAM).port));
  const port = settings.applicationPort ?? ports[0] ?? null;
  if (port !== null && (!Number.isInteger(port) || !ports.includes(port))) throw new PackageError('applicationPort must match a published container port for the application service.');
  const verificationPath = settings.verificationPath ?? '/crucible/infrastructure';
  if (typeof verificationPath !== 'string' || !/^\/[a-zA-Z0-9/_-]*$/.test(verificationPath)) throw new PackageError('verificationPath must be a local HTTP path, for example /crucible/infrastructure.');
  const verificationAdapter=settings.verificationAdapter || 'contract';
  if(!['contract','fuxa','fuxa-tank'].includes(verificationAdapter)) throw new PackageError('Supported verification adapters are contract, fuxa and fuxa-tank.');
  if(verificationAdapter.startsWith('fuxa') && port===null) throw new PackageError('The FUXA adapter needs a published HTTP container port.');
  return {service, port, verificationPath, verificationAdapter};
}

// Every upload receives the same maintained infrastructure, in its own project.
// Uploaded networks cannot replace the field/control/operations boundaries.
export async function assembleFixedEnvironment(directory, filename, {scenarioRoot} = {}) {
  const application = await validateCompose(directory, filename);
  const ordinary = Object.keys(application.services).filter(name => !name.startsWith('ingress-'));
  const gateways = Object.values(application.services).filter(s => s.image === 'crucible-pipeline-gateway:phase1' && s.ports?.length && s.depends_on?.length);
  const settings = await readApplicationSettings(directory, ordinary, gateways);
  const tank=settings.verificationAdapter==='fuxa-tank';
  scenarioRoot ||= tank?TANK_SCENARIO_ROOT:FIXED_SCENARIO_ROOT;
  const baseline=await validateCompose(scenarioRoot,'compose.yaml');
  if (Object.keys(application.services).length + Object.keys(baseline.services).length > 20) throw new PackageError('This prototype supports at most 20 services including the fixed infrastructure.');
  const serviceNames = Object.fromEntries(Object.keys(application.services).map(name => [name, name.startsWith('ingress-') ? name.replace(/^ingress-/, 'ingress-uploaded-') : 'uploaded-' + name]));
  const networkName = name => name === 'crucible-ingress' ? name : 'uploaded-' + name;
  const volumeName = name => 'uploaded-' + name;
  for (const [name, service] of Object.entries(application.services)) {
    if (service.build) service.build.context = path.resolve(directory, service.build.context);
    // Preserve package-local DNS names (for example database) only on its private
    // networks; never expose those aliases inside the maintained industrial zones.
    service.networks = Object.fromEntries(service.networks.map(network => [networkName(network), name.startsWith('ingress-') || name==='fuxa' || Object.hasOwn(baseline.services,name) ? {} : {aliases:[name]}]));
    if (service.depends_on) {
      service.depends_on = Array.isArray(service.depends_on)
        ? service.depends_on.map(dep => serviceNames[dep])
        : Object.fromEntries(Object.entries(service.depends_on).map(([dep, options]) => [serviceNames[dep], options]));
    }
    service.volumes = (service.volumes || []).map(mount => {const parts = mount.split(':');parts[0] = volumeName(parts[0]);return parts.join(':');});
    if (name.startsWith('ingress-')) {
      const target = new URL(service.environment.UPSTREAM);
      const originalTarget = target.hostname;
      target.hostname = serviceNames[originalTarget];
      service.environment.UPSTREAM = target.origin;
    }
    baseline.services[serviceNames[name]] = service;
  }
  for (const [name, network] of Object.entries(application.networks)) {
    if (name !== 'crucible-ingress' || !baseline.networks[name]) baseline.networks[networkName(name)] = network;
  }
  for (const [name, volume] of Object.entries(application.volumes)) baseline.volumes[volumeName(name)] = volume;
  const entry = baseline.services[serviceNames[settings.service]];
  entry.networks.control = {};
  const connectionSettings={...INFRASTRUCTURE_SETTINGS,...(tank?{CRUCIBLE_ENVIRONMENT:'petroleum-tank-v1'}:{}), CRUCIBLE_SCADA_URL:settings.verificationAdapter.startsWith('fuxa')?`http://${serviceNames[settings.service]}:${settings.port}`:''};
  entry.environment = {...entry.environment, ...connectionSettings};
  entry.depends_on = {...(Array.isArray(entry.depends_on) ? Object.fromEntries(entry.depends_on.map(name => [name, {condition:'service_started'}])) : entry.depends_on), 'modbus-conduit':{condition:'service_healthy'}};
  // Only an uploaded SCADA supplies the operations dashboard. Generic packages
  // keep the PLC path, without manufacturing another SCADA application.
  const dashboardSource = settings.verificationAdapter.startsWith('fuxa') ? 'uploaded' : null;
  if (dashboardSource) {
    baseline.services['scada-conduit'].environment.UPSTREAM = connectionSettings.CRUCIBLE_SCADA_URL;
    baseline.services['scada-conduit'].depends_on = {[serviceNames[settings.service]]:{condition:'service_healthy'}};
    baseline.services.operations.environment = {SCADA_SOURCE:'uploaded', SCADA_SERVICE:serviceNames[settings.service]};
  } else {
    for(const name of ['operations','scada-conduit','ingress-operations-8080'])delete baseline.services[name];
    delete baseline.networks.operations;
  }
  return {
    config: baseline,
    application: {service:serviceNames[settings.service], port:settings.port, verificationPath:settings.verificationPath, verificationAdapter:settings.verificationAdapter, dashboardSource, zone:'control', infrastructure:tank?'petroleum-tank-v1':'oil-gas-pipeline', settings:connectionSettings}
  };
}
