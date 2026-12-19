# Gateway microservice

## Setup and run

```bash
npm install
npm run start:dev
```

The server listens on `PORT` if set, otherwise port `3008`.

Outside production (`NODE_ENV` is not `production`), Swagger UI is available at `/docs` and the OpenAPI JSON document at `/docs-json`. Both are disabled in production.

## Learning interactions

`POST /learning-interactions` accepts a required non-empty string `source` and a required object `payload`. Payload fields, including nested objects and arrays, are unrestricted.

```bash
curl -X POST http://localhost:3008/learning-interactions \
  -H "Content-Type: application/json" \
  -d '{"source":"mcp","payload":{"question":"What is Redis?","answer":"Redis is an in-memory data store."}}'
```

A valid request returns HTTP 201 with an empty body. Invalid requests return HTTP 400 with Nest's validation error response. The response acknowledges validation and handling only: interactions are not stored or forwarded.

The feature module registers a controller and service. The controller delegates to the service, and a global NestJS validation pipe validates the DTO. Raw payloads are not logged.

## Verification

```bash
npm run build
npm run lint
npm run test:e2e
```
