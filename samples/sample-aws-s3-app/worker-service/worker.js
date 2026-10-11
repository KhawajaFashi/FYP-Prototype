import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const BUCKET_NAME = 'crucible-heavy-bucket';
const s3 = new S3Client({
  region: process.env.AWS_REGION || 'us-east-1',
  endpoint: process.env.AWS_ENDPOINT_URL || 'http://ministack:4566',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'test',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'test'
  }
});

console.log('Sample Worker Service started. Listening for heavy processing jobs…');

async function processHeartbeat() {
  try {
    const timestamp = new Date().toISOString();
    await s3.send(new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: `worker-logs/heartbeat-${Date.now()}.json`,
      Body: JSON.stringify({ workerId: 'worker-01', processedAt: timestamp, status: 'ok' })
    }));
    console.log(`[Worker] Heartbeat logged to MiniStack S3 at ${timestamp}`);
  } catch (err) {
    // S3 bucket may not be initialized yet
    console.log(`[Worker] Waiting for S3 bucket initialization (${err.message})`);
  }
}

setInterval(processHeartbeat, 15000);
processHeartbeat();
