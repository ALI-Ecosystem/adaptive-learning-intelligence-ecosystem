import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateLearningInteractionDto } from './dto/create-learning-interaction.dto';
import { LearningInteractionsService } from './learning-interactions.service';

@ApiTags('Learning Interactions')
@Controller('learning-interactions')
export class LearningInteractionsController {
  constructor(private readonly service: LearningInteractionsService) {}

  @Post()
  @ApiOperation({ summary: 'Receive a learning interaction' })
  create(@Body() interaction: CreateLearningInteractionDto) {
    return this.service.create(interaction);
  }
}
