// Accueil « maison du fleuriste » (derrière ?accueil=maison) : monte la maison de js/maison.js dans son propre
// canvas, gère le cadrage téléphone, le toucher (lapin, fenêtres, vitrine) et la caméra qui s'approche d'une fenêtre
// avant d'ouvrir la scène du jour (et refait le chemin à l'envers au retour). Le rendu s'arrête quand l'accueil est caché.
// Les fleurs des jardinières et les bouquets de la vitrine sont des rendus de la scène principale (main.js), posés
// sur des panneaux un par un après l'affichage. Le 24 décembre, la caméra entre dans la vitrine (scène finale).

import * as THREE from 'three';
import { construireMaison, UN } from './maison.js';

const CIBLE = new THREE.Vector3(0, 1.5, 0.2);
const AZ = THREE.MathUtils.degToRad(-9);
const EL = THREE.MathUtils.degToRad(6);
const DUREE = 0.7; // secondes : approche ou recul de la caméra
const DUREE_FINALE = 1.6; // secondes : entrée dans la vitrine, le 24 décembre
const DOIGT = 44; // px CSS : taille minimale d'une zone à toucher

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
  let mode = 'repos'; // 'repos' (vue d'ensemble, légère dérive) | 'proche' (devant une fenêtre ou la vitrine) | 'finale'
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

  function posRepos(dAz = 0, dEl = 0, cible = repos.pos) {
    const az = AZ + dAz;
    const el = EL + dEl;
    return cible.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(repos.d).add(CIBLE);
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
    remplirPanneaux();
    window.__maison = { triangles: maison.userData.triangles, cellules: maison.userData.cellules.length, camera, renderer, maison, projeter: (v) => v.clone().project(camera), panneauxRestants: () => restants };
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
    const r = renderer.domElement.getBoundingClientRect();
    souris.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    rayon.setFromCamera(souris, camera);
    const lapin = maison.userData.lapin;
    if (lapin && rayon.intersectObject(lapin, true).length) { lapin.userData.toucher(); return; }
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

  // ---------- Boucle ----------
  const horloge = new THREE.Timer();
  function boucle(temps) {
    requestAnimationFrame(boucle);
    horloge.update(temps);
    const dt = Math.min(horloge.getDelta(), 0.05);
    if (!visible || !maison) return;
    UN.uTemps.value += dt;
    maison.userData.lapin?.userData.animer(dt);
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
      else boutonRetour.hidden = true;
    },
    versFenetre,
    versVitrine,
    sceneFinale,
    revenirDe,
    renderer,
    camera,
    get maison() {
      return maison;
    },
  };
}
