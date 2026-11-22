/**
 * Objets 3D des jeux (sources : `3D assets/Foot`, convertis en GLB Meshopt, ~90 Ko au total).
 * Ballon de foot cousu, cercle + filet de basket, siège de tribune.
 * Chargés une seule fois, à la demande ; en cas d'échec, les objets procéduraux restent en place.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const BASE = "/game3d/props/";

export interface Props {
  /** Ballon de foot, rayon 0.11 ; groupe 0 = panneaux colorés, groupe 1 = panneaux blancs. */
  ball: THREE.BufferGeometry;
  /** Cercle (rayon extérieur 0.236) centré sur l'origine, et son filet qui pend en dessous. */
  rim: THREE.BufferGeometry;
  net: THREE.BufferGeometry;
  /** Siège de tribune : pieds au sol (y = 0), tourné vers +z, hauteur 0.9 m. */
  chair: THREE.BufferGeometry;
  frame: THREE.BufferGeometry;
}

/** Géométries d'un GLB regroupées par nom de matériau, en flottants, transformations appliquées. */
export function bake(root: THREE.Object3D): Map<string, THREE.BufferGeometry> {
  root.updateMatrixWorld(true);
  const parts = new Map<string, THREE.BufferGeometry[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const src = m.geometry;
    const g = new THREE.BufferGeometry();
    for (const name of ["position", "normal"] as const) {
      const a = src.getAttribute(name);
      if (!a) continue;
      // attributs quantifiés (Int16 normalisés) : on repasse en Float32 avant de transformer
      const out = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) {
        out[i * 3] = a.getX(i);
        out[i * 3 + 1] = a.getY(i);
        out[i * 3 + 2] = a.getZ(i);
      }
      g.setAttribute(name, new THREE.BufferAttribute(out, 3));
    }
    if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
    g.applyMatrix4(m.matrixWorld);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const key = (Array.isArray(m.material) ? m.material[0] : m.material).name || "m";
    parts.set(key, [...(parts.get(key) || []), g]);
  });
  const res = new Map<string, THREE.BufferGeometry>();
  for (const [k, list] of parts) res.set(k, list.length === 1 ? list[0] : mergeGeometries(list)!);
  return res;
}

function transform(geos: THREE.BufferGeometry[], m: THREE.Matrix4) {
  for (const g of geos) {
    g.applyMatrix4(m);
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
}

async function build(): Promise<Props> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [b, h, s] = await Promise.all(["ball", "hoop", "seat"].map((n) => loader.loadAsync(`${BASE}${n}.glb`)));

  const bp = bake(b.scene);
  const ball = mergeGeometries([bp.get("secondary")!, bp.get("primary")!], true)!;
  ball.computeBoundingBox();
  const bb = ball.boundingBox!;
  const bc = bb.getCenter(new THREE.Vector3());
  const bs = 0.11 / (Math.max(...bb.getSize(new THREE.Vector3()).toArray()) / 2);
  transform([ball], new THREE.Matrix4().makeScale(bs, bs, bs).multiply(new THREE.Matrix4().makeTranslation(-bc.x, -bc.y, -bc.z)));

  const hp = bake(h.scene);
  const rim = hp.get("rim")!;
  const net = hp.get("net")!;
  rim.computeBoundingBox();
  const rb = rim.boundingBox!;
  const rc = rb.getCenter(new THREE.Vector3());
  const rs = 0.236 / ((rb.max.x - rb.min.x) / 2);
  transform([rim, net], new THREE.Matrix4().makeScale(rs, rs, rs).multiply(new THREE.Matrix4().makeTranslation(-rc.x, -rc.y, -rc.z)));

  const sp = bake(s.scene);
  const chair = sp.get("chair")!;
  const frame = sp.get("frame")!;
  const sb = new THREE.Box3().setFromObject(s.scene);
  const sc = sb.getCenter(new THREE.Vector3());
  const ss = 0.9 / (sb.max.y - sb.min.y);
  transform([chair, frame], new THREE.Matrix4().makeScale(ss, ss, ss).multiply(new THREE.Matrix4().makeTranslation(-sc.x, -sb.min.y, -sc.z)));

  return { ball, rim, net, chair, frame };
}

let cache: Promise<Props | null> | null = null;

export function loadProps(): Promise<Props | null> {
  if (!cache) {
    cache = build().catch((e) => {
      console.warn("[arène] objets 3D indisponibles", e);
      return null;
    });
  }
  return cache;
}

/** Couleurs RDC : bleu ciel, jaune, rouge. */
export const RDC = { blue: 0x1466e0, yellow: 0xf4c400, red: 0xd81e27 };

/**
 * Rangées de sièges instanciés (2 appels de rendu en tout).
 * `rows` : pour chaque rangée, positions (x, z) des sièges, hauteur du gradin et orientation (rad).
 */
export function seatRows(p: Props, seats: { x: number; y: number; z: number; rotY: number; color: number }[]): THREE.Group {
  const g = new THREE.Group();
  const chairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.05 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.5, metalness: 0.4 });
  const chairs = new THREE.InstancedMesh(p.chair, chairMat, seats.length);
  const frames = new THREE.InstancedMesh(p.frame, frameMat, seats.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  const one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  seats.forEach((s, i) => {
    m.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromAxisAngle(up, s.rotY), one);
    chairs.setMatrixAt(i, m);
    frames.setMatrixAt(i, m);
    chairs.setColorAt(i, c.setHex(s.color));
  });
  chairs.instanceMatrix.needsUpdate = true;
  frames.instanceMatrix.needsUpdate = true;
  if (chairs.instanceColor) chairs.instanceColor.needsUpdate = true;
  chairs.computeBoundingSphere();
  frames.computeBoundingSphere();
  g.add(chairs, frames);
  return g;
}
