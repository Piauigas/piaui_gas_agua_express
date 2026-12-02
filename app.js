(() => {
  "use strict";
  const L = window.LOJA;
  const $ = (s) => document.querySelector(s);
  const K = { cli: "ga_cliente", hist: "ga_historico", fid: "ga_fidelidade", fila: "ga_fila", ver: "ga_versao",
    msgs: "ga_mensagens", avisos: "ga_avisos", cat: "ga_catalogo" };
  const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const dia = (t) => t ? new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "";
  const temApi = () => !!L.apiUrl && !/COLE_AQUI/.test(L.apiUrl);
  const PENDENTE = ["Novo", "Confirmado", "Saiu para entrega"];
  const ROTULO = { "Novo": "Aguardando confirmação", "Confirmado": "Confirmado pela loja ✅", "Saiu para entrega": "Saiu para entrega 🛵" };
  const VERSAO_APP = 17;
  const VERSAO_SITE = "26";

  // ---------- Estilos e elementos extras (água grátis / galão) ----------
  const css = document.createElement("style");
  css.textContent = `.banner-gratis{margin-top:14px;background:linear-gradient(135deg,#1fa855,#46c779);color:#fff;border-radius:16px;padding:14px;box-shadow:0 6px 16px rgba(31,168,85,.3)}
    .banner-gratis.guardada{background:linear-gradient(135deg,#ff7a00,#ffa53d);box-shadow:0 6px 16px rgba(255,122,0,.3)}
    .banner-gratis b{font-size:1.05rem}.banner-gratis p{margin:6px 0 0;font-size:.9rem;line-height:1.4}
    .galoes-info{background:#e8f1ff;color:#0b5ed7;border-radius:12px;padding:9px;text-align:center;font-size:.88rem;font-weight:600;margin:0 0 10px}
    .galoes-info.alerta{background:#fff1e6;color:#9a4a00}
    .pergunta-galao{margin-top:10px;padding-top:10px;border-top:1px dashed #ffb070;color:#7a3e00}
    .opcoes{display:flex;gap:8px;margin-top:8px}
    .opcoes button{flex:1;border:2px solid #ff7a00;background:#fff;color:#9a4a00;border-radius:10px;padding:11px 6px;font-weight:800;font-size:.95rem}
    .opcoes button.on{background:#1fa855;border-color:#1fa855;color:#fff}
    .opcoes button.on.nao{background:#d93025;border-color:#d93025}
    .aviso-nao{margin-top:8px;color:#a61b1b;font-weight:700}
    .versao-site{text-align:center;color:#9aa1b1;font-size:.75rem;margin:14px 0 4px}`;
  document.head.appendChild(css);
  const bannerGratis = document.createElement("div");
  bannerGratis.id = "bannerGratis"; bannerGratis.className = "banner-gratis hidden";
  $("#resumoEndereco").after(bannerGratis);
  const shGaloes = document.createElement("div");
  shGaloes.id = "shGaloes"; shGaloes.className = "galoes-info hidden";
  $("#shSelos").after(shGaloes);
  { const v = document.createElement("p"); v.className = "versao-site"; v.textContent = "Versão " + VERSAO_SITE; $("#telaHome").appendChild(v); }

  let cliente = ler(K.cli, null);
  let geo = cliente?.geo || null;
  let atual = { produto: null, qtd: 1, pag: null, galao: null };
  let enviando = false;

  function telNorm(t) {
    let d = String(t || "").replace(/\D/g, "");
    if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
    return d;
  }

  // ---------- API (Google Apps Script) ----------
  function comTimeout(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
  }
  async function apiGet(params, ms = 12000) {
    const u = new URL(L.apiUrl);
    Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
    const r = await comTimeout(fetch(u.toString()), ms);
    return r.json();
  }
  async function apiPost(body, ms = 15000) {
    const r = await comTimeout(fetch(L.apiUrl, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body)
    }), ms);
    return r.json();
  }
  const dadosParaApi = (c) => ({
    telefone: c.telefone, nome: c.nome, cep: c.cep, rua: c.rua, numero: c.numero, complemento: c.complemento,
    bairro: c.bairro, referencia: c.referencia, pagamento: c.pagamento, lat: c.geo?.lat || "", lng: c.geo?.lng || ""
  });

  // ---------- Catálogo: preços OFICIAIS vêm da planilha ----------
  let precoAguaOficial = null;
  let catalogoCarregado = false;
  let ultimoCatalogo = 0;

  function aplicarCatalogo(cat) {
    if (!cat || !cat.produtos) return false;
    let mudou = false;
    L.produtos.forEach((p) => {
      const o = cat.produtos[p.id];
      if (!o) { if (!p.oculto) mudou = true; p.oculto = true; return; }
      if (p.preco !== Number(o.preco) || p.aguas !== Number(o.aguas) || p.oculto) mudou = true;
      p.preco = Number(o.preco); p.aguas = Number(o.aguas); p.oculto = false;
    });
    if (cat.meta) L.fidelidade.meta = Number(cat.meta);
    if (cat.qtdMax) L.qtdMax = Number(cat.qtdMax);
    if (cat.precoAgua) precoAguaOficial = Number(cat.precoAgua);
    return mudou;
  }

  async function carregarCatalogo(forcar) {
    if (!temApi()) return false;
    if (!forcar && catalogoCarregado && Date.now() - ultimoCatalogo < 5 * 60 * 1000) return true;
    try {
      const r = await apiGet({ acao: "catalogo" }, 8000);
      if (!r.ok || !r.produtos) return false;
      gravar(K.cat, r);
      const mudou = aplicarCatalogo(r);
      catalogoCarregado = true; ultimoCatalogo = Date.now();
      if (mudou) {
        if (naHome()) renderHome();
        if ($("#sheet").classList.contains("aberto")) atualizarSheet();
      }
      return true;
    } catch { return false; }
  }

  aplicarCatalogo(ler(K.cat, null));

  // ---------- Cabeçalho ----------
  $("#lojaNome").textContent = L.nome;
  $("#lojaSlogan").textContent = L.slogan;
  document.title = L.nome;
  $("#infoEntrega").textContent = "🛵 Entrega em " + L.tempoEntrega;
  $("#linkLigar").href = "tel:" + L.telefone.replace(/\D/g, "");
  if (!temApi()) $("#btnJaSou").classList.add("hidden");

  // ---------- Horário ----------
  function aberto() {
    const d = new Date(), h = L.horario[d.getDay()];
    if (!h) return false;
    const m = d.getHours() * 60 + d.getMinutes();
    const [a, b] = h.map((t) => { const [x, y] = t.split(":").map(Number); return x * 60 + y; });
    return m >= a && m < b;
  }
  if (!aberto()) {
    const h = L.horario[new Date().getDay()];
    const av = $("#avisoHorario");
    av.textContent = "⏰ Estamos fechados agora" + (h ? ` (hoje: ${h[0]}–${h[1]})` : "") +
      ". Você pode enviar o pedido e atendemos assim que abrirmos.";
    av.classList.remove("hidden");
  }

  // ---------- Navegação ----------
  function mostrar(id) {
    ["#telaCadastro", "#telaRecuperar", "#telaHome"].forEach((t) => $(t).classList.toggle("hidden", t !== id));
    window.scrollTo(0, 0);
  }
  function naHome() { return !$("#telaHome").classList.contains("hidden"); }

  // ---------- Cadastro ----------
  const selCad = $("#selPagCad");
  L.pagamentos.forEach((p) => selCad.add(new Option(p, p)));

  function abrirCadastro() {
    mostrar("#telaCadastro");
    const f = $("#formCadastro");
    if (cliente) Object.keys(cliente).forEach((k) => {
      if (f.elements[k] && typeof cliente[k] === "string") f.elements[k].value = cliente[k];
    });
    $("#geoStatus").textContent = geo ? "✅ Localização anexada" : "";
  }

  $("#formCadastro").elements.cep.addEventListener("input", async (e) => {
    const cep = e.target.value.replace(/\D/g, "");
    if (cep.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const j = await r.json();
      if (j.erro) return;
      const f = $("#formCadastro");
      f.elements.rua.value = j.logradouro || f.elements.rua.value;
      f.elements.bairro.value = j.bairro || f.elements.bairro.value;
      f.elements.numero.focus();
    } catch { /* offline: segue manual */ }
  });

  $("#btnGeo").addEventListener("click", () => {
    if (!navigator.geolocation) return ($("#geoStatus").textContent = "Seu aparelho não suporta localização.");
    $("#geoStatus").textContent = "Obtendo localização...";
    navigator.geolocation.getCurrentPosition(
      (p) => { geo = { lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) };
               $("#geoStatus").textContent = "✅ Localização anexada"; },
      () => { $("#geoStatus").textContent = "Não foi possível obter a localização (permissão negada)."; },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  $("#formCadastro").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]");
    const dados = Object.fromEntries(new FormData(e.target).entries());
    Object.keys(dados).forEach((k) => (dados[k] = String(dados[k]).trim()));
    dados.telefone = telNorm(dados.telefone);
    if (![10, 11].includes(dados.telefone.length)) return toast("Informe o telefone com DDD.");

    dados.geo = geo;
    const trocouTel = !!cliente && cliente.telefone !== dados.telefone;
    dados.token = trocouTel ? "" : (cliente?.token || "");
    dados.sincronizado = false;

    if (temApi()) {
      btn.disabled = true; btn.textContent = "Salvando...";
      try {
        const r = await apiPost({ acao: "cadastrar", token: dados.token, cliente: dadosParaApi(dados) });
        if (r.ok) { dados.token = r.token; dados.sincronizado = true; }
        else if (r.erro === "telefone_existe") {
          btn.disabled = false; btn.textContent = "Salvar e continuar";
          return abrirRecuperar(dados.telefone, "Esse telefone já tem cadastro. Confirme o número da casa para recuperar seus dados.");
        }
      } catch {
        toast("Sem conexão: seus dados foram salvos e serão enviados depois.");
      }
      btn.disabled = false; btn.textContent = "Salvar e continuar";
    }

    if (trocouTel) { gravar(K.hist, []); gravar(K.fid, { pedidos: 0, premiosUsados: 0 }); gravar(K.avisos, {}); gravar(K.fila, []); }
    cliente = dados;
    gravar(K.cli, cliente);
    if (dados.sincronizado || !temApi()) toast("Endereço salvo! Agora é só tocar para pedir.");
    abrirHome();
    sincronizar();
  });

  $("#btnPerfil").addEventListener("click", abrirCadastro);
  $("#btnJaSou").addEventListener("click", () => abrirRecuperar(""));
  $("#btnVoltarCad").addEventListener("click", abrirCadastro);

  // ---------- Recuperar ----------
  function abrirRecuperar(tel, msg) {
    mostrar("#telaRecuperar");
    const f = $("#formRecuperar");
    f.elements.tel.value = tel || "";
    f.elements.numero.value = "";
    $("#recMsg").textContent = msg || "Informe o telefone cadastrado e o número da casa.";
    (tel ? f.elements.numero : f.elements.tel).focus();
  }

  $("#formRecuperar").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    const tel = telNorm(f.elements.tel.value), numero = f.elements.numero.value.trim();
    if (![10, 11].includes(tel.length)) return toast("Informe o telefone com DDD.");
    btn.disabled = true; btn.textContent = "Buscando...";
    try {
      const r = await apiGet({ acao: "recuperar", tel, numero });
      if (r.ok) {
        cliente = Object.assign({}, r.cliente, { token: r.token, sincronizado: true });
        geo = cliente.geo || null;
        gravar(K.cli, cliente);
        gravar(K.fila, []);
        aplicarEstado(r, true, true);
        toast(`Bem-vindo de volta, ${cliente.nome.split(" ")[0]}! ✅`);
        abrirHome();
      } else if (r.erro === "muitas_tentativas") {
        $("#recMsg").textContent = "Muitas tentativas. Aguarde 1 hora ou fale com a loja pelo WhatsApp.";
      } else {
        $("#recMsg").textContent = "Não encontramos. Confira o telefone e o número da casa.";
      }
    } catch {
      $("#recMsg").textContent = "Sem conexão. Tente novamente.";
    }
    btn.disabled = false; btn.textContent = "Recuperar";
  });

  // ---------- Avisos de mudança de status ----------
  const RECENTE = 12 * 3600 * 1000;
  function verificarAvisos(historico, silencioso) {
    const avisos = ler(K.avisos, {});
    let mostrarH = null;
    historico.forEach((h) => {
      if (!["Confirmado", "Saiu para entrega", "Entregue"].includes(h.status)) return;
      if (avisos[h.codigo] === h.status) return;
      avisos[h.codigo] = h.status;
      if (silencioso || Date.now() - h.data > RECENTE) return;
      if (!mostrarH || h.data > mostrarH.data) mostrarH = h;
    });
    const ks = Object.keys(avisos);
    if (ks.length > 40) ks.slice(0, ks.length - 40).forEach((k) => delete avisos[k]);
    gravar(K.avisos, avisos);
    if (mostrarH) avisoStatus(mostrarH);
  }

  function avisoStatus(h) {
    const item = `${h.qtd}x ${h.nome}`;
    let icone, titulo, texto;
    if (h.status === "Confirmado") {
      icone = "✅"; titulo = "Pedido confirmado!";
      texto = `A loja confirmou seu pedido (${item}).<br>💰 Total: <b>${brl(h.total)}</b><br>🛵 Previsão de entrega: <b>${L.tempoEntrega}</b>.`;
      if (h.aguas > 0) texto += `<br>💧 Separe <b>${plural(h.aguas, "galão vazio", "galões vazios")}</b> para a troca.`;
    } else if (h.status === "Saiu para entrega") {
      icone = "🛵"; titulo = "Saiu para entrega!";
      texto = `Seu pedido (${item}) já está a caminho.` + (h.aguas > 0 ? `<br>💧 Deixe ${plural(h.aguas, "o galão vazio", "os galões vazios")} à mão.` : "");
    } else {
      icone = "📦"; titulo = "Pedido entregue!";
      const sel = pagasDe(h);
      texto = `Obrigado pela preferência!` + (sel && fidAtiva() ? `<br>💧 Você ganhou <b>${plural(sel, "selo", "selos")}</b> no cartão da água.` : "");
      if (h.guardada > 0) texto += `<br>🎁 ${plural(h.guardada, "Sua água grátis ficou guardada", "Suas águas grátis ficaram guardadas")}: vai junto no seu próximo pedido. Separe um galão vazio a mais.`;
    }
    $("#alertaIcone").textContent = icone;
    $("#alertaTitulo").textContent = titulo;
    $("#alertaTexto").innerHTML = texto;
    $("#alertaStatus").classList.remove("hidden");
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
  $("#alertaOk").onclick = () => $("#alertaStatus").classList.add("hidden");

  // ---------- Sincronização ----------
  function aplicarEstado(r, forcar, silencioso) {
    if (r.fidelidade) {
      const f = Object.assign({}, r.fidelidade);
      const fila = ler(K.fila, []);
      const reservadas = fila.reduce((s, x) => s + (Number(x.gratis) || 0), 0);
      const extrasFila = fila.reduce((s, x) => s + (Number(x.extra) || 0), 0);
      f.premiosUsados = (Number(f.premiosUsados) || 0) + reservadas;
      f.guardadas = Math.max(0, (Number(f.guardadas) || 0) - extrasFila);
      gravar(K.fid, f);
    }
    if (Array.isArray(r.historico)) {
      verificarAvisos(r.historico, silencioso);
      if (forcar || !ler(K.fila, []).length) gravar(K.hist, r.historico);
    }
    if (naHome()) renderHome();
  }

  let filaEmAndamento = null;
  function enviarFila() {
    if (filaEmAndamento) return filaEmAndamento;
    filaEmAndamento = (async () => {
      if (!temApi() || !cliente?.token) return;
      for (const item of ler(K.fila, [])) {
        const r = await apiPost({ acao: "pedido", tel: cliente.telefone, token: cliente.token, pedido: item });
        if (r.ok) {
          gravar(K.fila, ler(K.fila, []).filter((x) => x.codigo !== item.codigo));
          if (r.totalDiferente) carregarCatalogo(true);
          if (!ler(K.fila, []).length) aplicarEstado(r);
        } else if (r.erro === "nao_autorizado") break;
        else gravar(K.fila, ler(K.fila, []).filter((x) => x.codigo !== item.codigo));
      }
    })().catch(() => {}).finally(() => { filaEmAndamento = null; });
    return filaEmAndamento;
  }

  let sincronizando = false;
  async function sincronizar() {
    if (!temApi() || !cliente?.telefone || sincronizando) return;
    sincronizando = true;
    try {
      if (!cliente.token || !cliente.sincronizado) {
        const r = await apiPost({ acao: "cadastrar", token: cliente.token || "", cliente: dadosParaApi(cliente) });
        if (r.ok) { cliente.token = r.token; cliente.sincronizado = true; gravar(K.cli, cliente); }
        else if (r.erro === "telefone_existe") {
          return abrirRecuperar(cliente.telefone, "Esse telefone já tem cadastro. Confirme o número da casa para recuperar seus dados.");
        } else return;
      }
      await enviarFila();
      const r = await apiGet({ acao: "estado", tel: cliente.telefone, token: cliente.token });
      if (r.ok) aplicarEstado(r);
      else if (r.erro === "nao_autorizado") { cliente.token = ""; cliente.sincronizado = false; gravar(K.cli, cliente); }
    } catch { /* offline */ }
    finally { sincronizando = false; }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") { carregarCatalogo(); sincronizar(); }
  });
  window.addEventListener("online", () => { carregarCatalogo(true); sincronizar(); });
  setInterval(() => {
    if (document.visibilityState === "visible" && ler(K.hist, []).some((h) => PENDENTE.includes(h.status))) sincronizar();
  }, 20000);

  // ---------- Produtos / fidelidade ----------
  const enderecoTexto = (c) => `${c.rua}, ${c.numero}${c.complemento ? " - " + c.complemento : ""} – ${c.bairro}`;
  const produtosVisiveis = () => L.produtos.filter((p) => !p.oculto);
  const produtoPorId = (id) => produtosVisiveis().find((p) => p.id === id);
  const aguasDe = (id, qtd) => (Number(L.produtos.find((p) => p.id === id)?.aguas) || 0) * (Number(qtd) || 1);
  const precoAgua = () => precoAguaOficial ?? (Number(L.produtos.find((p) => p.id === "agua")?.preco) || 0);
  const qtdMax = () => Number(L.qtdMax) || 22;
  const pagasDe = (h) => Math.max(0, (h.aguas ?? aguasDe(h.id, h.qtd)) - (Number(h.gratis) || 0));

  const fidAtiva = () => L.fidelidade.ativo && temApi();
  const fid = () => ler(K.fid, { pedidos: 0, premiosUsados: 0 });
  const meta = () => L.fidelidade.meta;
  const guardadas = () => fidAtiva() ? Math.max(0, Number(fid().guardadas) || 0) : 0;
  const pagasPendentes = () => ler(K.hist, []).filter((h) => PENDENTE.includes(h.status)).reduce((s, h) => s + pagasDe(h), 0);

  // Águas grátis que o cliente já tem (cartão completo ou guardada): vão JUNTO no próximo pedido
  function credito() {
    if (!fidAtiva()) return 0;
    const f = fid();
    return Math.max(0, Math.floor((Number(f.pedidos) || 0) / meta()) - (Number(f.premiosUsados) || 0));
  }

  // Mesma regra do servidor
  function calcularPedido(produto, qtd) {
    const aguas = aguasDe(produto.id, qtd);
    const extra = credito();
    let gratis = 0;
    if (fidAtiva() && aguas) {
      const f = fid();
      let selos = Number(f.pedidos) || 0, usados = (Number(f.premiosUsados) || 0) + extra;
      for (let k = 0; k < aguas; k++) {
        if (Math.floor(selos / meta()) > usados) { gratis++; usados++; }
        else selos++;
      }
    }
    const cheio = produto.preco * qtd;
    const total = Math.max(0, cheio - gratis * precoAgua());
    return { aguas, gratis, extra, pagas: aguas - gratis, cheio, total, galoes: aguas + extra };
  }

  // A água grátis GUARDADA vai neste pedido? Então o cliente precisa confirmar o galão vazio
  const precisaConfirmarGalao = (c) => c.extra > 0 && guardadas() > 0;

  // ---------- Home ----------
  function abrirHome() {
    mostrar("#telaHome");
    renderHome();
  }

  function renderHome() {
    if (!cliente) return;
    $("#resumoEndereco").innerHTML = `<span>Entregar em<br><b></b></span><button type="button">Alterar</button>`;
    $("#resumoEndereco b").textContent = enderecoTexto(cliente);
    $("#resumoEndereco button").onclick = abrirCadastro;

    renderBannerGratis();

    const g = $("#gradeDestaque"), l = $("#listaOutros");
    g.innerHTML = ""; l.innerHTML = "";
    const temCred = credito() > 0;
    produtosVisiveis().forEach((p) => {
      const b = document.createElement("button");
      b.type = "button";
      let tag = fidAtiva() && p.aguas ? `<span class="tag-selo">🎁 +${plural(p.aguas, "selo", "selos")}</span>` : "";
      if (temCred) tag += `<span class="tag-selo" style="color:#137a3c">+ água grátis junto</span>`;
      if (p.destaque) {
        b.className = "card";
        b.innerHTML = `<span class="em">${p.emoji}</span><span class="nm"></span><span class="ds"></span>
          <span class="pr">${brl(p.preco)}</span>${tag}<span class="cta">Pedir</span>`;
        g.appendChild(b);
      } else {
        b.className = "item";
        b.innerHTML = `<span class="em">${p.emoji}</span><span class="tx"><b class="nm"></b><div class="ds"></div>${tag}</span>
          <span class="pr">${brl(p.preco)}</span>`;
        l.appendChild(b);
      }
      b.querySelector(".nm").textContent = p.nome;
      b.querySelector(".ds").textContent = p.desc;
      b.onclick = () => abrirSheet(p.id);
    });

    const ult = ler(K.hist, []).find((h) => h.status !== "Cancelado" && produtoPorId(h.id));
    const btnR = $("#btnRepetir");
    if (ult) {
      const prodU = produtoPorId(ult.id);
      const q = Math.min(Number(ult.qtd) || 1, qtdMax());
      btnR.textContent = `🔁 Repetir: ${q}x ${prodU.nome} • ${ult.pag}`;
      btnR.classList.remove("hidden");
      btnR.onclick = () => enviar({ produto: prodU, qtd: q, pag: ult.pag, obs: "", troco: "", galao: null });
    } else btnR.classList.add("hidden");

    renderPendente();
    renderFidelidade();
    renderHistorico();
  }

  // Aviso (só informativo, sem botões): o cliente tem água grátis — vai junto no próximo pedido
  function renderBannerGratis() {
    const n = credito();
    if (!n) return bannerGratis.classList.add("hidden");
    const gd = Math.min(n, guardadas());
    const desde = fid().guardadasDesde;
    bannerGratis.className = "banner-gratis" + (gd ? " guardada" : "");
    bannerGratis.innerHTML = gd
      ? `<b>🎁 Você tem ${plural(n, "água grátis guardada", "águas grátis guardadas")} na loja!</b>
        <p>Ficou guardada${desde ? " desde " + dia(desde) : ""} porque faltou o galão vazio.
        Ela vai <b>junto no seu próximo pedido</b> (gás ou água), sem custo. <b>Separe um galão vazio a mais.</b><br>
        ⚠️ A água guardada não pode ser guardada de novo.</p>`
      : `<b>🎉 Você ganhou ${plural(n, "água grátis", "águas grátis")}!</b>
        <p>Ela vai <b>junto no seu próximo pedido</b> (gás ou água), sem custo. Separe um galão vazio a mais.</p>`;
    bannerGratis.classList.remove("hidden");
  }

  function renderFidelidade() {
    const box = $("#cartaoFidelidade");
    if (!fidAtiva()) return box.classList.add("hidden");
    const f = fid(), M = meta();
    const cred = credito();
    const n = cred ? M : (Number(f.pedidos) || 0) % M;
    const pend = pagasPendentes();
    let selos = "";
    for (let i = 1; i <= M; i++) {
      const cls = i <= n ? "ok" : (!cred && i <= n + pend ? "pend" : "");
      selos += `<span class="selo ${cls}">${cls === "ok" ? "✓" : cls === "pend" ? "⏳" : i}</span>`;
    }
    box.innerHTML = `<h4>💧 Cartão fidelidade da Água</h4><div class="selos">${selos}</div>
      <small>Cada água paga e entregue vale 1 selo. Com ${M} selos você ganha 1 água grátis, que vai junto no seu próximo pedido (gás ou água). A água grátis não ganha selo.<br>
      ${cred ? `🎁 Você tem ${plural(cred, "água grátis", "águas grátis")} para receber no próximo pedido.` : `Você tem ${n} de ${M}.`}
      ${pend ? `<br>⏳ ${plural(pend, "selo aguardando", "selos aguardando")} entrega.` : ""}</small>`;
    box.classList.remove("hidden");
  }

  function renderHistorico() {
    const ul = $("#listaHistorico"), hist = ler(K.hist, []);
    ul.innerHTML = hist.length ? "" : "<li>Nenhum pedido ainda.</li>";
    hist.slice(0, 15).forEach((h) => {
      const li = document.createElement("li");
      const esq = document.createElement("span");
      esq.textContent = `${new Date(h.data).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} — ${h.qtd}x ${h.nome}`;
      if (h.gratis > 0) {
        const gr = document.createElement("span"); gr.className = "st gratis";
        gr.textContent = `🎁 ${plural(h.gratis, "água grátis", "águas grátis")}`;
        esq.appendChild(gr);
      }
      if (h.status) {
        const st = document.createElement("span");
        st.className = "st" + (h.status === "Cancelado" ? " cancelado" : h.status === "Entregue" ? " entregue" : "");
        st.textContent = ROTULO[h.status] || h.status;
        esq.appendChild(st);
      }
      const dir = document.createElement("b"); dir.textContent = brl(h.total);
      li.append(esq, dir);
      if (h.status === "Novo") li.appendChild(botoesPendente(h.codigo));
      ul.appendChild(li);
    });
  }

  // ---------- Bottom sheet ----------
  function abrirSheet(id, qtd) {
    const p = produtoPorId(id);
    if (!p || !cliente) return;
    atual = { produto: p, qtd: Math.min(Math.max(1, qtd || 1), qtdMax()), galao: null,
      pag: L.pagamentos.includes(cliente.pagamento) ? cliente.pagamento : L.pagamentos[0] };
    $("#shTitulo").textContent = `${p.emoji} ${p.nome}`;
    $("#obs").value = ""; $("#troco").value = "";
    const c = $("#chipsPag"); c.innerHTML = "";
    L.pagamentos.forEach((pg) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "chip" + (pg === atual.pag ? " on" : ""); b.textContent = pg;
      b.onclick = () => { atual.pag = pg; [...c.children].forEach((x) => x.classList.toggle("on", x === b)); atualizarSheet(); };
      c.appendChild(b);
    });
    atualizarSheet();
    $("#fundo").classList.remove("hidden");
    $("#sheet").classList.add("aberto");
    carregarCatalogo();
  }
  function fecharSheet() { $("#fundo").classList.add("hidden"); $("#sheet").classList.remove("aberto"); }

  function atualizarSheet() {
    if (!atual.produto) return;
    const c = calcularPedido(atual.produto, atual.qtd);
    $("#qtdValor").textContent = atual.qtd;
    $("#shTotal").textContent = brl(c.total);
    $("#shTotalCheio").textContent = brl(c.cheio);
    $("#shTotalCheio").classList.toggle("hidden", !c.gratis);
    $("#troco").classList.toggle("hidden", atual.pag !== "Dinheiro");

    const pr = $("#shPremio");
    const linhas = [];
    if (c.extra) linhas.push(`🎁 + ${plural(c.extra, "Água 20L grátis vai junto", "Águas 20L grátis vão junto")} (sem custo)`);
    if (c.gratis) linhas.push(`🎁 ${plural(c.gratis, "água grátis", "águas grátis")} neste pedido (−${brl(c.gratis * precoAgua())})`);
    pr.innerHTML = linhas.join("<br>");
    pr.classList.toggle("hidden", !linhas.length);

    const si = $("#shSelos");
    si.textContent = `💧 Este pedido vale ${plural(c.pagas, "selo", "selos")} no cartão da água (após a entrega)` +
      (c.gratis || c.extra ? " • água grátis não ganha selo" : "");
    si.classList.toggle("hidden", !(fidAtiva() && c.aguas > 0));

    // Galões vazios + verificação obrigatória quando a água GUARDADA vai neste pedido
    const pergunta = precisaConfirmarGalao(c);
    if (!pergunta) atual.galao = null;
    shGaloes.className = "galoes-info";
    if (c.galoes > 0) {
      let h = `💧 Separe <b>${plural(c.galoes, "galão vazio", "galões vazios")}</b> para a troca` +
        (c.extra || c.gratis ? `<br>(inclui ${c.extra + c.gratis === 1 ? "o galão da água grátis" : "os galões das águas grátis"})` : "");
      if (pergunta) {
        shGaloes.classList.add("alerta");
        h += `<div class="pergunta-galao"><b>🎁 Sua água grátis guardada vai neste pedido.</b><br>
          Você vai ter <b>${plural(c.galoes, "galão vazio", "galões vazios")}</b> para a troca na entrega?
          <div class="opcoes">
            <button type="button" data-g="sim" class="${atual.galao === "sim" ? "on" : ""}">✅ Sim, tenho</button>
            <button type="button" data-g="nao" class="${atual.galao === "nao" ? "on nao" : ""}">❌ Não tenho</button>
          </div></div>`;
        if (atual.galao === "nao") {
          h += `<div class="aviso-nao">⚠️ A água guardada não pode ser guardada de novo.<br>
            Se puder, separe o galão antes de pedir. Se enviar assim, a loja vai combinar com você antes de confirmar.</div>`;
        }
      }
      shGaloes.innerHTML = h;
      shGaloes.querySelectorAll("button[data-g]").forEach((b) => {
        b.onclick = () => { atual.galao = b.dataset.g; atualizarSheet(); };
      });
    } else shGaloes.classList.add("hidden");

    const bE = $("#btnEnviar");
    const bloqueado = pergunta && !atual.galao;
    bE.disabled = bloqueado;
    bE.textContent = bloqueado ? "☝️ Responda sobre o galão vazio" : "Pedir pelo WhatsApp";
  }
  $("#mais").onclick = () => { if (atual.qtd < qtdMax()) atual.qtd++; atualizarSheet(); };
  $("#menos").onclick = () => { if (atual.qtd > 1) atual.qtd--; atualizarSheet(); };
  $("#fundo").onclick = fecharSheet;
  $("#btnCancelar").onclick = fecharSheet;
  $("#btnEnviar").onclick = () => enviar({ ...atual, obs: $("#obs").value.trim(), troco: $("#troco").value.trim() }, true);

  // ---------- Envio: registra na planilha + abre WhatsApp ----------
  async function enviar({ produto, qtd, pag, obs, troco, galao }, daTela) {
    if (!produto) return toast("Produto indisponível.");
    if (enviando) return;
    enviando = true;

    if (temApi()) {
      const antes = calcularPedido(produto, qtd).total;
      const btn = $("#btnEnviar"); btn.disabled = true;
      await Promise.race([carregarCatalogo(), espera(4000)]);
      btn.disabled = false;
      produto = produtoPorId(produto.id);
      if (!produto) { enviando = false; fecharSheet(); return toast("Produto indisponível no momento."); }
      const depois = calcularPedido(produto, qtd).total;
      if (daTela && Math.abs(antes - depois) > 0.009) {
        enviando = false; atual.produto = produto; atualizarSheet();
        return toast(`Preço atualizado: total ${brl(depois)}. Confira e toque em Pedir novamente.`);
      }
    }

    const calc = calcularPedido(produto, qtd);

    // Água grátis guardada vai junto: o cliente precisa responder se tem o galão vazio
    const precisa = precisaConfirmarGalao(calc);
    if (precisa && !galao) {
      enviando = false;
      if (!daTela) abrirSheet(produto.id, qtd); else atualizarSheet();
      return toast("Antes de pedir, responda se você tem o galão vazio para a água grátis.");
    }
    const marcaGalao = precisa
      ? (galao === "sim"
        ? `✅ Cliente confirmou ter ${plural(calc.galoes, "galão vazio", "galões vazios")}`
        : `⚠️ Cliente NÃO tem galão vazio para a água grátis guardada`)
      : "";

    const gd = Math.min(guardadas(), calc.extra);
    const codigo = (Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4)).toUpperCase();
    const c = cliente;

    const linhas = [
      `🛒 *NOVO PEDIDO #${codigo}*`,
      ``,
      `*${qtd}x ${produto.nome}* — ${brl(calc.cheio)}`,
      calc.gratis ? `🎁 *${plural(calc.gratis, "Água grátis", "Águas grátis")} no pedido (cartão fidelidade):* −${brl(calc.gratis * precoAgua())}` : null,
      calc.extra ? `🎁 *+ ${plural(calc.extra, "Água 20L grátis", "Águas 20L grátis")} junto (cartão fidelidade, sem custo)*` + (gd ? " — estava guardada" : "") : null,
      `💰 *Total a pagar: ${brl(calc.total)}*`,
      calc.galoes ? `💧 Galões vazios para troca: ${calc.galoes}` : null,
      marcaGalao ? `*${marcaGalao}*` : null,
      `💳 Pagamento: ${pag}${pag === "Dinheiro" && troco ? ` (troco p/ ${troco})` : ""}`,
      pag === "Pix" && L.chavePix ? `(Pix da loja: ${L.chavePix})` : null,
      obs ? `📝 Obs: ${obs}` : null,
      ``,
      `👤 ${c.nome}${c.telefone ? " • " + c.telefone : ""}`,
      `📍 ${enderecoTexto(c)}`,
      c.referencia ? `Ref.: ${c.referencia}` : null,
      c.geo ? `🗺️ https://maps.google.com/?q=${c.geo.lat},${c.geo.lng}` : null
    ].filter((x) => x !== null);

    const msgs = ler(K.msgs, {});
    msgs[codigo] = linhas.join("\n");
    const chaves = Object.keys(msgs);
    if (chaves.length > 20) chaves.slice(0, chaves.length - 20).forEach((k) => delete msgs[k]);
    gravar(K.msgs, msgs);

    const hist = ler(K.hist, []);
    hist.unshift({ codigo, id: produto.id,
      nome: produto.nome + (calc.extra ? ` + ${plural(calc.extra, "Água grátis", "Águas grátis")}` : ""),
      qtd, pag, total: calc.total, data: Date.now(),
      status: temApi() ? "Novo" : "", aguas: calc.galoes, gratis: calc.gratis + calc.extra, extra: calc.extra });
    gravar(K.hist, hist.slice(0, 50));

    if (calc.gratis + calc.extra) {
      const f = fid();
      f.premiosUsados = (Number(f.premiosUsados) || 0) + calc.gratis + calc.extra;
      f.guardadas = Math.max(0, (Number(f.guardadas) || 0) - calc.extra);
      gravar(K.fid, f);
    }

    fecharSheet();
    renderHome();

    if (temApi()) {
      // A resposta do galão vai na frente da observação (o painel da loja lê esse texto)
      const obsPlanilha = [marcaGalao, obs].filter(Boolean).join(" | ");
      const fila = ler(K.fila, []);
      fila.push({ codigo, id: produto.id, nome: produto.nome, qtd, pag, troco, obs: obsPlanilha,
        gratis: calc.gratis + calc.extra, extra: calc.extra, totalApp: calc.total });
      gravar(K.fila, fila);
      toast("Registrando pedido...");
      await Promise.race([enviarFila(), espera(3500)]);
    }

    toast("Abrindo o WhatsApp... é só tocar em Enviar ✅");
    setTimeout(() => { enviando = false; abrirWhats(linhas.join("\n")); }, 300);
  }

  function abrirWhats(texto) {
    window.location.href = `https://wa.me/${L.whatsapp}?text=${encodeURIComponent(texto)}`;
  }

  // ---------- Pedido em andamento: reenviar / cancelar / status ----------
  function reenviar(codigo) {
    let texto = ler(K.msgs, {})[codigo];
    if (!texto) {
      const h = ler(K.hist, []).find((x) => x.codigo === codigo);
      if (!h) return toast("Pedido não encontrado.");
      const c = cliente;
      texto = [`🛒 *PEDIDO #${codigo}* (reenvio)`, ``, `*${h.qtd}x ${h.nome}* — total ${brl(h.total)}`,
        h.gratis ? `🎁 ${plural(h.gratis, "água grátis", "águas grátis")} (cartão fidelidade)` : null,
        `💳 Pagamento: ${h.pag}`, ``,
        `👤 ${c.nome} • ${c.telefone}`, `📍 ${enderecoTexto(c)}`, c.referencia ? `Ref.: ${c.referencia}` : null,
        c.geo ? `🗺️ https://maps.google.com/?q=${c.geo.lat},${c.geo.lng}` : null].filter((x) => x !== null).join("\n");
    }
    toast("Abrindo o WhatsApp... é só tocar em Enviar ✅");
    setTimeout(() => abrirWhats(texto), 300);
  }

  function marcarLocal(codigo, status) {
    const hist = ler(K.hist, []);
    const h = hist.find((x) => x.codigo === codigo);
    if (h) {
      if (status === "Cancelado" && h.gratis && h.status !== "Cancelado") {
        const f = fid(); f.premiosUsados = Math.max(0, (Number(f.premiosUsados) || 0) - h.gratis); gravar(K.fid, f);
      }
      h.status = status;
    }
    gravar(K.hist, hist);
  }

  async function cancelarPedido(codigo) {
    if (!confirm("Cancelar este pedido? Use isso se a mensagem não foi enviada para a loja.")) return;

    const fila = ler(K.fila, []);
    if (fila.some((x) => x.codigo === codigo)) {
      gravar(K.fila, fila.filter((x) => x.codigo !== codigo));
      marcarLocal(codigo, "Cancelado");
      toast("Pedido cancelado.");
      return renderHome();
    }

    if (!temApi() || !cliente?.token) { marcarLocal(codigo, "Cancelado"); return renderHome(); }

    try {
      toast("Cancelando...");
      const r = await apiPost({ acao: "cancelar", tel: cliente.telefone, token: cliente.token, codigo });
      if (r.ok) {
        marcarLocal(codigo, "Cancelado");
        aplicarEstado(r, true);
        toast("Pedido cancelado.");
      } else if (r.erro === "ja_em_andamento") {
        aplicarEstado(r, true);
        toast("A loja já confirmou esse pedido. Para cancelar, ligue para a loja.");
      } else if (r.erro === "nao_encontrado") {
        marcarLocal(codigo, "Cancelado");
        toast("Pedido cancelado.");
      } else toast("Não foi possível cancelar agora. Tente de novo.");
    } catch {
      toast("Sem conexão. Tente cancelar novamente.");
    }
    renderHome();
  }

  function botoesPendente(codigo) {
    const d = document.createElement("div");
    d.className = "acoes";
    const b1 = document.createElement("button");
    b1.type = "button"; b1.className = "reenviar"; b1.textContent = "📲 Reenviar";
    b1.onclick = () => reenviar(codigo);
    const b2 = document.createElement("button");
    b2.type = "button"; b2.className = "cancelar"; b2.textContent = "✖ Cancelar";
    b2.onclick = () => cancelarPedido(codigo);
    d.append(b1, b2);
    return d;
  }

  function renderPendente() {
    const box = $("#pendente");
    const p = ler(K.hist, []).find((h) => PENDENTE.includes(h.status));
    if (!p) return box.classList.add("hidden");
    box.innerHTML = "";
    box.className = "pendente" + (p.status === "Confirmado" ? " ok" : p.status === "Saiu para entrega" ? " rota" : "");
    const t = document.createElement("p");
    const galoes = p.aguas > 0 ? `<br>💧 Separe ${plural(p.aguas, "galão vazio", "galões vazios")} para a troca.` : "";
    if (p.status === "Novo") {
      t.innerHTML = `⏳ <b></b> aguardando confirmação da loja.${galoes}<br>Não conseguiu enviar a mensagem no WhatsApp? Reenvie ou cancele:`;
      t.querySelector("b").textContent = `Pedido ${p.qtd}x ${p.nome}`;
      box.append(t, botoesPendente(p.codigo));
    } else if (p.status === "Confirmado") {
      t.innerHTML = `✅ <b></b> confirmado pela loja!<br>🛵 Previsão de entrega: ${L.tempoEntrega}.${galoes}`;
      t.querySelector("b").textContent = `Pedido ${p.qtd}x ${p.nome}`;
      box.append(t);
    } else {
      t.innerHTML = `🛵 <b></b> saiu para entrega e está a caminho!${galoes}`;
      t.querySelector("b").textContent = `Pedido ${p.qtd}x ${p.nome}`;
      box.append(t);
    }
    box.classList.remove("hidden");
  }

  // ---------- Toast ----------
  let tt;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 3500);
  }

  // ---------- Instalação ----------
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const safariIOS = ios && !/crios|fxios|edgios/i.test(ua);
  const instalado = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  function atualizarBarraInstalar() {
    $("#barraInstalar").classList.toggle("hidden", instalado() || !window.__bip);
    $("#barraInstalarIOS").classList.toggle("hidden", instalado() || !safariIOS);
  }
  $("#btnInstalar").onclick = async () => {
    const convite = window.__bip;
    if (!convite) return atualizarBarraInstalar();
    window.__bip = null;
    convite.prompt();
    try { await convite.userChoice; } catch {}
    atualizarBarraInstalar();
  };
  window.addEventListener("instalacao-disponivel", atualizarBarraInstalar);
  window.addEventListener("appinstalled", () => {
    window.__bip = null; atualizarBarraInstalar(); toast("App instalado! ✅ Seu histórico fica guardado.");
  });
  atualizarBarraInstalar();

  // ---------- Atualização automática ----------
  if ("serviceWorker" in navigator) {
    const jaTinhaSW = !!navigator.serviceWorker.controller;
    let recarregando = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!jaTinhaSW || recarregando || enviando) return;
      recarregando = true;
      location.reload();
    });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
      const verificar = () => reg.update().catch(() => {});
      verificar();
      setInterval(verificar, 30 * 60 * 1000);
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") verificar(); });
      reg.addEventListener("updatefound", () => { if (reg.installing && jaTinhaSW) toast("Atualizando o app..."); });
    }).catch(() => {});
  }

  // ---------- Início ----------
  if (ler(K.ver, 0) < VERSAO_APP) {
    gravar(K.fid, { pedidos: 0, premiosUsados: 0 });
    verificarAvisos(ler(K.hist, []), true);
    gravar(K.ver, VERSAO_APP);
  }

  if (!cliente) abrirCadastro();
  else if (!cliente.telefone || !cliente.rua) {
    abrirCadastro();
    toast("Confirme seu telefone para guardar seus pedidos com segurança.");
  } else {
    abrirHome();
    const pedido = new URLSearchParams(location.search).get("pedido");
    if (pedido && produtoPorId(pedido)) abrirSheet(pedido);
    sincronizar();
  }
  carregarCatalogo(true);
})();
