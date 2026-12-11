# Estado do projecto — FUD HUB

Actualizado: 2026-12-11.

## Feito (implementado e testado)
- **Website público (PWA)**: homepage com carrossel de anúncios, hero, secções de hambúrgueres, batatas, combinações, promoções, contactos e horário; menu completo; página de produto com espaço de vídeo (MP4/WebM, autoplay sem som, ciclo, ampliar); carrinho (quantidades, remover, opções, observações); checkout entrega/levantamento; acompanhamento do pedido com notificações do navegador; botão WhatsApp permanente; instalável e com página offline.
- **Menu oficial** (secção 4) no seed, preços exactos em MT, sem bebidas; editável no painel.
- **Imagens**: logótipo SVG original (chapéu de cozinheiro, FUD branco/HUB vermelho, detalhes amarelos), ícones PWA, 9 imagens fotorrealistas distintas (uma por produto, com os ingredientes da receita) e hero, em WebP (37–94 KB), usadas como poster dos vídeos.
- **Encomendas**: preço/taxa/promoção/stock calculados na BD; idempotência; anti-abuso; estados Recebido → Confirmado → Em preparação → Pronto/Saiu para entrega → Concluído / Cancelado; WhatsApp iniciado/enviado/confirmado; mensagem completa para +258853806180.
- **Admin** (`/admin`, ADMIN_EMAILS + tabela `admins`): painel com KPIs e gráfico, encomendas com filtros, produtos/categorias/opções/vídeos, stock, fichas técnicas com custo e margem, finanças, relatórios PDF/Excel, clientes, promoções, anúncios + ecrã inteiro, entrega e loja, pagamentos, notificações, actividade.
- **Stock**: entradas (custo médio ponderado, despesa opcional), desperdício, perdas, consumo interno, ajustes; saída automática ao confirmar (nunca duas vezes), reversão no cancelamento antes da preparação, alertas de stock baixo/esgotado, bloqueio de pedidos sem ingredientes.
- **Finanças**: fórmulas obrigatórias; vendas realizadas vs pagas vs por receber; caixa só com pagamentos confirmados.
- **Pagamentos (2026-12-11, decisão do dono)**: modo manual por defeito — M-Pesa e e-Mola por transferência para 85 380 6180 (configurável) com referência indicada pelo cliente, + dinheiro na entrega/levantamento. Admin confirma/rejeita/regista manualmente com histórico (`payment_events`); caixa actualizado uma vez. Adaptador de API desligado.
- **Anúncios**: tabela + bucket, RLS (público vê só activos dentro das datas), carrossel leve para clientes (rotação, swipe, pontos), ecrã inteiro só no painel (Fullscreen API, wake-lock, horizontal, transições, ciclo, actualização a cada minuto, toque/Esc para sair, endereço directo `/admin/ecra`).
- **Segurança**: RLS em todas as tabelas, funções restritas, stock/caixa/pagamentos só via funções, histórico de actividades por triggers, cabeçalhos de segurança, sem segredos no repositório.
- **Documentação**: README (instalação, Supabase, Vercel), MANUAL, ARCHITECTURE, este STATUS.

## Resultados dos testes (2026-12-11)
| Verificação | Resultado |
|---|---|
| `npm run typecheck` | ✅ sem erros |
| `npm run lint` | ✅ 0 erros, 0 avisos |
| `npm test` (unitários) | ✅ 34/34 — inclui pagamento manual (número, referência, instruções, mensagem WhatsApp, validação, API desligada) — preços, promoções, arredondamento, fórmulas financeiras, períodos, stock (desconto/reversão/insuficiente), WhatsApp, anúncios, estados, pagamentos, exportação PDF/Excel |
| `npm run test:db` (migrações em Postgres local PGlite com stub de auth/storage) | ✅ 33/33 — inclui pagamento manual M-Pesa/e-Mola (referência obrigatória/única, pendente sem caixa, confirmar uma vez, rejeitar + reenvio pelo cliente, registo manual com nota, histórico só de leitura) — migrações aplicadas 2× (idempotência), seed sobre menu existente, RLS em todas as tabelas, NUMERIC, cliente não altera preços/stock/custos, admin não altera stock/caixa/pagamentos directamente, preço no servidor, idempotência, anti-abuso, levantamento, código promocional, WhatsApp, token de acompanhamento, stock automático/reversão/CMV, custo médio, caixa e pagamentos, storage, anúncios |
| `npm run build` | ✅ produção compilada |
| Arranque `next start` sem Supabase | ✅ páginas públicas 200, `/admin` redirecciona para login, API valida pedidos |

## Pendente / limitações conhecidas
- **Vídeos 3D reais** dos produtos e do hero ainda não existem: a estrutura está pronta (upload no painel), e até lá mostram-se as imagens sem afirmar que são vídeos.
- **Teste E2E num browser real** e verificação visual automática não foram corridos (o ambiente não tinha Chromium); recomenda-se testar no telemóvel após o deploy.
- **Teste contra um Supabase real** (Auth, Storage e Realtime reais) só depois de o projecto estar configurado.
- Contas de cliente com login (opcional): hoje os clientes são identificados pelo telefone e acompanham o pedido por ligação segura.
- Web Push com o site fechado (VAPID) não implementado: notificações funcionam com o painel/página aberta.
- “Rachel” foi interpretado como salsicha tipo *russian* grelhada nas imagens e descrições — editável no painel.

## Precisa de fornecedor externo / acção do proprietário
- Supabase: criar/ligar projecto, correr migrações + seed, criar utilizadores admin, configurar URLs de redirecção.
- Vercel: importar o repositório, variáveis de ambiente, deploy (não feito: sem autorização).
- M-Pesa (Vodacom) e e-Mola (Movitel): **não necessário** — o dono decidiu (2026-12-11) usar transferência manual para o próprio número. Integração por API fica desligada; só se for pedida no futuro.
- Conteúdo: zonas e taxas de entrega, endereço de levantamento, horário, stock inicial, custos e fichas técnicas, vídeos.
