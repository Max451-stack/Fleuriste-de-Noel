// Étape 4 : le cabinet à 24 tiroirs et le tiroir du jour.
// Cabinet de 6 colonnes sur 4 lignes (une ligne = un vase, six jours). Le tiroir du jour s'ouvre à l'arrivée ; les jours
// passés restent ouverts (on peut rattraper ou changer un choix) ; les jours futurs sont fermés. Un jour passé sans
// choix reçoit un élément surprise, remplaçable. Pas de compteur, pas de reproche : un choix se fait en un geste.
// Étape 5 : les choix vivent dans le lien (js/sauvegarde.js). Étape 6 : « Copier mon lien » toujours à portée de doigt,
// écran de bienvenue au premier lancement (ajout à l'écran d'accueil), mot du jour encodé dans js/days.js.

import { JOURS as PLAN, NOMS_COULEURS, MESSAGE_SUITE_ARRIVE, ROLES, LOT_PUBLIE } from './days.js';
import { paramEssai } from './essais.js';
import { FLEURS, VASES_NOMS } from './flowers.js';
import { PALETTES, VASES } from './palettes.js';
import { optionsDuJour, elementsDuChoix, jourGlobal } from './composition.js';
import { SILHOUETTES } from './vase.js';
import { restaurer, sauver, lienActuel } from './sauvegarde.js';

const LIGNES = ['I', 'II', 'III', 'IV'];
const NOMS_LIGNES = { I: 'Rose poudré & lilas', II: 'Lilas vif & corail', III: 'Orange flamboyant', IV: 'Rouge & blanc de Noël' };
const ligneDe = (jour) => LIGNES[Math.floor((jour - 1) / 6)];
const jourDeLigne = (jour) => ((jour - 1) % 6) + 1;
const ROLE = { 1: 'vase', 2: 'vedette', 3: 'vedette', 4: 'vedette', 5: 'ligne', 6: 'folle' };

// Jour du calendrier selon l'horloge locale (ou ?date=AAAA-MM-JJ, en local seulement : js/essais.js) : 0 avant le
// 1er décembre, 1 à 24, puis 24.
function jourDuJour() {
  const essai = paramEssai('date');
  const d = essai ? new Date(essai + 'T12:00:00') : new Date();
  if (Number.isNaN(d.getTime())) return 0;
  const y = d.getFullYear();
  const m = d.getMonth();
  if (y < 2026 || (y === 2026 && m < 11)) return 0;
  if (y === 2026 && m === 11) return Math.min(24, d.getDate());
  return 24;
}

const el = (id) => document.getElementById(id);
// Typographie française : espaces insécables dans les guillemets et avant : ; ? ! (aucun signe seul en début de ligne).
const typo = (t) => t.replace(/« /g, '« ').replace(/ »/g, ' »').replace(/ ([:;?!])/g, ' $1');
// Mot du jour : encodé en base64 dans js/days.js (garde-fou contre les spoilers, pas une protection), décodé ici.
function decoderMot(b64) {
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  } catch (e) {
    return null;
  }
}
const ICONE_PARTAGE = '<svg class="icone" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
const CLE_BIENVENUE = 'fleuriste-de-noel.bienvenue';

const creer = (tag, classe, texte) => {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texte != null) e.textContent = texte;
  return e;
};

