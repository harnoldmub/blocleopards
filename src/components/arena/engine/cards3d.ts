/**
 * Illustrations 3D des cartes de jeu (/jeux) : vraie cage et vrai panier (modèles de `3D assets/Foot`),
 * ballon aux couleurs RDC qui file en lucarne / dans le cercle, en boucle de 3,4 s.
 * Chargé à la demande quand la carte est visible ; rendu suspendu hors écran ;
 * une seule image fixe si l'utilisateur préfère moins d'animations.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { bake, loadProps, seatRows, RDC } from "./props3d";

const LOOP = 3.4;

function canvasTex(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  paint(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function gradient(stops: [number, string][]) {
  return canvasTex(4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    for (const [k, col] of stops) g.addColorStop(k, col);
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
  });
}

function basketballTexture() {
  return canvasTex(512, 256, (c) => {
    c.fillStyle = "#e0701f";
    c.fillRect(0, 0, 512, 256);
    c.strokeStyle = "#1c1009";
    c.lineWidth = 7;
    for (const x of [128, 384]) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, 256);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(0, 128);
    c.lineTo(512, 128);
    c.stroke();
    for (const x of [0, 256, 512]) {
      c.beginPath();
      c.ellipse(x, 128, 70, 140, 0, 0, Math.PI * 2);
      c.stroke();
    }
  });
}

const ease = (k: number) => k * k * (3 - 2 * k);

interface Scene3D {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(c: number): void;
}

async function footScene(): Promise<Scene3D> {
  const [p, gltf] = await Promise.all([loadProps(), new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync("/game3d/props/goal.glb")]);
  if (!p) throw new Error("props");
  const scene = new THREE.Scene();
  scene.background = gradient([[0, "#081430"], [1, "#16346a"]]);
  scene.add(new THREE.HemisphereLight(0xdbe7ff, 0x1d5a30, 1.3));
  const key = new THREE.DirectionalLight(0xfff4e0, 2.2);
  key.position.set(-3, 6, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  scene.add(key);

  // tribunes au loin : gradins sombres, foule aux couleurs RDC, projecteurs
  const stands = canvasTex(1024, 256, (c) => {
    c.fillStyle = "#0a1630";
    c.fillRect(0, 0, 1024, 256);
    const cols = ["#1466E0", "#F4C400", "#D81E27", "#f8fafc", "#1466E0", "#0b47b0"];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let row = 0; row < 10; row++) {
      const y = 108 + row * 12;
      c.fillStyle = row % 2 ? "#0e1d3d" : "#112449";
      c.fillRect(0, y, 1024, 12);
      for (let x = 0; x < 1024; x += 7) {
        if (rnd() < 0.25) continue;
        c.fillStyle = cols[Math.floor(rnd() * cols.length)];
        c.globalAlpha = 0.12 + rnd() * 0.22;
        c.fillRect(x + rnd() * 2, y + 2, 4, 7);
      }
      c.globalAlpha = 1;
    }
    c.fillStyle = "#0b1226";
    c.fillRect(0, 228, 1024, 28);
    for (const x of [120, 900]) {
      const g = c.createRadialGradient(x, 24, 2, x, 24, 90);
      g.addColorStop(0, "rgba(255,255,235,0.95)");
      g.addColorStop(0.25, "rgba(255,250,220,0.3)");
      g.addColorStop(1, "rgba(255,250,220,0)");
      c.fillStyle = g;
      c.fillRect(x - 90, 0, 180, 120);
    }
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5), new THREE.MeshBasicMaterial({ map: stands }));
  backdrop.position.set(0, 2.4, -7);
  scene.add(backdrop);

  // pelouse tondue en bandes + surface de réparation
  const grass = canvasTex(512, 512, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#23853f" : "#1f7a39";
      c.fillRect(0, i * 64, 512, 64);
    }
    c.strokeStyle = "rgba(255,255,255,0.85)";
    c.lineWidth = 4;
    c.strokeRect(96, -10, 320, 150);
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = 6.2;
  ground.receiveShadow = true;
  scene.add(ground);

  // cage : poteaux blancs + filet ; recentrée, ligne de but en z = 0, ouverture vers la caméra
  const parts = bake(gltf.scene);
  const poles = parts.get("poles")!;
  const net = parts.get("net")!;
  const box = new THREE.Box3();
  for (const g of [poles, net]) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
  }
  const size = box.getSize(new THREE.Vector3());
  const s = 3.2 / size.x;
  const m = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -box.max.z));
  poles.applyMatrix4(m);
  net.applyMatrix4(m);
  const depth = size.z * s;
  const goal = new THREE.Group();
  const poleMesh = new THREE.Mesh(poles, new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.1 }));
  poleMesh.castShadow = true;
  const netMesh = new THREE.Mesh(net, new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.9, side: THREE.DoubleSide }));
  goal.add(poleMesh, netMesh);
  scene.add(goal);
  const height = size.y * s;
  const rest = Float32Array.from(net.attributes.position.array as ArrayLike<number>);
  const pos = net.attributes.position as THREE.BufferAttribute;

  const ball = new THREE.Mesh(p.ball, [
    new THREE.MeshStandardMaterial({ color: RDC.blue, roughness: 0.38 }),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 })
  ]);
  ball.castShadow = true;
  ball.scale.setScalar(1.25);
  scene.add(ball);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  camera.position.set(0.35, 1.05, 5.6);
  camera.lookAt(0, 0.95, 0);

  // Frappe : vraie balistique (gravité + effet latéral), visée lucarne droite, durée de vol 0,42 s.
  const R = 0.14;
  const G = 9.81;
  const P0 = new THREE.Vector3(0.15, R, 2.6);
  const aim = new THREE.Vector3(1.2, height - 0.36, 0);
  const T = 0.42;
  const acc = new THREE.Vector3(-4.5, -G, 0); // l'effet ramène le ballon vers la cage
  const v0 = aim.clone().sub(P0).sub(acc.clone().multiplyScalar(0.5 * T * T)).divideScalar(T);
  // profondeur du filet à hauteur d'impact (le fond est incliné)
  let netZ = -depth * 0.6;
  for (let i = 0; i < rest.length; i += 3) {
    if (Math.abs(rest[i] - aim.x) < 0.2 && Math.abs(rest[i + 1] - aim.y) < 0.2) netZ = Math.max(-depth, Math.min(netZ, rest[i + 2]));
  }
  const KICK = 0.7;
  const DT = 1 / 240;
  /** État du ballon à l'instant c (simulation déterministe depuis la frappe). */
  const sim = (c: number) => {
    const p = P0.clone();
    if (c < KICK) return { p, hit: -1, spin: 0 };
    const v = v0.clone();
    let t = KICK;
    let hit = -1;
    let spin = 0;
    while (t < c) {
      const inNet = hit >= 0;
      v.x += (inNet ? 0 : acc.x) * DT;
      v.y -= G * DT;
      // le filet absorbe : fort freinage dès que le ballon touche le fond
      if (!inNet && p.z - R <= netZ) hit = t;
      if (inNet) {
        v.multiplyScalar(Math.pow(0.02, DT));
        if (p.z < netZ - 0.25) v.z = Math.max(v.z, 0);
      }
      p.addScaledVector(v, DT);
      if (p.y < R) {
        p.y = R;
        v.y = -v.y * 0.45; // rebond amorti sur la pelouse
        v.x *= 0.8;
        v.z *= 0.8;
      }
      spin += (v.length() * DT) / R;
      t += DT;
    }
    return { p, hit: hit >= 0 ? c - hit : -1, spin };
  };
  let bulge = 0;
  return {
    scene,
    camera,
    update(c) {
      const st = sim(c);
      ball.position.copy(st.p);
      ball.rotation.set(-st.spin, st.spin * 0.35, 0);
      const hit = st.hit;
      // déformation du filet autour du point d'impact
      const want = hit >= 0 ? Math.max(0, 1 - hit / 0.9) : 0;
      if (want !== bulge || want > 0) {
        bulge = want;
        const arr = pos.array as Float32Array;
        const amp = 0.38 * Math.sin(Math.min(1, (hit >= 0 ? hit : 0) / 0.08) * Math.PI * 0.5) * bulge;
        for (let i = 0; i < arr.length; i += 3) {
          const dx = rest[i] - aim.x;
          const dy = rest[i + 1] - aim.y;
          const d2 = dx * dx + dy * dy;
          arr[i + 2] = d2 < 1 && amp > 0 ? rest[i + 2] - amp * Math.pow(1 - Math.sqrt(d2), 2) : rest[i + 2];
        }
        pos.needsUpdate = true;
      }
    }
  };
}

