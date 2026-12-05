import { NeogmaModule } from '@neogma/nest';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { createNeogmaOptions } from './neo4j.config';

@Module({
  imports: [
    ConfigModule.forRoot({ cache: true }),
    NeogmaModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: createNeogmaOptions,
    }),
  ],
  exports: [NeogmaModule],
})
export class Neo4jModule {}
