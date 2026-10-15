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
    let response;
    try { response = await this.fetch(this.url + route, {...options, signal: AbortSignal.timeout(this.timeout)}); }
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

  remove(id) { return this.request('/api/sandboxes/' + encodeURIComponent(id), {method: 'DELETE'}); }

  start(id, options = { headless: true }) {
    return this.request('/api/sandboxes/' + encodeURIComponent(id) + '/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
  }

  stop(id) {
    return this.request('/api/sandboxes/' + encodeURIComponent(id) + '/stop', {
      method: 'POST'
    });
  }

  runtime(id) {
    return this.request('/api/sandboxes/' + encodeURIComponent(id) + '/runtime');
  }
}
