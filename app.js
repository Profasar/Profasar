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
//     jours: [true, false, false, false, false, false] }   // les 6 cases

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

// Le paquet sélectionné en ce moment (le bouton noir en haut des écrans)
let paquetActifId = charger('profasar-paquet-actif', paquets[0].id);

function paquetActif() {
  return paquets.find(function (p) { return p.id === paquetActifId; }) || paquets[0];
}

function toutSauvegarder() {
  sauvegarder('profasar-paquets', paquets);
  sauvegarder('profasar-challenges', challenges);
  sauvegarder('profasar-paquet-actif', paquetActifId);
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

// Le dernier jour d'un challenge = début + 5 jours (6 jours en tout)
function dateFin(challenge) {
  return ajouterJours(challenge.dateDebut, 5);
}

function estEnCours(challenge) {
  // pas annulé, et pas encore terminé (ou pas encore commencé)
  return !challenge.annule && dateFin(challenge) >= aujourdhui();
}


// =====================================================================
// 4. CHANGER D'ÉCRAN
// =====================================================================

function afficherEcran(idEcran) {
  document.querySelectorAll('.ecran').forEach(function (ecran) {
    ecran.classList.remove('actif');
  });
  document.getElementById(idEcran).classList.add('actif');

  document.querySelectorAll('.navigation button').forEach(function (bouton) {
    bouton.classList.toggle('actif', bouton.dataset.allerVers === idEcran);
  });
  window.scrollTo(0, 0);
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
// 6. LE CHOIX DU PAQUET (les boutons ronds en haut de "Crée" et "Tire")
// =====================================================================

function afficherSelecteurs() {
  document.querySelectorAll('.choix-paquet').forEach(function (zone) {
    zone.innerHTML = '';
    paquets.forEach(function (p) {
      const puce = fabriquerBouton(p.nom, 'puce', function () {
        paquetActifId = p.id;
        arreterModification();
        toutSauvegarder();
        toutAfficher();
      });
      if (p.id === paquetActif().id) puce.classList.add('actif');
      zone.appendChild(puce);
    });
    // Le bouton "+ Nouveau paquet" n'apparaît que sur l'écran "Crée"
    if (zone.dataset.avecAjout) {
      zone.appendChild(fabriquerBouton('+ Nouveau paquet', 'puce ajout', creerPaquet));
    }
  });

  document.querySelectorAll('.nom-paquet-actif').forEach(function (endroit) {
    endroit.textContent = paquetActif().nom;
  });
}

function creerPaquet() {
  const nom = prompt('Nom du nouveau paquet ? (ex : Sport, Cuisine, Bien-être…)');
  if (!nom || !nom.trim()) return;
  const nouveau = { id: nouvelId(), nom: nom.trim(), remettre: true, cartes: [] };
  paquets.push(nouveau);
  paquetActifId = nouveau.id;
  toutSauvegarder();
  toutAfficher();
}

document.getElementById('bouton-renommer-paquet').addEventListener('click', function () {
  const p = paquetActif();
  const nom = prompt('Nouveau nom du paquet :', p.nom);
  if (!nom || !nom.trim()) return;
  p.nom = nom.trim();
  toutSauvegarder();
  toutAfficher();
});

document.getElementById('bouton-supprimer-paquet').addEventListener('click', function () {
  if (paquets.length === 1) {
    alert('Il te faut au moins un paquet. Tu peux le renommer ou vider ses cartes.');
    return;
  }
  const p = paquetActif();
  if (!confirm('Supprimer le paquet « ' + p.nom + ' » et ses ' + p.cartes.length + ' cartes ?')) return;
  paquets = paquets.filter(function (autre) { return autre.id !== p.id; });
  paquetActifId = paquets[0].id;
  toutSauvegarder();
  toutAfficher();
});


// =====================================================================
// 7. ÉCRAN "CRÉE" : LES CARTES DU PAQUET
// =====================================================================

const zonePaquet     = document.getElementById('mon-paquet');
const zonePredefinis = document.getElementById('liste-predefinis');
const champTexte     = document.getElementById('texte-carte');
const boutonValider  = document.getElementById('bouton-valider');
const boutonAnnuler  = document.getElementById('bouton-annuler');

let idEnModification = null; // la carte en cours de modification (null = aucune)

function afficherCartes() {
  const p = paquetActif();

  // Les cartes du paquet
  zonePaquet.innerHTML = '';
  p.cartes.forEach(function (c) {
    const carte = fabriquerCarte(c.texte);
    if (c.id === idEnModification) carte.classList.add('en-modification');

    const actions = document.createElement('div');
    actions.className = 'actions-carte';

    if (c.deCote) {
      carte.classList.add('de-cote');
      const etiquette = document.createElement('span');
      etiquette.className = 'etiquette';
      etiquette.textContent = 'de côté';
      carte.appendChild(etiquette);
      const boutonRemettre = fabriquerBouton('↩️', '', function () {
        c.deCote = false;  // la carte revient dans le paquet
        toutSauvegarder();
        toutAfficher();
      });
      boutonRemettre.title = 'Remettre dans le paquet';
      actions.appendChild(boutonRemettre);
    }

    const boutonModifier = fabriquerBouton('✏️', '', function () { commencerModification(c.id); });
    boutonModifier.title = 'Modifier';
    const boutonSupprimer = fabriquerBouton('🗑️', '', function () { supprimerCarte(c.id); });
    boutonSupprimer.title = 'Supprimer';

    actions.append(boutonModifier, boutonSupprimer);
    carte.appendChild(actions);
    zonePaquet.appendChild(carte);
  });

  document.getElementById('nombre-cartes').textContent = p.cartes.length;
  document.getElementById('paquet-vide').hidden = p.cartes.length > 0;

  // Les objectifs proposés : ceux déjà dans CE paquet n'y sont plus
  // (ils ont "déménagé" dans le paquet). Toucher une carte la sélectionne
  // (elle se grise) ; la toucher à nouveau la désélectionne.
  zonePredefinis.innerHTML = '';
  let nombreProposes = 0;
  OBJECTIFS_PREDEFINIS.forEach(function (objectif) {
    if (estDansLePaquet(objectif)) {
      selection.delete(objectif);
      return;
    }
    nombreProposes++;
    const carte = fabriquerCarte(objectif);
    carte.classList.add('cliquable');
    if (selection.has(objectif)) carte.classList.add('selectionnee');
    carte.addEventListener('click', function () {
      if (selection.has(objectif)) selection.delete(objectif);
      else selection.add(objectif);
      carte.classList.toggle('selectionnee');
      afficherBoutonAjouterSelection();
    });
    zonePredefinis.appendChild(carte);
  });
  document.getElementById('predefinis-epuises').hidden = nombreProposes > 0;
  document.getElementById('bouton-tout-ajouter').hidden = nombreProposes === 0;
  afficherBoutonAjouterSelection();
}

// Les objectifs proposés que le joueur a touchés, en attente du bouton "Ajouter"
const selection = new Set();
const boutonAjouterSelection = document.getElementById('bouton-ajouter-selection');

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
  toutAfficher();
});

