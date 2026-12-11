const CACHE='outward-shell-v1.4';
const CORE=['index.html','style.css','app.mjs','engine.mjs','manifest.webmanifest'];
const ICONS=['icon-192.png','icon-512.png'];
const url=p=>new URL(p,self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 // Required gameplay assets must be present; optional icons must not prevent
 // offline play if a file was accidentally omitted from GitHub Pages.
 await cache.addAll(CORE.map(p=>new Request(url(p),{cache:'reload'})));
 await Promise.allSettled(ICONS.map(p=>cache.add(new Request(url(p),{cache:'reload'}))));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('outward-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
 if(e.request.mode==='navigate'&&e.request.url.startsWith(self.registration.scope)){
  e.respondWith(caches.open(CACHE).then(c=>c.match(url('index.html'))).then(r=>r||fetch(e.request)));return;
 }
 if(![...CORE,...ICONS].some(p=>url(p)===e.request.url))return;
 e.respondWith(caches.open(CACHE).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)));
});
