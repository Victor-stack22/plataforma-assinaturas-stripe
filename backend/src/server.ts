import { buildApp } from './app';

const app = buildApp();
const port = Number(process.env.PORT) || 3333;

app.listen({ port, host: '0.0.0.0' }).then(() => {
  console.log(`🚀 Servidor Fastify rodando em http://localhost:${port}`);
});