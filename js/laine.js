// L'atelier de laine dans le site (docs/ateliers.md, docs/laine-integration.md) : la ligne II en laine, par défaut
// (?ateliers=0 la remet dans le style peint). Les formes viennent de Blender (assets/laine/formes/*.glb : géométrie et
// occlusion dans l'attribut de couleur, aucune teinte) ; les matières, le duvet et les formes par espèce sont ceux de la
// page d'essai (atelier3d/essai.js, vue « site » du 21 novembre) ; la composition en laine suit
// references/fleurs-laine/bouquet_blender.py (réglages REGLAGES : têtes +12 %, bouquet abaissé et resserré, remplissage
// en 3 passages, collier, gerbes, feuilles sous les têtes, règle des têtes aériennes). Elle ne vaut que pour la laine :
// js/bouquet.js garde la sienne pour le style peint.
// La scène du site garde ses matières peintes : la laine apporte ses propres lumières (sans effet sur les matières
// peintes) et son tonemapping, appliqué dans ses seuls shaders.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTES } from './palettes.js';

const RACINE = new URL('../assets/laine/', import.meta.url);
const FORMES = ['dahlia', 'fleur_ronde', 'fleur_ronde_6', 'nerine', 'allium', 'pompon', 'echinops', 'epi', 'orchidee', 'kangourou',
  'clochette', 'nepenthes', 'amarante', 'remplissage', 'feuille', 'feuille_ronde', 'feuille_legere', 'housse_jarre', 'housse_potiche',
  'housse_rond', 'ilot', 'mercerie',
  // Semaines 3 et 4 (versions retenues dans references/fleurs-laine/LISEZMOI.md : leucospermum net léger, protéa C léger,
  // houx C ; gloriosa, héliconia, lanterne).
  'leucospermum', 'protea', 'houx', 'gloriosa', 'heliconia', 'lanterne'];
// Fleurs rondes lissées (mailles régulières du cœur au bord) : seulement pour la vue en grand, chargées à la demande.
const LISSES = { fleur_ronde: 'fleur_ronde_lisse', fleur_ronde_6: 'fleur_ronde_6_lisse' };
const P = new URLSearchParams(location.search);
const DUVET = P.get('duvet') !== '0';
const FUSION = P.get('fusion') !== '0';
const DUVET_LUMINEUX = 0.42; // vue « site » de l'essai

// Palettes des lignes en laine (js/palettes.js). II : lilas vif, lilas clair, corail, rose vif, vert. III : orange,
// jaune doré, rouge, crème, vert sombre. IV : rouge, rouge clair, blanc, bordeaux, vert. Crème des boutons.
const [LILAS_VIF, LILAS_CLAIR, CORAIL, ROSE_VIF] = PALETTES.II.couleurs;
const [ORANGE, JAUNE, ROUGE_III, CREME_III] = PALETTES.III.couleurs;
const [ROUGE, ROUGE_CLAIR, BLANC, BORDEAUX, VERT_IV] = PALETTES.IV.couleurs;
const C = { vert: '#6E9B4F', creme: '#F6EFE6' };
const VERT_TIGE = '#5E8545';
// Teinte d'accent (col de la housse, fil des boutons, sépales, labelles…) : une autre couleur de la palette de la
// ligne (leucospermum : jaune sur orange, blanc sur rouge, d'après references/fleurs-laine/LISEZMOI.md).
const ACCENT = {
  [LILAS_VIF]: CORAIL, [LILAS_CLAIR]: LILAS_VIF, [CORAIL]: LILAS_CLAIR, [ROSE_VIF]: LILAS_CLAIR, [PALETTES.II.couleurs[4]]: LILAS_CLAIR,
  [ORANGE]: JAUNE, [JAUNE]: ORANGE, [ROUGE_III]: CREME_III, [CREME_III]: ORANGE, [PALETTES.III.couleurs[4]]: JAUNE,
  [ROUGE]: BLANC, [ROUGE_CLAIR]: BLANC, [BLANC]: ROUGE, [BORDEAUX]: BLANC, [VERT_IV]: ROUGE,
};
const accent = (t) => ACCENT[t] || LILAS_CLAIR;
const ligneDeTeinte = (t) => (PALETTES.III.couleurs.includes(t) ? 'III' : PALETTES.IV.couleurs.includes(t) ? 'IV' : 'II');
// Accents propres à une espèce (LISEZMOI des fleurs) : gloriosa bordée de jaune doré (III) ou de blanc (IV), protéa au
// cœur et aux mèches blancs ou crème, héliconia bordé de vert.
const ACCENT_ESPECE = {
  gloriosa: { III: JAUNE, IV: BLANC },
  protea: { II: C.creme, III: CREME_III, IV: BLANC },
  heliconia: { II: C.vert, III: '#6E9B4F', IV: '#6E9B4F' },
  nepenthes: { III: ROUGE_III }, // décision du 20 novembre : col rouge sur l'urne vert foncé, sinon il disparaît
};
const accentDe = (espece, t) => ACCENT_ESPECE[espece]?.[ligneDeTeinte(t)] || accent(t);
// Remplissage : deux teintes de fleurettes et l'accent des cœurs et des petits pompons (comme les bouquets témoins).
const REMPLISSAGES = { II: [LILAS_CLAIR, ROSE_VIF, CORAIL], III: [JAUNE, CREME_III, ORANGE], IV: [BLANC, ROUGE_CLAIR, ROUGE] };
const REMPL = REMPLISSAGES.II;
const remplDe = (ligne) => REMPLISSAGES[ligne] || REMPL;
// Vert du feuillage du houx (rôle « f ») : celui de la ligne quand il en a un.
const FEUILLAGE = { II: C.vert, III: '#55703F', IV: VERT_IV };

// ------------------------------------------------------------------------------------------------ composition
// Réglages retenus après les tests du 21 novembre (bouquet_blender.py, REGLAGES).
const COMPO = { taille: 1.12, resserre: 0.9, hauteur: 0.85, passes: 3, remplissageK: 1.2, collier: 12, collierK: 1.2, gerbes: 8, feuillesTiges: 2, aeriennes: 4, tailleAeriennes: 1.12 };
// Rayon visible d'une tête en fraction de R (une boule pleine pèse plus qu'une fleur ouverte au même rayon) et point
// d'attache de la tige sous le centre (fraction de R).
const TAILLE = { dahlia: 0.95, anemone: 1.0, scabieuse: 1.0, nerine: 0.95, allium_schubertii: 1.0, gomphrena: 0.6, echinops: 0.7,
  leucospermum: 0.95, protea: 1.0, gloriosa: 1.0, hellebore: 0.95 };
const ATTACHE = { dahlia: 0.7, gomphrena: 0.6, echinops: 0.65, allium_schubertii: 0.05, anemone: 0.1, scabieuse: 0.1, nerine: 0.0,
  leucospermum: 0.05, protea: 0.05, gloriosa: 0.0, hellebore: 0.1 };
