// Fiches « Le saviez-tu ? » : une par espèce, affichée après le choix.
// Une fiche = le nom et l'anecdote, rien d'autre. Pas de « sens » (langage des fleurs) : le champ est supprimé.
// Source de vérité : docs/fleurs.md (les anecdotes y ont été vérifiées ; ne pas en inventer d'autres).
// `anecdote: null` = pas de fiche, on n'affiche que le nom.
// Noms à ne jamais afficher : « amour en cage », « love-lies-bleeding », « cheveux de Vénus », « love-in-a-mist ».

export const FLEURS = {
  // ----- Vedettes -----
  dahlia: {
    nom: 'Dahlia pompon',
    anecdote: "Nommé en l'honneur du botaniste suédois Anders Dahl, le dahlia est la fleur nationale du Mexique depuis 1963.",
  },
  echinops: {
    nom: 'Échinops (boule azurée)',
    anecdote: "Son nom vient du grec : « qui a l'air d'un hérisson ». Les abeilles en raffolent.",
  },
  gomphrena: {
    nom: 'Gomphrena (amarantine)',
    anecdote: 'Une fois séchées, ses petites têtes rondes gardent leur couleur et leur forme pendant des années.',
  },
  anemone: {
    nom: 'Anémone',
    anecdote: "Son nom vient du grec anemos, le vent : les Grecs pensaient qu'elle s'ouvrait quand le vent soufflait. Monet et les impressionnistes l'adoraient.",
  },
  hellebore: {
    nom: 'Hellébore (rose de Noël)',
    anecdote: "Surnommée « rose de Noël », elle est l'une des rares plantes à fleurir en plein hiver, dès décembre. Malgré son nom, elle n'a rien d'une rose.",
  },
  scabieuse: {
    nom: 'Scabieuse',
    anecdote: "Son nom vient du latin scabies, « démangeaison » : au Moyen Âge, on croyait qu'elle soulageait la gale. Les Anglais l'appellent « fleur pelote à épingles ».",
  },
  nerine: {
    nom: 'Nérine (lis de Guernesey)',
    anecdote: "Ses pétales semblent pailletés, d'où son surnom victorien de « lis diamant ». Elle pousse à Guernesey depuis 350 ans, mais vient d'Afrique du Sud : personne ne sait comment elle est arrivée sur l'île.",
  },
  allium_schubertii: {
    nom: "Allium 'Schubertii' (allium feu d'artifice)",
    anecdote: "Ses petites fleurs, portées par des tiges de longueurs inégales, lui donnent l'air d'un feu d'artifice qui explose. Une tête peut atteindre 30 cm de large.",
  },
  leucospermum: {
    nom: "Leucospermum (protéa pelote d'épingles)",
    anecdote: "Cousin de la protéa, il est pollinisé par des oiseaux qui se posent dessus pour boire son nectar. Des fourmis emportent ensuite ses graines dans leur nid, à l'abri des incendies.",
  },
  gloriosa: {
    nom: 'Gloriosa (lis glorieux)',
    anecdote: "Fleur nationale du Zimbabwe, elle grimpe en s'accrochant par des vrilles au bout de ses feuilles. En 1947, la future reine Élisabeth II reçut une broche en diamants à sa forme.",
  },
  protea: {
    nom: 'Protéa royale',
    anecdote: "Elle porte le nom de Protée, dieu grec qui changeait de forme à volonté. Fleur nationale de l'Afrique du Sud, elle repousse après les incendies grâce à des bourgeons cachés sous terre.",
  },

  // ----- Lignes (élément haut) -----
  branche: {
    nom: 'Branche à bourgeons',
    anecdote: null,
  },
  eremurus: {
    nom: 'Eremurus (lis des steppes)',
    anecdote: 'Ses petites fleurs étoilées s\'ouvrent de bas en haut, et une seule tige peut en porter jusqu\'à 800.',
  },
  orchidee: {
    nom: "Épi d'orchidée",
    anecdote: null,
  },
  kangourou: {
    nom: 'Patte de kangourou',
    anecdote: "Emblème floral de l'Australie-Occidentale depuis 1960. Ses fleurs en tube, couvertes de poils veloutés, ressemblent à une patte de kangourou.",
  },
  heliconia: {
    nom: 'Héliconia',
    anecdote: "Ce qu'on prend pour ses fleurs sont des bractées : les vraies fleurs, minuscules, se cachent dedans. Elle est pollinisée par les colibris et apparentée au bananier.",
  },

  // ----- Touches folles (ce qui retombe) -----
  fritillaire: {
    nom: 'Fritillaire pintade',
    anecdote: 'Son nom latin, meleagris, signifie « tachetée comme une pintade » : ses clochettes imitent le damier de son plumage.',
  },
  fuchsia: {
    nom: 'Fuchsia',
    anecdote: 'Découvert vers 1696 à Saint-Domingue par le moine botaniste français Charles Plumier, qui le baptisa en l\'honneur du botaniste allemand Leonhart Fuchs.',
  },
  amarante: {
    nom: 'Amarante queue-de-renard',
    anecdote: 'Plante sacrée chez les Incas, les Mayas et les Aztèques, on la cultive encore au Pérou pour ses graines, surnommées « blé des Incas ».',
  },
  nepenthes: {
    nom: 'Népenthès',
    anecdote: 'Plante carnivore : ses urnes noient les insectes, et leur couvercle empêche la pluie de diluer le liquide digestif. La plus grande espèce peut contenir 3,5 litres.',
  },
  lanterne: {
    nom: 'Lanterne chinoise (alkékenge)',
    anecdote: 'Sa « lanterne » est le calice de la fleur, qui gonfle autour de la baie. On la cueillait déjà au néolithique, au bord du lac de Chalain, dans le Jura.',
  },
  houx: {
    nom: 'Baies de houx',
    anecdote: 'Seuls les houx femelles portent des baies, et seulement si un houx mâle pousse assez près pour que les abeilles leur apportent du pollen.',
  },
};

// Noms des 3 vases du jour 1 (pas de fiche).
export const VASES_NOMS = {
  jarre: 'Jarre ronde',
  potiche: 'Potiche',
  rond: 'Vase rond',
};
