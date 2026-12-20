// =====================================================================
// PROFASAR — le "cerveau" de l'application
// Règle d'or : on modifie les DONNÉES, on les SAUVEGARDE, puis on REDESSINE.
// =====================================================================


// =====================================================================
// 1. LA MÉMOIRE DU TÉLÉPHONE (localStorage)
// =====================================================================
// Le localStorage ne range que du texte : JSON.stringify transforme nos
// listes en texte, JSON.parse fait l'inverse.

function charger(cle, valeurParDefaut) {
  try {
    const texte = localStorage.getItem(cle);
    return texte ? JSON.parse(texte) : valeurParDefaut;
  } catch (e) {
    return valeurParDefaut; // mémoire indisponible : on ne plante pas
  }
}

function sauvegarder(cle, valeur) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch (e) { /* mémoire indisponible : l'appli continue quand même */ }
}

function nouvelId() {
  return 'id' + Date.now() + Math.floor(Math.random() * 1000);
}


// =====================================================================
// 2. LES DONNÉES DU JEU
// =====================================================================
// paquets = une liste de paquets. Un paquet ressemble à :
//   { id: "id17...", nom: "Sport", remettre: true,
//     cartes: [ { id: "id17...", texte: "Objectif 3 footing !", deCote: false } ] }
//
// challenges = une liste de challenges lancés. Un challenge ressemble à :
//   { id: "id17...", paquetId: "id17...", paquetNom: "Sport",
//     texte: "Objectif 3 footing !", dateDebut: "2026-12-07",
//     jours: [true, false, false, false, false, false] }   // une case par jour
//   (6 cases = 6 jours ; le joueur choisit lui-même la date de fin)

let paquets = charger('profasar-paquets', null);

// Première ouverture (ou ancienne version de l'appli avec un seul paquet) :
// on crée un premier paquet, en récupérant les anciennes cartes s'il y en a.
if (!paquets || paquets.length === 0) {
  const anciennesCartes = charger('profasar-paquet', []);
  const anciensReglages = charger('profasar-reglages', { remettreDansPaquet: true });
  paquets = [{
    id: nouvelId(),
    nom: 'Mon paquet',
    remettre: anciensReglages.remettreDansPaquet,
    cartes: anciennesCartes
  }];
  sauvegarder('profasar-paquets', paquets);
}

let challenges = charger('profasar-challenges', []);

// Nouvelle règle : c'est le joueur qui termine lui-même son challenge (champ "cloture").
// Les anciens challenges dont le délai est passé et dont toutes les cases sont cochées
// sont terminés automatiquement. Les autres restent ouverts : on peut encore cocher les oublis.
challenges.forEach(function (ch) {
  if (ch.cloture === undefined && !ch.annule && ch.jours.every(Boolean)
      && ajouterJours(ch.dateDebut, ch.jours.length - 1) < aujourdhui()) {
    ch.cloture = true;
    ch.reussi = true;
  }
});

// Le joueur : pour l'instant, juste son pseudo
//   { pseudo: "Jeanne" }
let joueur = charger('profasar-joueur', { pseudo: '' });

// Le paquet sélectionné en ce moment (le bouton noir en haut des écrans)
let paquetActifId = charger('profasar-paquet-actif', paquets[0].id);

function paquetActif() {
  return paquets.find(function (p) { return p.id === paquetActifId; }) || paquets[0];
}

function toutSauvegarder() {
  sauvegarder('profasar-paquets', paquets);
  sauvegarder('profasar-challenges', challenges);
  sauvegarder('profasar-paquet-actif', paquetActifId);
  sauvegarder('profasar-joueur', joueur);
}


// =====================================================================
// 3. LES DATES
// =====================================================================
// On range les dates sous forme de texte "AAAA-MM-JJ" (ex : "2026-12-07").
// Avantage : on peut les comparer directement ("2026-12-07" < "2026-12-12").

function versTexte(date) {
  const mois = String(date.getMonth() + 1).padStart(2, '0'); // janvier = 0 en JavaScript !
  const jour = String(date.getDate()).padStart(2, '0');
  return date.getFullYear() + '-' + mois + '-' + jour;
}

function versDate(texte) {
  const morceaux = texte.split('-').map(Number); // "2026-12-07" → [2026, 12, 7]
  return new Date(morceaux[0], morceaux[1] - 1, morceaux[2]);
}

function aujourdhui() {
  return versTexte(new Date());
}

function ajouterJours(texte, nombre) {
  const date = versDate(texte);
  date.setDate(date.getDate() + nombre);
  return versTexte(date);
}

function joursEntre(texteA, texteB) {
  return Math.round((versDate(texteB) - versDate(texteA)) / 86400000); // 86 400 000 ms = 1 jour
}

