import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const frontend = path.join(root, 'frontend');
const requireFrontend = createRequire(path.join(frontend, 'package.json'));

function run(executable, args, cwd, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {cwd, env, stdio: 'inherit', windowsHide: true});
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolve() : reject(new Error(`${executable} stopped with ${signal || `exit code ${code}`}.`)));
  });
}

export async function launchDesktop({execute = run, resolveElectron = () => requireFrontend('electron'), platform = process.platform, environment = process.env} = {}) {
  let executable;
  try { executable = resolveElectron(); }
  catch (error) { throw new Error('Install desktop dependencies with: npm --prefix frontend ci', {cause: error}); }

  console.log('Starting the Node.js backend and MiniStack with Docker Compose…');
  await execute(platform === 'win32' ? 'docker.exe' : 'docker', [
    'compose', 'up', '--build', '--detach', '--wait', '--wait-timeout', '120', '--remove-orphans'
  ], root, environment);

  const desktopEnvironment = {...environment};
  delete desktopEnvironment.ELECTRON_RUN_AS_NODE;
  console.log('Opening the CRUCIBLE desktop application…');
  await execute(executable, [frontend], frontend, desktopEnvironment);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await launchDesktop();
    console.log('Desktop closed. Containers remain running; use npm run stack:down to stop them.');
  } catch (error) {
    console.error(`CRUCIBLE could not start: ${error.message}`);
    process.exitCode = 1;
  }
}
