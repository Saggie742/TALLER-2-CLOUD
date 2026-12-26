import { NestFactory } from '@nestjs/core';
import { UploadWorkerService } from './worker/upload-worker.service';
import { WorkerModule } from './worker/worker.module';

async function bootstrap(): Promise<void> {
  // Crea el contexto de Nest sin abrir un servidor HTTP.
  const app = await NestFactory.createApplicationContext(WorkerModule);
  const worker = app.get(UploadWorkerService);

  const stop = () => worker.stop();

  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  try {
    await worker.start();
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);

    await app.close();
  }
}

void bootstrap().catch((error: unknown) => {
  console.error(
    'No se pudo ejecutar el worker',
    error instanceof Error ? error.message : error,
  );

  process.exitCode = 1;
});