// "2026-12-07" → "lun. 7 déc."
function formaterDate(texte) {
  return versDate(texte).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

// La durée d'un challenge = son nombre de cases (une case par jour).
// Le dernier jour = début + (nombre de cases - 1).
function dateFin(challenge) {
  return ajouterJours(challenge.dateDebut, challenge.jours.length - 1);
}

// --- Choisir la période : "Je commence le" + "Je termine le" ---
const DUREE_PAR_DEFAUT = 6;   // durée proposée au départ
const DUREE_MAX = 60;         // pour éviter un challenge de 3 ans par erreur

// Nombre de jours entre deux dates, en comptant le premier ET le dernier jour
function nombreDeJours(debut, fin) {
  return joursEntre(debut, fin) + 1;
}

function texteDuree(n) {
  return n + (n > 1 ? ' jours' : ' jour');
}

// Une liste de n cases vides : [false, false, ...]
function casesVides(n) {
  return new Array(n).fill(false);
}

// Relie un champ "début" et un champ "fin" : la fin ne peut pas être avant le début,
// et quand on déplace le début, la durée choisie est gardée.
function relierDates(champDebut, champFin, idTexte) {
  function afficher() {
    const debut = champDebut.value || aujourdhui();
    champFin.min = debut;
    champFin.max = ajouterJours(debut, DUREE_MAX - 1);
    const n = nombreDeJours(debut, champFin.value);
    document.getElementById(idTexte).textContent =
      'Du ' + formaterDate(debut) + ' au ' + formaterDate(champFin.value) + ' (' + texteDuree(n) + ')';
    champFin.dataset.duree = n; // on retient la durée
  }
  function corrigerFin() {
    const debut = champDebut.value || aujourdhui();
    if (!champFin.value || champFin.value < debut) champFin.value = debut;
    if (champFin.value > ajouterJours(debut, DUREE_MAX - 1)) champFin.value = ajouterJours(debut, DUREE_MAX - 1);
  }
  champDebut.addEventListener('change', function () {
    const duree = Number(champFin.dataset.duree) || DUREE_PAR_DEFAUT;
    champFin.value = ajouterJours(champDebut.value || aujourdhui(), duree - 1);
    corrigerFin();
    afficher();
  });
  champFin.addEventListener('change', function () {
    corrigerFin();
    afficher();
  });
  // Pour remettre les champs à zéro : aujourd'hui → dans 6 jours
  return function initialiser() {
    champDebut.value = aujourdhui();
    champFin.value = ajouterJours(champDebut.value, DUREE_PAR_DEFAUT - 1);
    afficher();
  };
}

// Le nombre de cases à créer, d'après les deux champs
function dureeChoisie(champDebut, champFin) {
  const debut = champDebut.value || aujourdhui();
  const n = nombreDeJours(debut, champFin.value || debut);
  return Math.min(Math.max(n, 1), DUREE_MAX);
}

function estEnCours(challenge) {
  // pas annulé, et pas encore terminé par le joueur (même si le délai est passé)
  return !challenge.annule && !challenge.cloture;
}

// Le délai est passé, mais le joueur n'a pas encore terminé son challenge
function delaiEcoule(challenge) {
  return estEnCours(challenge) && dateFin(challenge) < aujourdhui();
}


// =====================================================================
// 4. CHANGER D'ÉCRAN
// =====================================================================

let ecranActuel = null; // l'écran affiché en ce moment

// Retenir où se trouve le joueur (écran + paquet ouvert), pour l'y remettre s'il recharge la page
function sauvegarderPosition() {
  if (!ecranActuel) return; // pendant le démarrage, rien à retenir encore
  sauvegarder('profasar-position', {
    ecran: ecranActuel,
    paquetOuvert: paquetOuvert,             // un paquet ouvert dans "Crée" ?
    paquetTirageOuvert: paquetTirageOuvert  // un paquet ouvert dans "Tirer" ?
  });
}

function afficherEcran(idEcran) {
  ecranActuel = idEcran;
  document.querySelectorAll('.ecran').forEach(function (ecran) {
    ecran.classList.remove('actif');
  });
  document.getElementById(idEcran).classList.add('actif');
  document.getElementById('ecran-profil').style.minHeight = ''; // on enlève l'espace ajouté par les filtres

  // Sur l'accueil, pas de barre du bas (ni de bulle) : le joueur passe par "Commencer"
  document.body.classList.toggle('sans-navigation', idEcran === 'ecran-accueil');

  document.querySelectorAll('.navigation button').forEach(function (bouton) {
    bouton.classList.toggle('actif', bouton.dataset.allerVers === idEcran);
  });
  window.scrollTo(0, 0);
  sauvegarderPosition();
}

document.querySelectorAll('[data-aller-vers]').forEach(function (bouton) {
  bouton.addEventListener('click', function () {
    afficherEcran(bouton.dataset.allerVers);
  });
});


// =====================================================================
// 5. FABRIQUER UNE CARTE (boîte noire, texte jaune)
// =====================================================================

function fabriquerCarte(texte) {
  const carte = document.createElement('div');
  carte.className = 'carte';
  const zoneTexte = document.createElement('span');
  // Espace insécable devant ! ? : ; pour qu'ils ne partent jamais seuls à la ligne
  zoneTexte.textContent = texte.replace(/ ([!?:;])/g, ' $1');
  carte.appendChild(zoneTexte);
  return carte;
}

// Petit raccourci pour fabriquer un bouton
function fabriquerBouton(texte, classe, quandOnClique) {
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.textContent = texte;
  if (classe) bouton.className = classe;
  bouton.addEventListener('click', quandOnClique);
  return bouton;
}


// =====================================================================
// 6. LE NOM DU PAQUET ACTIF (affiché à plusieurs endroits)
// =====================================================================

function afficherSelecteurs() {
  document.querySelectorAll('.nom-paquet-actif').forEach(function (endroit) {
    endroit.textContent = paquetActif().nom;
  });
}


// =====================================================================
// 7. ÉCRAN "CRÉE"
// =====================================================================
// Deux vues sur le même écran :
//   - la liste des paquets (des piles de cartes + une pile "+" pour en créer un)
//   - un paquet ouvert : barre de recherche d'idées + les cartes du paquet

const vueListe        = document.getElementById('vue-liste-paquets');
const vuePaquet       = document.getElementById('vue-paquet');
const zoneListe       = document.getElementById('liste-paquets');
const zonePaquet      = document.getElementById('mon-paquet');
const zoneResultats   = document.getElementById('resultats-recherche');
const champRecherche  = document.getElementById('recherche-idees');
const formulaireCarte = document.getElementById('formulaire-carte');
const champTexte      = document.getElementById('texte-carte');
const boutonAjouterSelection = document.getElementById('bouton-ajouter-selection');
const menuPaquet      = document.getElementById('menu-paquet');

let paquetOuvert = false;    // false = on voit la liste des paquets
let idPaquetDuMenu = null;   // le paquet dont le menu "⋯" est ouvert
const selection = new Set(); // les idées touchées, en attente du bouton "Ajouter"

function afficherCartes() {
  vueListe.hidden = paquetOuvert;
  vuePaquet.hidden = !paquetOuvert;
  if (paquetOuvert) afficherPaquetOuvert();
  else afficherListePaquets();
  sauvegarderPosition();
}

// ----- 7a. La liste des paquets -----

// Une pile : 2 cartes décalées derrière + le dos de carte Profasar devant
function fabriquerPile(classe) {
  const pile = document.createElement('div');
  pile.className = 'pile ' + (classe || '');
  pile.innerHTML = '<div class="pile-dessous"></div><div class="pile-milieu"></div><div class="pile-dessus"></div>';
  return pile;
}

function afficherListePaquets() {
  zoneListe.innerHTML = '';

  paquets.forEach(function (p) {
    const pile = fabriquerPile('cliquable');
    pile.querySelector('.pile-dessus').innerHTML =
      '<img src="images/logo.png" alt=""><strong class="pile-nom"></strong>' +
      '<span class="pile-nombre"></span>';
    pile.querySelector('.pile-nom').textContent = p.nom;
    pile.querySelector('.pile-nombre').textContent =
      p.cartes.length + (p.cartes.length > 1 ? ' cartes' : ' carte');
    pile.addEventListener('click', function () { ouvrirPaquet(p.id); });

    const boutonMenu = fabriquerBouton('⋯', 'bouton-menu-paquet', function (evenement) {
      evenement.stopPropagation(); // ne pas ouvrir le paquet en même temps
      ouvrirMenuPaquet(p.id, boutonMenu);
    });
    boutonMenu.setAttribute('aria-label', 'Options du paquet ' + p.nom);
    pile.querySelector('.pile-dessus').appendChild(boutonMenu);
    zoneListe.appendChild(pile);
  });

  // La pile "+" pour créer un nouveau paquet
  const pileAjout = fabriquerPile('cliquable pile-ajout');
  pileAjout.querySelector('.pile-dessus').innerHTML =
    '<span class="plus">+</span><strong class="pile-nom">Nouveau paquet</strong>';
  pileAjout.addEventListener('click', creerPaquet);
  zoneListe.appendChild(pileAjout);
}

function ouvrirPaquet(id) {
  paquetActifId = id;
  paquetOuvert = true;
  fermerFormulaire();
  viderRecherche();
  toutSauvegarder();
  toutAfficher();
  window.scrollTo(0, 0);
}

document.getElementById('bouton-retour-paquets').addEventListener('click', function () {
  paquetOuvert = false;
  fermerFormulaire();
  viderRecherche();
  afficherCartes();
  window.scrollTo(0, 0);
});

// Notre propre fenêtre pour écrire un nom (à la place de celle du navigateur)
const fenetreSaisie = document.getElementById('fenetre-saisie');
const champSaisie   = document.getElementById('champ-saisie');
let actionSiOk = null; // ce qu'il faudra faire avec le texte écrit

function demanderTexte(titre, valeurDeDepart, siOk) {
  document.getElementById('titre-saisie').textContent = titre;
  champSaisie.value = valeurDeDepart;
  actionSiOk = siOk;
  fenetreSaisie.hidden = false;
  champSaisie.focus();
}

// "OK" (ou la touche Entrée du clavier) envoie le formulaire
document.getElementById('formulaire-saisie').addEventListener('submit', function (evenement) {
  evenement.preventDefault();
  const texte = champSaisie.value.trim();
  if (!texte) return;            // rien d'écrit : on attend
  fenetreSaisie.hidden = true;
  actionSiOk(texte);
});

document.getElementById('saisie-annuler').addEventListener('click', function () {
  fenetreSaisie.hidden = true;
});

function creerPaquet() {
  demanderTexte('Nouveau paquet', '', function (nom) {
    const nouveau = { id: nouvelId(), nom: nom, remettre: true, cartes: [] };
    paquets.push(nouveau);
    ouvrirPaquet(nouveau.id); // on entre directement dans le nouveau paquet
  });
}

// ----- 7b. Le menu "⋯" : Renommer / Supprimer -----

function ouvrirMenuPaquet(id, bouton) {
  if (idPaquetDuMenu === id && !menuPaquet.hidden) { fermerMenuPaquet(); return; }
  idPaquetDuMenu = id;
  const position = bouton.getBoundingClientRect();
  menuPaquet.hidden = false;
  menuPaquet.style.top = (position.bottom + window.scrollY + 4) + 'px';
  // aligné sur le bord droit du bouton, sans sortir de l'écran
  const gauche = position.right + window.scrollX - menuPaquet.offsetWidth;
  menuPaquet.style.left = Math.max(8, gauche) + 'px';
}

function fermerMenuPaquet() {
  menuPaquet.hidden = true;
  idPaquetDuMenu = null;
}

// Toucher n'importe où ailleurs ferme le menu
document.addEventListener('click', function (evenement) {
  if (!menuPaquet.hidden && !menuPaquet.contains(evenement.target)) fermerMenuPaquet();
});

document.getElementById('menu-renommer').addEventListener('click', function () {
  const p = paquets.find(function (x) { return x.id === idPaquetDuMenu; });
  fermerMenuPaquet();
  if (!p) return;
  demanderTexte('Renommer le paquet', p.nom, function (nom) {
    p.nom = nom;
    toutSauvegarder();
    toutAfficher();
  });
});

document.getElementById('menu-supprimer').addEventListener('click', function () {
  const p = paquets.find(function (x) { return x.id === idPaquetDuMenu; });
  fermerMenuPaquet();
  if (!p) return;
  if (paquets.length === 1) {
    informer('Impossible de supprimer', 'Il te faut au moins un paquet. Tu peux le renommer ou vider ses cartes.');
    return;
  }
  demanderConfirmation('Supprimer le paquet ?',
    p.cartes.length === 0 ? '« ' + p.nom + ' » sera supprimé.'
      : '« ' + p.nom + ' » et ' + (p.cartes.length > 1 ? 'ses ' + p.cartes.length + ' cartes' : 'sa carte') + ' seront supprimés.',
    function () {
      paquets = paquets.filter(function (autre) { return autre.id !== p.id; });
      if (paquetActifId === p.id) paquetActifId = paquets[0].id;
      toutSauvegarder();
      toutAfficher();
    });
});

// ----- 7c. Le paquet ouvert -----

function afficherPaquetOuvert() {
  const p = paquetActif();
  document.getElementById('titre-paquet-ouvert').textContent = p.nom;
  document.getElementById('bouton-imprimer').hidden = p.cartes.length === 0; // rien à imprimer

  zonePaquet.innerHTML = '';
  p.cartes.forEach(function (c) {
    const carte = fabriquerCarte(c.texte);
    carte.classList.add('cliquable');

    if (c.deCote) {
      carte.classList.add('de-cote');
      const etiquette = document.createElement('span');
      etiquette.className = 'etiquette';
      etiquette.textContent = 'de côté';
      carte.appendChild(etiquette);
    }

    // La petite croix en haut à droite : supprimer
    const croix = fabriquerBouton('×', 'croix-carte', function (evenement) {
      evenement.stopPropagation(); // sinon toucher la croix ouvrirait aussi la fiche
      supprimerCarte(c);
    });
    croix.setAttribute('aria-label', 'Supprimer ce challenge');
    carte.appendChild(croix);

    // Toucher la carte : ouvrir sa fiche (titre modifiable + notes)
    carte.addEventListener('click', function () { ouvrirFicheCarte(c); });
    zonePaquet.appendChild(carte);
  });

  // Paquet vide : le grand "Crée ton premier challenge" au centre.
  // Sinon : une carte "+" à la fin pour en écrire un autre.
  const vide = p.cartes.length === 0;
  document.getElementById('bouton-premier-challenge').hidden = !vide || !formulaireCarte.hidden;
  if (!vide) {
    const carteAjout = fabriquerCarte('+');
    carteAjout.classList.add('cliquable', 'carte-ajout');
    carteAjout.addEventListener('click', ouvrirFormulaire);
    zonePaquet.appendChild(carteAjout);
  }

  afficherResultats();
}

function estDansLePaquet(texte) {
  return paquetActif().cartes.some(function (c) { return c.texte === texte; });
}

function ajouterCarte(texte) {
  if (estDansLePaquet(texte)) return; // pas de doublon
  paquetActif().cartes.push({ id: nouvelId(), texte: texte, deCote: false });
  toutSauvegarder();
  toutAfficher();
}

function supprimerCarte(carte) {
  const p = paquetActif();
  demanderConfirmation(
    'Supprimer le challenge ?',
    '« ' + carte.texte + ' » sera retiré du paquet « ' + p.nom + ' ». Tes notes restent dans ton profil.',
    function () {
      // On garde toutes les cartes SAUF celle-ci
      p.cartes = p.cartes.filter(function (c) { return c.id !== carte.id; });
      toutSauvegarder();
      toutAfficher();
    }
  );
}

// ----- 7d. Écrire un nouveau challenge -----

function ouvrirFormulaire() {
  formulaireCarte.hidden = false;
  afficherCartes();
  formulaireCarte.scrollIntoView({ behavior: 'smooth', block: 'center' });
  champTexte.focus();
}

document.getElementById('bouton-premier-challenge').addEventListener('click', ouvrirFormulaire);

function fermerFormulaire() {
  champTexte.value = '';
  formulaireCarte.hidden = true;
}

formulaireCarte.addEventListener('submit', function (evenement) {
  evenement.preventDefault(); // empêche la page de se recharger
  const texte = champTexte.value.trim();
  if (!texte) return;
  fermerFormulaire();
  ajouterCarte(texte);
});

// ----- 7d bis. La fiche d'une carte : titre modifiable + notes -----

const fenetreCarte    = document.getElementById('fenetre-carte');
const titreCarte      = document.getElementById('carte-titre');
const editionTitre    = document.getElementById('carte-edition');
const champTitreCarte = document.getElementById('carte-champ-titre');
let carteOuverte = null; // la carte dont la fiche est ouverte

function ouvrirFicheCarte(carte) {
  carteOuverte = carte;
  document.getElementById('carte-titre-texte').textContent = carte.texte;
  titreCarte.hidden = false;
  editionTitre.hidden = true;
  document.getElementById('carte-remettre').hidden = !carte.deCote;

  // Les notes : celles de tous les essais de cette carte (même texte)
  const zone = document.getElementById('carte-notes');
  zone.innerHTML = '';
  const essais = essaisDeLaCarte(carte.texte);
  if (essais.length === 0) {
    const vide = document.createElement('p');
    vide.className = 'aide';
    vide.textContent = 'Pas encore de notes : cette carte n’a jamais été tirée.';
    zone.appendChild(vide);
  }
  for (let k = essais.length - 1; k >= 0; k--) {  // du plus récent au plus ancien
    zone.appendChild(fabriquerBlocEssai(essais[k], k + 1));
  }

  fenetreCarte.hidden = false;
  fenetreCarte.scrollTop = 0;
}

// Toucher le titre : il se transforme en zone de texte
titreCarte.addEventListener('click', function () {
  champTitreCarte.value = carteOuverte.texte;
  document.getElementById('carte-erreur').hidden = true;
  titreCarte.hidden = true;
  editionTitre.hidden = false;
  champTitreCarte.focus();
});

document.getElementById('carte-annuler-titre').addEventListener('click', function () {
  titreCarte.hidden = false;
  editionTitre.hidden = true;
});

document.getElementById('carte-enregistrer-titre').addEventListener('click', function () {
  const ancien = carteOuverte.texte;
  const nouveau = champTitreCarte.value.trim();
  if (!nouveau) return;
  if (nouveau !== ancien && estDansLePaquet(nouveau)) {   // pas de doublon dans le paquet
    document.getElementById('carte-erreur').hidden = false;
    return;
  }
  carteOuverte.texte = nouveau;

  // Les challenges déjà tirés avec cette carte (dans ce paquet) suivent le nouveau nom :
  // ainsi les notes restent rattachées à la carte.
  challenges.forEach(function (ch) {
    if (ch.texte === ancien && ch.paquetId === paquetActif().id) ch.texte = nouveau;
  });

  toutSauvegarder();
  toutAfficher();
  ouvrirFicheCarte(carteOuverte); // on réaffiche la fiche avec le nouveau titre
});

document.getElementById('carte-remettre').addEventListener('click', function () {
  carteOuverte.deCote = false; // la carte revient dans le paquet
  toutSauvegarder();
  toutAfficher();
  ouvrirFicheCarte(carteOuverte);
});

document.getElementById('fermer-carte').addEventListener('click', function () {
  fenetreCarte.hidden = true;
  carteOuverte = null;
});

document.getElementById('bouton-annuler').addEventListener('click', function () {
  fermerFormulaire();
  afficherCartes();
});

// ----- 7e. La recherche d'idées de challenges -----

// "Épicé" → "epice", "d’urgence" → "d'urgence" : pour trouver sans se soucier
// des accents ni des majuscules
function simplifier(texte) {
  return texte.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[’‘]/g, "'");
}

function afficherResultats() {
  const recherche = simplifier(champRecherche.value.trim());
  zoneResultats.innerHTML = '';
  const messageAucun = document.getElementById('recherche-aucune');

  if (!recherche) {
    // Mot clé effacé : les idées disparaissent
    selection.clear();
    messageAucun.hidden = true;
    afficherBoutonAjouterSelection();
    return;
  }

  const mots = recherche.split(/\s+/);
  const idees = OBJECTIFS_PREDEFINIS.filter(function (objectif) {
    if (estDansLePaquet(objectif)) { selection.delete(objectif); return false; }
    const texte = simplifier(objectif);
    return mots.every(function (mot) { return texte.includes(mot); });
  });

  idees.forEach(function (objectif) {
    const carte = fabriquerCarte(objectif);
    carte.classList.add('cliquable');
    if (selection.has(objectif)) carte.classList.add('selectionnee');
    carte.addEventListener('click', function () {
      // 1er toucher : grisée (sélectionnée). 2e toucher : on annule.
      if (selection.has(objectif)) selection.delete(objectif);
      else selection.add(objectif);
      carte.classList.toggle('selectionnee');
      afficherBoutonAjouterSelection();
    });
    zoneResultats.appendChild(carte);
  });

  messageAucun.hidden = idees.length > 0;
  messageAucun.textContent = 'Aucune idée pour « ' + champRecherche.value.trim() + ' ». Essaie un autre mot !';
  afficherBoutonAjouterSelection();
}

