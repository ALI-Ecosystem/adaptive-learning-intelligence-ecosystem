# Lumilo Data Microservice

Standalone NestJS service that provides Lumilo's Neo4j-backed data infrastructure.

## Current scope

- `AppModule` is the application composition root.
- `GraphModule` imports the dedicated Neo4j infrastructure module.
- `Neo4jModule` owns the single application-managed Neogma/Neo4j driver.
- `GraphController` and `GraphService` intentionally contain no business functionality.
- `graph.schema.ts` is intentionally empty until the graph model is designed.

This stage does not include graph models, schema migrations, endpoints, message handlers, business logic, or a microservice transport protocol.

## Install

```bash
npm install
```

## Build

```bash
npm run build
```

## Run locally

Copy `.env.example` to `.env` and replace every example value with credentials for an explicitly designated development database. Local `.env` files are ignored by Git.

```bash
npm run start:dev
```

The application listens on `PORT` when set, or port `3000` by default.

At startup, `@neogma/nest` creates one Neogma instance, calls the Neo4j driver's connectivity verification, and fails startup if the database cannot be reached or authenticated. Nest shutdown hooks close that driver during graceful shutdown.

## Neo4j-Migrations

Database migrations are deliberately independent from NestJS startup. The project uses the official Neo4j-Migrations CLI 2.1.2 and keeps future versioned Cypher migrations in `neo4j/migrations/`.

Install the CLI from the [official download page](https://neo4j.com/labs/neo4j-migrations/2.1/download/) and make `neo4j-migrations` available on `PATH`. On Windows, either use the native x86-64 distribution or the architecture-independent distribution with JDK 17 or newer. The official SHA-256 values for 2.1.2 include:

- Windows x86-64: `01c054413a03ef54521b7c6bfdbbaa3d787dfebe872f7143e3d85c0e2ce4f8a4`
- Architecture-independent: `16688bad2ebd66865b0e579296ca0603c75644054c8dae2f640cba348f04c92c`

Set the same `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, and `NEO4J_DATABASE` values used by the application in the active shell. The commands below pass the password by environment-variable name so it is not exposed as a command-line value.

First, verify the installed CLI without connecting to a database:

```powershell
neo4j-migrations --version
```

Neo4j-Migrations 2.1.2 initializes its driver even for `info mode=LOCAL`, so status and validation commands are live connectivity checks. Run them only after configuring an explicitly designated development database. Resolve the migration directory to the absolute file URI required by the CLI on Windows, then use this common configuration with one of the commands shown below:

```powershell
$migrationLocation = [System.Uri]::new(
  (Resolve-Path -LiteralPath "neo4j/migrations").Path
).AbsoluteUri

neo4j-migrations `
  --address="$env:NEO4J_URI" `
  --username="$env:NEO4J_USERNAME" `
  --password:env=NEO4J_PASSWORD `
  --database="$env:NEO4J_DATABASE" `
  --location="$migrationLocation" `
  --autocrlf `
  info
```

- Replace `info` with `validate` to validate local migrations against the database.
- Replace `info` with `migrate` to validate and apply pending migrations. This is a write operation and must never be run against the legacy graph database.

Future migrations must use the official versioned Cypher naming convention, for example `V001__Create_initial_constraints.cypher`. Applied versioned migrations are immutable. No domain migration exists yet, and migrations are never executed automatically by this application.
