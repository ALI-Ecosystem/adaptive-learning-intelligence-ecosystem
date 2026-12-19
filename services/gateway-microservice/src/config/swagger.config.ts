import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupSwagger(app: INestApplication) {
  if (process.env.NODE_ENV === 'production') return;

  const config = new DocumentBuilder()
    .setTitle('Lumilo Gateway API')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('swagger', app, () =>
    SwaggerModule.createDocument(app, config),
  );
}