function viderRecherche() {
  champRecherche.value = '';
  selection.clear();
}

champRecherche.addEventListener('input', afficherResultats);

function afficherBoutonAjouterSelection() {
  const n = selection.size;
  boutonAjouterSelection.hidden = n === 0;
  boutonAjouterSelection.textContent = 'Ajouter ' + n + (n > 1 ? ' cartes' : ' carte') + ' au paquet';
}

boutonAjouterSelection.addEventListener('click', function () {
  OBJECTIFS_PREDEFINIS.forEach(function (objectif) { // garde l'ordre de la liste
    if (selection.has(objectif) && !estDansLePaquet(objectif)) {
      paquetActif().cartes.push({ id: nouvelId(), texte: objectif, deCote: false });
    }
  });
  selection.clear();
  toutSauvegarder();
  toutAfficher(); // les cartes ajoutées quittent les résultats et rejoignent le paquet
});

// Revenir sur "Crée" (barre du bas, bouton Commencer…) montre la liste des paquets
document.querySelectorAll('[data-aller-vers="ecran-creer"]').forEach(function (bouton) {
  bouton.addEventListener('click', function () {
    paquetOuvert = false;
    fermerFormulaire();
    viderRecherche();
    fermerMenuPaquet();
    afficherCartes();
  });
});


// =====================================================================
// 8. ÉCRAN "TIRE AU SORT" : L'ÉVENTAIL
// =====================================================================

const caseRemettre    = document.getElementById('reglage-remettre');
const zoneEventail    = document.getElementById('eventail');
const fenetreTirage   = document.getElementById('fenetre-tirage');
const carteVolante    = document.getElementById('carte-volante');
const carte3d         = carteVolante.querySelector('.carte-3d');
const suiteTirage     = document.getElementById('suite-tirage');
const champDate       = document.getElementById('date-debut');
const boutonAnnulerDepuisTirage = document.getElementById('bouton-annuler-depuis-tirage');

const CARTES_MAX_EVENTAIL = 15; // au-delà, l'éventail serait illisible sur un téléphone

let carteTiree = null;     // la carte qui vient d'être tirée, en attente de lancement
let tirageEnCours = false; // empêche de choisir 2 cartes en même temps

function cartesDisponibles(p) {
  return p.cartes.filter(function (c) { return !c.deCote; }); // sans les cartes mises de côté
}

// Le challenge en cours pour un paquet (une seule carte à la fois par paquet)
function challengeDuPaquet(p) {
  return challenges.find(function (ch) { return ch.paquetId === p.id && estEnCours(ch); });
}

let paquetTirageOuvert = false; // false = on voit la liste des paquets

function afficherTirage() {
  sauvegarderPosition();
  document.getElementById('vue-tirer-paquets').hidden = paquetTirageOuvert;
  document.getElementById('zone-tirage').hidden = !paquetTirageOuvert;
  if (!paquetTirageOuvert) {
    afficherPaquetsATirer();
    return;
  }

  const p = paquetActif();
  document.getElementById('titre-paquet-tirer').textContent = p.nom;
  caseRemettre.checked = p.remettre;

  const message = document.getElementById('message-tirage');
  const enCours = challengeDuPaquet(p);
  const nombre = cartesDisponibles(p).length;
  zoneEventail.innerHTML = '';
  boutonAnnulerDepuisTirage.hidden = !enCours;

  // Ce paquet a déjà un challenge en cours → bloqué (les autres paquets restent libres)
  if (enCours) {
    message.textContent = 'Un challenge est déjà en cours avec ce paquet, jusqu’au '
      + formaterDate(dateFin(enCours)) + ' inclus. Annule-le si tu veux tirer une nouvelle carte.';
    return;
  }
  if (nombre === 0) {
    message.textContent = 'Aucune carte disponible dans ce paquet. Ajoute-en dans « Crée ».';
    return;
  }
  message.textContent = 'Choisis une carte';

  // On fabrique l'éventail : chaque carte reçoit un angle différent
  const nombreAffiche = Math.min(nombre, CARTES_MAX_EVENTAIL);
  const ouverture = Math.min(70, nombreAffiche * 8); // angle total de l'éventail, en degrés
  for (let i = 0; i < nombreAffiche; i++) {
    const angle = nombreAffiche === 1 ? 0 : -ouverture / 2 + i * ouverture / (nombreAffiche - 1);
    const carte = document.createElement('button');
    carte.type = 'button';
    carte.className = 'carte-eventail';
    carte.setAttribute('aria-label', 'Carte face cachée ' + (i + 1));
    carte.style.setProperty('--angle', angle + 'deg'); // utilisé par style.css
    carte.style.animationDelay = (i * 0.03) + 's';     // les cartes s'ouvrent l'une après l'autre
    carte.innerHTML = '<div class="dos-carte"><span>Profasar</span><img src="images/logo.png" alt=""></div>';
    carte.addEventListener('click', function () { choisirCarte(carte, angle); });
    zoneEventail.appendChild(carte);
  }
}

// La liste des paquets : les mêmes piles que dans "Crée", sans le menu ⋯
function afficherPaquetsATirer() {
  const zone = document.getElementById('tirer-liste-paquets');
  zone.innerHTML = '';
  paquets.forEach(function (p) {
    const pile = fabriquerPile('cliquable');
    pile.querySelector('.pile-dessus').innerHTML =
      '<img src="images/logo.png" alt=""><strong class="pile-nom"></strong><span class="pile-nombre"></span>';
    pile.querySelector('.pile-nom').textContent = p.nom;

    // Sous le nom : le nombre de cartes à tirer, ou "challenge en cours"
    const nombre = cartesDisponibles(p).length;
    let texte = nombre + (nombre > 1 ? ' cartes' : ' carte');
    if (challengeDuPaquet(p)) texte = '⏳ challenge en cours';
    else if (nombre === 0) texte = 'aucune carte';
    pile.querySelector('.pile-nombre').textContent = texte;

    pile.addEventListener('click', function () {
      paquetActifId = p.id;
      paquetTirageOuvert = true; // on ouvre ce paquet : l'éventail apparaît
      toutSauvegarder();
      toutAfficher();
      window.scrollTo(0, 0);
    });
    zone.appendChild(pile);
  });
}

document.getElementById('bouton-retour-tirer').addEventListener('click', function () {
  paquetTirageOuvert = false;
  afficherTirage();
  window.scrollTo(0, 0);
});

// Toucher l'onglet "Tirer" ramène toujours à la liste des paquets
document.querySelectorAll('[data-aller-vers="ecran-tirer"]').forEach(function (bouton) {
  bouton.addEventListener('click', function () {
    paquetTirageOuvert = false;
    afficherTirage();
  });
});

// Le joueur a touché une carte de l'éventail
function choisirCarte(elementCarte, angle) {
  if (tirageEnCours) return;
  tirageEnCours = true;

  // LE TIRAGE AU SORT : les cartes sont face cachée, donc on décide au hasard
  // laquelle se cache derrière celle que le joueur a touchée.
  // Math.random() donne un nombre entre 0 et 1 (ex : 0.62) ;
  // × le nombre de cartes, arrondi vers le bas = une position au hasard.
  const disponibles = cartesDisponibles(paquetActif());
  const choisie = disponibles[Math.floor(Math.random() * disponibles.length)];
  carteTiree = { carteId: choisie.id, texte: choisie.texte };
  document.getElementById('texte-carte-tiree').textContent = choisie.texte.replace(/ ([!?:;])/g, '\u00A0$1');

  // 1. La carte volante démarre EXACTEMENT à la place de la carte touchée…
  const taille = elementCarte.offsetWidth;
  const rect = elementCarte.getBoundingClientRect();
  carteVolante.style.transition = 'none';
  carteVolante.style.left = (rect.left + rect.width / 2 - taille / 2) + 'px';
  carteVolante.style.top = (rect.top + rect.height / 2 - taille / 2) + 'px';
  carteVolante.style.width = taille + 'px';
  carteVolante.style.height = taille + 'px';
  carteVolante.style.transform = 'rotate(' + angle + 'deg)';
  carte3d.classList.remove('retournee');
  suiteTirage.classList.remove('visible');
  elementCarte.style.visibility = 'hidden'; // elle "sort" de l'éventail
  fenetreTirage.hidden = false;
  carteVolante.getBoundingClientRect(); // oblige le navigateur à placer la carte avant de l'animer
  carteVolante.style.transition = '';

  // 2. …puis elle vole jusqu'au centre, en grand
  const grande = Math.min(250, window.innerWidth - 80);
  carteVolante.style.left = (window.innerWidth / 2 - grande / 2) + 'px';
  carteVolante.style.top = '60px';
  carteVolante.style.width = grande + 'px';
  carteVolante.style.height = grande + 'px';
  carteVolante.style.transform = 'rotate(0deg)';

  // 3. Arrivée au centre, toujours face cachée : la petite main indique de toucher la carte
  indiceRetourner.style.top = (60 + grande + 24) + 'px';
  setTimeout(function () {
    indiceRetourner.classList.add('visible');
    carteARetourner = true;
  }, 650);
}

// 4. Le joueur touche la carte : elle se retourne, puis on propose la date de début
const indiceRetourner = document.getElementById('indice-retourner');
let carteARetourner = false; // vrai seulement quand la carte attend d'être retournée

carteVolante.addEventListener('click', function () {
  if (!carteARetourner) return;
  carteARetourner = false;
  indiceRetourner.classList.remove('visible');
  carte3d.classList.add('retournee');

  setTimeout(function () {
    suiteTirage.style.top = indiceRetourner.style.top;
    initialiserDatesTirage();
    suiteTirage.classList.add('visible');
  }, 750);
});

function fermerTirage() {
  fenetreTirage.hidden = true;
  carteARetourner = false;
  indiceRetourner.classList.remove('visible');
  carteTiree = null;
  tirageEnCours = false;
}

const champDateFin = document.getElementById('date-fin');
const initialiserDatesTirage = relierDates(champDate, champDateFin, 'dates-challenge');

caseRemettre.addEventListener('change', function () {
  paquetActif().remettre = caseRemettre.checked; // chaque paquet a son propre réglage
  toutSauvegarder();
});


document.getElementById('bouton-lancer').addEventListener('click', function () {
  const p = paquetActif();
  challenges.push({
    id: nouvelId(),
    paquetId: p.id,
    paquetNom: p.nom,
    texte: carteTiree.texte,
    dateDebut: champDate.value || aujourdhui(),
    jours: casesVides(dureeChoisie(champDate, champDateFin)) // une case par jour choisi
  });

  // Le réglage du paquet : si décoché, la carte est mise de côté
  if (!p.remettre) {
    const carte = p.cartes.find(function (c) { return c.id === carteTiree.carteId; });
    if (carte) carte.deCote = true;
  }

  fermerTirage();
  toutSauvegarder();
  toutAfficher();
  afficherEcran('ecran-profil');
});

// "Remettre la carte" : on ferme sans lancer, la carte retourne dans l'éventail
document.getElementById('bouton-annuler-tirage').addEventListener('click', function () {
  fermerTirage();
  afficherTirage();
});

boutonAnnulerDepuisTirage.addEventListener('click', function () {
  demanderAnnulation(challengeDuPaquet(paquetActif()));
});


// =====================================================================
// 8 bis. ANNULER UN CHALLENGE (avec la fenêtre "Veux-tu vraiment… ?")
// =====================================================================

const fenetreConfirmation = document.getElementById('fenetre-confirmation');
let actionSiOui = null; // ce qu'il faudra faire si le joueur répond "Oui"

function demanderConfirmation(question, detail, siOui) {
  document.getElementById('question-confirmation').textContent = question;
  document.getElementById('detail-confirmation').textContent = detail;
  document.getElementById('confirmation-non').hidden = false;
  document.getElementById('confirmation-oui').textContent = 'Oui';
  actionSiOui = siOui;
  fenetreConfirmation.hidden = false;
}

// La même fenêtre, avec un seul bouton "OK" : juste pour informer
function informer(titre, detail) {
  demanderConfirmation(titre, detail, null);
  document.getElementById('confirmation-non').hidden = true;
  document.getElementById('confirmation-oui').textContent = 'OK';
}

document.getElementById('confirmation-oui').addEventListener('click', function () {
  fenetreConfirmation.hidden = true;
  if (actionSiOui) actionSiOui();
  actionSiOui = null;
});

document.getElementById('confirmation-non').addEventListener('click', function () {
  fenetreConfirmation.hidden = true;
  actionSiOui = null;
});

// "Terminer le challenge" : le joueur décide que c'est fini,
// ET c'est lui qui dit s'il a réussi. Les cases cochées servent seulement à motiver.
const fenetreTerminer = document.getElementById('fenetre-terminer');
let challengeATerminer = null;

