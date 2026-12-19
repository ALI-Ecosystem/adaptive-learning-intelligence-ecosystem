# Repository Agent Instructions

## Framework Conventions and Minimal Configuration

- Prefer native framework capabilities and sensible defaults over custom implementations and redundant configuration.
- Follow the framework's established conventions and idiomatic coding practices.
- Do not override default behavior unless there is a concrete functional, architectural, security, or contractual requirement.
- Avoid unnecessary decorators, wrappers, abstractions, and configuration.
- Keep controllers minimal and delegate application operations to services.
- Use standard framework exception handling and HTTP response behavior unless the API contract requires otherwise.
- Do not introduce custom response envelopes, such as `{ success: true }`, unless they provide meaningful information or are part of an explicitly approved contract.
- Prefer clear type inference when the return type is obvious, while explicitly defining types at public boundaries when necessary.
- Before overriding framework defaults, explain the reason and the benefits of doing so.
- Apply Convention over Configuration, KISS, and YAGNI consistently.

### Swagger / OpenAPI Conventions

- Keep Swagger documentation minimal, consistent, and focused on API usability.
- Use `@ApiTags` to group controllers.
- Use `@ApiOperation` to provide a concise description of each endpoint.
- Use `@ApiProperty` and `@ApiPropertyOptional` to document request DTO fields.
- Document request examples and field constraints when useful.
- Rely on NestJS and Swagger default response documentation.
- Do not add explicit response decorators such as `@ApiCreatedResponse`, `@ApiOkResponse`, or `@ApiBadRequestResponse` unless required by an explicitly approved API contract.
- Keep API documentation separate from validation and business logic.
- Avoid custom Swagger decorators and unnecessary documentation abstractions.
- Apply these conventions consistently across all NestJS services exposing HTTP APIs.

## Diagnosis Engine

For work under `services/diagnosis/`:

1. Read `docs/architecture/diagnosis/README.md` (relative to the repository root) before implementation.
2. Read the architecture documents relevant to the task.
3. Treat those documents as architectural constraints.
4. Prefer the simplest implementation that satisfies the current requirement; follow YAGNI.
5. Do not introduce new Diagnosis domain concepts, contracts, persistence models, source schemas, or abstractions unless required by the task and compatible with the accepted architecture.
6. Jira/task requirements may refine implementation scope but should not silently override accepted architecture.
7. If existing code or a task conflicts with the architecture, report the conflict before changing the architecture.
8. Keep Diagnosis domain contracts independent from agent-runtime-specific types unless the accepted architecture explicitly changes that boundary.
