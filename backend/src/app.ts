import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import rawBody from 'fastify-raw-body';
import { ZodError } from 'zod';
import { authRoutes } from './routes/auth';
import { checkoutRoutes } from './routes/checkout';
import { webhookRoutes } from './routes/webhooks';

export function buildApp() {
  const app = Fastify();

  app.register(cors, { origin: true });
  app.register(jwt, {
    secret: process.env.JWT_SECRET || 'fallback-secret',
  });

  app.register(rawBody, {
    field: 'rawBody',
    global: false,
    encoding: 'utf8',
    runFirst: true,
  });

  app.setErrorHandler((error, _, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        message: 'Erro de validação nos dados enviados.',
        issues: error.format(),
      });
    }

    return reply.status(500).send({ message: 'Erro interno do servidor.' });
  });

  app.register(authRoutes);
  app.register(checkoutRoutes);
  app.register(webhookRoutes);

  return app;
}