function demanderCloture(challenge) {
  challengeATerminer = challenge;
  const coches = challenge.jours.filter(Boolean).length;
  document.getElementById('detail-terminer').textContent =
    'Tu as coché ' + coches + '/' + challenge.jours.length + ' jours, mais c’est toi qui décides. '
    + 'Ensuite, tu ne pourras plus cocher de cases.';
  fenetreTerminer.hidden = false;
}

function terminerChallenge(reussi) {
  const ch = challengeATerminer;
  fenetreTerminer.hidden = true;
  challengeATerminer = null;
  ch.cloture = true;
  ch.reussi = reussi;          // true = réussi, false = pas réussi
  ch.dateCloture = aujourdhui();
  toutSauvegarder();
  toutAfficher(); // le paquet se débloque : on peut tirer une nouvelle carte
}

document.getElementById('terminer-reussi').addEventListener('click', function () { terminerChallenge(true); });
document.getElementById('terminer-rate').addEventListener('click', function () { terminerChallenge(false); });
document.getElementById('terminer-annuler').addEventListener('click', function () {
  fenetreTerminer.hidden = true;   // "Pas encore" : on ne change rien
  challengeATerminer = null;
});

function demanderAnnulation(challenge) {
  demanderConfirmation(
    'Veux-tu vraiment annuler ton challenge ?',
    'Il sera considéré comme non accompli.',
    function () {
      // On ne l'efface pas : il est marqué "annulé" (utile pour l'historique, étape 4)
      challenge.annule = true;
      challenge.dateAnnulation = aujourdhui();
      toutSauvegarder();
      toutAfficher(); // le bouton "Tirer" de ce paquet se débloque tout seul
    }
  );
}


// =====================================================================
// 9. ÉCRAN "ACCOMPLIS" : LES CHALLENGES EN COURS
// =====================================================================

function afficherChallenges() {
  const zone = document.getElementById('liste-challenges');
  zone.innerHTML = '';

  // Seulement ceux qui ne sont pas terminés, du plus ancien au plus récent
  const enCours = challenges
    .filter(estEnCours)
    .sort(function (a, b) { return a.dateDebut < b.dateDebut ? -1 : 1; });

  document.getElementById('aucun-challenge').hidden = enCours.length > 0;

  enCours.forEach(function (ch) {
    const bloc = document.createElement('article');
    bloc.className = 'challenge';

    // Le nom du paquet (à jour s'il a été renommé)
    const paquet = paquets.find(function (p) { return p.id === ch.paquetId; });
    const infos = document.createElement('p');
    infos.className = 'challenge-infos';
    infos.textContent = 'Paquet « ' + (paquet ? paquet.nom : ch.paquetNom) + ' » · du '
      + formaterDate(ch.dateDebut) + ' au ' + formaterDate(dateFin(ch)) + texteEssai(ch);
    bloc.appendChild(infos);

    const carte = fabriquerCarte(ch.texte);
    carte.classList.add('grande');
    bloc.appendChild(carte);

    // Où en est-on ?
    const statut = document.createElement('p');
    statut.className = 'challenge-statut';
    const ecart = joursEntre(aujourdhui(), ch.dateDebut);
    const coches = ch.jours.filter(Boolean).length;
    let aide = null; // petit conseil sous le statut (seulement si le délai est écoulé)
    if (ecart > 0) {
      statut.textContent = ecart === 1 ? 'Commence demain' : 'Commence dans ' + ecart + ' jours';
    } else if (delaiEcoule(ch)) {
      statut.textContent = 'Délai écoulé · ' + coches + '/' + ch.jours.length + ' réussi' + (coches > 1 ? 's' : '');
      aide = document.createElement('p');
      aide.className = 'aide';
      aide.textContent = 'Coche les jours oubliés, puis termine ton challenge.';
    } else {
      const reussis = ch.jours.filter(Boolean).length; // compte les cases cochées
      statut.textContent = 'Jour ' + (1 - ecart) + ' sur ' + ch.jours.length + ' · ' + reussis + '/' + ch.jours.length + ' réussi' + (reussis > 1 ? 's' : '');
    }
    bloc.appendChild(statut);
    if (aide) bloc.appendChild(aide);

    // Les cases (une par jour)
    const jours = document.createElement('div');
    jours.className = 'jours';
    // 6 cases par ligne au maximum (7 si le challenge dure 7 jours ou plus : une semaine par ligne)
    jours.style.gridTemplateColumns = 'repeat(' + (ch.jours.length >= 7 ? 7 : 6) + ', 1fr)';
    ch.jours.forEach(function (coche, i) {
      const date = ajouterJours(ch.dateDebut, i);
      const bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'jour';
      bouton.innerHTML = '<span></span><strong></strong>';
      bouton.querySelector('span').textContent = versDate(date).toLocaleDateString('fr-FR', { weekday: 'short' });
      bouton.querySelector('strong').textContent = coche ? '✓' : versDate(date).getDate();
      if (coche) bouton.classList.add('coche');
      if (date === aujourdhui()) bouton.classList.add('aujourdhui');
      bouton.disabled = date > aujourdhui(); // on ne coche pas un jour pas encore arrivé
      bouton.addEventListener('click', function () {
        ch.jours[i] = !ch.jours[i]; // coche ↔ décoche
        toutSauvegarder();
        afficherChallenges();
        afficherProfil(); // le calendrier et les compteurs se mettent à jour aussi
      });
      jours.appendChild(bouton);
    });
    bloc.appendChild(jours);

    const actionsChallenge = document.createElement('div');
    actionsChallenge.className = 'actions-challenge';
    actionsChallenge.append(
      fabriquerBouton('📝 Mes notes', 'bouton-discret', function () { ouvrirDetail(ch); }),
      fabriquerBouton('Annuler ce challenge', 'bouton-discret', function () { demanderAnnulation(ch); })
    );
    // Dès que le challenge a commencé, le joueur peut le terminer lui-même
    if (ch.dateDebut <= aujourdhui()) {
      bloc.appendChild(fabriquerBouton('🏁 Terminer le challenge', 'bouton bouton-terminer', function () { demanderCloture(ch); }));
    }
    bloc.appendChild(actionsChallenge);

    zone.appendChild(bloc);
  });
}


// =====================================================================
// 10. RÉUSSI OU RATÉ ?
// =====================================================================

// Un challenge est terminé s'il a été annulé, ou si le joueur l'a terminé lui-même
function estTermine(challenge) {
  return !!(challenge.annule || challenge.cloture);
}

// Réussi = le joueur a dit "Oui, réussi !" en terminant son challenge
function estReussi(challenge) {
  if (challenge.annule) return false;
  if (challenge.reussi !== undefined) return challenge.reussi;
  return challenge.jours.every(Boolean); // très anciens challenges : on regarde les cases
}

// Les notes : une par jour + un bilan. Les anciens challenges n'en ont pas encore.
function preparerNotes(challenge) {
  if (!challenge.notes) challenge.notes = challenge.jours.map(function () { return ''; });
  if (challenge.bilan === undefined) challenge.bilan = '';
}


// =====================================================================
// 11. LA FENÊTRE DÉTAIL : NOTES JOUR PAR JOUR + BILAN
// =====================================================================

const fenetreDetail = document.getElementById('fenetre-detail');
const champBilan    = document.getElementById('detail-bilan');
let challengeOuvert = null;

// Tous les essais d'une même carte (même texte), du plus ancien au plus récent.
// Un essai, c'est soit un challenge (tel qu'il est maintenant),
// soit une de ses anciennes tentatives rangées quand on l'a retenté.
// Ainsi, même si la carte a été tirée plusieurs fois, on retrouve tout au même endroit.
function essaisDeLaCarte(texte) {
  const essais = [];
  challenges.forEach(function (ch) {
    if (ch.texte.trim() !== texte.trim()) return; // une autre carte : on passe
    (ch.tentatives || []).forEach(function (t) {
      essais.push({ essai: t, challenge: null });  // ancienne tentative
    });
    essais.push({ essai: ch, challenge: ch });     // le challenge lui-même
  });
  essais.sort(function (a, b) { return a.essai.dateDebut < b.essai.dateDebut ? -1 : 1; });
  return essais;
}

function numeroTentative(ch) {
  const essais = essaisDeLaCarte(ch.texte);
  return essais.findIndex(function (e) { return e.challenge === ch; }) + 1; // 1 = premier essai
}

function texteEssai(ch) {
  const n = numeroTentative(ch);
  return n === 1 ? '' : ' · ' + n + 'e essai';
}

function texteStatut(ch) {
  if (ch.annule) return '✗ Non accompli · abandonné le ' + formaterDate(ch.dateAnnulation || ch.dateDebut);
  const tenus = ch.jours.filter(Boolean).length + '/' + ch.jours.length;
  if (delaiEcoule(ch)) return 'Délai écoulé, à terminer · ' + tenus + ' jours tenus';
  if (!estTermine(ch)) return 'En cours · ' + tenus + ' jours tenus';
  return (estReussi(ch) ? '✓ Accompli · ' : '✗ Non accompli · ') + tenus + ' jours cochés';
}

function ouvrirDetail(ch) {
  preparerNotes(ch);
  challengeOuvert = ch;

  const paquet = paquets.find(function (p) { return p.id === ch.paquetId; });
  document.getElementById('detail-infos').textContent = 'Paquet « ' + (paquet ? paquet.nom : ch.paquetNom)
    + ' » · du ' + formaterDate(ch.dateDebut) + ' au ' + formaterDate(dateFin(ch)) + texteEssai(ch);

  const zoneCarte = document.getElementById('detail-carte');
  zoneCarte.innerHTML = '';
  const carte = fabriquerCarte(ch.texte);
  carte.classList.add('grande');
  zoneCarte.appendChild(carte);

  document.getElementById('detail-statut').textContent = texteStatut(ch);

  // Une zone de note par jour
  const zoneJours = document.getElementById('detail-jours');
  zoneJours.innerHTML = '';
  ch.notes.forEach(function (note, i) {
    const date = ajouterJours(ch.dateDebut, i);
    const ligne = document.createElement('div');
    ligne.className = 'note-jour';

    const entete = document.createElement('div');
    entete.className = 'note-entete';
    const coche = document.createElement('span');
    coche.className = 'coche-mini' + (ch.jours[i] ? ' coche' : '');
    coche.textContent = ch.jours[i] ? '✓' : '';
    const titre = document.createElement('span');
    titre.textContent = 'Jour ' + (i + 1) + ' · ' + formaterDate(date);
    entete.append(coche, titre);

    const zone = document.createElement('textarea');
    zone.className = 'zone-note';
    zone.rows = 2;
    zone.value = note;
    if (date > aujourdhui() && !ch.annule) {
      zone.disabled = true;              // on n'écrit pas sur un jour pas encore arrivé
      zone.placeholder = 'Ce jour n’est pas encore arrivé';
    } else {
      zone.placeholder = 'Comment s’est passée cette journée ?';
    }
    // "input" = à chaque lettre tapée → on sauvegarde tout de suite, rien ne se perd
    zone.addEventListener('input', function () {
      ch.notes[i] = zone.value;
      toutSauvegarder();
    });

    ligne.append(entete, zone);
    zoneJours.appendChild(ligne);
  });

  champBilan.value = ch.bilan;
  afficherRetenter(ch);
  afficherTentatives(ch);
  fenetreDetail.hidden = false;
  fenetreDetail.scrollTop = 0;
}

champBilan.addEventListener('input', function () {
  if (!challengeOuvert) return;
  challengeOuvert.bilan = champBilan.value;
  toutSauvegarder();
});

document.getElementById('fermer-detail').addEventListener('click', function () {
  fenetreDetail.hidden = true;
  challengeOuvert = null;
  toutAfficher();
});


// =====================================================================
// 12. LES CONSEILS (le bouton "i")
// =====================================================================

const fenetreConseils = document.getElementById('fenetre-conseils');
document.getElementById('bouton-conseils').addEventListener('click', function () {
  fenetreConseils.hidden = false;
  fenetreConseils.scrollTop = 0;
});
document.getElementById('fermer-conseils').addEventListener('click', function () {
  fenetreConseils.hidden = true;
});


// =====================================================================
// 13. ÉCRAN "PROFIL" : LE JOUEUR + L'HISTORIQUE DES CARTES
// =====================================================================

// 13a. Regrouper les challenges par carte, pour que chaque carte n'apparaisse qu'une fois.
// On range les challenges dans un "dictionnaire" : texte de la carte → liste de ses challenges.
function regrouperParCarte() {
  const groupes = {};
  challenges.forEach(function (ch) {
    const cle = ch.texte.trim();
    if (!groupes[cle]) groupes[cle] = [];  // première fois qu'on voit cette carte
    groupes[cle].push(ch);
  });

  // Pour chaque carte, on garde le challenge "principal" :
  // celui en cours s'il y en a un, sinon le plus récent.
  return Object.values(groupes).map(function (liste) {
    liste.sort(function (a, b) { return a.dateDebut < b.dateDebut ? -1 : 1; });
    const enCours = liste.find(estEnCours);
    const principal = enCours || liste[liste.length - 1];
    let etat = 'non-accomplie';
    if (enCours) etat = 'en-cours';
    else if (estReussi(principal)) etat = 'accomplie';
    return { texte: principal.texte, principal: principal, etat: etat };
  });
}

