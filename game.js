import * as THREE from './vendor/three.module.js';

// ---------------------------------------------------------------- constants + state
const WORLD_SIZE = 120, HALF = WORLD_SIZE / 2;
const EYE_HEIGHT = 1.62, WALK_SPEED = 4.4, ROOM = 'FOREST';
let state = 'menu'; // menu | connecting | play | down
let ws = null, myId = null, playerName = '';
const players = new Map(); // id -> remote avatar
const keys = new Set();
let locked = false;
const player = {
  pos: new THREE.Vector3(0, 0, 0),
  vel: new THREE.Vector3(),
  yaw: 0, pitch: 0,
};
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- deterministic textures
function makeRng(seed) {
  let a = seed | 0;
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t += Math.imul(t ^ t >>> 10, t);
    t = Math.imul(t ^ t >>> 3, t | 25);
    t = Math.imul(t ^ t >>> 6, t + 1);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash01(x, y, s) {
  let h = (Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177)) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995) >>> 0;
  return (h & 0xffffff) / 16777216;
}
function noiseCanvas(w, h, seed, palette) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fine = hash01(x, y, seed), coarse = hash01(Math.floor(x / 8), Math.floor(y / 8), seed + 1);
    const wave = Math.sin(x * 0.045 + Math.sin(y * 0.025) * 2) * 0.08;
    const t = Math.max(0, Math.min(0.999, fine * 0.72 + coarse * 0.28 + wave));
    const col = palette[Math.floor(t * palette.length)];
    const i = (y * w + x) * 4;
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return { c, g };
}
function texture(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}
function groundTexture() {
  const { c, g } = noiseCanvas(512, 512, 101, [
    [48, 78, 45], [63, 94, 52], [79, 112, 60], [91, 124, 65],
    [104, 132, 68], [112, 119, 82], [120, 112, 91], [130, 124, 101],
  ]);
  const rnd = makeRng(0x51a7);
  for (let i = 0; i < 5200; i++) {
    const x = Math.floor(rnd() * 512), y = Math.floor(rnd() * 512), len = 2 + Math.floor(rnd() * 7);
    g.fillStyle = ['#6f9a42', '#5aa54c', '#63b054', '#57a049'][Math.floor(rnd() * 4)];
    g.fillRect(x, y, 1, len);
  }
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 512, y = rnd() * 512;
    g.fillStyle = 'rgba(110,94,72,0.16)';
    g.beginPath(); g.ellipse(x, y, 5 + rnd() * 22, 3 + rnd() * 14, rnd() * Math.PI, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 180; i++) {
    g.fillStyle = ['#e2d795', '#f0b47a', '#d8cc88'][Math.floor(rnd() * 3)];
    g.fillRect(Math.floor(rnd() * 512), Math.floor(rnd() * 512), 1, 1);
  }
  return texture(c, 24, 24);
}
function barkTexture() {
  const { c, g } = noiseCanvas(256, 512, 202, [
    [55, 35, 20], [68, 45, 28], [82, 58, 36], [95, 68, 42], [105, 78, 48],
  ]);
  const rnd = makeRng(0x82b1);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 256, y = rnd() * 512, len = 8 + rnd() * 55;
    g.strokeStyle = 'rgba(35,22,14,0.65)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 5, y + len); g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    g.fillStyle = 'rgba(38,25,16,0.8)';
    g.beginPath(); g.ellipse(rnd() * 256, rnd() * 512, 3 + rnd() * 7, 2 + rnd() * 5, 0, 0, Math.PI * 2); g.fill();
  }
  return texture(c, 2, 3);
}
function leavesTexture() {
  const { c, g } = noiseCanvas(256, 256, 303, [
    [45, 80, 38], [55, 95, 45], [65, 115, 52], [80, 135, 62], [92, 145, 70], [52, 70, 35],
  ]);
  const rnd = makeRng(0xb3c9);
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = ['#47823a', '#3d7331', '#519043', '#62a54f'][Math.floor(rnd() * 4)];
    g.fillRect(Math.floor(rnd() * 256), Math.floor(rnd() * 256), 1 + Math.floor(rnd() * 3), 1 + Math.floor(rnd() * 3));
  }
  for (let i = 0; i < 300; i++) {
    g.strokeStyle = 'rgba(105,155,75,0.35)'; g.lineWidth = 1;
    const x = rnd() * 256, y = rnd() * 256;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 8, y + (rnd() - 0.5) * 8); g.stroke();
  }
  return texture(c, 2, 2);
}
function rockTexture() {
  const { c, g } = noiseCanvas(256, 256, 404, [
    [70, 70, 72], [82, 82, 84], [95, 95, 98], [110, 110, 112], [125, 125, 128],
  ]);
  const rnd = makeRng(0xd4e2);
  for (let i = 0; i < 35; i++) {
    g.strokeStyle = 'rgba(48,48,50,0.7)'; g.lineWidth = 1;
    const x = rnd() * 256, y = rnd() * 256;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 35, y + (rnd() - 0.5) * 35); g.stroke();
  }
  for (let i = 0; i < 80; i++) {
    g.fillStyle = 'rgba(75,105,62,0.22)';
    g.fillRect(Math.floor(rnd() * 256), Math.floor(rnd() * 256), 2 + Math.floor(rnd() * 5), 2 + Math.floor(rnd() * 5));
  }
  return texture(c, 2, 2);
}

