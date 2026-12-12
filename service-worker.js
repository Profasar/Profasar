// =====================================================================
// LE SERVICE WORKER : un petit assistant qui tourne en arrière-plan.
// Il garde une copie de l'appli dans le téléphone pour qu'elle
// s'ouvre même sans connexion (dans le métro, en avion…).
// =====================================================================

const NOM_DU_CACHE = 'profasar';

// Les fichiers de l'appli à garder en copie dès l'installation
const FICHIERS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './objectifs.js',
  './manifest.json',
  './images/logo.png',
  './images/icone-192.png',
  './images/icone-512.png'
];

// 1. Installation : on range une copie de chaque fichier
self.addEventListener('install', function (evenement) {
  evenement.waitUntil(
    caches.open(NOM_DU_CACHE).then(function (cache) { return cache.addAll(FICHIERS); })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (evenement) {
  evenement.waitUntil(self.clients.claim());
});

// 2. À chaque demande de fichier, stratégie "internet d'abord, copie si pas de réseau" :
//    - avec internet : on prend toujours la version la plus récente en ligne
//      (et on met la copie à jour au passage) → tes modifications apparaissent tout de suite ;
//    - sans internet : on donne la copie gardée dans le téléphone (métro, avion…).
self.addEventListener('fetch', function (evenement) {
  if (evenement.request.method !== 'GET') return;

  evenement.respondWith(
    // cache: 'no-cache' = demander au serveur s'il y a du nouveau, sans se fier aux copies du navigateur
    fetch(evenement.request, { cache: 'no-cache' }).then(function (reponse) {
      if (reponse.ok) {
        const copie = reponse.clone();
        caches.open(NOM_DU_CACHE).then(function (cache) { cache.put(evenement.request, copie); });
      }
      return reponse;
    }).catch(function () {
      // Pas de connexion : on cherche la copie
      return caches.match(evenement.request);
    })
  );
});
