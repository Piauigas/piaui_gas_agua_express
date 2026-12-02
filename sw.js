// A cada publicação, troque a versão AQUI e o "?v=" no index.html/loja.html
const VERSAO = "gas-agua-v26";
const ARQUIVOS = ["./", "./index.html", "./loja.html", "./manifest.json",
  "./style.css?v=26", "./config.js?v=26", "./app.js?v=26", "./loja.js?v=26",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-512-maskable.png",
  "./icons/apple-touch-icon.png", "./icons/favicon-48.png"];

// Instala baixando tudo direto do servidor (ignora o cache do navegador)
self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(VERSAO)
      .then((c) => Promise.all(ARQUIVOS.map((u) =>
        fetch(u, { cache: "reload" }).then((r) => { if (r.ok) return c.put(u, r); }).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

// Apaga versões antigas e assume todas as abas abertas
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Rede primeiro (sempre a versão mais nova); cache só se estiver offline
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      let r = await fetch(url.href, { cache: "no-store", credentials: "same-origin" });
      if (r.redirected) r = new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers });
      if (r.ok) { const c = await caches.open(VERSAO); c.put(req, r.clone()); }
      return r;
    } catch {
      const cache = await caches.match(req) || await caches.match(req, { ignoreSearch: true });
      if (cache) return cache;
      if (req.mode === "navigate") return caches.match("./index.html");
      throw new Error("offline");
    }
  })());
});