function terrainHeight(x, z) {
  return Math.sin(x * 0.045) * Math.cos(z * 0.052) * 1.1
    + Math.sin((x + z) * 0.08) * 0.45 + Math.cos(x * 0.11 - z * 0.07) * 0.25;
}
player.pos.y = terrainHeight(0, 0);

// ---------------------------------------------------------------- three setup
const HORIZON = new THREE.Color(0xcfe8f7);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(HORIZON.getHex(), 45, 110);
scene.background = new THREE.Color(0x9cc4e8);

const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 400);
camera.rotation.order = 'YXZ';
scene.add(camera);
camera.position.set(player.pos.x, player.pos.y + EYE_HEIGHT, player.pos.z);

let renderer = null;

scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x6a7f55, 1.3));
const sun = new THREE.DirectionalLight(0xffffff, 2.1);
sun.position.set(60, 100, 40);
scene.add(sun);

// sky gradient dome
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(300, 24, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3f7fd4) }, bot: { value: HORIZON.clone() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 bot; varying vec3 vP;
      void main(){ float h = clamp(normalize(vP).y * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(mix(bot, top, pow(h, 4.0)), 1.0); }`,
  })
);
scene.add(skyDome);

// ---------------------------------------------------------------- forest world
const groundGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 30, 30);
groundGeo.rotateX(-Math.PI / 2);
const groundPos = groundGeo.attributes.position;
for (let i = 0; i < groundPos.count; i++)
  groundPos.setY(i, terrainHeight(groundPos.getX(i), groundPos.getZ(i)));
scene.add(new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: groundTexture() })));

const trunkGeo = new THREE.CylinderGeometry(0.42, 0.62, 1, 6);
const crownGeo = new THREE.ConeGeometry(1, 1, 7);
const rockGeo = new THREE.IcosahedronGeometry(1, 0);
const barkMat = new THREE.MeshLambertMaterial({ map: barkTexture() });
const leafMat = new THREE.MeshLambertMaterial({ map: leavesTexture() });
const rockMat = new THREE.MeshLambertMaterial({ map: rockTexture() });
const trees = [], obstacles = [];
const rnd = makeRng(0x71c3);
for (let i = 0; i < 220; i++) {
  const x = (rnd() - 0.5) * (WORLD_SIZE - 8), z = (rnd() - 0.5) * (WORLD_SIZE - 8);
  if (x * x + z * z < 196) continue;
  if (obstacles.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < 16)) continue;
  const h = 4 + rnd() * 5, gy = terrainHeight(x, z);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.scale.set(1, h, 1); trunk.position.set(x, gy + h / 2, z); scene.add(trunk);
  for (let j = 0; j < 2; j++) {
    const crown = new THREE.Mesh(crownGeo, leafMat);
    const radius = 1.7 + rnd() * 1.3 - j * 0.45, ch = 2.6 + rnd() * 1.8;
    crown.scale.set(radius, ch, radius);
    crown.position.set(x, gy + h * 0.62 + j * 1.7, z); scene.add(crown);
  }
  trees.push({ x, z, h }); obstacles.push({ x, z, r: 0.75 });
}
for (let i = 0; i < 32; i++) {
  const x = (rnd() - 0.5) * (WORLD_SIZE - 8), z = (rnd() - 0.5) * (WORLD_SIZE - 8);
  if (x * x + z * z < 196 || obstacles.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < 16)) continue;
  const s = 0.5 + rnd() * 0.9, gy = terrainHeight(x, z);
  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.scale.set(s, s * 0.7, s); rock.position.set(x, gy + s * 0.35, z); scene.add(rock);
  obstacles.push({ x, z, r: s * 0.8 });
}

function blocked(x, z) {
  if (Math.abs(x) > HALF - 2 || Math.abs(z) > HALF - 2) return true;
  for (const o of obstacles) {
    const dx = x - o.x, dz = z - o.z, r = o.r + 0.28;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

// ---------------------------------------------------------------- first-person movement
function updatePlayer(dt) {
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  let mx = 0, mz = 0;
  if (keys.has('KeyW')) { mx += fx; mz += fz; }
  if (keys.has('KeyS')) { mx -= fx; mz -= fz; }
  if (keys.has('KeyD')) { mx += rx; mz += rz; }
  if (keys.has('KeyA')) { mx -= rx; mz -= rz; }
  const ml = Math.hypot(mx, mz), speed = WALK_SPEED;
  const tx = ml ? (mx / ml) * speed : 0, tz = ml ? (mz / ml) * speed : 0;
  const k = Math.min(1, 14 * dt);
  player.vel.x += (tx - player.vel.x) * k;
  player.vel.z += (tz - player.vel.z) * k;
  const nx = player.pos.x + player.vel.x * dt;
  if (!blocked(nx, player.pos.z)) player.pos.x = nx; else player.vel.x = 0;
  const nz = player.pos.z + player.vel.z * dt;
  if (!blocked(player.pos.x, nz)) player.pos.z = nz; else player.vel.z = 0;
  player.pos.y = terrainHeight(player.pos.x, player.pos.z);
  camera.position.set(player.pos.x, player.pos.y + EYE_HEIGHT, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
}

// ---------------------------------------------------------------- remote players
function makeAvatar(name, hue, pos) {
  const group = new THREE.Group();
  const skin = new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(hue, 0.5, 0.72) });
  const shirt = new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(hue, 0.6, 0.45) });
  const pants = new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(hue, 0.35, 0.25) });
  const part = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); group.add(m); return m;
  };
  const head = part(0.45, 0.45, 0.45, skin, 0, 1.55, 0);
  part(0.5, 0.65, 0.28, shirt, 0, 1.0, 0);
  const armL = part(0.14, 0.6, 0.14, shirt, -0.33, 1.0, 0);
  const armR = part(0.14, 0.6, 0.14, shirt, 0.33, 1.0, 0);
  const legL = part(0.18, 0.68, 0.18, pants, -0.13, 0.34, 0);
  const legR = part(0.18, 0.68, 0.18, pants, 0.13, 0.34, 0);

  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 30px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.75)';
  g.strokeText(name.slice(0, 16), 128, 32);
  g.fillStyle = '#fff'; g.fillText(name.slice(0, 16), 128, 32);
  const tagTex = new THREE.CanvasTexture(c); tagTex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false }));
  tag.scale.set(1.7, 0.42, 1); tag.position.y = 2.15; tag.renderOrder = 10; group.add(tag);
  scene.add(group);
  return { group, head, armL, armR, legL, legR,
    target: new THREE.Vector3(pos.x, pos.y, pos.z), targetYaw: pos.yaw,
    snap: true, phase: 0, prev: new THREE.Vector3() };
}
function updateHud() {
  $('online').textContent = (players.size + 1) + ' online';
  const names = [playerName || 'You', ...players.values()].map((a) => typeof a === 'string' ? a : a.name).join(', ');
  $('playerList').textContent = names;
}
function addPlayer(id, name, pos) {
  id = String(id);
  if (players.has(id) || id === myId) return;
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const clean = String(name || 'Walker');
  const av = makeAvatar(clean, (h % 360) / 360, pos || { x: 0, y: terrainHeight(0, 0), z: 0, yaw: 0 });
  av.name = clean; players.set(id, av); updateHud();
}
function removePlayer(id) {
  const av = players.get(id); if (!av) return;
  scene.remove(av.group); players.delete(id); updateHud();
}
function clearPlayers() {
  for (const av of players.values()) scene.remove(av.group);
  players.clear(); updateHud();
}
function updateAvatars(dt) {
  const f = 1 - Math.exp(-10 * dt);
  for (const av of players.values()) {
    if (av.snap) { av.group.position.copy(av.target); av.prev.copy(av.target); av.snap = false; }
    else {
      av.prev.copy(av.group.position); av.group.position.lerp(av.target, f);
    }
    let dy = av.targetYaw - av.group.rotation.y;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    av.group.rotation.y += dy * f;
    const speed = av.prev.distanceTo(av.group.position) / Math.max(dt, 0.001);
    av.phase += speed * dt * 3;
    const swing = speed > 0.3 ? Math.sin(av.phase) * 0.55 : 0;
    av.armL.rotation.x = swing; av.armR.rotation.x = -swing;
    av.legL.rotation.x = -swing; av.legR.rotation.x = swing;
  }
}

// ---------------------------------------------------------------- network
function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
async function serverUrl() {
  const q = new URLSearchParams(location.search);
  if (q.get('server')) return q.get('server');
  try {
    const r = await fetch('server-config.json?t=' + Date.now());
    const j = await r.json(); if (j.url) return j.url;
  } catch { /* no config */ }
  return null;
}
async function connect(name) {
  playerName = name; lastSent = null;
  setState('connecting', 'Connecting…');
  const url = await serverUrl();
  if (!url) { menuError('No server URL configured (server-config.json).'); return; }
  $('menuStatus').textContent = `Connecting to ${url}…`;
  const socket = new WebSocket(url); ws = socket;
  socket.onopen = () => {
    if (ws !== socket) return;
    send({ t: 'join', name, room: ROOM, x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw });
  };
  socket.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (ws === socket) handle(m);
  };
  socket.onclose = () => {
    if (ws !== socket) return;
    ws = null; myId = null; clearPlayers();
    if (state === 'play') showDown('Server connection lost — the game server may be offline.');
    else if (state === 'connecting') menuError('Could not reach the server. Is it running?');
  };
  socket.onerror = () => {};
}
function handle(m) {
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'init': {
      myId = m.id; clearPlayers();
      for (const p of m.players || []) if (p.id !== myId) addPlayer(p.id, p.name, p);
      enterPlay(); break;
    }
    case 'join': addPlayer(m.id, m.name, m); break;
    case 'leave': removePlayer(m.id); break;
    case 'pos': {
      const av = players.get(m.id);
      if (av) { av.target.set(m.x, m.y, m.z); av.targetYaw = m.yaw; }
      break;
    }
    case 'error':
      if (state === 'connecting') menuError(m.msg); else showDown(m.msg); break;
  }
}

// ---------------------------------------------------------------- UI
function setState(s, msg) {
  state = s;
  $('menu').hidden = s !== 'menu' && s !== 'connecting';
  $('menuStatus').textContent = msg || ''; $('menuError').textContent = '';
  $('playBtn').disabled = s === 'connecting';
  if (s === 'connecting') $('down').hidden = true;
}
function menuError(msg) {
  state = 'menu'; $('menu').hidden = false; $('down').hidden = true;
  $('menuStatus').textContent = ''; $('menuError').textContent = msg;
  $('playBtn').disabled = false; $('pause').hidden = true;
  $('hud').hidden = true; $('hint').hidden = true;
}
function enterPlay() {
  state = 'play'; $('menu').hidden = true; $('down').hidden = true;
  $('hud').hidden = false; $('hint').hidden = false; updateHud();
  showPaused('Click to play');
}
function showPaused(msg) {
  if (state !== 'play') return;
  $('pause').hidden = false; $('pauseMsg').textContent = msg;
}
function showDown(msg) {
  state = 'down'; $('menu').hidden = true; $('pause').hidden = true;
  $('hud').hidden = true; $('hint').hidden = true;
  $('down').hidden = false; $('downMsg').textContent = msg; $('retryBtn').disabled = false;
}

function startRenderer() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  document.body.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('mousedown', () => {
    if (state === 'play' && !locked) renderer.domElement.requestPointerLock();
  });
}

// ---------------------------------------------------------------- input
document.addEventListener('keydown', (e) => { keys.add(e.code); });
document.addEventListener('keyup', (e) => keys.delete(e.code));
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  if (locked) $('pause').hidden = true;
  else if (state === 'play') showPaused('Paused — click to resume');
});
document.addEventListener('mousemove', (e) => {
  if (!locked) return;
  player.yaw -= e.movementX * 0.0022; player.pitch -= e.movementY * 0.0022;
  const lim = Math.PI / 2 - 0.01;
  player.pitch = Math.max(-lim, Math.min(lim, player.pitch));
});
$('pause').addEventListener('click', () => { if (state === 'play') renderer.domElement.requestPointerLock(); });
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (renderer) renderer.setSize(innerWidth, innerHeight);
});

const savedName = localStorage.getItem('lp3d-name') || '';
const randomName = 'Walker' + Math.floor(100 + Math.random() * 900);
$('nameInput').value = savedName || randomName;
$('playBtn').onclick = () => {
  const name = $('nameInput').value.trim().slice(0, 20) || randomName;
  localStorage.setItem('lp3d-name', name); startRenderer(); connect(name);
};
$('retryBtn').onclick = () => connect(playerName);

// ---------------------------------------------------------------- main loop
let last = performance.now(), posTimer = 0, lastSent = null;
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'play') {
    updatePlayer(dt);
    posTimer += dt;
    if (posTimer >= 0.1) {
      posTimer = 0;
      if (ws && ws.readyState === 1 && myId) {
        const p = player.pos;
        const changed = !lastSent || Math.abs(p.x - lastSent.x) > 0.01 || Math.abs(p.y - lastSent.y) > 0.01
          || Math.abs(p.z - lastSent.z) > 0.01 || Math.abs(player.yaw - lastSent.yaw) > 0.01;
        if (changed) {
          send({ t: 'pos', x: p.x, y: p.y, z: p.z, yaw: player.yaw });
          lastSent = { x: p.x, y: p.y, z: p.z, yaw: player.yaw };
        }
      }
    }
  }
  if (players.size) updateAvatars(dt);
  skyDome.position.copy(camera.position);
  if (renderer) renderer.render(scene, camera);
}

// ---------------------------------------------------------------- test hook
window.__lp3d = {
  get state() { return state; },
  get pos() { return [player.pos.x, player.pos.y, player.pos.z, player.yaw, player.pitch]; },
  get players() { return [...players.keys()]; },
  get myId() { return myId; },
  get others() { return [...players.values()].map((a) => [a.name, a.target.toArray()]); },
  get trees() { return trees.length; },
  heightAt: terrainHeight,
};

animate();