function estDansLePaquet(texte) {
  return paquetActif().cartes.some(function (c) { return c.texte === texte; });
}

function ajouterCarte(texte) {
  if (estDansLePaquet(texte)) return; // pas de doublon
  paquetActif().cartes.push({ id: nouvelId(), texte: texte, deCote: false });
  toutSauvegarder();
  toutAfficher();
}

function supprimerCarte(id) {
  if (!confirm('Supprimer cette carte du paquet ?')) return;
  const p = paquetActif();
  p.cartes = p.cartes.filter(function (c) { return c.id !== id; });
  if (id === idEnModification) arreterModification();
  toutSauvegarder();
  toutAfficher();
}

function commencerModification(id) {
  const carte = paquetActif().cartes.find(function (c) { return c.id === id; });
  idEnModification = id;
  champTexte.value = carte.texte;
  boutonValider.textContent = 'Enregistrer la modification';
  boutonAnnuler.hidden = false;
  champTexte.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  afficherCartes();
}

function arreterModification() {
  idEnModification = null;
  champTexte.value = '';
  boutonValider.textContent = 'Ajouter au paquet';
  boutonAnnuler.hidden = true;
}

document.getElementById('formulaire-carte').addEventListener('submit', function (evenement) {
  evenement.preventDefault(); // empêche la page de se recharger
  const texte = champTexte.value.trim();
  if (!texte) return;

  if (idEnModification) {
    const carte = paquetActif().cartes.find(function (c) { return c.id === idEnModification; });
    carte.texte = texte;
    arreterModification();
    toutSauvegarder();
    toutAfficher();
  } else {
    champTexte.value = '';
    ajouterCarte(texte);
  }
});

