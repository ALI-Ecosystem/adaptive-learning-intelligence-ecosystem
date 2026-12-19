import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Server } from 'http';
import { AppModule } from '../src/app.module';
import { setupSwagger } from '../src/config/swagger.config';

describe('OpenAPI documentation', () => {
  let app: INestApplication;
  let server: Server;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(async () => {
    await app?.close();
    process.env.NODE_ENV = originalNodeEnv;
  });

  async function start(environment: string) {
    process.env.NODE_ENV = environment;
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    setupSwagger(app);
    await app.init();
    server = app.getHttpServer() as Server;
  }

  it('serves documentation matching validation and HTTP responses', async () => {
    await start('test');
    await request(server).get('/docs').expect(200);
    const result = await request(server).get('/docs-json').expect(200);
    const document = result.body as {
      info: { title: string; version: string };
      paths: Record<
        string,
        {
          post: {
            tags: string[];
            responses: Record<string, { content?: unknown }>;
          };
        }
      >;
      components: {
        schemas: {
          CreateLearningInteractionDto: {
            required: string[];
            properties: {
              source: { example: string };
              payload: { example: Record<string, unknown> };
            };
          };
        };
      };
    };
    expect(document.info).toMatchObject({
      title: 'Lumilo Gateway API',
      version: '1.0',
    });
    const operation = document.paths['/learning-interactions'].post;
    expect(operation.tags).toContain('Learning Interactions');
    expect(Object.keys(operation.responses)).toEqual(
      expect.arrayContaining(['201', '400']),
    );
    expect(operation.responses['201'].content).toBeUndefined();
    const schema = document.components.schemas.CreateLearningInteractionDto;
    expect(schema.required).toEqual(
      expect.arrayContaining(['source', 'payload']),
    );
    expect(schema.properties.source).toMatchObject({
      type: 'string',
      minLength: 1,
    });
    expect(schema.properties.payload).toMatchObject({
      type: 'object',
      additionalProperties: true,
    });
    const example = {
      source: schema.properties.source.example,
      payload: schema.properties.payload.example,
    };
    const response = await request(server)
      .post('/learning-interactions')
      .send(example)
      .expect(201);
    expect(response.text).toBe('');
    await request(server)
      .post('/learning-interactions')
      .send({ source: '', payload: [] })
      .expect(400);
    await request(server).post('/learning-interactions').send({}).expect(400);
    await request(server)
      .post('/learning-interactions')
      .send({ source: 'mcp', payload: { nested: { values: [1, true] } } })
      .expect(201);
  });

  it('does not expose Swagger in production', async () => {
    await start('production');
    await request(server).get('/docs').expect(404);
    await request(server).get('/docs-json').expect(404);
    await request(server).get('/docs-yaml').expect(404);
  });
});
