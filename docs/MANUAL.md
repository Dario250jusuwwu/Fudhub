# Manual do proprietário — FUD HUB

Este manual explica como gerir a FUD HUB no dia-a-dia. Tudo se faz em **`/admin`** (ex.: `https://seu-site.vercel.app/admin`).

## 1. Entrar
1. Abra `/admin`. Escreva o email de administrador e a palavra-passe, ou peça **“Receber ligação por email”**.
2. Só os emails definidos em `ADMIN_EMAILS` entram. Para sair, carregue em **Sair**.
3. Carregue em **Activar alertas** para receber notificações no navegador (novas encomendas, stock baixo).

## 2. Primeira configuração (obrigatória)
Nada é inventado pelo sistema: enquanto não configurar, o site mostra “a definir”.
1. **Entrega e loja** → *Zonas de entrega*: crie cada zona com taxa (MT) e tempo estimado. Sem zonas, os clientes só podem levantar.
2. **Entrega e loja** → *Loja*: endereço e instruções de levantamento (necessário para aceitar levantamentos), horário, telefone, “Loja aberta a pedidos”.
3. **Stock** → registe a **entrada** inicial de cada ingrediente (quantidade e custo por unidade).
4. **Fichas técnicas** → para cada produto, indique os ingredientes por unidade (ex.: Hambúrguer simples = 1 pão + 1 carne + 1 embalagem). A partir daí o sistema sabe o custo, a margem e quantas unidades consegue fazer.
5. **Finanças** → *Saldo inicial de caixa* (valor e data).

## 3. Encomendas
- **Encomendas** mostra os pedidos em curso (actualiza sozinho a cada 20 s). Filtre por data, modalidade, estado ou pesquise por código/nome/telefone.
- Abra um pedido para ver produtos, observações e dados de entrega. Use os botões para avançar:
  Recebido → Confirmado → Em preparação → Pronto / Saiu para entrega → Concluído.
- **Ao confirmar**, o stock é descontado automaticamente (uma única vez). Se cancelar **antes de “Em preparação”**, o stock volta. Depois da preparação, cancelar não devolve ingredientes.
- **Pedidos por WhatsApp**: aparecem como “WhatsApp iniciado” (o cliente abriu o WhatsApp) ou “enviado” (o cliente disse que enviou). Só ficam **confirmados** quando os confirmar no painel.
- **Confirmar pagamento recebido**: só depois de receber o dinheiro. Isto lança a entrada no caixa. Pedidos não pagos ficam em “por receber”.
- O telefone do cliente abre uma conversa WhatsApp para falar com ele.

## 4. Produtos e vídeos
- **Produtos**: altere nome, preço, descrição, ingredientes, opções de personalização (ex.: “Extra queijo +20 MT”), disponibilidade e ordem. Pode criar e apagar produtos e categorias.
- **Imagem e vídeos**: em cada produto carregue a imagem (poster) e os vídeos MP4/WebM próprios desse produto. Os vídeos tocam sozinhos, sem som, em ciclo, e podem ser ampliados na página do produto. Enquanto não houver vídeo, aparece a imagem.
- O vídeo principal da página inicial carrega-se em **Entrega e loja**.

## 5. Stock
- **Registar movimento**: Entrada (compra — pode criar a despesa automaticamente), Desperdício, Perda, Consumo interno, Ajuste (quantidade contada).
- O custo por unidade é actualizado pela média ponderada das compras.
- A tabela mostra o estado de cada ingrediente: OK, **Repor** (abaixo do mínimo) ou **Esgotado**. Produtos sem ingredientes suficientes ficam indisponíveis para os clientes automaticamente.
- Todo o histórico fica guardado e não pode ser apagado.

## 6. Finanças e relatórios
- **Despesas**: descrição, categoria, valor, data, método, comprovativo (foto/PDF) e observações. Cada despesa sai do caixa.
- **Outras receitas**: entradas que não são vendas.
- Fórmulas: Lucro bruto = Vendas − Custo dos produtos vendidos; Lucro líquido = Lucro bruto − Despesas; Saldo de caixa = Saldo inicial + Entradas − Saídas.
- **Relatórios**: diário, semanal, mensal, anual ou personalizado; por produto e por categoria; desperdício. Botões **Exportar PDF** e **Exportar Excel**.

## 7. Clientes, promoções e pagamentos
- **Clientes**: registados automaticamente ao encomendar (por telefone). Veja histórico, frequência e clientes recorrentes (⭐ 3+ pedidos). Endereços guardados em *Endereços autorizados*.
- **Promoções**: desconto %, desconto fixo, combo a preço fixo, oferta especial; com datas, limite de usos, subtotal mínimo e código opcional (sem código = automática).
- **Pagamentos**: o cliente escolhe M-Pesa, e-Mola ou dinheiro na entrega/levantamento. Para M-Pesa/e-Mola ele transfere o total para o seu número **85 380 6180 (FUD HUB)** e escreve a referência da transacção; o pedido fica com **pagamento pendente**.
  - Em **Pagamentos → Pendente** vê a referência, o valor, o método e o número que enviou. Abra o seu M-Pesa/e-Mola, procure a transferência com essa referência e esse valor, e carregue em **Confirmar** (entra no caixa uma só vez) ou **Rejeitar** com o motivo (o cliente vê-o e pode enviar outra referência).
  - **Histórico** mostra todas as mudanças de estado do pagamento.
  - **Registar pagamento manualmente**: para um pedido pago em dinheiro ou combinado pelo WhatsApp, escreva o código (FH-…), o método, a referência (obrigatória para M-Pesa/e-Mola) e uma nota.
  - Pode mudar o número e o nome mostrados ao cliente, ou esconder M-Pesa/e-Mola do checkout, no topo da página Pagamentos.

## 8. Anúncios
- **Anúncios** → *+ Adicionar*: imagem ou vídeo (ideal horizontal 16:9), título, ligação (produto, promoção ou URL), ordem, duração no ecrã, início/fim e activo.
- Os anúncios activos aparecem num **carrossel no topo da página inicial** para os clientes.
- **▶ Modo ecrã inteiro** (só no painel): os anúncios rodam em ecrã inteiro, em ciclo, com transições suaves; o ecrã não se apaga (quando o aparelho permite) e a lista actualiza-se sozinha a cada minuto. **Toque no ecrã ou prima Esc para sair.** Para uma TV/tablet na loja, guarde o endereço `/admin/ecra` como favorito.

## 9. Notificações e actividade
- **Notificações**: novas encomendas, mudanças de estado, stock baixo e esgotado.
- **Actividade**: quem alterou o quê e quando (preços, produtos, pagamentos, etc.). Só leitura.

## 10. Dados de teste
Para treinar sem misturar com os dados reais, use `supabase/test-data/test_data.sql` e depois `clear_test_data.sql`. Os relatórios ignoram dados de teste.
