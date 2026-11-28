import { Module } from '@nestjs/common';
import { TASK_QUEUE } from './application/task-queue.port.js';
import { PgTaskQueue } from './infrastructure/pg-task-queue.js';
import { TaskWorker } from './infrastructure/task-worker.js';
import { TasksController } from './presentation/tasks.controller.js';

@Module({
  providers: [{ provide: TASK_QUEUE, useClass: PgTaskQueue }, TaskWorker],
  controllers: [TasksController],
  exports: [TASK_QUEUE, TaskWorker],
})
export class QueueModule {}
