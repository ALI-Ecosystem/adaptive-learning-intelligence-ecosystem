import { ConfigService } from '@nestjs/config';
import type { NeogmaModuleOptions } from '@neogma/nest';

export function createNeogmaOptions(
  configService: ConfigService,
): NeogmaModuleOptions {
  return {
    connection: {
      url: configService.getOrThrow<string>('NEO4J_URI'),
      username: configService.getOrThrow<string>('NEO4J_USERNAME'),
      password: configService.getOrThrow<string>('NEO4J_PASSWORD'),
      database: configService.getOrThrow<string>('NEO4J_DATABASE'),
    },
  };
}
