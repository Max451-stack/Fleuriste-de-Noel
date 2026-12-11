// Les 24 jours du calendrier : pour chaque jour, sa ligne, son rôle et ses 3 options (espèce + couleur).
// Construit à partir du plan validé (docs/plan-24-jours.md), selon les règles de docs/fleurs.md :
// 3 options par jour ; jamais deux fois la même espèce (ni la même couleur) le même jour ; une espèce au plus
// deux fois par ligne, dans deux couleurs différentes ; seulement des espèces disponibles au lot de la ligne,
// dont une couleur naturelle est dans la palette de la ligne.
//
// `couleur` = indice dans la palette de la ligne (js/palettes.js, PALETTES[ligne].couleurs).
// `espece` = identifiant d'une fiche de js/flowers.js (ou `jarre` / `potiche` / `rond` pour le vase du jour 1).
// `message` = mot du jour, à rédiger par le fleuriste ; il sera encodé (base64) avant publication, jamais en clair.

// Noms des couleurs de chaque palette (pour les pastilles et les libellés).
export const NOMS_COULEURS = {"I":["rose pâle","rose","lilas","crème","sauge"],"II":["lilas vif","lilas clair","corail","rose vif","vert"],"III":["orange","jaune doré","rouge","crème","vert foncé"],"IV":["rouge","rouge vif","blanc","bordeaux","vert"]};

export const ROLES = {
  vase: 'Le vase',
  vedette: 'Une grappe de grosses fleurs',
  ligne: "La ligne qui donne l'élan",
  folle: 'La touche folle qui retombe',
};

