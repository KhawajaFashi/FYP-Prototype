import {requestWithDeadline} from '../../../shared/http-request.mjs';
import { setTimeout as delay } from 'node:timers/promises';

export class BackendError extends Error {
  constructor(message, code, status = null) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export class BackendClient {
  constructor({url = process.env.CRUCIBLE_BACKEND_URL || 'http://127.0.0.1:5000', fetchImpl = fetch, timeout = 15000} = {}) {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('Use an HTTP or HTTPS backend URL without embedded credentials.');
    this.url = parsed.toString().replace(/\/$/, ''); this.fetch = fetchImpl; this.timeout = timeout;
  }

  async request(route, options = {}) {
    const {timeout = this.timeout, useNativeTransport = false, ...fetchOptions} = options;
    let response;
    try { response = await (useNativeTransport && this.fetch === fetch ? requestWithDeadline : this.fetch)(this.url + route, {...fetchOptions, signal: AbortSignal.timeout(timeout)}); }
    catch (error) {
      if (error.name === 'TimeoutError' || error.name === 'AbortError') throw new BackendError('The backend request timed out. Refresh the sandbox list before retrying.', 'BACKEND_TIMEOUT');
      throw new BackendError('The backend is unavailable. Start the backend service and try again.', 'BACKEND_UNAVAILABLE');
    }
    let body;
    try { body = await response.json(); }
    catch { throw new BackendError('The backend returned an unreadable response.', 'BAD_RESPONSE', response.status); }
    if (!body || typeof body !== 'object') throw new BackendError('The backend returned an invalid response.', 'BAD_RESPONSE', response.status);
    if (!response.ok) throw new BackendError(body.error || `The backend rejected this request (${response.status}).`, body.code || 'REQUEST_FAILED', response.status);
    return body;
  }

  async list() {
    // Reading is safe to retry after a brief connection interruption.
    // POST and DELETE are never retried: their outcome might already be committed.
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await this.request('/api/sandboxes');
        if (!Array.isArray(result.sandboxes)) throw new BackendError('The backend returned an invalid sandbox list.', 'BAD_RESPONSE', 200);
        return result.sandboxes;
      } catch (error) {
        if (error.code !== 'BACKEND_UNAVAILABLE' || attempt >= 2) throw error;
        await delay(attempt === 0 ? 250 : 750);
      }
    }
  }

  async stage(record, bytes) {
    const form = new FormData();
    form.set('package', new Blob([bytes], {type: 'application/zip'}), record.filename);
    form.set('name', record.name);
    form.set('environment', record.environment);
    form.set('applicationId', record.id);
    // Saved archives have already passed the desktop sensitive-file review.
    form.set('acknowledgedSecrets', 'true');
    const result = await this.request('/api/packages/stage', {method: 'POST', body: form});
    if (!result.success || !result.sandbox?.id) throw new Error(result.error || 'The backend did not confirm package staging.');
    return result;
  }

  remove(id) { return this.request('/api/sandboxes/' + encodeURIComponent(id), {method: 'DELETE', timeout:180000}); }

  start(id, options = { headless: true }) {
    return this.request('/api/sandboxes/' + encodeURIComponent(id) + '/start', {
      method: 'POST',
      timeout: 180000,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
  }

  stop(id) {
    return this.request('/api/sandboxes/' + encodeURIComponent(id) + '/stop', {
      method: 'POST', timeout:180000
    });
  }

  runtime(id) {
    return this.request('/api/sandboxes/' + encodeURIComponent(id) + '/runtime');
  }
  reset(id) {return this.request('/api/sandboxes/' + encodeURIComponent(id) + '/reset', {method: 'POST', timeout: 180000});}
  logs(id) {return this.request('/api/sandboxes/' + encodeURIComponent(id) + '/logs');}
  stageIndustrial() {return this.request('/api/scenarios/petroleum-tank/stage', {method: 'POST'});}
  discover(id) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/discovery',{method:'POST',timeout:240000});}
  discovery(id) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/discovery/latest');}
  plannerStatus() {return this.request('/api/planner/status');}
  generatePlan(id,request) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/plans',{method:'POST',useNativeTransport:true,timeout:540000,headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});}
  plan(id) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/plans/latest');}
  analyzeApplication(id) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/analysis',{method:'POST',timeout:270000});}
  applicationAnalysis(id) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/analysis/latest',{timeout:30000});}
  retrieveCode(id,nodeIds) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/analysis/retrieve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nodeIds}),timeout:30000});}
  buildKnowledge(id) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/knowledge',{method:'POST',timeout:270000});}
  knowledge(id) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/knowledge/latest');}
  knowledgeHistory(id) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/knowledge/history');}
  discoveryHistory(id) {return this.request('/api/sandboxes/'+encodeURIComponent(id)+'/discovery/history');}
  verify(id) {return this.request('/api/sandboxes/' + encodeURIComponent(id) + '/verify', {method:'POST',timeout:50000});}
}
