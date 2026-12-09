/* نفق — 3D tunnel prototype.
   Three.js from the local vendor file (no CDN at runtime).
   One control: move the pointer to steer. Speed climbs on its own. */

import * as THREE from './vendor/three.module.min.js';

const canvas = document.getElementById('scene');
const ui = {
  hud: document.getElementById('hud'),
  score: document.getElementById('score'),
  best: document.getElementById('best'),
  start: document.getElementById('start'),
  end: document.getElementById('end'),
  endScore: document.getElementById('endScore'),
  endLine: document.getElementById('endLine'),
  record: document.getElementById('record'),
  play: document.getElementById('play'),
  again: document.getElementById('again'),
  flash: document.getElementById('flash'),
};

// ---------- world constants ----------
const R = 3.2;                      // tunnel radius
const RING_COUNT = 90;              // recycled rings
const RING_SPACING = 1.7;
const SHIP_R = 0.42;                // how much room the ship takes
const STEER_LIMIT = R - 0.9;        // how far from the centre you can steer
const START_SPEED = 22;
const MAX_SPEED = 130;
const SPEED_RAMP = 0.055;           // units/s gained per unit flown
const OB_COUNT = 10;
const KEY_BEST = 'nafaq.best';

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070f);
scene.fog = new THREE.FogExp2(0x05070f, 0.0075);

const camera = new THREE.PerspectiveCamera(76, 1, 0.1, 420);
scene.add(camera);

// ---------- tunnel rings ----------
const RING_R = R - 0.55;
const ringPoints = [];
for (let i = 0; i < 40; i++) {
  const a = (i / 40) * Math.PI * 2;
  ringPoints.push(new THREE.Vector3(Math.cos(a) * RING_R, Math.sin(a) * RING_R, 0));
}
const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPoints);
const ringMatBright = new THREE.LineBasicMaterial({
  color: 0xd8f4ff, transparent: true, opacity: 1.0, blending: THREE.AdditiveBlending,
});
const ringMatDim = new THREE.LineBasicMaterial({
  color: 0x3d7dff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending,
});

const rings = [];
for (let i = 0; i < RING_COUNT; i++) {
  const ring = new THREE.LineLoop(ringGeo, i % 3 === 0 ? ringMatBright : ringMatDim);
  ring.position.z = -i * RING_SPACING;
  scene.add(ring);
  rings.push(ring);
}


// ---------- tunnel wall (bright grid, seen from inside) ----------
const TUNNEL_LEN = 170;
function makeGridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#040a1a'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#1b4a86'; g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, 253, 253);
  g.strokeStyle = '#5aa8f0'; g.lineWidth = 14;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(256, 0); g.moveTo(0, 0); g.lineTo(0, 256); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 14);
  return tex;
}
const wallTex = makeGridTexture();
const wall = new THREE.Mesh(
  new THREE.CylinderGeometry(R, R, TUNNEL_LEN, 40, 1, true),
  new THREE.MeshBasicMaterial({ map: wallTex, side: THREE.BackSide })
);
wall.rotation.x = Math.PI / 2;
wall.position.z = -TUNNEL_LEN / 2 + 6;
scene.add(wall);

// ---------- rails running the length of the tunnel ----------
const railPts = [];
for (let i = 0; i < 24; i++) {
  const a = (i / 24) * Math.PI * 2;
  const x = Math.cos(a) * RING_R;
  const y = Math.sin(a) * RING_R;
  railPts.push(new THREE.Vector3(x, y, 6), new THREE.Vector3(x, y, -TUNNEL_LEN));
}
const rails = new THREE.LineSegments(
  new THREE.BufferGeometry().setFromPoints(railPts),
  new THREE.LineBasicMaterial({ color: 0x2a55c0, transparent: true, opacity: 0.35 })
);
scene.add(rails);

// ---------- obstacles ----------
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const boxMat = new THREE.MeshBasicMaterial({ color: 0xc41256 });
const boxEdgeGeo = new THREE.EdgesGeometry(boxGeo);
const boxEdgeMat = new THREE.LineBasicMaterial({ color: 0xffa8d0, transparent: true, opacity: 1.0 });
const obstacles = [];

