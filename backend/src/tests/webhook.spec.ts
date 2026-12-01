import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { buildApp } from '../app';
import { prisma } from '../lib/prisma';
import { stripe } from '../lib/stripe';

describe('Fluxo de Assinaturas e Webhooks da Stripe (Idempotência)', () => {
  const app = buildApp();
  const testEmail = `teste_vitest_${Date.now()}@email.com`;
  let userId = '';

  beforeAll(async () => {
    await app.ready();

    // Cria um usuário limpo no banco para os testes
    const user = await prisma.user.create({
      data: {
        name: 'Usuário Teste Vitest',
        email: testEmail,
        passwordHash: 'hash_ficticio_para_teste',
        stripeCustomerId: 'cus_test_vitest_123',
      },
    });
    userId = user.id;
  });

  afterAll(async () => {
    // Limpa os dados criados durante o teste para manter o banco organizado
    await prisma.subscription.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
    await prisma.processedEvent.deleteMany({
      where: { eventId: { startsWith: 'evt_vitest_' } },
    });
    await app.close();
  });

  it('1. Deve rejeitar webhook com assinatura inválida (Segurança)', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/webhooks/stripe',
      headers: {
        'stripe-signature': 'assinatura_falsa_de_invasor',
        'content-type': 'application/json',
      },
      payload: JSON.stringify({ id: 'evt_vitest_invalido', type: 'checkout.session.completed' }),
    });

    expect(response.statusCode).toBe(400);
  });

  it('2. Deve ativar a assinatura quando o evento checkout.session.completed for válido', async () => {
    const eventId = `evt_vitest_completed_${Date.now()}`;
    const stripeSubId = `sub_vitest_${Date.now()}`;

    // Simula a resposta da API da Stripe ao buscar detalhes da assinatura
    vi.spyOn(stripe.subscriptions, 'retrieve').mockResolvedValueOnce({
      id: stripeSubId,
      status: 'active',
      items: {
        data: [
          {
            price: { id: 'price_test_123' },
            current_period_end: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
          },
        ],
      },
    } as any);

    const payload = JSON.stringify({
      id: eventId,
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata: { userId },
          subscription: stripeSubId,
        },
      },
    });

    // Gera uma assinatura criptográfica válida usando o segredo do .env
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/webhooks/stripe',
      headers: {
        'stripe-signature': signature,
        'content-type': 'application/json',
      },
      payload,
    });

    expect(response.statusCode).toBe(200);

    // Verifica no PostgreSQL se a assinatura realmente ficou ativa
    const subscription = await prisma.subscription.findUnique({ where: { userId } });
    expect(subscription).not.toBeNull();
    expect(subscription?.status).toBe('active');
  });

  it('3. Deve ignorar webhook duplicado sem quebrar ou duplicar registros (Idempotência)', async () => {
    const duplicateEventId = `evt_vitest_dup_${Date.now()}`;
    const stripeSubId = `sub_vitest_dup_${Date.now()}`;

    vi.spyOn(stripe.subscriptions, 'retrieve').mockResolvedValue({
      id: stripeSubId,
      status: 'active',
      items: {
        data: [
          {
            price: { id: 'price_test_123' },
            current_period_end: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
          },
        ],
      },
    } as any);

    const payload = JSON.stringify({
      id: duplicateEventId,
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata: { userId },
          subscription: stripeSubId,
        },
      },
    });

    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });

    // Primeiro envio
    const firstResponse = await app.inject({
      method: 'POST',
      url: '/webhooks/stripe',
      headers: { 'stripe-signature': signature, 'content-type': 'application/json' },
      payload,
    });
    expect(firstResponse.statusCode).toBe(200);

    // Segundo envio idêntico (simulando retry da Stripe)
    const secondResponse = await app.inject({
      method: 'POST',
      url: '/webhooks/stripe',
      headers: { 'stripe-signature': signature, 'content-type': 'application/json' },
      payload,
    });

    expect(secondResponse.statusCode).toBe(200);
    expect(secondResponse.json()).toEqual({ received: true, duplicate: true });
  });

  it('4. Deve revogar o acesso quando a assinatura for cancelada (customer.subscription.deleted)', async () => {
    const currentSub = await prisma.subscription.findUnique({ where: { userId } });
    const cancelEventId = `evt_vitest_cancel_${Date.now()}`;

    const payload = JSON.stringify({
      id: cancelEventId,
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: currentSub!.stripeSubscriptionId,
          status: 'canceled',
          items: {
            data: [
              {
                price: { id: 'price_test_123' },
                current_period_end: Math.floor(Date.now() / 1000),
              },
            ],
          },
        },
      },
    });

    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });

    const response = await app.inject({
      method: 'POST',
      url: '/webhooks/stripe',
      headers: { 'stripe-signature': signature, 'content-type': 'application/json' },
      payload,
    });

    expect(response.statusCode).toBe(200);

    const updatedSub = await prisma.subscription.findUnique({ where: { userId } });
    expect(updatedSub?.status).toBe('canceled');
  });
});