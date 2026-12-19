import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { LearningInteractionsModule } from './learning-interactions/learning-interactions.module';

@Module({
  imports: [LearningInteractionsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