let filtreHistorique = 'toutes';

function afficherProfil() {
  const cartes = regrouperParCarte()
    .sort(function (a, b) { return a.principal.dateDebut < b.principal.dateDebut ? 1 : -1; }); // les plus récentes d'abord

  // 13b. Les informations générales
  const pseudo = joueur.pseudo.trim();
  // Le rond du profil ET la petite bulle en haut à gauche montrent la même chose
  [document.getElementById('avatar-joueur'), document.getElementById('bulle-profil')].forEach(function (rond) {
    rond.classList.toggle('sans-pseudo', !pseudo); // fond clair pour bien voir le logo
    if (pseudo) {
      rond.textContent = pseudo[0].toUpperCase(); // la 1re lettre du pseudo
    } else {
      rond.innerHTML = '<img src="images/logo.png" alt="">';
    }
  });
  const champPseudo = document.getElementById('pseudo-joueur');
  if (document.activeElement !== champPseudo) champPseudo.value = joueur.pseudo;

  // .filter(...).length = compter les cartes qui correspondent
  document.getElementById('stat-tirees').textContent = cartes.length;
  document.getElementById('stat-accomplies').textContent =
    cartes.filter(function (c) { return c.etat === 'accomplie'; }).length;
  document.getElementById('stat-en-cours').textContent =
    cartes.filter(function (c) { return c.etat === 'en-cours'; }).length;

  afficherCalendrier();

  // 13c. L'historique, selon le filtre choisi
  const aAfficher = cartes.filter(function (c) {
    if (filtreHistorique === 'accomplies') return c.etat === 'accomplie';
    if (filtreHistorique === 'non-accomplies') return c.etat === 'non-accomplie';
    return true; // "Toutes"
  });
  document.querySelectorAll('#filtre-historique .puce').forEach(function (puce) {
    puce.classList.toggle('actif', puce.dataset.filtre === filtreHistorique);
  });
  document.getElementById('filtre-historique').hidden = cartes.length === 0;
  document.getElementById('historique-vide').hidden = cartes.length > 0;

  const zone = document.getElementById('liste-historique');
  zone.innerHTML = '';
  aAfficher.forEach(function (c) {
    const element = document.createElement('div');
    element.className = 'element-historique';

    const carte = fabriquerCarte(c.texte);
    const pastille = document.createElement('span');
    if (c.etat === 'accomplie') {
      pastille.className = 'pastille reussi';
      pastille.textContent = '✔';                     // juste le petit symbole
      pastille.title = 'Accomplie';                    // le mot reste lisible par les lecteurs d'écran
    } else if (c.etat === 'en-cours') {
      pastille.className = 'pastille en-cours';
      pastille.textContent = '⏳ En cours';
    } else {
      pastille.className = 'pastille rate';
      pastille.textContent = '✖';
      pastille.title = 'Non accomplie';
    }
    carte.appendChild(pastille);

    element.appendChild(carte);
    element.addEventListener('click', function () { ouvrirDetail(c.principal); });
    zone.appendChild(element);
  });
}

// 13d. LE CALENDRIER : les jours où le joueur a tenu un challenge

let moisAffiche = aujourdhui().slice(0, 7); // les 7 premiers caractères : "2026-12"
let jourChoisi = null;                      // le jour touché par le joueur (ou aucun)

// Fabrique un dictionnaire : date → liste des cartes tenues ce jour-là
//   { "2026-12-10": ["Ton nez…", "Chiche…"], "2026-12-11": [...] }
function joursRealises() {
  const realises = {};
  challenges.forEach(function (ch) {
    // l'essai actuel + les anciens essais (s'il a été retenté)
    const essais = (ch.tentatives || []).concat([ch]);
    essais.forEach(function (essai) {
      essai.jours.forEach(function (tenu, i) {
        if (!tenu) return;                          // case pas cochée : on passe
        const date = ajouterJours(essai.dateDebut, i);
        if (!realises[date]) realises[date] = [];
        realises[date].push(ch.texte);
      });
    });
  });
  return realises;
}

function afficherCalendrier() {
  const realises = joursRealises();
  const annee = Number(moisAffiche.slice(0, 4));
  const mois = Number(moisAffiche.slice(5, 7));      // 1 = janvier

  // Le titre : "décembre 2026"
  document.getElementById('nom-mois').textContent =
    new Date(annee, mois - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  // Pas de mois suivant après le mois actuel (rien n'a encore pu y être fait)
  document.getElementById('mois-suivant').disabled = moisAffiche >= aujourdhui().slice(0, 7);

  const grille = document.getElementById('grille-calendrier');
  grille.innerHTML = '';

  // Cases vides avant le 1er du mois, pour qu'il tombe sous le bon jour de la semaine.
  // getDay() donne 0 pour dimanche, 1 pour lundi… ; on décale pour commencer au lundi.
  const decalage = (new Date(annee, mois - 1, 1).getDay() + 6) % 7;
  for (let i = 0; i < decalage; i++) {
    grille.appendChild(document.createElement('span'));
  }

  const nombreDeJours = new Date(annee, mois, 0).getDate(); // le "jour 0" du mois suivant = le dernier jour de ce mois
  for (let jour = 1; jour <= nombreDeJours; jour++) {
    const date = moisAffiche + '-' + String(jour).padStart(2, '0');
    const cartesDuJour = realises[date] || [];

    const caseJour = document.createElement('button');
    caseJour.type = 'button';
    caseJour.className = 'calendrier-jour';
    caseJour.textContent = jour;
    if (cartesDuJour.length > 0) {
      caseJour.classList.add('realise');
      if (cartesDuJour.length > 1) {            // plusieurs challenges tenus ce jour-là
        const nombre = document.createElement('small');
        nombre.textContent = cartesDuJour.length;
        caseJour.appendChild(nombre);
      }
    }
    if (date === aujourdhui()) caseJour.classList.add('aujourdhui');
    if (date === jourChoisi) caseJour.classList.add('choisi');
    caseJour.addEventListener('click', function () {
      jourChoisi = (jourChoisi === date) ? null : date; // 2e toucher = on referme
      afficherCalendrier();
    });
    grille.appendChild(caseJour);
  }

  // Le détail du jour touché
  const detail = document.getElementById('detail-jour');
  detail.hidden = !jourChoisi || jourChoisi.slice(0, 7) !== moisAffiche;
  if (detail.hidden) return;
  detail.innerHTML = '';
  const titre = document.createElement('strong');
  titre.textContent = versDate(jourChoisi).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  detail.appendChild(titre);
  const cartesDuJour = realises[jourChoisi] || [];
  if (cartesDuJour.length === 0) {
    const ligne = document.createElement('p');
    ligne.textContent = 'Aucun challenge tenu ce jour-là.';
    detail.appendChild(ligne);
  }
  cartesDuJour.forEach(function (texte) {
    const ligne = document.createElement('p');
    ligne.textContent = '✓ ' + texte;
    detail.appendChild(ligne);
  });
}

// Changer de mois : on ajoute ou retire 1 mois
function changerMois(ecart) {
  const annee = Number(moisAffiche.slice(0, 4));
  const mois = Number(moisAffiche.slice(5, 7));
  moisAffiche = versTexte(new Date(annee, mois - 1 + ecart, 1)).slice(0, 7);
  jourChoisi = null;
  afficherCalendrier();
}
document.getElementById('mois-precedent').addEventListener('click', function () { changerMois(-1); });
document.getElementById('mois-suivant').addEventListener('click', function () { changerMois(1); });

// Le pseudo est enregistré à chaque lettre tapée
document.getElementById('pseudo-joueur').addEventListener('input', function (evenement) {
  joueur.pseudo = evenement.target.value;
  toutSauvegarder();
  afficherProfil();
});

document.querySelectorAll('#filtre-historique .puce').forEach(function (puce) {
  puce.addEventListener('click', function () {
    filtreHistorique = puce.dataset.filtre;

    // Les filtres ne doivent pas "sauter" sur l'écran quand la liste change de taille.
    // 1. On note où se trouvent les filtres sur l'écran AVANT le changement
    const filtres = document.getElementById('filtre-historique');
    const positionAvant = filtres.getBoundingClientRect().top;

    afficherProfil(); // 2. on affiche les cartes du nouveau filtre

    // 3. On calcule de combien il faut défiler pour remettre les filtres au même endroit
    const cible = window.scrollY + filtres.getBoundingClientRect().top - positionAvant;
    // 4. Si la page est devenue trop courte pour ça, on l'allonge par le bas (espace vide)
    const ecran = document.getElementById('ecran-profil');
    ecran.style.minHeight = '';
    const manque = cible + window.innerHeight - document.documentElement.scrollHeight;
    if (manque > 0) ecran.style.minHeight = (ecran.offsetHeight + manque) + 'px';
    window.scrollTo(0, cible);
  });
});


// =====================================================================
// 13 ter. RETENTER UN CHALLENGE RATÉ
// =====================================================================

const champDateRetenter = document.getElementById('date-retenter');

function afficherRetenter(ch) {
  const zone = document.getElementById('zone-retenter');
  const message = document.getElementById('message-retenter');
  const boutonRetenter = document.getElementById('bouton-retenter');
  document.getElementById('choix-retenter').hidden = true;
  message.textContent = '';

  // Seulement pour un challenge terminé ET raté
  zone.hidden = !(estTermine(ch) && !estReussi(ch));
  if (zone.hidden) return;

  // Règle du jeu : un seul challenge en cours par paquet
  const paquet = paquets.find(function (p) { return p.id === ch.paquetId; });
  const enCours = paquet ? challengeDuPaquet(paquet) : null;
  boutonRetenter.hidden = !!enCours;
  if (enCours) {
    message.textContent = 'Tu pourras le retenter quand ton challenge en cours dans le paquet « '
      + paquet.nom + ' » sera terminé (ou annulé).';
  }
}

document.getElementById('bouton-retenter').addEventListener('click', function () {
  document.getElementById('bouton-retenter').hidden = true;
  document.getElementById('choix-retenter').hidden = false;
  initialiserDatesRetenter();
});

const champFinRetenter = document.getElementById('date-fin-retenter');
const initialiserDatesRetenter = relierDates(champDateRetenter, champFinRetenter, 'dates-retenter');

document.getElementById('confirmer-retenter').addEventListener('click', function () {
  const ch = challengeOuvert;
  preparerNotes(ch);

  // 1. On range l'essai raté dans "tentatives" (rien ne se perd, ni les cases ni les notes)
  if (!ch.tentatives) ch.tentatives = [];
  ch.tentatives.push({
    dateDebut: ch.dateDebut,
    jours: ch.jours,
    notes: ch.notes,
    bilan: ch.bilan,
    annule: !!ch.annule,
    dateAnnulation: ch.dateAnnulation,
    cloture: true,
    reussi: false
  });

  // 2. On repart à zéro avec la nouvelle date : le challenge quitte la catégorie "Raté"
  ch.dateDebut = champDateRetenter.value || aujourdhui();
  ch.jours = casesVides(dureeChoisie(champDateRetenter, champFinRetenter));
  ch.notes = ch.jours.map(function () { return ''; });
  ch.bilan = '';
  ch.annule = false;
  delete ch.dateAnnulation;
  delete ch.cloture;
  delete ch.dateCloture;
  delete ch.reussi;

  toutSauvegarder();
  fenetreDetail.hidden = true;
  challengeOuvert = null;
  toutAfficher();
  afficherEcran('ecran-profil');
});

// Fabrique le petit bloc qui résume un essai : dates, résultat, notes
function fabriquerBlocEssai(e, numero) {
  const t = e.essai;
  const bloc = document.createElement('div');
  bloc.className = 'tentative';

  let resultat = t.jours.filter(Boolean).length + '/' + t.jours.length;
  if (t.annule) resultat += ' · abandonné';
  else if (e.challenge && estEnCours(t)) resultat += ' · en cours';
  else if (estReussi(t)) resultat += ' · accompli ✓';
  else resultat += ' · non accompli';

  const titre = document.createElement('p');
  titre.className = 'tentative-titre';
  titre.textContent = 'Essai ' + numero + ' · du ' + formaterDate(t.dateDebut) + ' au '
    + formaterDate(dateFin(t)) + ' · ' + resultat;
  bloc.appendChild(titre);

  let aDesNotes = false;
  (t.notes || []).forEach(function (note, i) {
    if (!note) return;
    aDesNotes = true;
    const ligne = document.createElement('p');
    ligne.className = 'tentative-note';
    ligne.textContent = 'Jour ' + (i + 1) + ' : ' + note;
    bloc.appendChild(ligne);
  });
  if (t.bilan) {
    aDesNotes = true;
    const ligne = document.createElement('p');
    ligne.className = 'tentative-note';
    ligne.textContent = 'Bilan : ' + t.bilan;
    bloc.appendChild(ligne);
  }
  if (!aDesNotes) {
    const ligne = document.createElement('p');
    ligne.className = 'tentative-note';
    ligne.textContent = 'Pas de notes pour cet essai.';
    bloc.appendChild(ligne);
  }
  return bloc;
}

// Les autres essais de cette carte, en lecture seule, du plus récent au plus ancien
function afficherTentatives(ch) {
  const zone = document.getElementById('zone-tentatives');
  const liste = document.getElementById('liste-tentatives');
  liste.innerHTML = '';

  const essais = essaisDeLaCarte(ch.texte);
  zone.hidden = essais.length <= 1; // un seul essai = rien d'autre à montrer
  if (zone.hidden) return;

  for (let k = essais.length - 1; k >= 0; k--) {  // on part de la fin = le plus récent
    if (essais[k].challenge === ch) continue;      // celui qu'on regarde déjà au-dessus
    liste.appendChild(fabriquerBlocEssai(essais[k], k + 1));
  }
}


// =====================================================================
// 13 quinquies. IMPRIMER SON JEU DE CARTES
// Étape 1 : choisir les cartes → Étape 2 : aperçu + PDF → Étape 3 : trouver une imprimerie
// =====================================================================

const fenetreImpression = document.getElementById('fenetre-impression');
let cartesAImprimer = new Set();   // les cartes choisies (un Set = une liste sans doublons)

// Pour retrouver la même étape après avoir rechargé la page, on retient où en est le joueur
let impression = null;   // { paquetId, etape, cartes, telecharge, plan }

function sauvegarderImpression() {
  if (impression) impression.cartes = Array.from(cartesAImprimer); // un Set ne se sauvegarde pas tel quel
  sauvegarder('profasar-impression', impression);
}

function fermerImpression() {
  fenetreImpression.hidden = true;
  impression = null;          // fenêtre fermée : plus rien à retrouver
  sauvegarderImpression();
}

function montrerEtapeImpression(nom) {
  ['choix', 'apercu', 'plan'].forEach(function (etape) {
    document.getElementById('impression-etape-' + etape).hidden = etape !== nom;
  });
  fenetreImpression.scrollTop = 0;
  if (impression) { impression.etape = nom; sauvegarderImpression(); }
}

// Va à l'étape "Où faire imprimer ?" (après le téléchargement, ou en passant l'étape)
function allerAuPlan(telecharge) {
  impression.telecharge = telecharge;
  impression.plan = null;
  document.getElementById('message-pdf').hidden = !telecharge;
  document.getElementById('champ-adresse').value = joueur.adresse || '';
  document.getElementById('zone-plan').hidden = true;
  document.getElementById('message-position').textContent = '';
  montrerEtapeImpression('plan');
}

// --- Étape 1 : choisir les cartes ---
document.getElementById('bouton-imprimer').addEventListener('click', function () {
  cartesAImprimer = new Set();
  impression = { paquetId: paquetActif().id, etape: 'choix', cartes: [], telecharge: false, plan: null };
  afficherChoixImpression();
  montrerEtapeImpression('choix');
  fenetreImpression.hidden = false;
});

function afficherChoixImpression() {
  const p = paquetActif();
  const zone = document.getElementById('impression-cartes');
  zone.innerHTML = '';
  p.cartes.forEach(function (c) {
    const carte = fabriquerCarte(c.texte);
    if (cartesAImprimer.has(c.id)) carte.classList.add('choisie');
    carte.addEventListener('click', function () {
      // 1er toucher : choisie. 2e toucher : plus choisie.
      if (cartesAImprimer.has(c.id)) cartesAImprimer.delete(c.id);
      else cartesAImprimer.add(c.id);
      afficherChoixImpression();
    });
    zone.appendChild(carte);
  });

  const toutes = cartesAImprimer.size === p.cartes.length;
  // Le bouton devient noir quand tout est sélectionné (et redevient comme avant sinon)
  document.getElementById('impression-tout').classList.toggle('actif', toutes && p.cartes.length > 0);
  const n = cartesAImprimer.size;
  document.getElementById('impression-compteur').textContent = n + (n > 1 ? ' cartes choisies' : ' carte choisie');
  document.getElementById('impression-suivant').disabled = n === 0;
  sauvegarderImpression();
}

document.getElementById('impression-tout').addEventListener('click', function () {
  const p = paquetActif();
  if (cartesAImprimer.size === p.cartes.length) cartesAImprimer = new Set();
  else cartesAImprimer = new Set(p.cartes.map(function (c) { return c.id; }));
  afficherChoixImpression();
});

document.getElementById('impression-annuler').addEventListener('click', fermerImpression);

// --- Étape 2 : dessiner les pages, puis fabriquer le PDF ---
// Les mesures sont en millimètres. On dessine sur un "canvas" (une feuille de dessin en pixels).
const MM = 10;                         // 10 pixels par millimètre : assez net pour l'imprimerie
const FEUILLE = { l: 210, h: 297 };    // une feuille A4
const CARTE_IMP = { l: 42, h: 65 };    // une mini carte
const COLONNES = 4, LIGNES = 4, ECART = 4;   // 16 cartes par feuille, 4 mm entre elles
const MARGE_G = (FEUILLE.l - COLONNES * CARTE_IMP.l - (COLONNES - 1) * ECART) / 2;
const MARGE_H = (FEUILLE.h - LIGNES * CARTE_IMP.h - (LIGNES - 1) * ECART) / 2;

let pdfPret = null;   // le fichier PDF fabriqué, prêt à télécharger

document.getElementById('impression-suivant').addEventListener('click', function () {
  montrerEtapeImpression('apercu');
  preparerApercu();
});
document.getElementById('impression-retour').addEventListener('click', function () {
  montrerEtapeImpression('choix');
});

function chargerImage(chemin) {
  return new Promise(function (ok, erreur) {
    const image = new Image();
    image.onload = function () { ok(image); };
    image.onerror = erreur;
    image.src = chemin;
  });
}

// Coupe un texte en lignes qui tiennent dans une largeur donnée
function couperEnLignes(ctx, texte, largeurMax) {
  const mots = texte.split(' ');
  const lignes = [];
  let ligne = '';
  mots.forEach(function (mot) {
    const essai = ligne ? ligne + ' ' + mot : mot;
    if (ctx.measureText(essai).width <= largeurMax || !ligne) ligne = essai;
    else { lignes.push(ligne); ligne = mot; }
  });
  if (ligne) lignes.push(ligne);
  return lignes;
}

const RAYON = 3;   // les coins arrondis des cartes : 3 mm, comme un vrai jeu de cartes

// Trace le contour d'une carte avec des coins arrondis (on le remplit ou on le dessine ensuite)
function contourCarte(ctx, x, y) {
  const l = CARTE_IMP.l * MM, h = CARTE_IMP.h * MM, r = RAYON * MM;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + l, y, x + l, y + h, r);   // coin en haut à droite
  ctx.arcTo(x + l, y + h, x, y + h, r);   // coin en bas à droite
  ctx.arcTo(x, y + h, x, y, r);           // coin en bas à gauche
  ctx.arcTo(x, y, x + l, y, r);           // coin en haut à gauche
  ctx.closePath();
}

