import { Injectable, Logger } from '@nestjs/common';
import { CreateLearningInteractionDto } from './dto/create-learning-interaction.dto';

@Injectable()
export class LearningInteractionsService {
  private readonly logger = new Logger(LearningInteractionsService.name);

  create(interaction: CreateLearningInteractionDto): void {
    this.logger.log(`Received learning interaction from ${interaction.source}`);
  }
}
