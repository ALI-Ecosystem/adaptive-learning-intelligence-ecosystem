import { Module } from '@nestjs/common';

import { Neo4jModule } from '../database/neo4j/neo4j.module';
import { GraphController } from './graph.controller';
import { GraphService } from './graph.service';

@Module({
  imports: [Neo4jModule],
  controllers: [GraphController],
  providers: [GraphService],
})
export class GraphModule {}