async function basketScene(): Promise<Scene3D> {
  const p = await loadProps();
  if (!p) throw new Error("props");
  const scene = new THREE.Scene();
  scene.background = gradient([[0, "#475569"], [0.7, "#a9b8c9"], [1, "#e2e8f0"]]);
  scene.add(new THREE.HemisphereLight(0xeef4ff, 0x2a5a36, 1.4));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
  key.position.set(-4, 8, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 25 });
  scene.add(key);

  // playground de Limete : béton, terrain vert, raquette orange
  const floor = canvasTex(512, 512, (c) => {
    c.fillStyle = "#237a5d";
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = "#e8743b";
    c.beginPath();
    c.ellipse(256, 40, 210, 230, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#f8fafc";
    c.lineWidth = 5;
    c.strokeRect(186, -10, 140, 220);
    c.beginPath();
    c.arc(256, 210, 70, 0, Math.PI);
    c.stroke();
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: floor, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = 6.6;
  ground.receiveShadow = true;
  scene.add(ground);

  // mur graffé derrière le panier, comme dans le jeu
  const wall = canvasTex(1024, 256, (c) => {
    c.fillStyle = "#1f1f23";
    c.fillRect(0, 0, 1024, 256);
    const cols = ["#1466E0", "#F4C400", "#D81E27", "#16a34a", "#f97316", "#38bdf8"];
    c.globalAlpha = 0.75;
    c.lineWidth = 12;
    c.lineCap = "round";
    for (let i = 0; i < 16; i++) {
      c.strokeStyle = cols[i % cols.length];
      c.beginPath();
      const x = (i * 137) % 1024;
      c.arc(x, 150 + (i % 3) * 25, 40 + (i % 4) * 14, Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.fillStyle = "#1466E0";
    c.fillRect(0, 226, 1024, 30);
  });
  const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.6), new THREE.MeshStandardMaterial({ map: wall, roughness: 0.9 }));
  wallMesh.position.set(0, 1.3, -3.2);
  wallMesh.receiveShadow = true;
  scene.add(wallMesh);

  // panneau, poteau, cercle et filet modélisés
  const RIM_Y = 3.05;
  const hoop = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.04), new THREE.MeshStandardMaterial({ color: 0xf0f6ff, roughness: 0.25 }));
  board.position.set(0, 3.42, -0.42);
  board.castShadow = true;
  const red = new THREE.MeshBasicMaterial({ color: RDC.red });
  const sq = new THREE.Group();
  for (const [w, h, x, y] of [[0.59, 0.04, 0, 0.215], [0.59, 0.04, 0, -0.215], [0.04, 0.45, -0.275, 0], [0.04, 0.45, 0.275, 0]]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), red);
    b.position.set(x, y, 0);
    sq.add(b);
  }
  sq.position.set(0, 3.28, -0.395);
  // logo du Bloc sur le panneau, comme dans le jeu
  new THREE.TextureLoader().load("/brand/logo-arena.webp", (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const img = tex.image as HTMLImageElement;
    const h = 0.26;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry((h * img.width) / img.height, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    logo.position.set(0, 3.74, -0.395);
    hoop.add(logo);
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6, metalness: 0.3 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.6, 16), dark);
  pole.position.set(0, 1.8, -1.6);
  pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.1), dark);
  arm.position.set(0, 3.3, -1.05);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.35, metalness: 0.6 });
  const rim = new THREE.Mesh(p.rim, rimMat);
  rim.position.set(0, RIM_Y, 0);
  rim.castShadow = true;
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.2), rimMat);
  brace.position.set(0, RIM_Y - 0.01, -0.3);
  const netPivot = new THREE.Group();
  netPivot.position.set(0, RIM_Y, 0);
  const netMesh = new THREE.Mesh(p.net, new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, side: THREE.DoubleSide }));
  netMesh.castShadow = true;
  netPivot.add(netMesh);
  hoop.add(board, sq, pole, arm, rim, brace, netPivot);
  scene.add(hoop);

  // petit gradin aux couleurs RDC sur le côté gauche
  const pal = [RDC.blue, RDC.yellow, RDC.red];
  const seats: { x: number; y: number; z: number; rotY: number; color: number }[] = [];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) seats.push({ x: -2.7 - r * 0.95, y: r * 0.42, z: 0.6 + i * 0.62, rotY: Math.PI / 2, color: pal[(r + i) % 3] });
  const stand = seatRows(p, seats);
  const step = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
  for (let r = 1; r < 3; r++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.95, r * 0.42, 8 * 0.62 + 0.1), step);
    b.position.set(-2.7 - r * 0.95, (r * 0.42) / 2, 0.6 + 3.5 * 0.62);
    b.receiveShadow = true;
    stand.add(b);
  }
  scene.add(stand);

  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 32, 20), new THREE.MeshStandardMaterial({ map: basketballTexture(), roughness: 0.7 }));
  ball.castShadow = true;
  scene.add(ball);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(1.5, 2.0, 7.6);
  camera.lookAt(-0.5, 2.3, 0);

  // Dribble, ballon remonté, tir en cloche (vraie parabole, sommet ~4 m), filet qui freine, rebonds amortis.
  const G = 9.81;
  const Rb = 0.12;
  const HAND = new THREE.Vector3(0.25, 1.0, 4.2);
  const REL = new THREE.Vector3(0.2, 2.3, 4.15);
  const IN = new THREE.Vector3(0, RIM_Y - 0.02, 0.02);
  const T = 1.05;
  const v0 = IN.clone().sub(REL).divideScalar(T);
  v0.y += 0.5 * G * T;
  const D0 = 0.7; // fin du dribble
  const D1 = 0.92; // lâcher du ballon
  const DT = 1 / 240;
  // dribble : chute libre depuis la main (poussée initiale), rebond, remontée jusqu'à la main
  const hgt = HAND.y - Rb;
  const vPush = 2.2;
  const tDown = (-vPush + Math.sqrt(vPush * vPush + 2 * G * hgt)) / G;
  const vUp = vPush + G * tDown;
  const tUp = (vUp - Math.sqrt(Math.max(0, vUp * vUp - 2 * G * hgt))) / G;
  const per = tDown + tUp;
  return {
    scene,
    camera,
    update(c) {
      let stretch = 0;
      if (c < D0) {
        const u = (c * (2 * per)) / D0 % per; // 2 dribbles
        const y = u < tDown ? HAND.y - vPush * u - 0.5 * G * u * u : Rb + vUp * (u - tDown) - 0.5 * G * (u - tDown) ** 2;
        ball.position.set(HAND.x, Math.max(Rb, y), HAND.z);
        ball.rotation.x = -c * 6;
      } else if (c < D1) {
        // le tireur remonte le ballon au-dessus de la tête
        const k = ease((c - D0) / (D1 - D0));
        ball.position.lerpVectors(HAND, REL, k);
      } else {
        const p = REL.clone();
        const v = v0.clone();
        let t = D1;
        let through = -1;
        while (t < c) {
          v.y -= G * DT;
          const inNet = p.y < RIM_Y && p.y > RIM_Y - 0.45 && Math.hypot(p.x, p.z) < 0.25;
          if (inNet) {
            if (through < 0) through = t;
            // les mailles freinent le ballon et le renvoient vers le bas
            v.y *= Math.pow(0.3, DT);
            v.x *= Math.pow(0.001, DT);
            v.z *= Math.pow(0.001, DT);
          }
          p.addScaledVector(v, DT);
          if (p.y < Rb) {
            p.y = Rb;
            v.y = -v.y * 0.62; // rebond sur le béton
            v.x *= 0.85;
            v.z = v.z * 0.85 + 0.25;
          }
          t += DT;
        }
        ball.position.copy(p);
        ball.rotation.x = -(c - D1) * 9; // rétro-effet du tir
        if (through >= 0) {
          const f = c - through;
          stretch = f < 0.45 ? Math.sin((f / 0.45) * Math.PI) : 0;
        }
      }
      netPivot.scale.set(1 - stretch * 0.08, 1 + stretch * 0.3, 1 - stretch * 0.08);
    }
  };
}