export const JOURS = {
  // Ligne I (lot 1)
  1: { ligne: 'I', lot: 1, role: 'vase', message: 'UHJlbWllciBqb3VyLCBvbiBjb21tZW5jZSBwYXIgbGUgdmFzZS4gQXVjdW5lIHByZXNzaW9uLCBpbXBvc3NpYmxlIGRlIGZhaXJlIG1vY2hlLiBK4oCZYWkgdsOpcmlmacOpIPCfmIw=', options: [{ espece: 'jarre', couleur: 1 }, { espece: 'potiche', couleur: 2 }, { espece: 'rond', couleur: 3 }] },
  2: { ligne: 'I', lot: 1, role: 'vedette', message: 'TWVyY3JlZGksIGpvdXIgZGUgbGEgcGlyZSBzw6lhbmNlIGRlIGxhIHNlbWFpbmUuIENvdXJhZ2UgcG91ciBsZXMgZmVudGVzIGJ1bGdhcmVzIPCfq6E=', options: [{ espece: 'dahlia', couleur: 1 }, { espece: 'anemone', couleur: 3 }, { espece: 'echinops', couleur: 2 }] },
  3: { ligne: 'I', lot: 1, role: 'vedette', message: 'UGV0aXQgc2VjcmV0IDogbGUgbGFwaW4gZGV2YW50IGxhIHBvcnRlIGNhY2hlIHVuIHRhbGVudC4gSWwgZmF1dCBqdXN0ZSBpbnNpc3RlciB1biBwZXXigKYgdHJvaXMgZm9pcyDwn5GA', options: [{ espece: 'gomphrena', couleur: 0 }, { espece: 'hellebore', couleur: 3 }, { espece: 'scabieuse', couleur: 2 }] },
  4: { ligne: 'I', lot: 1, role: 'vedette', message: 'VmVuZHJlZGkgc29pciA6IHNreXIgb3UgdGlyYW1pc3UgPyBMZSBjYWxlbmRyaWVyIG5lIGp1Z2UgcGFzLiBNb2kgdW4gcGV1IPCfmYQ=', options: [{ espece: 'dahlia', couleur: 3 }, { espece: 'anemone', couleur: 1 }, { espece: 'scabieuse', couleur: 0 }] },
  5: { ligne: 'I', lot: 1, role: 'ligne', message: 'U2FtZWRpIGVuY29yZSBsZXZlciDDoCAxMGggw6AgY2UgcXVlIGplIHZvaXMg8J+ZhA==', options: [{ espece: 'branche', couleur: 4 }, { espece: 'eremurus', couleur: 0 }, { espece: 'orchidee', couleur: 2 }] },
  6: { ligne: 'I', lot: 1, role: 'folle', message: 'UHJlbWllciB2YXNlIHRlcm1pbsOpLCBpbCBmaWxlIGRhbnMgbGEgdml0cmluZSDwn46JIEF1IGZpbmFsIMOnYSByZW5kIGJpZW4uIEVuZmluIGrigJllc3DDqHJlIPCfmKw=', options: [{ espece: 'fritillaire', couleur: 2 }, { espece: 'fuchsia', couleur: 1 }, { espece: 'amarante', couleur: 4 }] },
  // Ligne II (lot 2)
  7: { ligne: 'II', lot: 2, role: 'vase', message: 'UGVuZGFudCBxdWUgdHUgcGVpbnMsIGxlIGZsZXVyaXN0ZSBz4oCZZXN0IG1pcyBhdSBjcm9jaGV0LiBGYXV0IGJpZW4gcXVlIHF1ZWxxdeKAmXVuIGZpbmlzc2UgdW4gcHJvamV0IPCfkYA=', options: [{ espece: 'jarre', couleur: 2 }, { espece: 'potiche', couleur: 0 }, { espece: 'rond', couleur: 1 }] },
  8: { ligne: 'II', lot: 2, role: 'vedette', message: 'RmxldXJzIGVuIGxhaW5lIDogesOpcm8gYXJyb3NhZ2UsIHrDqXJvIGZhbmFnZS4gTGVzIHNldWxlcyBmbGV1cnMgcXVlIG3Dqm1lIG1vaSBqZSBuZSBwb3VycmFpcyBwYXMgdHVlciDwn5iM', options: [{ espece: 'dahlia', couleur: 2 }, { espece: 'nerine', couleur: 3 }, { espece: 'allium_schubertii', couleur: 0 }] },
  9: { ligne: 'II', lot: 2, role: 'vedette', message: 'TOKAmcOpY2hpbm9wcyByZXNzZW1ibGUgw6AgdW4gb3Vyc2luLiBFbiBsYWluZSwgaWwgcmVzc2VtYmxlIMOgIHVuIG91cnNpbiBxdWkgYSBmYWl0IHVuIGPDomxpbiDwn6Wy', options: [{ espece: 'anemone', couleur: 0 }, { espece: 'echinops', couleur: 1 }, { espece: 'gomphrena', couleur: 2 }] },
  10: { ligne: 'II', lot: 2, role: 'vedette', message: 'TGUgbGFwaW4gZXN0IHBhc3PDqSB2w6lyaWZpZXIgdG9uIGJvdXF1ZXQgY2UgbWF0aW4uIFZlcmRpY3QgOiBpbCBhcHByb3V2ZSwgbWFpcyBpbCBwcsOpZsOocmUgdG91am91cnMgbGUgZm9pbiDwn5Cw', options: [{ espece: 'scabieuse', couleur: 3 }, { espece: 'dahlia', couleur: 0 }, { espece: 'allium_schubertii', couleur: 1 }] },
  11: { ligne: 'II', lot: 2, role: 'ligne', message: 'TGEgbGlnbmUsIGNlbGxlIHF1aSBkb25uZSBs4oCZw6lsYW4uIFF1b2kgcXXigJlpbCBzZSBwYXNzZSBjw7R0w6kgYm91bG90IGVuIGNlIG1vbWVudCwgdOKAmWVuIGFzIMOgIHJldmVuZHJlIPCfpJ4=', options: [{ espece: 'eremurus', couleur: 2 }, { espece: 'kangourou', couleur: 3 }, { espece: 'orchidee', couleur: 0 }] },
  12: { ligne: 'II', lot: 2, role: 'folle', message: 'U2kgdOKAmWFzIGNob2lzaSBsZSBuw6lwZW50aMOocywgc2FjaGUgcXXigJlpbCBtYW5nZSBkZXMgaW5zZWN0ZXMuIFRyYWhpc29uIPCfmKwgU2lub24sIG1lcmNpIHBvdXIgdGEgbG95YXV0w6kg8J+Qng==', options: [{ espece: 'nepenthes', couleur: 4 }, { espece: 'fuchsia', couleur: 3 }, { espece: 'amarante', couleur: 0 }] },
  // Ligne III (lot 3)
  13: { ligne: 'III', lot: 3, role: 'vase', message: 'Q2V0dGUgc2VtYWluZSwgbGUgZmxldXJpc3RlIGEgc29ydGkgbGVzIHBpbmNlYXV4LiBKZSB0ZSBwcsOpdmllbnMsIGxhIHBlaW50cmUgaWNpIGPigJllc3QgdG9pIDogc29pcyBpbmR1bGdlbnRlIPCfjqg=', options: [{ espece: 'jarre', couleur: 2 }, { espece: 'potiche', couleur: 0 }, { espece: 'rond', couleur: 4 }] },
  14: { ligne: 'III', lot: 3, role: 'vedette', message: 'RnVuIGZhY3QgOiBNb25ldCBjb2xsZWN0aW9ubmFpdCBsZXMgZXN0YW1wZXMgamFwb25haXNlcy4gVG9pLCB0dSBjb21wdGVzIGNhcnLDqW1lbnQgYWxsZXIgYXUgSmFwb24uIFVuIHBvaW50IHBhcnRvdXQg8J+Xvg==', options: [{ espece: 'dahlia', couleur: 0 }, { espece: 'anemone', couleur: 3 }, { espece: 'leucospermum', couleur: 1 }] },
  15: { ligne: 'III', lot: 3, role: 'vedette', message: 'TWktZMOpY2VtYnJlLiBEw6lqw6AgbGEgbW9pdGnDqSBkdSBjaGVtaW4sIGV0IGZyYW5jaGVtZW50IHR1IGfDqHJlcyDwn5Kq', options: [{ espece: 'gomphrena', couleur: 3 }, { espece: 'anemone', couleur: 2 }, { espece: 'leucospermum', couleur: 0 }] },
  16: { ligne: 'III', lot: 3, role: 'vedette', message: 'TGUgbW90IMKrIGltcHJlc3Npb25uaXNtZSDCuyB2aWVudCBk4oCZdW4gY3JpdGlxdWUgcXVpIHNlIG1vcXVhaXQgZOKAmXVuIHRhYmxlYXUgZGUgTW9uZXQuIENvbW1lIHF1b2ksIHVuZSB2YW5uZSBwZXV0IGxhbmNlciB1bmUgY2FycmnDqHJlIPCfmIw=', options: [{ espece: 'dahlia', couleur: 3 }, { espece: 'gomphrena', couleur: 0 }, { espece: 'gloriosa', couleur: 2 }] },
  17: { ligne: 'III', lot: 3, role: 'ligne', message: 'UGx1cyBxdeKAmXVuZSBzZW1haW5lIGF2YW50IE5vw6tsLiBMZSByb3VnZS1nb3JnZSBjb21tZW5jZSDDoCBzdHJlc3NlciBwb3VyIHNlcyBjYWRlYXV4IPCfkKY=', options: [{ espece: 'eremurus', couleur: 1 }, { espece: 'kangourou', couleur: 2 }, { espece: 'orchidee', couleur: 0 }] },
  18: { ligne: 'III', lot: 3, role: 'folle', message: 'VHJvaXNpw6htZSB2YXNlIHRlcm1pbsOpIPCfjokgQ2VsdWktbMOgLCBpbCBlc3QgY2FycsOpbWVudCBlbmNhZHJhYmxlLiBFbmZpbiwgc2kgdHUgYWNjcm9jaGFpcyBkZXMgdHJ1Y3MgY2hleiB0b2kg8J+ZhA==', options: [{ espece: 'lanterne', couleur: 0 }, { espece: 'nepenthes', couleur: 4 }, { espece: 'gloriosa', couleur: 1 }] },
  // Ligne IV (lot 4)
  19: { ligne: 'IV', lot: 4, role: 'vase', message: null, options: [{ espece: 'jarre', couleur: 1 }, { espece: 'potiche', couleur: 0 }, { espece: 'rond', couleur: 2 }] },
  20: { ligne: 'IV', lot: 4, role: 'vedette', message: null, options: [{ espece: 'protea', couleur: 1 }, { espece: 'anemone', couleur: 2 }, { espece: 'nerine', couleur: 0 }] },
  21: { ligne: 'IV', lot: 4, role: 'vedette', message: null, options: [{ espece: 'dahlia', couleur: 2 }, { espece: 'leucospermum', couleur: 0 }, { espece: 'scabieuse', couleur: 3 }] },
  22: { ligne: 'IV', lot: 4, role: 'vedette', message: null, options: [{ espece: 'gloriosa', couleur: 0 }, { espece: 'hellebore', couleur: 2 }, { espece: 'gomphrena', couleur: 1 }] },
  23: { ligne: 'IV', lot: 4, role: 'ligne', message: null, options: [{ espece: 'kangourou', couleur: 0 }, { espece: 'heliconia', couleur: 1 }, { espece: 'orchidee', couleur: 2 }] },
  24: { ligne: 'IV', lot: 4, role: 'folle', message: null, options: [{ espece: 'houx', couleur: 1 }, { espece: 'fuchsia', couleur: 2 }, { espece: 'amarante', couleur: 3 }] },
};

