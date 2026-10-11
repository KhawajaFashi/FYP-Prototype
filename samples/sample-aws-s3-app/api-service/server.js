import express from 'express';
import { S3Client, CreateBucketCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { DynamoDBClient, CreateTableCommand, ListTablesCommand } from '@aws-sdk/client-dynamodb';
import { LambdaClient, CreateFunctionCommand, InvokeCommand, ListFunctionsCommand } from '@aws-sdk/client-lambda';
import JSZip from 'jszip';

const app = express();
const PORT = Number(process.env.PORT || 8081);
const BUCKET_NAME = 'crucible-heavy-bucket';
const LAMBDA_NAME = 'CrucibleImageProcessor';

const awsConfig = {
  region: process.env.AWS_REGION || 'us-east-1',
  endpoint: process.env.AWS_ENDPOINT_URL || 'http://ministack:4566',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'test',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'test'
  }
};

const s3 = new S3Client(awsConfig);
const dynamo = new DynamoDBClient(awsConfig);
const lambda = new LambdaClient(awsConfig);

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'healthy', service: 'api-service', timestamp: new Date().toISOString() });
});

app.post('/s3/init', async (_req, res) => {
  try {
    await s3.send(new CreateBucketCommand({ Bucket: BUCKET_NAME }));
    res.json({ success: true, message: `Bucket '${BUCKET_NAME}' initialized on MiniStack.` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/dynamo/init', async (_req, res) => {
  try {
    const command = new CreateTableCommand({
      TableName: 'CrucibleJobs',
      AttributeDefinitions: [{ AttributeName: 'JobId', AttributeType: 'S' }],
      KeySchema: [{ AttributeName: 'JobId', KeyType: 'HASH' }],
      BillingMode: 'PAY_PER_REQUEST'
    });
    await dynamo.send(command);
    res.json({ success: true, table: 'CrucibleJobs' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/lambda/deploy-and-invoke', async (_req, res) => {
  try {
    // 1. Create a Lambda zip package in-memory
    const zip = new JSZip();
    zip.file('index.js', `
      exports.handler = async (event) => {
        console.log("MiniStack Lambda sub-container processing payload:", JSON.stringify(event));
        return {
          statusCode: 200,
          body: JSON.stringify({
            message: "Execution successful inside MiniStack Lambda sub-container!",
            processedAt: new Date().toISOString(),
            input: event
          })
        };
      };
    `);
    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });

    // 2. Deploy Lambda function to MiniStack
    await lambda.send(new CreateFunctionCommand({
      FunctionName: LAMBDA_NAME,
      Runtime: 'nodejs18.x',
      Role: 'arn:aws:iam::000000000000:role/lambda-role',
      Handler: 'index.handler',
      Code: { ZipFile: zipBuffer }
    })).catch(err => {
      if (!err.message.includes('ResourceConflictException') && !err.message.includes('already exists')) throw err;
    });

    // 3. Invoke Lambda function -> MiniStack spins up a separate sub-container!
    const response = await lambda.send(new InvokeCommand({
      FunctionName: LAMBDA_NAME,
      Payload: Buffer.from(JSON.stringify({ task: 'image-resize', payloadSize: '25MB' }))
    }));

    const resultPayload = JSON.parse(Buffer.from(response.Payload).toString('utf-8'));
    res.json({
      success: true,
      message: 'Lambda function executed on MiniStack (sub-container spawned)',
      lambdaOutput: resultPayload
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/services/status', async (_req, res) => {
  try {
    const s3List = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET_NAME })).catch(() => null);
    const dynamoList = await dynamo.send(new ListTablesCommand({})).catch(() => null);
    const lambdaList = await lambda.send(new ListFunctionsCommand({})).catch(() => null);
    res.json({
      ministack: 'online',
      s3Active: Boolean(s3List),
      dynamoTables: dynamoList?.TableNames || [],
      lambdaFunctions: lambdaList?.Functions?.map(f => f.FunctionName) || []
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Backend API service listening on port ${PORT}`);
});
