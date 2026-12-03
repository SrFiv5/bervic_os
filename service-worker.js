const cache_memoria = "meu-app-v1";
const ARQUIVOS = [
"./",
"./index.html",
"./style.css",
"./script.js",
"./img/icon-192x192.png",
"./img/icon-512x512.png"
];
self.addEventListener("install", (event) => {
event.waitUntil(
caches.open(cache_memoria)
.then((cache) => {

return cache.addAll(ARQUIVOS);

})
);
});
self.addEventListener("activate", (event) => {
event.waitUntil(
caches.keys().then((nomes) => {
return Promise.all(
nomes
.filter((nome) =>
nome.startsWith("meu-app-") &&
nome !== cache_memoria)
.map((nome) => caches.delete(nome))
);
})
);
});
self.addEventListener("fetch", (event) => {
event.respondWith(
caches.match(event.request)
.then((respostaCache) => {

return respostaCache || fetch(event.request);

})
);
});