import {spawn} from 'node:child_process';

// The only place that starts Docker commands. Never invokes a shell.
export function runDocker(args, {cwd, timeout = 180000, input} = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, {cwd, shell: false, windowsHide: true});
    child.stdin.on('error', () => {});
    child.stdin.end(input);
    let stdout = '', stderr = '', size = 0;
    const timer = setTimeout(() => {child.kill();reject(new Error('Docker operation timed out; refresh its status before retrying.'));}, timeout);
    function collect(current, chunk) {
      size += chunk.length;
      if (size > 4 * 1024 * 1024) {child.kill();reject(new Error('Docker output exceeded the allowed limit.'));}
      return (current + chunk).slice(-2 * 1024 * 1024);
    }
    child.stdout.on('data', chunk => {stdout = collect(stdout, chunk);});
    child.stderr.on('data', chunk => {stderr = collect(stderr, chunk);});
    child.on('error', error => {clearTimeout(timer);reject(error);});
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve({stdout, stderr});
      else reject(new Error(stderr.trim() || `Docker exited with code ${code}.`));
    });
  });
}

export function parseDockerRows(text) {
  if (!text.trim()) return [];
  try {const result = JSON.parse(text);return Array.isArray(result) ? result : [result];}
  catch {return text.trim().split(/\r?\n/).map(line => JSON.parse(line));}
}
