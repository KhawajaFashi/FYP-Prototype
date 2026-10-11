// State for the backend list, separate from DOM rendering.
export class SandboxState {
  constructor(load, onChange = () => {}) {
    this.load = load;
    this.onChange = onChange;
    this.records = [];
    this.connection = {status: 'checking', error: '', updatedAt: null};
    this.refreshing = false;
    this.pending = null;
    this.revision = 0;
  }

  refresh() {
    if (this.pending) return this.pending;
    const revision = this.revision;
    this.refreshing = true;
    this.pending = Promise.resolve().then(() => this.load()).then(result => {
      // A successful stage/delete makes an older refresh obsolete.
      if (revision !== this.revision) return;
      if (result.ok) {
        this.records = result.value;
        this.connection = {status: 'online', error: '', updatedAt: Date.now()};
      } else {
        this.connection = {
          ...this.connection,
          status: result.code === 'BACKEND_UNAVAILABLE' ? 'offline' : result.status ? 'online' : 'unknown',
          error: result.error
        };
      }
    }).catch(error => {
      if (revision === this.revision) this.connection = {...this.connection, status: 'unknown', error: error.message};
    }).finally(() => {
      this.pending = null;
      this.refreshing = false;
      this.onChange(this);
    });
    this.onChange(this);
    return this.pending;
  }

  confirmRecords(records) {
    this.revision++;
    this.records = records;
    this.connection = {status: 'online', error: '', updatedAt: Date.now()};
    this.onChange(this);
  }

  staged(sandbox) {
    this.confirmRecords([sandbox, ...this.records.filter(record => record.id !== sandbox.id)]);
  }

  removed(id) {
    this.confirmRecords(this.records.filter(record => record.id !== id));
  }
}