export const NB_JOURS = 24;

// Ligne et lot d'un jour (1 à 24).
export const ligneDuJour = (jour) => JOURS[jour]?.ligne;
export const lotDuJour = (jour) => JOURS[jour]?.lot;

// Filet de sécurité : si le lot d'un jour n'est pas encore publié, le tiroir du jour fonctionne quand même avec
// des options génériques (espèces du lot 1 aux couleurs de la ligne) et le message court « la suite arrive ».
// Jamais de tiroir cassé ou vide. Pour les lignes III et IV, peu d'espèces du lot 1 ont une couleur naturelle dans la palette :
// certaines options sont hors catalogue (couleur non naturelle ou espèce non listée pour la ligne) : filet de sécurité seulement.
export const MESSAGE_SUITE_ARRIVE = 'La suite arrive.';

// Dernier lot publié : ses jours (et ceux des lots précédents) montrent leurs vraies options et leur mot du jour.
// Écrit par `node tools/mots.mjs --lot N` en même temps que les mots ; ne pas le changer à la main. ?lot=N le remplace
// pour les essais.
export const LOT_PUBLIE = 3;
// Le mot de la fleur (dernier palier de la confiance : il offre une fleur ; la toucher ouvre ce mot) : encodé avec le
// lot 4 par `node tools/mots.mjs --lot 4` (section « Mot de la fleur » de docs/mots-du-jour.md) ; null avant.
export const MOT_FLEUR = null;
export const OPTIONS_PAR_DEFAUT = {
  I: {
    vase: JOURS[1].options,
    vedette: [{ espece: 'dahlia', couleur: 1 }, { espece: 'anemone', couleur: 3 }, { espece: 'scabieuse', couleur: 2 }],
    ligne: JOURS[5].options,
    folle: JOURS[6].options,
  },
  II: {
    vase: JOURS[7].options,
    vedette: [{ espece: 'dahlia', couleur: 2 }, { espece: 'gomphrena', couleur: 3 }, { espece: 'anemone', couleur: 0 }],
    ligne: [{ espece: 'eremurus', couleur: 2 }, { espece: 'orchidee', couleur: 0 }, { espece: 'branche', couleur: 4 }],
    folle: [{ espece: 'fuchsia', couleur: 3 }, { espece: 'fritillaire', couleur: 1 }, { espece: 'amarante', couleur: 0 }],
  },
  III: {
    vase: JOURS[13].options,
    vedette: [{ espece: 'dahlia', couleur: 0 }, { espece: 'gomphrena', couleur: 2 }, { espece: 'anemone', couleur: 3 }],
    ligne: [{ espece: 'eremurus', couleur: 1 }, { espece: 'orchidee', couleur: 0 }, { espece: 'branche', couleur: 4 }],
    folle: [{ espece: 'amarante', couleur: 2 }, { espece: 'fuchsia', couleur: 3 }, { espece: 'fritillaire', couleur: 0 }],
  },
  IV: {
    vase: JOURS[19].options,
    vedette: [{ espece: 'dahlia', couleur: 2 }, { espece: 'gomphrena', couleur: 1 }, { espece: 'scabieuse', couleur: 3 }],
    ligne: [{ espece: 'orchidee', couleur: 2 }, { espece: 'branche', couleur: 4 }, { espece: 'eremurus', couleur: 0 }],
    folle: [{ espece: 'fuchsia', couleur: 2 }, { espece: 'amarante', couleur: 3 }, { espece: 'fritillaire', couleur: 0 }],
  },
};
