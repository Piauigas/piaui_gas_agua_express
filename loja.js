(() => {
  "use strict";
  const L = window.LOJA;
  const $ = (s) => document.querySelector(s);
  const KPIN = "ga_loja_pin";
  const VERSAO_SITE = "1";
  const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hora = (t) => t ? new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
  const dia = (t) => t ? new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "";
  const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const apiOk = () => !!L.apiUrl && !/COLE_AQUI/.test(L.apiUrl);
  // Aceita os nomes antigos ("Pix", "Dinheiro") e os atuais ("PIX-CNPJ", "DINHEIRO")
  const ehPix = (pag) => /^pix/i.test(String(pag || ""));
  const ehDinheiro = (pag) => /^dinheiro$/i.test(String(pag || "").trim());
  const ATIVOS = ["Novo", "Confirmado", "Saiu para entrega"];
  const DIA = 24 * 3600 * 1000;

  const css = document.createElement("style");
  css.textContent = `.tag.guardada{background:#fff1e6;color:#9a4a00;border:2px dashed #ff7a00;font-size:.92rem;display:block;text-align:center;padding:8px}
    .tag.aguardando{background:#fff1e6;color:#9a4a00;border:2px solid #ff7a00;font-size:.92rem;display:block;text-align:center;padding:8px;margin-bottom:6px}
    .tag.trava{background:#fde8e8;color:#a61b1b;border:2px solid #d93025;font-size:.9rem;display:block;text-align:center;padding:8px}
    .tag.lembrete{background:#e8f1ff;color:#0b5ed7;border:2px solid #0b5ed7;font-size:.9rem;display:block;text-align:center;padding:8px}
    .tag.galaook{background:#e9f9ef;color:#137a3c;border:2px solid #1fa855;font-size:.9rem;display:block;text-align:center;padding:8px}
    .tag.extra{background:#e9f9ef;color:#137a3c;border:2px dashed #1fa855;font-size:.95rem;display:block;text-align:center;padding:8px}
    .galoes{display:inline-block;background:#eef2f8;border-radius:8px;padding:3px 9px;font-weight:700;margin-top:6px}
    .bts .guardar{background:#ff7a00;color:#fff}
    .bts .perguntar{background:#fff;color:#0b5ed7;border:2px solid #0b5ed7}
    .ped.Guardada{border-left-color:#ff7a00!important;opacity:1!important}`;
  document.head.appendChild(css);

  $("#lojaNome").textContent = L.nome + " • versão " + VERSAO_SITE;
  document.title = "Painel — " + L.nome;

  let pin = localStorage.getItem(KPIN) || "";
  let pedidos = [];
  let meta = L.fidelidade.meta;
  let aba = "ativos";
  let conhecidos = null;
  let timer = null;
  let ocupado = false;

  async function api(body) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 20000);
    try {
      const r = await fetch(L.apiUrl, {
        method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(Object.assign({ pin }, body)), signal: ctrl.signal
      });
      return await r.json();
    } finally { clearTimeout(t); }
  }

  $("#formLogin").addEventListener("submit", async (e) => {
    e.preventDefault();
    pin = $("#pin").value.trim();
    $("#loginMsg").textContent = "Verificando...";
    const ok = await carregar(true);
    if (ok) { localStorage.setItem(KPIN, pin); abrirPainel(); }
  });

  $("#btnSair").onclick = () => {
    if (!confirm("Sair do painel?")) return;
    localStorage.removeItem(KPIN); pin = ""; clearInterval(timer);
    $("#telaPainel").classList.add("hidden"); $("#btnSair").classList.add("hidden");
    $("#telaLogin").classList.remove("hidden"); $("#pin").value = "";
  };

  function abrirPainel() {
    $("#telaLogin").classList.add("hidden");
    $("#telaPainel").classList.remove("hidden");
    $("#btnSair").classList.remove("hidden");
    $("#btnSom").classList.toggle("hidden", !!audioCtx);
    clearInterval(timer);
    timer = setInterval(() => { if (!ocupado) carregar(false); }, 20000);
  }

  async function carregar(doLogin) {
    if (!apiOk()) { $("#loginMsg").textContent = "Configure o apiUrl no config.js."; return false; }
    try {
      const r = await api({ acao: "loja_listar" });
      if (!r.ok) {
        if (r.erro === "pin_invalido" || r.erro === "bloqueado") {
          const msg = r.erro === "bloqueado" ? "Muitas tentativas erradas. Aguarde 15 minutos." : "PIN incorreto.";
          if (!doLogin) { localStorage.removeItem(KPIN); location.reload(); }
          $("#loginMsg").textContent = msg;
        } else $("#loginMsg").textContent = "Erro: " + r.erro;
        return false;
      }
      aplicar(r);
      $("#statusCon").textContent = "Atualizado às " + new Date().toLocaleTimeString("pt-BR") + " • atualiza sozinho a cada 20 s";
      return true;
    } catch {
      $("#statusCon").textContent = "⚠️ Sem conexão. Tentando de novo...";
      if (doLogin) $("#loginMsg").textContent = "Sem conexão com a planilha.";
      return false;
    }
  }

  function aplicar(r) {
    pedidos = r.pedidos || [];
    if (r.meta) meta = r.meta;
    const novos = pedidos.filter((p) => p.status === "Novo").map((p) => p.codigo);
    if (conhecidos) {
      const chegaram = novos.filter((c) => !conhecidos.has(c));
      if (chegaram.length) alertar(chegaram.length);
    }
    conhecidos = new Set(novos);
    render();
  }

  let audioCtx = null;
  $("#btnSom").onclick = () => {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); bip(); } catch {}
    $("#btnSom").classList.add("hidden");
  };
  function bip() {
    if (!audioCtx) return;
    [0, 0.25, 0.5].forEach((t) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.25, audioCtx.currentTime + t);
      o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.15);
    });
  }
  function alertar(n) {
    bip();
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    toast(`🔔 ${n} pedido(s) novo(s)!`);
    document.title = `(${n}) Novo pedido — Painel`;
    setTimeout(() => (document.title = "Painel — " + L.nome), 8000);
  }

  const recente = (p) => p.recente !== undefined ? p.recente : Date.now() - p.data < DIA;
  const FILTROS = {
    ativos: { nome: "Em andamento", f: (p) => ATIVOS.includes(p.status) },
    novos: { nome: "Novos", f: (p) => p.status === "Novo" },
    rota: { nome: "Em rota", f: (p) => p.status === "Saiu para entrega" },
    guardadas: { nome: "💧 Grátis guardadas", f: (p) => !!p.guardadaPendente },
    finalizados: { nome: "Finalizados 24h", f: (p) => ["Entregue", "Cancelado"].includes(p.status) && recente(p) }
  };

  $("#busca").addEventListener("input", render);

  function render() {
    const abas = $("#abas"); abas.innerHTML = "";
    Object.entries(FILTROS).forEach(([k, v]) => {
      const n = pedidos.filter(v.f).length;
      if (k === "guardadas" && !n && aba !== "guardadas") return;
      const b = document.createElement("button");
      b.className = "aba" + (k === aba ? " on" : "");
      b.innerHTML = esc(v.nome) + (n && k !== "finalizados" ? `<span class="n">${n}</span>` : "");
      b.onclick = () => { aba = k; render(); };
      abas.appendChild(b);
    });

    const q = $("#busca").value.trim().toLowerCase();
    let lista = pedidos.filter(FILTROS[aba].f);
    if (q) lista = pedidos.filter((p) => (p.codigo + " " + p.cliente + " " + p.tel).toLowerCase().includes(q));
    if (aba !== "finalizados" && aba !== "guardadas" && !q) lista = lista.slice().sort((a, b) => a.data - b.data);

    const box = $("#lista");
    if (!lista.length) { box.innerHTML = `<div class="vazio">Nenhum pedido aqui.</div>`; return; }
    box.innerHTML = lista.map(card).join("");
    box.querySelectorAll("button[data-st]").forEach((b) => {
      b.onclick = () => mudar(b.dataset.cod, b.dataset.tel, b.dataset.st, b);
    });
    box.querySelectorAll("button[data-guardar]").forEach((b) => {
      b.onclick = () => guardar(b.dataset.cod, b.dataset.tel, b.dataset.guardar, b);
    });
    box.querySelectorAll("button[data-perg]").forEach((b) => {
      b.onclick = () => perguntarGalao(b.dataset.cod, b.dataset.tel);
    });
    box.querySelectorAll("button[data-zap]").forEach((b) => {
      b.onclick = () => window.open(`https://wa.me/55${b.dataset.zap}`, "_blank");
    });
  }

  const gratisTotal = (p) => (p.gratis || 0) + (p.extra || 0);
  const gratisEntregue = (p) => Math.max(0, gratisTotal(p) - (p.adiada || 0));
  const extraEntregue = (p) => Math.max(0, (p.extra || 0) - (p.adiada || 0));
  const galoesEntregar = (p) => Math.max(0, (p.aguas || 0) + (p.extra || 0) - (p.adiada || 0));
  const escolheuProxima = (p) => /p\/ próxima compra/.test(p.obs || "");
  const levaGuardada = (p) => ATIVOS.includes(p.status) && p.vemDeGuardada > 0 && extraEntregue(p) > 0;
  const galaoResp = (p) => /Cliente confirmou ter/i.test(p.obs || "") ? "sim"
    : /NÃO tem galão vazio/i.test(p.obs || "") ? "nao" : "";

  // Orientação para a atendente: como encaixar a água guardada no pedido
  function orientacao(p) {
    const n = p.vemDeGuardada, fim = " Cancele e peça para o cliente refazer o pedido.";
    if (p.produtoId === "agua" && p.qtd - n >= 1) return `Se o cliente só tiver ${p.qtd} galões: o certo é pedir <b>${p.qtd - n} águas</b> (+${n} grátis = ${p.qtd}).` + fim;
    if (p.produtoId === "1gas1agua" && p.qtd === 1) return `Se o cliente só tiver 1 galão: o certo é pedir <b>só o Gás</b> (a grátis usa o galão).` + fim;
    if (p.produtoId === "1gas2agua" && p.qtd === 1) return (n >= 2 ? `Se o cliente só tiver 2 galões: o certo é pedir <b>só o Gás</b>.` : `Se o cliente só tiver 2 galões: o certo é pedir o <b>Combo 1 Gás + 1 Água</b>.`) + fim;
    if (p.produtoId === "gas") return `O cliente precisa de ${plural(n, "galão vazio", "galões vazios")} para a água grátis.`;
    return "";
  }

  function infoCartao(p) {
    if (!L.fidelidade.ativo) return "";
    const ativo = ATIVOS.includes(p.status);
    const ex = extraEntregue(p);
    let h = "";

    if (p.novas > 0) {
      const escolha = escolheuProxima(p)
        ? `Cliente escolheu receber <b>na próxima compra</b> (não tem galão a mais).`
        : `Cliente escolheu receber <b>agora</b>: levar junto.`;
      h += `<span class="tag completa">🎉 Este pedido COMPLETA o cartão: ${plural(p.novas, "água grátis ganha", "águas grátis ganhas")}.<br>${escolha}</span>`;
    }

    if (levaGuardada(p)) {
      const g = galaoResp(p), n = galoesEntregar(p), desde = p.guardadaDesde ? " (guardada desde " + dia(p.guardadaDesde) + ")" : "";
      const ori = orientacao(p);
      if (g === "sim") h += `<span class="tag galaook">✅ Cliente confirmou no app que tem ${plural(n, "galão vazio", "galões vazios")}${desde}.</span>`;
      else if (g === "nao") h += `<span class="tag trava">⚠️ Cliente informou que NÃO tem o galão para a água grátis guardada${desde}.<br>${ori || "Combine com o cliente ANTES de confirmar."}</span>`;
      else h += `<span class="tag lembrete">💧 ${p.vemDeGuardada === 1 ? "A água grátis extra estava GUARDADA" : `As ${p.vemDeGuardada} águas grátis extras estavam GUARDADAS`}${desde}.<br><b>Antes de confirmar</b>, verifique se o cliente tem ${plural(n, "galão vazio", "galões vazios")}.${ori ? "<br>" + ori : ""}</span>`;
    }

    if (ex > 0) {
      h += `<span class="tag extra">🎁 + ${plural(ex, "ÁGUA 20L GRÁTIS", "ÁGUAS 20L GRÁTIS")} — LEVAR JUNTO<br>(cartão fidelidade • sem custo • não está no total)</span>`;
    }
    const gDesc = Math.max(0, (p.gratis || 0));
    if (gDesc > 0) h += `<span class="tag gratis">🎁 ${plural(gDesc, "ÁGUA GRÁTIS", "ÁGUAS GRÁTIS")} (desconto, pedido antigo)</span>`;

    if (p.adiada > 0) {
      if (p.guardadaPendente) {
        h += `<span class="tag guardada">💧 ${plural(p.adiada, "ÁGUA GRÁTIS GUARDADA", "ÁGUAS GRÁTIS GUARDADAS")} — AINDA NÃO ${p.adiada === 1 ? "ENTREGUE" : "ENTREGUES"}<br>${p.adiada === 1 ? "Vai" : "Vão"} junto na próxima compra do cliente (gás ou água).</span>`;
      } else if (p.status === "Entregue") {
        h += `<span class="tag premio">✅ ${p.adiada === 1 ? "Água grátis guardada já foi entregue" : "Águas grátis guardadas já foram entregues"} em outro pedido</span>`;
      } else {
        h += `<span class="tag guardada">💧 ${plural(p.adiada, "ÁGUA GRÁTIS GUARDADA", "ÁGUAS GRÁTIS GUARDADAS")}: NÃO entregar agora.<br>${p.adiada === 1 ? "Vai" : "Vão"} junto na próxima compra do cliente.</span>`;
      }
    }

    if (ativo && gratisEntregue(p) > 0 && !(p.maxGuardar > (p.adiada || 0)) && (p.adiada || 0) === 0) {
      if (p.vemDeGuardada > 0) {
        h += `<span class="tag trava">🔒 Não pode guardar de novo: ${p.vemDeGuardada === 1 ? "esta água grátis já foi guardada" : "estas águas grátis já foram guardadas"}${p.guardadaDesde ? " em " + dia(p.guardadaDesde) : ""}.<br>Precisa${p.vemDeGuardada === 1 ? "" : "m"} ser entregue${p.vemDeGuardada === 1 ? "" : "s"} neste pedido.</span>`;
      } else if (p.outrasGuardadas > 0) {
        h += `<span class="tag trava">🔒 O cliente já tem água grátis guardada (não acumula).<br>A grátis deste pedido precisa ser entregue.</span>`;
      }
    }

    if (ativo && !gratisTotal(p) && p.guardadasCliente > 0) {
      h += `<span class="tag lembrete">💧 Cliente tem ${plural(p.guardadasCliente, "água grátis guardada", "águas grátis guardadas")}${p.guardadasClienteDesde ? " desde " + dia(p.guardadasClienteDesde) : ""}.</span>`;
    }

    if (p.premioAntigo) h += `<br><span class="tag premio">🎁 Pedido antigo com prêmio fidelidade</span>`;
    if ((p.aguas || p.cartao) && !p.guardadaPendente) {
      const extra = ativo && p.pagas ? ` • +${plural(p.pagas, "selo", "selos")} ao entregar` : "";
      h += `<br><span class="tag cartao">💧 Cartão do cliente: ${p.cartao}/${meta}${extra}</span>`;
    }
    return h;
  }

  function linhaProduto(p) {
    const ex = extraEntregue(p);
    return `${p.qtd}x ${esc(p.produto)}${ex ? ` <span style="color:#137a3c">+ ${plural(ex, "Água grátis", "Águas grátis")}</span>` : ""} — ${brl(p.total)}`;
  }

  function linhaGaloes(p) {
    const g = galoesEntregar(p);
    if (!g) return "";
    return `<span class="galoes">💧 Água a entregar: ${g} • trocar ${plural(g, "galão vazio", "galões vazios")}</span><br>`;
  }

  function card(p) {
    let cls = p.status === "Saiu para entrega" ? "Saiu" : p.status;
    const zap = `<button class="zap" data-zap="${esc(String(p.tel).replace(/\D/g, ""))}">💬 WhatsApp</button>`;

    if (p.guardadaPendente) {
      cls += " Guardada";
      const dias = Math.floor((Date.now() - p.data) / DIA);
      return `<div class="ped ${cls}">
        <span class="tag aguardando">⏳ Cliente tem ${plural(p.adiada, "água grátis", "águas grátis")} para receber${dias >= 1 ? ` (há ${plural(dias, "dia", "dias")})` : ""}<br>${p.adiada === 1 ? "Vai" : "Vão"} junto na próxima compra (gás ou água)</span>
        <div class="l1"><span class="cod">#${esc(p.codigo)}</span><span class="badge Entregue">Entregue</span></div>
        <div class="hora">${hora(p.data)}</div>
        <div class="prod">${p.qtd}x ${esc(p.produto)} — ${brl(p.total)}</div>
        <div class="info">
          👤 ${esc(p.cliente)} • ${esc(p.tel)}<br>
          📍 ${esc(p.end)}${p.mapa ? ` • <a href="${esc(p.mapa)}" target="_blank" rel="noopener">Abrir mapa</a>` : ""}
          ${infoCartao(p)}
        </div>
        <div class="bts">${zap}</div>
      </div>`;
    }

    const btn = (st, txt, c) => `<button class="${c}" data-st="${st}" data-cod="${esc(p.codigo)}" data-tel="${esc(p.tel)}">${txt}</button>`;
    let bts = "";
    if (p.status === "Novo" && levaGuardada(p) && galaoResp(p) !== "sim") {
      bts += `<button class="perguntar full" data-perg="1" data-cod="${esc(p.codigo)}" data-tel="${esc(p.tel)}">❓ Perguntar ao cliente se tem o galão</button>`;
    }
    if (p.status === "Novo") bts += btn("Confirmado", "✅ Confirmar e avisar cliente", "confirmar full") + btn("Cancelado", "✖ Cancelar", "cancelar") + zap;
    else if (p.status === "Confirmado") bts += btn("Saiu para entrega", "🛵 Saiu p/ entrega e avisar", "saiu full") + btn("Entregue", "📦 Entregue", "entregue") + btn("Cancelado", "✖ Cancelar", "cancelar") + zap;
    else if (p.status === "Saiu para entrega") bts += btn("Entregue", "📦 Entregue", "entregue full") + btn("Cancelado", "✖ Cancelar", "cancelar") + zap;
    else bts += btn("Confirmado", "↩ Reabrir pedido", "cancelar full");

    if (ATIVOS.includes(p.status) && gratisTotal(p) > 0) {
      const g = (acao, txt, c) => `<button class="${c}" data-guardar="${acao}" data-cod="${esc(p.codigo)}" data-tel="${esc(p.tel)}">${txt}</button>`;
      if (gratisEntregue(p) > 0 && p.maxGuardar > (p.adiada || 0) && galaoResp(p) !== "sim") bts += g("guardar", "💧 Cliente sem galão: guardar grátis", "guardar full");
      if (p.adiada > 0) bts += g("desfazer", "↩ Cliente tem galão: entregar grátis agora", "cancelar full");
    }

    return `<div class="ped ${cls}">
      <div class="l1"><span class="cod">#${esc(p.codigo)}</span><span class="badge ${cls}">${esc(p.status)}</span></div>
      <div class="hora">${hora(p.data)}</div>
      <div class="prod">${linhaProduto(p)}</div>
      <div class="info">
        ${linhaGaloes(p)}
        💳 ${esc(p.pag)}${p.troco ? " • troco p/ " + esc(p.troco) : ""}<br>
        👤 ${esc(p.cliente)} • ${esc(p.tel)}<br>
        📍 ${esc(p.end)}${p.mapa ? ` • <a href="${esc(p.mapa)}" target="_blank" rel="noopener">Abrir mapa</a>` : ""}
        ${p.obs ? `<br>📝 ${esc(p.obs)}` : ""}
        ${infoCartao(p)}
      </div>
      <div class="bts">${bts}</div>
    </div>`;
  }

  function mensagemCliente(p, status) {
    const nome = String(p.cliente || "").split(" ")[0];
    const item = `${p.qtd}x ${p.produto}`;
    const ex = extraEntregue(p);
    const galoes = galoesEntregar(p);
    let txt;
    if (status === "Confirmado") {
      txt = `✅ Olá ${nome}! Seu pedido #${p.codigo} (${item}) foi CONFIRMADO.\n🛵 Previsão de entrega: ${L.tempoEntrega}.`;
    } else {
      txt = `🛵 Olá ${nome}! Seu pedido #${p.codigo} (${item}) SAIU PARA ENTREGA e já está a caminho.`;
    }
    if (p.novas > 0 && status === "Confirmado") txt += `\n🎉 Este pedido completou o seu cartão fidelidade!`;
    if (ex > 0 && status === "Confirmado") txt += `\n🎁 + ${plural(ex, "Água 20L grátis vai junto", "Águas 20L grátis vão junto")} (sem custo).`;
    if (galoes > 0) txt += `\n💧 Separe ${plural(galoes, "galão vazio", "galões vazios")} para a troca.`;
    if (p.adiada > 0 && status === "Confirmado") txt += `\n📦 ${p.adiada === 1 ? "1 água grátis ficou guardada" : p.adiada + " águas grátis ficaram guardadas"}: ${p.adiada === 1 ? "vai" : "vão"} junto na sua próxima compra. Dica: na próxima, peça ${p.adiada === 1 ? "1 água a menos" : p.adiada + " águas a menos"} para usar os galões que já tem.`;
    if (status === "Confirmado") txt += `\n💰 Total: ${brl(p.total)}`;
    if (ehPix(p.pag) && L.chavePix && status === "Confirmado") txt += `\n💳 Pix: ${L.chavePix}`;
    if (ehDinheiro(p.pag) && p.troco) txt += `\n💵 Levaremos troco para ${p.troco}.`;
    txt += `\nObrigado! — ${L.nome}`;
    return txt;
  }

  function mensagemPerguntaGalao(p) {
    const nome = String(p.cliente || "").split(" ")[0];
    const n = galoesEntregar(p), vem = p.vemDeGuardada;
    let dica = "";
    if (p.produtoId === "agua" && p.qtd - vem >= 1) dica = `\nSe tiver só ${p.qtd}, posso trocar seu pedido para ${p.qtd - vem} águas (+${vem} grátis = ${p.qtd}).`;
    else if (p.produtoId === "1gas1agua" && p.qtd === 1) dica = `\nSe tiver só 1 galão, posso trocar o combo para só o gás (a grátis usa o galão).`;
    else if (p.produtoId === "1gas2agua" && p.qtd === 1) dica = vem >= 2 ? `\nSe tiver só 2 galões, posso trocar para só o gás.` : `\nSe tiver só 2 galões, posso trocar para o Combo 1 Gás + 1 Água.`;
    return `💧 Olá ${nome}! Seu pedido #${p.codigo} (${p.qtd}x ${p.produto}) vai levar junto ${vem === 1 ? "a água grátis que estava guardada" : `as ${vem} águas grátis que estavam guardadas`}.\n` +
      `Você tem *${plural(n, "galão vazio", "galões vazios")}* para a troca?${dica}\n` +
      `⚠️ A água guardada não pode ser guardada de novo.\n— ${L.nome}`;
  }

  function mensagemGuardada(p, n) {
    const nome = String(p.cliente || "").split(" ")[0];
    return `💧 Olá ${nome}! Como você não tinha o galão vazio, ${n === 1 ? "sua água grátis ficou GUARDADA" : `suas ${n} águas grátis ficaram GUARDADAS`} na loja.\n` +
      `🎁 ${n === 1 ? "Ela vai" : "Elas vão"} junto na sua próxima compra (gás ou água), sem custo.\n` +
      `💡 Na próxima compra, peça ${n === 1 ? "1 água a menos" : n + " águas a menos"} (ou só o gás no lugar do combo) para usar os galões que você já tem.\n` +
      `⚠️ Água guardada não pode ser guardada de novo.\n` +
      `💰 O valor deste pedido não muda: ${brl(p.total)}.\nObrigado! — ${L.nome}`;
  }

  function perguntarGalao(codigo, tel) {
    const p = pedidos.find((x) => x.codigo === codigo && x.tel === tel);
    if (!p) return;
    const t = "55" + String(p.tel).replace(/\D/g, "");
    window.open(`https://wa.me/${t}?text=${encodeURIComponent(mensagemPerguntaGalao(p))}`, "_blank");
    toast("Aguarde a resposta do cliente e depois toque em ✅ Confirmar.");
  }

  function mudar(codigo, tel, status, botao) {
    if (ocupado) return;
    const p = pedidos.find((x) => x.codigo === codigo && x.tel === tel);
    if (!p) return;
    if (status === "Cancelado" && !confirm(`Cancelar o pedido #${codigo}?`)) return;

    if (status === "Confirmado" && p.status === "Novo" && levaGuardada(p)) {
      const g = galaoResp(p), n = galoesEntregar(p), vem = p.vemDeGuardada;
      let msg;
      if (g === "sim") {
        msg = `✅ O cliente confirmou no app que tem ${plural(n, "galão vazio", "galões vazios")}.\n\nConfirmar o pedido #${codigo}?`;
      } else {
        const ori = orientacao(p).replace(/<[^>]+>/g, "");
        msg = `⚠️ VERIFICAÇÃO DO GALÃO VAZIO\n\nEste pedido leva ${vem === 1 ? "a água grátis que estava GUARDADA" : `as ${vem} águas grátis que estavam GUARDADAS`}.\n` +
          `Não pode ser guardada de novo.\n` +
          (g === "nao" ? `\nO cliente informou no app que NÃO tem o galão.\n` : "") +
          (ori ? `\n💡 ${ori}\n` : "") +
          `\nO cliente confirmou que tem ${plural(n, "galão vazio", "galões vazios")}?\n\n` +
          `OK = Sim, confirmar o pedido\nCancelar = Ainda não (use "❓ Perguntar ao cliente")`;
      }
      if (!confirm(msg)) return;
    }

    if (status === "Entregue") {
      let msg = `Confirmar ENTREGA do pedido #${codigo}?\nIsso marca os selos no cartão do cliente.`;
      if (gratisEntregue(p) > 0) {
        msg += `\n\n🎁 Este pedido tem ${plural(gratisEntregue(p), "água grátis", "águas grátis")} (${plural(galoesEntregar(p), "galão", "galões")} no total). O cliente tinha os galões vazios?`;
        msg += (p.maxGuardar > (p.adiada || 0) && galaoResp(p) !== "sim")
          ? `\nSe NÃO tinha, cancele aqui e toque em "💧 Cliente sem galão".`
          : `\n🔒 Esta água grátis não pode ser guardada: precisa ser entregue.`;
      }
      if (!confirm(msg)) return;
    }
    if ((status === "Confirmado" && p.status === "Novo") || status === "Saiu para entrega") {
      const t = "55" + String(p.tel).replace(/\D/g, "");
      window.open(`https://wa.me/${t}?text=${encodeURIComponent(mensagemCliente(p, status))}`, "_blank");
    }
    executar(botao, { acao: "loja_status", codigo: p.codigo, tel: p.tel, status }, `#${p.codigo}: ${status} ✅`);
  }

  function guardar(codigo, tel, acao, botao) {
    if (ocupado) return;
    const p = pedidos.find((x) => x.codigo === codigo && x.tel === tel);
    if (!p) return;
    let novoTotal;
    if (acao === "guardar") {
      const disp = Math.min(gratisEntregue(p), Math.max(0, (p.maxGuardar || 0) - (p.adiada || 0)));
      if (disp < 1) return toast("🔒 Não é possível guardar esta água grátis.");
      let n = disp;
      if (disp > 1) {
        const r = prompt(`Quantas águas grátis o cliente NÃO consegue levar (sem galão)? (1 a ${disp})`, String(disp));
        if (r === null) return;
        n = Math.floor(Number(r));
        if (!(n >= 1 && n <= disp)) return toast("Quantidade inválida.");
      } else {
        let aviso = `Cliente sem galão vazio?\n\nA água grátis NÃO será entregue agora e vai junto na PRÓXIMA compra do cliente (gás ou água).\nO valor deste pedido não muda (${brl(p.total)}).`;
        if (gratisEntregue(p) > disp) aviso += `\n\n🔒 Só ${plural(disp, "água pode", "águas podem")} ser guardada(s). As outras precisam ser entregues.`;
        aviso += `\n\n⚠️ Água guardada NÃO pode ser guardada de novo.`;
        if (!confirm(aviso)) return;
      }
      novoTotal = (p.adiada || 0) + n;
      const t = "55" + String(p.tel).replace(/\D/g, "");
      window.open(`https://wa.me/${t}?text=${encodeURIComponent(mensagemGuardada(p, novoTotal))}`, "_blank");
    } else {
      if (!confirm(`O cliente tem os galões vazios?\n\n${p.adiada === 1 ? "A água grátis guardada será entregue" : `As ${p.adiada} águas grátis guardadas serão entregues`} neste pedido.`)) return;
      novoTotal = 0;
    }
    executar(botao, { acao: "loja_guardar", codigo: p.codigo, tel: p.tel, qtd: novoTotal },
      acao === "guardar" ? `#${p.codigo}: água grátis guardada 💧` : `#${p.codigo}: grátis será entregue ✅`);
  }

  async function executar(botao, body, msgOk) {
    ocupado = true;
    const cardEl = botao.closest(".ped");
    cardEl.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      const r = await api(body);
      if (r.ok) { aplicar(r); toast(msgOk); }
      else {
        const erros = {
          credito_ja_usado: "Não dá para desfazer: a água grátis guardada já foi usada em outro pedido.",
          sem_gratis: "Este pedido não tem água grátis.",
          pedido_cancelado: "Pedido cancelado.",
          ja_foi_guardada: "🔒 Esta água grátis já foi guardada uma vez. Ela precisa ser entregue.",
          ja_tem_guardada: "🔒 O cliente já tem água grátis guardada. Não acumula: esta precisa ser entregue.",
          limite_guardadas: `🔒 Limite de ${plural(r.limite || 2, "água grátis guardada", "águas grátis guardadas")} por vez.`
        };
        toast(erros[r.erro] || "Erro: " + r.erro); carregar(false);
      }
    } catch {
      toast("Sem conexão. NADA foi salvo, tente de novo.");
      cardEl.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
    ocupado = false;
  }

  let tt;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 4500);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && pin && !ocupado && !$("#telaPainel").classList.contains("hidden")) carregar(false);
  });

  if (pin) carregar(true).then((ok) => { if (ok) abrirPainel(); });
})();
