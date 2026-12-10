// ============================================================
// world.js: "The Codeartist's Daydream"
// Every object is procedural (built from Three.js primitives in code).
// One renderer, one scene, soft clay "matcap" materials (no lights,
// no textures downloaded), instancing for repeated things.
// ============================================================
import * as THREE from 'three';

// ---------- Palette ----------
const C = {
  cream: 0xFFF4E6, peach: 0xFFC9A8, lilac: 0xCDB8F2, mint: 0xBDE8D6, butter: 0xFFE59A,
  coral: 0xFF5A3C, cobalt: 0x2F4BFF, ink: 0x1E1B2E, gold: 0xFFC94A, goldDeep: 0xF2A93B,
  white: 0xFFFDF8, plum: 0x6E5A9E, sky: 0x9FD8F0, rose: 0xFF8FA3,
};
const PASTELS = [C.coral, C.cobalt, C.mint, C.lilac, C.peach, C.butter];

// ---------- Where each stop lives in the world ----------
const STOP_POS = {
  hero: [0, 0, 0],
  about: [10, -30, 0],
  'p-police': [-13, -60, 0],
  'p-climate': [-4.5, -60, -1.5],
  'p-centrella': [4.5, -60, -1.5],
  'p-whoami': [13, -60, 0],
  'p-bloodlink': [21.5, -60, -1.5],
  'p-eyecandy': [30, -60, 0],
  art: [-8, -180, 0],
  involvement: [-12, -134, 0],
  awards: [-3, -137, -1],
  skills: [8, -162, 0],
  certs: [16, -166, -1],
  contact: [0, -194, 0],
};
for (let i = 0; i < 6; i++) STOP_POS['x-' + i] = [16 - i * 6, -88 - i * 6.5, -(i % 2) * 2];

const ROOM_OF = (name) =>
  name === 'hero' ? 'hero' : name === 'about' ? 'about' : name.startsWith('p-') ? 'projects'
    : name.startsWith('x-') ? 'experience' : (name === 'involvement' || name === 'awards') ? 'carnival'
      : (name === 'skills' || name === 'certs') ? 'toybox' : name === 'art' ? 'studio' : 'contact';

// sky keyframes: [progress, top, middle, bottom]
const SKY = [
  [0.00, '#FFD9BE', '#FFF4E6', '#FFE6EE'],
  [0.25, '#DCCBFF', '#FFF2E8', '#FFE3D2'],
  [0.50, '#BFEBDC', '#FFF7EA', '#E6DDFF'],
  [0.78, '#FFE08A', '#FFF3E0', '#D6F0E4'],
  [1.00, '#FF8C6E', '#FFD39A', '#FFB8A8'],
];

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const rand = (a, b) => a + Math.random() * (b - a);

