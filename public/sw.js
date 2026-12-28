const prefix = 'poker-tournament-';
const cacheName = prefix + 'v13-chip-plan';
const base = new URL(self.registration.scope).pathname;

async function installApp() {
  const page = await fetch(base, { cache: 'reload' });
  if (!page.ok) throw new Error('Cannot cache tournament app');
  const html = await page.clone().text();
  const files = new Set([base + 'manifest.webmanifest', base + 'icon.svg']);
  for (const [, path] of html.matchAll(/(?:src|href)="([^"#?]+)"/g)) {
    if (path.startsWith(base)) files.add(path);
  }
  const cache = await caches.open(cacheName);
  await cache.addAll([...files].map((path) => new Request(path, { cache: 'reload' })));
  await cache.put(base, page.clone());
  await cache.put(base + 'index.html', page);
  await self.skipWaiting();
}
self.addEventListener('install', (event) => event.waitUntil(installApp()));
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith(prefix) && key !== cacheName).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    !url.pathname.startsWith(base)
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      // Older versions served the previous plan even on a manual refresh.
      if (event.request.mode === 'navigate') {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        try {
          const page = await fetch(event.request, { cache: 'no-store', signal: controller.signal });
          if (page.ok) return page;
        } catch {
          // Keep the installed app playable offline.
        } finally {
          clearTimeout(timeout);
        }
        return (await cache.match(base, { ignoreVary: true })) ?? Response.error();
      }
      // Vite varies module responses by Origin. All precached files are static and same-origin.
      const cached = await cache.match(event.request, {
        ignoreVary: true,
      });
      if (cached) return cached;
      return fetch(event.request);
    })(),
  );
});
