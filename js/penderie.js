// La penderie du coin du lapin : un bouton rond (un cintre) en haut à droite ouvre un panneau en bas, « La penderie », en
// rangées (Tête, Cou, Visage ; une rangée sans aucun accessoire, même à venir, n'est pas montrée). Chaque rangée : « rien »,
// puis les accessoires en vignettes rondes ; en toucher une : il s'ébroue (le défilé) et l'accessoire apparaît. Un
// accessoire pas encore arrivé : vignette grisée, un cintre et sa date (« le 13 »), jamais l'accessoire lui-même.
// Le nom et la vignette d'un accessoire n'arrivent qu'avec lui : assets/lapin/modeles.json n'annonce que les tenues
// sorties (« tenues » : { s2: "le bonnet", ... }) et assets/penderie/ n'a que leurs vignettes.
// Le choix est gardé en mémoire locale ; une nouveauté de la semaine est mise d'office la première fois qu'elle est là,
// une seule fois (un accessoire sans date, jamais).
// Rien à gagner ni à perdre : ni jauge, ni compteur.

const RACINE = new URL('../assets/', import.meta.url);
const CLE = 'fleuriste-penderie';
const CLE_TENUES = 'fleuriste-tenues-vues'; // celle de js/lapin.js : une tenue montrée ici n'a plus de défilé à l'arrivée
// Les accessoires prévus : leur place et leur jour d'arrivée (le reste vient avec eux). Le même jour, le dernier de la
// liste est mis d'office (le 19 : la toque, thème de la semaine, après les bois).
const CATALOGUE = [
  { id: 'capsule', rangee: 'tete', jour: 0 }, // la capsule de bouteille posée de travers : là dès le premier jour
  { id: 'couronne', rangee: 'tete', jour: 0 }, // la couronne : une fleur de plus par fleur offerte (js/couronne.js)
  { id: 's2', rangee: 'tete', jour: 7 },
  { id: 's3', rangee: 'tete', jour: 13 },
  { id: 'bois', rangee: 'tete', jour: 19 },
  { id: 's4', rangee: 'tete', jour: 19 },
  { id: 'noeud', rangee: 'cou', jour: 22 },
  { id: 'lunettes', rangee: 'visage', jour: 13 }, // les lunettes rondes, avec le béret
  { id: 'bonnet_noel', rangee: 'tete', jour: 24 },
];
const RANGEES = [['tete', 'Tête'], ['cou', 'Cou'], ['visage', 'Visage']];
const CINTRE = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8.5c0-1.6-1.2-2.5-2.3-2.5S7.6 6.8 7.6 8"/><path d="M12 8.5l8.6 6.7c.8.6.4 1.8-.6 1.8H4c-1 0-1.4-1.2-.6-1.8L12 8.5z"/></svg>';
const RIEN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M6.8 17.2 17.2 6.8"/></svg>';

let manifeste = null;
function lireManifeste() {
  manifeste ||= fetch(new URL('lapin/modeles.json', RACINE).href)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return manifeste;
}

function lire(cle, defaut) {
  try { return JSON.parse(localStorage.getItem(cle) || 'null') ?? defaut; } catch { return defaut; }
}
function ecrire(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch { /* stockage indisponible : gardé le temps de la page */ }
}

