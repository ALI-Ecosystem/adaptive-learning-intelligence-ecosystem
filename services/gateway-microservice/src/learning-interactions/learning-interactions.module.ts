import { Module } from '@nestjs/common';
import { LearningInteractionsController } from './learning-interactions.controller';
import { LearningInteractionsService } from './learning-interactions.service';

@Module({
  controllers: [LearningInteractionsController],
  providers: [LearningInteractionsService],
})
export class LearningInteractionsModule {}
