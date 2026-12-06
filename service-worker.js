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

// 2. À chaque demande de fichier, stratégie "copie d'abord, mise à jour ensuite" :
//    on donne tout de suite la copie (rapide, marche hors connexion)
//    ET on va chercher la nouvelle version sur internet pour la prochaine fois.
//    Résultat : quand l'appli est mise à jour en ligne, tu vois la nouveauté
//    à la 2e ouverture, sans rien faire.
self.addEventListener('fetch', function (evenement) {
  if (evenement.request.method !== 'GET') return;

  evenement.respondWith(
    caches.open(NOM_DU_CACHE).then(function (cache) {
      return cache.match(evenement.request).then(function (copie) {
        const versionEnLigne = fetch(evenement.request).then(function (reponse) {
          if (reponse.ok || reponse.type === 'opaque') {
            cache.put(evenement.request, reponse.clone()); // on met la copie à jour
          }
          return reponse;
        }).catch(function () {
          return copie; // pas de connexion : tant pis, on garde la copie
        });
        return copie || versionEnLigne;
      });
    })
  );
});
