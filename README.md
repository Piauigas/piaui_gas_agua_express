# 🔥💧 Piauí Gás — App de pedidos de gás e água (versão 1 — produção)

| Página | Para quem |
|---|---|
| `index.html` | Cliente |
| `loja.html` | Atendente (PIN) |
| `limpar.html` | Força a atualização num celular que ficou com versão antiga |

Dados e preços ficam no **Google Planilhas + Apps Script** (`apps-script/Code.gs`, que **não** vai para o GitHub).

## 💳 Pagamento
- Formas: **PIX-CNPJ, DINHEIRO, DÉBITO, CRÉDITO** (definidas no `config.js`).
- **DINHEIRO:** o campo "Troco para quanto?" aparece piscando para chamar a atenção, mas o preenchimento é **opcional**.

## 💧 Cartão fidelidade (só água)
- Toda água pedida é **paga** e vale **1 selo** quando o pedido é entregue.
- A cada **10 selos** o cliente ganha **1 água grátis**, que vai **a mais** (nunca desconta e nunca sai sozinha).
- **Pedido que completa o cartão:** o cliente escolhe receber **agora** (galão a mais) ou **na próxima compra**.
- **Água guardada:**
  - o app avisa na tela inicial e no pedido;
  - vai junto na próxima compra (gás ou água) e **não pode ser guardada de novo**;
  - **não acumula**: com água guardada pendente, a loja não guarda outra;
  - o app **orienta** o cliente sem galão a mais: pedir **1 água a menos** (ou só o gás no lugar do combo), com o botão **👉 Ajustar meu pedido**.
- Limite: **20 unidades** por pedido; até **2 águas** guardadas de uma vez.

## 🔄 Como publicar uma atualização
1. `sw.js`: troque `VERSAO = "gas-agua-vX"` e os `?v=X` da lista.
2. `index.html` e `loja.html`: troque `?v=X` nas linhas `<link>` e `<script>`.
3. `app.js` e `loja.js`: troque `VERSAO_SITE = "X"` (é o número que aparece na tela).
4. **Não altere** `VERSAO_APP` no `app.js`: ele controla a migração dos dados do celular e, se mudar, zera o cartão guardado no aparelho.
5. Suba os arquivos no GitHub **sem apagar a pasta `icons`**.

Se um celular ficar preso na versão antiga, abra `limpar.html` nele (não apaga cadastro, histórico nem cartão).
