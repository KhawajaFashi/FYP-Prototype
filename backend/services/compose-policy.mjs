import path from 'node:path';
import {readFile, realpath} from 'node:fs/promises';
import YAML from 'yaml';
import {PackageError} from '../../shared/archive.mjs';

const deny = message => {throw new PackageError(message, 400, 'UNSAFE_DEPLOYMENT');};
const object = value => value && typeof value === 'object' && !Array.isArray(value);
function only(value, allowed, label) {
  if (!object(value)) deny(`${label} must be a mapping.`);
  for (const key of Object.keys(value)) if (!allowed.includes(key)) deny(`${label}: unsupported field ${key}.`);
}
export async function confinedFile(root, relative) {
  if (typeof relative !== 'string' || path.isAbsolute(relative) || relative.includes('\\') || relative.split('/').includes('..')) deny('Use a relative package path.');
  const location = await realpath(path.resolve(root, relative));
  const base = await realpath(root);
  if (location !== base && !location.startsWith(base + path.sep)) deny('Deployment paths must stay inside the package.');
  return location;
}

// Validate the raw file before invoking Compose: include/extends/env_file must
// never cause Docker Compose to read files outside the uploaded package.
export async function validateCompose(directory, filename) {
  const text = await readFile(await confinedFile(directory, filename), 'utf8');
  if (text.includes('${')) deny('Environment interpolation is not supported; put explicit test values in the package.');
  let source;
  try {source = YAML.parse(text, {maxAliasCount: 20, uniqueKeys: true});}
  catch {deny('The Compose manifest is not valid YAML.');}
  only(source, ['name', 'version', 'services', 'networks', 'volumes'], 'Compose');
  if (!object(source.services) || !Object.keys(source.services).length || Object.keys(source.services).length > 12) deny('A scenario must contain 1–12 services.');
  const networks = source.networks || {default: {}};
  if (Object.keys(networks).length > 6) deny('At most six isolated networks are supported.');
  for (const [name, net] of Object.entries(networks)) {
    if (name === 'crucible-ingress') deny('crucible-ingress is reserved for CRUCIBLE-managed entry points.');
    if (!/^[a-z][a-z0-9_-]{0,40}$/.test(name)) deny('Invalid network name.');
    only(net || {}, ['driver', 'internal', 'ipam'], `Network ${name}`);
    if (net?.driver && net.driver !== 'bridge') deny('Only private bridge networks are supported.');
    if (net?.internal === false) deny('External network access is not allowed.');
    // Docker allocates non-overlapping subnets; package-selected routes are denied.
    if (net?.ipam) deny('Custom subnets and gateways are not supported by the MVP policy.');
    networks[name] = {driver: 'bridge', internal: true, driver_opts: {'com.docker.network.bridge.gateway_mode_ipv4': 'isolated'}};
  }
  const volumes = source.volumes || {};
  const gateways = {};
  for (const [name, volume] of Object.entries(volumes)) {
    if (!/^[a-z][a-z0-9_-]{0,40}$/.test(name) || (volume && Object.keys(volume).length)) deny('Only project-scoped local named volumes are supported.');
  }
  for (const [name, service] of Object.entries(source.services)) {
    if (!/^[a-z][a-z0-9_-]{0,40}$/.test(name) || name.startsWith('ingress-')) deny('Invalid or reserved service name.');
    only(service, ['image', 'build', 'command', 'entrypoint', 'environment', 'depends_on', 'networks', 'ports', 'expose', 'volumes', 'healthcheck', 'restart', 'user', 'working_dir'], `Service ${name}`);
    if (service.image && (typeof service.image !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_./:@-]+$/.test(service.image))) deny('Invalid image reference.');
    if (!service.image && !service.build) deny(`Service ${name} needs an image or a Dockerfile.`);
    if (service.build) {
      const build = typeof service.build === 'string' ? {context: service.build} : service.build;
      only(build, ['context', 'dockerfile'], 'Build');
      const context = build.context || '.';
      const dockerfile = build.dockerfile || 'Dockerfile';
      if (typeof dockerfile !== 'string' || !/^[a-zA-Z0-9_./-]+$/.test(dockerfile) || path.isAbsolute(dockerfile) || dockerfile.split('/').includes('..')) deny('The Dockerfile must be a relative path inside its build context.');
      await confinedFile(directory, context);
      await confinedFile(directory, path.posix.join(context, dockerfile));
      service.build = {...build, context, network: 'none'};
      // Compose generates a per-project image name. An uploaded build must never
      // overwrite a maintained gateway or another application's image tag.
      delete service.image;
    }
    const assigned = service.networks || ['default'];
    if (!Array.isArray(assigned) || !assigned.length || assigned.some(net => !Object.hasOwn(networks, net))) deny('Assign services only to declared isolated networks.');
    service.networks = assigned;
    if (service.environment && (!object(service.environment) || Object.values(service.environment).some(v => v !== null && !['string','number','boolean'].includes(typeof v)))) deny('Environment must be an explicit mapping of test values.');
    if (service.depends_on) {
      const deps = Array.isArray(service.depends_on) ? service.depends_on : Object.keys(service.depends_on);
      if (deps.some(dep => !Object.hasOwn(source.services, dep))) deny('Unknown startup dependency.');
    }
    const ports = service.ports || [];
    service.ports = [];
    for (const port of ports) {
      // Package cannot choose host IP/port. Docker allocates a loopback-only port.
      const target = typeof port === 'number' ? port : typeof port === 'string' && /^\d+$/.test(port) ? Number(port) : null;
      if (!Number.isInteger(target) || target < 1 || target > 65535) deny('List only container port numbers; CRUCIBLE assigns loopback host ports.');
      if (Object.keys(gateways).length >= 6) deny('At most six HTTP entry points are supported.');
      gateways[`ingress-${name}-${target}`] = {
        image: 'crucible-pipeline-gateway:phase1', environment: {UPSTREAM: `http://${name}:${target}`},
        networks: [assigned.at(-1), 'crucible-ingress'], ports: [{target: 8080, host_ip: '127.0.0.1', published: '0', protocol: 'tcp'}],
        depends_on: [name], sysctls: {'net.ipv4.ip_forward': '0'},
        healthcheck: {test: ['CMD', 'node', '-e', "fetch('http://127.0.0.1:8080').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"], interval: '5s', timeout: '3s', retries: 6},
        user: '1000:1000', read_only: true, cap_drop: ['ALL'], security_opt: ['no-new-privileges:true'], pids_limit: 64, mem_limit: '128m', cpus: 0.5,
        logging: {driver:'json-file',options:{'max-size':'5m','max-file':'2'}}
      };
    }
    service.volumes = (service.volumes || []).map(mount => {
      if (typeof mount !== 'string') deny('Use named-volume:container-path mounts.');
      const [volume, target, mode] = mount.split(':');
      if (!Object.hasOwn(volumes, volume) || !target?.startsWith('/') || target.includes('..') || /^\/(proc|sys|dev|etc|run|var\/run)(\/|$)/.test(target) || (mode && mode !== 'ro')) deny('Host mounts, devices and system paths are prohibited.');
      return mount;
    });
    if (service.user && service.user !== '1000:1000') deny('Services run as the non-root user 1000:1000.');
    Object.assign(service, {user: '1000:1000', read_only: true, cap_drop: ['ALL'], security_opt: ['no-new-privileges:true'], dns: ['127.0.0.1'], sysctls:{'net.ipv4.ip_forward':'0'}, pids_limit: 128, mem_limit: '512m', cpus: 1, tmpfs: ['/tmp:rw,noexec,nosuid,size=64m,uid=1000,gid=1000'], restart: 'on-failure:3', logging: {driver: 'json-file', options: {'max-size': '5m', 'max-file': '2'}}});
  }
  if (Object.keys(gateways).length) {
    if (networks['crucible-ingress']) deny('crucible-ingress is a reserved network name.');
    // Only the trusted fixed-upstream HTTP entry points have an ingress NIC.
    // Target application containers retain only isolated internal networks.
    networks['crucible-ingress'] = {driver: 'bridge'};
    Object.assign(source.services, gateways);
  }
  return {services: source.services, networks, volumes};
}
