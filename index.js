import express from 'express';

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.get('/health', (_request, response) => {
  response.json({status: 'ok', service: 'crucible-backend'});
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`CRUCIBLE backend is running on port ${PORT}`);
});