// Têtes « aériennes » (beaucoup de vide dans leur silhouette) : fleurettes autour, et deux cœurs de plus dans les trous.
const AERIENNES = new Set(['nerine', 'allium_schubertii']);
// Boules pleines : elles ne doivent pas s'interpénétrer du tout (les fleurs ouvertes peuvent se chevaucher un peu).
const PLEINES = new Set(['dahlia', 'gomphrena', 'echinops']);
// Fleurs ouvertes et aériennes : leur sphère englobante est surtout du vide ; elles peuvent se frôler (le dôme serré de
// la référence), la séparation ne compte que 85 % de leur rayon.
const SERRAGE = 0.85;
// Têtes aériennes (rayons, ombelles) : seul leur cœur est dense ; ailleurs, les rayons peuvent passer entre les pièces.
const SERRAGE_AERIEN = 0.7;
const COEUR_AERIEN = 0.55;
const ECHELLE_LIGNE = 1.15;
const ECHELLE_FOLLE = 1.1;
// Échelles propres (docs/laine-integration.md) : l'héliconia égale l'eremurus ; houx et lanterne, plus petits que nature
// en touche folle, sont agrandis ; la gloriosa, une tête, prend la taille d'une tête moyenne quand elle est la touche folle.
const ECHELLE_PLANTE = { heliconia: 1.55, houx: 2.2, lanterne: 1.45, gloriosa: 1.6 };
const PENDANTES = new Set(['fuchsia', 'amarante', 'nepenthes']);
// Touches folles qui partent vers +X et retombent (houx, lanterne) : elles tournent autour de la verticale dans le sens
// de la tige.
const VERS_X = new Set(['houx', 'lanterne']);
// Remplissage du site (js/bouquet.js, PLANTES 2 à 12, dans le même ordre) : sorte, inclinaison, azimut, longueur.
const REMPLISSAGE = [
  ['remplissage', 15, 195, 1.45], ['remplissage', 12, 340, 1.40], ['mini', 24, 250, 0.95], ['mini', 18, 300, 0.95],
  ['mini', 30, 205, 0.85], ['remplissage', 28, 330, 0.95], ['remplissage', 24, 215, 0.9],
  ['feuilles', 34, 172, 0.8], ['feuilles', 38, 12, 0.75], ['feuilles', 20, 85, 0.6], ['feuilles', 26, 235, 0.95],
];
// Trous typiques entre les grappes (relatifs au col) : les cœurs de fleurettes des lignes à têtes aériennes.
const TROUS = [[0.02, 0.74, 0.12], [0.16, 0.98, 0.08]];
const FORME_DE = { dahlia: 'dahlia', anemone: 'fleur_ronde', scabieuse: 'fleur_ronde_6', nerine: 'nerine', allium_schubertii: 'allium', gomphrena: 'pompon',
  echinops: 'echinops', eremurus: 'epi', orchidee: 'orchidee', kangourou: 'kangourou', fuchsia: 'clochette', nepenthes: 'nepenthes', amarante: 'amarante',
  leucospermum: 'leucospermum', protea: 'protea', gloriosa: 'gloriosa', heliconia: 'heliconia', houx: 'houx', lanterne: 'lanterne',
  hellebore: 'fleur_ronde' };
// Les pièces d'un élément « plante » sont fixes dans leur pivot (pas d'inclinaison recalculée) : la tige et la forme
// sont posées directement aux coordonnées du bouquet (relatives au col). js/bouquet.js enfonce le pivot de 0,2.
const PLACE_FIXE = { incl: 0, az: 0, echelle: 1, decal: [0, 0], yaw: 0 };

// Le rendu du site n'a pas de tonemapping (ses matières peintes le règlent elles-mêmes) : la laine applique celui de
// la page d'essai (Khronos PBR Neutral, la formule de NeutralToneMapping de three.js, exposition 1) dans son shader.
const NEUTRE = `vec3 neutreLaine( vec3 color ) {
  const float StartCompression = 0.8 - 0.04;
  const float Desaturation = 0.15;
  float x = min( color.r, min( color.g, color.b ) );
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max( color.r, max( color.g, color.b ) );
  if ( peak < StartCompression ) return color;
  float d = 1. - StartCompression;
  float newPeak = 1. - d * d / ( peak + d - StartCompression );
  color *= newPeak / peak;
  float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
  return mix( color, vec3( newPeak ), g );
}
`;
function tonifier(s) {
  s.fragmentShader = s.fragmentShader
    .replace('void main() {', `${NEUTRE}void main() {`)
    .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = neutreLaine( gl_FragColor.rgb );');
}
// Duvet lumineux : la lumière accrochée par les fibres sur tout le pourtour des formes (terme rasant, sans géométrie).
function duvetLumineux(s) {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
    float laineBord = 1.0 - saturate(abs(dot(normal, normalize(vViewPosition))));
    outgoingLight += mix(diffuseColor.rgb, vec3(1.0), 0.35) * pow(laineBord, 2.4) * ${DUVET_LUMINEUX.toFixed(2)};
    #include <opaque_fragment>`);
}

// Géométries et matières de la laine sont partagées : la scène ne doit jamais les libérer (voir vider() de main.js).
const partager = (x) => { x.userData.partage = true; return x; };

