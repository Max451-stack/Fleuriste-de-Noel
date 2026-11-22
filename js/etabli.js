// L'établi des bouquets (?etabli=1, cahier des charges : docs/etabli.md, direction A de la maquette du 19 novembre).
// Le vase de la semaine en grand (la scène 3D du tiroir, cadrée dans le haut de l'écran) et ses 6 jours en étiquettes
// kraft sur une ficelle. Toucher une étiquette ouvre la feuille du jour : toucher une carte ESSAIE la fleur dans le
// bouquet 3D (sans sauvegarder) ; « Mettre dans le vase » pose et sauvegarde, puis montre la fiche et le mot du jour.
// « Défaire » annule le dernier geste de la session ; « Refaire le vase » vide les jours ouverts de la semaine (avec
// confirmation et « Annuler »). Rien de nouveau dans la sauvegarde : un jour vidé reste « à choisir » le temps de la
// session (ensemble `vides` de js/app.js) ; au rechargement, la logique existante lui redonne un élément surprise.

const LIGNES = ['I', 'II', 'III', 'IV'];
const ROT = [-4, 3, -2, 4, -3, 2]; // inclinaison des étiquettes (degrés), comme la maquette
const ROLE_COURT = { vase: 'le vase', vedette: 'une grappe de fleurs', ligne: 'la ligne qui donne l’élan', folle: 'la touche folle' };
const ZOOM_PAR_HAUTEUR = 1.6; // zoom de la caméra par fraction d'écran laissée au vase (réglé à l'œil)
// Hauteur minimale comptée pour centrer (fraction de la zone libre) : un vase seul ou un petit bouquet reste près de la
// table au lieu de flotter au milieu ; un bouquet plus haut est centré exactement.
const HAUTEUR_MIN = 0.62;
// Nom court sur une étiquette (6 colonnes étroites) : sans les noms entre parenthèses ni le cultivar.
const NOM_ETIQUETTE = { allium_schubertii: 'Allium', fritillaire: 'Fritillaire', amarante: 'Amarante', protea: 'Protéa', lanterne: 'Lanterne chinoise' };
// Césure française des mots longs des noms (traits d'union conditionnels : le trait n'apparaît que si le mot est coupé).
const CESURE = Object.fromEntries(Object.entries({
  Anémone: 'Ané-mone', Hellébore: 'Hel-lé-bore', Eremurus: 'Ere-mu-rus', Échinops: 'Échi-nops', Gomphrena: 'Gom-phre-na',
  Scabieuse: 'Sca-bieuse', Leucospermum: 'Leu-co-sper-mum', Gloriosa: 'Glo-rio-sa', Branche: 'Bran-che', bourgeons: 'bour-geons',
  "d'orchidée": "d'or-chi-dée", kangourou: 'kan-gou-rou', Héliconia: 'Hé-li-co-nia', Fritillaire: 'Fri-til-laire', Fuchsia: 'Fuch-sia',
  Amarante: 'Ama-rante', Népenthès: 'Né-pen-thès', Lanterne: 'Lan-terne', chinoise: 'chi-noise', Potiche: 'Po-tiche', Nérine: 'Né-rine',
}).map(([mot, coupe]) => [mot, coupe.replace(/-/g, '­')]));
const couper = (texte) => texte.split(' ').map((m) => CESURE[m] || m).join(' ');
const DUREE_TOAST = 4000;
// Carnet (?carnet=1, direction B) : onglets aux couleurs des palettes, vignettes scotchées, croquis au crayon par rôle.
const ONGLETS = { I: ['#E7A9B8', '#3A1A24'], II: ['#B07CD8', '#24123A'], III: ['#F28C28', '#3A1E08'], IV: ['#B3141E', '#FBF4E6'] };
const ROT_VIGNETTE = [-2, 1.5, -1, 2, -1.5, 1];
const ROT_SCOTCH = [-6, 4, -3, 5, -4, 3];
const TITRE_ROLE = { vase: 'Le vase', vedette: 'Une vedette', ligne: 'L’élément haut', folle: 'La touche folle' };
const CROQUIS = {
  vase: '<path d="M20 60 Q12 44 20 32 Q25 26 28 25 L36 25 Q39 26 44 32 Q52 44 44 60 Z"/>',
  vedette: '<circle cx="32" cy="16" r="9"/><circle cx="46" cy="24" r="9"/><circle cx="46" cy="40" r="9"/><circle cx="32" cy="48" r="9"/><circle cx="18" cy="40" r="9"/><circle cx="18" cy="24" r="9"/>',
  ligne: '<ellipse cx="32" cy="10" rx="5" ry="6"/><ellipse cx="32" cy="22" rx="6" ry="7"/><ellipse cx="32" cy="35" rx="7" ry="7.5"/><ellipse cx="32" cy="49" rx="7.5" ry="8"/>',
  folle: '<path class="tige" d="M14 8 Q44 10 48 56"/><ellipse cx="34" cy="16" rx="5" ry="6"/><ellipse cx="42" cy="28" rx="5.5" ry="6.5"/><ellipse cx="46" cy="42" rx="6" ry="7"/>',
};
const REMPLIR_CARNET = 0.86; // un bouquet complet occupe 86 % de la hauteur de la photo, quel que soit l'écran
const REMPLIR_SEUL = 0.84; // vue seule (plein écran) : un bouquet complet occupe 84 % de la hauteur libre
// Établi léger « le bouquet d'abord » (écran du jour par défaut ; ?leger=0 pour l'établi actuel) : la scène occupe tout l'écran. Zoom de l'établi (1,6 par fraction
// d'écran libre), plafonné pour qu'un bouquet complet tienne dans 94 % de la zone libre, en hauteur et en largeur.
const REMPLIR_LEGER = 0.94;
const DUREE_MOMENT = 3000; // après la pose : l'interface s'efface, la caméra fait son quart de tour, étincelles
const DUREE_POSE = 3500; // puis la pastille « … a rejoint ton bouquet », avec « Défaire », qui s'efface d'elle-même
const TOUR_MOMENT = Math.PI / 4; // aller-retour de 45° de chaque côté (un quart de tour en tout), départ et arrivée doux
// « Mettre le fuchsia dans le vase » : le nom de l'espèce avec son article.
const AVEC_ARTICLE = {
  dahlia: 'le dahlia', echinops: 'l’échinops', gomphrena: 'le gomphrena', anemone: 'l’anémone', hellebore: 'l’hellébore', scabieuse: 'la scabieuse',
  nerine: 'la nérine', allium_schubertii: 'l’allium', leucospermum: 'le leucospermum', gloriosa: 'la gloriosa', protea: 'la protéa',
  branche: 'la branche', eremurus: 'l’eremurus', orchidee: 'l’épi d’orchidée', kangourou: 'la patte de kangourou', heliconia: 'l’héliconia',
  fritillaire: 'la fritillaire', fuchsia: 'le fuchsia', amarante: 'l’amarante', nepenthes: 'le népenthès', lanterne: 'la lanterne', houx: 'les baies de houx',
  jarre: 'la jarre', potiche: 'la potiche', rond: 'le vase rond',
};

