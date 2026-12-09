/* =====================================================================
 *  RESPOSTA DO GALÃO (painel da loja) — arquivo adicional
 *  Mostra em destaque no card a resposta do cliente sobre o galão
 *  vazio para a água grátis. NÃO altera nenhuma outra lógica do painel.
 *  Carregar DEPOIS do loja.js:  <script src="galao-loja.js?v=32"></script>
 * ===================================================================== */
(() => {
  "use strict";
  const lista = document.querySelector("#lista");
  if (!lista) return;

  const css = document.createElement("style");
  css.textContent = `.galao-resp{display:block;border-radius:10px;padding:9px;margin:8px 0 2px;text-align:center;font-weight:800;font-size:.95rem}
    .galao-resp.sim{background:#e9f9ef;color:#137a3c;border:2px solid #1fa855}
    .galao-resp.nao{background:#fde8e8;color:#a61b1b;border:2px solid #d93025}
    .galao-resp.guarda{background:#fff1e6;color:#9a4a00;border:2px solid #ff7a00}
    .galao-resp.sem{background:#eef2f8;color:#3a4256;border:2px dashed #9aa1b1}`;
  document.head.appendChild(css);

  const ATIVO = /\b(Novo|Confirmado|Saiu para entrega)\b/;

  function marcar() {
    lista.querySelectorAll(".ped").forEach((card) => {
      if (card.querySelector(".galao-resp")) return;
      const txt = card.textContent;
      const temGratis = /grátis/i.test(txt) && !/AINDA NÃO ENTREGUE/.test(txt);
      let cls = "", msg = "";
      if (/Cliente TEM galão para a água grátis|Cliente confirmou ter/i.test(txt)) {
        cls = "sim"; msg = "✅ Cliente respondeu: TEM o galão vazio para a água grátis";
      } else if (/Cliente NÃO tem galão/i.test(txt)) {
        cls = "nao"; msg = "❌ Cliente respondeu: NÃO tem o galão vazio — combine antes de confirmar";
      } else if (/Cliente sem galão extra|p\/ próxima compra/i.test(txt)) {
        cls = "guarda"; msg = "📦 Cliente respondeu: NÃO tem galão extra — água grátis fica guardada para a próxima compra";
      } else if (temGratis && ATIVO.test((card.querySelector(".badge") || {}).textContent || "")) {
        cls = "sem"; msg = "❔ Cliente não respondeu sobre o galão da água grátis";
      }
      if (!cls) return;
      const tag = document.createElement("span");
      tag.className = "galao-resp " + cls;
      tag.textContent = msg;
      const prod = card.querySelector(".prod");
      (prod || card.firstElementChild).after(tag);
    });
  }
  new MutationObserver(marcar).observe(lista, { childList: true, subtree: true });
  marcar();
})();