// Le recto : carte noire, texte jaune, comme dans l'appli
function dessinerRecto(ctx, x, y, texte) {
  ctx.fillStyle = '#000000';
  contourCarte(ctx, x, y);
  ctx.fill();

  // Espace insécable devant ! ? : ; (ils ne partent jamais seuls à la ligne)
  texte = texte.trim().replace(/ ([!?:;])/g, '\u00A0$1');
  const largeurMax = 34 * MM, hauteurMax = 54 * MM;
  // On essaie une grande taille de texte, et on réduit jusqu'à ce que tout rentre
  let taille = 6.5 * MM, lignes;
  while (true) {
    ctx.font = taille + 'px "Fjalla One", sans-serif';
    lignes = couperEnLignes(ctx, texte, largeurMax);
    const tropLarge = lignes.some(function (l) { return ctx.measureText(l).width > largeurMax; });
    if ((!tropLarge && lignes.length * taille * 1.3 <= hauteurMax) || taille <= 2.5 * MM) break;
    taille -= 0.25 * MM;
  }
  ctx.fillStyle = '#FCCE01';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const hauteurLigne = taille * 1.3;
  const depart = y + (CARTE_IMP.h * MM - lignes.length * hauteurLigne) / 2 + hauteurLigne / 2;
  lignes.forEach(function (l, i) {
    ctx.fillText(l, x + CARTE_IMP.l * MM / 2, depart + i * hauteurLigne);
  });
}

// Le verso : fond jaune avec ton logo, comme le dos des cartes dans l'appli
function dessinerVerso(ctx, x, y, logo) {
  ctx.fillStyle = '#FCCE01';
  contourCarte(ctx, x, y);
  ctx.fill();
  const largeurLogo = CARTE_IMP.l * 0.6 * MM;
  const hauteurLogo = largeurLogo * logo.height / logo.width;
  const haut = y + (CARTE_IMP.h * MM - hauteurLogo) / 2 + 2 * MM;
  ctx.drawImage(logo, x + (CARTE_IMP.l * MM - largeurLogo) / 2, haut, largeurLogo, hauteurLogo);
  ctx.fillStyle = '#000000';
  ctx.font = (3.2 * MM) + 'px "Fjalla One", sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText('Profasar', x + CARTE_IMP.l * 0.88 * MM, haut - 0.5 * MM);
}

// Fabrique une page. "elements" = les cartes à placer : { texte: ... } pour un recto, 'verso' pour le dos
function dessinerPage(elements, numero, total, nomPaquet, logo) {
  const canvas = document.createElement('canvas');
  canvas.width = FEUILLE.l * MM;
  canvas.height = FEUILLE.h * MM;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Les indications pour l'imprimerie, en haut de chaque page
  ctx.fillStyle = '#555555';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 ' + (2.6 * MM) + 'px "Quicksand", sans-serif';
  ctx.fillText('Profasar · « ' + nomPaquet + ' » · page ' + numero + '/' + total,
    canvas.width / 2, MARGE_H / 2 * MM - 1.6 * MM);
  ctx.fillText('Cartes 42 × 65 mm, coins arrondis (3 mm) · Carton 350 g/m² pelliculé (plastifié) · Découper le long des traits',
    canvas.width / 2, MARGE_H / 2 * MM + 1.8 * MM);
  // Et en bas : à quoi sert la carte jaune
  ctx.fillText('La carte jaune est le dos, le même pour toutes les cartes : à imprimer au verso de chaque carte.',
    canvas.width / 2, (FEUILLE.h - MARGE_H / 2) * MM);

  elements.forEach(function (element, i) {
    const colonne = i % COLONNES;
    const ligne = Math.floor(i / COLONNES);
    const x = (MARGE_G + colonne * (CARTE_IMP.l + ECART)) * MM;
    const y = (MARGE_H + ligne * (CARTE_IMP.h + ECART)) * MM;
    if (element === 'verso') dessinerVerso(ctx, x, y, logo);
    else dessinerRecto(ctx, x, y, element.texte);
    // Le trait de coupe, fin et gris, qui suit les coins arrondis
    ctx.strokeStyle = '#999999';
    ctx.lineWidth = 0.2 * MM;
    contourCarte(ctx, x, y);
    ctx.stroke();
  });
  return canvas;
}

// Transforme un canvas en image JPEG (une suite d'octets)
function versJPEG(canvas) {
  return new Promise(function (ok) {
    canvas.toBlob(function (blob) {
      blob.arrayBuffer().then(function (tampon) { ok({ blob: blob, octets: new Uint8Array(tampon) }); });
    }, 'image/jpeg', 0.92);
  });
}

// Fabrique un vrai fichier PDF, avec une image pleine page par page.
// Un PDF, c'est du texte qui décrit des "objets" numérotés (le document, les pages, les images),
// suivi d'une table qui dit à quel endroit du fichier commence chaque objet.
function fabriquerPDF(images, largeurPx, hauteurPx) {
  const encodeur = new TextEncoder();
  const morceaux = [];
  const positions = [];
  let taille = 0;
  function ajouter(x) {
    const octets = typeof x === 'string' ? encodeur.encode(x) : x;
    morceaux.push(octets);
    taille += octets.length;
  }
  const L = 595.28, H = 841.89;   // une page A4, en "points" (l'unité des PDF)
  const nbObjets = 2 + images.length * 3;

  ajouter('%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n');
  positions[1] = taille;
  ajouter('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const pages = images.map(function (_, i) { return (3 + i * 3) + ' 0 R'; }).join(' ');
  positions[2] = taille;
  ajouter('2 0 obj\n<< /Type /Pages /Kids [' + pages + '] /Count ' + images.length + ' >>\nendobj\n');

  images.forEach(function (octets, i) {
    const nPage = 3 + i * 3, nContenu = nPage + 1, nImage = nPage + 2;
    positions[nPage] = taille;
    ajouter(nPage + ' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + L + ' ' + H + '] '
      + '/Resources << /XObject << /Im0 ' + nImage + ' 0 R >> >> /Contents ' + nContenu + ' 0 R >>\nendobj\n');
    const dessin = 'q ' + L + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
    positions[nContenu] = taille;
    ajouter(nContenu + ' 0 obj\n<< /Length ' + dessin.length + ' >>\nstream\n' + dessin + '\nendstream\nendobj\n');
    positions[nImage] = taille;
    ajouter(nImage + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + largeurPx + ' /Height ' + hauteurPx
      + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + octets.length + ' >>\nstream\n');
    ajouter(octets);
    ajouter('\nendstream\nendobj\n');
  });

  const debutTable = taille;
  let table = 'xref\n0 ' + (nbObjets + 1) + '\n0000000000 65535 f \n';
  for (let n = 1; n <= nbObjets; n++) table += String(positions[n]).padStart(10, '0') + ' 00000 n \n';
  ajouter(table);
  ajouter('trailer\n<< /Size ' + (nbObjets + 1) + ' /Root 1 0 R >>\nstartxref\n' + debutTable + '\n%%EOF\n');
  return new Blob(morceaux, { type: 'application/pdf' });
}

