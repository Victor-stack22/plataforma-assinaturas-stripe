import { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { stripe } from '../lib/stripe';
import Stripe from 'stripe';

export async function webhookRoutes(app: FastifyInstance) {
  app.post(
    '/webhooks/stripe',
    {
      // Ativa o rawBody APENAS nesta rota (exigência da criptografia da Stripe)
      config: {
        rawBody: true,
      },
    },
    async (request, reply) => {
      const signature = request.headers['stripe-signature'];
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

      if (!signature || !webhookSecret || !request.rawBody) {
        return reply.status(400).send({ message: 'Assinatura ou corpo bruto ausente.' });
      }

      let event: Stripe.Event;

      // 1. Verifica se a requisição veio realmente da Stripe
      try {
        event = stripe.webhooks.constructEvent(
          request.rawBody,
          signature,
          webhookSecret
        );
      } catch (err) {
        app.log.error(err, 'Falha na verificação da assinatura do Webhook');
        return reply.status(400).send({ message: 'Assinatura do Webhook inválida.' });
      }

      // 2. Processa o evento dentro de uma TRANSAÇÃO ATÔMICA com IDEMPOTÊNCIA
      try {
        await prisma.$transaction(async (tx) => {
          // Tenta registrar o ID do evento. Se já existir, o PostgreSQL dispara o erro P2002
          await tx.processedEvent.create({
            data: {
              eventId: event.id,
              type: event.type,
            },
          });

          // Trata os principais eventos de assinatura
          switch (event.type) {
            case 'checkout.session.completed': {
              const session = event.data.object as Stripe.Checkout.Session;
              const userId = session.metadata?.userId;
              const stripeSubscriptionId = session.subscription as string;

              if (!userId || !stripeSubscriptionId) {
                throw new Error('Metadados userId ou subscription ausentes na sessão.');
              }

              // Busca os dados reais e atualizados da assinatura direto na Stripe
              const subscriptionData = await stripe.subscriptions.retrieve(
                stripeSubscriptionId
              );

              const item = subscriptionData.items.data[0];

              await tx.subscription.upsert({
                where: { userId },
                update: {
                  stripeSubscriptionId: subscriptionData.id,
                  stripePriceId: item.price.id,
                  status: subscriptionData.status,
                  currentPeriodEnd: new Date(item.current_period_end * 1000),
                },
                create: {
                  userId,
                  stripeSubscriptionId: subscriptionData.id,
                  stripePriceId: item.price.id,
                  status: subscriptionData.status,
                  currentPeriodEnd: new Date(item.current_period_end * 1000),
                },
              });
              break;
            }

            case 'customer.subscription.updated':
            case 'customer.subscription.deleted': {
              const subscription = event.data.object as Stripe.Subscription;
              const item = subscription.items.data[0];

              // Atualiza o status (ex: "active", "past_due", "canceled") se a assinatura existir no banco
              await tx.subscription.updateMany({
                where: { stripeSubscriptionId: subscription.id },
                data: {
                  status: subscription.status,
                  stripePriceId: item.price.id,
                  currentPeriodEnd: new Date(item.current_period_end * 1000),
                },
              });
              break;
            }

            default:
              app.log.info(`Evento não tratado ignorado: ${event.type}`);
          }
        });

        return reply.status(200).send({ received: true });
      } catch (error) {
        // Código P2002 no Prisma = Violação de restrição @unique (Evento duplicado!)
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          app.log.info(`Webhook duplicado ignorado com sucesso: ${event.id}`);
          return reply.status(200).send({ received: true, duplicate: true });
        }

        app.log.error(error, 'Erro ao processar webhook');
        // Devolvemos 500 para a Stripe saber que falhou e tentar reenviar depois
        return reply.status(500).send({ message: 'Erro interno ao processar evento.' });
      }
    }
  );
}