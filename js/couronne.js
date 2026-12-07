// La couronne de fleurs du lapin (un accessoire de la penderie) : chaque fleur offerte (« Offrir une fleur », au plus une
// par jour) y va, gardée en mémoire locale (jour -> couleur), même si la couronne n'est pas portée. Rattrapage : les jours
// d'avant la mise en ligne de la penderie (le 7 décembre), donc du 1er au 6, la fleur mise dans le bouquet ce jour-là
// compte comme offerte, avec les règles de « Offrir une fleur » (pas le jour du vase, ni un jour vidé, ni une surprise, ni
// un jour sans choix) ; à partir du 7, seules les fleurs offertes comptent. La k-ième fleur, dans l'ordre des jours,
// allume l'emplacement « fleur_k » (js/lapin.js). Rien à gagner ni à perdre : une couronne vide reste une jolie couronne.

const CLE = 'fleuriste-couronne';
const CLE_INDICE = 'fleuriste-couronne-indice';
const DERNIER_RATTRAPAGE = 6; // la penderie est en ligne depuis le 7
const PLACES = 24;

function lire(cle, defaut) {
  try { return JSON.parse(localStorage.getItem(cle) || 'null') ?? defaut; } catch { return defaut; }
}
function ecrire(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch { /* stockage indisponible : gardé le temps de la page */ }
}

// jour : le jour du calendrier ; fleurDe(jour) : la fleur choisie ce jour-là ({ couleur }) ou null (js/app.js).
export function creerCouronne({ jour = 0, fleurDe = () => null } = {}) {
  const offertes = lire(CLE, {});
  let indiceVu = false;
  return {
    // Les couleurs des fleurs de la couronne, dans l'ordre des jours (24 au plus).
    couleurs() {
      const liste = [];
      for (let j = 1; j <= Math.min(jour, 24); j++) {
        const c = offertes[j] || (j <= DERNIER_RATTRAPAGE ? fleurDe(j)?.couleur : null);
        if (c) liste.push(c);
      }
      return liste.slice(0, PLACES);
    },
    // La fleur offerte aujourd'hui : une seule par jour (une seconde fois le même jour n'ajoute rien).
    offrir(couleur) {
      if (!couleur || jour < 1 || jour > 24) return false;
      const nouvelle = !offertes[jour];
      offertes[jour] = couleur;
      ecrire(CLE, offertes);
      return nouvelle;
    },
    // Vrai une seule fois : l'indice « Elle est dans sa couronne » (quand la couronne n'est pas portée).
    indiceUneFois() {
      if (indiceVu || lire(CLE_INDICE, false)) return false;
      indiceVu = true;
      ecrire(CLE_INDICE, true);
      return true;
    },
  };
}