// parent : l'interface du coin ; jour : le jour du calendrier ; calme : sans animation ni défilé ;
// lapin() : le lapin du coin (ou null) ; quandOuverte(ouverte) : le coin cache ou remet ce qui est sous le panneau.
export function creerPenderie(parent, { jour = 0, calme = false, lapin = () => null, quandOuverte = () => {} } = {}) {
  const etat = lire(CLE, {});
  const choix = { tete: null, cou: null, visage: null, ...(etat.choix || {}) };
  const vues = new Set(Array.isArray(etat.vues) ? etat.vues : []);
  let noms = {}; // id -> nom, pour les accessoires sortis
  let ouverte = false;
  let changement = 0;

  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = 'rond-maison coin-penderie';
  bouton.setAttribute('aria-label', 'Ouvrir la penderie');
  bouton.setAttribute('aria-expanded', 'false');
  bouton.setAttribute('aria-controls', 'penderie');
  bouton.innerHTML = CINTRE;
  const panneau = document.createElement('section');
  panneau.id = 'penderie';
  panneau.className = 'penderie';
  panneau.setAttribute('aria-label', 'La penderie');
  panneau.hidden = true;
  panneau.innerHTML = '<header class="penderie-tete"><h2>La penderie</h2><button type="button" class="penderie-fermer" aria-label="Fermer la penderie">×</button></header><div class="penderie-rangees"></div>';
  parent.append(bouton, panneau);
  const rangees = panneau.querySelector('.penderie-rangees');

  const sorti = (o) => Boolean(noms[o.id]) && jour >= o.jour;
  const porte = () => Object.values(choix).filter((id) => id && CATALOGUE.some((o) => o.id === id && sorti(o)));
  // Ce qu'il porte dans une rangée (null : rien).
  const porteDans = (rangee) => porte().find((id) => CATALOGUE.find((o) => o.id === id).rangee === rangee) || null;
  const sauver = () => ecrire(CLE, { choix, vues: [...vues] });

  // Une nouveauté de la semaine (sortie, jamais vue) est mise d'office, une seule fois ; la plus récente de sa rangée
  // l'emporte. Un accessoire sans date (jour 0, la capsule) n'est jamais imposé : il attend d'être choisi.
  const pret = lireManifeste().then((m) => {
    const t = m?.tenues || {};
    noms = Object.fromEntries(CATALOGUE.filter((o) => t[o.id]).map((o) => [o.id, typeof t[o.id] === 'string' ? t[o.id] : `l'accessoire du ${o.jour}`]));
    const nouvelles = CATALOGUE.filter((o) => o.jour > 0 && sorti(o) && !vues.has(o.id)).sort((a, b) => a.jour - b.jour);
    for (const o of nouvelles) { choix[o.rangee] = o.id; vues.add(o.id); }
    if (nouvelles.length) sauver();
    rendre();
    return porte();
  });

  function vignette(o) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'penderie-objet';
    if (!o) {
      b.innerHTML = `<span class="penderie-disque">${RIEN}</span><span class="penderie-legende">rien</span>`;
      b.setAttribute('aria-label', 'Rien');
      return b;
    }
    if (!sorti(o)) {
      b.innerHTML = `<span class="penderie-disque">${CINTRE}</span><span class="penderie-legende">le ${o.jour}</span>`;
      b.setAttribute('aria-disabled', 'true');
      b.setAttribute('aria-label', `Un accessoire arrive le ${o.jour}`);
      return b;
    }
    b.innerHTML = `<span class="penderie-disque"><img src="${new URL(`penderie/${o.id}.png`, RACINE).href}" alt="" width="50" height="50"></span><span class="penderie-legende">${noms[o.id]}</span>`;
    b.setAttribute('aria-label', noms[o.id]);
    return b;
  }
  function rendre() {
    rangees.textContent = '';
    for (const [cle, titre] of RANGEES) {
      const objets = CATALOGUE.filter((o) => o.rangee === cle);
      if (!objets.length) continue;
      const r = document.createElement('div');
      r.className = 'penderie-rangee';
      r.dataset.rangee = cle;
      r.setAttribute('role', 'group');
      r.setAttribute('aria-label', titre);
      r.innerHTML = `<span class="penderie-place">${titre}</span><div class="penderie-objets"></div>`;
      const liste = r.querySelector('.penderie-objets');
      for (const o of [null, ...objets]) {
        const b = vignette(o);
        const id = o ? o.id : null;
        if (!o || sorti(o)) b.setAttribute('aria-pressed', String(porteDans(cle) === id));
        b.addEventListener('click', () => choisir(cle, o));
        liste.appendChild(b);
      }
      rangees.appendChild(r);
    }
  }

  // Toucher une vignette : le défilé, l'accessoire change au milieu (quand il s'ébroue) ; en mode calme, ou s'il dort,
  // un simple changement.
  function choisir(rangee, o) {
    if (o && !sorti(o)) return;
    const id = o ? o.id : null;
    if (porteDans(rangee) === id) return;
    choix[rangee] = id;
    sauver();
    rendre();
    // Le panneau est redessiné : le focus revient sur ce qu'il porte maintenant dans cette rangée.
    rangees.querySelector(`.penderie-rangee[data-rangee="${rangee}"] [aria-pressed="true"]`)?.focus({ preventScroll: true });
    if (id) ecrire(CLE_TENUES, [...new Set([...lire(CLE_TENUES, []), id])]);
    const l = lapin();
    if (!l) return;
    const liste = porte();
    clearTimeout(changement);
    if (calme || l.endormi || !l.modele) { l.porter(liste); return; }
    const duree = l.defile();
    changement = setTimeout(() => l.porter(liste), Math.max(0, duree * 0.35) * 1000);
  }

  function ouvrir() {
    if (ouverte) return;
    ouverte = true;
    rendre();
    panneau.hidden = false;
    bouton.setAttribute('aria-expanded', 'true');
    bouton.setAttribute('aria-label', 'Fermer la penderie');
    quandOuverte(true);
    panneau.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  function fermer() {
    if (!ouverte) return;
    ouverte = false;
    panneau.hidden = true;
    bouton.setAttribute('aria-expanded', 'false');
    bouton.setAttribute('aria-label', 'Ouvrir la penderie');
    quandOuverte(false);
  }
  bouton.addEventListener('click', () => (ouverte ? fermer() : ouvrir()));
  panneau.querySelector('.penderie-fermer').addEventListener('click', fermer);
  document.addEventListener('keydown', (ev) => { if (ouverte && ev.key === 'Escape') { fermer(); bouton.focus(); } });
  // Un glissé vers le bas ferme le panneau (les rangées défilent de côté).
  let glisse = null;
  panneau.addEventListener('pointerdown', (ev) => { glisse = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }; });
  panneau.addEventListener('pointermove', (ev) => {
    if (!glisse || ev.pointerId !== glisse.id) return;
    const dx = ev.clientX - glisse.x;
    const dy = ev.clientY - glisse.y;
    if (dy > 36 && dy > Math.abs(dx) * 1.5) { glisse = null; fermer(); }
  });
  const finGlisse = () => { glisse = null; };
  panneau.addEventListener('pointerup', finGlisse);
  panneau.addEventListener('pointercancel', finGlisse);

  return {
    pret,
    porte,
    ouvrir,
    fermer,
    get ouverte() { return ouverte; },
    // Montre ou cache le bouton (à l'arrivée dans le coin, au départ).
    montrer(oui) {
      bouton.hidden = !oui;
      if (!oui) fermer();
    },
  };
}
