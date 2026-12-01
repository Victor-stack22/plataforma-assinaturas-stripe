import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import argon2 from 'argon2';
import { prisma } from '../lib/prisma';

export async function authRoutes(app: FastifyInstance) {
  // Rota de Cadastro
  app.post('/users', async (request, reply) => {
    const createUserSchema = z.object({
      name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(6),
    });

    const { name, email, password } = createUserSchema.parse(request.body);

    const userExists = await prisma.user.findUnique({ where: { email } });
    if (userExists) {
      return reply.status(409).send({ message: 'E-mail já cadastrado.' });
    }

    const passwordHash = await argon2.hash(password);

    const user = await prisma.user.create({
      data: { name, email, passwordHash },
      select: { id: true, name: true, email: true, createdAt: true },
    });

    return reply.status(201).send({ user });
  });

  // Rota de Login
  app.post('/sessions', async (request, reply) => {
    const loginSchema = z.object({
      email: z.string().email(),
      password: z.string(),
    });

    const { email, password } = loginSchema.parse(request.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return reply.status(401).send({ message: 'Credenciais inválidas.' });
    }

    const isPasswordValid = await argon2.verify(user.passwordHash, password);
    if (!isPasswordValid) {
      return reply.status(401).send({ message: 'Credenciais inválidas.' });
    }

    const token = app.jwt.sign(
      { name: user.name, email: user.email },
      { sub: user.id, expiresIn: '7d' }
    );

    return reply.send({ token });
  });

// Rota Protegida: Retorna os dados do usuário logado e o status da assinatura
app.get('/me', async (request, reply) => {
  try {
    await request.jwtVerify();
  } catch {
    return reply.status(401).send({ message: 'Não autorizado. Faça login.' });
  }

  const userId = request.user.sub;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      subscription: {
        select: {
          status: true,
          currentPeriodEnd: true,
          stripePriceId: true,
        },
      },
    },
});

if (!user) {
  return reply.status(404).send({ message: 'Usuário não encontrado.' });
}

return reply.send({ user });
});

}

  
