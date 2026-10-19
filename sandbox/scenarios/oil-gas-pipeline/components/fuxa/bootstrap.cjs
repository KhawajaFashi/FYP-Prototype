const {spawn} = require('node:child_process');
const project = require('./project.json');
const child = spawn(process.execPath, ['main.js'], {stdio: 'inherit'});
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal));
child.on('exit', code => process.exit(code || 0));
(async () => {
  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      const current = await fetch('http://127.0.0.1:1881/api/project');
      if (!current.ok) throw new Error('Waiting for FUXA API');
      const data = await current.json();
      const existing = data.devices?.pipeline;
      if (existing && ['pump','alarm','trip'].every(tag => existing.tags?.[tag])) break;
      // Add missing managed simulation tags while keeping any existing screens
      // and project configuration. Existing user data is not replaced wholesale.
      const configured = existing ? {...data, devices:{...data.devices, pipeline:{...existing, tags:{...project.devices.pipeline.tags,...existing.tags}}}} : project;
      const response = await fetch('http://127.0.0.1:1881/api/project', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(configured)});
      if (!response.ok) throw new Error(`Project load failed: ${response.status}`);
      console.log('CRUCIBLE pipeline project configured in FUXA.');
      break;
    } catch (error) {
      if (attempt === 89) {console.error(error);child.kill();process.exitCode = 1;}
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
})();
