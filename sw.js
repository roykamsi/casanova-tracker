// Service worker: rende l'app apribile anche senza rete.
//
// Strategia
// - Installazione: scarica tutti i FILE dell'app in una cache col nome della VERSIONE.
// - Richieste dell'app: prima la cache, la rete solo se manca qualcosa. Le richieste a Supabase
//   non passano di qui: i dati li gestisce la coda in IndexedDB (src/data/).
// - Nuova versione: il browser la scarica da solo (all'apertura e al ritorno in primo piano),
//   ma resta in attesa finché non tocchi "Aggiorna" in home: niente ricariche a sorpresa
//   mentre stai compilando un'interazione. Poi la vecchia cache viene cancellata.
//
// VERSIONE e FILE li scrive `npm run sw`: cambia un byte di un file → cambia la versione → aggiornamento.

// <generato da scripts/aggiorna-sw.js: non modificare a mano>
const VERSIONE = '7ada0ea1f89e';
const FILE = [
  'config.js',
  'css/app.css',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icona.svg',
  './',
  'manifest.webmanifest',
  'src/data/auth.js',
  'src/data/locale.js',
  'src/data/store.js',
  'src/data/supabase.js',
  'src/lib/backup.js',
  'src/lib/coda.js',
  'src/lib/conversazioni.js',
  'src/lib/date.js',
  'src/lib/finestra.js',
  'src/lib/giorni.js',
  'src/lib/model.js',
  'src/lib/richieste.js',
  'src/lib/scelte.js',
  'src/lib/stats.js',
  'src/lib/storico.js',
  'src/lib/uuid.js',
  'src/ui/aggiornamenti.js',
  'src/ui/dom.js',
  'src/ui/gesti.js',
  'src/ui/grafico-barre.js',
  'src/ui/grafico-linea.js',
  'src/ui/main.js',
  'src/ui/router.js',
  'src/ui/tema.js',
  'src/ui/views/conversazione.js',
  'src/ui/views/conversazioni.js',
  'src/ui/views/home.js',
  'src/ui/views/impostazioni.js',
  'src/ui/views/inserimento.js',
  'src/ui/views/login.js',
  'src/ui/views/richieste.js',
  'src/ui/views/scelte.js',
  'src/ui/views/statistiche.js',
  'src/ui/views/storico.js',
  'vendor/supabase.js',
];
// </generato>

const CACHE = `vibe-check-${VERSIONE}`;

self.addEventListener('install', (event) => {
  // cache: 'reload' salta la cache HTTP: i file arrivano davvero dal server
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILE.map((f) => new Request(f, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const nome of await caches.keys()) {
      if (nome.startsWith('vibe-check-') && nome !== CACHE) await caches.delete(nome);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'aggiorna') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // L'app ha una sola pagina: ogni navigazione riceve la pagina salvata (le schermate sono nell'#hash)
    const chiave = req.mode === 'navigate' ? './' : req;
    return (await cache.match(chiave, { ignoreSearch: true })) ?? fetch(req);
  })());
});