/** Monte l'illustration 3D dans `canvas`. Résout avec une fonction de nettoyage ; rejette si WebGL ou les modèles manquent. */
export async function mountCard(canvas: HTMLCanvasElement, game: "foot" | "basket", reduced: boolean, onFirstFrame: () => void): Promise<() => void> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let s: Scene3D;
  try {
    s = game === "foot" ? await footScene() : await basketScene();
  } catch (e) {
    renderer.dispose();
    throw e;
  }
  let raf = 0;
  let visible = true;
  let first = true;
  const t0 = performance.now();
  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    s.camera.aspect = w / h;
    // carte étroite (téléphone) : on recule un peu pour garder la cage / le panier entiers
    s.camera.fov = w / h < 1.4 ? 42 : 38;
    s.camera.updateProjectionMatrix();
  };
  const frame = () => {
    raf = 0;
    const c = reduced ? 1.2 : ((performance.now() - t0) / 1000) % LOOP;
    s.update(c);
    renderer.render(s.scene, s.camera);
    if (first) {
      first = false;
      onFirstFrame();
    }
    if (!reduced && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (!raf && !reduced && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const ro = new ResizeObserver(() => {
    resize();
    if (reduced) frame();
  });
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    wake();
  });
  io.observe(canvas);
  document.addEventListener("visibilitychange", wake);
  resize();
  frame();
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    document.removeEventListener("visibilitychange", wake);
    s.scene.traverse((o: any) => {
      // les géométries partagées (cache props3d) restent en mémoire pour le jeu
      if (o.geometry && o.geometry.type !== "BufferGeometry") o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        m.map?.dispose();
        m.dispose();
      }
    });
    renderer.dispose();
  };
}
