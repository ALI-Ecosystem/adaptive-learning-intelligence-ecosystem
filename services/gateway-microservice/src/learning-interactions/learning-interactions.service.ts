import { Injectable } from '@nestjs/common';
import { CreateLearningInteractionDto } from './dto/create-learning-interaction.dto';

@Injectable()
export class LearningInteractionsService {
  create(_interaction: CreateLearningInteractionDto): void {
    // TODO: Forward the interaction for processing.
  }
}
