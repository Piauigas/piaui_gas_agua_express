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
  const VERSAO_APP = 18;
  const VERSAO_SITE = "33";

  // ---------- Estilos e elementos extras (água grátis / galão) ----------
  const css = document.createElement("style");
  css.textContent = `.banner-gratis{margin-top:14px;background:linear-gradient(135deg,#1fa855,#46c779);color:#fff;border-radius:16px;padding:14px;box-shadow:0 6px 16px rgba(31,168,85,.3)}
    .banner-gratis.guardada{background:linear-gradient(135deg,#ff7a00,#ffa53d);box-shadow:0 6px 16px rgba(255,122,0,.3)}
    .banner-gratis b{font-size:1.05rem}.banner-gratis p{margin:6px 0 0;font-size:.9rem;line-height:1.4}
    .galoes-info{background:#e8f1ff;color:#0b5ed7;border-radius:12px;padding:10px;text-align:center;font-size:.88rem;font-weight:600;margin:0 0 10px}
    .galoes-info.alerta{background:#fff1e6;color:#9a4a00}
    .bloco-q{margin-top:10px;padding-top:10px;border-top:1px dashed #ffb070;color:#7a3e00}
    .bloco-q.cartao{background:#fff8d6;border:2px solid #ffd166;border-radius:12px;padding:10px;margin:0 0 10px;color:#6b4b00}
    .bloco-q.guarda{background:#fff1e6;border:2px solid #ff7a00;border-radius:12px;padding:10px;margin:0 0 10px;color:#7a3e00;border-top-style:solid}
    .opcoes{display:flex;gap:8px;margin-top:8px}
    .opcoes button{flex:1;border:2px solid #ff7a00;background:#fff;color:#9a4a00;border-radius:10px;padding:11px 6px;font-weight:800;font-size:.92rem;line-height:1.25}
    .opcoes button.on{background:#1fa855;border-color:#1fa855;color:#fff}
    .opcoes button.on.nao{background:#0b5ed7;border-color:#0b5ed7}
    .opcoes button.on.ruim{background:#d93025;border-color:#d93025}
    .btn-ajuste{width:100%;margin-top:8px;background:#ff7a00;color:#fff;border:0;border-radius:10px;padding:11px;font-weight:800;font-size:.95rem}
    .aviso-nao{margin-top:8px;color:#a61b1b;font-weight:700}
    .aviso-ok{margin-top:8px;color:#137a3c;font-weight:700}
    .versao-site{text-align:center;color:#9aa1b1;font-size:.75rem;margin:14px 0 4px}`;
  document.head.appendChild(css);
  const bannerGratis = document.createElement("div");
  bannerGratis.id = "bannerGratis"; bannerGratis.className = "banner-gratis hidden";
  $("#resumoEndereco").after(bannerGratis);
  const shGuarda = document.createElement("div");
  shGuarda.id = "shGuarda"; shGuarda.className = "hidden";
  $("#chipsPag").before(shGuarda);
  const shGaloes = document.createElement("div");
  shGaloes.id = "shGaloes"; shGaloes.className = "galoes-info hidden";
  $("#shSelos").after(shGaloes);
  { const v = document.createElement("p"); v.className = "versao-site"; v.textContent = "Versão " + VERSAO_SITE; $("#telaHome").appendChild(v); }

  let cliente = ler(K.cli, null);
  let geo = cliente?.geo || null;
  let atual = { produto: null, qtd: 1, pag: null, galao: null, novasAgora: null, ajustado: false };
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
    if (cat.limiteGuardadas) L.fidelidade.limiteGuardadas = Number(cat.limiteGuardadas);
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
      if (h.guardada > 0) texto += `<br>🎁 ${h.guardada === 1 ? "Sua água grátis ficou guardada" : `Suas ${h.guardada} águas grátis ficaram guardadas`} na loja: ${h.guardada === 1 ? "vai" : "vão"} junto na sua próxima compra.`;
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
      f.premiosUsados = (Number(f.premiosUsados) || 0) + fila.reduce((s, x) => s + (Number(x.consumidas) || 0), 0);
      f.guardadas = Math.max(0, (Number(f.guardadas) || 0) - fila.reduce((s, x) => s + (Number(x.credito) || 0), 0));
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
        else {
          // Não descarte pedidos não confirmados: mantenha-os para nova tentativa.
          console.warn("Pedido pendente de confirmação:", r.erro || "erro desconhecido");
          break;
        }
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
  const qtdMax = () => Number(L.qtdMax) || 20;
  const limiteGuardadas = () => Number(L.fidelidade.limiteGuardadas) || 2;
  const pagasDe = (h) => Math.max(0, (h.aguas ?? aguasDe(h.id, h.qtd)) - (Number(h.gratis) || 0));

  const fidAtiva = () => L.fidelidade.ativo && temApi();
  const fid = () => ler(K.fid, { pedidos: 0, premiosUsados: 0 });
  const meta = () => L.fidelidade.meta;
  const guardadas = () => fidAtiva() ? Math.max(0, Number(fid().guardadas) || 0) : 0;
  const pagasPendentes = () => ler(K.hist, []).filter((h) => PENDENTE.includes(h.status)).reduce((s, h) => s + pagasDe(h), 0);

  // Água grátis que o cliente já tem (guardada): vai JUNTO no próximo pedido
  function credito() {
    if (!fidAtiva()) return 0;
    const f = fid();
    return Math.max(0, Math.floor((Number(f.pedidos) || 0) / meta()) - (Number(f.premiosUsados) || 0));
  }

  // Mesma regra do servidor: toda água pedida é paga; a grátis vai A MAIS
  function calcularPedido(produto, qtd, novasAgora) {
    const aguas = aguasDe(produto.id, qtd);
    const c = credito();
    let novas = 0;
    if (fidAtiva() && aguas) {
      const base = (Number(fid().pedidos) || 0) + pagasPendentes();
      novas = Math.floor((base + aguas) / meta()) - Math.floor(base / meta());
    }
    const guardar = novas > 0 && novasAgora === false ? Math.min(novas, limiteGuardadas()) : 0;
    const novasJunto = novas - guardar;
    const total = produto.preco * qtd;
    return { aguas, credito: c, novas, guardar, novasJunto, extraJunto: c + novasJunto,
      consumidas: c + novasJunto, total, galoes: aguas + c + novasJunto };
  }

  // ORIENTAÇÃO: com água guardada, comprar menos água para usar o galão com a grátis
  function sugestao(produto, qtd, n) {
    if (!n) return null;
    if (produto.id === "agua" && qtd - n >= 1) {
      return { id: "agua", qtd: qtd - n,
        txt: `Peça <b>${qtd - n}</b> em vez de ${qtd}: com ${n === 1 ? "a grátis" : `as ${n} grátis`} você recebe <b>${qtd} águas</b> e usa só os <b>${qtd} galões</b> que já tem.` };
    }
    if (qtd === 1 && produto.id === "1gas1agua" && produtoPorId("gas")) {
      return { id: "gas", qtd: 1,
        txt: `Peça <b>só o Gás</b> no lugar do combo: a água grátis vem no lugar da água do combo e usa o mesmo galão.` };
    }
    if (qtd === 1 && produto.id === "1gas2agua") {
      if (n === 1 && produtoPorId("1gas1agua")) return { id: "1gas1agua", qtd: 1,
        txt: `Peça o <b>Combo 1 Gás + 1 Água</b>: com a grátis você recebe 2 águas e usa os 2 galões que já tem.` };
      if (n >= 2 && produtoPorId("gas")) return { id: "gas", qtd: 1,
        txt: `Peça <b>só o Gás</b>: as 2 águas grátis vêm no lugar das águas do combo e usam os mesmos 2 galões.` };
    }
    return null;
  }

  const precisaConfirmarGalao = (c) => c.credito > 0 && guardadas() > 0;
  const precisaEscolherNovas = (c) => c.novas > 0;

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
      btnR.onclick = () => ult.pag === "DINHEIRO"
        ? abrirSheet(prodU.id, q, "DINHEIRO")
        : enviar({ produto: prodU, qtd: q, pag: ult.pag, obs: "", troco: "", galao: null, novasAgora: null });
    } else btnR.classList.add("hidden");

    renderPendente();
    renderFidelidade();
    renderHistorico();
  }

  // Aviso: água grátis guardada na loja + orientação para a próxima compra
  function renderBannerGratis() {
    const n = credito();
    if (!n) return bannerGratis.classList.add("hidden");
    const gd = Math.min(n, guardadas());
    const desde = fid().guardadasDesde;
    const umaOuMais = n === 1 ? "1 água a menos" : `${n} águas a menos`;
    bannerGratis.className = "banner-gratis" + (gd ? " guardada" : "");
    bannerGratis.innerHTML = gd
      ? `<b>🎁 Você tem ${plural(n, "água grátis guardada", "águas grátis guardadas")} na loja!</b>
        <p>Guardada${n > 1 ? "s" : ""}${desde ? " desde " + dia(desde) : ""}. ${n === 1 ? "Ela vai" : "Elas vão"} <b>junto na sua próxima compra</b> (gás ou água), sem custo.<br>
        ⚠️ Água guardada <b>não pode ser guardada de novo</b>.<br>
        💡 Sem galão a mais? Na próxima compra <b>peça ${umaOuMais}</b> (ou só o gás no lugar do combo): a grátis entra no lugar e usa o galão que você já tem.</p>`
      : `<b>🎉 Você ganhou ${plural(n, "água grátis", "águas grátis")}!</b>
        <p>${n === 1 ? "Ela vai" : "Elas vão"} <b>junto na sua próxima compra</b> (gás ou água), sem custo. Separe ${plural(n, "galão vazio", "galões vazios")} a mais.</p>`;
    bannerGratis.classList.remove("hidden");
  }

  function renderFidelidade() {
    const box = $("#cartaoFidelidade");
    if (!fidAtiva()) return box.classList.add("hidden");
    const f = fid(), M = meta();
    const ent = Number(f.pedidos) || 0;
    const cred = credito();
    const n = cred ? M : ent % M;
    const pend = pagasPendentes();
    const completaPend = pend > 0 && Math.floor((ent + pend) / M) > Math.floor(ent / M);
    let selos = "";
    for (let i = 1; i <= M; i++) {
      const cls = i <= n ? "ok" : (!cred && i <= n + pend ? "pend" : "");
      selos += `<span class="selo ${cls}">${cls === "ok" ? "✓" : cls === "pend" ? "⏳" : i}</span>`;
    }
    box.innerHTML = `<h4>💧 Cartão fidelidade da Água</h4><div class="selos">${selos}</div>
      <small>Cada água paga e entregue vale 1 selo. Com ${M} selos você ganha 1 água grátis, que vai <b>a mais</b> na compra (gás ou água).<br>
      ${cred ? `🎁 Você tem ${plural(cred, "água grátis", "águas grátis")} para receber na próxima compra.` : `Você tem ${n} de ${M}.`}
      ${pend ? `<br>⏳ ${plural(pend, "selo aguardando", "selos aguardando")} entrega.` : ""}
      ${completaPend ? `<br>🎉 Seu pedido em andamento completa o cartão!` : ""}</small>`;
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
  function abrirSheet(id, qtd, pagForcado) {
    const p = produtoPorId(id);
    if (!p || !cliente) return;
    atual = { produto: p, qtd: Math.min(Math.max(1, qtd || 1), qtdMax()), galao: null, novasAgora: null, ajustado: false,
      pag: L.pagamentos.includes(pagForcado) ? pagForcado
        : L.pagamentos.includes(cliente.pagamento) ? cliente.pagamento : L.pagamentos[0] };
    $("#obs").value = ""; $("#troco").value = "";
    montarChips();
    atualizarSheet();
    $("#fundo").classList.remove("hidden");
    $("#sheet").classList.add("aberto");
    carregarCatalogo();
  }
  function montarChips() {
    const c = $("#chipsPag"); c.innerHTML = "";
    L.pagamentos.forEach((pg) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "chip" + (pg === atual.pag ? " on" : ""); b.textContent = pg;
      b.onclick = () => { atual.pag = pg; [...c.children].forEach((x) => x.classList.toggle("on", x === b)); atualizarSheet();
        if (pg === "DINHEIRO" && !$("#troco").value.trim()) $("#troco").focus(); };
      c.appendChild(b);
    });
  }
  function fecharSheet() { $("#fundo").classList.add("hidden"); $("#sheet").classList.remove("aberto"); }

  function atualizarSheet() {
    if (!atual.produto) return;
    $("#shTitulo").textContent = `${atual.produto.emoji} ${atual.produto.nome}`;
    let c = calcularPedido(atual.produto, atual.qtd, atual.novasAgora);
    if (!precisaEscolherNovas(c)) { atual.novasAgora = null; c = calcularPedido(atual.produto, atual.qtd, null); }
    $("#qtdValor").textContent = atual.qtd;
    $("#shTotal").textContent = brl(c.total);
    $("#shTotalCheio").classList.add("hidden");
    $("#troco").classList.toggle("hidden", atual.pag !== "DINHEIRO");
    atualizarTroco();

    // --- Aviso + orientação quando há água guardada na loja ---
    const qGalao = precisaConfirmarGalao(c);
    if (c.credito > 0) {
      const sug = sugestao(atual.produto, atual.qtd, c.credito);
      const gd = guardadas() > 0;
      let h = `<div class="bloco-q guarda"><b>🎁 Você tem ${plural(c.credito, "água grátis", "águas grátis")} ${gd ? `guardada${c.credito > 1 ? "s" : ""} na loja` : "no cartão"}.</b><br>
        ${c.credito === 1 ? "Ela vai" : "Elas vão"} junto neste pedido, sem custo.${gd ? `<br>⚠️ Água guardada <b>não pode ser guardada de novo</b>.` : ""}<br>
        💧 Para receber tudo, você precisa de <b>${plural(c.galoes, "galão vazio", "galões vazios")}</b>.`;
      if (sug && !atual.ajustado) {
        h += `<br><br>💡 <b>Não tem ${plural(c.credito, "galão", "galões")} a mais?</b> ${sug.txt}
          <button type="button" class="btn-ajuste" data-aj="1">👉 Ajustar meu pedido (paga ${brl(calcularPedido(produtoPorId(sug.id), sug.qtd, null).total)})</button>`;
      } else if (atual.produto.id === "gas") {
        h += `<br>💡 Separe ${plural(c.credito, "galão vazio", "galões vazios")} junto com o botijão.`;
      }
      if (atual.ajustado) h += `<div class="aviso-ok">✅ Pedido ajustado: a água grátis usa o galão que você já tem.</div>`;
      h += `</div>`;
      shGuarda.innerHTML = h;
      shGuarda.classList.remove("hidden");
      const bAj = shGuarda.querySelector("[data-aj]");
      if (bAj) bAj.onclick = () => {
        atual.produto = produtoPorId(sug.id); atual.qtd = sug.qtd; atual.galao = null; atual.ajustado = true;
        atualizarSheet(); toast("Pedido ajustado ✅");
      };
    } else { shGuarda.classList.add("hidden"); shGuarda.innerHTML = ""; }

    const pr = $("#shPremio");
    const linhas = [];
    if (c.credito) linhas.push(`🎁 + ${plural(c.credito, "Água 20L grátis vai junto", "Águas 20L grátis vão junto")} (sem custo)`);
    if (c.novas && atual.novasAgora === true) linhas.push(`🎉 + ${plural(c.novasJunto, "Água 20L grátis do cartão vai junto", "Águas 20L grátis do cartão vão junto")} (sem custo)`);
    if (c.novas && atual.novasAgora === false) {
      linhas.push(`📦 ${c.guardar === 1 ? "1 água grátis fica guardada" : c.guardar + " águas grátis ficam guardadas"} para a próxima compra`);
      if (c.novasJunto) linhas.push(`🎉 + ${plural(c.novasJunto, "Água 20L grátis vai junto", "Águas 20L grátis vão junto")} agora`);
    }
    pr.innerHTML = linhas.join("<br>");
    pr.classList.toggle("hidden", !linhas.length);

    const si = $("#shSelos");
    si.textContent = `💧 Este pedido vale ${plural(c.aguas, "selo", "selos")} no cartão da água (após a entrega) • água grátis não ganha selo`;
    si.classList.toggle("hidden", !(fidAtiva() && c.aguas > 0));

    // --- Perguntas: cartão completo (agora ou guardar) e galão da água guardada ---
    const qNovas = precisaEscolherNovas(c);
    if (!qGalao) atual.galao = null;
    let h = "";
    if (qNovas) {
      h += `<div class="bloco-q cartao"><b>🎉 Este pedido completa o seu cartão fidelidade!</b><br>
        Você ganha <b>${plural(c.novas, "água 20L grátis", "águas 20L grátis")}</b> (a mais, sem custo). Como prefere receber?
        <div class="opcoes">
          <button type="button" data-n="agora" class="${atual.novasAgora === true ? "on" : ""}">💧 Agora<br><small>tenho +${plural(c.novas, "galão vazio", "galões vazios")}</small></button>
          <button type="button" data-n="depois" class="${atual.novasAgora === false ? "on nao" : ""}">📦 Na próxima compra<br><small>não tenho ${c.novas === 1 ? "o galão" : "os galões"}</small></button>
        </div>
        ${atual.novasAgora === false ? `<div class="aviso-ok">📦 ${c.guardar === 1 ? "Fica guardada" : `Ficam ${c.guardar} guardadas`} na loja e ${c.guardar === 1 ? "vai" : "vão"} junto na sua próxima compra.<br>⚠️ Não ${c.guardar === 1 ? "poderá" : "poderão"} ser guardada${c.guardar === 1 ? "" : "s"} de novo: na próxima compra, peça ${c.guardar === 1 ? "1 água a menos" : `${c.guardar} águas a menos`} ou separe galões a mais.</div>` : ""}
      </div>`;
    }
    if (c.galoes > 0) {
      h += `💧 Separe <b>${plural(c.galoes, "galão vazio", "galões vazios")}</b> para a troca${qNovas && atual.novasAgora === null ? " (depende da sua escolha acima)" : ""}`;
    }
    if (qGalao) {
      h += `<div class="bloco-q"><b>Você vai ter ${plural(c.galoes, "galão vazio", "galões vazios")} na entrega?</b>
        <div class="opcoes">
          <button type="button" data-g="sim" class="${atual.galao === "sim" ? "on" : ""}">✅ Sim, tenho</button>
          <button type="button" data-g="nao" class="${atual.galao === "nao" ? "on ruim" : ""}">❌ Não tenho</button>
        </div>
        ${atual.galao === "nao" ? `<div class="aviso-nao">⚠️ A água guardada não pode ser guardada de novo.<br>${sugestao(atual.produto, atual.qtd, c.credito) && !atual.ajustado ? "Use o botão <b>👉 Ajustar meu pedido</b> acima." : "Separe o galão antes de pedir. Se enviar assim, a loja vai combinar com você antes de confirmar."}</div>` : ""}
      </div>`;
    }
    shGaloes.className = "galoes-info" + (qNovas || qGalao ? " alerta" : "");
    shGaloes.innerHTML = h;
    shGaloes.classList.toggle("hidden", !h);
    shGaloes.querySelectorAll("button[data-n]").forEach((b) => {
      b.onclick = () => { atual.novasAgora = b.dataset.n === "agora"; atual.galao = null; atualizarSheet(); };
    });
    shGaloes.querySelectorAll("button[data-g]").forEach((b) => {
      b.onclick = () => { atual.galao = b.dataset.g; atualizarSheet(); };
    });

    const bE = $("#btnEnviar");
    const falta = (qNovas && atual.novasAgora === null) ? "☝️ Escolha como receber a água grátis"
      : (qGalao && !atual.galao) ? "☝️ Responda sobre o galão vazio" : "";
    bE.disabled = !!falta;
    bE.textContent = falta || "Pedir pelo WhatsApp";
  }
  // ---------- Troco obrigatório no Dinheiro ----------
  function atualizarTroco() {
    const t = $("#troco");
    const falta = atual.pag === "DINHEIRO" && !t.value.trim();
    t.classList.toggle("piscar", falta);
    if (!falta) t.classList.remove("erro");
  }
  $("#troco").addEventListener("input", atualizarTroco);
  function exigirTroco() {
    const t = $("#troco");
    t.classList.remove("erro"); void t.offsetWidth; t.classList.add("erro");
    t.scrollIntoView({ block: "center", behavior: "smooth" });
    t.focus();
    toast("💵 Pagamento em dinheiro: informe o troco para quanto.");
  }
  $("#mais").onclick = () => { if (atual.qtd < qtdMax()) { atual.qtd++; atual.ajustado = false; } atualizarSheet(); };
  $("#menos").onclick = () => { if (atual.qtd > 1) { atual.qtd--; atual.ajustado = false; } atualizarSheet(); };
  $("#fundo").onclick = fecharSheet;
  $("#btnCancelar").onclick = fecharSheet;
  $("#btnEnviar").onclick = () => enviar({ ...atual, obs: $("#obs").value.trim(), troco: $("#troco").value.trim() }, true);

  // ---------- Envio: registra na planilha + abre WhatsApp ----------
  async function enviar({ produto, qtd, pag, obs, troco, galao, novasAgora }, daTela) {
    if (!produto) return toast("Produto indisponível.");
    if (pag === "DINHEIRO" && !String(troco || "").trim()) {
      if (!daTela) return abrirSheet(produto.id, qtd, "DINHEIRO");
      return exigirTroco();
    }
    if (enviando) return;
    enviando = true;

    if (temApi()) {
      const antes = calcularPedido(produto, qtd, novasAgora).total;
      const btn = $("#btnEnviar"); btn.disabled = true;
      await Promise.race([carregarCatalogo(), espera(4000)]);
      btn.disabled = false;
      produto = produtoPorId(produto.id);
      if (!produto) { enviando = false; fecharSheet(); return toast("Produto indisponível no momento."); }
      const depois = calcularPedido(produto, qtd, novasAgora).total;
      if (daTela && Math.abs(antes - depois) > 0.009) {
        enviando = false; atual.produto = produto; atualizarSheet();
        return toast(`Preço atualizado: total ${brl(depois)}. Confira e toque em Pedir novamente.`);
      }
    }

    const calc = calcularPedido(produto, qtd, novasAgora);
    // Com água guardada ou cartão completando, o pedido passa SEMPRE pela tela (orientação + perguntas)
    if ((precisaEscolherNovas(calc) && novasAgora == null) || (precisaConfirmarGalao(calc) && !galao)) {
      enviando = false;
      if (!daTela) abrirSheet(produto.id, qtd); else atualizarSheet();
      return toast("Você tem água grátis: confira as orientações antes de pedir.");
    }
    // Resposta do cliente sobre o galão: vai SEMPRE na observação para o painel da loja
    let marcaGalao = "";
    if (precisaConfirmarGalao(calc)) {
      marcaGalao = galao === "sim"
        ? `✅ Cliente confirmou ter ${plural(calc.galoes, "galão vazio", "galões vazios")}`
        : `⚠️ Cliente NÃO tem galão vazio para a água grátis guardada`;
    } else if (calc.novas > 0 && novasAgora === true) {
      marcaGalao = `✅ Cliente confirmou ter ${plural(calc.galoes, "galão vazio", "galões vazios")} (recebe a água grátis agora)`;
    } else if (calc.novas > 0 && novasAgora === false) {
      marcaGalao = `📦 Cliente sem galão extra: água grátis guardada p/ próxima compra`;
    }

    const codigo = (Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4)).toUpperCase();
    const c = cliente;

    const linhas = [
      `🛒 *NOVO PEDIDO #${codigo}*`,
      ``,
      `*${qtd}x ${produto.nome}* — ${brl(calc.total)}`,
      calc.credito ? `🎁 *+ ${plural(calc.credito, "Água 20L grátis", "Águas 20L grátis")} junto — ${calc.credito === 1 ? "estava guardada" : "estavam guardadas"} (sem custo)*` : null,
      calc.novas ? `🎉 *Este pedido completa o cartão fidelidade: ${plural(calc.novas, "água grátis", "águas grátis")}*` : null,
      calc.novasJunto ? `🎁 *+ ${plural(calc.novasJunto, "Água 20L grátis", "Águas 20L grátis")} junto agora (sem custo)*` : null,
      calc.guardar ? `📦 *${calc.guardar === 1 ? "1 água grátis guardada" : calc.guardar + " águas grátis guardadas"} para a próxima compra (cliente sem galão extra)*` : null,
      `💰 *Total a pagar: ${brl(calc.total)}*`,
      calc.galoes ? `💧 Galões vazios para troca: ${calc.galoes}` : null,
      marcaGalao ? `*${marcaGalao}*` : null,
      `💳 Pagamento: ${pag}${pag === "DINHEIRO" && troco ? ` (troco p/ ${troco})` : ""}`,
      pag === "PIX-CNPJ" && L.chavePix ? `(Pix da loja: ${L.chavePix})` : null,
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

    const ex = calc.extraJunto;
    const hist = ler(K.hist, []);
    hist.unshift({ codigo, id: produto.id,
      nome: produto.nome + (ex ? ` + ${plural(ex, "Água grátis", "Águas grátis")}` : "") +
        (calc.guardar ? ` (${calc.guardar} grátis guardada${calc.guardar > 1 ? "s" : ""})` : ""),
      qtd, pag, total: calc.total, data: Date.now(),
      status: temApi() ? "Novo" : "", aguas: calc.aguas + ex, gratis: ex, extra: ex, guardada: calc.guardar, novas: calc.novas });
    gravar(K.hist, hist.slice(0, 50));

    if (calc.consumidas || calc.credito) {
      const f = fid();
      f.premiosUsados = (Number(f.premiosUsados) || 0) + calc.consumidas;
      f.guardadas = Math.max(0, (Number(f.guardadas) || 0) - calc.credito);
      gravar(K.fid, f);
    }

    fecharSheet();
    renderHome();

    if (temApi()) {
      const obsPlanilha = [marcaGalao, obs].filter(Boolean).join(" | ");
      const fila = ler(K.fila, []);
      fila.push({ codigo, id: produto.id, nome: produto.nome, qtd, pag, troco, obs: obsPlanilha,
        novasAgora: calc.novas ? novasAgora !== false : undefined,
        consumidas: calc.consumidas, credito: calc.credito, totalApp: calc.total });
      gravar(K.fila, fila);
      toast("Registrando pedido...");
      await Promise.race([enviarFila(), espera(8000)]);
      if (ler(K.fila, []).some((x) => x.codigo === codigo)) {
        enviando = false;
        toast("PEDIDO AINDA NÃO CONFIRMADO NA LOJA. VERIFIQUE A CONEXÃO E TENTE SINCRONIZAR.");
        return;
      }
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
        h.gratis ? `🎁 ${plural(h.gratis, "água grátis", "águas grátis")} junto (cartão fidelidade)` : null,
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
    let extra = p.aguas > 0 ? `<br>💧 Separe ${plural(p.aguas, "galão vazio", "galões vazios")} para a troca.` : "";
    if (p.guardada > 0) extra += `<br>📦 ${p.guardada === 1 ? "1 água grátis ficará guardada" : p.guardada + " águas grátis ficarão guardadas"} para a sua próxima compra.`;
    if (p.status === "Novo") {
      t.innerHTML = `⏳ <b></b> aguardando confirmação da loja.${extra}<br>Não conseguiu enviar a mensagem no WhatsApp? Reenvie ou cancele:`;
      t.querySelector("b").textContent = `Pedido ${p.qtd}x ${p.nome}`;
      box.append(t, botoesPendente(p.codigo));
    } else if (p.status === "Confirmado") {
      t.innerHTML = `✅ <b></b> confirmado pela loja!<br>🛵 Previsão de entrega: ${L.tempoEntrega}.${extra}`;
      t.querySelector("b").textContent = `Pedido ${p.qtd}x ${p.nome}`;
      box.append(t);
    } else {
      t.innerHTML = `🛵 <b></b> saiu para entrega e está a caminho!${extra}`;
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
