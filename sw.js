// Offline app shell for an independent static deployment, including GitHub Pages
// project paths. Do not cache user data, sign-in pages, or external AI assets.
const BASE = new URL(self.registration.scope);
const PREFIX = 'socialstudio-shell-' + encodeURIComponent(BASE.pathname) + '-';
const CACHE = PREFIX + 'v1';
const path = relative => new URL(relative, BASE).href;
const ROOT = path('./');
const INDEX = path('index.html');
const ASSETS = [
  'manifest.webmanifest','icons/icon-192.png','icons/icon-512.png',
  'icons/icon-maskable-512.png','icons/apple-touch-icon.png',
  'photos/travel-sheet.png','photos/travel-extra.png','photos/lifestyle-sheet.png',
  'studio-image-worker.js','studio-language-worker.js'
].map(path);
const STATIC = new Set(ASSETS);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([ROOT,...ASSETS].map(url=>new Request(url,{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys())
      if (name.startsWith(PREFIX) && name!==CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== BASE.origin) return;
  if (event.request.mode==='navigate' && [ROOT,INDEX].includes(url.href)) {
    event.respondWith((async()=>{
      try {
        const response=await fetch(event.request);
        if(response.ok&&!response.redirected&&(response.headers.get('content-type')||'').includes('text/html')){
          const cache=await caches.open(CACHE);
          await cache.put(ROOT,response.clone());
        }
        return response;
      } catch {
        return await caches.match(ROOT)||new Response('SocialStudio is offline. Connect to the internet once to load the app.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
      }
    })());return;
  }
  if (STATIC.has(url.href)) {
    event.respondWith((async()=>{
      try {
        const response=await fetch(event.request);
        if(response.ok&&!response.redirected){
          const cache=await caches.open(CACHE);await cache.put(event.request,response.clone());
        }
        return response;
      } catch {return await caches.match(event.request)||Response.error()}
    })());
  }
});
