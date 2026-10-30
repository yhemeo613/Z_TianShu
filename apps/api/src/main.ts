import 'reflect-metadata'

import { NestFactory } from '@nestjs/core'
import { FastifyAdapter } from '@nestjs/platform-fastify'

import { AppModule } from './app.module'
import { configureApp } from './app.setup'
import { configuration } from './config/configuration'

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, new FastifyAdapter(), {
    logger: ['log', 'warn', 'error'],
  })
  configureApp(app)
  await app.listen(configuration.port, '0.0.0.0')
}

void bootstrap()
