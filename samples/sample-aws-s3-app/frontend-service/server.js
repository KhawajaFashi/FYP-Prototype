import express from 'express';

const app = express();
const PORT = Number(process.env.PORT || 8080);
const API_URL = process.env.API_SERVICE_URL || 'http://api-service:8081';

app.use(express.json());

app.get('/', (_req, res) => {
  res.json({
    service: 'frontend-service',
    status: 'online',
    description: 'CRUCIBLE Multi-Container Microservices Gateway',
    apiTarget: API_URL,
    routes: [
      'GET /health',
      'GET /api/status',
      'POST /api/s3/init',
      'POST /api/lambda/trigger'
    ]
  });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'healthy', service: 'frontend-service', timestamp: new Date().toISOString() });
});

app.get('/api/status', async (_req, res) => {
  try {
    const response = await fetch(`${API_URL}/services/status`);
    const data = await response.json();
    res.json({ frontend: 'healthy', backendApi: data });
  } catch (err) {
    res.status(500).json({ frontend: 'healthy', backendApi: 'unreachable', error: err.message });
  }
});

app.post('/api/s3/init', async (_req, res) => {
  try {
    const response = await fetch(`${API_URL}/s3/init`, { method: 'POST' });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/lambda/trigger', async (_req, res) => {
  try {
    const response = await fetch(`${API_URL}/lambda/deploy-and-invoke`, { method: 'POST' });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Frontend UI service listening on port ${PORT}`);
});
