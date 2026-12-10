// Retire the old shared-password gate without touching any game save databases.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const prefix='npsc-pages-cipher:'+new URL(self.registration.scope).pathname+':';
  for(const name of await caches.keys())if(name.startsWith(prefix))await caches.delete(name);
  await self.clients.claim();
  await self.registration.unregister();
})()));
// Existing tabs now use the network; no navigation is forced during play.
self.addEventListener('fetch',()=>{});
