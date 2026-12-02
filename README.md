# 🔥💧 Piauí Gás — App de pedidos de gás e água (versão 26)

| Página | Para quem |
|---|---|
| `index.html` | Cliente |
| `loja.html` | Atendente (PIN) |
| `limpar.html` | Força a atualização num celular que ficou com versão antiga |

Dados e preços ficam no **Google Planilhas + Apps Script** (`Code.gs`, que **não** vai para o GitHub).

## 💧 Cartão fidelidade (só água)
- Cada água **paga e entregue** = 1 selo. Com **10 selos** o cliente ganha **1 água grátis**.
- A água grátis **nunca sai sozinha**: vai **junto no próximo pedido** (gás ou água), sem custo.
- Cliente sem galão: a loja pode **guardar** a água grátis (máx. 1, e só uma vez).
- **Água guardada no próximo pedido:** o cliente precisa responder no app se tem o galão vazio,
  e a atendente confirma o galão antes de aceitar o pedido.
- Limite: **22 unidades** por pedido.

## 🔄 Como publicar uma atualização
1. `sw.js`: troque `VERSAO = "gas-agua-vXX"` e os `?v=XX` da lista.
2. `index.html` e `loja.html`: troque `?v=XX` nas linhas `<script>`/`<link>`.
3. `app.js` e `loja.js`: troque `VERSAO_SITE`.
4. A versão aparece no rodapé do app e no topo do painel. Se um celular não atualizar, abra `.../limpar.html`.

## 🏪 Rotina da loja
❓ Perguntar galão (se a água guardada vai junto) → ✅ Confirmar → 🛵 Saiu → 📦 **Entregue** (marca os selos).
