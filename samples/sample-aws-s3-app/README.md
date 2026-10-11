# CRUCIBLE Multi-Container Microservices Sample Application

This is a multi-container microservices test application package designed for **CRUCIBLE** desktop intake and **MiniStack** AWS service integration.

## Microservices Topology

1. **`frontend-service`** (Node.js Express / Port 8080):
   - Serves the frontend gateway and forwards requests to the API service.
2. **`api-service`** (Node.js Express / Port 8081):
   - REST API backend integrating with **MiniStack S3** bucket (`crucible-heavy-bucket`) and **MiniStack DynamoDB** (`CrucibleJobs`).
3. **`worker-service`** (Node.js Worker):
   - Background worker service for asynchronous payload processing and writing telemetry logs to MiniStack.
4. **`postgres-db`** (PostgreSQL 16 / Port 5432):
   - Relational database container for application transactions.

## Testing in CRUCIBLE

1. Run `npm start` from the CRUCIBLE project root.
2. Open CRUCIBLE desktop.
3. Select `sample-aws-s3-app.zip` (or select the `samples/sample-aws-s3-app` folder).
4. CRUCIBLE will inspect all 4 containers, verify `docker-compose.yml`, and validate the component architecture.
