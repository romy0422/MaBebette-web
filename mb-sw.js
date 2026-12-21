/* MaBebete: no member data, credentials or application responses stored in caches. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  if(event.request.mode!=='navigate'||new URL(event.request.url).origin!==self.location.origin)return;
  event.respondWith(fetch(event.request,{cache:"no-store"}).catch(()=>new Response('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>MaBebete hors connexion</title><body style="font:18px system-ui;padding:24px;color:#3D0068;background:#FAF7FC"><h1>MaBebete</h1><p>Tu es hors connexion. Reconnecte-toi puis actualise cette page.</p></body></html>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
    const target=clients.find(c=>new URL(c.url).origin===self.location.origin);
    if(target)return target.focus();
    return self.clients.openWindow(new URL('./',self.registration.scope).href);
  }));
});
self.addEventListener('push',event=>{
  // A generic message only; never copy sender names or private message text.
  event.waitUntil(self.registration.showNotification('MaBebete',{
    body:'Tu as un nouveau message.',
    tag:'mb-message',
    icon:'./mb-icon-192.png',
    badge:'./mb-icon-192.png'
  }));
});
