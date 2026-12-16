// Rede primeiro (pega atualizações), cache como reserva para abrir sem internet.
const C = 'ganhos-v2';
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'nuvem.js']))));
self.addEventListener('fetch', e => {
  // Só arquivos do próprio app; Firebase/Google seguem direto (conexão contínua do banco não pode passar pelo cache).
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request)));
});