export function creerEtabli(app) {
  const { api, el, creer, aujourdhui, choix, vides } = app;
  const racine = el('etabli');
  const decor = el('etabli-decor');
  const reduit = app.calme || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  racine.classList.toggle('calme', reduit);
  // Variantes d'essai pour les planches (&ev=b|c|d) ; sans paramètre, la version retenue.
  const variante = new URLSearchParams(location.search).get('ev');
  if (/^[a-z]$/.test(variante || '')) for (const n of [racine, decor]) n.classList.add(`variante-${variante}`);
  const barre = new URLSearchParams(location.search).get('eb'); // planche E3 (&eb=b|c|d)
  if (/^[a-z]$/.test(barre || '')) racine.classList.add(`barre-${barre}`);
  const carnet = Boolean(app.carnet);
  racine.classList.toggle('carnet', carnet);
  racine.setAttribute('aria-label', carnet ? 'Le carnet du fleuriste' : 'L’établi des bouquets');
  // Les éléments communs aux deux mises en page portent le préfixe de la leur : etabli-… ou carnet-….
  const idDe = (nom) => el(`${carnet ? 'carnet' : 'etabli'}-${nom}`);
  // Planche C1 du carnet (&cv=b|c|d) : b croquis pleins comme la maquette, c photo sur toute la largeur, d pied de page
  // en boutons.
  const varCarnet = new URLSearchParams(location.search).get('cv');
  if (carnet && /^[a-z]$/.test(varCarnet || '')) racine.classList.add(`carnet-${varCarnet}`);
  const croquisPleins = carnet && varCarnet === 'b';
  const petite = new URLSearchParams(location.search).get('ep'); // planche E4 (&ep=b|c|d)
  if (/^[a-z]$/.test(petite || '')) racine.classList.add(`petite-${petite}`);
  // Établi léger (par défaut ; ?leger=0 pour l'établi actuel) : la petite vitrine et les étiquettes passent dans le panneau de la semaine (déplié par
  // la pastille du haut) ; la table, la barre et l'en-tête de l'établi disparaissent.
  const leger = Boolean(app.leger) && !carnet;
  racine.classList.toggle('leger', leger);
  if (leger) el('leger-panneau').prepend(racine.querySelector('.etabli-vitrine'), racine.querySelector('.etabli-fil'));

  let ligne = 'I';
  let visible = false;
  let feuille = null; // { jour, options, essai: indice | null, actuel: indice | -1, vue: 'options' | 'fiche', enEssai }
  let confirmer = false;
  let vueSeule = false; // carnet : le vase et ses fleurs en plein écran (toucher la photo) ; légère : « Voir le bouquet en grand »
  let minuteurToast = 0;
  const pile = []; // gestes de la session : { ligne, avant: { jour: { c, vide } } }
  // Variante légère : panneau de la semaine, menu « … », moment après la pose (minuteurs), pastille de la pose.
  let panneau = false;
  let menu = false;
  let moment = false;
  let numeroMoment = 0;
  const minuteurs = { moment: 0, pose: 0, fiche: 0 };

  const jourDe = (l, jl) => app.jourGlobal(l, jl);
  const joursDe = (l) => [1, 2, 3, 4, 5, 6].map((jl) => jourDe(l, jl));
  const semaineOuverte = (l) => aujourdhui >= 1 && jourDe(l, 1) <= aujourdhui;
  const numero = (l) => LIGNES.indexOf(l) + 1;
  const nomDe = (jl, c) => (jl === 1 ? app.VASES_NOMS[c.espece] : app.FLEURS[c.espece]?.nom) || c.espece;
  const nomCourt = (jl, c) => NOM_ETIQUETTE[c.espece] || nomDe(jl, c).replace(/\s*\(.*\)\s*$/, '').replace(/\s*'[^']*'/g, '');

  // ---------- État d'une étiquette ----------
  function etat(jour) {
    if (aujourdhui === 0 || jour > aujourdhui) return { cle: 'futur' };
    if (vides.has(jour)) return { cle: 'a-choisir' };
    const c = app.choixDe(jour);
    if (c) return { cle: c.surprise ? 'surprise' : 'choisi', c };
    return { cle: jour === aujourdhui ? 'a-toi' : 'a-choisir' };
  }

  // ---------- Scène 3D ----------
  // Centre le vase et son bouquet dans la zone libre entre la petite vitrine et la table (la feuille, 50 % au plus, ne
  // la recouvre jamais) : axe du vase au milieu de l'écran, bouquet au milieu de la zone. Refait après chaque geste
  // (la vue glisse), jamais pendant un essai.
  function cadrer(doux = false) {
    if (!visible) return;
    const H = window.innerHeight;
    if (carnet && vueSeule) {
      // Vue seule : le vase et ses fleurs au milieu de tout l'écran, sous le bouton de retour, au-dessus du titre.
      const haut = el('carnet-seul-retour').getBoundingClientRect().bottom + 12;
      const bas = el('carnet-seul-titre').getBoundingClientRect().top - 12;
      api.centrer({ haut, bas, remplir: REMPLIR_SEUL, hauteurMin: (bas - haut) * HAUTEUR_MIN, doux: doux && !reduit });
      return;
    }
    if (carnet) {
      // Carnet : dans la « photo » collée dans la page (sans son cadre blanc).
      const ph = racine.querySelector('.carnet-photo');
      const r = ph.getBoundingClientRect();
      const b = ph.clientLeft;
      const haut = r.top + b;
      const bas = r.bottom - b;
      api.centrer({ haut, bas, gauche: r.left + b, droite: r.right - b, remplir: REMPLIR_CARNET, hauteurMin: (bas - haut) * HAUTEUR_MIN, doux: doux && !reduit });
      return;
    }
    if (leger) {
      // Légère : entre la rangée du haut et ce qui occupe le bas (feuille ouverte, bouton du jour, ou rien). Les positions
      // sont lues sans les glissements en cours (offsetTop), pour viser la place finale.
      const y0 = racine.getBoundingClientRect().top;
      const sous = (n) => y0 + n.offsetTop;
      const fe = el('etabli-feuille');
      const ch = el('leger-choisir');
      const marge = 28; // bas de l'écran (barre du téléphone)
      let haut = vueSeule ? sous(el('leger-seul-retour')) + 44 + 10 : sous(racine.querySelector('.leger-haut')) + racine.querySelector('.leger-haut').offsetHeight + 8;
      let bas = H - marge;
      if (!vueSeule && !fe.hidden) bas = sous(fe) - 8;
      else if (!vueSeule && !ch.hidden) bas = sous(ch) - 12;
      if (bas - haut < 120) haut = Math.max(0, bas - 120);
      // En grand : la composition telle qu'elle est remplit l'écran (un vase seul grossit, un bouquet complet tient).
      api.centrer({ haut, bas, zoom: ((bas - haut) / H) * ZOOM_PAR_HAUTEUR, remplir: REMPLIR_LEGER, hauteurMin: vueSeule ? 0 : (bas - haut) * HAUTEUR_MIN, ajuster: vueSeule ? REMPLIR_SEUL : 0, doux: doux && !reduit });
      return;
    }
    const haut = racine.querySelector('.etabli-vitrine').getBoundingClientRect().bottom;
    const bas = racine.querySelector('.etabli-table').getBoundingClientRect().top;
    api.centrer({ haut, bas, zoom: ((bas - haut) / H) * ZOOM_PAR_HAUTEUR, hauteurMin: (bas - haut) * HAUTEUR_MIN, doux: doux && !reduit });
  }

  // Vase affiché : celui de la semaine ; s'il a été vidé alors que des fleurs sont là (ou qu'on en essaie une),
  // un vase provisoire (la première option du jour 1) pour que le bouquet reste visible.
  const vaseProvisoire = (l) => app.optionsDuJour(l, 1)[0].espece;

  // pose : { nouveaux, vase } ce qui vient d'être posé (atelier du peintre : il se peint sous les yeux).
  function composer(essai = null, doux = false, pose = null) {
    if (essai) {
      const jl = app.jourDeLigne(essai.jour);
      const base = app.elementsDe(ligne, essai.jour);
      if (jl === 1) {
        api.composer({ ligne, vase: essai.option.espece, elements: base, animerVase: !reduit, repere: true, repereVase: true });
      } else {
        const nouveaux = app.elementsDuChoix(ligne, jl, essai.option);
        const vase = app.vaseDe(ligne) || vaseProvisoire(ligne);
        api.composer({ ligne, vase, elements: base, nouveaux: reduit ? [] : nouveaux, repereFixe: reduit ? nouveaux : [], repere: true });
      }
      return;
    }
    const elements = app.elementsDe(ligne);
    const vase = app.vaseDe(ligne) || (elements.length ? vaseProvisoire(ligne) : null);
    api.composer({ ligne, vase, elements, pose });
    cadrer(doux);
  }
  const quoiDeNeuf = (jl, o) => ({ nouveaux: jl === 1 ? [] : app.elementsDuChoix(ligne, jl, { espece: o.espece, couleur: o.couleur, hex: o.hex }), vase: jl === 1 });

  // ---------- En-tête, étiquettes, statut, barre ----------
  function dessinerEntete() {
    const j1 = jourDe(ligne, 1);
    idDe('semaine').textContent = `Semaine ${numero(ligne)}`;
    if (carnet) {
      el('carnet-sous-titre').textContent = `${app.NOMS_LIGNES[ligne]} · du ${j1 === 1 ? '1er' : j1} au ${j1 + 5} décembre`;
      const p = el('carnet-pastilles');
      p.replaceChildren(...app.palette(ligne).map((h) => { const s = creer('span'); s.style.background = h; return s; }));
      p.setAttribute('aria-label', `Couleurs de la semaine : ${[0, 1, 2, 3, 4].map((i) => app.nomCouleur(ligne, i)).join(', ')}`);
      el('carnet-page').textContent = `p. ${numero(ligne)}`;
      return;
    }
    el('etabli-sous-titre').textContent = `${app.NOMS_LIGNES[ligne]} · ${j1} – ${j1 + 5} déc.`;
    el('etabli-nom-vase').textContent = `Vase ${ligne}`;
    if (leger) {
      el('leger-semaine-nom').textContent = `Semaine ${numero(ligne)}`;
      el('leger-sous-titre').textContent = `${app.NOMS_LIGNES[ligne]} · ${j1} – ${j1 + 5} déc.`;
    }
  }

  // ---------- Variante légère : pastille de la semaine (6 points), bouton du jour, menu ----------
  // Points : posé = plein, aujourd'hui = anneau doré, à venir = cerclé, vidé (à choisir) = cerclé en tirets.
  function majLeger() {
    const jours = joursDe(ligne);
    const etats = jours.map(etat);
    const points = el('leger-points');
    points.replaceChildren(...etats.map((s, n) => {
      const i = creer('i');
      if (s.c) i.classList.add('pose');
      else if (s.cle === 'a-choisir') i.classList.add('a-choisir');
      if (jours[n] === aujourdhui) i.classList.add('jour');
      return i;
    }));
    const n = etats.filter((s) => s.c).length;
    el('leger-semaine').setAttribute('aria-label', `Semaine ${numero(ligne)}, ${n} jour${n > 1 ? 's' : ''} sur 6 : ${panneau ? 'replier' : 'voir'} la semaine`);
    el('leger-semaine').setAttribute('aria-expanded', String(panneau));
    // Le bouton du jour : seulement si la fleur du jour (de cette semaine) n'est pas choisie, et rien d'autre ouvert.
    const b = el('leger-choisir');
    const i = jours.indexOf(aujourdhui);
    const sansFleur = i >= 0 && !etats[i].c;
    if (sansFleur) {
      const jl = i + 1;
      el('leger-choisir-jour').textContent = `${aujourdhui === 1 ? '1er' : aujourdhui} décembre · ${ROLE_COURT[app.ROLE[jl]]}`;
      el('leger-choisir-action').textContent = jl === 1 ? 'Choisir mon vase' : 'Choisir ma fleur';
    }
    const montrer = sansFleur && !feuille && !vueSeule;
    if (b.hidden === montrer) b.hidden = !montrer;
  }

  function majMenu() {
    el('leger-m-defaire').setAttribute('aria-disabled', String(pile.length === 0));
    const zone = el('leger-m-refaire');
    zone.replaceChildren();
    if (confirmer) {
      const q = creer('div', 'question');
      const oui = creer('button', 'oui', 'Oui');
      const non = creer('button', null, 'Non');
      oui.type = 'button';
      non.type = 'button';
      oui.addEventListener('click', () => { fermerMenu(); refaire(); });
      non.addEventListener('click', () => { confirmer = false; majMenu(); });
      q.append(creer('span', null, 'Tout reprendre ?'), oui, non);
      zone.appendChild(q);
      if (menu) oui.focus({ preventScroll: true });
      return;
    }
    const b = creer('button', null);
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.innerHTML = '<svg class="icone" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12 A8 8 0 1 1 17.7 6.3"/><path d="M20 4 V9 H15"/></svg>';
    b.append('Refaire le vase');
    const rienAVider = joursDe(ligne).every((j) => j > aujourdhui || vides.has(j));
    b.setAttribute('aria-disabled', String(rienAVider));
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-disabled') === 'true') return;
      confirmer = true;
      majMenu();
    });
    zone.appendChild(b);
  }

  // Le voile assombrit la scène derrière le panneau de la semaine (plus légèrement derrière le menu) ; le toucher replie.
  function majVoile() {
    const v = el('leger-voile');
    v.hidden = !(panneau || menu);
    v.classList.toggle('menu', menu && !panneau);
  }
  function ouvrirPanneau() {
    if (panneau) return;
    fermerMenu();
    panneau = true;
    racine.classList.add('semaine-ouverte');
    const p = el('leger-panneau');
    p.style.translate = '';
    p.hidden = false;
    majVoile();
    majLeger();
  }
  function fermerPanneau() {
    if (!panneau) return;
    panneau = false;
    racine.classList.remove('semaine-ouverte');
    el('leger-panneau').hidden = true;
    majVoile();
    majLeger();
  }
  function ouvrirMenu() {
    if (menu) return;
    fermerPanneau();
    menu = true;
    confirmer = false;
    majMenu();
    el('leger-menu').hidden = false;
    el('leger-plus').setAttribute('aria-expanded', 'true');
    majVoile();
    el('leger-m-defaire').focus({ preventScroll: true });
  }
  function fermerMenu() {
    if (!menu) return;
    menu = false;
    confirmer = false;
    el('leger-menu').hidden = true;
    el('leger-plus').setAttribute('aria-expanded', 'false');
    majVoile();
  }

  // Glisser pour fermer : la feuille vers le bas, le panneau de la semaine vers le haut. Un appui sans glisser reste un
  // toucher ordinaire (cartes, étiquettes) ; on ne glisse que depuis un endroit qui ne défile pas.
  function glisserPourFermer(n, sens, fermer, depuis = () => true) {
    let g = null;
    n.addEventListener('pointerdown', (e) => {
      if (!leger || e.button > 0 || !depuis(e)) return;
      g = { y: e.clientY, t: performance.now(), id: e.pointerId, d: 0, pris: false };
    });
    n.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return;
      const d = (e.clientY - g.y) * sens;
      if (!g.pris && d > 8) {
        g.pris = true;
        n.setPointerCapture(e.pointerId);
        n.classList.add('glisse');
      }
      if (g.pris) {
        g.d = Math.max(0, d);
        n.style.translate = `0 ${g.d * sens}px`;
      }
    });
    const fin = (e) => {
      if (!g || e.pointerId !== g.id) return;
      const { d, t, pris } = g;
      g = null;
      if (!pris) return;
      n.classList.remove('glisse');
      const vite = d / Math.max(1, performance.now() - t) > 0.5;
      if (d > 70 || (vite && d > 24)) {
        n.style.translate = `0 ${sens * (n.offsetHeight + 20)}px`;
        setTimeout(() => { n.style.translate = ''; fermer(); }, reduit ? 0 : 200);
      } else n.style.translate = '';
    };
    n.addEventListener('pointerup', fin);
    n.addEventListener('pointercancel', fin);
  }

  // ---------- Variante légère : le moment après la pose, puis la pastille ----------
  function finirMoment() {
    clearTimeout(minuteurs.moment);
    moment = false;
    racine.classList.remove('moment');
  }
  function masquerPose() {
    clearTimeout(minuteurs.pose);
    clearTimeout(minuteurs.fiche);
    el('leger-pose').hidden = true;
  }
  function montrerPose(jour) {
    const c = app.choixDe(jour);
    if (!c) return;
    const jl = app.jourDeLigne(jour);
    const p = el('leger-pose');
    p.classList.remove('part');
    const texte = creer('button', 'leger-pose-texte');
    texte.type = 'button';
    texte.append(creer('span', 'leger-pose-nom', `${nomCourt(jl, c)} ${app.nomCouleur(ligne, c.couleur)}`),
      creer('span', 'leger-pose-suite', jl === 1 ? 'sera ton vase de la semaine' : 'a rejoint ton bouquet'));
    texte.setAttribute('aria-label', `${nomDe(jl, c)} ${app.nomCouleur(ligne, c.couleur)} ${jl === 1 ? 'sera ton vase de la semaine' : 'a rejoint ton bouquet'} : lire sa fiche`);
    const d = creer('button', 'defaire');
    d.type = 'button';
    d.innerHTML = '<svg class="icone" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6 L4 11 L9 16"/><path d="M4 11 H14 A5 5 0 0 1 14 21 H10"/></svg>';
    d.append('Défaire');
    d.addEventListener('click', () => { masquerPose(); defaire(); });
    // Toucher la pastille ouvre tout de suite la fiche (le mot du jour) ; sinon elle s'ouvre quand la pastille part.
    texte.addEventListener('click', () => { masquerPose(); ouvrirFiche(jour); });
    p.replaceChildren(texte, d);
    p.hidden = false;
    clearTimeout(minuteurs.pose);
    clearTimeout(minuteurs.fiche);
    minuteurs.pose = setTimeout(() => {
      p.classList.add('part');
      minuteurs.fiche = setTimeout(() => {
        p.hidden = true;
        // Le mot du jour ne doit pas passer inaperçu : la fiche s'ouvre d'elle-même s'il y en a un.
        if (visible && !feuille && app.aUnMot(jour)) ouvrirFiche(jour);
      }, reduit ? 0 : 400);
    }, DUREE_POSE);
  }
  function ouvrirFiche(jour) {
    if (!visible || etat(jour).cle === 'futur' || !app.choixDe(jour)) return;
    ouvrirFeuille(jour);
    if (feuille) {
      feuille.vue = 'fiche';
      dessinerFeuille();
      cadrer(true);
    }
  }

  // ---------- E4 · La petite vitrine : les 4 semaines (remplace les flèches) ----------
  // Semaine ouverte : image de son bouquet tel qu'il est (rendu par main.js, petite taille, en cache) ; semaine pas
  // encore ouverte : paquet kraft ficelé. Les images sont rendues une à une, entre deux images, et seulement quand la
  // composition d'une semaine a changé (pose, Défaire, Refaire) ; jamais pendant un essai.
  const miniatures = new Map(); // ligne -> { cle, url }
  const fileMini = [];
  let rendusEnCours = false;
  const PIXELS_MINI = [132, 160]; // 66 x 80 px CSS à densité 2 (planche E4, variante B)

  function compositionDe(l) {
    const elements = app.elementsDe(l);
    const vase = app.vaseDe(l) || (elements.length ? vaseProvisoire(l) : null);
    return { vase, elements, cle: JSON.stringify([vase, elements]) };
  }
  function demanderMiniature(l) {
    if (!fileMini.includes(l)) fileMini.push(l);
    if (!rendusEnCours) {
      rendusEnCours = true;
      setTimeout(rendreMiniatureSuivante, 30);
    }
  }
  function rendreMiniatureSuivante() {
    const l = fileMini.shift();
    if (!l) {
      rendusEnCours = false;
      return;
    }
    const { vase, elements, cle } = compositionDe(l);
    const ranger = (url) => {
      miniatures.set(l, { cle, url });
      majCaseVitrine(l);
      setTimeout(rendreMiniatureSuivante, 40);
    };
    let url = null;
    if (vase) {
      try {
        url = api.apercuBouquet(l, vase, elements, ...PIXELS_MINI, 'pied');
      } catch (e) {
        console.warn('petite vitrine : rendu impossible', l, e);
      }
    }
    // Ligne du peintre : la toile en miniature arrive quand elle est peinte.
    if (typeof url?.then === 'function') url.then(ranger, () => ranger(null));
    else ranger(url);
  }

  // ---------- Carnet : les onglets des 4 semaines, sur la tranche ----------
  function dessinerOnglets() {
    const nav = el('carnet-onglets');
    nav.replaceChildren();
    LIGNES.forEach((l, i) => {
      const j1 = jourDe(l, 1);
      const ouverte = semaineOuverte(l);
      const jourOuverture = j1 === 1 ? '1er' : String(j1);
      const b = creer('button', `carnet-onglet${ouverte ? '' : ' ferme'}`, String(i + 1));
      b.type = 'button';
      b.style.setProperty('--fond', ONGLETS[l][0]);
      b.style.setProperty('--texte', ONGLETS[l][1]);
      if (l === ligne) b.setAttribute('aria-current', 'page');
      b.setAttribute('aria-label', ouverte ? `Semaine ${i + 1}${l === ligne ? ', page ouverte' : ''}` : `Semaine ${i + 1}, s’ouvre le ${jourOuverture} décembre`);
      b.addEventListener('click', () => {
        if (!ouverte) {
          app.bulle(`Cette semaine s’ouvre le ${jourOuverture} décembre.`);
          return;
        }
        allerSemaine(l);
      });
      nav.appendChild(b);
    });
  }

  function dessinerVitrine() {
    if (carnet) return dessinerOnglets();
    const zone = el('etabli-vitrine-cases');
    zone.replaceChildren();
    LIGNES.forEach((l, i) => {
      const j1 = jourDe(l, 1);
      const ouverte = semaineOuverte(l);
      const b = creer('button', 'vitrine-case');
      b.type = 'button';
      b.dataset.ligne = l;
      if (l === ligne) b.setAttribute('aria-current', 'true');
      b.appendChild(creer('span', 'vitrine-halo'));
      const objet = creer('span', 'vitrine-objet');
      if (!ouverte) {
        const paquet = creer('span', `vitrine-paquet${i === 3 ? ' fonce' : ''}`);
        objet.appendChild(paquet);
      }
      b.appendChild(objet);
      b.appendChild(creer('span', 'vitrine-date', `${j1} – ${j1 + 5}`));
      const jourOuverture = j1 === 1 ? '1er' : String(j1);
      b.setAttribute('aria-label', ouverte
        ? `Semaine ${i + 1}, ${j1} – ${j1 + 5} décembre${l === ligne ? ', sur l’établi' : ' : la mettre sur l’établi'}`
        : `Semaine ${i + 1}, s’ouvre le ${jourOuverture} décembre`);
      b.addEventListener('click', () => {
        if (!ouverte) {
          app.bulle(`Cette semaine s’ouvre le ${jourOuverture} décembre.`);
          return;
        }
        allerSemaine(l);
      });
      zone.appendChild(b);
      if (ouverte) {
        const deja = miniatures.get(l);
        if (deja?.cle !== compositionDe(l).cle) demanderMiniature(l);
        majCaseVitrine(l);
      }
    });
  }
  function majCaseVitrine(l) {
    const b = el('etabli-vitrine-cases').querySelector(`[data-ligne="${l}"] .vitrine-objet`);
    const m = miniatures.get(l);
    if (!b || !m) return;
    if (!m.url) {
      // Semaine vidée (« Refaire le vase ») : plus de bouquet dans la petite vitrine, seulement l'étagère.
      if (m.cle === compositionDe(l).cle) b.replaceChildren();
      return;
    }
    let img = b.querySelector('img');
    if (!img) {
      img = creer('img', 'vitrine-bouquet');
      img.alt = '';
      img.width = 54;
      img.height = 62;
      b.replaceChildren(img);
    }
    if (img.getAttribute('src') !== m.url) img.src = m.url;
  }

  // ---------- Carnet : les 6 vignettes scotchées ----------
  // Jour choisi : la vraie fleur (aperçu de main.js, en cache) ; jour à venir ou à choisir : croquis au crayon du rôle.
  const apercusVus = new Set();
  function poserApercu(img, espece, hex, role, rang) {
    const cle = `${ligne}|${role}|${espece}|${hex}`;
    const l = ligne;
    const rendre = () => {
      img.src = api.apercu(espece, hex, role, l);
      apercusVus.add(cle);
    };
    if (apercusVus.has(cle)) rendre();
    else setTimeout(() => { if (visible && img.isConnected) rendre(); }, 30 + rang * 50);
  }
  function croquis(role) {
    const s = creer('span', 'carnet-vignette-croquis');
    s.innerHTML = `<svg viewBox="0 0 64 64" width="50" height="50" aria-hidden="true">${CROQUIS[role]}</svg>`;
    return s;
  }
  function dessinerVignettes() {
    const zone = el('carnet-jours');
    zone.replaceChildren();
    joursDe(ligne).forEach((jour, n) => {
      const jl = n + 1;
      const role = app.ROLE[jl];
      const s = etat(jour);
      const b = creer('button', `carnet-vignette ${s.cle === 'surprise' ? 'choisi surprise' : s.cle}`);
      b.type = 'button';
      if (jour === aujourdhui) b.classList.add('du-jour');
      if (feuille?.jour === jour) b.classList.add('ouverte');
      b.style.setProperty('--rot', `${ROT_VIGNETTE[n]}deg`);
      const scotch = creer('span', 'carnet-vignette-scotch');
      scotch.style.setProperty('--ruban', `${ROT_SCOTCH[n]}deg`);
      b.appendChild(scotch);
      const date = `${jour === 1 ? '1er' : jour} déc.`;
      let titre;
      let sous;
      let aria;
      if (s.c) {
        const teinte = app.hex(ligne, s.c.couleur);
        if (croquisPleins) {
          // Planche C1, variante b : croquis plein à la couleur choisie, comme la maquette.
          const c = croquis(role);
          c.classList.add('plein');
          c.style.setProperty('--teinte', teinte);
          b.appendChild(c);
        } else {
          const img = creer('img', 'carnet-vignette-fleur');
          img.alt = '';
          img.width = 60;
          img.height = 60;
          b.appendChild(img);
          poserApercu(img, s.c.espece, teinte, role, n);
        }
        if (s.c.surprise) b.appendChild(creer('span', 'carnet-vignette-surprise', '✦'));
        titre = nomCourt(jl, s.c);
        sous = `${date} · ${app.nomCouleur(ligne, s.c.couleur)}`;
        aria = `${jour} décembre : ${nomDe(jl, s.c)} ${app.nomCouleur(ligne, s.c.couleur)}${s.c.surprise ? ' (élément surprise)' : ''}, toucher pour revoir ou changer`;
      } else {
        b.appendChild(croquis(role));
        if (s.cle === 'futur') {
          titre = TITRE_ROLE[role];
          sous = `s’ouvre le ${jour}`;
          aria = `${jour} décembre, plus tard : ${TITRE_ROLE[role].toLowerCase()}`;
        } else if (s.cle === 'a-toi') {
          titre = 'À choisir';
          sous = `${date} · aujourd’hui`;
          aria = `Aujourd’hui, ${jour} décembre : choisir ${ROLE_COURT[role]}`;
        } else {
          titre = 'À choisir';
          sous = date;
          aria = `${jour} décembre : à choisir`;
        }
      }
      b.append(creer('span', 'carnet-vignette-titre', couper(titre)), creer('span', 'carnet-vignette-sous', sous));
      b.setAttribute('aria-label', aria);
      b.addEventListener('click', () => ouvrirFeuille(jour));
      zone.appendChild(b);
    });
    dessinerStatut();
  }

  function dessinerEtiquettes() {
    if (carnet) return dessinerVignettes();
    const zone = el('etabli-etiquettes');
    zone.replaceChildren();
    joursDe(ligne).forEach((jour, n) => {
      const jl = n + 1;
      const s = etat(jour);
      const b = creer('button', `etiquette ${s.cle === 'surprise' ? 'choisi' : s.cle}`);
      b.type = 'button';
      if (jour === aujourdhui) b.classList.add('du-jour');
      if (feuille?.jour === jour) b.classList.add('ouverte');
      // Les trous suivent la ficelle qui s'affaisse au milieu ; balancement décalé d'une étiquette à l'autre.
      const t = (n + 0.5) / 6;
      b.style.setProperty('--rot', `${ROT[n]}deg`);
      b.style.setProperty('--chute', `${(56 * t * (1 - t) - 4.6).toFixed(1)}px`);
      b.style.setProperty('--retard', `${(-n * 0.83).toFixed(2)}s`);
      const point = creer('span', 'etiquette-point');
      let texte;
      let aria;
      if (s.cle === 'futur') {
        texte = `le ${jour}`;
        aria = `${jour} décembre, s’ouvre plus tard`;
      } else if (s.c) {
        const teinte = app.hex(ligne, s.c.couleur);
        point.style.background = teinte;
        if (s.c.surprise) {
          point.textContent = '✦';
          // ✦ en encre foncée sur une pastille claire (crème, blanc, rose pâle), sinon il disparaît.
          const n = parseInt(teinte.slice(1), 16);
          const clair = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 170;
          if (clair) Object.assign(point.style, { color: '#3A2416', textShadow: 'none' });
        }
        texte = nomCourt(jl, s.c);
        aria = `${jour} décembre : ${nomDe(jl, s.c)}${s.c.surprise ? ' (élément surprise)' : ''}, toucher pour changer`;
      } else if (s.cle === 'a-toi') {
        texte = 'à toi';
        aria = `Aujourd’hui, ${jour} décembre : choisir ${ROLE_COURT[app.ROLE[jl]]}`;
      } else {
        texte = 'à choisir';
        aria = `${jour} décembre : à choisir`;
      }
      // Mots longs : césure française ; un mot inconnu de la table rapetisse un peu plutôt que d'être coupé n'importe où.
      texte = couper(texte);
      const long = Math.max(...texte.split(/[\s-]/).map((m) => (m.includes('­') ? 0 : m.length)));
      if (long > 7) b.style.setProperty('--taille-nom', `${Math.max(9, (11.2 * 7) / long).toFixed(1)}px`);
      b.append(creer('span', 'etiquette-num', String(jour)), point, creer('span', 'etiquette-texte', texte));
      b.setAttribute('aria-label', aria);
      b.addEventListener('click', () => ouvrirFeuille(jour));
      zone.appendChild(b);
    });
    dessinerStatut();
  }

  function dessinerStatut() {
    if (leger) return majLeger();
    const jours = joursDe(ligne);
    const etats = jours.map(etat);
    const n = etats.filter((s) => s.c).length;
    if (carnet) {
      const duJour = etats.some((s) => s.cle === 'a-toi');
      let avancement;
      let aide;
      if (n === 6) {
        avancement = 'Ton vase est complet.';
        aide = 'Touche une vignette pour revoir ou changer un jour.';
      } else if (n === 0) {
        avancement = etats.some((s) => s.cle !== 'futur') ? 'Ton vase t’attend.' : '';
        aide = duJour ? 'Touche la vignette du jour pour choisir.' : 'Touche une vignette pour choisir.';
      } else {
        avancement = `Ton vase prend forme : ${n} jour${n > 1 ? 's' : ''} sur 6.`;
        aide = duJour ? 'Touche la vignette du jour pour choisir.' : 'Touche une vignette pour revoir ou changer un jour.';
      }
      el('carnet-statut').textContent = app.typo(avancement);
      el('carnet-aide').textContent = app.typo(aide);
      return;
    }
    let texte;
    if (n === 6) texte = 'Le vase de la semaine est complet.';
    else {
      const prochain = jours.find((j) => j > aujourdhui);
      const suite = etats.some((s) => s.cle === 'a-toi') ? 'touche celle du jour'
        : etats.some((s) => s.cle === 'a-choisir') ? 'touche une étiquette pour choisir'
        : prochain ? `la suivante s’ouvre le ${prochain} décembre` : '';
      texte = n === 0 ? (etats.some((s) => s.cle !== 'futur') ? 'Touche une étiquette pour composer le vase' : '') : `${n} étiquette${n > 1 ? 's' : ''} sur 6${suite ? ` · ${suite}` : ''}`;
    }
    el('etabli-statut').textContent = app.typo(texte);
  }

  function majBarre() {
    if (leger) return majMenu();
    idDe('defaire').setAttribute('aria-disabled', String(pile.length === 0));
    const zone = idDe('refaire');
    zone.replaceChildren();
    if (confirmer) {
      const oui = creer('button', carnet ? 'carnet-oui' : 'etabli-bouton danger-plein', 'Oui');
      const non = creer('button', carnet ? 'carnet-non' : 'etabli-bouton', 'Non');
      oui.type = 'button';
      non.type = 'button';
      non.style.minHeight = '44px';
      oui.addEventListener('click', refaire);
      non.addEventListener('click', () => { confirmer = false; majBarre(); });
      zone.append(creer('span', 'question', 'Tout reprendre ?'), oui, non);
      oui.focus({ preventScroll: true });
    } else {
      const b = creer('button', carnet ? 'carnet-refaire-bouton' : 'etabli-bouton danger', carnet ? 'Refaire la page' : 'Refaire le vase');
      b.type = 'button';
      const rienAVider = joursDe(ligne).every((j) => j > aujourdhui || vides.has(j));
      b.setAttribute('aria-disabled', String(rienAVider));
      b.addEventListener('click', () => {
        if (b.getAttribute('aria-disabled') === 'true') return;
        confirmer = true;
        majBarre();
      });
      zone.appendChild(b);
    }
  }

  function toutDessiner() {
    dessinerEntete();
    dessinerVitrine();
    dessinerEtiquettes();
    majBarre();
  }

  // ---------- Petit message en bas (avec « Annuler » pour « Refaire le vase ») ----------
  function toast(texte, annuler = false) {
    const t = el('etabli-toast');
    clearTimeout(minuteurToast);
    t.replaceChildren(creer('span', null, texte));
    if (annuler) {
      const b = creer('button', null, 'Annuler');
      b.type = 'button';
      b.addEventListener('click', () => { masquerToast(); defaire(); });
      t.appendChild(b);
    }
    t.hidden = false;
    minuteurToast = setTimeout(masquerToast, annuler ? DUREE_TOAST : 2200);
  }
  function masquerToast() {
    clearTimeout(minuteurToast);
    el('etabli-toast').hidden = true;
  }

  // ---------- La feuille du jour ----------
  function ouvrirFeuille(jour) {
    const s = etat(jour);
    if (s.cle === 'futur') {
      if (carnet) app.bulle(aujourdhui === 0 ? 'Le carnet s’ouvre le 1er décembre.' : `Ce jour s’ouvre le ${jour} décembre.`);
      else app.bulle(aujourdhui === 0 ? 'Les étiquettes s’ouvrent à partir du 1er décembre.' : `Cette étiquette s’ouvre le ${jour} décembre.`);
      return;
    }
    if (feuille?.enEssai) composer();
    confirmer = false;
    if (leger) {
      fermerPanneau();
      fermerMenu();
      masquerPose();
    }
    majBarre();
    masquerToast();
    const jl = app.jourDeLigne(jour);
    const options = app.optionsDuJour(ligne, jl);
    const c = s.c || null;
    const actuel = c ? options.findIndex((o) => o.espece === c.espece && o.couleur === c.couleur) : -1;
    feuille = { jour, options, essai: actuel >= 0 ? actuel : null, actuel, vue: 'options', enEssai: false };
    dessinerFeuille();
    dessinerEtiquettes();
    if (leger) cadrer(true); // la scène se recadre au-dessus de la feuille
  }

  function fermerFeuille() {
    if (!feuille) return;
    if (feuille.enEssai) composer(); // le bouquet redevient celui d'avant l'essai
    feuille = null;
    el('etabli-feuille').hidden = true;
    dessinerEtiquettes();
    if (leger) cadrer(true);
  }

  function essayer(i) {
    feuille.essai = i;
    if (i === feuille.actuel) {
      if (feuille.enEssai) composer();
      feuille.enEssai = false;
    } else {
      const o = feuille.options[i];
      composer({ jour: feuille.jour, option: { espece: o.espece, couleur: o.couleur, hex: o.hex } });
      feuille.enEssai = true;
    }
    majCartes();
  }

  function majCartes() {
    const f = el('etabli-feuille');
    f.querySelectorAll('.carte').forEach((carte, i) => {
      carte.classList.toggle('actif', i === feuille.essai);
      carte.setAttribute('aria-pressed', String(i === feuille.essai));
    });
    const b = f.querySelector('.principal');
    if (!b) return;
    const deja = feuille.essai !== null && feuille.essai === feuille.actuel;
    let texte = deja ? 'Revoir sa fiche' : 'Mettre dans le vase';
    if (leger && !deja && feuille.essai !== null) {
      // « Mettre le fuchsia dans le vase » ; le jour du vase : « Prendre la potiche ».
      const o = feuille.options[feuille.essai];
      const nom = AVEC_ARTICLE[o.espece];
      if (nom) texte = app.jourDeLigne(feuille.jour) === 1 ? `Prendre ${nom}` : `Mettre ${nom} dans le vase`;
    }
    b.textContent = texte;
    b.setAttribute('aria-disabled', String(feuille.essai === null));
  }

  function dessinerFeuille() {
    if (leger) return dessinerFeuilleLegere();
    const f = el('etabli-feuille');
    f.replaceChildren(creer('span', 'poignee'));
    f.hidden = false;
    const { jour } = feuille;
    const jl = app.jourDeLigne(jour);
    const role = app.ROLE[jl];
    const titre = creer('h2', null, `${jour} décembre · ${ROLE_COURT[role]}`);
    titre.id = 'etabli-feuille-titre';
    f.appendChild(titre);
    const rang = creer('div', 'rang');
    if (feuille.vue === 'fiche') {
      f.appendChild(app.ficheDe(jour));
      const changer = creer('button', 'etabli-bouton', 'Changer');
      const fermer = creer('button', 'etabli-bouton principal', 'Fermer');
      changer.type = 'button';
      fermer.type = 'button';
      changer.addEventListener('click', () => { feuille.vue = 'options'; dessinerFeuille(); });
      fermer.addEventListener('click', fermerFeuille);
      rang.append(changer, fermer);
      f.appendChild(rang);
      return;
    }
    const c = etat(jour).c;
    if (c?.surprise) f.appendChild(creer('p', 'note-surprise', app.typo('✦ Élément surprise : tu peux le remplacer par un de ces trois.')));
    if (app.PLAN[jour].lot > app.lotPublie) f.appendChild(creer('p', 'note-suite', app.MESSAGE_SUITE_ARRIVE));
    f.appendChild(creer('p', 'aide', jl === 1 ? 'Touche un vase pour l’essayer, juste au-dessus.' : 'Touche une fleur pour l’essayer dans le vase, juste au-dessus.'));
    const cartes = creer('div', 'cartes');
    feuille.options.forEach((o, i) => {
      const carte = creer('button', 'carte');
      carte.type = 'button';
      const img = creer('img', 'carte-apercu');
      img.alt = '';
      img.width = 96;
      img.height = 96;
      const col = creer('span', 'carte-couleur');
      col.append(app.pastille(o.hex), document.createTextNode(o.nomCouleur));
      carte.append(img, creer('span', 'carte-nom', o.nom), col);
      carte.addEventListener('click', () => essayer(i));
      cartes.appendChild(carte);
      const jourVu = jour;
      setTimeout(() => {
        if (feuille?.jour !== jourVu || !visible) return;
        img.src = api.apercu(o.espece, o.hex, role);
      }, 40 + i * 60);
    });
    f.appendChild(cartes);
    const fermer = creer('button', 'etabli-bouton', 'Fermer');
    const poserB = creer('button', 'etabli-bouton principal', 'Mettre dans le vase');
    fermer.type = 'button';
    poserB.type = 'button';
    fermer.addEventListener('click', fermerFeuille);
    poserB.addEventListener('click', () => {
      if (poserB.getAttribute('aria-disabled') === 'true') return;
      if (feuille.essai === feuille.actuel) {
        feuille.vue = 'fiche';
        dessinerFeuille();
      } else poser();
    });
    rang.append(fermer, poserB);
    f.appendChild(rang);
    majCartes();
  }

  // Variante légère : feuille compacte (poignée, titre sur une ligne et petit ×, 3 cartes à vignette de 56 px, un seul
  // bouton « Mettre le … dans le vase ») ; elle se ferme en glissant vers le bas.
  function dessinerFeuilleLegere() {
    const f = el('etabli-feuille');
    const { jour } = feuille;
    const jl = app.jourDeLigne(jour);
    const role = app.ROLE[jl];
    const tete = creer('div', 'leger-feuille-tete');
    const ligneTitre = creer('div', 'leger-feuille-ligne');
    const titre = creer('h2', null, `${jour === 1 ? '1er' : jour} déc. · ${ROLE_COURT[role]}`);
    titre.id = 'etabli-feuille-titre';
    const x = creer('button', 'leger-fermer');
    x.type = 'button';
    x.setAttribute('aria-label', 'Fermer');
    x.innerHTML = '<svg class="icone" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6 L18 18 M18 6 L6 18"/></svg>';
    x.addEventListener('click', fermerFeuille);
    ligneTitre.append(titre, x);
    tete.append(creer('span', 'poignee'), ligneTitre);
    f.replaceChildren(tete);
    f.style.translate = '';
    f.hidden = false;
    f.classList.toggle('choix', feuille.vue !== 'fiche');
    const rang = creer('div', 'rang');
    if (feuille.vue === 'fiche') {
      f.appendChild(app.ficheDe(jour));
      const changer = creer('button', 'etabli-bouton', jl === 1 ? 'Changer de vase' : 'Changer de fleur');
      changer.type = 'button';
      changer.style.flex = '1 1 auto';
      changer.style.justifyContent = 'center';
      changer.addEventListener('click', () => { feuille.vue = 'options'; dessinerFeuille(); cadrer(true); });
      rang.append(changer);
      f.appendChild(rang);
      f.scrollTop = 0;
      return;
    }
    const c = etat(jour).c;
    if (c?.surprise) f.appendChild(creer('p', 'note-surprise', app.typo('✦ Élément surprise : tu peux le remplacer par un de ces trois.')));
    if (app.PLAN[jour].lot > app.lotPublie) f.appendChild(creer('p', 'note-suite', app.MESSAGE_SUITE_ARRIVE));
    const cartes = creer('div', 'cartes');
    feuille.options.forEach((o, i) => {
      const carte = creer('button', 'carte');
      carte.type = 'button';
      const img = creer('img', 'carte-apercu');
      img.alt = '';
      img.width = 56;
      img.height = 56;
      const col = creer('span', 'carte-couleur');
      col.append(app.pastille(o.hex), document.createTextNode(o.nomCouleur));
      carte.append(img, creer('span', 'carte-nom', o.nom.replace(/\s*\(.*\)\s*$/, '')), col);
      carte.addEventListener('click', () => essayer(i));
      cartes.appendChild(carte);
      const jourVu = jour;
      setTimeout(() => {
        if (feuille?.jour !== jourVu || !visible) return;
        img.src = api.apercu(o.espece, o.hex, role);
      }, 40 + i * 60);
    });
    f.appendChild(cartes);
    const poserB = creer('button', 'etabli-bouton principal', 'Mettre dans le vase');
    poserB.type = 'button';
    poserB.addEventListener('click', () => {
      if (poserB.getAttribute('aria-disabled') === 'true') return;
      if (feuille.essai === feuille.actuel) {
        feuille.vue = 'fiche';
        dessinerFeuille();
        cadrer(true);
      } else poser();
    });
    rang.append(poserB);
    f.appendChild(rang);
    majCartes();
  }

  // ---------- Gestes : poser, défaire, refaire ----------
  const instantane = (jours) => Object.fromEntries(jours.map((j) => [j, { c: choix[j] ? { ...choix[j] } : null, vide: vides.has(j) }]));
  function restaurer(avant) {
    for (const [j, v] of Object.entries(avant)) {
      const jour = Number(j);
      if (v.c) choix[jour] = { ...v.c };
      else delete choix[jour];
      if (v.vide) vides.add(jour);
      else vides.delete(jour);
    }
  }

  function poser() {
    const { jour, essai, options } = feuille;
    const o = options[essai];
    const etaitComplet = app.ligneComplete(ligne);
    pile.push({ ligne, avant: instantane([jour]) });
    choix[jour] = { espece: o.espece, couleur: o.couleur, surprise: false };
    vides.delete(jour);
    app.sauver();
    if (leger) return poserLeger(jour, o, etaitComplet);
    composer(null, true, quoiDeNeuf(app.jourDeLigne(jour), o)); // même disposition, sans le repère ; la vue se recentre en douceur
    feuille.actuel = essai;
    feuille.enEssai = false;
    feuille.vue = 'fiche';
    dessinerFeuille();
    dessinerEtiquettes();
    dessinerVitrine(); // la petite image de la semaine montre la fleur posée
    majBarre();
    if (!etaitComplet && app.ligneComplete(ligne) && app.jourDeLigne(jour) >= 2) setTimeout(() => visible && api.celebrer(), 700);
  }

  // Variante légère : la feuille se ferme, l'interface s'efface 3 secondes (lent quart de tour de la caméra, quelques
  // étincelles sur la fleur nouvelle), puis la pastille « … a rejoint ton bouquet » avec « Défaire » ; la fiche (le mot du
  // jour) s'ouvre quand la pastille part. Mode calme : pas de moment, la pastille tout de suite.
  function poserLeger(jour, o, etaitComplet) {
    feuille = null;
    el('etabli-feuille').hidden = true;
    masquerToast();
    masquerPose();
    const jl = app.jourDeLigne(jour);
    composer(null, true, quoiDeNeuf(jl, o)); // même disposition, sans le repère ; la vue glisse vers le repos (sans le bouton du jour)
    dessinerEtiquettes();
    dessinerVitrine();
    majBarre();
    const complet = !etaitComplet && app.ligneComplete(ligne) && jl >= 2;
    finirMoment();
    if (reduit) {
      montrerPose(jour);
      if (complet) api.celebrer();
      return;
    }
    moment = true;
    racine.classList.add('moment');
    const geste = api.geste?.();
    if (geste) {
      // Atelier du peintre : l'interface reste effacée le temps que la fleur se peigne (un toucher termine tout de suite).
      const mien = ++numeroMoment;
      geste.then(() => {
        if (mien !== numeroMoment || !moment) return;
        finirMoment();
        if (visible) montrerPose(jour);
      });
      return;
    }
    api.tourner({ amplitude: TOUR_MOMENT, duree: DUREE_MOMENT });
    if (jl >= 2) setTimeout(() => visible && api.etinceler(app.elementsDuChoix(ligne, jl, { espece: o.espece, couleur: o.couleur, hex: o.hex })), 250);
    if (complet) setTimeout(() => visible && api.celebrer(), 900);
    minuteurs.moment = setTimeout(() => {
      finirMoment();
      if (visible) montrerPose(jour);
    }, DUREE_MOMENT);
  }

  function defaire() {
    const g = pile.pop();
    if (!g) return;
    restaurer(g.avant);
    app.sauver();
    if (leger) {
      finirMoment();
      masquerPose();
      fermerMenu();
    }
    feuille = null;
    el('etabli-feuille').hidden = true;
    confirmer = false;
    ligne = g.ligne;
    toutDessiner();
    composer(null, true);
    toast('Retour en arrière');
  }

  function refaire() {
    const jours = joursDe(ligne).filter((j) => j <= aujourdhui);
    if (leger) {
      finirMoment();
      masquerPose();
      fermerMenu();
    }
    pile.push({ ligne, avant: instantane(jours) });
    for (const j of jours) {
      delete choix[j];
      vides.add(j);
    }
    app.sauver();
    confirmer = false;
    feuille = null;
    el('etabli-feuille').hidden = true;
    toutDessiner();
    composer(null, true);
    toast(carnet ? 'Page vidée' : 'Vase vidé', true);
  }

  // Met la semaine l (ouverte) sur l'établi : touchée dans la petite vitrine.
  function allerSemaine(l) {
    if (l === ligne || !semaineOuverte(l)) return;
    const sens = Math.sign(LIGNES.indexOf(l) - LIGNES.indexOf(ligne));
    const i = LIGNES.indexOf(l);
    if (feuille) {
      feuille = null;
      el('etabli-feuille').hidden = true;
    }
    ligne = LIGNES[i];
    confirmer = false;
    masquerToast();
    if (leger) {
      finirMoment();
      masquerPose();
    }
    toutDessiner();
    composer(null, true);
    const zone = carnet ? el('carnet-jours') : el('etabli-etiquettes');
    if (!reduit) zone.animate([{ opacity: 0, translate: `${sens * 24}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: 'ease-out' });
  }

  // ---------- Carnet : la vue seule (le vase et ses fleurs en plein écran) ----------
  // Toucher la photo : la page s'efface et la vue glisse jusqu'au vase en grand ; « Retour au carnet » (ou Échap) refait
  // le chemin inverse. Un essai en cours reste visible (la feuille réapparaît au retour).
  function ouvrirVueSeule() {
    if (!carnet || vueSeule || !visible) return;
    vueSeule = true;
    racine.classList.add('vue-seule');
    api.vueRapprochee?.(true); // laine : fleurs rondes lissées pour cette vue seulement
    el('carnet-seul').hidden = false;
    el('carnet-seul-titre').textContent = `Semaine ${numero(ligne)} · ${app.NOMS_LIGNES[ligne]}`;
    masquerToast();
    confirmer = false;
    majBarre();
    cadrer(true);
    el('carnet-seul-retour').focus({ preventScroll: true });
  }
  function fermerVueSeule(focus = true) {
    if (!vueSeule) return;
    vueSeule = false;
    racine.classList.remove('vue-seule');
    api.vueRapprochee?.(false);
    el('carnet-seul').hidden = true;
    cadrer(true);
    if (focus) el('carnet-agrandir').focus({ preventScroll: true });
  }

  // Variante légère : tout replié, rien en cours (ouverture et départ de l'établi).
  function remettreLeger() {
    finirMoment();
    masquerPose();
    fermerMenu();
    fermerPanneau();
    racine.classList.remove('seul');
    el('leger-seul-retour').hidden = true;
    el('leger-seul-maison').hidden = true;
  }

  // ---------- Variante légère : voir le bouquet en grand ----------
  // Toute l'interface s'efface ; un bouton rond (ou Échap) la ramène. Un essai en cours n'existe pas ici (le menu ferme
  // la feuille avant).
  function ouvrirGrand() {
    if (!leger || vueSeule || !visible) return;
    fermerMenu();
    fermerPanneau();
    if (feuille) fermerFeuille();
    masquerPose();
    vueSeule = true;
    racine.classList.add('seul');
    api.vueRapprochee?.(true); // laine : fleurs rondes lissées pour cette vue seulement
    el('leger-seul-retour').hidden = false;
    el('leger-seul-maison').hidden = false;
    majLeger();
    cadrer(true);
    el('leger-seul-retour').focus({ preventScroll: true });
  }
  function fermerGrand() {
    if (!vueSeule) return;
    vueSeule = false;
    racine.classList.remove('seul');
    api.vueRapprochee?.(false);
    el('leger-seul-retour').hidden = true;
    el('leger-seul-maison').hidden = true;
    majLeger();
    cadrer(true);
    el('leger-plus').focus({ preventScroll: true });
  }

  // ---------- Événements ----------
  idDe('retour').addEventListener('click', () => app.montrerAccueil());
  idDe('defaire').addEventListener('click', () => { if (pile.length) defaire(); });
  window.addEventListener('resize', () => cadrer());
  if (carnet) {
    el('carnet-agrandir').addEventListener('click', ouvrirVueSeule);
    el('carnet-seul-retour').addEventListener('click', () => fermerVueSeule());
    el('carnet-seul-maison').addEventListener('click', () => app.montrerAccueil());
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && vueSeule) fermerVueSeule(); });
  }
  if (leger) {
    el('leger-retour').addEventListener('click', () => app.montrerAccueil());
    el('leger-semaine').addEventListener('click', () => (panneau ? fermerPanneau() : ouvrirPanneau()));
    el('leger-plus').addEventListener('click', () => (menu ? fermerMenu() : ouvrirMenu()));
    el('leger-voile').addEventListener('click', () => { fermerMenu(); fermerPanneau(); });
    el('leger-choisir').addEventListener('click', () => ouvrirFeuille(aujourdhui));
    el('leger-m-defaire').addEventListener('click', () => {
      if (!pile.length) return;
      fermerMenu();
      defaire();
    });
    el('leger-m-grand').addEventListener('click', ouvrirGrand);
    el('leger-m-lien').addEventListener('click', () => fermerMenu()); // la copie elle-même : js/app.js
    el('leger-seul-retour').addEventListener('click', fermerGrand);
    el('leger-seul-maison').addEventListener('click', () => app.montrerAccueil());
    // Toucher une étiquette du panneau ouvre la feuille de son jour (le panneau se replie) : voir ouvrirFeuille.
    glisserPourFermer(el('etabli-feuille'), 1, fermerFeuille, (e) => el('etabli-feuille').scrollTop <= 0 || Boolean(e.target.closest('.leger-feuille-tete')));
    glisserPourFermer(el('leger-panneau'), -1, fermerPanneau);
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !visible) return;
      if (menu) fermerMenu();
      else if (panneau) fermerPanneau();
      else if (vueSeule) fermerGrand();
      else if (feuille) fermerFeuille();
    });
  }

  return {
    // Ouvre l'établi d'une semaine, avec la feuille d'un jour déjà ouverte si `jour` est donné.
    ouvrir(l, jour = 0) {
      ligne = l;
      visible = true;
      feuille = null;
      confirmer = false;
      if (vueSeule) api.vueRapprochee?.(false);
      vueSeule = false;
      racine.classList.remove('vue-seule');
      el('carnet-seul').hidden = true;
      racine.hidden = false;
      decor.hidden = true; // E4 : la petite vitrine remplace la fenêtre de nuit peinte sur le mur
      el('etabli-feuille').hidden = true;
      masquerToast();
      if (leger) remettreLeger();
      api.afficherScene(true);
      toutDessiner();
      composer(); // cadre aussi la vue (sans glisser)
      // Légère : on arrive devant le bouquet (le bouton du jour attend en bas) ; un autre jour touché ouvre sa feuille.
      if (jour && etat(jour).cle !== 'futur' && !(leger && jour === aujourdhui)) ouvrirFeuille(jour);
    },
    cacher() {
      if (feuille?.enEssai) {
        feuille.enEssai = false;
        composer(); // l'essai est annulé : rien n'est posé, la scène revient aux choix enregistrés
      }
      visible = false;
      feuille = null;
      if (vueSeule) api.vueRapprochee?.(false);
      vueSeule = false;
      racine.classList.remove('vue-seule');
      el('carnet-seul').hidden = true;
      racine.hidden = true;
      decor.hidden = true;
      masquerToast();
      if (leger) remettreLeger();
    },
    get visible() {
      return visible;
    },
    semaineOuverte,
  };
}