export function demarrerApp(api) {
  const params = new URLSearchParams(location.search);
  const aujourdhui = jourDuJour();
  const lotPublie = Number(paramEssai('lot')) || LOT_PUBLIE; // lot publié (js/days.js) ; ?lot=N pour les essais, en local
  // Choix restaurés depuis le lien (prioritaire) ou la copie locale ; jour -> { espece, couleur, surprise }.
  const { choix, source } = restaurer();
  let sauvegardePrevue = false;
  const planifierSauvegarde = () => {
    if (sauvegardePrevue) return;
    sauvegardePrevue = true;
    setTimeout(() => {
      sauvegardePrevue = false;
      sauver(choix);
    }, 0);
  };
  // Écran du jour (décision du 21 novembre pour le lot 1) : l'établi léger « le bouquet d'abord », par défaut ; il
  // remplace le tiroir et la vue d'une ligne. Les jours qu'il vide (« Refaire le vase ») restent sans choix le temps de
  // la session ; au rechargement, ils retrouvent une surprise.
  //   ?leger=0  l'établi actuel (petite vitrine, table, étiquettes sur la ficelle, barre) ;
  //   ?carnet=1 le carnet du fleuriste (docs/carnet.md, direction B) ;
  //   ?tiroir=1 l'ancien tiroir du jour (il ne s'affiche plus jamais sans ce paramètre).
  const avecTiroir = params.get('tiroir') === '1';
  const avecCarnet = !avecTiroir && params.has('carnet') && params.get('carnet') !== '0';
  const avecLeger = !avecTiroir && !avecCarnet && params.get('leger') !== '0';
  const avecEtabli = !avecTiroir;
  const vides = new Set();
  const etat = { choix, aujourdhui, source, vides };
  window.__etat = etat;

  const cabinet = el('cabinet');
  const tiroir = el('tiroir');
  document.body.classList.add('app');
  const variante = params.get('cabinet');
  if (['a', 'b', 'c', 'd'].includes(variante)) cabinet.dataset.cabinet = variante;
  // Accueil : la maison du fleuriste (validée le 2026-11-19, M2 à M4) ; ?accueil=cabinet garde l'ancien cabinet.
  const accueilMaison = params.get('accueil') !== 'cabinet';
  const nomAccueil = accueilMaison ? 'la maison' : 'le cabinet';
  let maison = null;
  let vue = 'cabinet';
  let jourOuvert = 0;

  // ---------- Choix, surprises, composition d'une ligne ----------

  const hex = (ligne, indice) => PALETTES[ligne].couleurs[indice];
  const hasard = (jour) => (Math.imul(jour * 2654435761 + 20261201, 40503) >>> 0) % 3;

  // Choix d'un jour : celui du joueur, ou l'élément surprise des jours passés restés sans choix.
  function choixDe(jour) {
    if (jour > aujourdhui) return null; // un choix enregistré pour un jour futur reste dans le lien, sans s'afficher
    if (vides.has(jour)) return null; // vidé dans l'établi pendant cette session : « à choisir », pas de surprise
    if (choix[jour]) return choix[jour];
    if (jour < aujourdhui) {
      const ligne = ligneDe(jour);
      const o = optionsDuJour(ligne, jourDeLigne(jour))[hasard(jour)];
      choix[jour] = { espece: o.espece, couleur: o.couleur, surprise: true };
      planifierSauvegarde(); // la surprise est gardée : elle ne changera plus
      return choix[jour];
    }
    return null;
  }

  // La fleur choisie un jour, celle qu'on peut offrir au lapin : pas le jour du vase, ni un jour vidé, ni une surprise, ni
  // un jour sans choix (ni un jour futur).
  function fleurDe(jour) {
    if (jour < 1 || jour > 24 || jour > aujourdhui) return null;
    const jl = jourDeLigne(jour);
    const c = choix[jour];
    if (jl === 1 || !c || c.surprise || vides.has(jour)) return null;
    const ligne = ligneDe(jour);
    return { espece: c.espece, couleur: hex(ligne, c.couleur), role: ROLE[jl], ligne };
  }

  const optionComplete = (ligne, c) => ({ espece: c.espece, couleur: c.couleur, hex: hex(ligne, c.couleur) });

  // Éléments du bouquet d'une ligne, sauf éventuellement ceux d'un jour (qu'on est en train de remplacer).
  function elementsDe(ligne, saufJour = 0) {
    const liste = [];
    for (let jl = 2; jl <= 6; jl++) {
      const jour = jourGlobal(ligne, jl);
      if (jour === saufJour) continue;
      const c = choixDe(jour);
      if (c) liste.push(...elementsDuChoix(ligne, jl, optionComplete(ligne, c)));
    }
    return liste;
  }
  const vaseDe = (ligne) => choixDe(jourGlobal(ligne, 1))?.espece || null;

  // États des 24 fenêtres de la maison, avec la même logique que le cabinet.
  function etatsMaison() {
    return Array.from({ length: 24 }, (_, i) => {
      const jour = i + 1;
      const ligne = ligneDe(jour);
      if (aujourdhui === 0 || jour > aujourdhui) return { jour, etat: 'futur', ligne };
      const c = choixDe(jour);
      const role = ROLE[jourDeLigne(jour)];
      if (jour === aujourdhui) return { jour, etat: 'jour', ligne, role, couleur: c ? hex(ligne, c.couleur) : undefined, espece: c?.espece, surprise: c?.surprise };
      if (!c) return { jour, etat: 'passe', ligne, role, vide: true }; // vidé dans l'établi : fenêtre ouverte, jardinière vide
      return { jour, etat: 'passe', ligne, role, couleur: hex(ligne, c.couleur), surprise: c.surprise, espece: c.espece };
    });
  }
  const ligneComplete = (ligne) => {
    for (let jl = 1; jl <= 6; jl++) if (!choixDe(jourGlobal(ligne, jl))) return false;
    return true;
  };

  // ---------- Petites aides d'interface ----------

  function bulle(texte) {
    const b = creer('div', 'bulle', texte);
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 2400);
  }

  // « Copier mon lien » : presse-papiers si la page est sûre (https, localhost) ; sinon (http sur le réseau local,
  // vieux navigateur) le lien s'affiche, sélectionné, pour être copié à la main.
  async function copierLien() {
    const lien = lienActuel();
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(lien);
        bulle('Lien copié. Garde-le : ton bouquet est dedans.');
        return;
      } catch (e) {
        // refusé : on montre le lien
      }
    }
    const t = el('lien-texte');
    t.value = lien;
    el('lien-feuille').hidden = false;
    t.focus({ preventScroll: true });
    t.setSelectionRange(0, lien.length);
    try {
      document.execCommand('copy');
    } catch (e) {
      // sans importance : le lien est affiché
    }
  }
  el('lien-fermer').addEventListener('click', () => { el('lien-feuille').hidden = true; });
  for (const id of ['maison-lien', 'cabinet-lien', 'tiroir-lien', 'bienvenue-lien', 'etabli-lien', 'carnet-lien', 'leger-m-lien']) el(id).addEventListener('click', copierLien);

  // Premier lancement : à quoi sert la page et comment la garder sur l'écran d'accueil. Une seule fois par appareil ;
  // jamais quand la page est déjà ouverte depuis l'écran d'accueil.
  function lireDrapeau() {
    try {
      return localStorage.getItem(CLE_BIENVENUE) === '1';
    } catch (e) {
      return false;
    }
  }
  function poserDrapeau() {
    try {
      localStorage.setItem(CLE_BIENVENUE, '1');
    } catch (e) {
      // stockage bloqué : l'écran reviendra, sans gravité
    }
  }
  function montrerBienvenue() {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const android = /Android/.test(ua);
    const lieu = accueilMaison ? 'une fenêtre de la maison s\u2019ouvre' : 'un tiroir du cabinet s\u2019ouvre';
    el('bienvenue-texte').textContent = typo(`${aujourdhui === 0 ? 'À partir du 1er décembre, chaque jour' : 'Chaque jour de décembre'}, ${lieu} : tu y choisis une fleur, et quatre bouquets se composent jusqu’à Noël.`);
    el('bienvenue-perdu').hidden = source !== 'aucune';
    const etapes = el('bienvenue-etapes');
    etapes.replaceChildren();
    const etape = (html) => {
      const li = creer('li');
      li.innerHTML = html;
      etapes.appendChild(li);
    };
    if (ios) {
      etape(`Touche le bouton Partager ${ICONE_PARTAGE} de Safari.`);
      etape('Choisis «&#8239;Sur l\u2019écran d\u2019accueil&#8239;», puis «&#8239;Ajouter&#8239;».');
    } else if (android) {
      etape('Touche le menu <b>⋮</b> en haut à droite de Chrome.');
      etape('Choisis «&#8239;Ajouter à l\u2019écran d\u2019accueil&#8239;» (ou «&#8239;Installer&#8239;»).');
    } else {
      etape('Ajoute cette page à tes favoris.');
      etape('Sur un téléphone, tu peux aussi la mettre sur l\u2019écran d\u2019accueil.');
    }
    el('bienvenue').hidden = false;
    el('bienvenue').querySelector('.feuille-carte').focus({ preventScroll: true });
  }
  el('bienvenue-ok').addEventListener('click', () => {
    poserDrapeau();
    el('bienvenue').hidden = true;
  });
  const depuisEcranAccueil = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  if (depuisEcranAccueil) poserDrapeau();

  // Couleur de la barre du navigateur (Android) : nuit pour la maison, papier crème pour les scènes du jour.
  const teinte = document.querySelector('meta[name="theme-color"]');
  const teinterNavigateur = (hex) => teinte?.setAttribute('content', hex);

  function pastille(couleurHex, surprise = false) {
    const p = creer('span', 'pastille-case');
    p.style.background = couleurHex;
    if (surprise) p.textContent = '✦';
    return p;
  }

  // Silhouette de vase (SVG) aux couleurs de la ligne, pour la vignette d'une ligne terminée.
  function vignetteVase(ligne, nom) {
    const prof = SILHOUETTES[nom].profil;
    const W = 34;
    const H = 40;
    const rmax = Math.max(...prof.map(([, w]) => w));
    const pts = prof.map(([u, w]) => [W / 2 + (w / rmax) * (W / 2 - 1), 3 + u * (H - 6)]);
    const g = [...pts, ...pts.slice().reverse().map(([x, y]) => [W - x, y])];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', String(W));
    svg.setAttribute('height', String(H));
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    poly.setAttribute('d', 'M' + g.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z');
    poly.setAttribute('fill', VASES[ligne][nom].corps);
    poly.setAttribute('stroke', 'rgba(60,35,20,0.55)');
    poly.setAttribute('stroke-width', '1');
    poly.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(poly);
    return svg;
  }

  // ---------- Cabinet ----------

  function dessinerCabinet() {
    const grille = el('cabinet-grille');
    grille.replaceChildren();
    for (const ligne of LIGNES) {
      const bloc = creer('section', 'bloc-ligne');
      const entete = creer('button', 'ligne-entete');
      entete.type = 'button';
      const nom = creer('span', 'ligne-nom', `Ligne ${ligne} · ${NOMS_LIGNES[ligne]}`);
      entete.appendChild(nom);
      if (ligneComplete(ligne)) {
        const fin = creer('span', 'ligne-complet');
        fin.append(vignetteVase(ligne, vaseDe(ligne)), creer('span', null, 'complet'));
        entete.appendChild(fin);
      }
      entete.addEventListener('click', () => voirLigne(ligne));
      bloc.appendChild(entete);
      const rang = creer('div', 'rang-tiroirs');
      for (let jl = 1; jl <= 6; jl++) {
        const jour = jourGlobal(ligne, jl);
        const b = creer('button', 'case');
        b.type = 'button';
        b.dataset.jour = String(jour);
        const num = creer('span', 'case-numero', String(jour));
        const c = jour <= aujourdhui ? choixDe(jour) : null;
        if (jour > aujourdhui) b.classList.add('ferme');
        else if (jour === aujourdhui) b.classList.add('du-jour');
        if (c) {
          b.classList.add('choisi');
          b.appendChild(pastille(hex(ligne, c.couleur), c.surprise));
        } else {
          b.appendChild(creer('span', 'bouton-laiton'));
        }
        if (jour === aujourdhui) b.classList.add('aujourdhui');
        b.appendChild(num);
        b.setAttribute('aria-label', jour > aujourdhui ? `Jour ${jour}, à ouvrir le ${jour} décembre` : `Jour ${jour}`);
        b.addEventListener('click', () => {
          if (jour > aujourdhui) {
            b.classList.remove('secoue');
            void b.offsetWidth;
            b.classList.add('secoue');
            bulle(aujourdhui === 0 ? "Le cabinet s'ouvre le 1er décembre." : `Ce tiroir s'ouvre le ${jour} décembre.`);
          } else ouvrirTiroir(jour);
        });
        rang.appendChild(b);
      }
      bloc.appendChild(rang);
      grille.appendChild(bloc);
    }
    el('cabinet-sous-titre').textContent = aujourdhui === 0 ? "S'ouvre le 1er décembre" : aujourdhui >= 24 ? 'Les vingt-quatre tiroirs sont ouverts' : `Décembre · jour ${aujourdhui}`;
  }

  function montrerCabinet() {
    teinterNavigateur('#E3C597');
    etabli?.cacher();
    vue = 'cabinet';
    jourOuvert = 0;
    api.afficherScene(false);
    tiroir.hidden = true;
    dessinerCabinet();
    cabinet.hidden = false;
    document.body.classList.remove('vue-tiroir');
  }

  // ---------- Établi des bouquets (écran du jour : léger par défaut, actuel avec ?leger=0, carnet avec ?carnet=1) ----------
  let etabli = null;
  async function ouvrirEtabli(ligne, jour = 0) {
    if (!etabli) {
      const { creerEtabli } = await import('./etabli.js');
      etabli = creerEtabli({
        api, el, creer, typo, pastille, bulle, aujourdhui, lotPublie, choix, vides, calme: params.has('calme'), carnet: avecCarnet, leger: avecLeger,
        aUnMot: (jour) => Boolean(PLAN[jour].message && PLAN[jour].lot <= lotPublie),
        palette: (l) => PALETTES[l].couleurs, nomCouleur: (l, i) => NOMS_COULEURS[l][i],
        choixDe, elementsDe, vaseDe, hex, ligneDe, jourDeLigne, jourGlobal, ligneComplete, optionsDuJour, elementsDuChoix, ficheDe,
        sauver: () => sauver(choix), montrerAccueil: () => montrerAccueil(),
        PLAN, ROLE, NOMS_LIGNES, FLEURS, VASES_NOMS, MESSAGE_SUITE_ARRIVE,
      });
    }
    vue = 'etabli';
    teinterNavigateur('#E3C597');
    maison?.afficher(false);
    cabinet.hidden = true;
    tiroir.hidden = true;
    etabli.ouvrir(ligne, jour);
  }

  // ---------- Accueil maison ----------

  async function creerMaison() {
    const { creerAccueilMaison } = await import('./accueil-maison.js');
    const lapin = params.has('lapin') ? Number(params.get('lapin')) : 1;
    return creerAccueilMaison(el('maison-scene'), {
      // Verdicts du 2026-11-19 : lapin 1, chevalet en vitrine, tasse et livre, pancarte « Ouvert » / « Fermé », pas de myosotis.
      options: {
        lapin, chevalet: params.get('chevalet') || 'vitrine', pancarte: 'mot', myosotisSurprise: false,
        // Vraies fleurs dans les jardinières et vrais bouquets dans la vitrine (rendus par la scène principale).
        apercu: api.apercu,
        apercuBouquet: api.apercuBouquet,
        vitrine: () => ['I', 'II', 'III', 'IV'].map((l) => ({ ligne: l, vase: vaseDe(l), elements: elementsDe(l) })),
        // Pendant la semaine du peintre, le petit chevalet de la vitrine montre la toile en cours.
        ...(ligneDe(Math.max(1, aujourdhui)) === 'III' && api.peinte?.('III') && { tableau: () => api.tableau('III', vaseDe('III'), elementsDe('III'), 128) }),
        // Le 24 décembre, toute la maison est allumée : les fenêtres passées brillent autant que d'habitude le jour du jour.
        ...(aujourdhui >= 24 && { lumierePassee: 0.95 }),
        // Réglages d'essai (planches) : taille des fleurs des jardinières, lumière des fenêtres passées.
        ...(params.has('mfleur') && { echelleFleur: Number(params.get('mfleur')) }),
        ...(params.has('mpasse') && { lumierePassee: Number(params.get('mpasse')) }),
        ...(params.has('mfinale') && { finale: params.get('mfinale').split(',').map(Number) }),
        // Le coin du lapin (toucher le lapin) : le jour (sa garde-robe) et la fleur posée aujourd'hui (« Offrir une fleur ») ;
        // aucune fleur le jour du vase, un jour vidé, une surprise ou un jour sans choix. fleurDe(jour) : la même règle pour
        // un autre jour (le rattrapage de la couronne, du 1er au 6).
        coin: {
          jour: aujourdhui,
          fleurDe,
          fleurDuJour: () => fleurDe(aujourdhui),
          // Un choix fait ce jour-là (pas une surprise) : la présence du jour, pour la confiance (js/confiance.js).
          choisi: (jour) => Boolean(choix[jour] && !choix[jour].surprise),
        },
      },
      calme: params.has('calme'),
      quandFenetre: async (jour) => {
        await maison.versFenetre(jour);
        ouvrirTiroir(jour);
      },
      quandFuture: (jour) => bulle(aujourdhui === 0 ? 'La maison ouvre le 1er décembre.' : `Cette fenêtre s'ouvre le ${jour} décembre.`),
      // La vitrine : la caméra s'en approche, puis le vase de la ligne en cours ; le 24 décembre, scène finale.
      quandVitrine: async (ligneTouchee) => {
        if (aujourdhui >= 24) return maison.sceneFinale();
        // Établi : le vase touché ouvre sa semaine (si elle a commencé) ; sinon, le vase de la ligne en cours.
        const ligne = avecEtabli && ligneTouchee ? ligneTouchee : ligneDe(Math.max(1, Math.min(aujourdhui, 24)));
        if (avecEtabli && (aujourdhui === 0 || jourGlobal(ligne, 1) > aujourdhui)) {
          bulle(aujourdhui === 0 ? 'Les vases se composent à partir du 1er décembre.' : `Ce vase se compose à partir du ${jourGlobal(ligne, 1)} décembre.`);
          return;
        }
        await maison.versVitrine();
        voirLigne(ligne);
      },
      quandBouquet: (ligne) => voirLigne(ligne),
    });
  }

  async function montrerMaison() {
    teinterNavigateur('#141C40');
    etabli?.cacher();
    const depuis = jourOuvert;
    vue = 'maison';
    jourOuvert = 0;
    api.afficherScene(false);
    tiroir.hidden = true;
    cabinet.hidden = true;
    document.body.classList.remove('vue-tiroir');
    el('maison-sous-titre').textContent = aujourdhui === 0 ? 'Ouverture le 1er décembre' : `Décembre · jour ${aujourdhui}`;
    el('maison').hidden = false; // le ciel de nuit et le titre s'affichent pendant que la maison se construit
    if (!maison) maison = await creerMaison();
    maison.majEtats(etatsMaison(), aujourdhui === 0);
    maison.afficher(true);
    await maison.revenirDe(depuis);
    // Le 24 décembre, en revenant de la dernière fenêtre une fois la fleur posée : la caméra entre dans la vitrine.
    if (aujourdhui === 24 && depuis === 24 && choixDe(24)) await maison.sceneFinale();
  }

  // Retour à l'accueil (la maison, ou le cabinet avec ?accueil=cabinet).
  const montrerAccueil = () => (accueilMaison ? montrerMaison() : montrerCabinet());

  // ---------- Scène : bouquet d'une ligne ----------

  function poserScene(ligne, { saufJour = 0, nouveaux = [], animerVase = false, pose = null } = {}) {
    api.composer({ ligne, vase: vaseDe(ligne), elements: elementsDe(ligne, saufJour), nouveaux, animerVase, pose });
  }

  function voirLigne(ligne) {
    if (avecEtabli) return ouvrirEtabli(ligne);
    // Toucher une ligne du cabinet (ou la vitrine de la maison) affiche son vase (lecture seule).
    vue = 'ligne';
    teinterNavigateur('#E3C597');
    maison?.afficher(false);
    cabinet.hidden = true;
    tiroir.hidden = false;
    document.body.classList.add('vue-tiroir');
    poserScene(ligne);
    api.afficherScene(true);
    api.cadrer('ligne');
    el('tiroir-titre').textContent = `Ligne ${ligne} · ${NOMS_LIGNES[ligne]}`;
    const panneau = el('tiroir-panneau');
    panneau.replaceChildren();
    panneau.classList.add('bas');
    panneau.classList.remove('haut');
    const retour = creer('button', 'bouton', `Retour à ${nomAccueil}`);
    retour.type = 'button';
    retour.addEventListener('click', montrerAccueil);
    panneau.appendChild(retour);
  }

  // ---------- Tiroir du jour ----------

  async function ouvrirTiroir(jour) {
    if (jour > aujourdhui) return;
    if (avecEtabli) {
      jourOuvert = jour; // pour le recul de la caméra devant sa fenêtre au retour à la maison
      return ouvrirEtabli(ligneDe(jour), jour);
    }
    vue = 'tiroir';
    jourOuvert = jour;
    teinterNavigateur('#E3C597');
    const ligne = ligneDe(jour);
    maison?.afficher(false);
    cabinet.hidden = true;
    tiroir.hidden = false;
    document.body.classList.add('vue-tiroir');
    poserScene(ligne);
    api.afficherScene(true);
    api.cadrer('tiroir');
    const jl = jourDeLigne(jour);
    el('tiroir-titre').textContent = `Jour ${jour} · ${ROLES[ROLE[jl]]}`;
    const c = choixDe(jour);
    if (c && !c.surprise) afficherFiche(jour);
    else await afficherOptions(jour);
  }

  async function afficherOptions(jour) {
    const ligne = ligneDe(jour);
    const jl = jourDeLigne(jour);
    const role = ROLE[jl];
    const panneau = el('tiroir-panneau');
    panneau.replaceChildren();
    panneau.classList.remove('bas');
    const actuel = choix[jour] || null;
    if (actuel?.surprise) panneau.appendChild(creer('p', 'note-surprise', '✦ Élément surprise : tu peux le remplacer par un de ces trois.'));
    if (PLAN[jour].lot > lotPublie) panneau.appendChild(creer('p', 'note-suite', MESSAGE_SUITE_ARRIVE));
    const options = optionsDuJour(ligne, jl);
    const cartes = creer('div', 'cartes');
    let choisie = null;
    const bouton = creer('button', 'bouton principal', 'Poser dans le bouquet');
    bouton.type = 'button';
    bouton.disabled = true;
    options.forEach((o, i) => {
      const carte = creer('button', 'carte');
      carte.type = 'button';
      const img = creer('img', 'carte-apercu');
      img.alt = '';
      img.width = 96;
      img.height = 96;
      const nom = creer('span', 'carte-nom', o.nom);
      const col = creer('span', 'carte-couleur');
      col.append(pastille(o.hex), document.createTextNode(o.nomCouleur));
      carte.append(img, nom, col);
      carte.addEventListener('click', () => {
        choisie = o;
        cartes.querySelectorAll('.carte').forEach((c) => c.classList.toggle('actif', c === carte));
        bouton.disabled = false;
      });
      cartes.appendChild(carte);
      // Mini-aperçu rendu par la scène (mis en cache), un par un pour ne pas bloquer l'ouverture.
      setTimeout(() => {
        if (jourOuvert !== jour || vue !== 'tiroir') return;
        img.src = api.apercu(o.espece, o.hex, role);
      }, 40 + i * 60);
    });
    panneau.appendChild(cartes);
    bouton.addEventListener('click', () => {
      if (!choisie) return;
      poser(jour, choisie);
    });
    panneau.appendChild(bouton);
  }

  function poser(jour, option) {
    const ligne = ligneDe(jour);
    const jl = jourDeLigne(jour);
    choix[jour] = { espece: option.espece, couleur: option.couleur, surprise: false };
    sauver(choix);
    if (jl === 1) {
      poserScene(ligne, { animerVase: true, pose: { nouveaux: [], vase: true } });
    } else {
      // Le générateur recalcule la composition : le nouvel élément se pose, les autres se décalent.
      const nouveaux = elementsDuChoix(ligne, jl, optionComplete(ligne, choix[jour]));
      api.composer({ ligne, vase: vaseDe(ligne), elements: elementsDe(ligne, jour), nouveaux, animerVase: false, pose: { nouveaux, vase: false } });
    }
    afficherFiche(jour);
    if (ligneComplete(ligne) && jl >= 2) setTimeout(() => vue === 'tiroir' && api.celebrer(), 1500);
  }

  // Fiche d'un jour choisi : nom, « Le saviez-tu ? », mot du jour (le tiroir et l'établi l'affichent).
  function ficheDe(jour) {
    const ligne = ligneDe(jour);
    const jl = jourDeLigne(jour);
    const c = choix[jour];
    const nom = jl === 1 ? VASES_NOMS[c.espece] : FLEURS[c.espece].nom;
    const fiche = creer('div', 'fiche');
    fiche.appendChild(creer('p', 'fiche-etiquette', 'Posé dans ton bouquet'));
    const titre = creer('h2', 'fiche-titre');
    titre.append(pastille(hex(ligne, c.couleur)), document.createTextNode(nom));
    fiche.appendChild(titre);
    const anecdote = jl === 1 ? null : FLEURS[c.espece].anecdote;
    if (anecdote) {
      fiche.appendChild(creer('p', 'fiche-etiquette', 'Le saviez-tu ?'));
      fiche.appendChild(creer('p', 'fiche-anecdote', typo(anecdote)));
    }
    const message = PLAN[jour].message && PLAN[jour].lot <= lotPublie ? decoderMot(PLAN[jour].message) : null;
    if (message) {
      fiche.appendChild(creer('p', 'fiche-etiquette', 'Le mot du jour'));
      fiche.appendChild(creer('p', 'fiche-mot', typo(message)));
    }
    return fiche;
  }

  function afficherFiche(jour) {
    const panneau = el('tiroir-panneau');
    panneau.replaceChildren();
    panneau.classList.remove('bas');
    panneau.appendChild(ficheDe(jour));
    const rang = creer('div', 'rang-boutons');
    const changer = creer('button', 'bouton', 'Changer mon choix');
    changer.type = 'button';
    changer.addEventListener('click', () => afficherOptions(jour));
    const retour = creer('button', 'bouton principal', `Retour à ${nomAccueil}`);
    retour.type = 'button';
    retour.addEventListener('click', montrerAccueil);
    rang.append(changer, retour);
    panneau.appendChild(rang);
  }

  el('tiroir-retour').addEventListener('click', montrerAccueil);
  // Le bouton « Maison » ramène à l'accueil (la maison ; l'ancien cabinet avec ?accueil=cabinet).
  if (!accueilMaison) {
    for (const id of ['tiroir-retour', 'etabli-retour', 'carnet-retour', 'carnet-seul-maison', 'leger-retour', 'leger-seul-maison']) el(id).setAttribute('aria-label', 'Retour au cabinet');
  }

  // ---------- Arrivée ----------
  // Cabinet : le tiroir du jour s'ouvre tout seul. Maison : on arrive devant la maison, la fenêtre du jour allumée.
  const arriver = () => {
    if (accueilMaison) montrerMaison();
    else if (aujourdhui >= 1 && aujourdhui <= 24) ouvrirTiroir(Math.min(aujourdhui, 24));
    else montrerCabinet();
  };
  // La ligne II (en laine) est commencée : on attend la laine (au plus 10 s) pour que la maison, ses jardinières, sa
  // vitrine et l'établi la montrent tout de suite.
  if (aujourdhui >= 7 && api.attendreLaine) api.attendreLaine().then(arriver);
  else arriver();
  if (aujourdhui >= jourGlobal('III', 1)) api.preparerPeintre?.(); // atelier du peintre (ligne III)
  // Essais : &bienvenue=1 la montre toujours, &bienvenue=0 jamais (captures).
  const essaiBienvenue = params.get('bienvenue');
  if (essaiBienvenue === '1' || (essaiBienvenue !== '0' && !lireDrapeau())) montrerBienvenue();
}