function placeObstacle(o, z) {
  const size = 1.0 + Math.random() * 0.6;
  o.mesh.scale.set(size, size, size);
  o.half = size / 2;
  const angle = Math.random() * Math.PI * 2;
  const radius = 0.4 + Math.random() * (R - 1.6);
  o.mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
  o.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
  o.prevZ = z;
}

for (let i = 0; i < OB_COUNT; i++) {
  const mesh = new THREE.Mesh(boxGeo, boxMat);
  mesh.add(new THREE.LineSegments(boxEdgeGeo, boxEdgeMat));
  mesh.visible = false;                           // hidden behind the title screen
  scene.add(mesh);
  const o = { mesh, half: 1, prevZ: 0 };
  placeObstacle(o, -16 - i * 16 - Math.random() * 8);
  obstacles.push(o);
}

// ---------- dust streaking past ----------
const P_COUNT = 520;
const pPos = new Float32Array(P_COUNT * 3);
for (let i = 0; i < P_COUNT; i++) {
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * (R - 0.3);
  pPos[i * 3] = Math.cos(a) * r;
  pPos[i * 3 + 1] = Math.sin(a) * r;
  pPos[i * 3 + 2] = 6 - Math.random() * TUNNEL_LEN;
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const dust = new THREE.Points(pGeo, new THREE.PointsMaterial({
  color: 0x9fd8ff, size: 0.07, transparent: true, opacity: 0.5,
  blending: THREE.AdditiveBlending, depthWrite: false,
}));
scene.add(dust);

// ---------- state ----------
let state = 'menu';
let distance = 0;
let speed = START_SPEED;
let camX = 0, camY = 0, prevX = 0;
let targetX = 0, targetY = 0;
let best = Number(localStorage.getItem(KEY_BEST) || 0) || 0;
let elapsed = 0;

const meters = () => Math.floor(distance / 2);
ui.best.textContent = best;

// ---------- input ----------
function aim(clientX, clientY) {
  const nx = (clientX / window.innerWidth) * 2 - 1;
  const ny = (clientY / window.innerHeight) * 2 - 1;
  targetX = Math.max(-STEER_LIMIT, Math.min(STEER_LIMIT, nx * STEER_LIMIT * 1.15));
  targetY = Math.max(-STEER_LIMIT, Math.min(STEER_LIMIT, -ny * STEER_LIMIT * 1.15));
}
window.addEventListener('pointermove', (e) => aim(e.clientX, e.clientY), { passive: true });
window.addEventListener('pointerdown', (e) => aim(e.clientX, e.clientY), { passive: true });
window.addEventListener('keydown', (e) => {
  const step = 1.1;
  if (e.key === 'ArrowLeft') targetX -= step;
  if (e.key === 'ArrowRight') targetX += step;
  if (e.key === 'ArrowUp') targetY += step;
  if (e.key === 'ArrowDown') targetY -= step;
  targetX = Math.max(-STEER_LIMIT, Math.min(STEER_LIMIT, targetX));
  targetY = Math.max(-STEER_LIMIT, Math.min(STEER_LIMIT, targetY));
});

ui.play.addEventListener('click', startRun);
ui.again.addEventListener('click', startRun);

// ---------- run lifecycle ----------
function startRun() {
  state = 'playing';
  distance = 0;
  speed = START_SPEED;
  camX = camY = prevX = 0;
  targetX = targetY = 0;
  elapsed = 0;
  for (let i = 0; i < OB_COUNT; i++) {
    placeObstacle(obstacles[i], -16 - i * 16 - Math.random() * 8);
    obstacles[i].mesh.visible = true;
  }
  ui.start.hidden = true;
  ui.end.hidden = true;
  ui.hud.hidden = false;
  ui.flash.style.opacity = 0;
}

function crash() {
  state = 'over';
  const m = meters();
  const isRecord = m > best;
  if (isRecord) {
    best = m;
    localStorage.setItem(KEY_BEST, String(best));
    ui.best.textContent = best;
  }
  ui.flash.style.opacity = 0.5;
  setTimeout(() => { ui.flash.style.opacity = 0; }, 120);
  ui.endScore.textContent = m + 'م';
  ui.endLine.textContent = isRecord ? '' : 'أحسن: ' + best + 'م';
  ui.record.hidden = !isRecord;
  ui.hud.hidden = true;
  ui.end.hidden = false;
}

// ---------- layout ----------
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = aspect;
  camera.fov = aspect < 0.8 ? 100 : 75;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);


