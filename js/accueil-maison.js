// Accueil « maison du fleuriste » (derrière ?accueil=maison) : monte la maison de js/maison.js dans son propre
// canvas, gère le cadrage téléphone, le toucher (lapin, fenêtres, vitrine) et la caméra qui s'approche d'une fenêtre
// avant d'ouvrir la scène du jour (et refait le chemin à l'envers au retour). Le rendu s'arrête quand l'accueil est caché.
// Les fleurs des jardinières et les bouquets de la vitrine sont des rendus de la scène principale (main.js), posés
// sur des panneaux un par un après l'affichage. Le 24 décembre, la caméra entre dans la vitrine (scène finale).
// Toucher le lapin : la caméra s'approche de lui, puis son coin s'ouvre (js/coin-lapin.js) ; le bouton Maison ramène à
// l'accueil (la caméra recule). Le lapin passe par js/lapin.js (modèle de Blender s'il est livré, sinon le lapin actuel).

import * as THREE from 'three';
import { construireMaison, UN, decoder } from './maison.js';
import { creerLapin, tenuesDuJour } from './lapin.js';
import { creerPenderie } from './penderie.js';
import { creerCouronne } from './couronne.js';
import { creerConfiance, PALIERS, NOM } from './confiance.js';
import { creerCarnet, creerCarteMot } from './carnet.js';
import { MOT_FLEUR } from './days.js';

const CIBLE = new THREE.Vector3(0, 1.5, 0.2);
const AZ = THREE.MathUtils.degToRad(-9);
const EL = THREE.MathUtils.degToRad(6);
const DUREE = 0.7; // secondes : approche ou recul de la caméra
const DUREE_FINALE = 1.6; // secondes : entrée dans la vitrine, le 24 décembre
const DOIGT = 44; // px CSS : taille minimale d'une zone à toucher
const CARESSES_BINKY = 4; // caresses avant un binky
const BINKY_MIN = 10; // secondes entre deux binkies
const CARESSE_FLOP = 4; // secondes de caresse sans interruption : au lever du doigt, il se laisse tomber sur le flanc
const FLOP_MIN = 45; // secondes entre deux flops après une caresse
const INDICE_ATTENTE = 15; // secondes dans le coin sans toucher, un palier en attente : l'indice « Caresse-le » revient
// Les fêtes de la confiance : le geste et le nombre de cœurs de chaque palier (le dernier : « offre », sans cœur).
const FETES = { 1: { coeurs: 1 }, 2: { clip: 'plaisir', coeurs: 1 }, 3: { clip: 'clin', coeurs: 1 }, 4: { clip: 'flop', coeurs: 2 }, 5: { clip: 'leche', coeurs: 3 } };
const ROSE = '#F2A7B8'; // la fleur offerte, sans couronne ni fleur du jour
const P = new URLSearchParams(location.search);
const IPS = P.has('ips') || P.has('debug');

const lisse = (s) => (s < 0.5 ? 4 * s * s * s : 1 - Math.pow(-2 * s + 2, 3) / 2);

