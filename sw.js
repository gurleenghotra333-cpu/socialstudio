// Only cache public application files. Never cache auth redirects, credentials, API responses or visitor uploads.
const BASE = new URL(self.registration.scope);
const PREFIX = 'socialstudio-shell-' + encodeURIComponent(BASE.pathname) + '-';
const CACHE = PREFIX + 'v3';
const path = relative => new URL(relative,BASE).href, ROOT=path('./'), INDEX=path('index.html');
const ASSETS=['manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','travel-sheet.png','travel-extra.png','lifestyle-sheet.png','studio-image-worker.js','studio-language-worker.js','cloud-config.js','studio-cloud.js'].map(path);
const STATIC=new Set(ASSETS);
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll([ROOT,...ASSETS].map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const k of await caches.keys())if((k.startsWith(PREFIX)||k==='socialstudio-shell-v1')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const u=new URL(event.request.url);if(u.origin!==BASE.origin)return;
 if(event.request.mode==='navigate'&&[ROOT,INDEX].includes(u.href)){
  event.respondWith((async()=>{try{const r=await fetch(event.request);if(r.ok&&!r.redirected&&(r.headers.get('content-type')||'').includes('text/html')){const c=await caches.open(CACHE);await c.put(ROOT,r.clone())}return r}catch{return await caches.match(ROOT)||new Response('SocialStudio is offline. Reconnect to load the app.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}})());return
 }
 if(STATIC.has(u.href))event.respondWith((async()=>{try{const r=await fetch(event.request);if(r.ok&&!r.redirected){const c=await caches.open(CACHE);await c.put(event.request,r.clone())}return r}catch{return await caches.match(event.request)||Response.error()}})())
});