export async function chargerLaine(renderer) {
  // ---------------------------------------------------------------------------------------------- textures
  const chargeurTex = new THREE.TextureLoader();
  async function texture(nom, repetition = 0.25) {
    const t = await chargeurTex.loadAsync(new URL(`textures/${nom}`, RACINE).href);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repetition, repetition); // 1 unité d'UV = 1 maille ; les textures portent 4 x 4 mailles
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const [tn, ta, cn, ca, fn, dv, ch] = await Promise.all(['tricot_n.png', 'tricot_ao.png', 'crochet_n.png', 'crochet_ao.png',
    'feutre_n.png', 'duvet.png', 'chine.png'].map((n) => texture(n)));
  ch.repeat.set(0.11, 0.11); // fil chiné : un carreau ≈ 9 mailles, décalé du motif des mailles
  const TEX = { tricot: { n: tn, ao: ta }, crochet: { n: cn, ao: ca }, feutre: { n: fn, ao: null } };
  const DUVET_TEX = {};
  function texDuvet(rep) {
    if (!DUVET_TEX[rep]) {
      DUVET_TEX[rep] = dv.clone();
      DUVET_TEX[rep].repeat.set(rep, rep);
    }
    return DUVET_TEX[rep];
  }

  // ---------------------------------------------------------------------------------------------- formes
  const geo = {}; // geo[forme][zone] = BufferGeometry
  const l = new GLTFLoader();
  async function chargerForme(f) {
    const g = await l.loadAsync(new URL(`formes/${f}.glb`, RACINE).href);
    geo[f] = {};
    g.scene.traverse((o) => { if (o.isMesh) geo[f][o.name] = partager(o.geometry); });
  }
  await Promise.all(FORMES.map(chargerForme));

  // ---------------------------------------------------------------------------------------------- matières
  // Une matière de laine : diffusion mate (Oren-Nayar), éclat soyeux des fibres aux angles rasants (sheen), duvet
  // lumineux au bord, relief des mailles (carte de normales + creux), occlusion cuite dans Blender (couleurs des sommets).
  function laine(teinte, { maille = 'crochet', relief = 0.9, eclat = 1.0, rugosite = 0.9 } = {}) {
    const c = new THREE.Color(teinte);
    const hsl = {};
    c.getHSL(hsl);
    c.setHSL(hsl.h, Math.min(1, hsl.s * 1.04), Math.min(0.9, hsl.l * 1.02)); // couleurs vives (vue « site » du 21)
    const m = new THREE.MeshPhysicalMaterial({
      color: c,
      roughness: rugosite,
      metalness: 0,
      vertexColors: true,
      sheen: eclat,
      sheenRoughness: 0.78,
      sheenColor: c.clone().lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(0.75),
      specularIntensity: 0.25,
    });
    if ('diffuseRoughness' in m) m.diffuseRoughness = 0.9;
    m.map = ch;
    if (TEX[maille]) {
      m.normalMap = TEX[maille].n;
      m.normalScale = new THREE.Vector2(relief, relief);
      if (TEX[maille].ao) {
        m.aoMap = TEX[maille].ao;
        m.aoMapIntensity = 0.9;
      }
    }
    m.onBeforeCompile = (s) => {
      duvetLumineux(s);
      tonifier(s);
    };
    m.customProgramCacheKey = () => 'laine';
    return partager(m);
  }
  const cache = new Map();
  function mat(teinte, maille = 'crochet', relief = 0.9, eclat = 1.0) {
    const cle = `${teinte}|${maille}|${relief}|${eclat}`;
    if (!cache.has(cle)) cache.set(cle, laine(teinte, { maille, relief, eclat }));
    return cache.get(cle);
  }
  const avecSommets = (m) => partager(m);
  const METAL = partager(new THREE.MeshStandardMaterial({ color: '#C9CDD2', metalness: 1.0, roughness: 0.28 }));
  METAL.onBeforeCompile = tonifier;
  const PERLE = avecSommets(new THREE.MeshPhysicalMaterial({ color: '#FFF6EE', roughness: 0.18, clearcoat: 1.0, clearcoatRoughness: 0.1, sheen: 0.6, sheenColor: '#FFE7F2', vertexColors: true }));
  PERLE.onBeforeCompile = tonifier;
  const BOUTON = avecSommets(new THREE.MeshPhysicalMaterial({ color: C.creme, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25, vertexColors: true }));
  BOUTON.onBeforeCompile = tonifier;
  const cacheBoutons = new Map();
  function boutonCouleur(t) {
    if (!cacheBoutons.has(t)) {
      const m = avecSommets(new THREE.MeshPhysicalMaterial({ color: t, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, vertexColors: true }));
      m.onBeforeCompile = tonifier;
      cacheBoutons.set(t, m);
    }
    return cacheBoutons.get(t);
  }
  const matTige = mat(VERT_TIGE, 'feutre', 0.9);

  // Duvet en couches : la même géométrie redessinée N fois, gonflée le long des normales ; chaque couche ne garde que
  // les poils assez longs (texture duvet.png). rasant > 0 : la couche ne se montre qu'au bord des formes (halo).
  // Les matières des couches sont partagées par matière de base (une seule par couche pour tout le bouquet).
  const cacheDuvet = new Map();
  let enModele = false; // atelier du peintre : le modèle est construit sans duvet ni fusion (une pièce = un objet)
  function couchesDuvet(maillage, n, longueur, echelleUv = 0.12, depart = 0, rasant = 0) {
    if (!DUVET || enModele || n <= 0) return [];
    const couches = [];
    for (let k = 1; k <= n; k++) {
      const f = depart + (1 - depart) * k / (n + 1);
      const dep = (longueur * f).toFixed(5);
      const seuil = rasant.toFixed(2);
      const cle = `${maillage.material.uuid}|${dep}|${seuil}|${echelleUv}|${f}`;
      let m = cacheDuvet.get(cle);
      if (!m) {
        m = maillage.material.clone();
        m.normalMap = null;
        m.aoMap = null;
        m.sheen = 1.0;
        m.color = maillage.material.color.clone().lerp(new THREE.Color('#ffffff'), 0.12 * f);
        m.alphaMap = texDuvet(echelleUv);
        m.alphaTest = f;
        m.onBeforeCompile = (s) => {
          tonifier(s);
          s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += objectNormal * ${dep};`);
          if (rasant > 0) {
            s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>',
              `#include <normal_fragment_maps>\nif (1.0 - abs(dot(normalize(normal), normalize(vViewPosition))) < ${seuil}) discard;`);
          }
        };
        m.customProgramCacheKey = () => `laine-duvet-${dep}-${seuil}`;
        cacheDuvet.set(cle, partager(m));
      }
      const c = new THREE.Mesh(maillage.geometry, m);
      c.name = maillage.name;
      c.castShadow = false;
      c.receiveShadow = true;
      c.userData.laine = true;
      couches.push(c);
    }
    maillage.add(...couches);
    return couches;
  }

  // Les fleurs rondes lissées pour la vue en grand : chargées à la première demande.
  let lisses = false; // les têtes nouvelles prennent-elles les fleurs lissées ?
  let lissesPretes = null;
  const chargerLisses = () => (lissesPretes ||= Promise.all(Object.values(LISSES).map(chargerForme)).then(() => true).catch(() => false));

  // Une forme en zones, chaque zone avec sa matière. duvet : { zone: [couches, longueur, ...] }.
  function forme(nom, matieres, duvet = {}, ombre = true) {
    const g = new THREE.Group();
    g.userData.laine = true;
    g.userData.forme = nom;
    const source = lisses && LISSES[nom] && geo[LISSES[nom]] ? LISSES[nom] : nom;
    if (!geo[source]) return g;
    for (const [zone, geom] of Object.entries(geo[source])) {
      const m = new THREE.Mesh(geom, matieres[zone] || matieres.defaut);
      m.name = `${nom}.${zone}`;
      m.userData.zone = zone;
      m.castShadow = ombre;
      m.receiveShadow = true;
      m.userData.laine = true;
      g.add(m);
      if (duvet[zone]) couchesDuvet(m, ...duvet[zone]);
    }
    return g;
  }

  const HALO = [1, 0.0055, 0.3, 0.2, 0.62];
  // Une espèce : sa forme Blender, la teinte choisie (palette de la ligne) et la teinte d'accent de ses zones.
  function espece(nom, t, a = accentDe(nom, t), ombre = true) {
    const H = HALO;
    switch (nom) {
      case 'dahlia': return forme('dahlia', { coeur: mat(t), coupelles: mat(t) }, {}, ombre);
      case 'anemone': return forme('fleur_ronde', { corolle: mat(t), bouton: BOUTON, fil: mat(a, 'crochet', 0.4) }, {}, ombre);
      case 'scabieuse': return forme('fleur_ronde_6', { corolle: mat(t), bouton: BOUTON, fil: mat(a, 'crochet', 0.4) }, {}, ombre);
      case 'nerine': return forme('nerine', { petales: mat(t, 'tricot', 0.8), etamines: mat(a, 'crochet', 0.3), pedicelles: mat(C.vert, 'feutre', 0.6) }, {}, ombre);
      case 'allium_schubertii': return forme('allium', { rayons: mat(t, 'feutre', 0.5), noeuds: mat(t, 'crochet', 0.6), coeur: mat(C.vert) }, {}, ombre);
      case 'gomphrena': return forme('pompon', { pompon: mat(t, 'feutre', 1.0) }, { pompon: [4, 0.010, 0.12] }, ombre);
      case 'echinops': return forme('echinops', { boule: mat(t, 'feutre', 1.0), picots: mat(t, 'crochet', 0.5) }, { boule: [3, 0.006, 0.12] }, ombre);
      case 'eremurus': return forme('epi', { boules: mat(t), cordon: mat(C.vert, 'feutre') }, { boules: H }, ombre);
      case 'orchidee': return forme('orchidee', { fleurs: mat(t), labelles: mat(a), tige: mat(C.vert, 'feutre') }, {}, ombre);
      case 'kangourou': return forme('kangourou', { tubes: mat(t, 'feutre', 0.9) }, { tubes: [3, 0.0045, 0.3] }, ombre);
      case 'fuchsia': return forme('clochette', { cloche: mat(t), sepales: mat(a), pistil: mat(a, 'crochet', 0.3) }, { cloche: H }, ombre);
      case 'nepenthes': return forme('nepenthes', { urne: mat(t), col: mat(a, 'tricot'), couvercle: mat(t), vrille: mat(C.vert, 'feutre') }, {}, ombre);
      case 'amarante': return forme('amarante', { cordons: mat(t, 'tricot', 1.0) }, { cordons: H }, ombre);
      // Semaines 3 et 4 (ESPECES de bouquet_blender.py : t teinte, a accent, v vert des tiges, f vert du feuillage).
      case 'leucospermum': return forme('leucospermum', { coussin: mat(t, 'feutre', 0.8), styles: mat(t, 'tricot', 0.5), boutons: mat(a, 'feutre', 0.6), calice: mat(VERT_TIGE, 'crochet', 0.6) }, {}, ombre);
      case 'gloriosa': return forme('gloriosa', { petales: mat(t, 'crochet', 0.8), bords: mat(a, 'crochet', 0.4), etamines: mat(VERT_TIGE, 'feutre', 0.5), coeur: mat(VERT_TIGE, 'feutre', 0.5) }, {}, ombre);
      case 'protea': return forme('protea', { bractees: mat(t, 'crochet', 0.9), coeur: mat(a, 'feutre', 0.8), meches: mat(a, 'crochet', 0.4) }, {}, ombre);
      case 'houx': return forme('houx', { rameau: mat(VERT_TIGE, 'feutre', 0.6), feuilles: mat(FEUILLAGE[ligneDeTeinte(t)], 'crochet', 0.45), baies: mat(t, 'feutre', 0.7) }, {}, ombre);
      case 'heliconia': return forme('heliconia', { bractees: mat(t, 'crochet', 0.9), bords: mat(a, 'crochet', 0.4), axe: mat(VERT_TIGE, 'feutre', 0.6) }, {}, ombre);
      case 'lanterne': return forme('lanterne', { lanternes: mat(t, 'tricot', 0.9), tige: mat(VERT_TIGE, 'feutre', 0.6) }, {}, ombre);
      // L'hellébore n'a pas encore de forme en laine : la fleur ronde (bouton crème) en attendant.
      case 'hellebore': return forme('fleur_ronde', { corolle: mat(t), bouton: BOUTON, fil: mat(a, 'crochet', 0.4) }, {}, ombre);
      case 'mini': return forme('pompon', { pompon: mat(t, 'feutre', 1.0) }, {}, false); // petit pompon du remplissage, sans duvet
      case 'feuille': return forme('feuille_legere', { feuille: mat(C.vert) }, {}, false);
      case 'remplissage': return forme('remplissage', { fleurettes: mat(t), coeurs: mat(a), pedicelles: mat(C.vert, 'feutre', 0.6) }, {}, false);
      case 'jarre': case 'potiche': case 'rond':
        return forme(`housse_${nom}`, { corps: mat(t, 'tricot', 1.3), col: mat(a, 'tricot', 1.2) }, { corps: H, col: H });
      case 'ilot': return forme('ilot', { dessus: mat('#6A9A40', 'crochet', 1.4, 0.9), tranche: mat('#8C5B3A', 'tricot', 1.0), boudin: mat('#557D37', 'tricot', 1.0) },
        { dessus: [2, 0.012, 0.14, 0.1] });
      case 'mercerie': return forme('mercerie', { boutons: boutonCouleur(a), epingles: METAL, perles: PERLE, pelote: mat(remplDe(ligneDeTeinte(a))[0], 'tricot', 0.6) });
      default: return null; // pas en laine : la version peinte reste
    }
  }

  // Rayon de la sphère englobante d'une forme (autour de son origine, qui est le point d'attache de la tige).
  const RAYON = {};
  function rayonForme(nom) {
    if (RAYON[nom] === undefined) {
      let r2 = 0;
      for (const g of Object.values(geo[nom] || {})) {
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) r2 = Math.max(r2, p.getX(i) ** 2 + p.getY(i) ** 2 + p.getZ(i) ** 2);
      }
      RAYON[nom] = Math.sqrt(r2) || 1;
    }
    return RAYON[nom];
  }

  // ---------------------------------------------------------------------------------------------- tiges
  // Tige en fil de laine : le tube effilé du site, porté par la matière de laine (mailles à l'échelle, sommets blancs).
  function geometrieTige(courbe, H, rayon = 0.0115) {
    const g = H.tubeEffile(courbe, rayon, rayon * 0.85, 16, 6, 0);
    const L = courbe.getLength();
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 1.2, uv.getX(i) * L / 0.07);
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return g;
  }
  function tigeVers(contenu, g, H, fin, milieu = null, rayon) {
    const r0 = g.entre(0, 0.06);
    const ang = g() * Math.PI * 2;
    const base = new THREE.Vector3(Math.cos(ang) * r0, -0.12, Math.sin(ang) * r0);
    const m = milieu ? new THREE.Vector3(...milieu) : new THREE.Vector3(fin.x * 0.35, fin.y * 0.45, fin.z * 0.35);
    const courbe = new THREE.CatmullRomCurve3([base, m, fin.clone()]);
    const t = new THREE.Mesh(geometrieTige(courbe, H, rayon), matTige);
    t.receiveShadow = true;
    t.userData.tigeLaine = true;
    contenu.add(t);
    // Redessine la tige vers un autre bout (le milieu suit la même règle) : sert au dégagement.
    courbe.vers = (fin2) => {
      const m2 = milieu ? m : new THREE.Vector3(fin2.x * 0.35, fin2.y * 0.45, fin2.z * 0.35);
      const c2 = new THREE.CatmullRomCurve3([base, m2, fin2.clone()]);
      t.geometry.dispose();
      t.geometry = geometrieTige(c2, H, rayon);
      return c2;
    };
    return courbe;
  }
  // Touche folle : ce qui pend reste vertical ; ce qui part vers +X (houx, lanterne) tourne autour de la verticale dans le
  // sens de la tige ; le reste suit la fin de la tige.
  function poserBout(objet, courbe, pendante, versX) {
    if (!versX) return auBout(objet, courbe, pendante);
    objet.position.copy(courbe.getPoint(1));
    const t = courbe.getTangent(1);
    objet.rotation.set(0, Math.atan2(-t.z, t.x), 0);
    return objet;
  }
  // Pose un objet au bout d'une tige : son axe +Y suit la fin de la tige ; ce qui pend reste vertical.
  function auBout(objet, courbe, pendante = false) {
    objet.position.copy(courbe.getPoint(1));
    const t = courbe.getTangent(1);
    if (pendante) objet.rotation.y = Math.atan2(t.x, t.z);
    else objet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), t);
    return objet;
  }
  // Une feuille (axe +X) tournée vers une direction ; enveloppée pour que son axe soit +Y (js/bouquet.js oriente +Y).
  function feuilleVersY(s) {
    const enveloppe = new THREE.Group();
    const f = espece('feuille');
    f.rotation.z = Math.PI / 2;
    f.scale.setScalar(s);
    enveloppe.add(f);
    enveloppe.userData.piece = { rayon: rayonForme('feuille_legere') * s * 0.5, sorte: 'feuille' };
    return enveloppe;
  }
  const X = new THREE.Vector3(1, 0, 0);
  function feuilleVers(dir, s) {
    const f = espece('feuille');
    f.quaternion.setFromUnitVectors(X, dir.clone().normalize());
    f.scale.setScalar(s);
    const q0 = f.quaternion.clone();
    f.userData.piece = {
      rayon: rayonForme('feuille_legere') * s * 0.5,
      sorte: 'feuille',
      centre: new THREE.Vector3(rayonForme('feuille_legere') * 0.5, 0, 0),
      // Dégagement : la feuille tourne autour de la verticale (degrés) depuis sa direction d'origine.
      deplacer: (_, dAz) => f.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(dAz)).multiply(q0)),
    };
    return f;
  }
  const piece = (o, rayon, sorte) => { o.userData.piece = { rayon, sorte }; return o; };

  // ---------------------------------------------------------------------------------------------- éléments
  // Une vedette en laine : même structure que celles de js/bouquet.js (tête, tige recalculée quand la tête se déplace,
  // feuilles le long de la tige), avec les tailles, places et attaches de la composition en laine.
  function vedette(el, ctx, H) {
    const v = H.VEDETTES[el.index];
    const g = H.creerAleatoire(ctx.graine + el.index * 977);
    const kr = COMPO.resserre;
    const kh = (0.5 + 0.5 * kr) * COMPO.hauteur;
    const centre = new THREE.Vector3(v.pos[0] * kr, v.pos[1] * kh, v.pos[2] * kr);
    const radial = new THREE.Vector3(centre.x, 0, centre.z).normalize();
    // L'axe de la tête suit la fin de sa tige (bouquet_blender.py : courbe du col vers la tête, point milieu à 35 % de
    // l'écart et 45 % de la hauteur) : les têtes basses penchent vers l'extérieur, les hautes regardent le ciel.
    const axe = el.espece === 'hellebore'
      ? radial.clone().multiplyScalar(0.6).add(new THREE.Vector3(0, 0.15, 0.78)).normalize() // l'hellébore baisse la tête
      : new THREE.Vector3(centre.x * 0.65, Math.max(0.05, centre.y * 0.55), centre.z * 0.65).normalize();
    const rempl = remplDe(ctx.r.ligne);
    const aer = AERIENNES.has(el.espece);
    const visible = COMPO.taille * (TAILLE[el.espece] ?? 0.9) * v.R * (aer ? COMPO.tailleAeriennes : 1);
    const groupe = new THREE.Group();
    const t = new THREE.Group();
    const f = espece(el.espece, el.couleur);
    f.scale.setScalar(visible / rayonForme(FORME_DE[el.espece]));
    t.add(f);
    t.position.copy(centre);
    t.quaternion.copy(H.versDirection(axe));
    t.rotateY(g() * Math.PI * 2);
    t.userData.especeTete = el.espece;
    t.userData.rayonTete = visible;
    t.userData.couleurTete = el.couleur;
    t.userData.laine = true;
    groupe.add(t);
    // Têtes aériennes : quatre fleurettes glissées sous et autour (elles suivent la tête quand elle se déplace).
    if (aer) {
      const inv = t.quaternion.clone().invert();
      const grappe = Math.floor(el.index / 3);
      for (let j = 0; j < COMPO.aeriennes; j++) {
        const ang = j * 2.4 + grappe;
        const off = new THREE.Vector3(Math.cos(ang) * v.R * 0.55, -v.R * (0.35 + 0.15 * (j % 2)), Math.sin(ang) * v.R * 0.4);
        const p = centre.clone().add(off);
        const dir = p.clone().sub(new THREE.Vector3(0, -0.12, 0)).normalize();
        const o = espece('remplissage', rempl[j % 2], rempl[2]);
        const s = g.entre(1.3, 1.6) * COMPO.remplissageK;
        o.scale.setScalar(s);
        o.position.copy(off.applyQuaternion(inv));
        o.quaternion.copy(inv.clone().multiply(H.versDirection(dir)));
        piece(o, rayonForme('remplissage') * s * 0.75, 'fleurette');
        t.add(o);
      }
    }
    const base = {
      centre,
      axe,
      Re: v.R,
      att: ATTACHE[el.espece] ?? 0.1,
      rayon: PLEINES.has(el.espece) ? visible / 0.92 : visible * (aer ? SERRAGE_AERIEN : SERRAGE),
      pied: new THREE.Vector3(centre.x * 0.14, -0.3, centre.z * 0.14),
      col: new THREE.Vector3(centre.x * 0.2, 0.02, centre.z * 0.2),
      bow: new THREE.Vector3(g.entre(-0.035, 0.035), 0, g.entre(-0.035, 0.035)),
    };
    const refaireTige = (courbe) => geometrieTige(courbe, H);
    const tige = new THREE.Mesh(refaireTige(H.courbeTige(base, new THREE.Vector3())), matTige);
    tige.receiveShadow = true;
    groupe.add(tige);
    // Deux feuilles portées par la tige juste sous la tête, alternées de part et d'autre.
    const feuilles = [];
    const cote = new THREE.Vector3(-radial.z, 0, radial.x);
    for (let k = 0; k < COMPO.feuillesTiges; k++) {
      const sgn = (k + el.index) % 2 ? 1 : -1;
      const m = feuilleVersY(g.entre(0.9, 1.2));
      m.userData.piece.tete = t; // portée par la tige de cette tête : jamais « dans » elle
      groupe.add(m);
      const dir = cote.clone().multiplyScalar(0.85 * sgn).addScaledVector(radial, 0.3).add(new THREE.Vector3(0, 0.1, 0)).normalize();
      feuilles.push({ mesh: m, u: 0.83 - 0.16 * k, dir, tourne: g.entre(-0.6, 0.6) });
    }
    return { groupe, triangles: compter(groupe), materiauxPetales: [], pivot: null, plante: null, vedette: { tete: t, tige, base, feuilles, dernier: null, refaireTige } };
  }

  // Un élément « plante » en laine : la ligne, la touche folle, ou un élément du remplissage (avec ses passages, et
  // pour le feuillage ses gerbes). Toutes les pièces sont posées aux coordonnées du bouquet.
  function plante(el, ctx, H) {
    const g = H.creerAleatoire(ctx.graine + (100 + el.index) * 977);
    const contenu = new THREE.Group();
    contenu.position.y = 0.2; // compense l'enfoncement du pivot par js/bouquet.js
    contenu.userData.laine = true;
    const slot = H.PLANTES[el.index].slot;
    const rempl = remplDe(ctx.r.ligne);
    if (slot) {
      const t = el.couleur;
      if (!FORME_DE[el.espece]) return null;
      const ligne = slot === 'ligne';
      const fin0 = ligne ? new THREE.Vector3(-0.08, 1.42, -0.18) : new THREE.Vector3(0.62, 0.22, 0.30);
      const courbe = tigeVers(contenu, g, H, fin0, ligne ? [-0.03, 0.7, -0.08] : [0.36, 0.40, 0.2]);
      const o = espece(el.espece, t);
      const ech = ECHELLE_PLANTE[el.espece] ?? (ligne ? ECHELLE_LIGNE : ECHELLE_FOLLE);
      const pend = !ligne && PENDANTES.has(el.espece);
      const versX = !ligne && VERS_X.has(el.espece);
      o.scale.setScalar(ech);
      contenu.add(piece(poserBout(o, courbe, pend, versX), rayonForme(FORME_DE[el.espece]) * ech * 0.6, slot));
      // Dégagement : le bout de la tige s'écarte (facteur sur la distance à l'axe) ou tourne autour du vase (degrés).
      o.userData.piece.deplacer = (facteur, dAz) => {
        const fin2 = new THREE.Vector3(fin0.x * facteur, fin0.y, fin0.z * facteur).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(dAz));
        poserBout(o, courbe.vers(fin2), pend, versX);
      };
    } else {
      const k = el.index - 2;
      const [sorte, incl, az, Lg] = REMPLISSAGE[k];
      const liste = [[sorte, incl, az, Lg, k]];
      if (sorte !== 'feuilles') for (let p = 1; p < COMPO.passes; p++) liste.push([sorte, incl + 6 * p, (az + 37 * p) % 360, Lg * (1 - 0.08 * p), k + 11 * p]);
      for (const [so, inc, a, L, i] of liste) {
        const ri = THREE.MathUtils.degToRad(inc);
        const ra = THREE.MathUtils.degToRad(a);
        const d = new THREE.Vector3(Math.sin(ri) * Math.cos(ra), Math.cos(ri), Math.sin(ri) * Math.sin(ra));
        if (so === 'feuilles') {
          for (let n = 0; n < 3; n++) {
            const f = feuilleVers(d.clone().add(new THREE.Vector3(0, -0.25 + 0.2 * n, 0)), g.entre(0.85, 1.15));
            f.position.set(0, 0.02, 0).addScaledVector(d, 0.05 + 0.08 * n);
            f.rotateX(g.entre(-0.5, 0.5));
            contenu.add(f);
          }
          continue;
        }
        const courbe = tigeVers(contenu, g, H, new THREE.Vector3(0, -0.05, 0).addScaledVector(d, L * 0.8));
        const mini = so === 'mini';
        const o = mini ? espece('mini', rempl[2]) : espece('remplissage', rempl[i % 2], rempl[2]);
        const s = mini ? 0.6 * COMPO.remplissageK : g.entre(1.35, 1.7) * COMPO.remplissageK;
        o.scale.setScalar(s);
        contenu.add(piece(auBout(o, courbe), rayonForme(mini ? 'pompon' : 'remplissage') * s * 0.75, 'fleurette'));
        // Dégagement : longueur (facteur) et azimut (degrés) d'une autre place sur la même tige.
        o.userData.piece.deplacer = (facteur, dAz) => {
          const a2 = ra + THREE.MathUtils.degToRad(dAz);
          const d2 = new THREE.Vector3(Math.sin(ri) * Math.cos(a2), Math.cos(ri), Math.sin(ri) * Math.sin(a2));
          auBout(o, courbe.vers(new THREE.Vector3(0, -0.05, 0).addScaledVector(d2, L * 0.8 * facteur)));
        };
      }
      // Les gerbes de feuillage (le vert qui donne du corps), réparties sur les quatre éléments de feuillage.
      if (sorte === 'feuilles') {
        const n = COMPO.gerbes / 4;
        for (let j = 0; j < n; j++) {
          const gi = (k - 7) * n + j;
          const a = THREE.MathUtils.degToRad(30 + gi * (360 / COMPO.gerbes) + g.entre(-15, 15));
          const inc = THREE.MathUtils.degToRad(g.entre(28, 48));
          const d = new THREE.Vector3(Math.sin(inc) * Math.cos(a), Math.cos(inc), Math.sin(inc) * Math.sin(a));
          const courbe = tigeVers(contenu, g, H, new THREE.Vector3(0, -0.05, 0).addScaledVector(d, g.entre(0.45, 0.75)));
          const pts = courbe.getSpacedPoints(12);
          for (let q = 0; q < 4; q++) {
            const idx = Math.max(1, 12 - q * 2);
            const tg = pts[idx].clone().sub(pts[idx - 1]).normalize();
            let cote = new THREE.Vector3(0, 1, 0).cross(tg);
            if (cote.lengthSq() < 1e-8) cote = new THREE.Vector3(1, 0, 0);
            const f = feuilleVers(tg.clone().multiplyScalar(0.5).addScaledVector(cote.normalize(), q % 2 ? 1 : -1), g.entre(1.0, 1.3));
            f.position.copy(pts[idx]);
            contenu.add(f);
          }
        }
      }
    }
    const pivot = new THREE.Group();
    pivot.add(contenu);
    const groupe = new THREE.Group();
    groupe.add(pivot);
    return { groupe, triangles: compter(groupe), materiauxPetales: [], pivot, plante: PLACE_FIXE, contenu };
  }

  function construireElement(el, ctx, H) {
    if (el.kind === 'vedette') return FORME_DE[el.espece] ? vedette(el, ctx, H) : null;
    return plante(el, ctx, H);
  }

  // Le collier de feuilles au col du vase (statique, avec le bouquet).
  function collier(graine, H) {
    const g = H.creerAleatoire(graine + 4242);
    const c = new THREE.Group();
    c.userData.laine = true;
    for (let i = 0; i < COMPO.collier; i++) {
      const ang = (i / COMPO.collier) * Math.PI * 2 + g.entre(-0.2, 0.2);
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(ang) * 0.11, 0.01, Math.sin(ang) * 0.11);
      pivot.rotation.y = -ang;
      const f = espece('feuille');
      f.rotation.z = g.entre(-0.5, 0.1);
      f.scale.setScalar(g.entre(0.9, 1.15) * COMPO.collierK);
      pivot.add(f);
      c.add(pivot);
    }
    fusionner(c);
    return c;
  }
  // Deux cœurs de fleurettes dans les trous entre les grappes, quand la ligne a au moins deux grappes aériennes.
  function coeurs(graine, H, ligne = 'II') {
    const REMPL = remplDe(ligne);
    const g = H.creerAleatoire(graine + 777);
    const c = new THREE.Group();
    c.userData.laine = true;
    TROUS.forEach(([x, y, z], j) => {
      const courbe = tigeVers(c, g, H, new THREE.Vector3(x * COMPO.resserre, y * COMPO.hauteur, z));
      const o = espece('remplissage', REMPL[j % 2], REMPL[2]);
      const s = g.entre(1.5, 1.8) * COMPO.remplissageK;
      o.scale.setScalar(s);
      c.add(piece(auBout(o, courbe), rayonForme('remplissage') * s * 0.75, 'fleurette'));
    });
    return c;
  }
  const aerienne = (espece) => AERIENNES.has(espece);

  // ---------------------------------------------------------------------------------------------- pièces qui se traversent
  // Sphères des têtes à leur place finale (repère du bouquet) ; une petite pièce (fleurette, feuille) qui entre dans une
  // tête est retirée, comme dans le dégagement du confiseur (« sinon sont retirées »).
  function spheresTetes(bouquet) {
    const res = [];
    bouquet.updateMatrixWorld(true);
    const inv = bouquet.matrixWorld.clone().invert();
    bouquet.traverse((o) => {
      if (!o.userData.especeTete || !o.userData.laine) return;
      const c = o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
      res.push({ o, c, r: o.userData.rayonTete * (AERIENNES.has(o.userData.especeTete) ? COEUR_AERIEN : 1) });
    });
    return res;
  }
  function pieces(racine, bouquet) {
    const inv = bouquet.matrixWorld.clone().invert();
    const res = [];
    racine.traverse((o) => {
      if (o.userData.pieces) {
        o.updateMatrixWorld(true);
        for (const q of o.userData.pieces) res.push({ o: null, c: o.localToWorld(q.c.clone()).applyMatrix4(inv), r: q.r, sorte: q.sorte, tete: q.tete });
      }
      if (!o.userData.piece || !o.visible) return;
      o.updateMatrixWorld(true);
      const c = (o.userData.piece.centre ? o.localToWorld(o.userData.piece.centre.clone()) : o.getWorldPosition(new THREE.Vector3())).applyMatrix4(inv);
      const pc = o.userData.piece;
      res.push({ o, c, r: pc.rayon * (o.scale.x / (pc.echelle0 || o.scale.x)), sorte: pc.sorte });
    });
    return res;
  }
  // Une petite pièce qui entre dans une tête (au-delà de 40 % de son rayon ; une feuille, par son milieu) glisse sur sa
  // tige ou tourne un peu, puis rétrécit ; elle n'est retirée que si rien ne marche. Renvoie le nombre retiré.
  const ESSAIS = [[0.88, 0], [1.12, 0], [1, 14], [1, -14], [0.78, 0], [1, 28], [1, -28], [1.22, 0], [0.88, 20], [0.88, -20], [1, 45], [1, -45],
    [1.3, 0], [1.3, 20], [1.3, -20], [1.15, 35], [1.15, -35], [1, 60], [1, -60]];
  function degager(bouquet) {
    const tetes = spheresTetes(bouquet);
    const inv = bouquet.matrixWorld.clone().invert();
    const libre = (o, pc) => {
      o.updateMatrixWorld(true);
      const c = (pc.centre ? o.localToWorld(pc.centre.clone()) : o.getWorldPosition(new THREE.Vector3())).applyMatrix4(inv);
      const r = pc.rayon * (o.scale.x / (pc.echelle0 || o.scale.x));
      return tetes.every((t) => (o.parent && t.o === o.parent) || pc.tete === t.o || c.distanceTo(t.c) >= t.r + (pc.sorte === 'feuille' ? -0.25 * t.r : r * 0.4));
    };
    let n = 0;
    for (const p of pieces(bouquet, bouquet)) {
      if (!p.o) continue; // déjà fusionnée : sa place est fixée
      const pc = p.o.userData.piece;
      if (libre(p.o, pc)) continue;
      let ok = false;
      if (pc.deplacer) {
        for (const [k, dAz] of ESSAIS) {
          pc.deplacer(k, dAz);
          if (libre(p.o, pc)) { ok = true; break; }
        }
        if (!ok) pc.deplacer(1, 0);
      }
      if (!ok && p.sorte === 'fleurette') {
        pc.echelle0 = p.o.scale.x;
        p.o.scale.multiplyScalar(0.7);
        ok = libre(p.o, pc);
        if (!ok) p.o.scale.setScalar(pc.echelle0);
      }
      if (!ok && (p.sorte === 'ligne' || p.sorte === 'folle')) continue; // jamais retirées (signalées par chevauchements())
      if (!ok) {
        p.o.visible = false;
        n++;
      }
    }
    bouquet.userData.retirees = (bouquet.userData.retirees || 0) + n;
    return n;
  }
  // Pour les essais : les chevauchements qui restent (têtes entre elles, petites pièces dans les têtes, ligne et touche
  // folle contre les têtes), en fraction de la somme des rayons.
  function chevauchements(bouquet) {
    const tetes = spheresTetes(bouquet);
    const res = [];
    for (let i = 0; i < tetes.length; i++) {
      for (let j = i + 1; j < tetes.length; j++) {
        const a = tetes[i];
        const b = tetes[j];
        const pa = PLEINES.has(a.o.userData.especeTete) && PLEINES.has(b.o.userData.especeTete);
        const pen = (a.r + b.r) * (pa ? 1 : 0.92 * SERRAGE) - a.c.distanceTo(b.c);
        void pa;
        if (pen > 0.005) res.push({ quoi: `${a.o.userData.especeTete}/${b.o.userData.especeTete}`, pen: +pen.toFixed(3) });
      }
    }
    for (const p of pieces(bouquet, bouquet)) {
      for (const t of tetes) {
        if (p.o && ((p.o.parent && t.o === p.o.parent) || p.o.userData.piece.tete === t.o)) continue;
        const pen = t.r + (p.sorte === 'feuille' ? -0.25 * t.r : p.r * 0.4) - p.c.distanceTo(t.c);
        if (pen > 0.005) res.push({ quoi: `${p.sorte} dans ${t.o.userData.especeTete}`, pen: +pen.toFixed(3) });
      }
    }
    return res;
  }

  // ---------------------------------------------------------------------------------------------- fusion (fluidité)
  // Fusionne par matière toutes les pièces fixes d'un groupe (un appel de dessin par matière au lieu d'un par pièce).
  // Les pièces cachées (dégagées) sont laissées de côté.
  function fusionner(racine) {
    if (!FUSION || enModele) return racine;
    racine.updateMatrixWorld(true);
    const inv = racine.matrixWorld.clone().invert();
    // Les sphères des pièces visibles restent (pour le contrôle des chevauchements).
    racine.userData.pieces = [];
    racine.traverse((o) => {
      const pc = o.userData.piece;
      if (!pc || !o.visible) return;
      const c = (pc.centre ? o.localToWorld(pc.centre.clone()) : o.getWorldPosition(new THREE.Vector3())).applyMatrix4(inv);
      racine.userData.pieces.push({ c, r: pc.rayon * (o.scale.x / (pc.echelle0 || o.scale.x)), sorte: pc.sorte });
    });
    const paquets = new Map();
    const retirer = [];
    const m4 = new THREE.Matrix4();
    racine.traverse((o) => {
      if (!o.isMesh) return;
      let vu = true;
      for (let q = o; q && q !== racine; q = q.parent) if (!q.visible) vu = false;
      retirer.push(o);
      if (!vu) return;
      const gg = o.geometry;
      const sig = Object.keys(gg.attributes).sort().map((k) => `${k}${gg.attributes[k].itemSize}${gg.attributes[k].array.constructor.name}${gg.attributes[k].normalized}`).join(',');
      const cle = `${o.material.uuid}|${sig}|${gg.index ? 'i' : 'n'}`;
      if (!paquets.has(cle)) paquets.set(cle, { materiau: o.material, geos: [], ombre: false, recoit: false, ordre: o.renderOrder });
      const pq = paquets.get(cle);
      const c = gg.clone();
      c.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
      pq.geos.push(c);
      pq.ombre ||= o.castShadow;
      pq.recoit ||= o.receiveShadow;
    });
    for (const o of retirer) o.removeFromParent();
    // Les groupes vidés restent (repères des pièces) : on les retire aussi, sauf la racine.
    for (const o of [...racine.children]) if (!o.isMesh) o.removeFromParent();
    for (const pq of paquets.values()) {
      const g = pq.geos.length === 1 ? pq.geos[0] : mergeGeometries(pq.geos, false);
      if (pq.geos.length > 1) for (const x of pq.geos) x.dispose();
      if (!g) continue;
      const m = new THREE.Mesh(g, pq.materiau);
      m.castShadow = pq.ombre;
      m.receiveShadow = pq.recoit;
      m.renderOrder = pq.ordre;
      m.userData.laine = true;
      racine.add(m);
    }
    return racine;
  }

  // ---------------------------------------------------------------------------------------------- vue en grand
  // Les fleurs rondes lissées remplacent les corolles des anémones et des scabieuses (et inversement au retour).
  async function lisser(racine, oui) {
    if (oui && !(await chargerLisses())) return;
    lisses = oui;
    racine?.traverse((o) => {
      if (!o.isMesh || !o.userData.zone) return;
      const nom = o.parent?.userData.forme;
      if (!LISSES[nom]) return;
      const src = oui ? LISSES[nom] : nom;
      const g = geo[src]?.[o.userData.zone];
      if (g && o.geometry !== g) o.geometry = g;
    });
  }

  // ---------------------------------------------------------------------------------------------- lumière
  // Lumière de studio de la vue « site » : environnement doux, lumière principale chaude à ombres très douces (dans la
  // direction de la lumière du site), contre-jour qui allume le duvet, débouché venant du bas. Sans effet sur les
  // matières peintes.
  let env = null;
  function environnement() {
    if (!env) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }
    return env;
  }
  function lumieres(dirLumiere, ombres) {
    const g = new THREE.Group();
    const cible = new THREE.Object3D();
    cible.position.set(0, 0.8, 0);
    g.add(cible);
    const cle = new THREE.DirectionalLight('#FFEBD2', 2.7);
    cle.target = cible;
    if (ombres) {
      cle.castShadow = true;
      cle.shadow.mapSize.set(2048, 2048);
      cle.shadow.radius = 12;
      cle.shadow.blurSamples = 16;
      cle.shadow.bias = -0.0004;
      cle.shadow.normalBias = 0.012;
      Object.assign(cle.shadow.camera, { left: -1.7, right: 1.7, top: 2.0, bottom: -1.2, near: 0.5, far: 12 });
    }
    const contre = new THREE.DirectionalLight('#FFE2C2', 2.2);
    contre.target = cible;
    const d = dirLumiere.clone().normalize();
    cle.position.copy(d).multiplyScalar(5).add(cible.position);
    contre.position.set(-d.x * 3, 2.2, -Math.abs(d.z) * 3 - 1).add(cible.position);
    g.add(cle, contre, new THREE.HemisphereLight('#FFF4E2', '#B98E62', 0.40));
    return g;
  }
  function eclairer(scene, dirLumiere) {
    renderer.shadowMap.enabled = P.get('ombres') !== '0';
    renderer.shadowMap.type = THREE.PCFShadowMap;
    scene.environment = environnement();
    scene.environmentIntensity = 0.6;
    scene.add(lumieres(dirLumiere, renderer.shadowMap.enabled));
  }
  // Pour les petites images (cartes, vitrines) : même lumière, sans ombres portées.
  function eclairerApercu(scene, dirLumiere) {
    scene.environment = environnement();
    scene.environmentIntensity = 0.6;
    scene.add(lumieres(dirLumiere, false));
  }

  // Petite image d'une option (cartes de la feuille, jardinières de la maison) : la forme seule.
  function objetApercu(nom, hex, role) {
    if (role === 'vase') return espece(nom, hex, accent(hex));
    return FORME_DE[nom] ? espece(nom, hex) : null;
  }

  function compter(o) {
    let n = 0;
    o.traverse((m) => { if (m.isMesh) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; });
    return Math.round(n);
  }

  // Le modèle du peintre (js/chevalet.js) : ce que construit f() n'a ni duvet ni pièces fusionnées.
  function modele(f) {
    enModele = true;
    try {
      return f();
    } finally {
      enModele = false;
    }
  }

  return { modele, verts: () => [mat(C.vert).color, matTige.color], espece, construireElement, collier, coeurs, aerienne, degager, chevauchements, fusionner, lisser, eclairer, eclairerApercu, objetApercu, accent, compter };
}