export async function createWorld({ canvas, stopNames, getStopFloat, calm: calmInit, onProgress }) {
  let calm = !!calmInit;
  let mobile = innerWidth < 760;
  const touch = matchMedia('(pointer: coarse)').matches;

  // ---------- Renderer / scene / camera ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const dprCap = () => Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
  renderer.setPixelRatio(dprCap());
  renderer.setSize(innerWidth, innerHeight, false);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(C.cream, 26, 120);
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 700);

  // ---------- Materials: a procedural clay matcap ----------
  const matcap = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#a99db6';
    g.fillRect(0, 0, 256, 256);
    const gr = g.createRadialGradient(96, 80, 6, 128, 128, 128);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.38, '#fbf6f1');
    gr.addColorStop(0.78, '#ddd2dc');
    gr.addColorStop(1, '#a99db6');
    g.fillStyle = gr;
    g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
    // soft warm rim light, bottom right
    const rim = g.createRadialGradient(190, 200, 10, 190, 200, 90);
    rim.addColorStop(0, 'rgba(255,214,190,0.55)');
    rim.addColorStop(1, 'rgba(255,214,190,0)');
    g.fillStyle = rim; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const matCache = new Map();
  function M(color, opts = {}) {
    const key = color + JSON.stringify(opts);
    if (!matCache.has(key)) matCache.set(key, new THREE.MeshMatcapMaterial({ color, matcap, ...opts }));
    return matCache.get(key);
  }
  const basic = (color, opts = {}) => new THREE.MeshBasicMaterial({ color, ...opts });
  const mesh = (geo, mat) => new THREE.Mesh(geo, mat);

  // ---------- Sky ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uBot: { value: new THREE.Color() } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 c = h > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.65, h)) : mix(uMid, uBot, smoothstep(0.0, 0.6, -h));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = mesh(new THREE.SphereGeometry(420, 32, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  const skyKeys = SKY.map(([p, a, b, c]) => [p, new THREE.Color(a), new THREE.Color(b), new THREE.Color(c)]);
  const srcSky = [new THREE.Color('#2A2050'), new THREE.Color('#141022'), new THREE.Color('#0B0916')];

  // ---------- Registries ----------
  const rooms = {};
  function room(name) {
    if (!rooms[name]) { const g = new THREE.Group(); g.userData.center = new THREE.Vector3(); g.userData.n = 0; rooms[name] = g; scene.add(g); }
    return rooms[name];
  }
  function noteCenter(name, p) {
    const g = room(name); const n = g.userData.n++;
    g.userData.center.multiplyScalar(n).add(p).divideScalar(n + 1);
  }
  Object.entries(STOP_POS).forEach(([k, p]) => noteCenter(ROOM_OF(k), v3(p)));

  const floaters = [];
  const updaters = []; // { room, fn(t, dt) }
  const pokeables = [];
  // A floating object: bobs, spins, gets pushed by the cursor, squashes when poked.
  function float(obj, roomName, o = {}) {
    room(roomName).add(obj);
    const f = {
      obj, room: rooms[roomName],
      base: obj.position.clone(),
      amp: o.amp ?? 0.22, speed: o.speed ?? 0.9, phase: o.phase ?? rand(0, 6.28),
      rot: o.rot ?? new THREE.Vector3(0, 0.25, 0),
      push: o.push ?? 1.2,
      orbit: o.orbit || null,
      off: new THREE.Vector3(), vel: new THREE.Vector3(),
      scale0: obj.scale.clone(), sq: 0, sqv: 0,
      onPoke: o.onPoke || null,
    };
    obj.userData.floater = f;
    floaters.push(f);
    if (o.poke !== false) pokeables.push(obj);
    return f;
  }
  const every = (roomName, fn) => updaters.push({ room: () => rooms[roomName], fn });

  // ---------- Geometry helpers ----------
  function extrude(shape, depth = 0.2, bevel = 0.04) {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 16 });
    g.center();
    return g;
  }
  function chevronShape() {
    const s = new THREE.Shape();
    s.moveTo(0.45, 0.55); s.lineTo(-0.35, 0); s.lineTo(0.45, -0.55); s.lineTo(0.45, -0.28); s.lineTo(0.05, 0); s.lineTo(0.45, 0.28); s.closePath();
    return s;
  }
  function slashShape() {
    const s = new THREE.Shape();
    s.moveTo(-0.32, -0.6); s.lineTo(-0.1, -0.6); s.lineTo(0.32, 0.6); s.lineTo(0.1, 0.6); s.closePath();
    return s;
  }
  function starShape(ro = 0.5, ri = 0.22) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 ? ri : ro;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      i ? s.lineTo(x, y) : s.moveTo(x, y);
    }
    s.closePath();
    return s;
  }
  function heartShape() {
    const s = new THREE.Shape();
    s.moveTo(0.5, 0.5);
    s.bezierCurveTo(0.5, 0.5, 0.4, 0, 0, 0);
    s.bezierCurveTo(-0.6, 0, -0.6, 0.7, -0.6, 0.7);
    s.bezierCurveTo(-0.6, 1.1, -0.3, 1.54, 0.5, 1.9);
    s.bezierCurveTo(1.2, 1.54, 1.6, 1.1, 1.6, 0.7);
    s.bezierCurveTo(1.6, 0.7, 1.6, 0, 1.0, 0);
    s.bezierCurveTo(0.7, 0, 0.5, 0.5, 0.5, 0.5);
    return s;
  }
  const geoCache = {};
  const G = (key, make) => (geoCache[key] ||= make());

  function codeGlyph(color = C.cobalt) {
    const g = new THREE.Group();
    const chev = G('chev', () => extrude(chevronShape(), 0.14, 0.03));
    const sl = G('slash', () => extrude(slashShape(), 0.14, 0.03));
    const l = mesh(chev, M(color)); l.position.x = -0.95;
    const s = mesh(sl, M(color));
    const r = mesh(chev, M(color)); r.position.x = 0.95; r.scale.x = -1;
    g.add(l, s, r);
    return g;
  }
  function brace(mirror = false, color = C.cobalt) {
    const pts = [[0.35, 1.1], [0.05, 1.0], [0, 0.6], [0, 0.25], [-0.3, 0], [0, -0.25], [0, -0.6], [0.05, -1.0], [0.35, -1.1]]
      .map(([x, y]) => new THREE.Vector3(mirror ? -x : x, y, 0));
    return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.09, 8, false), M(color));
  }
  function pencil() {
    const g = new THREE.Group();
    const body = mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 6), M(C.butter));
    const tip = mesh(new THREE.ConeGeometry(0.16, 0.4, 6), M(C.peach)); tip.rotation.x = Math.PI; tip.position.y = -0.95;
    const lead = mesh(new THREE.ConeGeometry(0.055, 0.13, 6), M(C.ink)); lead.rotation.x = Math.PI; lead.position.y = -1.12;
    const band = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 12), M(C.lilac)); band.position.y = 0.8;
    const eraser = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 12), M(C.rose)); eraser.position.y = 0.95;
    g.add(body, tip, lead, band, eraser);
    return g;
  }
  function barChart(heights = [0.6, 1.0, 1.5], colors = [C.mint, C.cobalt, C.coral], w = 0.32) {
    const g = new THREE.Group();
    const box = G('bar', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
    const bars = heights.map((h, i) => {
      const b = mesh(box, M(colors[i % colors.length]));
      b.scale.set(w, h, w);
      b.position.x = (i - (heights.length - 1) / 2) * (w + 0.1);
      g.add(b);
      return b;
    });
    const base = mesh(new THREE.BoxGeometry(heights.length * (w + 0.1) + 0.2, 0.08, w + 0.25), M(C.cream));
    base.position.y = -0.04;
    g.add(base);
    g.userData.bars = bars; g.userData.heights = heights;
    return g;
  }
  function coin(r = 0.5, th = 0.12, color = C.gold) {
    const g = new THREE.Group();
    const c = mesh(new THREE.CylinderGeometry(r, r, th, 40), M(color));
    c.rotation.x = Math.PI / 2;
    const rim = mesh(new THREE.TorusGeometry(r, th * 0.32, 8, 48), M(C.goldDeep));
    g.add(c, rim);
    return g;
  }
  function puff(x, y, z, s, list) { list.push([x, y, z, s]); }
  function dropGeometry() {
    const pts = [];
    for (let i = 0; i <= 32; i++) {
      const th = Math.PI - (i / 32) * Math.PI; // bottom -> top
      const y = Math.cos(th);
      const r = Math.sin(th) * Math.pow((1 - Math.cos(th)) / 2, 0.85) * 0.95;
      pts.push(new THREE.Vector2(Math.max(r, 0.0001), y));
    }
    return new THREE.LatheGeometry(pts, 32);
  }
  function gear(r, teeth, color) {
    const g = new THREE.Group();
    const d = mesh(new THREE.CylinderGeometry(r, r, 0.28, 28), M(color)); d.rotation.x = Math.PI / 2;
    const tooth = G('tooth', () => new THREE.BoxGeometry(0.22, 0.26, 0.28));
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const t = mesh(tooth, M(color));
      t.position.set(Math.cos(a) * (r + 0.1), Math.sin(a) * (r + 0.1), 0);
      t.rotation.z = a;
      g.add(t);
    }
    const hub = mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.36, 16), M(C.ink)); hub.rotation.x = Math.PI / 2;
    g.add(d, hub);
    return g;
  }
  function padlock(color = C.gold) {
    const g = new THREE.Group();
    const body = mesh(new THREE.BoxGeometry(1.0, 0.82, 0.45), M(color));
    const shackle = mesh(new THREE.TorusGeometry(0.32, 0.09, 10, 24, Math.PI), M(0x8D88A8)); shackle.position.y = 0.41;
    const hole = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), M(C.ink)); hole.rotation.x = Math.PI / 2; hole.position.set(0, 0.06, 0.235);
    const slot = mesh(new THREE.BoxGeometry(0.07, 0.2, 0.05), M(C.ink)); slot.position.set(0, -0.08, 0.235);
    g.add(body, shackle, hole, slot);
    g.userData.shackle = shackle;
    return g;
  }
  function rosette(color) {
    const g = new THREE.Group();
    const disc = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 24), M(C.butter)); disc.rotation.x = Math.PI / 2;
    const frill = mesh(new THREE.TorusGeometry(0.5, 0.13, 6, 18), M(color));
    const tail = G('tail', () => new THREE.BoxGeometry(0.24, 0.8, 0.04));
    const t1 = mesh(tail, M(color)); t1.position.set(-0.18, -0.75, -0.05); t1.rotation.z = 0.25;
    const t2 = mesh(tail, M(color)); t2.position.set(0.18, -0.75, -0.05); t2.rotation.z = -0.25;
    g.add(disc, frill, t1, t2);
    return g;
  }
  function paperPlaneGeo() {
    const g = new THREE.BufferGeometry();
    const nose = [0, 0, 0.7], lw = [-0.55, 0.05, -0.5], rw = [0.55, 0.05, -0.5], back = [0, 0, -0.5], keel = [0, -0.2, -0.5];
    const tris = [nose, lw, back, nose, back, rw, nose, back, keel];
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
    g.computeVertexNormals();
    return g;
  }
  function island() {
    const g = new THREE.Group();
    const top = mesh(new THREE.CylinderGeometry(2.0, 1.7, 0.55, 9), M(C.mint, { flatShading: true }));
    const soil = mesh(new THREE.ConeGeometry(1.7, 1.9, 9), M(C.peach, { flatShading: true }));
    soil.rotation.x = Math.PI; soil.position.y = -1.22;
    g.add(top, soil);
    return g;
  }
  function plinth(color) {
    const g = new THREE.Group();
    const p = mesh(new THREE.CylinderGeometry(1.5, 1.75, 0.6, 32), M(color));
    const lip = mesh(new THREE.TorusGeometry(1.5, 0.08, 8, 40), M(C.cream)); lip.rotation.x = Math.PI / 2; lip.position.y = 0.3;
    g.add(p, lip);
    return g;
  }

  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const hover = {}; const hoverT = {};
  const hv = (k) => hover[k] || 0;
  let skillGroup = -1;
  let boingNow = 0;
  let sf = 0; // smoothed stop float

  // closeness (0..1) of the camera to a named stop
  const stopIdx = (n) => stopNames.indexOf(n);
  const near = (n) => { const i = stopIdx(n); return i < 0 ? 0 : clamp01(1 - Math.abs(sf - i) * 1.2); };

  // ======================================================================
  // ROOM BUILDERS
  // ======================================================================
  const builders = [];

  // ---------- HERO: the codeartist coin ----------
  builders.push(() => {
    const T = v3(STOP_POS.hero);
    const coinG = new THREE.Group();
    const face = mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.38, 64), M(C.gold)); face.rotation.x = Math.PI / 2;
    const rim = mesh(new THREE.TorusGeometry(2.1, 0.13, 12, 80), M(C.goldDeep));
    const ring1 = mesh(new THREE.TorusGeometry(1.72, 0.05, 8, 64), M(C.goldDeep)); ring1.position.z = 0.2;
    const ring2 = ring1.clone(); ring2.position.z = -0.2;
    const g1 = codeGlyph(C.cobalt); g1.position.z = 0.22;
    const g2 = codeGlyph(C.coral); g2.position.z = -0.22; g2.rotation.y = Math.PI;
    coinG.add(face, rim, ring1, ring2, g1, g2);
    coinG.position.copy(T).add(tmp.set(0, 0.3, 0));
    float(coinG, 'hero', { amp: 0.18, speed: 0.6, rot: new THREE.Vector3(0, 0.32, 0), push: 0.45 });

    // paint drips that turn into pixels on the way down
    const N = mobile ? 16 : 28;
    const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 12, 8), M(C.white), N);
    const pix = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), M(C.white), N);
    const parts = [];
    for (let i = 0; i < N; i++) {
      const x = rand(-1.5, 1.5);
      parts.push({ x, z: rand(-0.3, 0.3), y0: 0.3 - Math.sqrt(4.41 - x * x) * 0.96, ph: Math.random(), sp: rand(0.18, 0.32) });
      const col = new THREE.Color(PASTELS[i % PASTELS.length]);
      drops.setColorAt(i, col); pix.setColorAt(i, col);
    }
    drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pix.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    room('hero').add(drops, pix);
    every('hero', (t) => {
      for (let i = 0; i < N; i++) {
        const p = parts[i];
        const u = (t * p.sp + p.ph) % 1;
        const y = T.y + p.y0 - u * u * 5.2;
        if (u < 0.42) {
          const s = 1 - u * 0.6;
          dummy.position.set(T.x + p.x, y, T.z + p.z); dummy.rotation.set(0, 0, 0);
          dummy.scale.set(s * 0.85, s * (1 + u * 3), s * 0.85); dummy.updateMatrix(); drops.setMatrixAt(i, dummy.matrix);
          dummy.scale.setScalar(0); dummy.updateMatrix(); pix.setMatrixAt(i, dummy.matrix);
        } else {
          const s = 1 - (u - 0.42) / 0.58 * 0.75;
          dummy.position.set(T.x + p.x, y, T.z + p.z); dummy.rotation.set(u * 6, u * 4, 0);
          dummy.scale.setScalar(s); dummy.updateMatrix(); pix.setMatrixAt(i, dummy.matrix);
          dummy.scale.setScalar(0); dummy.updateMatrix(); drops.setMatrixAt(i, dummy.matrix);
        }
      }
      drops.instanceMatrix.needsUpdate = true; pix.instanceMatrix.needsUpdate = true;
    });

    // orbiting studio things
    const center = T.clone().add(tmp.set(0, 0.3, 0));
    const orbiters = [
      [pencil(), 4.1, 0.0, new THREE.Vector3(0.2, 0.1, 0.5)],
      [barChart(), 4.3, 1.3, new THREE.Vector3(0, 0.6, 0)],
      [brace(false, C.coral), 3.9, 2.4, new THREE.Vector3(0, 0.4, 0.1)],
      [brace(true, C.coral), 4.0, 3.5, new THREE.Vector3(0, -0.4, -0.1)],
      [mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), M(C.lilac)), 4.6, 4.5, new THREE.Vector3(0.6, 0.5, 0)],
      [mesh(new THREE.IcosahedronGeometry(0.35, 0), M(C.mint, { flatShading: true })), 3.7, 5.4, new THREE.Vector3(0.5, 0.3, 0.2)],
    ];
    if (mobile) orbiters.splice(4, 2);
    orbiters.forEach(([o, r, ph, rot]) => {
      float(o, 'hero', { amp: 0.15, rot, orbit: { center, r, phase: ph, speed: 0.13, ys: 0.48, zs: 0.65 } });
    });
  });

  // ---------- ABOUT: grad-cap UFO, Dean's list stars, melting coins ----------
  builders.push(() => {
    const T = v3(STOP_POS.about);
    const cap = new THREE.Group();
    const board = mesh(new THREE.BoxGeometry(2.4, 0.14, 2.4), M(C.ink)); board.rotation.y = Math.PI / 4;
    const skull = mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.7, 28), M(C.ink)); skull.position.y = -0.42;
    const btn = mesh(new THREE.SphereGeometry(0.12, 12, 8), M(C.coral)); btn.position.y = 0.1;
    const cord = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), M(C.coral)); cord.position.set(1.15, -0.5, 0);
    const tassel = mesh(new THREE.ConeGeometry(0.14, 0.4, 8), M(C.coral)); tassel.position.set(1.15, -1.2, 0);
    const cordTop = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.15, 6), M(C.coral)); cordTop.rotation.z = Math.PI / 2; cordTop.position.set(0.58, 0.1, 0);
    cap.add(board, skull, btn, cord, tassel, cordTop);
    cap.rotation.x = 0.25;
    cap.position.copy(T).add(tmp.set(-0.6, 1.6, 0));
    float(cap, 'about', { amp: 0.3, speed: 0.5, rot: new THREE.Vector3(0, 0.35, 0), push: 0.9 });

    // four Dean's list stars pop in one by one as you arrive
    const starGeo = extrude(starShape(), 0.16, 0.05);
    const stars = [];
    for (let i = 0; i < 4; i++) {
      const s = mesh(starGeo, M(C.gold));
      s.position.copy(T).add(tmp.set(-2.4 + i * 1.25, -0.6 + Math.sin(i * 1.3) * 0.35, 1.2));
      float(s, 'about', { amp: 0.12, speed: 1.2, rot: new THREE.Vector3(0, 0.9, 0), push: 1.5 });
      stars.push(s);
    }

    // melting coins dripping onto a growing bar chart
    const chart = barChart([0.8, 1.3, 1.9, 2.6], [C.mint, C.lilac, C.cobalt, C.coral], 0.42);
    chart.position.copy(T).add(tmp.set(1.9, -3.6, -0.6));
    float(chart, 'about', { amp: 0.08, speed: 0.6, rot: new THREE.Vector3(0, 0.1, 0), push: 0.6 });
    const coins = [];
    for (let i = 0; i < 3; i++) {
      const c = coin(0.42, 0.12);
      c.rotation.x = -0.25; c.rotation.z = 0.2 * (i - 1);
      c.position.copy(T).add(tmp.set(1.2 + i * 0.75, -1.1 + (i % 2) * 0.5, 0.2));
      const drip = mesh(G('dripsphere', () => new THREE.SphereGeometry(0.1, 10, 8)), M(C.gold));
      drip.position.set(0.12, -0.42, 0.06);
      c.add(drip);
      c.userData.drip = drip;
      float(c, 'about', { amp: 0.15, speed: 0.8, rot: new THREE.Vector3(0, 0.0, 0), push: 1.4 });
      coins.push(c);
    }
    every('about', (t) => {
      const k = near('about');
      stars.forEach((s, i) => { const v = smooth((k * 1.5 - i * 0.18) / 0.4); s.userData.floater.scale0.setScalar(Math.max(0.001, v)); });
      chart.userData.bars.forEach((b, i) => { b.scale.y = 0.06 + chart.userData.heights[i] * smooth(k * 1.3 - i * 0.08); });
      coins.forEach((c, i) => {
        const d = c.userData.drip;
        const m = (Math.sin(t * 1.3 + i * 2) * 0.5 + 0.5);
        d.scale.set(0.9 - m * 0.2, 1 + m * 2.6, 0.9 - m * 0.2);
        d.position.y = -0.42 - m * 0.22;
        c.children[0].scale.y = 1 + m * 0.25; // the coin softens a little
      });
    });
  });

  // ---------- PROJECTS: the gallery ----------
  builders.push(() => {
    // Climate Lease: tiny house on a cloud with weather
    {
      const T = v3(STOP_POS['p-climate']);
      const pl = plinth(C.mint); pl.position.copy(T).add(tmp.set(0, -2.6, 0)); room('projects').add(pl);
      const g = new THREE.Group();
      const cl = [[0, -1.0, 0, 0.75], [0.7, -1.05, 0.1, 0.6], [-0.7, -1.05, 0.05, 0.62], [0.35, -0.8, -0.3, 0.55], [-0.3, -0.85, -0.3, 0.5]];
      cl.forEach(([x, y, z, s]) => { const p = mesh(G('puff', () => new THREE.IcosahedronGeometry(1, 1)), M(C.white, { flatShading: true })); p.position.set(x, y, z); p.scale.setScalar(s); g.add(p); });
      const house = mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), M(C.cream)); house.position.y = -0.1;
      const roof = mesh(new THREE.ConeGeometry(0.95, 0.75, 4), M(C.coral)); roof.position.y = 0.72; roof.rotation.y = Math.PI / 4;
      const door = mesh(new THREE.BoxGeometry(0.28, 0.45, 0.05), M(C.cobalt)); door.position.set(-0.15, -0.32, 0.56);
      const win = mesh(new THREE.BoxGeometry(0.24, 0.24, 0.05), M(C.butter)); win.position.set(0.25, 0.0, 0.56);
      const chim = mesh(new THREE.BoxGeometry(0.16, 0.4, 0.16), M(C.lilac)); chim.position.set(0.3, 0.85, 0.1);
      g.add(house, roof, door, win, chim);
      // weather
      const sun = new THREE.Group();
      sun.add(mesh(new THREE.SphereGeometry(0.38, 20, 14), M(C.gold)));
      for (let i = 0; i < 8; i++) {
        const ray = mesh(G('ray', () => new THREE.BoxGeometry(0.08, 0.26, 0.08)), M(C.gold));
        const a = i / 8 * Math.PI * 2; ray.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0); ray.rotation.z = a - Math.PI / 2;
        sun.add(ray);
      }
      sun.position.set(1.0, 1.9, 0);
      const rc = new THREE.Group();
      [[0, 0, 0, 0.42], [0.45, -0.05, 0, 0.34], [-0.45, -0.05, 0, 0.36]].forEach(([x, y, z, s]) => { const p = mesh(G('puff', () => new THREE.IcosahedronGeometry(1, 1)), M(0xB9AFD6, { flatShading: true })); p.position.set(x, y, z); p.scale.setScalar(s); rc.add(p); });
      rc.position.set(-0.2, 2.1, 0);
      const RN = 18;
      const rain = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 5), M(C.cobalt), RN);
      rain.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const rp = Array.from({ length: RN }, () => ({ x: rand(-0.75, 0.55), z: rand(-0.3, 0.3), ph: Math.random() }));
      g.add(sun, rc, rain);
      g.position.copy(T).add(tmp.set(0, 0.1, 0));
      float(g, 'projects', { amp: 0.18, speed: 0.7, rot: new THREE.Vector3(0, 0.12, 0), push: 0.7 });
      let rainAmt = 0;
      every('projects', (t, dt) => {
        const want = (hv('p-climate') > 0.5 || Math.sin(t * 0.35) < -0.35) ? 1 : 0;
        rainAmt += (want - rainAmt) * Math.min(1, dt * 3);
        sun.scale.setScalar(Math.max(0.001, 1 - rainAmt));
        sun.rotation.z = t * 0.4;
        rc.scale.setScalar(Math.max(0.001, rainAmt));
        for (let i = 0; i < RN; i++) {
          const u = (t * 1.6 + rp[i].ph) % 1;
          dummy.position.set(rp[i].x, 1.85 - u * 2.1, rp[i].z); dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(rainAmt > 0.05 ? rainAmt : 0); dummy.updateMatrix(); rain.setMatrixAt(i, dummy.matrix);
        }
        rain.instanceMatrix.needsUpdate = true;
      });
    }
    // Centrella: a soft beating heart with a pulse ring and a ribbon
    {
      const T = v3(STOP_POS['p-centrella']);
      const pl = plinth(C.lilac); pl.position.copy(T).add(tmp.set(0, -2.6, 0)); room('projects').add(pl);
      const g = new THREE.Group();
      const hg = extrude(heartShape(), 0.55, 0.18); hg.rotateZ(Math.PI); hg.scale(0.85, 0.85, 0.85);
      const heart = mesh(hg, M(C.coral));
      const pts = [];
      for (let i = 0; i < 160; i++) {
        const a = i / 160 * Math.PI * 2;
        const m = a % (Math.PI / 2);
        const spike = 0.45 * Math.exp(-(((m - 0.55) / 0.045) ** 2)) - 0.3 * Math.exp(-(((m - 0.66) / 0.04) ** 2));
        const r = 1.75 + spike;
        pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
      }
      const ring = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 320, 0.035, 6, true), M(C.cobalt));
      const rib = rosette(C.cobalt); rib.scale.setScalar(0.55); rib.position.set(1.55, -1.25, 0.4);
      g.add(heart, ring, rib);
      g.position.copy(T).add(tmp.set(0, 0.2, 0));
      float(g, 'projects', { amp: 0.16, speed: 0.8, rot: new THREE.Vector3(0, 0.0, 0), push: 0.7 });
      let beatT = 0;
      every('projects', (t, dt) => {
        beatT += dt * (1 + hv('p-centrella') * 1.4);
        const b = Math.pow(Math.max(0, Math.sin(beatT * Math.PI * 1.15)), 10);
        heart.scale.setScalar(1 + b * 0.14);
        ring.rotation.z = -beatT * 0.5;
        heart.rotation.y = Math.sin(t * 0.6) * 0.35;
        rib.rotation.z = Math.sin(t * 1.4) * 0.15;
      });
    }
    // WHO AM I?: the flickering doorway
    {
      const T = v3(STOP_POS['p-whoami']);
      const pl = plinth(C.peach); pl.position.copy(T).add(tmp.set(0, -2.6, 0)); room('projects').add(pl);
      const g = new THREE.Group();
      const postGeo = new THREE.BoxGeometry(0.2, 2.7, 0.34);
      const lp = mesh(postGeo, M(C.plum)); lp.position.x = -0.72;
      const rp = mesh(postGeo, M(C.plum)); rp.position.x = 0.72;
      const top = mesh(new THREE.BoxGeometry(1.64, 0.2, 0.34), M(C.plum)); top.position.y = 1.35;
      const voidMat = basic(0x140F22);
      const voidP = mesh(new THREE.PlaneGeometry(1.24, 2.5), voidMat); voidP.position.z = -0.06;
      const eyeMat = basic(C.butter);
      const e1 = mesh(G('eye', () => new THREE.SphereGeometry(0.06, 10, 8)), eyeMat); e1.position.set(-0.17, 0.45, -0.02);
      const e2 = e1.clone(); e2.position.x = 0.17;
      const pivot = new THREE.Group(); pivot.position.set(-0.62, 0, 0.02);
      const panel = mesh(new THREE.BoxGeometry(1.22, 2.48, 0.08), M(C.lilac)); panel.position.x = 0.61;
      const knob = mesh(new THREE.SphereGeometry(0.07, 12, 8), M(C.gold)); knob.position.set(1.05, -0.05, 0.07);
      const panelLine = mesh(new THREE.BoxGeometry(0.8, 0.05, 0.02), M(C.plum)); panelLine.position.set(0.61, 0.5, 0.05);
      pivot.add(panel, knob, panelLine);
      g.add(lp, rp, top, voidP, e1, e2, pivot);
      g.position.copy(T).add(tmp.set(0, 0.0, 0));
      float(g, 'projects', { amp: 0.12, speed: 0.55, rot: new THREE.Vector3(0, 0, 0), push: 0.6 });
      const dark = new THREE.Color(0x140F22), glow = new THREE.Color(0x4B3488);
      let open = 0;
      every('projects', (t, dt) => {
        const h = hv('p-whoami');
        open += (h - open) * Math.min(1, dt * 4);
        const flick = Math.random() < 0.06 ? Math.random() : (Math.sin(t * 13) * 0.5 + 0.5) * 0.25;
        voidMat.color.copy(dark).lerp(glow, 0.25 + flick * 0.6 + open * 0.3);
        pivot.rotation.y = -(0.08 + Math.sin(t * 0.8) * 0.06 + open * 1.2);
        const blink = (t % 3.2) < 0.12 ? 0.1 : 1;
        const es = Math.max(0.001, open) * blink;
        e1.scale.set(es, es, es); e2.scale.set(es, es, es);
        g.rotation.y = Math.sin(t * 0.4) * 0.15;
      });
    }
    // BloodLink: a squishy drop that splits into a linked pair
    {
      const T = v3(STOP_POS['p-bloodlink']);
      const pl = plinth(C.butter); pl.position.copy(T).add(tmp.set(0, -2.6, 0)); room('projects').add(pl);
      const g = new THREE.Group();
      const dg = dropGeometry();
      const a = mesh(dg, M(C.coral, { side: THREE.DoubleSide }));
      const b = mesh(dg, M(C.coral, { side: THREE.DoubleSide }));
      const thread = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), M(C.ink)); thread.rotation.z = Math.PI / 2;
      const beads = [0, 1, 2].map(() => { const s = mesh(G('bead', () => new THREE.SphereGeometry(0.11, 12, 8)), M(C.butter)); g.add(s); return s; });
      g.add(a, b, thread);
      g.position.copy(T).add(tmp.set(0, 0.1, 0));
      float(g, 'projects', { amp: 0.2, speed: 0.75, rot: new THREE.Vector3(0, 0.15, 0), push: 0.7 });
      let split = 0;
      every('projects', (t, dt) => {
        split += (hv('p-bloodlink') - split) * Math.min(1, dt * 3.5);
        const sp = smooth(split);
        const squish = Math.sin(t * 2.2) * 0.05;
        const s = 1.15 - sp * 0.35;
        a.scale.set(s * (1 + squish), s * (1 - squish), s * (1 + squish));
        b.scale.set(Math.max(0.001, sp) * 0.8 * (1 - squish), Math.max(0.001, sp) * 0.8 * (1 + squish), Math.max(0.001, sp) * 0.8);
        a.position.x = -sp * 1.05; b.position.x = sp * 1.05;
        const len = sp * 2.1;
        thread.scale.y = Math.max(0.001, len); thread.position.y = -0.25;
        beads.forEach((bd, i) => { bd.position.set((i - 1) * 0.55 * sp, -0.25, 0); bd.scale.setScalar(Math.max(0.001, sp)); });
      });
    }
    // Police: a shield with a shadow twin (the shadow ledger) and orbiting
    // one-time-code tiles that snap into a signed row on hover
    {
      const T = v3(STOP_POS['p-police']);
      const pl = plinth(C.peach); pl.position.copy(T).add(tmp.set(0, -2.6, 0)); room('projects').add(pl);
      const g = new THREE.Group();
      const sh = new THREE.Shape();
      sh.moveTo(-0.9, 0.85); sh.quadraticCurveTo(0, 1.15, 0.9, 0.85); sh.lineTo(0.85, 0);
      sh.quadraticCurveTo(0.7, -0.75, 0, -1.15); sh.quadraticCurveTo(-0.7, -0.75, -0.85, 0); sh.closePath();
      const shGeo = extrude(sh, 0.25, 0.06);
      const shield = mesh(shGeo, M(C.cobalt));
      const inner = mesh(shGeo, M(C.cream)); inner.scale.set(0.78, 0.78, 0.5); inner.position.z = 0.12;
      const badge = mesh(extrude(starShape(0.38, 0.17), 0.1, 0.03), M(C.gold)); badge.position.set(0, 0.02, 0.24);
      const ghost = mesh(shGeo, new THREE.MeshMatcapMaterial({ color: C.lilac, matcap, transparent: true, opacity: 0.35, depthWrite: false }));
      ghost.position.set(0.45, -0.3, -0.9);
      const tileGeo = new THREE.BoxGeometry(0.3, 0.4, 0.08);
      const tiles = [0, 1, 2, 3, 4, 5].map((i) => { const tl = mesh(tileGeo, M(i % 2 ? C.butter : C.mint)); g.add(tl); return tl; });
      g.add(ghost, shield, inner, badge);
      g.position.copy(T).add(tmp.set(0, 0.2, 0));
      float(g, 'projects', { amp: 0.16, speed: 0.7, rot: new THREE.Vector3(0, 0, 0), push: 0.7 });
      let lock = 0;
      every('projects', (t, dt) => {
        lock += (hv('p-police') - lock) * Math.min(1, dt * 3.5);
        const k = smooth(lock);
        g.rotation.y = Math.sin(t * 0.5) * 0.3 * (1 - k);
        ghost.position.set(0.45 + Math.sin(t * 0.7) * 0.15, -0.3 + Math.cos(t * 0.9) * 0.1, -0.9);
        tiles.forEach((tl, i) => {
          const a = t * 0.8 + i * Math.PI / 3;
          const ox = Math.cos(a) * 1.75, oy = Math.sin(a) * 1.2, oz = Math.sin(a) * 0.5;
          const rx = (i - 2.5) * 0.38, ry = -1.75, rz = 0.3;
          tl.position.set(ox + (rx - ox) * k, oy + (ry - oy) * k, oz + (rz - oz) * k);
          tl.rotation.set(0, (1 - k) * a, (1 - k) * 0.4);
        });
        badge.rotation.y = t * 0.8 * (1 - k);
      });
    }

    // eyecandy: a giant wrapped sweet with an eye that follows the cursor
    {
      const T = v3(STOP_POS['p-eyecandy']);
      const pl = plinth(C.lilac); pl.position.copy(T).add(tmp.set(0, -2.6, 0)); room('projects').add(pl);
      const g = new THREE.Group();
      const body = mesh(new THREE.SphereGeometry(0.8, 32, 20), M(C.rose)); body.scale.set(1.3, 1, 1);
      const stripeGeo = new THREE.TorusGeometry(0.8, 0.07, 8, 40);
      [-0.42, 0, 0.42].forEach((x) => { const st = mesh(stripeGeo, M(C.cream)); st.rotation.y = Math.PI / 2; st.position.x = x; st.scale.setScalar(Math.sqrt(1 - (x / 0.8) ** 2) * 1.01); body.add(st); });
      const wrapGeo = new THREE.ConeGeometry(0.55, 0.75, 12, 1, true);
      const wl = mesh(wrapGeo, M(C.butter, { side: THREE.DoubleSide })); wl.rotation.z = -Math.PI / 2; wl.position.x = -1.45;
      const wr = mesh(wrapGeo, M(C.butter, { side: THREE.DoubleSide })); wr.rotation.z = Math.PI / 2; wr.position.x = 1.45;
      const knotGeo = new THREE.SphereGeometry(0.13, 12, 8);
      const kl = mesh(knotGeo, M(C.coral)); kl.position.x = -1.08;
      const kr = mesh(knotGeo, M(C.coral)); kr.position.x = 1.08;
      const eyeG = new THREE.Group(); eyeG.position.set(0, 0.05, 0.62);
      const white = mesh(new THREE.SphereGeometry(0.42, 24, 16), M(C.white));
      const iris = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24), M(C.cobalt)); iris.rotation.x = Math.PI / 2; iris.position.z = 0.4;
      const pupil = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 20), M(C.ink)); pupil.rotation.x = Math.PI / 2; pupil.position.z = 0.43;
      const glint = mesh(new THREE.SphereGeometry(0.035, 8, 6), basic(0xffffff)); glint.position.set(0.06, 0.06, 0.46);
      eyeG.add(white, iris, pupil, glint);
      g.add(body, wl, wr, kl, kr, eyeG);
      g.position.copy(T).add(tmp.set(0, 0.2, 0));
      float(g, 'projects', { amp: 0.2, speed: 0.85, rot: new THREE.Vector3(0, 0, 0), push: 0.7 });
      let spin = 0;
      every('projects', (t, dt) => {
        const h = hv('p-eyecandy');
        spin += dt * (0.4 + h * 3);
        body.rotation.x = spin;
        wl.rotation.x = Math.sin(t * 6) * 0.15 * (0.3 + h); wr.rotation.x = -wl.rotation.x;
        const flut = 1 + Math.sin(t * 8) * 0.06 * (0.3 + h);
        wl.scale.set(flut, 1, flut); wr.scale.set(flut, 1, flut);
        eyeG.rotation.y += (pointer.x * 0.7 - eyeG.rotation.y) * Math.min(1, dt * 6);
        eyeG.rotation.x += (-pointer.y * 0.5 - eyeG.rotation.x) * Math.min(1, dt * 6);
        const blink = (t % 4.1) < 0.12 || (h > 0.5 && (t % 1.6) < 0.12) ? 0.08 : 1;
        eyeG.scale.y += (blink - eyeG.scale.y) * Math.min(1, dt * 25);
        g.rotation.z = Math.sin(t * 0.7) * 0.12;
      });
    }
  });

  // ---------- EXPERIENCE: stepping-stone islands ----------
  builders.push(() => {
    const tops = [];
    const objs = [
      // x-0 hbd: interlocking workflow gears
      () => {
        const g = new THREE.Group();
        const g1 = gear(0.62, 10, C.cobalt); g1.position.set(-0.45, 0.1, 0);
        const g2 = gear(0.45, 8, C.coral); g2.position.set(0.66, 0.62, 0.05);
        g.add(g1, g2); g.userData.spin = (t) => { g1.rotation.z = t * 0.6; g2.rotation.z = -t * 0.6 * (10 / 8) + 0.2; };
        return g;
      },
      // x-1 lab demonstrator: magnifier over a little chart
      () => {
        const g = new THREE.Group();
        const ring = mesh(new THREE.TorusGeometry(0.6, 0.1, 12, 36), M(C.ink));
        const lens = mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.03, 32), M(C.mint, { transparent: true, opacity: 0.35, depthWrite: false })); lens.rotation.x = Math.PI / 2;
        const handle = mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.9, 10), M(C.butter)); handle.position.set(0.68, -0.68, 0); handle.rotation.z = Math.PI / 4;
        const ch = barChart([0.4, 0.7, 0.5, 0.9], [C.lilac, C.coral, C.mint, C.cobalt], 0.16); ch.position.set(-0.05, -0.35, -0.4);
        g.add(ch, ring, lens, handle);
        g.userData.spin = (t) => { g.rotation.z = Math.sin(t * 0.8) * 0.15; };
        return g;
      },
      // x-2 PS&IT: floating padlock + network packets
      () => {
        const g = new THREE.Group();
        const p = padlock(); g.add(p);
        const pk = [0, 1, 2, 3].map((i) => { const c = mesh(G('pkt', () => new THREE.BoxGeometry(0.16, 0.16, 0.16)), M(i % 2 ? C.mint : C.cobalt)); g.add(c); return c; });
        g.userData.spin = (t) => {
          p.userData.shackle.position.y = 0.41 + Math.max(0, Math.sin(t * 0.9)) * 0.12;
          pk.forEach((c, i) => { const a = t * 1.1 + i * Math.PI / 2; c.position.set(Math.cos(a) * 1.05, Math.sin(a * 2) * 0.2, Math.sin(a) * 0.6); c.rotation.set(a, a, 0); });
        };
        return g;
      },
      // x-3 SQA: a bug in a jar
      () => {
        const g = new THREE.Group();
        const jar = mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.3, 28, 1, true), M(C.mint, { transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
        const lid = mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.16, 28), M(C.coral)); lid.position.y = 0.73;
        const bottom = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 28), M(C.mint, { transparent: true, opacity: 0.4, depthWrite: false })); bottom.position.y = -0.65;
        const bug = new THREE.Group();
        const body = mesh(new THREE.SphereGeometry(0.17, 14, 10), M(C.coral)); body.scale.set(1, 0.7, 1.3);
        const head = mesh(new THREE.SphereGeometry(0.09, 10, 8), M(C.ink)); head.position.z = 0.22;
        const spotGeo = G('spot', () => new THREE.SphereGeometry(0.035, 8, 6));
        [[-0.08, 0.1, 0.0], [0.08, 0.1, -0.08], [0.0, 0.11, 0.1]].forEach(([x, y, z]) => { const s = mesh(spotGeo, M(C.ink)); s.position.set(x, y, z); bug.add(s); });
        for (let i = 0; i < 6; i++) { const l = mesh(G('leg', () => new THREE.CylinderGeometry(0.012, 0.012, 0.2, 4)), M(C.ink)); l.position.set(i % 2 ? 0.17 : -0.17, -0.06, (Math.floor(i / 2) - 1) * 0.12); l.rotation.z = i % 2 ? -0.9 : 0.9; bug.add(l); }
        bug.add(body, head);
        g.add(bottom, bug, lid, jar);
        g.userData.spin = (t) => {
          bug.position.set(Math.cos(t * 1.3) * 0.3, -0.25 + Math.sin(t * 3.1) * 0.15, Math.sin(t * 1.7) * 0.22);
          bug.rotation.y = Math.atan2(Math.cos(t * 1.3) * 1.3, -Math.sin(t * 1.7) * 1.7);
        };
        return g;
      },
      // x-4 NOWPDP: documentary film camera
      () => {
        const g = new THREE.Group();
        const body = mesh(new THREE.BoxGeometry(1.2, 0.75, 0.5), M(C.ink));
        const reelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.12, 20);
        const r1 = mesh(reelGeo, M(C.lilac)); r1.rotation.x = Math.PI / 2; r1.position.set(-0.32, 0.65, 0);
        const r2 = mesh(reelGeo, M(C.peach)); r2.rotation.x = Math.PI / 2; r2.position.set(0.38, 0.62, 0);
        const lens = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.4, 20), M(C.cobalt)); lens.rotation.x = Math.PI / 2; lens.position.set(0.25, -0.02, 0.42);
        const rec = mesh(new THREE.SphereGeometry(0.06, 10, 8), basic(C.coral)); rec.position.set(-0.4, 0.2, 0.26);
        g.add(body, r1, r2, lens, rec);
        g.userData.spin = (t) => { r1.rotation.y = t * 2; r2.rotation.y = t * 2; rec.visible = Math.sin(t * 4) > 0; };
        return g;
      },
      // x-5 Bayaan: paint palette + brush
      () => {
        const g = new THREE.Group();
        const s = new THREE.Shape(); s.absellipse(0, 0, 0.95, 0.7, 0, Math.PI * 2, false, 0);
        const hole = new THREE.Path(); hole.absarc(0.45, -0.22, 0.15, 0, Math.PI * 2, true); s.holes.push(hole);
        const pal = mesh(extrude(s, 0.1, 0.03), M(C.cream)); pal.rotation.x = -1.05;
        g.add(pal);
        const blobs = [[-0.5, 0.15, C.coral], [-0.2, 0.42, C.cobalt], [0.2, 0.42, C.mint], [0.5, 0.18, C.butter], [-0.35, -0.25, C.lilac]];
        blobs.forEach(([x, y, c]) => { const b = mesh(G('blob', () => new THREE.SphereGeometry(0.13, 12, 8)), M(c)); b.scale.y = 0.5; b.position.set(x, y * Math.cos(1.05) + 0.07, -y * Math.sin(1.05) + 0.07); g.add(b); });
        const brushG = new THREE.Group();
        const stick = mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.3, 8), M(C.butter));
        const ferrule = mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.18, 8), M(0xC9C3D9)); ferrule.position.y = -0.72;
        const tip = mesh(new THREE.ConeGeometry(0.08, 0.28, 8), M(C.coral)); tip.rotation.x = Math.PI; tip.position.y = -0.94;
        brushG.add(stick, ferrule, tip); brushG.position.set(0.55, 0.75, 0.2); brushG.rotation.z = 0.6;
        g.add(brushG);
        g.userData.spin = (t) => { brushG.rotation.z = 0.6 + Math.sin(t * 2) * 0.25; };
        return g;
      },
    ];
    for (let i = 0; i < 6; i++) {
      const T = v3(STOP_POS['x-' + i]);
      const isl = island(); isl.position.copy(T).add(tmp.set(0, -1.75, 0));
      float(isl, 'experience', { amp: 0.12, speed: 0.5, rot: new THREE.Vector3(0, 0.04, 0), push: 0.25 });
      tops.push(T.clone().add(tmp.set(0, -1.45, 0)));
      const o = objs[i]();
      o.position.copy(T).add(tmp.set(0, 0.0, 0));
      const f = float(o, 'experience', { amp: 0.22, speed: 0.9, rot: new THREE.Vector3(0, 0.18, 0), push: 1.0 });
      if (o.userData.spin) every('experience', (t) => o.userData.spin(t));
      f.rot.y = i === 3 ? 0.1 : 0.18;
    }
    // dotted path between islands (the timeline thread)
    const curve = new THREE.CatmullRomCurve3(tops);
    const BN = mobile ? 50 : 80;
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), M(C.white), BN);
    for (let i = 0; i < BN; i++) {
      curve.getPointAt(i / (BN - 1), tmp2);
      tmp2.y += Math.sin(i * 0.7) * 0.05;
      dummy.position.copy(tmp2); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(i % 4 === 0 ? 1.5 : 1); dummy.updateMatrix();
      beads.setMatrixAt(i, dummy.matrix);
      beads.setColorAt(i, new THREE.Color(i % 4 === 0 ? C.coral : C.butter));
    }
    room('experience').add(beads);
  });

  // ---------- CARNIVAL: megaphone, shark fin, trophy, ribbons ----------
  builders.push(() => {
    const T = v3(STOP_POS.involvement);
    // megaphone (PR & Marketing)
    const mg = new THREE.Group();
    const horn = mesh(new THREE.ConeGeometry(0.75, 1.8, 28, 1, true), M(C.coral, { side: THREE.DoubleSide })); horn.rotation.z = Math.PI / 2;
    const mouth = mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 32), M(C.butter)); mouth.rotation.y = Math.PI / 2; mouth.position.x = 0.9;
    const piece = mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.35, 12), M(C.cream)); piece.rotation.z = Math.PI / 2; piece.position.x = -1.05;
    const handle = mesh(new THREE.BoxGeometry(0.18, 0.6, 0.18), M(C.ink)); handle.position.set(-0.3, -0.45, 0);
    mg.add(horn, mouth, piece, handle);
    const waves = [0, 1, 2].map((i) => {
      const w = mesh(new THREE.TorusGeometry(0.9 + i * 0.35, 0.05, 6, 24, Math.PI * 0.55), new THREE.MeshMatcapMaterial({ color: C.cobalt, matcap, transparent: true, depthWrite: false }));
      w.rotation.z = -Math.PI * 0.275; w.position.x = 0.9;
      mg.add(w); return w;
    });
    mg.rotation.z = 0.25;
    mg.position.copy(T).add(tmp.set(-1.0, 1.0, 0));
    float(mg, 'carnival', { amp: 0.2, speed: 0.8, rot: new THREE.Vector3(0, 0, 0), push: 0.9 });
    // Baby Shark: a fin circling a puddle
    const pud = mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.12, 40), M(C.sky));
    pud.position.copy(T).add(tmp.set(1.0, -1.9, 0.6));
    room('carnival').add(pud);
    const finS = new THREE.Shape(); finS.moveTo(-0.6, 0); finS.quadraticCurveTo(-0.05, 0.55, 0.35, 1.3); finS.quadraticCurveTo(0.3, 0.55, 0.62, 0); finS.lineTo(-0.6, 0);
    const fin = mesh(extrude(finS, 0.12, 0.05), M(0x7F93E8));
    room('carnival').add(fin);
    const ripple = mesh(new THREE.TorusGeometry(0.5, 0.03, 6, 24), M(C.white)); ripple.rotation.x = Math.PI / 2;
    room('carnival').add(ripple);
    every('carnival', (t) => {
      waves.forEach((w, i) => { const u = (t * 0.8 + i / 3) % 1; w.scale.setScalar(0.6 + u * 0.7); w.material.opacity = 1 - u; });
      const a = t * 0.9;
      fin.position.set(pud.position.x + Math.cos(a) * 1.25, pud.position.y + 0.55 + Math.sin(t * 3) * 0.04, pud.position.z + Math.sin(a) * 1.25);
      fin.rotation.y = -a;
      ripple.position.set(fin.position.x, pud.position.y + 0.07, fin.position.z);
      ripple.scale.setScalar(1 + Math.sin(t * 4) * 0.15);
    });

    // awards: bouncy trophy + two ribbons + Dean's list stars
    const A = v3(STOP_POS.awards);
    const trophy = new THREE.Group();
    const prof = [[0.0, 0.0], [0.55, 0.0], [0.55, 0.15], [0.18, 0.3], [0.13, 0.8], [0.3, 0.95], [0.7, 1.3], [0.86, 1.9], [0.78, 1.93], [0.62, 1.38], [0.001, 1.22]].map(([x, y]) => new THREE.Vector2(x, y));
    const cup = mesh(new THREE.LatheGeometry(prof, 40), M(C.gold, { side: THREE.DoubleSide }));
    const hGeo = new THREE.TorusGeometry(0.36, 0.08, 10, 20, Math.PI);
    const h1 = mesh(hGeo, M(C.goldDeep)); h1.position.set(0.82, 1.45, 0); h1.rotation.z = -Math.PI / 2;
    const h2 = mesh(hGeo, M(C.goldDeep)); h2.position.set(-0.82, 1.45, 0); h2.rotation.z = Math.PI / 2;
    const base = mesh(new THREE.BoxGeometry(1.3, 0.35, 1.0), M(C.ink)); base.position.y = -0.175;
    const plaque = mesh(new THREE.BoxGeometry(0.7, 0.16, 0.02), M(C.butter)); plaque.position.set(0, -0.17, 0.51);
    const st = mesh(extrude(starShape(0.28, 0.12), 0.08, 0.02), M(C.cream)); st.position.set(0, 1.4, 0.72);
    trophy.add(cup, h1, h2, base, plaque, st);
    trophy.position.copy(A).add(tmp.set(0, -1.0, 0));
    const tf = float(trophy, 'carnival', { amp: 0.14, speed: 0.9, rot: new THREE.Vector3(0, 0.3, 0), push: 0.5, onPoke: () => { boingNow = 1; } });
    const rb1 = rosette(C.coral); rb1.position.copy(A).add(tmp.set(-2.2, 0.9, 0.3));
    const rb2 = rosette(C.cobalt); rb2.position.copy(A).add(tmp.set(2.2, 0.6, 0.3));
    float(rb1, 'carnival', { amp: 0.2, speed: 1.0, rot: new THREE.Vector3(0, 0.4, 0.05), push: 1.4 });
    float(rb2, 'carnival', { amp: 0.2, speed: 1.1, rot: new THREE.Vector3(0, -0.4, 0.05), push: 1.4 });
    const sg = extrude(starShape(0.22, 0.1), 0.08, 0.02);
    for (let i = 0; i < 4; i++) {
      const s = mesh(sg, M(C.butter));
      s.position.copy(A);
      float(s, 'carnival', { amp: 0.1, rot: new THREE.Vector3(0, 1.2, 0), push: 1.8, orbit: { center: A.clone().add(tmp.set(0, 0.2, 0)), r: 2.4, phase: i * Math.PI / 2, speed: 0.35, ys: 0.35, zs: 0.8 } });
    }
    // bounce: a springy hop + squash
    let hopY = 0, hopV = 0;
    every('carnival', (t, dt) => {
      if (boingNow) { hopV = 9; tf.sqv += 9; boingNow = 0; }
      hopV -= 30 * dt; hopY += hopV * dt;
      if (hopY < 0) { if (hopV < -2) tf.sqv += -hopV * 0.9; hopY = 0; hopV = Math.abs(hopV) > 2 ? -hopV * 0.45 : 0; }
      tf.extraY = hopY;
    });
  });

  // ---------- TOYBOX: skill planets + certificate paper planes ----------
  builders.push(() => {
    const T = v3(STOP_POS.skills);
    const counts = [7, 2, 7, 6, 4, 6, 3];
    const pcol = [C.cobalt, C.mint, C.lilac, C.coral, C.ink, C.butter, C.peach];
    const planets = [];
    counts.forEach((n, i) => {
      const a = Math.PI / 2 + i * (Math.PI * 2 / 7);
      const p = mesh(G('planet', () => new THREE.SphereGeometry(0.42, 24, 16)), M(pcol[i]));
      p.position.copy(T).add(tmp.set(Math.cos(a) * 3.2, Math.sin(a) * 2.2, Math.sin(a * 2) * 0.6));
      const f = float(p, 'toybox', { amp: 0.15, speed: 0.7 + i * 0.05, rot: new THREE.Vector3(0, 0.3, 0), push: 1.2 });
      planets.push(f);
    });
    // Saturn-ish ring on the analytics planet, padlock moon for cybersecurity
    const sat = mesh(new THREE.TorusGeometry(0.66, 0.04, 6, 40), M(C.coral)); sat.rotation.x = 1.2;
    planets[5].obj.add(sat);
    const lock = padlock(); lock.scale.setScalar(0.42); lock.position.set(0.75, 0.45, 0.2);
    planets[4].obj.add(lock);
    const total = counts.reduce((a, b) => a + b, 0);
    const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), M(C.white), total);
    blocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const bl = [];
    counts.forEach((n, gi) => { for (let k = 0; k < n; k++) { bl.push({ g: gi, k, n, tilt: rand(-0.6, 0.6) }); blocks.setColorAt(bl.length - 1, new THREE.Color(PASTELS[(gi + k) % PASTELS.length])); } });
    room('toybox').add(blocks);
    const focus = new Array(7).fill(0);
    every('toybox', (t, dt) => {
      for (let i = 0; i < 7; i++) {
        focus[i] += ((skillGroup === i ? 1 : 0) - focus[i]) * Math.min(1, dt * 5);
        planets[i].scale0.setScalar(1 + focus[i] * 0.35 - (skillGroup >= 0 && skillGroup !== i ? 0.15 : 0));
      }
      bl.forEach((b, idx) => {
        const P = planets[b.g].obj.position;
        const fc = focus[b.g];
        const r = 0.9 - fc * 0.2;
        const a = t * (0.6 + fc * 1.6) + (b.k / b.n) * Math.PI * 2;
        dummy.position.set(P.x + Math.cos(a) * r, P.y + Math.sin(a) * r * b.tilt, P.z + Math.sin(a) * r);
        dummy.rotation.set(a, a * 0.7, 0);
        dummy.scale.setScalar(1 + fc * 0.4);
        dummy.updateMatrix(); blocks.setMatrixAt(idx, dummy.matrix);
      });
      blocks.instanceMatrix.needsUpdate = true;
    });

    // certifications: four paper planes on looping flight paths
    const CT = v3(STOP_POS.certs);
    const pg = paperPlaneGeo();
    const planeCols = [C.white, C.butter, C.mint, C.lilac];
    const planes = planeCols.map((c) => { const p = mesh(pg, M(c, { side: THREE.DoubleSide })); p.scale.setScalar(1.1); room('toybox').add(p); return p; });
    const pathAt = (k, tt, out) => out.set(
      CT.x + Math.sin(tt * 0.5 + k * 1.6) * 3.0,
      CT.y + Math.sin(tt * 0.9 + k * 1.7) * 0.9 + (k - 1.5) * 0.7,
      CT.z + Math.cos(tt * 0.5 + k * 1.6) * 2.0);
    every('toybox', (t) => {
      planes.forEach((p, k) => {
        pathAt(k, t, p.position);
        pathAt(k, t + 0.05, tmp2);
        p.lookAt(tmp2);
        p.rotateZ(Math.sin(t * 0.9 + k) * 0.4);
      });
    });
  });

  // ---------- STUDIO: floating picture frames + a brush ----------
  builders.push(() => {
    const T = v3(STOP_POS.art);
    const frame = (w, h, wood, canvasCols) => {
      const g = new THREE.Group();
      const bar = (bw, bh) => mesh(new THREE.BoxGeometry(bw, bh, 0.16), M(wood));
      const t = 0.16;
      const top = bar(w + t * 2, t); top.position.y = h / 2 + t / 2;
      const bot = bar(w + t * 2, t); bot.position.y = -h / 2 - t / 2;
      const lf = bar(t, h); lf.position.x = -w / 2 - t / 2;
      const rt = bar(t, h); rt.position.x = w / 2 + t / 2;
      g.add(top, bot, lf, rt);
      // a few soft colour fields as the "painting"
      canvasCols.forEach(([c, x, y, sw, sh], i) => {
        const b = mesh(new THREE.PlaneGeometry(w * sw, h * sh), M(c)); b.position.set(w * x, h * y, -0.02 + i * 0.004); g.add(b);
      });
      return g;
    };
    const f1 = frame(1.5, 2.1, C.gold, [[0x5B7BC4, 0, 0, 1, 1], [0x2A3A6B, 0, -0.3, 1, 0.4], [C.butter, -0.2, -0.25, 0.12, 0.2], [C.butter, 0.15, -0.2, 0.12, 0.25], [0x9FB6E8, 0.1, 0.25, 0.25, 0.5]]);
    f1.position.copy(T).add(tmp.set(-1.4, 0.6, 0)); f1.rotation.z = 0.08;
    const f2 = frame(1.7, 1.4, C.cream, [[0x9DB36A, 0, 0, 1, 1], [0xF4F1E8, 0, -0.3, 1, 0.4], [C.butter, 0.05, -0.22, 0.4, 0.2], [0xF7D84A, -0.3, 0.25, 0.25, 0.3]]);
    f2.position.copy(T).add(tmp.set(1.4, 1.1, -0.6)); f2.rotation.z = -0.1;
    const f3 = frame(1.2, 1.5, C.ink, [[0xE6E3E0, 0, 0, 1, 1], [0x6C6A6E, 0.1, 0.1, 0.3, 0.55], [0xB0ADB1, -0.25, -0.2, 0.35, 0.3]]);
    f3.position.copy(T).add(tmp.set(0.6, -1.4, 0.5)); f3.rotation.z = 0.12;
    float(f1, 'studio', { amp: 0.2, speed: 0.6, rot: new THREE.Vector3(0, 0.12, 0), push: 0.8 });
    float(f2, 'studio', { amp: 0.25, speed: 0.75, rot: new THREE.Vector3(0, -0.1, 0), push: 0.8 });
    float(f3, 'studio', { amp: 0.18, speed: 0.9, rot: new THREE.Vector3(0, 0.15, 0), push: 0.8 });
    // brush
    const br = new THREE.Group();
    const stick = mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.6, 8), M(C.coral));
    const ferrule = mesh(new THREE.CylinderGeometry(0.085, 0.08, 0.2, 8), M(0xC9C3D9)); ferrule.position.y = -0.88;
    const tip = mesh(new THREE.ConeGeometry(0.09, 0.32, 8), M(C.cobalt)); tip.rotation.x = Math.PI; tip.position.y = -1.13;
    br.add(stick, ferrule, tip); br.rotation.z = 0.7;
    br.position.copy(T).add(tmp.set(2.6, -0.6, 0.8));
    float(br, 'studio', { amp: 0.3, speed: 1.1, rot: new THREE.Vector3(0, 0, 0.0), push: 1.4 });
    every('studio', (t) => { br.rotation.z = 0.7 + Math.sin(t * 1.6) * 0.3; });
  });

  // ---------- CONTACT: sunset mailbox ----------
  builders.push(() => {
    const T = v3(STOP_POS.contact);
    const env = new THREE.Group();
    const back = mesh(new THREE.BoxGeometry(3.0, 1.9, 0.14), M(C.cream));
    const letter = mesh(new THREE.BoxGeometry(2.6, 1.6, 0.04), M(C.white)); letter.position.z = 0.02;
    const lines = [0, 1, 2].map((i) => { const l = mesh(G('line', () => new THREE.BoxGeometry(1.6, 0.07, 0.02)), M(i === 0 ? C.coral : C.lilac)); l.position.set(-0.3 + (i ? 0 : -0.2), 0.45 - i * 0.22, 0.03); letter.add(l); return l; });
    const front = new THREE.Shape(); front.moveTo(-1.5, -0.95); front.lineTo(1.5, -0.95); front.lineTo(1.5, 0.95); front.lineTo(0, -0.05); front.lineTo(-1.5, 0.95); front.closePath();
    const pocket = mesh(new THREE.ShapeGeometry(front), M(C.peach, { side: THREE.DoubleSide })); pocket.position.z = 0.1;
    const flapPivot = new THREE.Group(); flapPivot.position.set(0, 0.95, 0.1);
    const fs = new THREE.Shape(); fs.moveTo(-1.5, 0); fs.lineTo(1.5, 0); fs.lineTo(0, -1.1); fs.closePath();
    const flap = mesh(new THREE.ShapeGeometry(fs), M(C.coral, { side: THREE.DoubleSide }));
    const hg = extrude(heartShape(), 0.15, 0.05); hg.rotateZ(Math.PI); hg.scale(0.2, 0.2, 0.2);
    const seal = mesh(hg, M(C.butter)); seal.position.set(0, -0.85, 0.03);
    flapPivot.add(flap, seal);
    env.add(back, letter, pocket, flapPivot);
    env.position.copy(T).add(tmp.set(0, 0.3, 0));
    float(env, 'contact', { amp: 0.2, speed: 0.6, rot: new THREE.Vector3(0, 0, 0), push: 0.5 });
    // the sun setting behind everything
    const sunMat = basic(0xFFB067, { fog: false });
    const sun = mesh(new THREE.SphereGeometry(22, 32, 16), sunMat);
    sun.position.copy(T).add(tmp.set(8, -10, -150));
    room('contact').add(sun);
    // a paper plane taking off from the envelope
    const pp = mesh(paperPlaneGeo(), M(C.white, { side: THREE.DoubleSide }));
    room('contact').add(pp);
    every('contact', (t) => {
      const k = near('contact');
      flapPivot.rotation.x = -Math.PI * 0.92 * smooth(k * 1.4 - 0.2);
      letter.position.y = smooth(k * 1.6 - 0.6) * 0.95;
      env.rotation.y = Math.sin(t * 0.5) * 0.2;
      const u = (t * 0.12) % 1;
      pp.position.set(T.x + 1.4 + u * 6, T.y + 1.4 + Math.sin(u * Math.PI) * 2.2 + u * 1.5, T.z + 0.5 - u * 4);
      tmp2.set(T.x + 1.4 + (u + 0.01) * 6, T.y + 1.4 + Math.sin((u + 0.01) * Math.PI) * 2.2 + (u + 0.01) * 1.5, T.z + 0.5 - (u + 0.01) * 4);
      pp.lookAt(tmp2);
      pp.scale.setScalar(Math.sin(u * Math.PI) * 1.2 + 0.001);
    });
  });

  // ---------- SHARED SCENERY: clouds + floating pixels ----------
  builders.push(() => {
    const list = [];
    const cluster = (x, y, z, s) => {
      const n = 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) puff(x + rand(-1.3, 1.3) * s, y + rand(-0.3, 0.4) * s, z + rand(-0.6, 0.6) * s, s * rand(0.55, 1.0), list);
    };
    // background cloud field
    const BG = mobile ? 26 : 48;
    for (let i = 0; i < BG; i++) cluster(rand(-48, 48), rand(-205, 12), rand(-70, -22), rand(2.2, 5));
    // a soft cloud bed under the hero and around each stop
    cluster(-5, -6, -4, 2.4); cluster(5, -6.5, -6, 2.6); cluster(0, -7, -10, 3);
    Object.values(STOP_POS).forEach((p, i) => { if (i % 2 === 0) cluster(p[0] + rand(-6, 6), p[1] - rand(5, 8), p[2] - rand(6, 12), rand(1.5, 2.4)); });
    // clouds the camera drifts through between rooms (kept off to the side)
    const names = stopNames.filter((n) => STOP_POS[n]);
    for (let i = 0; i < names.length - 1; i++) {
      const a = STOP_POS[names[i]], b = STOP_POS[names[i + 1]];
      if (Math.abs(a[1] - b[1]) < 12) continue;
      cluster((a[0] + b[0]) / 2 - 7, (a[1] + b[1]) / 2, 6, 1.4);
      if (!mobile) cluster((a[0] + b[0]) / 2 + 3, (a[1] + b[1]) / 2 - 3, 2, 1.6);
    }
    const clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), M(C.white, { flatShading: true }), list.length);
    list.forEach(([x, y, z, s], i) => {
      dummy.position.set(x, y, z); dummy.rotation.set(rand(0, 3), rand(0, 3), 0); dummy.scale.set(s, s * 0.8, s); dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
    });
    clouds.frustumCulled = false; // spans the whole world
    scene.add(clouds);

    const PN = mobile ? 50 : 110;
    const pix = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), M(C.white), PN);
    pix.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pix.frustumCulled = false;
    const pp = Array.from({ length: PN }, (_, i) => {
      const p = STOP_POS[stopNames[i % stopNames.length]] || [0, 0, 0];
      pix.setColorAt(i, new THREE.Color(PASTELS[i % PASTELS.length]));
      return { x: p[0] + rand(-16, 16), y: p[1] + rand(-12, 10), z: rand(-18, -3), s: rand(0.4, 1.2), ph: rand(0, 6.28), r: rand(0.2, 0.8) };
    });
    scene.add(pix);
    updaters.push({
      room: () => null, fn: (t) => {
        for (let i = 0; i < PN; i++) {
          const q = pp[i];
          dummy.position.set(q.x, q.y + Math.sin(t * 0.6 + q.ph) * 0.4, q.z);
          dummy.rotation.set(t * q.r + q.ph, t * q.r * 0.7, 0); dummy.scale.setScalar(q.s); dummy.updateMatrix();
          pix.setMatrixAt(i, dummy.matrix);
        }
        pix.instanceMatrix.needsUpdate = true;
      },
    });
  });

  // ======================================================================
  // BUILD (in small chunks so the loader can breathe)
  // ======================================================================
  for (let i = 0; i < builders.length; i++) {
    builders[i]();
    onProgress?.((i + 1) / (builders.length + 1));
    await new Promise((r) => setTimeout(r, 0));
  }

  // ---------- Camera framing ----------
  const stopVecs = stopNames.map((n) => v3(STOP_POS[n] || [0, 0, 0]));
  function frameFor(i, pos, look) {
    const t = stopVecs[Math.max(0, Math.min(stopVecs.length - 1, i))];
    if (mobile) { pos.set(t.x, t.y - 2.0, t.z + 16.5); look.set(t.x, t.y - 2.6, t.z); }
    else { pos.set(t.x - 4.2, t.y + 1.0, t.z + 13); look.set(t.x - 4.2, t.y + 0.2, t.z); }
  }
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const goalPos = new THREE.Vector3(), goalLook = new THREE.Vector3();
  const aPos = new THREE.Vector3(), aLook = new THREE.Vector3(), bPos = new THREE.Vector3(), bLook = new THREE.Vector3();
  function goalAt(f) {
    const i = Math.floor(f), k = smooth(f - i);
    frameFor(i, aPos, aLook); frameFor(i + 1, bPos, bLook);
    goalPos.copy(aPos).lerp(bPos, k); goalLook.copy(aLook).lerp(bLook, k);
  }
  sf = getStopFloat();
  goalAt(sf); camPos.copy(goalPos); camLook.copy(goalLook);
  camera.position.copy(camPos); camera.lookAt(camLook);

  // ---------- Pointer ----------
  const pointer = new THREE.Vector2(0, 0);
  let pointerOn = false;
  const ray = new THREE.Raycaster();
  const overUi = (el) => !!(el && el.closest && el.closest('.panel, a, button, .topbar, input, textarea'));
  addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    pointerOn = !overUi(e.target) || e.pointerType === 'mouse';
  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointerOn = false; });
  function pick() {
    ray.setFromCamera(pointer, camera);
    const vis = pokeables.filter((o) => o.parent && o.parent.visible);
    const hits = ray.intersectObjects(vis, true);
    if (!hits.length) return null;
    let o = hits[0].object;
    while (o && !o.userData.floater) o = o.parent;
    return o ? o.userData.floater : null;
  }
  let hoverCheck = 0;
  addEventListener('click', (e) => {
    if (overUi(e.target)) return;
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const f = pick();
    if (f) poke(f);
  });
  function poke(f) {
    f.sqv += 7;
    f.vel.y += 4;
    f.onPoke?.();
  }

  // ---------- Source mode (easter egg) ----------
  let source = false;
  const wire = new THREE.MeshBasicMaterial({ color: 0x7CF2C8, wireframe: true, fog: true });
  const wireDim = new THREE.MeshBasicMaterial({ color: 0x4E63FF, wireframe: true, fog: true });
  function setSource(on) {
    source = on;
    scene.traverse((o) => {
      if (!o.isMesh || o === sky) return;
      if (on) { o.userData.mat ??= o.material; o.material = o.isInstancedMesh ? wireDim : wire; }
      else if (o.userData.mat) { o.material = o.userData.mat; }
    });
  }

  // ---------- Calm mode crossfade ----------
  let shown = Math.round(sf);
  let fadeUntil = 0, pendingSnap = false;

  // ---------- Loop ----------
  const clock = new THREE.Clock();
  let t = 0;
  const right = new THREE.Vector3(), up = new THREE.Vector3();
  const skyTop = new THREE.Color(), skyMid = new THREE.Color(), skyBot = new THREE.Color();

  function updateSky(p) {
    if (source) { skyMat.uniforms.uTop.value.copy(srcSky[0]); skyMat.uniforms.uMid.value.copy(srcSky[1]); skyMat.uniforms.uBot.value.copy(srcSky[2]); scene.fog.color.copy(srcSky[1]); return; }
    let i = 0;
    while (i < skyKeys.length - 2 && p > skyKeys[i + 1][0]) i++;
    const [p0, t0, m0, b0] = skyKeys[i], [p1, t1, m1, b1] = skyKeys[i + 1];
    const k = smooth((p - p0) / (p1 - p0));
    skyTop.copy(t0).lerp(t1, k); skyMid.copy(m0).lerp(m1, k); skyBot.copy(b0).lerp(b1, k);
    skyMat.uniforms.uTop.value.copy(skyTop); skyMat.uniforms.uMid.value.copy(skyMid); skyMat.uniforms.uBot.value.copy(skyBot);
    scene.fog.color.copy(skyMid);
  }

  function frame() {
    const dt = Math.min(clock.getDelta(), 1 / 30);
    const ms = performance.now();
    if (!calm) t += dt;
    const target = getStopFloat();
    const nearStop = Math.round(target);

    // camera
    if (calm) {
      if (nearStop !== shown && !pendingSnap) { pendingSnap = true; fadeUntil = ms + 280; canvas.classList.add('is-fading'); }
      if (pendingSnap && ms >= fadeUntil) {
        shown = nearStop; sf = shown; pendingSnap = false;
        goalAt(sf); camPos.copy(goalPos); camLook.copy(goalLook);
        requestAnimationFrame(() => canvas.classList.remove('is-fading'));
      }
    } else {
      sf += (target - sf) * (1 - Math.exp(-dt * 3.4));
      shown = nearStop;
      goalAt(sf);
      if (!mobile) { goalPos.x += pointer.x * 0.5; goalPos.y += pointer.y * 0.3; }
      const k = 1 - Math.exp(-dt * 4);
      camPos.lerp(goalPos, k); camLook.lerp(goalLook, k);
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    camera.updateMatrixWorld();
    sky.position.copy(camPos);
    updateSky(sf / Math.max(1, stopNames.length - 1));

    // hover smoothing (touch: the exhibit in view wakes up on its own)
    const inView = stopNames[nearStop];
    for (const k of Object.keys(STOP_POS)) {
      const want = (hoverT[k] ? 1 : 0) || (touch && k === inView && Math.abs(target - nearStop) < 0.25 ? 1 : 0);
      hover[k] = (hover[k] || 0) + (want - (hover[k] || 0)) * Math.min(1, dt * 5);
    }

    // room visibility (only nearby rooms are drawn and animated)
    for (const g of Object.values(rooms)) g.visible = g.userData.center.distanceTo(camLook) < 70;

    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    const aspect = camera.aspect;
    const motion = calm ? 0 : 1;

    for (const f of floaters) {
      if (!f.room.visible) continue;
      if (f.orbit) {
        const o = f.orbit, a = o.phase + t * o.speed;
        f.base.set(o.center.x + Math.cos(a) * o.r, o.center.y + Math.sin(a) * o.r * o.ys, o.center.z + Math.sin(a) * o.r * o.zs);
      }
      // cursor repulsion (screen space -> world push)
      let fx = 0, fy = 0;
      if (!calm && pointerOn && f.push > 0) {
        tmp.copy(f.base).project(camera);
        const dx = (tmp.x - pointer.x) * aspect, dy = tmp.y - pointer.y;
        const d = Math.hypot(dx, dy);
        const R = 0.38;
        if (d < R && tmp.z < 1) { const s = (1 - d / R) * f.push * 1.6 / Math.max(d, 0.05); fx = dx * s; fy = dy * s; }
      }
      tmp2.copy(right).multiplyScalar(fx).addScaledVector(up, fy);
      f.vel.addScaledVector(tmp2.sub(f.off), 28 * dt);
      f.vel.multiplyScalar(Math.exp(-dt * 6));
      f.off.addScaledVector(f.vel, dt);
      // squash & stretch spring
      f.sqv += (-f.sq * 140 - f.sqv * 9) * dt;
      f.sq += f.sqv * dt;
      const sq = Math.max(-0.35, Math.min(0.35, f.sq * 0.06 + Math.min(f.vel.length() * 0.025, 0.12)));
      const bob = Math.sin(t * f.speed + f.phase) * f.amp * motion;
      f.obj.position.set(f.base.x + f.off.x, f.base.y + bob + f.off.y + (f.extraY || 0), f.base.z + f.off.z);
      f.obj.rotation.x += f.rot.x * dt * motion;
      f.obj.rotation.y += f.rot.y * dt * motion;
      f.obj.rotation.z += f.rot.z * dt * motion;
      f.obj.scale.set(f.scale0.x * (1 + sq * 0.5), f.scale0.y * (1 - sq), f.scale0.z * (1 + sq * 0.5));
    }
    for (const u of updaters) {
      const r = u.room();
      if (r && !r.visible) continue;
      u.fn(t, calm ? 0 : dt);
    }

    // hover cursor hint over pokeable things
    if (!calm && !touch && ++hoverCheck % 6 === 0) {
      const f = pointerOn ? pick() : null;
      document.body.style.cursor = f ? 'pointer' : '';
    }

    renderer.render(scene, camera);
  }

  // first paint, then animate; pause when the tab is hidden
  renderer.compile(scene, camera);
  onProgress?.(1);
  let running = false;
  const start = () => { if (!running) { running = true; clock.getDelta(); renderer.setAnimationLoop(frame); } };
  const stop = () => { running = false; renderer.setAnimationLoop(null); };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();

  return {
    setHover(name, on) { hoverT[name] = on; },
    setGroup(i) { skillGroup = i; },
    boing() { boingNow = 1; },
    setCalm(v) { calm = v; if (!v) canvas.classList.remove('is-fading'); },
    setSource,
    resize() {
      mobile = innerWidth < 760;
      renderer.setPixelRatio(dprCap());
      renderer.setSize(innerWidth, innerHeight, false);
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    },
  };
}