async function preparerApercu() {
  const zone = document.getElementById('impression-pages');
  const attente = document.getElementById('impression-attente');
  const bouton = document.getElementById('impression-telecharger');
  zone.innerHTML = '';
  attente.hidden = false;
  attente.textContent = 'Préparation de l’aperçu…';
  bouton.disabled = true;
  pdfPret = null;

  try {
    const p = paquetActif();
    const cartes = p.cartes.filter(function (c) { return cartesAImprimer.has(c.id); });
    // On attend que les polices et le logo soient prêts avant de dessiner
    await document.fonts.load('40px "Fjalla One"');
    await document.fonts.load('600 40px "Quicksand"');
    const logo = await chargerImage('images/logo.png');

    // Toutes les cartes choisies, puis UN SEUL dos (ils sont tous pareils : pas de gaspillage)
    const elements = cartes.concat(['verso']);
    // On remplit les feuilles 16 par 16 : tout tient sur la même page quand c'est possible
    const feuilles = [];
    for (let i = 0; i < elements.length; i += COLONNES * LIGNES) feuilles.push(elements.slice(i, i + COLONNES * LIGNES));
    const total = feuilles.length;
    const images = [];
    for (let i = 0; i < feuilles.length; i++) {
      const canvas = dessinerPage(feuilles[i], i + 1, total, p.nom, logo);
      const jpeg = await versJPEG(canvas);
      images.push(jpeg.octets);
      const apercu = document.createElement('img');
      apercu.src = URL.createObjectURL(jpeg.blob);
      apercu.alt = 'Page ' + (i + 1);
      zone.appendChild(apercu);
    }
    pdfPret = fabriquerPDF(images, FEUILLE.l * MM, FEUILLE.h * MM);
    attente.textContent = cartes.length + (cartes.length > 1 ? ' cartes' : ' carte') + ' + 1 dos · '
      + total + (total > 1 ? ' pages' : ' page');
    bouton.disabled = false;
  } catch (erreur) {
    attente.textContent = 'Oups, l’aperçu n’a pas pu être préparé. Vérifie ta connexion et réessaie.';
  }
}

document.getElementById('impression-telecharger').addEventListener('click', function () {
  if (!pdfPret) return;
  // Un nom de fichier simple : sans accents ni symboles (certains téléphones n'aiment pas ça)
  const nomSimple = paquetActif().nom
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')   // é → e, à → a…
    .replace(/[^A-Za-z0-9]+/g, '-')                     // tout le reste → tiret
    .replace(/^-+|-+$/g, '');                           // pas de tiret au début ni à la fin
  const nom = 'Profasar-' + (nomSimple || 'cartes') + '.pdf';
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(pdfPret);
  lien.download = nom;          // "download" = télécharger au lieu d'ouvrir
  document.body.appendChild(lien);
  lien.click();
  setTimeout(function () { lien.remove(); }, 1000); // on attend un peu, sinon le nom du fichier se perd

  allerAuPlan(true);   // page suivante : trouver une imprimerie
});

// "Passer cette étape" : on va au plan sans télécharger
document.getElementById('impression-passer').addEventListener('click', function () {
  allerAuPlan(false);
});

// --- Étape 3 : les imprimeries près de chez soi, sur un plan Google Maps ---

// LA CLÉ GOOGLE MAPS : colle-la entre les deux apostrophes.
// - Sans clé : un plan simple (on le déplace avec 2 doigts, et les infos s'ouvrent dans Google Maps).
// - Avec la clé : un vrai plan (1 doigt suffit) et la fiche Google de l'imprimerie s'affiche quand on la touche.
const CLE_GOOGLE_MAPS = '';

let googleMapsPret = null;   // pour ne charger Google Maps qu'une seule fois
function chargerGoogleMaps() {
  if (!googleMapsPret) {
    googleMapsPret = new Promise(function (ok, erreur) {
      window.quandGoogleMapsEstPret = ok;     // Google appellera cette fonction quand il sera prêt
      const script = document.createElement('script');
      script.src = 'https://maps.googleapis.com/maps/api/js?key=' + CLE_GOOGLE_MAPS
        + '&v=weekly&language=fr&region=FR&loading=async&callback=quandGoogleMapsEstPret';
      script.onerror = erreur;
      document.head.appendChild(script);
    });
  }
  return googleMapsPret;
}

let planGoogle = null;      // le plan interactif
let pointIci = null;        // l'adresse (ou la position) du joueur sur le plan

// Le dessin de la bulle "Ici" : bulle jaune, "Ici" écrit en noir (un petit dessin SVG : formes + texte)
const BULLE_ICI =
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="34" viewBox="0 0 40 34">'
  + '<path d="M5 1h30a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H25l-5 6-5-6H5a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4z" fill="#FCCE01" stroke="#000" stroke-width="1"/>'
  + '<text x="20" y="19" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold" font-size="13" fill="#000">Ici</text>'
  + '</svg>';

// Distance à vol d'oiseau entre deux points (en mètres), pour dire "à 650 m d'ici"
function distanceEnMetres(a, b) {
  const lat1 = typeof a.lat === 'function' ? a.lat() : a.lat, lng1 = typeof a.lng === 'function' ? a.lng() : a.lng;
  const lat2 = typeof b.lat === 'function' ? b.lat() : b.lat, lng2 = typeof b.lng === 'function' ? b.lng() : b.lng;
  const rad = Math.PI / 180, R = 6371000;   // le rayon de la Terre
  const x = (lng2 - lng1) * rad * Math.cos((lat1 + lat2) / 2 * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * R;
}

function texteDistance(metres) {
  if (metres < 1000) return Math.round(metres / 10) * 10 + ' m';
  return (metres / 1000).toFixed(1).replace('.', ',') + ' km';
}
let reperes = [];           // les repères (épingles) des imprimeries sur le plan

// recherche = { adresse: '160 avenue…' } ou { centre: { lat, lng } } (la position du téléphone)
function afficherPlan(lienMaps, recherche) {
  // On retient la recherche, pour la refaire si la page est rechargée
  if (impression) { impression.plan = [lienMaps, recherche]; sauvegarderImpression(); }
  document.getElementById('lien-google-maps').href = lienMaps;
  document.getElementById('zone-plan').hidden = false;
  document.getElementById('fiche-imprimerie').hidden = true;
  const aide = document.getElementById('aide-plan');
  aide.textContent = 'Recherche des imprimeries…';

  // Avec la clé : le plan Google. Sans clé : le plan gratuit OpenStreetMap.
  document.getElementById('plan-google').hidden = !CLE_GOOGLE_MAPS;
  document.getElementById('plan-libre').hidden = !!CLE_GOOGLE_MAPS;
  const chercher = CLE_GOOGLE_MAPS ? chercherImprimeries : chercherImprimeriesLibre;
  chercher(recherche).catch(function () {
    aide.textContent = 'Oups, le plan n’a pas pu se charger. Vérifie ta connexion, ou essaie le bouton Google Maps :';
  });
}

// =====================================================================
// LE PLAN GRATUIT (sans clé) : OpenStreetMap, la carte du monde faite par ses utilisateurs
// - Leaflet : l'outil qui affiche le plan (on le déplace avec un doigt)
// - Nominatim : trouve une adresse sur le plan
// - Overpass : trouve les imprimeries enregistrées autour
// =====================================================================

let leafletPret = null;
function chargerLeaflet() {
  if (!leafletPret) {
    leafletPret = new Promise(function (ok, erreur) {
      const style = document.createElement('link');
      style.rel = 'stylesheet';
      style.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(style);
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = function () { ok(); };
      script.onerror = function (e) { leafletPret = null; erreur(e); };
      document.head.appendChild(script);
    });
  }
  return leafletPret;
}

let planLibre = null;
let calqueReperes = null;   // un "calque" qui regroupe tous les repères, pour les effacer d'un coup

// Les jours d'OpenStreetMap (en anglais) traduits en français
function traduireHoraires(texte) {
  const jours = { Mo: 'lun', Tu: 'mar', We: 'mer', Th: 'jeu', Fr: 'ven', Sa: 'sam', Su: 'dim', PH: 'jours fériés' };
  return texte.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, function (j) { return jours[j]; })
    .replace(/\boff\b/g, 'fermé').replace(/;\s*/g, ' · ');
}

async function chercherImprimeriesLibre(recherche) {
  const aide = document.getElementById('aide-plan');
  await chargerLeaflet();

  if (!planLibre) {
    // Leaflet se déplace avec un seul doigt (et on zoome avec deux doigts ou les boutons + / -)
    planLibre = L.map('plan-libre', { center: [46.6, 2.4], zoom: 5 });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(planLibre);
    calqueReperes = L.layerGroup().addTo(planLibre);
    planLibre.on('click', function () { document.getElementById('fiche-imprimerie').hidden = true; });
  }
  planLibre.invalidateSize();   // le plan vient d'apparaître : il recalcule sa taille

  // 1. Où est "ici" ?
  let centre = recherche.centre;
  if (!centre) {
    const reponse = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=fr&q='
      + encodeURIComponent(recherche.adresse));
    const resultats = await reponse.json();
    if (resultats.length === 0) {
      aide.textContent = 'Adresse introuvable. Vérifie-la (avec la ville) et réessaie.';
      return;
    }
    centre = { lat: Number(resultats[0].lat), lng: Number(resultats[0].lon) };
  }
  pointIci = centre;

  // 2. Les imprimeries autour (5 km, puis 15 km si on n'en trouve aucune)
  async function chercherDans(rayon) {
    const autour = '(around:' + rayon + ',' + centre.lat + ',' + centre.lng + ');';
    const requete = '[out:json][timeout:25];('
      + 'nwr["shop"="copyshop"]' + autour
      + 'nwr["craft"="printer"]' + autour
      + 'nwr["shop"="printing"]' + autour
      + ');out center tags 40;';
    const reponse = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(requete),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    const donnees = await reponse.json();
    return donnees.elements.filter(function (e) { return e.tags && e.tags.name; });
  }
  let elements = await chercherDans(5000);
  if (elements.length === 0) elements = await chercherDans(15000);

  // On transforme chaque résultat en "lieu", avec les mêmes noms que les fiches Google
  const lieux = elements.map(function (e) {
    const t = e.tags;
    const position = e.center ? { lat: e.center.lat, lng: e.center.lon } : { lat: e.lat, lng: e.lon };
    const rue = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
    const ville = [t['addr:postcode'], t['addr:city']].filter(Boolean).join(' ');
    const adresse = [rue, ville].filter(Boolean).join(', ');
    return {
      displayName: t.name,
      location: position,
      formattedAddress: adresse,
      nationalPhoneNumber: t.phone || t['contact:phone'],
      websiteURI: t.website || t['contact:website'],
      horaires: t.opening_hours ? traduireHoraires(t.opening_hours) : '',
      // Le bouton vers Google Maps : on y retrouve les avis, les horaires à jour, et on peut appeler
      googleMapsURI: 'https://www.google.com/maps/search/?api=1&query='
        + encodeURIComponent(t.name + ' ' + (adresse || (position.lat + ',' + position.lng)))
    };
  });

  // 3. Les repères : d'abord on efface les anciens
  calqueReperes.clearLayers();
  document.getElementById('fiche-imprimerie').hidden = true;
  const ici = L.marker([centre.lat, centre.lng], {
    icon: L.divIcon({ className: 'repere-ici', html: BULLE_ICI, iconSize: [40, 34], iconAnchor: [20, 34] }),
    zIndexOffset: 1000,      // toujours au-dessus des imprimeries
    interactive: false
  }).addTo(calqueReperes);
  const points = [[centre.lat, centre.lng]];

  const iconeImprimante = '<span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#FCCE01" stroke-width="2.2"'
    + ' stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="1"/>'
    + '<rect x="7" y="14" width="10" height="7"/></svg></span>';
  lieux.forEach(function (lieu) {
    L.marker([lieu.location.lat, lieu.location.lng], {
      icon: L.divIcon({ className: 'repere-imprimerie', html: iconeImprimante, iconSize: [30, 30], iconAnchor: [15, 15] }),
      title: lieu.displayName
    }).on('click', function () { afficherFicheImprimerie(lieu); }).addTo(calqueReperes);
    points.push([lieu.location.lat, lieu.location.lng]);
  });

  if (lieux.length === 0) {
    planLibre.setView([centre.lat, centre.lng], 14);
    aide.textContent = 'Aucune imprimerie enregistrée par ici. Essaie le bouton Google Maps :';
    return;
  }
  // On cadre pour voir "Ici" et les imprimeries les plus proches
  lieux.sort(function (a, b) { return distanceEnMetres(centre, a.location) - distanceEnMetres(centre, b.location); });
  const proches = [[centre.lat, centre.lng]].concat(lieux.slice(0, 5).map(function (l) { return [l.location.lat, l.location.lng]; }));
  planLibre.fitBounds(proches, { padding: [30, 30], maxZoom: 16 });
  aide.textContent = lieux.length + (lieux.length > 1 ? ' imprimeries trouvées' : ' imprimerie trouvée')
    + '. Touche-en une pour voir ses informations. Pour toutes les imprimeries et leurs avis, ouvre Google Maps :';
}

