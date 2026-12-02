# 🔥💧 Piauí Gás — App de pedidos de gás e água (versão 29)

| Página | Para quem |
|---|---|
| `index.html` | Cliente |
| `loja.html` | Atendente (PIN) |
| `limpar.html` | Força a atualização num celular que ficou com versão antiga |

Dados e preços ficam no **Google Planilhas + Apps Script** (`apps-script/Code.gs`, que **não** vai para o GitHub).

## 💧 Cartão fidelidade (só água)
- Toda água pedida é **paga** e vale **1 selo** quando o pedido é entregue.
- A cada **10 selos** o cliente ganha **1 água grátis**, que vai **a mais** (nunca desconta e nunca sai sozinha).
- **Pedido que completa o cartão:** o cliente escolhe receber **agora** (galão a mais) ou **na próxima compra**.
- **Água guardada:**
  - o app avisa na tela inicial e no pedido;
  - vai junto na próxima compra (gás ou água) e **não pode ser guardada de novo**;
  - **não acumula**: com água guardada pendente, a loja não guarda outra;
  - o app **orienta** o cliente sem galão a mais: pedir **1 água a menos** (ou só o gás no lugar do combo), com o botão **👉 Ajustar meu pedido**.
- No painel da loja, o `galao-loja.js` mostra em destaque a resposta do cliente sobre o galão vazio.
- Limite: **20 unidades** por pedido; até **2 águas** guardadas de uma vez (caso das 20 águas).

## 🔄 Como publicar uma atualização
1. `sw.js`: troque `VERSAO = "gas-agua-vXX"` e os `?v=XX` da lista.
2. `index.html` e `loja.html`: troque `?v=XX` nas linhas `<link>` e `<script>`.
3. `app.js` e `loja.js`: troque `VERSAO_SITE`.
4. Envie **todos os arquivos juntos** no mesmo upload (nunca um arquivo sozinho).
5. Espere o ✅ do github-pages e abra `limpar.html` nos aparelhos.
