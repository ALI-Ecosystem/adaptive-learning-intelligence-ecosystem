# Lumilo Data Microservice

Standalone NestJS service that provides the foundation for Lumilo's data-related capabilities.

## Current scope

- `AppModule` is the application composition root.
- `GraphModule` encapsulates graph-related controller and service wiring.
- `GraphController` and `GraphService` intentionally contain no business functionality.
- `graph.schema.ts` is intentionally empty until the graph model is designed.

This foundation does not include endpoints, message handlers, database connections, graph tooling, migrations, or a microservice transport protocol.

## Install

```bash
npm install
```

## Build

```bash
npm run build
```

## Run locally

```bash
npm run start:dev
```

The application listens on `PORT` when set, or port `3000` by default.
