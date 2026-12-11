# Arquitectura — FUD HUB

## Visão geral
```
Browser (PWA, Next.js React) ──► Next.js (Vercel)
   │  páginas públicas (SSR)        ├─ /api/quote, /api/orders, /api/orders/track, /api/orders/whatsapp-sent
   │  painel /admin (cliente)       ├─ /api/admin/reports (PDF/Excel, só admin)
   │                                └─ middleware: sessão + ADMIN_EMAILS em /admin
   └──────────────► Supabase: Postgres (RLS + funções), Auth (email), Storage (media, ads, receipts), Realtime
```

## Pastas
- `src/app/(site)` — website público: `/`, `/menu`, `/produto/[slug]`, `/carrinho`, `/checkout`, `/pedido/[code]`.
- `src/app/admin` — login, callback, logout, ecrã de anúncios (`/admin/ecra`) e `(panel)` com os módulos.
- `src/app/api` — rotas de servidor (validação com zod; chamam funções da BD).
- `src/lib` — lógica partilhada e testada: `pricing`, `finance`, `finance-data`, `stock`, `whatsapp`, `ads`, `order-status`, `payments`, `report-export`, clientes Supabase.
- `src/components` — UI pública e `admin/` (gestor genérico CRUD, ecrã de anúncios, gráfico, notificações).
- `supabase/migrations` — esquema, funções, segurança, anúncios, realtime. `supabase/seed.sql` — menu oficial. `supabase/test-data` — dados de teste separados.
- `tests/unit` (vitest) e `tests/db` (PGlite + stub de auth/storage do Supabase).

## Base de dados (secção 17)
| Estrutura | Tabela |
|---|---|
| Administradores / Utilizadores / Clientes / Endereços | `admins`, `profiles`, `customers`, `addresses` |
| Categorias / Produtos | `categories`, `products` (vídeos MP4/WebM + poster) |
| Ingredientes / Inventário / Fornecedores | `ingredients`, `inventory`, `suppliers` |
| Receitas / Composição | `recipes`, `recipe_items` |
| Movimentos de stock | `stock_movements` (entrada, saida_venda, reversao_venda, desperdicio, perda, consumo_interno, ajuste) |
| Encomendas / Itens / Histórico de estados | `orders`, `order_items`, `order_status_history` |
| Pagamentos / Despesas / Receitas financeiras / Caixa | `payments`, `expenses`, `financial_incomes`, `cash_movements` |
| Zonas / Configurações / Promoções | `delivery_zones`, `settings`, `promotions` |
| Notificações / Histórico de actividades | `notifications`, `activity_log` |
| Anúncios | `ads` + bucket `ads` |

Dinheiro em `NUMERIC(12,2)`, custos em `NUMERIC(14,4)`, quantidades em `NUMERIC(14,3)`. No TypeScript os cálculos são feitos em cêntimos inteiros (`lib/money.ts`).

## Fluxo de encomenda
1. O carrinho vive no navegador apenas até ao envio.
2. `/api/quote` → `price_order(jsonb)`: preços, opções, promoções, taxa da zona e stock **calculados na BD**.
3. `/api/orders` → `create_order(jsonb)` (SECURITY DEFINER): valida, recalcula, aplica limite anti-abuso, grava cliente, encomenda, itens, pagamento pendente, histórico e notificação. A `idempotency_key` (UUID gerado no checkout) é única: repetir o pedido devolve a mesma encomenda.
4. O cliente recebe `code` + `tracking_token` secreto (`/pedido/FH-1234?t=…`); `get_order_tracking` só responde com o token.
5. WhatsApp: canal `whatsapp` → estado `iniciado`; o cliente abre o `wa.me/258853806180` com a mensagem gerada (`lib/whatsapp.ts`) e marca `enviado`; o admin confirma → `confirmado`.

## Stock
- `admin_set_order_status` valida a transição (`allowed_next_status`). Ao entrar em `confirmado`/`em_preparacao` chama `deduct_order_stock` (bloqueia a linha, verifica tudo antes, desconta uma única vez, grava movimentos e o CMV por item). Ao cancelar a partir de `recebido`/`confirmado` chama `revert_order_stock` (uma única vez).
- `admin_stock_movement` regista entradas (custo médio ponderado, despesa opcional), desperdício, perdas, consumo interno e ajustes. `check_low_stock` gera alertas.

## Finanças
Fórmulas em `lib/finance.ts` (testadas): receita = vendas válidas; CMV = soma dos custos consumidos; lucro bruto = receita − CMV; lucro líquido = lucro bruto − despesas; saldo de caixa = saldo inicial + entradas − saídas. Entradas de caixa só nascem de pagamentos confirmados (`admin_confirm_payment`), receitas registadas e, saídas, de despesas (triggers).

## Segurança
- RLS em todas as tabelas. Público: lê categorias/produtos activos, zonas activas, configurações públicas, promoções sem código e anúncios activos dentro das datas.
- Escrita só para `is_admin()` (tabela `admins` por `user_id` ou email do JWT). Inventário, movimentos, caixa, pagamentos e histórico: **nem o admin escreve directamente** — só pelas funções auditadas.
- `activity_log` alimentado por triggers em todas as tabelas de negócio; só leitura.
- `/admin` protegido no middleware (sessão + `ADMIN_EMAILS`) e de novo na BD. Execução de funções revogada a `public` e concedida só às necessárias.
- Ligações dos anúncios limitadas a `https://` ou caminhos internos (CHECK na BD + validação no cliente).
- Segredos apenas em variáveis de ambiente; `SUPABASE_SERVICE_ROLE_KEY` só no servidor.

## Pagamentos
Modo **manual** (por defeito, decisão do dono 2026-12-11). `lib/payments` (`manual.ts`) tem número/nome por defeito, normalização e validação da referência (igual à BD) e as instruções/linhas de WhatsApp.
- `create_order` aceita `payment_method` = `mpesa`/`emola` (se `payments_<m>_manual_enabled` ≠ false) com `payment_reference` obrigatória (4–40 `A-Z0-9.-/`, única entre pagamentos pendentes/confirmados do mesmo método) e `payment_sender` opcional. Cria `payments` pendente + `payment_events` + notificação.
- `admin_confirm_payment` (mesma assinatura) usa a referência do cliente se o admin não indicar outra, regista evento, marca pago e cria **uma** entrada de caixa (`on conflict (payment_id)`).
- `admin_reject_payment(payment_id, motivo)` → `rejeitado`, encomenda `falhado`, sem caixa. `submit_payment_reference(code, token, ref, sender)` deixa o cliente reenviar. `admin_register_payment(order, método, ref, nota)` regista pagamentos fora do site.
- `payment_events`: histórico só de leitura (RLS admin), escrito pelas funções.
- O adaptador de API (`api.initiate`) existe mas está desligado (`PAYMENTS_API_ENABLED` + credenciais); nunca marca pago.

## Media
Imagens WebP optimizadas em `public/products` (posters dos 9 produtos e hero). `ProductMedia` usa `<video autoplay muted loop playsInline>` quando o produto tem vídeo; senão mostra o poster com movimento suave (Ken Burns, desligado com `prefers-reduced-motion`). Não se afirma que existe vídeo quando não existe.

## PWA
`public/manifest.webmanifest`, ícones e `public/sw.js` (estáticos em cache, páginas network-first com página offline; API e admin nunca em cache).