async function chercherImprimeries(recherche) {
  const aide = document.getElementById('aide-plan');
  await chargerGoogleMaps();
  const { Map } = await google.maps.importLibrary('maps');
  const { Place } = await google.maps.importLibrary('places');

  if (!planGoogle) {
    planGoogle = new Map(document.getElementById('plan-google'), {
      center: recherche.centre || { lat: 46.6, lng: 2.4 },  // la France, en attendant
      zoom: 13,
      gestureHandling: 'greedy',     // "greedy" = on se déplace avec UN seul doigt
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      clickableIcons: false
    });
    planGoogle.addListener('click', function () {         // toucher le plan à côté : on ferme la fiche
      document.getElementById('fiche-imprimerie').hidden = true;
    });
  }

  // 1. Où est "ici" ? Avec la position du téléphone, on le sait déjà.
  //    Avec une adresse écrite, on demande à Google de la trouver sur le plan.
  let centre = recherche.centre;
  if (!centre) {
    const reponse = await Place.searchByText({ textQuery: recherche.adresse, fields: ['location'], maxResultCount: 1 });
    if (reponse.places.length === 0) {
      aide.textContent = 'Adresse introuvable. Vérifie-la (avec la ville) et réessaie.';
      return;
    }
    centre = reponse.places[0].location;
  }
  pointIci = centre;

  // 2. On demande à Google les imprimeries autour d'"ici", avec les informations qu'on veut afficher
  const demande = {
    textQuery: 'imprimerie',
    fields: ['displayName', 'location', 'formattedAddress', 'rating', 'userRatingCount',
             'nationalPhoneNumber', 'websiteURI', 'regularOpeningHours', 'utcOffsetMinutes', 'googleMapsURI'],
    language: 'fr',
    maxResultCount: 15
  };
  demande.locationBias = { center: centre, radius: 5000 };   // dans un rayon d'environ 5 km
  const { places } = await Place.searchByText(demande);

  // On enlève les anciens repères
  reperes.forEach(function (r) { r.setMap(null); });
  reperes = [];
  const cadre = new google.maps.LatLngBounds();

  // 3. La bulle "Ici" : petite, jaune, avec "Ici" écrit en noir
  const repereIci = new google.maps.Marker({
    map: planGoogle,
    position: centre,
    title: 'Ici',
    zIndex: 1000,                      // toujours au-dessus des imprimeries
    clickable: false,
    icon: {
      url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(BULLE_ICI),
      scaledSize: new google.maps.Size(40, 34),
      anchor: new google.maps.Point(20, 34)   // la pointe de la bulle tombe pile sur l'adresse
    }
  });
  reperes.push(repereIci);
  cadre.extend(centre);

  // 4. Un repère par imprimerie
  places.forEach(function (lieu) {
    const repere = new google.maps.Marker({ map: planGoogle, position: lieu.location, title: lieu.displayName });
    repere.addListener('click', function () { afficherFicheImprimerie(lieu); });
    reperes.push(repere);
    cadre.extend(lieu.location);
  });

  if (places.length === 0) {
    aide.textContent = 'Aucune imprimerie trouvée par ici. Essaie une autre adresse.';
    planGoogle.setCenter(centre);
    planGoogle.setZoom(14);
    return;
  }
  planGoogle.fitBounds(cadre);   // on cadre le plan pour voir "Ici" et toutes les imprimeries
  aide.textContent = places.length + (places.length > 1 ? ' imprimeries trouvées' : ' imprimerie trouvée')
    + '. Touche-en une pour voir ses informations.';
}

// La fiche Google d'une imprimerie, posée sur le plan
async function afficherFicheImprimerie(lieu) {
  const fiche = document.getElementById('fiche-imprimerie');
  fiche.innerHTML = '';

  const fermer = fabriquerBouton('×', 'fiche-fermer', function () { fiche.hidden = true; });
  fermer.setAttribute('aria-label', 'Fermer');
  const nom = document.createElement('h4');
  nom.textContent = lieu.displayName;
  fiche.append(fermer, nom);

  function ligne(texte, classe) {
    const p = document.createElement('p');
    p.textContent = texte;
    if (classe) p.className = classe;
    fiche.appendChild(p);
    return p;
  }

  if (pointIci && lieu.location) ligne('🚶 À ' + texteDistance(distanceEnMetres(pointIci, lieu.location)) + ' d’ici');
  if (lieu.rating) {
    ligne('⭐ ' + lieu.rating.toFixed(1).replace('.', ',') + ' (' + (lieu.userRatingCount || 0) + ' avis)');
  }
  // Ouvert ou fermé en ce moment ? (Google le calcule avec les horaires)
  let ouvert;
  if (typeof lieu.isOpen === 'function') {     // seulement avec le plan Google
    try { ouvert = await lieu.isOpen(); } catch (e) { ouvert = undefined; }
  }
  if (ouvert === true) ligne('● Ouvert en ce moment', 'ouvert');
  if (ouvert === false) ligne('● Fermé en ce moment', 'ferme');
  if (lieu.horaires) ligne('🕒 ' + lieu.horaires);
  if (lieu.formattedAddress) ligne('📍 ' + lieu.formattedAddress);
  if (lieu.nationalPhoneNumber) ligne('📞 ' + lieu.nationalPhoneNumber);

  const boutons = document.createElement('div');
  boutons.className = 'fiche-boutons';
  function lien(texte, adresse, classe) {
    const a = document.createElement('a');
    a.textContent = texte;
    a.href = adresse;
    if (classe) a.className = classe;
    if (!adresse.startsWith('tel:')) { a.target = '_blank'; a.rel = 'noopener'; }
    boutons.appendChild(a);
  }
  // "tel:" = le téléphone propose d'appeler ce numéro
  if (lieu.nationalPhoneNumber) lien('Appeler', 'tel:' + lieu.nationalPhoneNumber.replace(/\s/g, ''), 'appeler');
  if (lieu.websiteURI) lien('Site web', lieu.websiteURI);
  if (lieu.googleMapsURI) lien('Voir sur Google Maps', lieu.googleMapsURI);
  fiche.appendChild(boutons);

  fiche.hidden = false;
}

document.getElementById('formulaire-adresse').addEventListener('submit', function (evenement) {
  evenement.preventDefault();   // empêche la page de se recharger
  const adresse = document.getElementById('champ-adresse').value.trim();
  if (!adresse) return;
  joueur.adresse = adresse;     // on s'en souvient pour la prochaine fois (seulement sur ce téléphone)
  toutSauvegarder();
  afficherPlan(
    'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('imprimerie près de ' + adresse),
    { adresse: adresse }
  );
});

document.getElementById('bouton-position').addEventListener('click', function () {
  const message = document.getElementById('message-position');
  if (!navigator.geolocation) {
    message.textContent = 'Ton téléphone ne permet pas de te localiser. Écris ton adresse.';
    return;
  }
  message.textContent = 'Recherche de ta position…';
  navigator.geolocation.getCurrentPosition(function (position) {
    message.textContent = '';
    const lat = position.coords.latitude.toFixed(5);
    const lng = position.coords.longitude.toFixed(5);
    afficherPlan(
      'https://www.google.com/maps/search/imprimerie/@' + lat + ',' + lng + ',14z',
      { centre: { lat: Number(lat), lng: Number(lng) } }
    );
  }, function () {
    message.textContent = 'Position refusée ou introuvable. Écris ton adresse à la place.';
  });
});

document.getElementById('impression-terminer').addEventListener('click', fermerImpression);

// Après un rechargement : on rouvre la fenêtre d'impression là où le joueur en était
function reprendreImpression() {
  const sauve = charger('profasar-impression', null);
  const p = sauve && paquets.find(function (q) { return q.id === sauve.paquetId; });
  if (!p || ecranActuel !== 'ecran-creer' || !paquetOuvert || paquetActifId !== p.id) {
    sauvegarder('profasar-impression', null);   // le paquet n'est plus là : on oublie
    return;
  }
  impression = sauve;
  // Seulement les cartes qui existent encore dans le paquet
  cartesAImprimer = new Set(sauve.cartes.filter(function (id) {
    return p.cartes.some(function (c) { return c.id === id; });
  }));
  afficherChoixImpression();
  fenetreImpression.hidden = false;

  if (sauve.etape === 'apercu' && cartesAImprimer.size > 0) {
    montrerEtapeImpression('apercu');
    preparerApercu();                       // on redessine l'aperçu
  } else if (sauve.etape === 'plan') {
    const plan = sauve.plan;
    allerAuPlan(sauve.telecharge);
    // On refait la même recherche (les anciennes sauvegardes avaient 3 éléments)
    if (plan) afficherPlan(plan[plan.length - 2], plan[plan.length - 1]);
  } else {
    montrerEtapeImpression('choix');
  }
}


// =====================================================================
// 13 quater. FERMER UNE FENÊTRE EN TOUCHANT À CÔTÉ
// =====================================================================
// Toucher la zone sombre autour d'une fenêtre fait comme son bouton
// "Fermer" (ou "Non", "Annuler"). On associe chaque fenêtre à son bouton :
const boutonsDeFermeture = {
  'fenetre-carte':        'fermer-carte',
  'fenetre-detail':       'fermer-detail',
  'fenetre-conseils':     'fermer-conseils',
  'fenetre-confirmation': 'confirmation-non',
  'fenetre-saisie':       'saisie-annuler',
  'fenetre-terminer':     'terminer-annuler',
  'fenetre-impression':   'impression-annuler'
};

Object.keys(boutonsDeFermeture).forEach(function (idFenetre) {
  const fenetre = document.getElementById(idFenetre);
  fenetre.addEventListener('click', function (evenement) {
    // evenement.target = l'endroit exact touché. Si c'est la fenêtre elle-même
    // (le fond sombre) et pas la boîte claire au milieu, on ferme.
    if (evenement.target === fenetre) {
      document.getElementById(boutonsDeFermeture[idFenetre]).click();
    }
  });
});


// =====================================================================
// 14. TOUT REDESSINER + DÉMARRAGE
// =====================================================================

function toutAfficher() {
  afficherSelecteurs();
  afficherCartes();
  afficherTirage();
  afficherChallenges();
  afficherProfil();
}

// Là où le joueur était la dernière fois (s'il a rechargé la page, par exemple)
const position = charger('profasar-position', null);
// Le paquet qui était ouvert existe-t-il toujours ? (.some = "au moins un qui…")
const paquetExiste = paquets.some(function (p) { return p.id === paquetActifId; });
if (position && paquetExiste) {
  paquetOuvert = position.paquetOuvert;
  paquetTirageOuvert = position.paquetTirageOuvert;
}

toutAfficher();

// La toute première fois, on montre l'accueil (avec "Commencer").
// Les fois d'après, on revient sur le dernier écran visité (ou sur "Crée").
const dejaVenu = charger('profasar-deja-venu', false);
if (dejaVenu) {
  const ecransPossibles = ['ecran-creer', 'ecran-tirer', 'ecran-profil'];
  if (position && position.ecran === 'ecran-accomplis') position.ecran = 'ecran-profil'; // l'ancien onglet
  if (position && ecransPossibles.includes(position.ecran)) {
    afficherEcran(position.ecran);
  } else {
    afficherEcran('ecran-creer');
  }
  reprendreImpression();   // la fenêtre d'impression était ouverte ? on la rouvre
} else {
  afficherEcran('ecran-accueil');
  sauvegarder('profasar-deja-venu', true); // le téléphone s'en souviendra
}

// =====================================================================
// 15. INSTALLATION SUR LE TÉLÉPHONE
// =====================================================================
// On démarre le "service worker" (voir service-worker.js), qui permet
// d'ouvrir l'appli sans connexion. Il ne fonctionne que sur un vrai site
// en https (comme GitHub Pages), pas en ouvrant le fichier directement.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('service-worker.js');
}
