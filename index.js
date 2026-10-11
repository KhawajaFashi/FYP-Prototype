import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBackend } from './backend/app.mjs';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be a valid TCP port.');
const {app} = await createBackend({sandboxRoot: path.resolve(process.env.CRUCIBLE_SANDBOX_ROOT || path.join(projectRoot, 'sandboxes'))});
app.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`CRUCIBLE backend running on port ${port}; package staging is available.`));
