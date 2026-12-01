import { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma';
import { stripe } from '../lib/stripe';

export async function checkoutRoutes(app: FastifyInstance) {
  // Rota protegida: exige que o usuário envie o Token JWT no header Authorization
  app.post('/checkout', async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.status(401).send({ message: 'Não autorizado. Faça login.' });
    }

    const userId = request.user.sub;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { subscription: true },
    });

    if (!user) {
      return reply.status(404).send({ message: 'Usuário não encontrado.' });
    }

    // a "?" é um Encadeamento Opcional para não quebrar o código caso o usuário não possua assinatura
    if (user.subscription?.status === 'active') {
      return reply.status(400).send({ message: 'Você já possui uma assinatura ativa.' });
    }

    let stripeCustomerId = user.stripeCustomerId;

    // Cria o cliente na Stripe caso ainda não exista
    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.name,
        metadata: { userId: user.id },
      });

      stripeCustomerId = customer.id;

      await prisma.user.update({
        where: { id: user.id },
        data: { stripeCustomerId },
      });
    }

    // Cria a sessão de pagamento na Stripe
    const session = await stripe.checkout.sessions.create({
      customer: stripeCustomerId,
      mode: 'subscription',
      line_items: [
        {
          price: process.env.STRIPE_PRICE_ID,
          quantity: 1,
        },
      ],
      success_url: `${process.env.FRONTEND_URL}/sucesso?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL}/planos`,
      metadata: {
        userId: user.id,
      },
    });

    return reply.send({ checkoutUrl: session.url });
  });
}