boutonAnnuler.addEventListener('click', function () {
  arreterModification();
  afficherCartes();
});

document.getElementById('bouton-tout-ajouter').addEventListener('click', function () {
  OBJECTIFS_PREDEFINIS.forEach(function (objectif) {
    if (!estDansLePaquet(objectif)) {
      paquetActif().cartes.push({ id: nouvelId(), texte: objectif, deCote: false });
    }
  });
  selection.clear();
  toutSauvegarder();
  toutAfficher();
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

function afficherTirage() {
  const p = paquetActif();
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
  message.textContent = 'Choisis une carte (' + nombre + (nombre > 1 ? ' cartes' : ' carte') + ' dans le paquet)';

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

  // 3. Elle se retourne…
  setTimeout(function () { carte3d.classList.add('retournee'); }, 650);

  // 4. …et on propose la date de début
  setTimeout(function () {
    suiteTirage.style.top = (60 + grande + 30) + 'px';
    champDate.value = aujourdhui();
    afficherDatesChallenge();
    suiteTirage.classList.add('visible');
  }, 1400);
}

function fermerTirage() {
  fenetreTirage.hidden = true;
  carteTiree = null;
  tirageEnCours = false;
}

function afficherDatesChallenge() {
  const debut = champDate.value || aujourdhui();
  document.getElementById('dates-challenge').textContent =
    'Du ' + formaterDate(debut) + ' au ' + formaterDate(ajouterJours(debut, 5)) + ' (6 jours)';
}

caseRemettre.addEventListener('change', function () {
  paquetActif().remettre = caseRemettre.checked; // chaque paquet a son propre réglage
  toutSauvegarder();
});

champDate.addEventListener('change', afficherDatesChallenge);

document.getElementById('bouton-lancer').addEventListener('click', function () {
  const p = paquetActif();
  challenges.push({
    id: nouvelId(),
    paquetId: p.id,
    paquetNom: p.nom,
    texte: carteTiree.texte,
    dateDebut: champDate.value || aujourdhui(),
    jours: [false, false, false, false, false, false]
  });

  // Le réglage du paquet : si décoché, la carte est mise de côté
  if (!p.remettre) {
    const carte = p.cartes.find(function (c) { return c.id === carteTiree.carteId; });
    if (carte) carte.deCote = true;
  }

  fermerTirage();
  toutSauvegarder();
  toutAfficher();
  afficherEcran('ecran-accomplis');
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
  actionSiOui = siOui;
  fenetreConfirmation.hidden = false;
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

function demanderAnnulation(challenge) {
  demanderConfirmation(
    'Veux-tu vraiment annuler ton challenge ?',
    '« ' + challenge.texte + ' » partira dans ton historique comme raté, et tu pourras tirer une nouvelle carte dans ce paquet.',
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
    if (ecart > 0) {
      statut.textContent = ecart === 1 ? 'Commence demain' : 'Commence dans ' + ecart + ' jours';
    } else {
      const reussis = ch.jours.filter(Boolean).length; // compte les cases cochées
      statut.textContent = 'Jour ' + (1 - ecart) + ' sur 6 · ' + reussis + '/6 réussi' + (reussis > 1 ? 's' : '');
    }
    bloc.appendChild(statut);

    // Les 6 cases
    const jours = document.createElement('div');
    jours.className = 'jours';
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
    bloc.appendChild(actionsChallenge);

    zone.appendChild(bloc);
  });
}


// =====================================================================
// 10. RÉUSSI OU RATÉ ?
// =====================================================================

// Un challenge est terminé s'il a été annulé, ou si son 6e jour est passé
function estTermine(challenge) {
  return challenge.annule || dateFin(challenge) < aujourdhui();
}

// Réussi = les 6 jours tenus (6 cases cochées), sans abandon
function estReussi(challenge) {
  return !challenge.annule && challenge.jours.every(Boolean);
}

// Les notes : une par jour (6) + un bilan. Les anciens challenges n'en ont pas encore.
function preparerNotes(challenge) {
  if (!challenge.notes) challenge.notes = ['', '', '', '', '', ''];
  if (challenge.bilan === undefined) challenge.bilan = '';
}


// =====================================================================
// 11. LA FENÊTRE DÉTAIL : NOTES JOUR PAR JOUR + BILAN
// =====================================================================

const fenetreDetail = document.getElementById('fenetre-detail');
const champBilan    = document.getElementById('detail-bilan');
let challengeOuvert = null;

function numeroTentative(ch) {
  return ch.tentatives ? ch.tentatives.length + 1 : 1; // 1 = premier essai
}

function texteEssai(ch) {
  const n = numeroTentative(ch);
  return n === 1 ? '' : ' · ' + n + 'e essai';
}

function texteStatut(ch) {
  if (ch.annule) return '✗ Raté · abandonné le ' + formaterDate(ch.dateAnnulation || ch.dateDebut);
  if (!estTermine(ch)) return 'En cours · ' + ch.jours.filter(Boolean).length + '/6 jours tenus';
  return estReussi(ch) ? '✓ Réussi · 6 jours sur 6 !' : '✗ Raté · ' + ch.jours.filter(Boolean).length + '/6 jours tenus';
}

function ouvrirDetail(ch) {
  preparerNotes(ch);
  challengeOuvert = ch;

  const paquet = paquets.find(function (p) { return p.id === ch.paquetId; });
  document.getElementById('detail-infos').textContent = 'Paquet « ' + (paquet ? paquet.nom : ch.paquetNom)
    + ' » · du ' + formaterDate(ch.dateDebut) + ' au ' + formaterDate(dateFin(ch));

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
// 13. ÉCRAN "HISTORIQUE"
// =====================================================================

function afficherHistorique() {
  const zone = document.getElementById('liste-historique');
  zone.innerHTML = '';

  // Les challenges terminés, du plus récent au plus ancien
  const termines = challenges
    .filter(estTermine)
    .sort(function (a, b) { return a.dateDebut < b.dateDebut ? 1 : -1; });

  const reussis = termines.filter(estReussi).length;

  // Le filtre choisi : tous, réussis ou ratés
  const aAfficher = termines.filter(function (ch) {
    if (filtreHistorique === 'reussis') return estReussi(ch);
    if (filtreHistorique === 'rates') return !estReussi(ch);
    return true;
  });
  document.querySelectorAll('#filtre-historique .puce').forEach(function (puce) {
    puce.classList.toggle('actif', puce.dataset.filtre === filtreHistorique);
  });
  document.getElementById('filtre-historique').hidden = termines.length === 0;
  document.getElementById('historique-vide').hidden = termines.length > 0;
  document.getElementById('historique-aide').hidden = termines.length === 0;
  document.getElementById('bilan-historique').textContent = termines.length === 0 ? ''
    : reussis + ' réussi' + (reussis > 1 ? 's' : '') + ' sur ' + termines.length + ' challenge' + (termines.length > 1 ? 's' : '');

  aAfficher.forEach(function (ch) {
    const element = document.createElement('div');
    element.className = 'element-historique';

    const carte = fabriquerCarte(ch.texte);
    const pastille = document.createElement('span');
    if (estReussi(ch)) {
      pastille.className = 'pastille reussi';
      pastille.textContent = '✓ Réussi' + (numeroTentative(ch) > 1 ? ' (' + numeroTentative(ch) + 'e essai)' : '');
    } else {
      pastille.className = 'pastille rate';
      pastille.textContent = '✗ Raté';
    }
    carte.appendChild(pastille);

    const date = document.createElement('p');
    date.className = 'date-historique';
    date.textContent = formaterDate(ch.dateDebut) + ' → ' + formaterDate(dateFin(ch));

    element.append(carte, date);
    element.addEventListener('click', function () { ouvrirDetail(ch); });
    zone.appendChild(element);
  });
}


// =====================================================================
// 13 bis. FILTRE DE L'HISTORIQUE
// =====================================================================

let filtreHistorique = 'tous';
document.querySelectorAll('#filtre-historique .puce').forEach(function (puce) {
  puce.addEventListener('click', function () {
    filtreHistorique = puce.dataset.filtre;
    afficherHistorique();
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
  champDateRetenter.value = aujourdhui();
  afficherDatesRetenter();
});

function afficherDatesRetenter() {
  const debut = champDateRetenter.value || aujourdhui();
  document.getElementById('dates-retenter').textContent =
    'Du ' + formaterDate(debut) + ' au ' + formaterDate(ajouterJours(debut, 5)) + ' (6 jours)';
}
champDateRetenter.addEventListener('change', afficherDatesRetenter);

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
    dateAnnulation: ch.dateAnnulation
  });

  // 2. On repart à zéro avec la nouvelle date : le challenge quitte la catégorie "Raté"
  ch.dateDebut = champDateRetenter.value || aujourdhui();
  ch.jours = [false, false, false, false, false, false];
  ch.notes = ['', '', '', '', '', ''];
  ch.bilan = '';
  ch.annule = false;
  delete ch.dateAnnulation;

  toutSauvegarder();
  fenetreDetail.hidden = true;
  challengeOuvert = null;
  toutAfficher();
  afficherEcran('ecran-accomplis');
});

// Les essais précédents, en lecture seule, du plus récent au plus ancien
function afficherTentatives(ch) {
  const zone = document.getElementById('zone-tentatives');
  const liste = document.getElementById('liste-tentatives');
  liste.innerHTML = '';
  zone.hidden = !ch.tentatives || ch.tentatives.length === 0;
  if (zone.hidden) return;

  ch.tentatives.slice().reverse().forEach(function (t, k) {
    const numero = ch.tentatives.length - k;
    const bloc = document.createElement('div');
    bloc.className = 'tentative';

    const titre = document.createElement('p');
    titre.className = 'tentative-titre';
    titre.textContent = 'Essai ' + numero + ' · du ' + formaterDate(t.dateDebut) + ' au '
      + formaterDate(ajouterJours(t.dateDebut, 5)) + ' · ' + t.jours.filter(Boolean).length + '/6'
      + (t.annule ? ' · abandonné' : '');
    bloc.appendChild(titre);

    (t.notes || []).forEach(function (note, i) {
      if (!note) return;
      const ligne = document.createElement('p');
      ligne.className = 'tentative-note';
      ligne.textContent = 'Jour ' + (i + 1) + ' : ' + note;
      bloc.appendChild(ligne);
    });
    if (t.bilan) {
      const ligne = document.createElement('p');
      ligne.className = 'tentative-note';
      ligne.textContent = 'Bilan : ' + t.bilan;
      bloc.appendChild(ligne);
    }
    liste.appendChild(bloc);
  });
}


// =====================================================================
// 14. TOUT REDESSINER + DÉMARRAGE
// =====================================================================

function toutAfficher() {
  afficherSelecteurs();
  afficherCartes();
  afficherTirage();
  afficherChallenges();
  afficherHistorique();
}

toutAfficher();

// S'il y a des challenges en cours, on ouvre directement "Accomplis",
// sinon on montre l'accueil.
afficherEcran(challenges.some(estEnCours) ? 'ecran-accomplis' : 'ecran-accueil');


// =====================================================================
// 15. INSTALLATION SUR LE TÉLÉPHONE
// =====================================================================
// On démarre le "service worker" (voir service-worker.js), qui permet
// d'ouvrir l'appli sans connexion. Il ne fonctionne que sur un vrai site
// en https (comme GitHub Pages), pas en ouvrant le fichier directement.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('service-worker.js');
}