// ---------- optional autopilot (?demo=1), used to record the demo video ----------
const demo = new URLSearchParams(location.search).has('demo');
const CAND = [];
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * Math.PI * 2;
  CAND.push([Math.cos(a) * STEER_LIMIT, Math.sin(a) * STEER_LIMIT]);
}
CAND.push([0, 0]);

function autoSteer() {
  let bestScore = -1e9, bx = 0, by = 0;
  for (const c of CAND) {
    let room = 1e9;
    for (const o of obstacles) {
      const z = o.mesh.position.z;
      if (z > -1 || z < -34) continue;
      const d = Math.hypot(o.mesh.position.x - c[0], o.mesh.position.y - c[1]) - o.half;
      if (d < room) room = d;
    }
    room -= 0.12 * Math.hypot(c[0] - camX, c[1] - camY);
    if (room > bestScore) { bestScore = room; bx = c[0]; by = c[1]; }
  }
  targetX = bx;
  targetY = by;
}

// ---------- frame ----------
const clock = new THREE.Clock();

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  if (state === 'playing') {
    speed = Math.min(MAX_SPEED, START_SPEED + distance * SPEED_RAMP);
    distance += speed * dt;
  } else if (state === 'menu') {
    speed = 14;                                   // idle drift behind the title
  } else {
    speed *= 0.86;                                // coast down after a crash
  }

  // steering
  if (demo && state === 'playing') autoSteer();
  const k = 1 - Math.exp(-dt * 9);
  camX += (targetX - camX) * k;
  camY += (targetY - camY) * k;
  const radius = Math.hypot(camX, camY);
  if (radius > STEER_LIMIT) {                     // soft wall, no death
    camX = (camX / radius) * STEER_LIMIT;
    camY = (camY / radius) * STEER_LIMIT;
  }
  const vx = (camX - prevX) / Math.max(dt, 0.001);
  prevX = camX;
  camera.position.set(camX, camY, 0);
  camera.rotation.z = THREE.MathUtils.clamp(-vx * 0.02, -0.22, 0.22);
  camera.fov = (camera.aspect < 0.8 ? 100 : 75) + speed * 0.05;
  camera.updateProjectionMatrix();

  // tunnel motion
  const dz = speed * dt;
  for (const ring of rings) {
    ring.position.z += dz;
    if (ring.position.z > 8) ring.position.z -= RING_COUNT * RING_SPACING;
    const breathe = 1 + Math.sin(elapsed * 1.4 + ring.position.z * 0.05) * 0.02;
    ring.scale.setScalar(breathe);
  }

  // obstacles
  for (const o of obstacles) {
    const z = o.mesh.position.z + dz;
    o.mesh.position.z = z;
    if (state === 'playing' && o.prevZ < 0 && z >= 0) {
      if (Math.abs(o.mesh.position.x - camX) < o.half + SHIP_R &&
          Math.abs(o.mesh.position.y - camY) < o.half + SHIP_R) {
        crash();
      }
    }
    o.prevZ = z;
    if (z > 10) {
      placeObstacle(o, z - 160 - Math.random() * 10);
    }
  }

  // dust
  const p = pGeo.attributes.position;
  for (let i = 0; i < P_COUNT; i++) {
    let z = p.getZ(i) + dz * 1.6;
    if (z > -1.2) z -= TUNNEL_LEN;
    p.setZ(i, z);
  }
  p.needsUpdate = true;
  dust.material.size = 0.07 + speed * 0.0008;

  if (state === 'playing') ui.score.textContent = meters();

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

resize();
requestAnimationFrame(frame);
