# 🔥💧 Piauí Gás — App de pedidos de gás e água (versão 33)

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
  - o app **orienta** o cliente sem galão a mais: pedir **1 água a menos** (ou só o gás no lugar do combo),
    com o botão **👉 Ajustar meu pedido**.
- Limite: **20 unidades** por pedido; até **2 águas** guardadas de uma vez (caso das 20 águas).

## 🔄 Como publicar uma atualização
1. `sw.js`: troque `VERSAO = "gas-agua-vXX"` e os `?v=XX` da lista.
2. `index.html` e `loja.html`: troque `?v=XX` nas linhas `<script>`/`<link>`.
3. `app.js` e `loja.js`: troque `VERSAO_SITE`.
4. Se um celular não atualizar, abra `.../limpar.html`.


## Versão 33 - publicação segura
1. Faça backup da planilha e do Apps Script antes de substituir o backend.
2. Copie `Code.gs` para o projeto Apps Script (NÃO publique este arquivo no GitHub).
3. **Troque o PIN_LOJA = "0000" por um PIN privado** e publique uma **nova versão** da implantação Web App.
4. Mantenha a URL `/exec` atual em `config.js` se atualizou a mesma implantação.
5. Envie os arquivos do frontend ao GitHub Pages; mantenha os ícones originais na pasta `icons/`.
6. Teste dinheiro com troco, PIX, pedido, entrega, cancelamento e fidelidade antes de liberar clientes.

A versão 33 mostra textos em MAIÚSCULAS por CSS, preservando dados digitados.
Pedidos sem confirmação de registro não abrem WhatsApp automaticamente; permanecem na fila local para nova tentativa.
O backend restringe transições de status e valida pagamentos.
**Atenção:** os arquivos de ícones não foram fornecidos e devem ser mantidos do repositório atual.
