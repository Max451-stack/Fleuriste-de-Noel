// Îlot de mousse en diorama : dessus bombé et bosselé, tranche de terre visible, brins d'herbe au bord,
// quelques cailloux et pétales tombés, ombre floue dessous.

import * as THREE from 'three';
import { materiauIlot, materiauHerbe, materiauPeint, materiauPetale, materiauOmbreSol } from './materiaux.js';
import { geometriePetale } from './dahlia.js';

// Profil (rayon relatif, hauteur) du centre du dessus jusqu'au centre du dessous.
const PROFIL = [
  [0.0, 0.035], [0.12, 0.035], [0.25, 0.033], [0.38, 0.03], [0.5, 0.026], [0.62, 0.021], [0.74, 0.015],
  [0.85, 0.008], [0.93, -0.002], [0.98, -0.018], [1.0, -0.045], [0.995, -0.09], [0.985, -0.17],
  [0.97, -0.27], [0.955, -0.37], [0.935, -0.45], [0.9, -0.5], [0.7, -0.52], [0.35, -0.53], [0.0, -0.535],
];
const PROFONDEUR = 0.5;

export function construireIlot(r, rng, decor, couleursPetales) {
  const groupe = new THREE.Group();
  const R = 1.0;
  const A = 112;

  // Contour irrégulier (somme de sinus à phases aléatoires) et bosses de la mousse.
  const ph = Array.from({ length: 8 }, () => rng() * Math.PI * 2);
  const contour = (a) => 1 + 0.03 * Math.sin(3 * a + ph[0]) + 0.018 * Math.sin(5 * a + ph[1]) + 0.01 * Math.sin(11 * a + ph[2]);
  const bosses = (x, z) =>
    0.008 * Math.sin(x * 9 + ph[3]) * Math.sin(z * 8 + ph[4]) + 0.005 * Math.sin(x * 21 + z * 17 + ph[5]) + 0.003 * Math.sin(x * 43 - z * 37 + ph[6]);

  const pos = [];
  for (let i = 0; i < PROFIL.length; i++) {
    const [pr, py] = PROFIL[i];
    for (let j = 0; j < A; j++) {
      const a = (j / A) * Math.PI * 2;
      const rr = pr * R * contour(a) * (i > 9 ? 1 + 0.012 * Math.sin(a * 17 + i * 1.7 + ph[7]) : 1);
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      const y = py + (i <= 8 ? bosses(x, z) * (1 - pr * 0.6) : 0);
      pos.push(x, y, z);
    }
  }
  const idx = [];
  for (let i = 0; i < PROFIL.length - 1; i++) {
    for (let j = 0; j < A; j++) {
      const a = i * A + j;
      const b = i * A + ((j + 1) % A);
      const c = (i + 1) * A + j;
      const d = (i + 1) * A + ((j + 1) % A);
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const ilot = new THREE.Mesh(geo, materiauIlot(decor, R, PROFONDEUR));
  groupe.add(ilot);
  let triangles = idx.length / 3;

  const hauteurDessus = (x, z) => {
    const rr = Math.hypot(x, z);
    let k = 0;
    while (k < 8 && PROFIL[k + 1][0] < rr) k++;
    const [r0, y0] = PROFIL[k];
    const [r1, y1] = PROFIL[k + 1];
    const t = THREE.MathUtils.clamp((rr - r0) / (r1 - r0), 0, 1);
    return y0 + (y1 - y0) * t + bosses(x, z) * (1 - rr * 0.6);
  };

  // Brins d'herbe : surtout sur le bord, quelques touffes sur le dessus.
  if (r.herbe) {
    const n = Math.round(300 * r.densiteHerbe);
    const lame = new THREE.BufferGeometry();
    const lp = [];
    const luv = [];
    const seg = 3;
    for (let s = 0; s <= seg; s++) {
      const h = s / seg;
      const w = 0.011 * (1 - h);
      lp.push(-w, h, 0, w, h, 0);
      luv.push(0, h, 1, h);
    }
    const li = [];
    for (let s = 0; s < seg; s++) {
      const a = s * 2;
      li.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    lame.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    lame.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
    lame.setIndex(li);
    const herbe = new THREE.InstancedMesh(lame, materiauHerbe(decor.herbe, decor.mousseClaire), n);
    herbe.frustumCulled = false;
    const attr = new Float32Array(n * 4);
    const M = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let k = 0; k < n; k++) {
      const a = rng() * Math.PI * 2;
      const bord = rng() < 0.78;
      const rr = bord ? rng.entre(0.86, 0.97) : Math.sqrt(rng()) * 0.8;
      const x = Math.cos(a) * rr * contour(a);
      const z = Math.sin(a) * rr * contour(a);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + (bord ? 0 : rng() * Math.PI * 2));
      M.compose(new THREE.Vector3(x, hauteurDessus(x, z) - 0.004, z), q, new THREE.Vector3(1, 1, 1));
      herbe.setMatrixAt(k, M);
      attr.set([bord ? rng.entre(0.05, 0.12) : rng.entre(0.03, 0.07), rng.entre(-0.35, 0.35) + (bord ? 0.25 : 0), rng(), rng()], k * 4);
    }
    lame.setAttribute('aHerbe', new THREE.InstancedBufferAttribute(attr, 4));
    groupe.add(herbe);
    triangles += n * seg * 2;
  }

  // Cailloux.
  const geoC = new THREE.IcosahedronGeometry(1, 1);
  for (let k = 0; k < 4; k++) {
    const a = rng() * Math.PI * 2;
    const rr = rng.entre(0.45, 0.8);
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    const s = rng.entre(0.025, 0.05);
    const teinte = rng.choix([decor.caillou, decor.fondMilieu, '#B8A48A']);
    const c = new THREE.Mesh(geoC, materiauPeint(teinte, teinte, 2, true));
    c.scale.set(s * rng.entre(1, 1.4), s * 0.6, s);
    c.rotation.y = rng() * Math.PI;
    c.position.set(x, hauteurDessus(x, z) + s * 0.25, z);
    groupe.add(c);
    triangles += 80;
  }

  // Pétales tombés sur la mousse.
  const nP = 6;
  const geoP = geometriePetale(4, 4);
  const matP = materiauPetale({ uSol0: { value: 1 } });
  const tombes = new THREE.InstancedMesh(geoP, matP, nP);
  tombes.frustumCulled = false;
  const fP = new Float32Array(nP * 4);
  const cP = new Float32Array(nP * 3);
  const dP = new Float32Array(nP * 4);
  const M = new THREE.Matrix4();
  for (let k = 0; k < nP; k++) {
    const a = rng.entre(-0.5, 2.2); // plutôt devant et sur les côtés
    const rr = rng.entre(0.3, 0.75);
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    const az = rng() * Math.PI * 2;
    const axe = new THREE.Vector3(Math.cos(az), 0.08, Math.sin(az)).normalize();
    const creux = new THREE.Vector3(0, 1, 0);
    const y = axe.clone().normalize();
    const zz = creux.clone().sub(y.clone().multiplyScalar(creux.dot(y))).normalize();
    M.makeBasis(new THREE.Vector3().crossVectors(y, zz), y, zz);
    M.setPosition(x, hauteurDessus(x, z) + 0.004, z);
    tombes.setMatrixAt(k, M);
    const t = rng.entre(0.05, 0.08);
    fP.set([t * 1.4, t * 0.75, rng.entre(0.6, 1.2), 0.2], k * 4);
    const col = couleursPetales[k % couleursPetales.length];
    cP.set([col.r, col.g, col.b], k * 3);
    dP.set([1, rng(), 0.5, 0], k * 4);
  }
  geoP.setAttribute('aForme', new THREE.InstancedBufferAttribute(fP, 4));
  geoP.setAttribute('aCouleur', new THREE.InstancedBufferAttribute(cP, 3));
  geoP.setAttribute('aDivers', new THREE.InstancedBufferAttribute(dP, 4));
  groupe.add(tombes);
  triangles += nP * 32;

  // Ombre floue sous l'îlot.
  const ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materiauOmbreSol());
  ombre.rotation.x = -Math.PI / 2;
  ombre.scale.set(R * 3.0, R * 2.6, 1);
  ombre.position.set(0.12, -0.56, 0.08);
  ombre.renderOrder = -1;
  groupe.add(ombre);

  groupe.userData = { hauteurDessus, triangles, materiauxPetales: [matP], ombre };
  return groupe;
}
