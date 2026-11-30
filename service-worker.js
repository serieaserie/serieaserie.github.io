// Service worker: guarda o app no aparelho para funcionar offline.
// Ao publicar uma nova versão do index.html, mude o número abaixo.
// O endereço pode ser dividido com outros apps: só mexe nos caches que começam com o próprio nome.
const PREFIXO = 'serie-a-serie-';
const VERSAO = PREFIXO + '1.0.0';
const CACHE_FONTES = PREFIXO + 'fontes';
const ARQUIVOS = ['./', './index.html', './manifest.webmanifest', './icone-192.png', './icone-512.png'];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(nomes.filter(n => n.startsWith(PREFIXO) && n !== VERSAO && n !== CACHE_FONTES).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Se outro app do mesmo endereço apagar o cache, repõe os arquivos que faltarem
async function repor() {
  const cache = await caches.open(VERSAO);
  const faltam = [];
  for (const a of ARQUIVOS) if (!(await cache.match(a))) faltam.push(a);
  if (faltam.length) await cache.addAll(faltam).catch(() => {});
}

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Fontes do Google: usa a cópia guardada e atualiza em segundo plano
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    ev.respondWith(caches.open(CACHE_FONTES).then(async cache => {
      const guardada = await cache.match(req);
      const rede = fetch(req).then(resp => { if (resp.ok || resp.type === 'opaque') cache.put(req, resp.clone()); return resp; }).catch(() => guardada);
      return guardada || rede;
    }));
    return;
  }

  // Arquivos do app: primeiro o que está guardado; páginas caem no index.html
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') ev.waitUntil(repor());
    ev.respondWith(caches.open(VERSAO).then(async cache => {
      const guardada = await cache.match(req, { ignoreSearch: true });
      if (guardada) return guardada;
      try { return await fetch(req); }
      catch (e) { return (req.mode === 'navigate' && await cache.match('./index.html')) || Response.error(); }
    }));
  }
});
