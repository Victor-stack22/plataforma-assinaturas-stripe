**QUERIA DESTACAR QUE ESSE PROJETO FOI FEITO USANDO IA, POIS SOU INICIANTE E QUERIA VER COMO SÃO FEITOS PROJETOS ELABORADOS NA PRÁTICA**

# 💳 Plataforma de Assinaturas SaaS (Full-Stack + Stripe Webhooks)

Sistema completo de gerenciamento de assinaturas recorrentes para uma plataforma de cursos online, construído com foco em **segurança criptográfica**, **idempotência em processamento assíncrono** e **consistência transacional** entre gateway de pagamento e banco de dados.

---

## 🏗️ Arquitetura e Tecnologias

O projeto está estruturado como um monorepo dividido entre `backend` e `frontend`, apoiado por infraestrutura conteinerizada:

### Back-end (`/backend`)
* **Runtime & Framework:** Node.js + TypeScript + **Fastify**
* **Banco de Dados & ORM:** **PostgreSQL 16** (via Docker Compose) + **Prisma ORM 6** com *migrations* versionadas
* **Autenticação & Segurança:** **Argon2** (hash de senhas resistente a ataques por GPU), **JWT** (`@fastify/jwt`) e **Zod** (validação estrita de payloads)
* **Pagamentos:** **Stripe SDK** (Checkout Sessions + Webhooks com `fastify-raw-body`)
* **Testes Automatizados:** **Vitest** com injeção de requisições em memória (`app.inject`)

### Front-end (`/frontend`)
* **Framework & Build:** **React 19** + TypeScript + **Vite**
* **Comunicação HTTP:** **Axios** com *interceptors* para injeção automática de `Bearer Token`
* **Roteamento & UI:** **React Router DOM** + **Lucide React**

---

## 🛡️ Decisões de Engenharia (Segurança & Confiabilidade)

1. **Validação Criptográfica de Webhooks (`rawBody` + HMAC):**
   * A rota `POST /webhooks/stripe` utiliza `fastify-raw-body` sob demanda (`global: false`) para preservar o corpo bruto da requisição, permitindo que `stripe.webhooks.constructEvent` valide a assinatura `stripe-signature` e bloqueie requisições forjadas.
2. **Idempotência Atômica (`$transaction` + `ProcessedEvent`):**
   * Provedores de pagamento operam sob entrega *at-least-once*. Para evitar ativações duplicadas em caso de retentativas (*retries*), cada `event.id` da Stripe é registrado na tabela `processed_events` (com restrição `@unique`) **dentro da mesma transação atômica (`prisma.$transaction`)** que atualiza a assinatura do usuário. Eventos repetidos disparam o erro `P2002` do Prisma, são ignorados de forma segura e retornam HTTP `200`.
3. **Fonte da Verdade:**
   * Ao receber `checkout.session.completed`, o servidor consulta `stripe.subscriptions.retrieve` para persistir o status real e o `current_period_end` oficial da assinatura, evitando dessincronização por eventos fora de ordem.

---

## 🧩 Desafios Enfrentados e Soluções Aplicadas

Durante o desenvolvimento e integração ponta a ponta, alguns problemas reais de ambiente e API foram diagnosticados e resolvidos:

| Desafio / Problema | Causa Raiz | Solução Implementada |
| :--- | :--- | :--- |
| **Falha na verificação de assinatura do Webhook (`HTTP 400`)** | O Fastify fazia o parse automático do payload para JSON antes da validação da Stripe, alterando bytes originais, além de o *file watcher* (`tsx watch`) não recarregar alterações no `.env` em memória. | Configuração do `fastify-raw-body` isolado apenas na rota de webhook e reinicialização controlada do servidor após atualizar o `STRIPE_WEBHOOK_SECRET`. |
| **Dessincronização entre Sandbox e Test Mode na Stripe CLI** | A conta Stripe possuía ambientes separados (*Sandbox* vs. *Modo de Teste clássico*), fazendo o `stripe listen` escutar uma conta diferente da chave `sk_test_...` usada no `.env`. | Uso explícito da flag `--api-key` e `--events` no `stripe listen` para vincular o túnel diretamente à conta correspondente. |
| **Compatibilidade de Tipagem no `@fastify/jwt` e SDK Stripe** | O TypeScript não reconhecia as propriedades customizadas do payload JWT (`request.user.sub`) e a nova API da Stripe depreciou `payment_method_types` explícito no Checkout. | Criação de arquivo de declaração de tipos (`fastify-jwt.d.ts`) estendendo a interface `FastifyJWT` e delegação dos métodos de pagamento ao painel da Stripe. |
| **Regras estritas de importação no React 19 + Vite** | O `verbatimModuleSyntax` do TypeScript exigia importação explícita de tipos (`import type`) e depreciava `FormEvent`. | Ajuste das tipagens de formulários para `type SyntheticEvent` no componente de autenticação. |

---

## 🚀 Como Executar o Projeto Localmente

### Pré-requisitos
* **Node.js** (v20+)
* **Docker** e **Docker Compose**
* **Stripe CLI** instalada e autenticada

### 1. Subir o Banco de Dados (PostgreSQL)
Na raiz do projeto:
```bash
docker compose up -d
```

### 2. Configurar e Rodar o Back-end
```bash
cd backend
npm install
cp .env.example .env
# Preencha STRIPE_SECRET_KEY, STRIPE_PRICE_ID e STRIPE_WEBHOOK_SECRET no .env

npx prisma migrate dev
npm run dev
```

### 3. Iniciar o Túnel de Webhooks (Stripe CLI)
Em um terminal separado:
```bash
stripe listen --events checkout.session.completed,customer.subscription.updated,customer.subscription.deleted --forward-to localhost:3333/webhooks/stripe
```
*(Copie o segredo `whsec_...` gerado no terminal para a variável `STRIPE_WEBHOOK_SECRET` no `backend/.env` e reinicie o servidor Fastify).*

### 4. Rodar o Front-end
Em outro terminal:
```bash
cd frontend
npm install
npm run dev
```
Acesse **`http://localhost:5173`** no navegador.

---

## 🧪 Testes Automatizados

O back-end conta com suíte de testes de integração escrita com **Vitest**, cobrindo:
1. Rejeição de webhooks com assinatura inválida (`HTTP 400`).
2. Ativação de assinatura após `checkout.session.completed` válido.
3. Garantia de idempotência ao receber o mesmo evento duplicado.
4. Revogação automática de acesso após `customer.subscription.deleted`.

Para executar os testes:
```bash
cd backend
npm test
```