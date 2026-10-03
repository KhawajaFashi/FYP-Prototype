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
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`${executable} exited with code ${code}.`)));
  });
}

try {
  // Resolve the Electron dependency before starting any services.
  const executable = requireFrontend('electron');
  await run(process.platform === 'win32' ? 'docker.exe' : 'docker', ['compose', 'up', '--build', '--detach', '--wait', '--wait-timeout', '120'], root);
  const env = {...process.env};
  delete env.ELECTRON_RUN_AS_NODE;
  await run(executable, [frontend], frontend, env);
  console.log('Desktop closed. Containers remain running; use npm run stack:down to stop them.');
} catch (error) {
  console.error(error.message);
  console.error('Install desktop dependencies with: npm --prefix frontend ci');
  process.exitCode = 1;
}
