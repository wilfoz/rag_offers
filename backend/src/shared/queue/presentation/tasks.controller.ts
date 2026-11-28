import { Controller, Get, Inject, NotFoundException, Param } from '@nestjs/common';
import { TASK_QUEUE, type TaskQueue } from '../application/task-queue.port.js';

@Controller('tasks')
export class TasksController {
  constructor(@Inject(TASK_QUEUE) private readonly queue: TaskQueue) {}

  @Get(':id')
  async get(@Param('id') id: string) {
    const task = await this.queue.get(id);
    if (!task) throw new NotFoundException(`Tarefa ${id} não encontrada`);
    return task;
  }
}