export function creerAccueilMaison(conteneur, { options = {}, calme = false, quandFenetre, quandVitrine, quandFuture, quandBouquet } = {}) {
  const reduit = calme || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  UN.uMouvement.value = reduit ? 0 : 1;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  const px = Math.min(window.devicePixelRatio || 1, Number(new URLSearchParams(location.search).get('px')) || 2);
  renderer.setPixelRatio(px);
  UN.uPixel.value = px;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  conteneur.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  let maison = null;
  let cleEtats = '';
  let visible = false;
  let mode = 'repos'; // 'repos' (vue d'ensemble, légère dérive) | 'proche' (devant une fenêtre, la vitrine ou le lapin) | 'finale' | 'coin'
  let lapinAccueil = null; // interface de js/lapin.js pour le lapin de la maison
  let coin = null; // le coin du lapin (construit à la première visite)
  const jourCoin = options.coin?.jour ?? 0;
  renderer.domElement.style.touchAction = 'none';
  let transition = null; // { de: {pos, cible}, vers: {pos, cible}, t, duree, fin }
  const repos = { pos: new THREE.Vector3(), cible: CIBLE.clone(), d: 6 };
  const regard = CIBLE.clone();
  let derive = 0; // temps de la dérive de repos

  // Bouton de sortie de la scène finale (seul élément d'interface ajouté par l'accueil).
  const boutonRetour = document.createElement('button');
  boutonRetour.type = 'button';
  boutonRetour.className = 'bouton maison-retour';
  boutonRetour.textContent = '‹ Maison';
  boutonRetour.hidden = true;
  conteneur.parentElement.appendChild(boutonRetour);
  boutonRetour.addEventListener('click', () => sortirFinale());

  // Interface du coin du lapin : le bouton Maison (en haut à gauche) et « Offrir une fleur » (en bas, si une fleur est posée
  // aujourd'hui).
  const coinUi = document.createElement('div');
  coinUi.className = 'coin-ui';
  coinUi.classList.toggle('calme', Boolean(reduit));
  coinUi.hidden = true;
  const coinMaison = document.createElement('button');
  coinMaison.type = 'button';
  coinMaison.className = 'rond-maison coin-maison';
  coinMaison.setAttribute('aria-label', 'Retour à la maison');
  coinMaison.innerHTML = '<svg class="icone" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11.2 L12 4 L20.5 11.2"/><path d="M6 9.6 V20 H18 V9.6"/><path d="M10 20 V14.6 H14 V20"/></svg>';
  const coinFleur = document.createElement('button');
  coinFleur.type = 'button';
  coinFleur.className = 'coin-fleur';
  coinFleur.innerHTML = '<span class="coin-fleur-image" aria-hidden="true"></span><span>Offrir une fleur</span>';
  // Indice de la première visite : une petite main glisse sur le lapin, « Caresse-le » ; puis plus jamais.
  const coinIndice = document.createElement('div');
  coinIndice.className = 'coin-indice';
  coinIndice.hidden = true;
  coinIndice.innerHTML = '<svg class="coin-main" viewBox="0 0 48 48" width="46" height="46" aria-hidden="true"><path d="M19 6c2 0 3.5 1.6 3.5 3.6V22l1-.2V17c0-2 1.5-3.4 3.3-3.4s3.2 1.4 3.2 3.4v5.4l.8-.1v-3c0-1.9 1.4-3.2 3.1-3.2s3.1 1.3 3.1 3.2V31c0 7.2-5.3 12-12.2 12-4.6 0-7.6-2-10.2-5.6l-6.3-8.8c-1.1-1.5-.8-3.5.7-4.5 1.4-1 3.3-.7 4.4.6l2.6 3V9.6C15.5 7.6 17 6 19 6z" fill="#FFF8EC" stroke="#3A2A1E" stroke-width="2" stroke-linejoin="round"/></svg><span>Caresse-le</span>';
  coinUi.append(coinMaison, coinFleur, coinIndice);
  conteneur.parentElement.appendChild(coinUi);
  // La couronne de fleurs (js/couronne.js) : les fleurs offertes, et celles des jours 1 à 6 (rattrapage).
  const couronne = options.coin ? creerCouronne({ jour: jourCoin, fleurDe: options.coin.fleurDe || (() => null) }) : null;
  // La confiance (js/confiance.js) : une jauge cachée qui ne fait que monter (présence, fleur offerte, caresses).
  const confiance = options.coin ? creerConfiance({ jour: jourCoin, fleurDe: options.coin.fleurDe || (() => null), choisi: options.coin.choisi || (() => false) }) : null;
  // Le carnet de confiance (js/carnet.js) : la plaque à son nom, devant le panier, l'ouvre.
  const carnet = confiance ? creerCarnet(coinUi, { confiance, nom: decoder(NOM) }) : null;
  // Le mot de la fleur (dernier palier) : toucher la fleur qu'il a posée devant lui l'ouvre ; sans le mot (avant le
  // lot 4), un cœur.
  const carteMot = confiance ? creerCarteMot(coinUi, { nom: decoder(NOM) }) : null;
  // La penderie (en haut à droite) : pendant qu'elle est ouverte, « Offrir une fleur » et l'indice s'effacent, et la
  // pièce remonte juste assez pour que le lapin reste entier au-dessus du panneau.
  const penderie = options.coin ? creerPenderie(coinUi, {
    jour: jourCoin,
    calme: Boolean(reduit),
    lapin: () => (mode === 'coin' ? coin?.lapin : null) || null,
    quandOuverte: (ouverte) => {
      coinFleur.hidden = ouverte || !options.coin?.fleurDuJour?.();
      if (ouverte) cacherIndice();
      if (!coin) return;
      if (!ouverte) { coin.decaler(0); return; }
      const haut = coinUi.querySelector('.penderie').getBoundingClientRect().top - renderer.domElement.getBoundingClientRect().top;
      coin.decaler(Math.max(0, coin.basLapin() * colonne.h + 10 - haut));
    },
  }) : null;
  const CLE_INDICE = 'fleuriste-coin-indice';
  let indiceVu = false; // si le stockage est indisponible : une fois par chargement de la page
  let finIndice = 0;
  // L'indice « Caresse-le » : à la première visite ; et de nouveau (forcer) quand un palier de la confiance attend.
  function montrerIndice(forcer = false) {
    if (!forcer) {
      try { if (localStorage.getItem(CLE_INDICE) === '1') return; } catch { /* stockage indisponible */ }
      if (indiceVu) return;
      indiceVu = true;
      try { localStorage.setItem(CLE_INDICE, '1'); } catch { /* stockage indisponible */ }
    }
    const o = coin.lapin.objet;
    const p = o.getWorldPosition(new THREE.Vector3());
    p.y += 0.065 * o.scale.x; // le dos : la main s'y pose, l'étiquette au-dessus
    // Le coin n'a peut-être pas encore été dessiné : matrices de la caméra à jour avant de projeter.
    coin.camera.updateMatrixWorld();
    p.project(coin.camera);
    const r = renderer.domElement.getBoundingClientRect();
    coinIndice.style.left = `${((p.x + 1) / 2) * (colonne.large ? colonne.w : r.width)}px`;
    coinIndice.style.top = `${((1 - p.y) / 2) * r.height}px`;
    coinIndice.hidden = false;
    clearTimeout(finIndice);
    finIndice = setTimeout(cacherIndice, reduit ? 3500 : 4800);
  }
  function cacherIndice() {
    clearTimeout(finIndice);
    coinIndice.hidden = true;
  }
  coinMaison.addEventListener('click', () => revenirDuCoin());
  // « Offrir une fleur » : il la renifle, puis elle va dans sa couronne (une par jour au plus ; une seconde fois le même
  // jour n'ajoute rien). Couronne pas portée : une seule fois, « Elle est dans sa couronne ».
  coinFleur.addEventListener('click', () => {
    if (!coin || coin.fleurEnCours) return;
    const f = options.coin?.fleurDuJour?.();
    if (!f) return;
    coin.offrirFleur(options.apercu(f.espece, f.couleur, f.role, f.ligne), {
      menton: Boolean(confiance?.debloque(4)),
      quandPartie: () => {
        if (!couronne) return;
        if (couronne.offrir(f.couleur)) confiance?.fleurOfferte();
        const liste = couronne.couleurs();
        coin.lapin.couronne(liste);
        lapinAccueil?.couronne(liste);
        if (!penderie?.porte().includes('couronne') && couronne.indiceUneFois()) montrerBulle('Elle est dans sa couronne');
      },
    });
  });
  // Une petite bulle au-dessus de sa tête, le temps d'un instant.
  const coinBulle = document.createElement('div');
  coinBulle.className = 'coin-indice coin-bulle';
  coinBulle.hidden = true;
  coinBulle.innerHTML = '<span></span>';
  coinUi.appendChild(coinBulle);
  let finBulle = 0;
  function montrerBulle(texte) {
    const o = coin.lapin.attache('tete_haut');
    const p = o.getWorldPosition(new THREE.Vector3());
    coin.camera.updateMatrixWorld();
    p.project(coin.camera);
    const r = renderer.domElement.getBoundingClientRect();
    coinBulle.querySelector('span').textContent = texte;
    coinBulle.hidden = false;
    // Centrée au-dessus de sa tête, mais toujours entière dans l'écran (une bulle longue passe à la ligne).
    const largeur = colonne.large ? colonne.w : r.width;
    const demi = coinBulle.offsetWidth / 2 + 8;
    coinBulle.style.left = `${Math.min(Math.max(((p.x + 1) / 2) * largeur, demi), largeur - demi)}px`;
    coinBulle.style.top = `${((1 - p.y) / 2) * r.height - 18}px`;
    clearTimeout(finBulle);
    finBulle = setTimeout(() => { coinBulle.hidden = true; }, reduit ? 3500 : 3000);
  }
  const ipsEl = IPS ? document.getElementById('ips') : null;
  let ipsImages = 0;
  let ipsT = performance.now();

  function posRepos(dAz = 0, dEl = 0, cible = repos.pos) {
    const az = AZ + dAz;
    const el = EL + dEl;
    return cible.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(repos.d).add(CIBLE);
  }

  // Le coin dans une colonne centrée au format 3:4 si l'écran est plus large (le décor cuit s'arrête au-delà) : bandes de
  // la couleur du fond sur les côtés ; ses boutons et ses zones de toucher suivent la colonne.
  let colonne = { x: 0, w: 1, h: 1, large: false };
  function mesurerColonne() {
    const w = conteneur.clientWidth || innerWidth;
    const h = conteneur.clientHeight || innerHeight;
    if (w / h <= 0.75) colonne = { x: 0, w, h, large: false };
    else {
      const wc = Math.round(h * 0.75);
      colonne = { x: Math.round((w - wc) / 2), w: wc, h, large: true };
    }
    coinUi.style.left = coinUi.style.right = colonne.large ? `${colonne.x}px` : '';
    return colonne;
  }
  function cadrer() {
    const w = conteneur.clientWidth || innerWidth;
    const h = conteneur.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    repos.d = Math.max(2.95 / (2 * tv * camera.aspect), 5.3 / (2 * tv));
    posRepos();
    if (!transition && mode === 'repos') {
      camera.position.copy(repos.pos);
      regard.copy(CIBLE);
      camera.lookAt(regard);
    }
    camera.updateProjectionMatrix();
    mesurerColonne();
    coin?.cadrer(colonne.w, colonne.h);
  }

  function vider(objet) {
    objet.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        for (const u of Object.values(m.uniforms || {})) if (u.value?.isTexture) u.value.dispose();
        if (m.map) m.map.dispose();
        m.dispose();
      }
    });
    scene.remove(objet);
  }

  // (Re)construit la maison si les états des fenêtres ont changé (rare : au retour d'un tiroir).
  function majEtats(etats, ferme) {
    const cle = JSON.stringify({ etats, ferme });
    if (cle === cleEtats && maison) return;
    cleEtats = cle;
    if (maison) vider(maison);
    maison = construireMaison({ etats, ferme, ...options, fleursApercu: Boolean(options.apercu) });
    scene.add(maison);
    // Ce qu'il porte : le choix de la penderie (une fois le manifeste lu), sinon la tenue de la semaine.
    lapinAccueil = maison.userData.lapin ? creerLapin(maison.userData.lapin, { calme: reduit, tenues: penderie ? [] : tenuesDuJour(jourCoin), nuit: true }) : null;
    const l = lapinAccueil;
    penderie?.pret.then((liste) => l?.porter(liste));
    if (couronne) l?.couronne(couronne.couleurs());
    remplirPanneaux();
    window.__maison = { triangles: maison.userData.triangles, cellules: maison.userData.cellules.length, camera, renderer, maison, projeter: (v) => v.clone().project(camera), panneauxRestants: () => restants,
      lapin: () => lapinAccueil, coin: () => coin, mode: () => mode, confiance: () => confiance, carnet: () => carnet };
  }

  // Panneaux à remplir : d'abord les fleurs des jardinières (aperçus de la vraie fleur), puis les bouquets de la vitrine.
  // Un rendu à la fois, entre deux images, pour ne pas bloquer l'affichage ; les images décodées sont gardées.
  const images = new Map();
  let tourRemplissage = 0;
  let restants = 0;
  function remplirPanneaux() {
    const taches = [];
    const f = maison.userData.fleurs;
    if (f && options.apercu) {
      for (const p of f.liste) taches.push({ rendre: () => options.apercu(p.espece, p.couleur, p.role, p.ligne), poser: (img) => f.poser(p.jour, img) });
    }
    const b = maison.userData.vitrine?.bouquets;
    if (b && options.apercuBouquet && options.vitrine) {
      const compo = Object.fromEntries(options.vitrine().map((c) => [c.ligne, c]));
      for (const p of b.liste) {
        const c = compo[p.ligne];
        if (!c?.vase) continue;
        taches.push({ rendre: () => options.apercuBouquet(c.ligne, c.vase, c.elements, 240, 384), poser: (img) => b.poser(p.i, img) });
      }
    }
    // Semaine du peintre : la toile en cours, sur le petit chevalet de la vitrine.
    const tab = maison.userData.tableau;
    if (tab && options.tableau) taches.push({ rendre: () => options.tableau(), poser: (img) => tab.poser(img) });
    const tour = ++tourRemplissage;
    restants = taches.length;
    const suivant = () => {
      if (tour !== tourRemplissage || !taches.length) return;
      const t = taches.shift();
      const fini = () => {
        restants--;
        setTimeout(suivant, 16);
      };
      let url;
      try {
        url = t.rendre();
      } catch (e) {
        console.warn('rendu de panneau impossible', e);
        fini();
        return;
      }
      const poser = (img) => {
        if (tour === tourRemplissage) t.poser(img);
        fini();
      };
      const montrer = (adresse) => {
        if (!adresse) return fini();
        if (images.has(adresse)) return poser(images.get(adresse));
        const img = new Image();
        img.onload = () => {
          images.set(adresse, img);
          poser(img);
        };
        img.onerror = fini;
        img.src = adresse;
      };
      // Ligne du peintre : l'image arrive quand la toile est peinte.
      if (typeof url?.then === 'function') url.then(montrer, fini);
      else montrer(url);
    };
    setTimeout(suivant, 60);
  }

  // ---------- Toucher ----------
  const rayon = new THREE.Raycaster();
  const souris = new THREE.Vector2();
  function rectEcran(centre, dl, dh) {
    const r = renderer.domElement.getBoundingClientRect();
    const pts = [[-dl, -dh], [dl, -dh], [dl, dh], [-dl, dh]].map(([x, y]) => centre.clone().add(new THREE.Vector3(x, y, 0)).project(camera));
    const xs = pts.map((p) => r.left + ((p.x + 1) / 2) * r.width);
    const ys = pts.map((p) => r.top + ((1 - p.y) / 2) * r.height);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 - x0 < DOIGT) { const m = (x0 + x1) / 2; x0 = m - DOIGT / 2; x1 = m + DOIGT / 2; }
    if (y1 - y0 < DOIGT) { const m = (y0 + y1) / 2; y0 = m - DOIGT / 2; y1 = m + DOIGT / 2; }
    return { x0, x1, y0, y1 };
  }
  const dedans = (q, x, y) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1;
  function celluleSous(x, y) {
    let meilleure = null;
    let dmin = Infinity;
    for (const c of maison.userData.cellules) {
      const q = rectEcran(c.centre, c.demiLargeur * 0.92, c.demiHauteur * 0.92);
      if (!dedans(q, x, y)) continue;
      const d = Math.hypot(x - (q.x0 + q.x1) / 2, y - (q.y0 + q.y1) / 2);
      if (d < dmin) { dmin = d; meilleure = c; }
    }
    return meilleure;
  }
  const LIGNES = ['I', 'II', 'III', 'IV'];
  // Vase le plus proche (en x à l'écran) d'un point touché dans la vitrine : 'I' à 'IV'.
  function vaseSous(x, v) {
    const r = renderer.domElement.getBoundingClientRect();
    let k = 0;
    let dmin = Infinity;
    v.vases.forEach((c, i) => {
      const p = c.clone().project(camera);
      const d = Math.abs(r.left + ((p.x + 1) / 2) * r.width - x);
      if (d < dmin) { dmin = d; k = i; }
    });
    return LIGNES[k];
  }
  renderer.domElement.addEventListener('pointerdown', (ev) => {
    if (!maison || transition || !visible) return;
    if (mode === 'coin') return toucherCoin(ev);
    const r = renderer.domElement.getBoundingClientRect();
    souris.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    rayon.setFromCamera(souris, camera);
    const lapin = maison.userData.lapin;
    if (lapin && rayon.intersectObject(lapin, true).length) {
      if (options.coin && mode === 'repos') toucherLapinAccueil();
      else if (!options.coin) lapinAccueil?.toucher();
      return;
    }
    const v = maison.userData.vitrine;
    if (mode === 'finale') {
      // Dans la vitrine : toucher un des 4 vases montre sa ligne.
      if (!v?.finale) return;
      const q = rectEcran(v.centre, v.demiLargeur, v.demiHauteur);
      if (!dedans(q, ev.clientX, ev.clientY)) return;
      quandBouquet?.(vaseSous(ev.clientX, v));
      return;
    }
    const c = celluleSous(ev.clientX, ev.clientY);
    if (c) {
      if (c.etat === 'futur') quandFuture?.(c.jour);
      else quandFenetre?.(c.jour);
      return;
    }
    if (v?.centre && dedans(rectEcran(v.centre, v.demiLargeur, v.demiHauteur), ev.clientX, ev.clientY)) quandVitrine?.(v.vases ? vaseSous(ev.clientX, v) : undefined);
  });

  // ---------- Le coin du lapin ----------
  let coinPret = null;
  // La petite image du bouquet en cours (la ligne du jour, ou la dernière qui a son vase), pour le cadre du coin.
  function imageBouquetEnCours() {
    if (!options.apercuBouquet || !options.vitrine) return null;
    const lignes = options.vitrine();
    for (let k = Math.min(3, Math.max(0, Math.ceil(jourCoin / 6) - 1)); k >= 0; k--) {
      const c = lignes[k];
      if (c?.vase) return options.apercuBouquet(c.ligne, c.vase, c.elements, 240, 384);
    }
    return null;
  }
  function preparerCoin() {
    coinPret ||= Promise.all([import('./coin-lapin.js'), penderie?.pret]).then(([m]) => {
      coin = m.construireCoin({ jour: jourCoin, calme: reduit, apercu: options.apercu, imageBouquet: imageBouquetEnCours, renderer, tenues: penderie ? penderie.porte() : null });
      mesurerColonne();
      coin.cadrer(colonne.w, colonne.h);
      if (couronne) coin.lapin.couronne(couronne.couleurs());
      // Le dernier palier fêté : la fleur qu'il a offerte reste devant lui.
      if (confiance?.debloque(6)) coin.lapin.fleurOfferte(confiance.fleur || couleurFleurOfferte());
      return coin;
    });
    return coinPret;
  }
  // Vue de la caméra devant le lapin de la maison (même approche que pour une fenêtre).
  function vueLapin() {
    const l = maison.userData.lapin;
    const b = new THREE.Box3().setFromObject(l);
    const c = b.getCenter(new THREE.Vector3());
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = ((b.max.x - b.min.x) * 3.2) / (2 * tv * camera.aspect);
    return { pos: c.clone().add(new THREE.Vector3(0, d * 0.25, d)), cible: c };
  }
  async function allerAuCoin() {
    const pret = preparerCoin();
    mode = 'proche';
    await Promise.all([animerVers(vueLapin()), pret]);
    mode = 'coin';
    caresse = { trait: null, active: false, dernier: 0, nombre: 0, binky: -Infinity };
    regardDoigt = null;
    // La nuit il dort ; avec une tenue jamais montrée, le défilé ; sinon le repos.
    coin.lapin.entrer();
    confiance?.presence();
    visite = { fete: false, indice: false, toucher: performance.now() };
    conteneur.parentElement.classList.add('en-coin');
    coinFleur.hidden = !options.coin?.fleurDuJour?.();
    coinUi.hidden = false;
    montrerIndice();
  }
  function revenirDuCoin() {
    if (mode !== 'coin') return Promise.resolve();
    cacherIndice();
    penderie?.fermer();
    carnet?.fermer();
    carteMot?.fermer();
    coinUi.hidden = true;
    conteneur.parentElement.classList.remove('en-coin');
    // Le petit lapin de l'accueil porte ce qui a été choisi dans la penderie.
    if (penderie) lapinAccueil?.porter(penderie.porte());
    mode = 'proche';
    const v = vueLapin();
    camera.position.copy(v.pos);
    regard.copy(v.cible);
    camera.lookAt(regard);
    return animerVers({ pos: posRepos(), cible: CIBLE.clone() }).then(() => { mode = 'repos'; derive = 0; });
  }
  // Caresse : glisser le doigt sur lui joue « caresse » tant que le doigt bouge ; un toucher sans glisser : bond (trois
  // d'affilée : l'haltère) ; après quatre caresses, un binky (au plus un toutes les 10 secondes) ; une caresse de 4 s sans
  // interruption : le flop au lever du doigt (au plus un toutes les 45 s).
  let caresse = { trait: null, active: false, dernier: 0, nombre: 0, binky: -Infinity };
  let flopCaresse = -Infinity;
  const surLapinCoin = (ev) => {
    const r = renderer.domElement.getBoundingClientRect();
    const x0 = colonne.large ? colonne.x : 0;
    const lc = colonne.large ? colonne.w : r.width;
    souris.set(((ev.clientX - r.left - x0) / lc) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    rayon.setFromCamera(souris, coin.camera);
    return rayon.intersectObject(coin.lapin.objet, true).length > 0;
  };
  const surPlaque = (ev) => {
    if (!coin.plaque) return false;
    const r = renderer.domElement.getBoundingClientRect();
    const x0 = colonne.large ? colonne.x : 0;
    const lc = colonne.large ? colonne.w : r.width;
    souris.set(((ev.clientX - r.left - x0) / lc) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    rayon.setFromCamera(souris, coin.camera);
    return rayon.intersectObject(coin.plaque, true).length > 0;
  };
  // La fleur offerte est petite : un toucher à moins de 40 px de son centre à l'écran compte.
  const surFleur = (ev) => {
    const f = coin.lapin.objetFleur;
    if (!f) return false;
    f.computeBoundingBox();
    const c = f.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(f.matrixWorld);
    coin.camera.updateMatrixWorld();
    c.project(coin.camera);
    const r = renderer.domElement.getBoundingClientRect();
    const x0 = colonne.large ? colonne.x : 0;
    const lc = colonne.large ? colonne.w : r.width;
    return Math.hypot(r.left + x0 + ((c.x + 1) / 2) * lc - ev.clientX, r.top + ((1 - c.y) / 2) * r.height - ev.clientY) < 40;
  };
  // Le doigt posé dans la pièce mais pas sur lui (ou la souris au survol) : il le suit des yeux.
  let regardDoigt = null;
  const ndcCoin = (ev) => {
    const r = renderer.domElement.getBoundingClientRect();
    const x0 = colonne.large ? colonne.x : 0;
    const lc = colonne.large ? colonne.w : r.width;
    return { x: ((ev.clientX - r.left - x0) / lc) * 2 - 1, y: -((ev.clientY - r.top) / r.height) * 2 + 1 };
  };
  function toucherCoin(ev) {
    cacherIndice();
    visite.toucher = performance.now();
    if (!coin) return;
    // Penderie ouverte : toucher la pièce la ferme, sans autre geste.
    if (penderie?.ouverte) { penderie.fermer(); return; }
    // La plaque à son nom : le carnet de confiance (même la nuit, sans le réveiller).
    if (carnet && surPlaque(ev)) { ev.preventDefault(); carnet.ouvrir(); return; }
    // La fleur qu'il a offerte : son mot (ou un cœur, sans le mot).
    if (confiance?.debloque(6) && surFleur(ev)) {
      ev.preventDefault();
      if (MOT_FLEUR) carteMot.ouvrir(decoder(MOT_FLEUR));
      else coin.coeurs(1);
      return;
    }
    // La nuit : le premier toucher, où qu'il soit, le réveille.
    if (coin.lapin.endormi) { coin.lapin.reveiller(); return; }
    if (!surLapinCoin(ev)) {
      regardDoigt = ev.pointerId;
      coin.lapin.regarder(ndcCoin(ev), coin.camera);
      // Palier 1 de la confiance : il tourne la tête vers le doigt et renifle (une fois sur trois).
      if (!reduit && confiance?.debloque(1) && coin.lapin.etat().clip === 'repos' && Math.random() < 1 / 3) coin.lapin.jouer('renifle');
      return;
    }
    coin.lapin.oublierRegard();
    caresse.trait = { x: ev.clientX, y: ev.clientY, glisse: false, id: ev.pointerId };
    renderer.domElement.setPointerCapture?.(ev.pointerId);
  }
  renderer.domElement.addEventListener('pointermove', (ev) => {
    if (mode === 'coin' && coin && !caresse.trait && (ev.pointerId === regardDoigt || (ev.pointerType === 'mouse' && !ev.buttons))) {
      coin.lapin.regarder(ndcCoin(ev), coin.camera);
      return;
    }
    if (mode !== 'coin' || !caresse.trait || ev.pointerId !== caresse.trait.id) return;
    const tr = caresse.trait;
    if (!tr.glisse && Math.hypot(ev.clientX - tr.x, ev.clientY - tr.y) > 8) tr.glisse = true;
    if (!tr.glisse || coin.fleurEnCours) return;
    caresse.dernier = performance.now();
    if (!caresse.active) {
      caresse.active = true;
      caresse.debut = caresse.dernier;
      caresse.auReveil = coin.lapin.endormi || coin.lapin.etat().clip === 'reveil';
      coin.lapin.jouer('caresse');
    }
  });
  const finTrait = (ev) => {
    if (ev.pointerId === regardDoigt) { regardDoigt = null; coin?.lapin.oublierRegard(); }
    if (mode !== 'coin' || !caresse.trait || ev.pointerId !== caresse.trait.id) return;
    const tr = caresse.trait;
    caresse.trait = null;
    if (coin.fleurEnCours) return;
    if (!tr.glisse) {
      caresse.active = false;
      // Palier 3 de la confiance : un toucher sur six fait un clin d'œil au lieu du bond (les trois touchers de l'haltère
      // restent comptés).
      if (coin.lapin.toucher() === 'bond' && !reduit && confiance?.debloque(3) && Math.random() < 1 / 6) coin.lapin.jouer('clin');
      return;
    }
    confiance?.caresse();
    // La fête d'un palier atteint et pas encore fêté : quand le doigt se lève (une par visite ; le 24, une par caresse).
    if (feterPalier()) return;
    const t = performance.now() / 1000;
    // Une longue caresse (4 s sans interruption) : il se laisse tomber sur le flanc au lever du doigt, au lieu de revenir
    // au repos ; ce trait ne compte pas pour le binky. Rien en mode calme, endormi ou au réveil, ni plus d'un toutes les 45 s.
    const longue = caresse.active && (caresse.dernier - caresse.debut) / 1000 >= CARESSE_FLOP;
    if (longue && !reduit && coin.lapin.modele && !coin.lapin.endormi && !caresse.auReveil && t - flopCaresse >= FLOP_MIN) {
      flopCaresse = t;
      caresse.active = false;
      // Palier 5 de la confiance : une caresse longue sur quatre finit par un coup de langue au lieu du flop.
      coin.lapin.jouer(confiance?.debloque(5) && Math.random() < 1 / 4 ? 'leche' : 'flop');
      return;
    }
    caresse.nombre++;
    if (caresse.nombre >= CARESSES_BINKY && t - caresse.binky >= BINKY_MIN) {
      caresse.nombre = 0;
      caresse.binky = t;
      caresse.active = false;
      coin.lapin.jouer('binky');
      return;
    }
    // Palier 2 de la confiance : une caresse sur trois finit par « plaisir » (yeux fermés, ronron).
    if (!reduit && confiance?.debloque(2) && coin.lapin.modele && Math.random() < 1 / 3) {
      caresse.active = false;
      coin.lapin.jouer('plaisir');
    }
  };
  // ---------- La confiance : les fêtes des paliers ----------
  let visite = { fete: false, indice: false, toucher: 0 };
  // La fleur qu'il offre : la couleur de la dernière fleur entrée dans sa couronne, sinon celle du jour, sinon rose.
  function couleurFleurOfferte() {
    return couronne?.couleurs().at(-1) || options.coin?.fleurDuJour?.()?.couleur || ROSE;
  }
  // Un palier à fêter maintenant : atteint, pas encore fêté, et pas déjà une fête dans cette visite (sauf le 24).
  function palierEnAttente() {
    if (!confiance || !coin) return 0;
    if (visite.fete && jourCoin !== 24) return 0;
    return confiance.prochain();
  }
  function feterPalier() {
    const n = palierEnAttente();
    if (!n || coin.lapin.endormi) return false;
    confiance.feter(n);
    visite.fete = true;
    const p = PALIERS[n - 1];
    // Un geste remplace la caresse (sinon, elle finit comme d'habitude, au repos).
    if (n === 6) {
      const c = couleurFleurOfferte();
      confiance.garderFleur(c);
      const d = coin.offrirSaFleur(confiance.fleur || c);
      if (d) caresse.active = false;
      // La bulle quand il pose la fleur devant lui (tout de suite en mode calme).
      setTimeout(() => { if (mode === 'coin') montrerBulle(p.bulle); }, d ? 3400 : 0);
      return true;
    }
    const f = FETES[n];
    if (f.clip && !reduit && coin.lapin.modele) {
      caresse.active = false;
      coin.lapin.jouer(f.clip);
    }
    coin.coeurs(f.coeurs);
    // La bulle une fois les cœurs montés (ensemble en mode calme).
    setTimeout(() => { if (mode === 'coin') montrerBulle(p.bulle); }, reduit ? 0 : 900);
    return true;
  }
  renderer.domElement.addEventListener('pointerup', finTrait);
  renderer.domElement.addEventListener('pointercancel', finTrait);
  renderer.domElement.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse' && mode === 'coin') coin?.lapin.oublierRegard(); });

  // Sur l'accueil : trois touchers rapides (moins de 1,6 s) font soulever l'haltère, sans entrer dans le coin (le mot du
  // jour 3 le promet) ; un seul toucher mène au coin, après 0,6 s sans autre toucher. Chaque toucher fait un petit bond.
  let attenteCoin = 0;
  function toucherLapinAccueil() {
    const r = lapinAccueil ? lapinAccueil.toucher() : 'bond';
    clearTimeout(attenteCoin);
    if (r === 'haltere') return;
    attenteCoin = setTimeout(() => {
      if (mode === 'repos' && visible && !transition && lapinAccueil?.etat().clip !== 'haltere') allerAuCoin();
    }, 600);
  }

  // ---------- Caméra : approche d'une fenêtre ou de la vitrine, retour ----------
  function vueFenetre(jour) {
    const c = maison.userData.cellules.find((k) => k.jour === jour);
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = (c.demiLargeur * 2 * 2.2) / (2 * tv * camera.aspect);
    return { pos: c.centre.clone().add(new THREE.Vector3(0, 0.03, d)), cible: c.centre.clone() };
  }
  function vueVitrine() {
    const f0 = maison.userData.vitrine.finale;
    // options.finale = [décalage vertical, largeur cadrée] : réglage d'essai (planche), sinon le cadre de maison.js.
    const [dy, largeur] = options.finale || [0, f0.largeur];
    const f = { cible: f0.cible.clone().add(new THREE.Vector3(0, dy, 0)), largeur, hauteur: f0.hauteur };
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const d = Math.max(f.hauteur / 2 / tv, f.largeur / 2 / (tv * camera.aspect)) * 1.04;
    // Un peu au-dessus (10°) : le bas de l'écran montre la neige devant la boutique plutôt que la tranche de l'îlot.
    const el = THREE.MathUtils.degToRad(10);
    return { pos: f.cible.clone().add(new THREE.Vector3(0, Math.sin(el) * d, Math.cos(el) * d)), cible: f.cible.clone() };
  }
  function animerVers(vers, duree = DUREE, de = { pos: camera.position.clone(), cible: regard.clone() }) {
    return new Promise((fin) => {
      if (UN.uMouvement.value === 0) {
        camera.position.copy(vers.pos);
        regard.copy(vers.cible);
        camera.lookAt(regard);
        fin();
        return;
      }
      transition = { de, vers, t: 0, duree, fin };
    });
  }
  function versFenetre(jour) {
    mode = 'proche';
    return animerVers(vueFenetre(jour));
  }
  function versVitrine() {
    if (!maison.userData.vitrine?.finale) return Promise.resolve();
    mode = 'proche';
    return animerVers(vueVitrine());
  }
  async function sceneFinale() {
    if (!maison.userData.vitrine?.finale) return;
    mode = 'finale';
    conteneur.parentElement.classList.add('en-finale');
    await animerVers(vueVitrine(), DUREE_FINALE);
    boutonRetour.hidden = false;
  }
  async function sortirFinale() {
    boutonRetour.hidden = true;
    conteneur.parentElement.classList.remove('en-finale');
    await animerVers({ pos: posRepos(), cible: CIBLE.clone() }, DUREE_FINALE * 0.6);
    mode = 'repos';
    derive = 0;
  }
  function revenirDe(jour) {
    boutonRetour.hidden = true;
    conteneur.parentElement.classList.remove('en-finale');
    if (jour && maison.userData.cellules.find((k) => k.jour === jour)) {
      const v = vueFenetre(jour);
      camera.position.copy(v.pos);
      regard.copy(v.cible);
      camera.lookAt(regard);
      return animerVers({ pos: posRepos(), cible: CIBLE.clone() }).then(() => { mode = 'repos'; derive = 0; });
    }
    mode = 'repos';
    derive = 0;
    camera.position.copy(posRepos());
    regard.copy(CIBLE);
    camera.lookAt(regard);
    return Promise.resolve();
  }

  // Le décor du coin (fichier de Blender) se précharge quand l'accueil est au repos, pour être prêt quand on touche le lapin.
  let coinPrecharge = false;
  function prechargerCoin() {
    if (coinPrecharge || !options.coin) return;
    coinPrecharge = true;
    const lancer = () => import('./coin-lapin.js').then((m) => m.prechargerDecor(renderer)).catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(lancer, { timeout: 4000 });
    else setTimeout(lancer, 1500);
  }

  // ---------- Boucle ----------
  const horloge = new THREE.Timer();
  function boucle(temps) {
    requestAnimationFrame(boucle);
    horloge.update(temps);
    const dt = Math.min(horloge.getDelta(), 0.05);
    if (!visible || !maison) return;
    UN.uTemps.value += dt;
    if (ipsEl) {
      ipsImages++;
      const m = performance.now();
      if (m - ipsT > 500) {
        ipsEl.hidden = false;
        ipsEl.textContent = `${Math.round((ipsImages * 1000) / (m - ipsT))} i/s · ${renderer.info.render.triangles.toLocaleString('fr-FR')} triangles`;
        ipsImages = 0;
        ipsT = m;
      }
    }
    if (mode === 'coin' && coin) {
      // Fin d'une caresse : le doigt ne bouge plus depuis un instant.
      if (caresse.active && performance.now() - caresse.dernier > 350) {
        caresse.active = false;
        coin.lapin.jouer('repos');
      }
      coin.animer(dt);
      if (!visite.indice && performance.now() - visite.toucher > INDICE_ATTENTE * 1000 && palierEnAttente() && !coin.lapin.endormi) {
        visite.indice = true;
        montrerIndice(true);
      }
      // Le coin est rendu comme le banc d'essai du lapin (rendu tonal « neutre ») ; l'accueil garde le sien.
      renderer.toneMapping = THREE.NeutralToneMapping;
      if (colonne.large) {
        renderer.setScissorTest(false);
        renderer.setClearColor(coin.scene.background, 1);
        renderer.clear();
        renderer.setViewport(colonne.x, 0, colonne.w, colonne.h);
        renderer.setScissor(colonne.x, 0, colonne.w, colonne.h);
        renderer.setScissorTest(true);
      }
      renderer.render(coin.scene, coin.camera);
      if (colonne.large) {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, conteneur.clientWidth || innerWidth, conteneur.clientHeight || innerHeight);
        renderer.setClearColor(0x000000, 0);
      }
      renderer.toneMapping = THREE.NoToneMapping;
      return;
    }
    lapinAccueil?.animer(dt);
    maison.userData.animer?.(dt);
    if (transition) {
      transition.t = Math.min(1, transition.t + dt / transition.duree);
      const k = lisse(transition.t);
      camera.position.lerpVectors(transition.de.pos, transition.vers.pos, k);
      regard.lerpVectors(transition.de.cible, transition.vers.cible, k);
      camera.lookAt(regard);
      if (transition.t >= 1) {
        const fin = transition.fin;
        transition = null;
        fin();
      }
    } else if (mode === 'repos' && UN.uMouvement.value > 0) {
      // Au repos : dérive très lente de la caméra (moins d'un degré), qui part de zéro pour ne jamais sauter.
      derive += dt;
      const entree = Math.min(1, derive / 3);
      posRepos(Math.sin(derive * 0.21) * 0.012 * entree, Math.sin(derive * 0.16 + 1.1) * 0.0045 * entree, camera.position);
      camera.lookAt(CIBLE);
    }
    renderer.render(scene, camera);
    if (mode === 'repos' && !transition && restants === 0) prechargerCoin();
  }

  cadrer();
  window.addEventListener('resize', cadrer);
  requestAnimationFrame(boucle);

  return {
    majEtats,
    afficher(v) {
      visible = v;
      conteneur.parentElement.hidden = !v;
      if (v) cadrer();
      else {
        boutonRetour.hidden = true;
        coinUi.hidden = true;
      }
    },
    versFenetre,
    versVitrine,
    sceneFinale,
    revenirDe,
    allerAuCoin,
    revenirDuCoin,
    renderer,
    camera,
    get maison() {
      return maison;
    },
  };
}
