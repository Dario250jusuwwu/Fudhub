# FUD HUB

**Pedidos rápidos. Comida deliciosa. Entrega fácil.**

Plataforma completa de fast-food para Moçambique (MT): website público (PWA), encomendas com entrega ou levantamento, WhatsApp oficial (+258 85 380 6180), painel administrativo, stock com fichas técnicas e saída automática, finanças, relatórios PDF/Excel, pagamentos, clientes, promoções, notificações e anúncios (incluindo ecrã inteiro para a loja).

- Stack: Next.js 15 (App Router) + TypeScript + Tailwind · Supabase (Postgres + Auth + Storage) · Vercel
- Documentação: [Manual do proprietário](docs/MANUAL.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Estado do projecto](docs/STATUS.md)

---

## 1. Instalação local

Requisitos: Node.js 20+ e npm.

```bash
git clone https://github.com/Dario250jusuwwu/Fudhub.git
cd Fudhub
npm install
cp .env.example .env.local     # preencher com os dados do Supabase (passo 2)
npm run dev                    # http://localhost:3000
```

Comandos úteis:

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` / `npm start` | compilação e servidor de produção |
| `npm run typecheck` | verificação de tipos TypeScript |
| `npm run lint` | ESLint |
| `npm test` | testes unitários (preços, finanças, stock, WhatsApp, anúncios, exportação) |
| `npm run test:db` | aplica as migrações a um Postgres local (PGlite) e testa RLS/permissões, encomendas, stock, caixa e anúncios |
| `npm run images -- <pasta>` | converte imagens PNG/JPG para WebP optimizado em `public/products` |

## 2. Configurar o Supabase

1. Crie um projecto em <https://supabase.com> (ou use o que já existe).
2. **Aplicar a base de dados** — escolha uma opção:
   - **SQL Editor** (mais simples): abra *SQL Editor* e execute, **por esta ordem**, o conteúdo de:
     1. `supabase/migrations/20261211000001_core_schema.sql`
     2. `supabase/migrations/20261211000002_functions.sql`
     3. `supabase/migrations/20261211000003_security_rls.sql`
     4. `supabase/migrations/20261211000004_ads.sql`
     5. `supabase/migrations/20261211000005_realtime.sql`
     6. `supabase/migrations/20261211000006_manual_mobile_money.sql` (pagamentos manuais M-Pesa / e-Mola)
     6. `supabase/seed.sql` (menu oficial, administradores e configurações vazias)
   - **Supabase CLI**: `npx supabase init` (se ainda não existir `supabase/config.toml`), `npx supabase link --project-ref <ref>`, `npx supabase db push`, e depois corra `supabase/seed.sql` no SQL Editor.
3. **Projecto já existente com o menu carregado?** As migrações são idempotentes (`IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `ON CONFLICT`): completam as tabelas existentes sem apagar dados. O seed liga produtos e categorias já existentes pelo nome e **não altera preços** já editados. Pode correr tudo mais de uma vez. Se uma tabela antiga tiver uma coluna com o mesmo nome mas outro tipo, o erro indica qual — ajuste essa coluna antes.
4. **Autenticação**: *Authentication → Providers → Email* activo. Em *Authentication → Users* crie (ou convide) os utilizadores administradores com os emails de `ADMIN_EMAILS`. Em *URL Configuration* defina o *Site URL* (o domínio da Vercel) e acrescente `https://SEU-DOMINIO/admin/auth/callback` aos *Redirect URLs*.
5. **Storage**: as migrações criam os buckets `media` (público: imagens/vídeos dos produtos), `ads` (público: anúncios) e `receipts` (privado: comprovativos). Só administradores podem carregar ficheiros.
6. **Chaves**: *Project Settings → API* → copie `Project URL`, `anon public` e `service_role` para as variáveis de ambiente.

> Dados de teste ficam separados: `supabase/test-data/test_data.sql` (marca tudo com `is_test`/“TESTE”) e `supabase/test-data/clear_test_data.sql` para os apagar. **Não** os corra em produção.

## 3. Variáveis de ambiente

Ver `.env.example`. Obrigatórias: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ADMIN_EMAILS`, `NEXT_PUBLIC_SITE_URL`. Recomendada: `SUPABASE_SERVICE_ROLE_KEY` (só servidor; sincroniza `ADMIN_EMAILS` com a tabela `admins`). M-Pesa/e-Mola: o modo por defeito é **manual** (o cliente transfere para o número da loja, 85 380 6180, e escreve a referência; o admin confirma). As variáveis `MPESA_*` / `EMOLA_*` e `PAYMENTS_API_ENABLED` ficam vazias — o adaptador de API está desligado. **Nunca** coloque segredos no Git.

## 4. Publicar na Vercel (passo a passo)

1. Entre em <https://vercel.com> com a conta GitHub e clique **Add New → Project**.
2. Importe o repositório `Dario250jusuwwu/Fudhub`. Framework: **Next.js** (detectado automaticamente). Não mude os comandos.
3. Em **Environment Variables** adicione todas as variáveis da secção 3 (Production e Preview).
4. Clique **Deploy**. No fim recebe um endereço `https://….vercel.app`.
5. Volte ao Supabase → *Authentication → URL Configuration* e coloque esse endereço como *Site URL* e `…/admin/auth/callback` nos *Redirect URLs*. Actualize `NEXT_PUBLIC_SITE_URL` na Vercel e faça *Redeploy*.
6. (Opcional) *Settings → Domains* para ligar um domínio próprio.
7. Abra `/admin`, entre com o email de administrador e configure: zonas de entrega, endereço de levantamento, horário, stock inicial e fichas técnicas (ver Manual).

## 5. Segurança (resumo)

RLS em todas as tabelas; o cliente só lê o catálogo público e cria encomendas pela função `create_order`, que recalcula preços, taxas, promoções e stock no servidor e usa chave de idempotência. Stock, caixa e pagamentos só mudam por funções auditadas. Histórico de actividades só de leitura. Detalhes em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Backups**: o Supabase faz backups diários automáticos nos planos pagos; no plano gratuito exporte regularmente com `npx supabase db dump -f backup.sql` (ou *Database → Backups*).

## Pagamentos (modo manual)

- **Métodos no checkout**: M-Pesa (manual), e-Mola (manual) e dinheiro na entrega/levantamento.
- **M-Pesa / e-Mola**: o cliente vê as instruções em português, envia o total exacto em MT para **85 380 6180 (FUD HUB)** e escreve a referência/ID da transacção (e, opcional, o número que enviou). O pedido fica com **pagamento pendente**. A mensagem do WhatsApp inclui o número, o total e a referência.
- **Admin → Pagamentos**: lista de pagamentos pendentes com referência, valor, método e número de envio; botões **Confirmar** / **Rejeitar** (funções auditadas `admin_confirm_payment` / `admin_reject_payment`; o caixa só é actualizado uma vez) e histórico de estados (`payment_events`). **Registar pagamento manualmente** para qualquer pedido (dinheiro, WhatsApp) via `admin_register_payment`.
- Se o admin rejeitar, o cliente pode indicar outra referência na página do pedido (`submit_payment_reference`).
- O número e o nome são editáveis no painel (`payments_mobile_number`, por defeito `853806180`; `payments_mobile_name`, por defeito `FUD HUB`).
- Não há integração de API: nada é marcado como pago sem confirmação do admin.
