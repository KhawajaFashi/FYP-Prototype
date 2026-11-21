import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createBackend } from '../backend/app.mjs';
import { runDocker } from '../backend/services/docker-client.mjs';
import { PlanningClient } from '../backend/services/planning-client.mjs';
import { buildPlanningContext } from '../backend/services/planning-context.mjs';
import { runtimeSourceReader } from '../backend/services/application-analysis.service.mjs';
const root = fileURLToPath(new URL('..', import.meta.url)), temp = await mkdtemp(path.join(root, '.code-audit-'));
const folder = path.join(root, 'docs/phase3-code-evidence'); await mkdir(folder, { recursive: true });
const { _electron } = createRequire(path.join(root, 'frontend/package.json'))('playwright');
const evidence = { at: new Date().toISOString(), checks: [], modelMode: 'real_local_ollama', processStatePreserved: false };
let service, server, desktop, id, plannerName; const auditToken = randomUUID();
const check = async (name, fn) => { console.log('STEP ' + name); await fn(); evidence.checks.push({ name, passed: true }); console.log('PASS ' + name); };
let snapshot, analysis, knowledge, plan, before, processUrl, page, errors = [];
try {
    const backend = await createBackend({ sandboxRoot: path.join(temp, 'sandboxes') }); service = backend.service; server = backend.app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
    const env = { ...process.env, CRUCIBLE_DATA_DIR: path.join(temp, 'desktop'), CRUCIBLE_BACKEND_URL: 'http://127.0.0.1:' + server.address().port, CRUCIBLE_TEST_HIDE: '1' }; delete env.ELECTRON_RUN_AS_NODE;
    desktop = await _electron.launch({ args: [path.join(root, 'frontend')], env, timeout: 45000 }); desktop.process().on('exit', (code, signal) => { evidence.desktopExit = { code, signal }; console.log('DESKTOP EXIT', code, signal); }); desktop.process().stderr.on('data', chunk => { evidence.desktopDiagnostics = ((evidence.desktopDiagnostics || '') + chunk.toString()).slice(-5000); }); page = await desktop.firstWindow(); page.setDefaultTimeout(90000); page.on('pageerror', e => errors.push(e.message));
    await check('Native upload stages a separate current tank and starts eight services', async () => {
        await page.getByText('Backend connected', { exact: true }).waitFor(); await page.getByRole('button', { name: /^Sandboxes/ }).click(); await page.getByRole('button', { name: 'Add FUXA demo', exact: true }).click(); await page.getByRole('button', { name: 'Start sandbox', exact: true }).waitFor(); id = (await service.model.findAll())[0].id;
        await page.getByRole('button', { name: 'Start sandbox', exact: true }).click(); await page.getByText('Application communication verified', { exact: true }).waitFor({ timeout: 180000 }); const live = await service.runtime.status(id); assert.equal(live.containers.length, 8);
        const port = Object.values(live.containers.find(c => c.service === 'ingress-operations-8080').publishers).flat().find(p => p.HostIp === '127.0.0.1').HostPort; processUrl = 'http://127.0.0.1:' + port + '/api/process'; before = await (await fetch(processUrl)).json(); assert.equal(before.process.level, 50);
    });
    await check('Current Nmap and Zeek evidence is captured before source analysis', async () => {
        await page.getByRole('tab', { name: 'Discovery', exact: true }).click(); await page.getByRole('button', { name: 'Discover assets', exact: true }).click(); await page.getByText('Discovery completed.', { exact: true }).waitFor({ timeout: 240000 }); snapshot = await service.discovery.latest(id); assert.equal(snapshot.status, 'complete'); assert.ok(snapshot.passive.observations.some(o => o.kind === 'modbus')); await writeFile(path.join(folder, 'discovery.json'), JSON.stringify(snapshot, null, 2)); await page.getByRole('button', { name: 'Close discovery', exact: true }).click();
    });
    await check('Native source analysis verifies actual deployed files and shows read and control paths', async () => {
        await page.getByRole('tab', { name: 'Security knowledge', exact: true }).click(); await page.getByRole('button', { name: 'Security knowledge', exact: true }).click(); await page.getByRole('button', { name: 'Analyze application', exact: true }).click(); await page.getByText('Application graph recorded. Joern parsed source without executing the application.', { exact: true }).waitFor(); analysis = await service.analysis.latest(id); await writeFile(path.join(folder, 'analysis.json'), JSON.stringify(analysis, null, 2)); assert.equal(analysis.status, 'supported'); assert.equal(analysis.graph.graphVersion, 'joern-application-graph-v1'); assert.equal(analysis.paths.find(p => p.id === 'native_control').steps.at(-1).label, 'client.writeCoil'); assert.equal(analysis.configuration.tank.bindings.fillDemand.memory, '0'); assert.equal(analysis.isStale, false); assert.equal(analysis.summary.matchedFiles, 12); assert.ok(analysis.paths.every(p => p.status === 'reviewed_static_path'));
        await page.locator('#application-analysis details').filter({ has: page.getByText('Native FUXA control request', { exact: false }) }).first().evaluate(e => e.open = true); await page.locator('#application-analysis .code-reference').filter({ visible: true }).first().click(); await page.locator('.code-excerpt').filter({ hasText: 'Untrusted source excerpt' }).waitFor(); await page.screenshot({ path: path.join(folder, 'application-graph.png'), fullPage: true }); await writeFile(path.join(folder, 'analysis.json'), JSON.stringify(analysis, null, 2));
    });
    await check('Code-aware knowledge preserves reviewed exclusions, conflict and unknown prerequisites', async () => {
        const discoveryBefore = JSON.stringify(await service.discovery.store.latest(id)); const docker = service.runtime.docker, calls = []; service.runtime.docker = async (args, options) => { calls.push(args); return docker(args, options); };
        try { await page.getByRole('button', { name: 'Build security context', exact: true }).click(); await page.getByText('Security context built. No tests were executed.', { exact: true }).waitFor(); knowledge = await service.knowledge.latest(id); } finally { service.runtime.docker = docker; }
        assert.equal(knowledge.summary.not_applicable, 28); assert.equal(knowledge.summary.insufficient_information, 1); assert.equal(knowledge.summary.confirmedVulnerabilities, 0); assert.equal(knowledge.codeContext.available, true); assert.equal(JSON.stringify(await service.discovery.store.latest(id)), discoveryBefore);
        assert.ok(calls.every(a => ['ps', 'inspect', 'network', 'volume'].includes(a[0]) || a[0] === 'exec' && a.at(-1) === runtimeSourceReader()), 'Analysis may read fixed files but cannot execute application modules, probes or attacks'); await writeFile(path.join(folder, 'knowledge.json'), JSON.stringify(knowledge, null, 2));
        await page.screenshot({ path: path.join(folder, 'code-aware-knowledge.png'), fullPage: true });
    });
    await check('Objective retrieval and measured context preserve source identity and unknowns', async () => {
        const request = { objective: 'control_authorization', originAssetId: 'uploaded-application', targetAssetIds: ['uploaded-application', 'modbus-conduit', 'plc'] }; const enriched = buildPlanningContext(knowledge, request), runtimeOnly = structuredClone(knowledge); delete runtimeOnly.codeContext; const baseline = buildPlanningContext(runtimeOnly, request);
        assert.ok(enriched.context.codeContext.paths.some(p => p.id === 'native_control')); assert.equal(enriched.context.codeContext.sourceId, analysis.source.id); assert.ok(enriched.context.securityContext.some(r => r.conditions.some(c => c.status === 'unknown'))); assert.ok(enriched.context.securityContext.some(r => r.conflict)); assert.equal(enriched.context.excludedKnowledge.length, 28);
        evidence.comparison = { objective: request.objective, baselineDefinition: 'Same saved discovery/catalog with source context removed, using the same deterministic reducer; not a model accuracy comparison', runtimeOnlyBytes: Buffer.byteLength(JSON.stringify(baseline.context)), enrichedBytes: Buffer.byteLength(JSON.stringify(enriched.context)), budget: enriched.context.contextReduction, codePaths: enriched.context.codeContext.paths.map(p => p.id), universalAccuracyClaim: false };
        await writeFile(path.join(folder, 'planner-request-context.json'), JSON.stringify(enriched.context, null, 2));
    });
    await check('A dedicated planner receives the code-aware context and produces an unexecuted local-model proposal', async () => {
        await runDocker(['build', '-t', 'crucible-ai-planner:phase3-code-v1', path.join(root, 'planner')], { timeout: 180000 }); plannerName = 'crucible-code-planner-' + auditToken.slice(0, 8);
        await runDocker(['run', '-d', '--name', plannerName, '--label', 'io.crucible.code-audit=' + auditToken, '--user', '1000:1000', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--pids-limit', '64', '--memory', '512m', '--tmpfs', '/tmp:size=32m', '-p', '127.0.0.1::8001', '-e', 'CRUCIBLE_OLLAMA_URL=http://host.docker.internal:11434', 'crucible-ai-planner:phase3-code-v1']);
        const [container] = JSON.parse((await runDocker(['inspect', plannerName])).stdout); const port = container.NetworkSettings.Ports['8001/tcp'][0].HostPort; const client = new PlanningClient({ url: 'http://127.0.0.1:' + port });
        for (let i = 0; i < 30; i++) { try { const r = await fetch('http://127.0.0.1:' + port + '/health'); if (r.ok) break; } catch { } await new Promise(r => setTimeout(r, 500)); }
        assert.equal((await client.status()).available, true); let sent;
        service.planning.client = { generate: async input => { sent = structuredClone(input); return client.generate(input); }, status: () => client.status() };
        await page.getByRole('button', { name: 'Close security knowledge', exact: true }).click(); await page.getByRole('tab', { name: 'AI planning', exact: true }).click(); await page.getByRole('button', { name: 'AI attack planning', exact: true }).click(); await page.getByText(/Local Ollama model ready/).waitFor(); await page.locator('#plan-objective').selectOption('control_authorization');
        for (const input of await page.locator('.plan-target').all()) await input.setChecked(['uploaded-application', 'modbus-conduit', 'plc'].includes(await input.getAttribute('value')));
        await page.getByRole('button', { name: 'Generate AI plan', exact: true }).click(); await page.getByText('AI plan generated and validated for review. Nothing was executed.', { exact: true }).waitFor({ timeout: 370000 }); plan = await service.planning.latest(id); assert.equal(plan.isStale, false); assert.equal(plan.context.codeContext.sourceId, analysis.source.id); assert.ok(plan.steps.every(s => s.executionStatus === 'not_executed')); assert.equal(plan.validation.executionApproved, false); assert.ok(sent.context.codeContext); assert.equal(plan.contextHash, sent.contextHash); assert.ok(plan.provider.promptEvalCount > 0); assert.ok(plan.provider.promptEvalCount + 1000 + 300 <= 8192, 'Actual prompt must leave response/safety capacity');
        await writeFile(path.join(folder, 'actual-planner-request.json'), JSON.stringify(sent, null, 2)); await writeFile(path.join(folder, 'plan.json'), JSON.stringify(plan, null, 2)); evidence.provider = plan.provider; await page.screenshot({ path: path.join(folder, 'code-aware-plan.png'), fullPage: true });
    });
    await check('Native export is reproducible and the process state is unchanged', async () => {
        const destination = path.join(temp, 'plan-export.json'); await desktop.evaluate(({ dialog }, filename) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: filename }); }, destination); await page.getByRole('button', { name: 'Export plan JSON', exact: true }).click(); await page.getByText('AI plan JSON exported.', { exact: true }).waitFor(); const exported = JSON.parse(await readFile(destination, 'utf8')); assert.equal(exported.contextHash, plan.contextHash); assert.ok(exported.context.codeContext.sourceId);
        const after = await (await fetch(processUrl)).json(); for (const key of ['level', 'inflow', 'outflow', 'receiptRequest', 'transferRequest', 'fillDemand', 'drawDemand', 'automatic', 'trip']) if (key in before.process) assert.equal(after.process[key], before.process[key]); assert.equal((await service.runtime.containers(id)).length, 8); assert.deepEqual(errors, []); evidence.processStatePreserved = true; evidence.processState = { before: before.process, after: after.process };
    });
} catch (error) { evidence.error = error.stack; process.exitCode = 1; console.error(error); }
finally {
    if (desktop) await desktop.close(); if (id && service) try { await service.remove(id); } catch (e) { evidence.cleanupError = e.message; process.exitCode = 1; }
    if (plannerName) try { const [c] = JSON.parse((await runDocker(['inspect', plannerName])).stdout); if (c.Config.Labels['io.crucible.code-audit'] === auditToken) await runDocker(['rm', '-f', plannerName]); } catch (e) { evidence.plannerCleanupError = e.message; }
    if (server) { server.closeAllConnections(); await new Promise(r => server.close(r)); } await writeFile(path.join(folder, 'workflow.json'), JSON.stringify(evidence, null, 2)); console.log('Evidence ' + folder);
}
