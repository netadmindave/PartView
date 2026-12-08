import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { readSolidWorks } from './sldworks.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const $ = (id) => document.getElementById(id);
const Android = window.Android || null;

/* ------------------------------------------------------------------ icons */
const ICONS = {
  open: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  style: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/>',
  section: '<path d="M4 7l8-4 8 4v10l-8 4-8-4z"/><path d="M2 13l20-4" stroke-dasharray="2 2.5"/>',
  ruler: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
  tree: '<path d="M4 5h6M8 12h12M8 19h12M6 5v14M6 12h2M6 19h2"/><circle cx="16" cy="5" r="2"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/>',
  logo: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 12l9-5M12 12v10M12 12L3 7"/><path d="M7.5 4.5l9 5" opacity=".5"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24">${ICONS[n]}</svg>`;
$('btnOpen').innerHTML = svg('open');
$('btnInfo').innerHTML = svg('info');
$('btnSettings').innerHTML = svg('gear');
$('sheetClose').innerHTML = svg('close');
document.querySelector('.logo').innerHTML = svg('logo');
document.querySelectorAll('[data-ic]').forEach((el) => (el.outerHTML = svg(el.dataset.ic)));

/* --------------------------------------------------------------- settings */
const DEFAULTS = {
  theme: 'dark', up: 'z', ortho: false, controls: 'orbit', quality: 'normal',
  meshUnit: 'mm', grid: true, gizmo: true, style: 'edges', smooth: false,
};
let S = { ...DEFAULTS };
try { Object.assign(S, JSON.parse(localStorage.getItem('pv.settings') || '{}')); } catch (e) {}
function saveSettings() { try { localStorage.setItem('pv.settings', JSON.stringify(S)); } catch (e) {} }
document.body.className = S.theme;

/* ---------------------------------------------------------------- three.js */
const container = $('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.localClippingEnabled = false;
renderer.autoClear = false;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const modelRoot = new THREE.Group();
scene.add(modelRoot);
scene.add(new THREE.HemisphereLight(0xffffff, 0x505a66, 1.1));
const persp = new THREE.PerspectiveCamera(40, 1, 0.01, 1e6);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -1e6, 1e6);
for (const cam of [persp, ortho]) {
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(0.5, 1, 1.2);
  cam.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.45);
  fill.position.set(-1, -0.4, 0.3);
  cam.add(fill);
  scene.add(cam);
}
let camera = S.ortho ? ortho : persp;
let controls = null;

const cutUniform = { value: 0 };
const cutPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
const grid = new THREE.Group();
scene.add(grid);

const model = {
  loaded: false, name: '', format: '', bytes: 0, isCad: false,
  meshes: [], // {mesh, node}
  tree: null, // {name, obj, children, meshes}
  box: new THREE.Box3(), sphere: new THREE.Sphere(),
  unit: 'mm', source: null,
};

function upVec() { return S.up === 'z' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0); }

function makeControls() {
  const target = controls ? controls.target.clone() : new THREE.Vector3();
  if (controls) controls.dispose();
  persp.up.copy(upVec());
  ortho.up.copy(upVec());
  if (S.controls === 'free') {
    const c = new TrackballControls(camera, renderer.domElement);
    c.rotateSpeed = 3.0; c.zoomSpeed = 1.4; c.panSpeed = 0.9;
    c.staticMoving = false; c.dynamicDampingFactor = 0.18;
    controls = c;
  } else {
    const c = new OrbitControls(camera, renderer.domElement);
    c.enableDamping = true; c.dampingFactor = 0.12;
    c.rotateSpeed = 0.9; c.zoomSpeed = 1.1; c.panSpeed = 1.0;
    c.screenSpacePanning = true; c.zoomToCursor = true;
    c.minDistance = 0; c.maxDistance = Infinity;
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls = c;
  }
  controls.target.copy(target);
  controls.update();
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  persp.aspect = w / h;
  persp.updateProjectionMatrix();
  updateOrthoFrustum();
  if (controls && controls.handleResize) controls.handleResize();
  requestRender();
}
let orthoHalf = 100;
function updateOrthoFrustum() {
  const a = window.innerWidth / window.innerHeight;
  ortho.left = -orthoHalf * a; ortho.right = orthoHalf * a;
  ortho.top = orthoHalf; ortho.bottom = -orthoHalf;
  ortho.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

/* ------------------------------------------------------------- axes gizmo */
const gScene = new THREE.Scene();
const gCam = new THREE.OrthographicCamera(-1.6, 1.6, 1.6, -1.6, 0.1, 10);
function labelSprite(text, color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = color; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 32, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.scale.setScalar(0.5);
  return s;
}
[['X', 0xe5484d, [1, 0, 0]], ['Y', 0x46a758, [0, 1, 0]], ['Z', 0x3e83f8, [0, 0, 1]]].forEach(([t, col, d]) => {
  const dir = new THREE.Vector3(...d);
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), dir.clone().multiplyScalar(0.95)]);
  gScene.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: col, linewidth: 2 })));
  const s = labelSprite(t, '#' + col.toString(16).padStart(6, '0'));
  s.position.copy(dir.multiplyScalar(1.15));
  gScene.add(s);
});

/* -------------------------------------------------------------- rendering */
let needsRender = true;
function requestRender() { needsRender = true; }
const measure = { active: false, pts: [], line: null, dots: [], label: null };

function render() {
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
  renderer.setScissorTest(false);
  renderer.clear();
  // dynamic clip distances so you can zoom in close without clipping
  if (camera === persp) {
    const dist = persp.position.distanceTo(controls.target);
    const r = Math.max(model.sphere.radius, 1e-6);
    persp.near = Math.max(dist * 0.002, r * 1e-5);
    persp.far = dist + r * 20 + 1;
    persp.updateProjectionMatrix();
  }
  renderer.clippingPlanes = cutUniform.value ? [cutPlane] : [];
  renderer.render(scene, camera);
  renderer.clippingPlanes = [];
  if (S.gizmo && model.loaded) {
    const sz = Math.round(Math.min(110, window.innerWidth * 0.22));
    const tb = $('toolbar').getBoundingClientRect().height;
    renderer.setScissorTest(true);
    renderer.setScissor(6, tb + 6, sz, sz);
    renderer.setViewport(6, tb + 6, sz, sz);
    renderer.clearDepth();
    gCam.position.set(0, 0, 0).add(new THREE.Vector3(0, 0, 4).applyQuaternion(camera.quaternion));
    gCam.quaternion.copy(camera.quaternion);
    renderer.render(gScene, gCam);
    renderer.setScissorTest(false);
  }
  updateMarkers();
}

function loop() {
  requestAnimationFrame(loop);
  if (tween) stepTween();
  const changed = controls ? controls.update() : false;
  if (changed || needsRender || (controls instanceof TrackballControls)) {
    needsRender = false;
    render();
  }
}

/* --------------------------------------------------------- camera tweens */
let tween = null;
function animateTo(pos, target, up, extra) {
  tween = {
    t0: performance.now(), dur: 380,
    p0: camera.position.clone(), p1: pos,
    t0v: controls.target.clone(), t1: target,
    u0: camera.up.clone(), u1: up || camera.up.clone(),
    z0: ortho.zoom, z1: extra && extra.zoom != null ? extra.zoom : ortho.zoom,
  };
}
function stepTween() {
  let k = Math.min(1, (performance.now() - tween.t0) / tween.dur);
  const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  camera.position.lerpVectors(tween.p0, tween.p1, e);
  controls.target.lerpVectors(tween.t0v, tween.t1, e);
  camera.up.lerpVectors(tween.u0, tween.u1, e).normalize();
  if (camera === ortho) { ortho.zoom = tween.z0 + (tween.z1 - tween.z0) * e; ortho.updateProjectionMatrix(); }
  camera.lookAt(controls.target);
  requestRender();
  if (k >= 1) {
    tween = null;
  }
}

function visibleBox(obj) {
  const box = new THREE.Box3();
  (obj || modelRoot).updateMatrixWorld(true);
  (obj || modelRoot).traverse((o) => {
    if (o.isMesh && o.visible && isVisibleChain(o) && !o.userData.helper) {
      o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    }
  });
  return box;
}
function isVisibleChain(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

const VIEWS = {
  z: { iso: [1, -1, 0.8], front: [0, -1, 0], back: [0, 1, 0], top: [0, -1e-4, 1], bottom: [0, -1e-4, -1], right: [1, 0, 0], left: [-1, 0, 0] },
  y: { iso: [1, 0.8, 1], front: [0, 0, 1], back: [0, 0, -1], top: [0, 1, 1e-4], bottom: [0, -1, 1e-4], right: [1, 0, 0], left: [-1, 0, 0] },
};
function fitView(dirName, obj, animate = true) {
  const box = visibleBox(obj);
  if (box.isEmpty()) return;
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const r = Math.max(sphere.radius, 1e-6);
  const dir = dirName
    ? new THREE.Vector3(...VIEWS[S.up][dirName]).normalize()
    : camera.position.clone().sub(controls.target).normalize();
  const up = upVec();
  const fov = THREE.MathUtils.degToRad(persp.fov);
  const aspect = window.innerWidth / window.innerHeight;
  const fitFov = aspect < 1 ? 2 * Math.atan(Math.tan(fov / 2) * aspect) : fov;
  const dist = (r / Math.sin(fitFov / 2)) * 1.08;
  const pos = sphere.center.clone().add(dir.multiplyScalar(camera === ortho ? r * 4 : dist));
  let zoom = ortho.zoom;
  if (camera === ortho) {
    orthoHalf = r * 1.1 * (aspect < 1 ? 1 / aspect : 1);
    updateOrthoFrustum();
    zoom = 1;
  }
  if (animate) animateTo(pos, sphere.center.clone(), up, { zoom });
  else {
    camera.position.copy(pos); controls.target.copy(sphere.center); camera.up.copy(up);
    if (camera === ortho) { ortho.zoom = zoom; ortho.updateProjectionMatrix(); }
    camera.lookAt(sphere.center);
    controls.update();
  }
  requestRender();
}

function setProjection(isOrtho) {
  if ((camera === ortho) === isOrtho) return;
  const target = controls.target.clone();
  const dir = camera.position.clone().sub(target);
  const dist = dir.length();
  if (isOrtho) {
    const h = dist * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
    orthoHalf = h; ortho.zoom = 1; updateOrthoFrustum();
    ortho.position.copy(target).add(dir.normalize().multiplyScalar(Math.max(model.sphere.radius * 4, dist)));
    ortho.up.copy(camera.up);
    camera = ortho;
  } else {
    const h = orthoHalf / ortho.zoom;
    const d = h / Math.tan(THREE.MathUtils.degToRad(persp.fov / 2));
    persp.position.copy(target).add(dir.normalize().multiplyScalar(d));
    persp.up.copy(camera.up);
    camera = persp;
  }
  camera.lookAt(target);
  makeControls();
  controls.target.copy(target);
  controls.update();
  requestRender();
}

/* --------------------------------------------------------------- materials */
const DEFAULT_COLOR = 0x9fb3c8;
function makeMaterial(color, vertexColors) {
  const m = new THREE.MeshStandardMaterial({
    color: vertexColors ? 0xffffff : color, vertexColors: !!vertexColors,
    metalness: 0.12, roughness: 0.55, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uCut = cutUniform;
    shader.fragmentShader = 'uniform float uCut;\n' + shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\n if (uCut > 0.5 && !gl_FrontFacing) { gl_FragColor.rgb = vec3(0.88, 0.33, 0.25) * (0.55 + 0.45 * gl_FragColor.g); }'
    );
  };
  m.userData.baseOpacity = 1;
  return m;
}
const edgeMatDark = new THREE.LineBasicMaterial({ color: 0x1a1f26, transparent: true, opacity: 0.8 });
const edgeMatLight = new THREE.LineBasicMaterial({ color: 0x0d1117, transparent: true, opacity: 0.55 });
function edgeMat() { return S.theme === 'dark' ? edgeMatDark : edgeMatLight; }

/* ------------------------------------------------------------------ loading */
function extOf(name) { const m = /\.([a-z0-9]+)$/i.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
function sniff(buf, name) {
  const ext = extOf(name);
  const map = { stp: 'step', step: 'step', p21: 'step', stl: 'stl', igs: 'iges', iges: 'iges', brep: 'brep', brp: 'brep',
    obj: 'obj', ply: 'ply', '3mf': '3mf', glb: 'glb', gltf: 'gltf', sldprt: 'sldprt', sldasm: 'sldasm', slddrw: 'slddrw' };
  if (map[ext]) return map[ext];
  const head = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(buf.byteLength, 400)));
  if (head.startsWith('ISO-10303-21')) return 'step';
  { const u = new Uint8Array(buf, 0, Math.min(8, buf.byteLength)); if ((u[0] === 0xd0 && u[1] === 0xcf && u[2] === 0x11 && u[3] === 0xe0) || (u[4] === 0 && u[5] === 0 && u[6] === 0 && u[7] === 4)) return 'sldprt'; }
  if (head.startsWith('glTF')) return 'glb';
  if (head.startsWith('PK')) return '3mf';
  if (head.startsWith('ply')) return 'ply';
  if (/DBRep_DrawableShape|CASCADE Topology/.test(head)) return 'brep';
  if (/^\s*solid\s/i.test(head)) return 'stl';
  if (buf.byteLength >= 84 && 84 + new DataView(buf).getUint32(80, true) * 50 === buf.byteLength) return 'stl';
  if (/^.{72}S\s*0*1\s*$/m.test(head)) return 'iges';
  if (/^\s*(v|vn|o|g)\s/m.test(head)) return 'obj';
  return null;
}

let loadSeq = 0;
async function loadBuffer(name, buf, meta = {}) {
  const seq = ++loadSeq;
  const fmt = sniff(buf, name);
  if (!fmt) { showLoading(false); toast('Unrecognized file type: ' + (name || 'file')); return; }
  model.source = { name, buf, meta };
  showLoading(true, 'Reading ' + name + '…');
  try {
    let built;
    if (['step', 'iges', 'brep'].includes(fmt)) built = await loadCad(fmt, buf);
    else if (fmt === 'sldprt' || fmt === 'sldasm' || fmt === 'slddrw') {
      setLoadingText('Decoding SolidWorks display data…');
      await new Promise((r) => setTimeout(r, 30));
      const sw = readSolidWorks(buf);
      if (!sw.bodies.length) {
        showLoading(false);
        if (seq === loadSeq) showPreviewOnly(name, sw.preview, fmt === 'slddrw');
        return;
      }
      built = buildSwScene(sw, name);
    }
    else built = await loadMesh(fmt, buf, name);
    if (seq !== loadSeq) return;
    setModel(built, name, fmt, buf.byteLength);
    showLoading(false);
  } catch (e) {
    console.error(e);
    if (seq === loadSeq) { showLoading(false); toast((e && e.message) || 'Failed to open file'); }
  }
}

let worker = null, workerBroken = false, occtMain = null;
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
async function loadCadMainThread(fmt, buf) {
  setLoadingText('Starting CAD kernel…');
  if (!occtMain) { await loadScript('occt-import-js.js'); occtMain = await window.occtimportjs({ locateFile: (p) => p }); }
  setLoadingText('Reading ' + fmt.toUpperCase() + ' and tessellating…');
  await new Promise((r) => setTimeout(r, 30));
  const q = S.quality;
  const res = occtMain.ReadFile(fmt, new Uint8Array(buf), { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio',
    linearDeflection: q === 'fine' ? 0.0004 : q === 'draft' ? 0.004 : 0.001, angularDeflection: q === 'fine' ? 0.2 : q === 'draft' ? 0.8 : 0.5 });
  if (!res || !res.success) throw new Error('The CAD kernel could not read this file.');
  return buildCadScene({ root: res.root, meshes: res.meshes.map((m) => ({ name: m.name || '', color: m.color || null,
    faces: (m.brep_faces || []).map((f) => [f.first, f.last, f.color || null]),
    position: new Float32Array(m.attributes.position.array), normal: m.attributes.normal ? new Float32Array(m.attributes.normal.array) : null,
    index: new Uint32Array(m.index.array) })) });
}
function loadCad(fmt, buf) {
  if (workerBroken) return loadCadMainThread(fmt, buf);
  return new Promise((resolve, reject) => {
    let gotMessage = false;
    try { if (!worker) worker = new Worker('occt-worker.js'); }
    catch (e) { workerBroken = true; loadCadMainThread(fmt, buf).then(resolve, reject); return; }
    const copy = buf.slice(0);
    worker.onmessage = (ev) => {
      const d = ev.data;
      gotMessage = true;
      if (d.type === 'progress') { setLoadingText(d.text); return; }
      if (d.type === 'error') { reject(new Error(d.text)); return; }
      setLoadingText('Building scene…');
      resolve(buildCadScene(d));
    };
    worker.onerror = (e) => {
      worker.terminate(); worker = null;
      if (!gotMessage) { workerBroken = true; loadCadMainThread(fmt, buf).then(resolve, reject); }
      else reject(new Error('CAD import ran out of memory or crashed (file may be too large for this device)'));
    };
    worker.postMessage({ format: fmt, buffer: copy, quality: S.quality }, [copy]);
  });
}

function buildCadScene(d) {
  const meshes = d.meshes.map((m, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    if (m.normal) g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
    g.setIndex(new THREE.BufferAttribute(m.index, 1));
    if (!m.normal) g.computeVertexNormals();
    const base = m.color ? new THREE.Color(m.color[0], m.color[1], m.color[2]) : new THREE.Color(DEFAULT_COLOR);
    const hasFaceColors = m.faces.some((f) => f[2]);
    let mat;
    if (hasFaceColors) {
      const n = m.position.length / 3;
      const cols = new Float32Array(n * 3);
      for (let v = 0; v < n; v++) { cols[v * 3] = base.r; cols[v * 3 + 1] = base.g; cols[v * 3 + 2] = base.b; }
      for (const [first, last, c] of m.faces) {
        if (!c) continue;
        for (let t = first; t <= last; t++) for (let k = 0; k < 3; k++) {
          const vi = m.index[t * 3 + k];
          cols[vi * 3] = c[0]; cols[vi * 3 + 1] = c[1]; cols[vi * 3 + 2] = c[2];
        }
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      mat = makeMaterial(0xffffff, true);
    } else mat = makeMaterial(base);
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = m.name || ('Body ' + (i + 1));
    mesh.userData.swatch = '#' + base.getHexString();
    return mesh;
  });
  const used = new Set();
  function build(node, depth) {
    const grp = new THREE.Group();
    grp.name = node.name || (depth === 0 ? 'Model' : 'Assembly');
    const t = { name: grp.name, obj: grp, children: [] };
    for (const mi of node.meshes || []) {
      if (!meshes[mi]) continue;
      // the same mesh may be instanced several times in an assembly
      const mesh = used.has(mi) ? new THREE.Mesh(meshes[mi].geometry, meshes[mi].material) : meshes[mi];
      if (used.has(mi)) { mesh.name = meshes[mi].name; mesh.userData.swatch = meshes[mi].userData.swatch; }
      used.add(mi);
      grp.add(mesh);
      t.children.push({ name: mesh.name, obj: mesh, children: [] });
    }
    for (const c of node.children || []) {
      const ct = build(c, depth + 1);
      grp.add(ct.obj);
      t.children.push(ct);
    }
    return t;
  }
  const tree = build(d.root, 0);
  // collapse a pointless single-child root
  return { root: tree.obj, tree, isCad: true, unit: 'mm' };
}

function buildSwScene(sw, name) {
  const root = new THREE.Group();
  root.name = name;
  const tree = { name, obj: root, children: [] };
  sw.bodies.forEach((b, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(b.position, 3));
    if (b.normal) g.setAttribute('normal', new THREE.BufferAttribute(b.normal, 3)); else g.computeVertexNormals();
    g.setIndex(new THREE.BufferAttribute(b.index, 1));
    const col = b.color ? new THREE.Color(b.color[0], b.color[1], b.color[2]) : new THREE.Color(DEFAULT_COLOR);
    const mesh = new THREE.Mesh(g, makeMaterial(col));
    mesh.name = b.name || (sw.bodies.length > 1 ? 'Appearance ' + (i + 1) : 'Body');
    mesh.userData.swatch = '#' + col.getHexString();
    if (b.edges.length) { // true face-boundary edges from the file
      const eg = new THREE.BufferGeometry();
      eg.setAttribute('position', new THREE.BufferAttribute(b.edges, 3));
      const lines = new THREE.LineSegments(eg, edgeMat());
      lines.userData.helper = true; lines.raycast = () => {}; lines.visible = false;
      mesh.add(lines);
      mesh.userData.edges = lines;
    }
    root.add(mesh);
    if (sw.bodies.length > 1) tree.children.push({ name: mesh.name, obj: mesh, children: [] });
  });
  return { root, tree, isCad: true, unit: 'mm' };
}

function showPreviewOnly(name, png, isDrawing) {
  const el = $('previewOnly');
  $('previewNote').textContent = isDrawing
    ? 'SolidWorks drawings are shown as the preview image saved in the file.'
    : (png ? 'This SolidWorks file has no saved 3D display data (for example a sketch-only part). Showing the preview image stored in the file instead.'
           : 'This SolidWorks file has no saved 3D display data or preview image.');
  if (png) {
    const url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
    $('previewImg').src = url;
    $('previewImg').hidden = false;
  } else $('previewImg').hidden = true;
  $('previewName').textContent = name;
  el.hidden = false;
}
$('previewClose').onclick = () => { $('previewOnly').hidden = true; };

function loadMesh(fmt, buf, name) {
  return new Promise((resolve, reject) => {
    const done = (obj) => {
      const root = obj.isObject3D ? obj : new THREE.Mesh(obj, makeMaterial(DEFAULT_COLOR));
      const tree = { name: name, obj: root, children: [] };
      const hold = [];
      root.traverse((o) => { if (o.isMesh) hold.push(o); });
      for (const o of hold) {
        const g = o.geometry;
        if (!g.attributes.normal) g.computeVertexNormals();
        const hasVC = !!g.attributes.color;
        let color = DEFAULT_COLOR;
        const om = Array.isArray(o.material) ? o.material[0] : o.material;
        if (om && om.color && fmt !== 'stl' && !(fmt === 'obj' && om.color.getHex() === 0xffffff)) color = om.color.getHex();
        if (om && om.map) { // keep textured materials (GLB) but make double sided
          om.side = THREE.DoubleSide;
        } else {
          o.material = makeMaterial(color, hasVC);
        }
        o.userData.swatch = '#' + new THREE.Color(hasVC ? 0xcccccc : color).getHexString();
        if (!o.name) o.name = 'Mesh ' + (tree.children.length + 1);
        if (hold.length > 1) tree.children.push({ name: o.name, obj: o, children: [] });
      }
      resolve({ root, tree, isCad: false, unit: S.meshUnit });
    };
    try {
      if (fmt === 'stl') {
        setLoadingText('Parsing STL…');
        done(new STLLoader().parse(buf));
      } else if (fmt === 'obj') {
        done(new OBJLoader().parse(new TextDecoder().decode(buf)));
      } else if (fmt === 'ply') {
        done(new PLYLoader().parse(buf));
      } else if (fmt === '3mf') {
        done(new ThreeMFLoader().parse(buf));
      } else if (fmt === 'glb' || fmt === 'gltf') {
        new GLTFLoader().parse(buf, '', (g) => done(g.scene), (e) => reject(new Error('glTF error: ' + (e.message || e))));
      } else reject(new Error('Unsupported format'));
    } catch (e) { reject(e); }
  });
}

function disposeModel() {
  clearMeasure();
  clearSelection();
  modelRoot.traverse((o) => {
    if (o.geometry) { if (o.geometry.boundsTree) o.geometry.disposeBoundsTree(); o.geometry.dispose(); }
    if (o.material && !o.material.isLineBasicMaterial) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
  modelRoot.clear();
  model.meshes = [];
}

function setModel(built, name, fmt, bytes) {
  disposeModel();
  modelRoot.add(built.root);
  model.loaded = true; model.name = name; model.format = fmt; model.bytes = bytes;
  model.isCad = built.isCad; model.unit = built.unit; model.tree = built.tree;
  modelRoot.traverse((o) => { if (o.isMesh) { model.meshes.push(o); o.userData.smoothDone = false; } });
  model.box = visibleBox();
  model.sphere = model.box.getBoundingSphere(new THREE.Sphere());
  if (S.smooth && !model.isCad) applySmooth(true);
  applyStyle();
  buildGrid();
  setSection(false);
  $('home').hidden = true;
  $('toolbar').hidden = false;
  $('fileName').textContent = name;
  const tris = countTris();
  $('fileSub').textContent = fmt.toUpperCase() + ' · ' + fmtBytes(bytes) + ' · ' + tris.toLocaleString() + ' triangles';
  fitView('iso', null, false);
  requestRender();
}

function countTris(only) {
  let n = 0;
  for (const m of model.meshes) {
    if (only && !isVisibleChain(m)) continue;
    const g = m.geometry;
    n += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  }
  return Math.round(n);
}

/* ----------------------------------------------------------- display style */
function ensureEdges(mesh) {
  if (mesh.userData.edges !== undefined) return mesh.userData.edges;
  const g = mesh.geometry;
  const tris = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  if (tris > 1500000) { mesh.userData.edges = null; return null; }
  const eg = new THREE.EdgesGeometry(g, 28);
  const lines = new THREE.LineSegments(eg, edgeMat());
  lines.userData.helper = true;
  lines.raycast = () => {};
  mesh.add(lines);
  mesh.userData.edges = lines;
  return lines;
}
function applyStyle() {
  clearSelection();
  const st = S.style;
  let skipped = false;
  for (const m of model.meshes) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      mat.wireframe = st === 'wire';
      const xr = st === 'xray';
      mat.transparent = xr; mat.opacity = xr ? 0.28 : 1; mat.depthWrite = !xr;
      mat.needsUpdate = true;
    }
    const wantEdges = st === 'edges' || st === 'xray';
    if (wantEdges) {
      const e = ensureEdges(m);
      if (e) { e.visible = true; e.material = edgeMat(); } else skipped = true;
    } else if (m.userData.edges) m.userData.edges.visible = false;
  }
  if (skipped) toast('Edges skipped on very large meshes');
  requestRender();
}

function applySmooth(on) {
  for (const m of model.meshes) {
    if (on) {
      if (!m.userData.flatGeo) {
        m.userData.flatGeo = m.geometry;
        const g0 = m.geometry.clone();
        g0.deleteAttribute('normal');
        const merged = mergeVertices(g0, 1e-4 * Math.max(model.sphere.radius, 1));
        merged.computeVertexNormals();
        m.userData.smoothGeo = merged;
      }
      m.geometry = m.userData.smoothGeo;
    } else if (m.userData.flatGeo) m.geometry = m.userData.flatGeo;
  }
  requestRender();
}

/* ------------------------------------------------------------------- grid */
function buildGrid() {
  grid.clear();
  if (!S.grid || !model.loaded) { requestRender(); return; }
  const box = model.box;
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z) * 2.2;
  const step = Math.pow(10, Math.floor(Math.log10(span / 10)));
  const divs = Math.max(2, Math.min(200, Math.round(span / step)));
  const gsize = divs * step;
  const dark = S.theme === 'dark';
  const gh = new THREE.GridHelper(gsize, divs, dark ? 0x5b6675 : 0x8a95a3, dark ? 0x353c47 : 0xb5bdc8);
  gh.material.transparent = true; gh.material.opacity = 0.7;
  const c = box.getCenter(new THREE.Vector3());
  if (S.up === 'z') { gh.rotation.x = Math.PI / 2; gh.position.set(snap(c.x, step), snap(c.y, step), box.min.z); }
  else gh.position.set(snap(c.x, step), box.min.y, snap(c.z, step));
  gh.raycast = () => {};
  grid.add(gh);
  requestRender();
}
function snap(v, s) { return Math.round(v / s) * s; }

/* --------------------------------------------------------------- section */
const sect = { on: false, axis: 'x', pos: 0.5, flip: false };
function setSection(on) {
  sect.on = on;
  cutUniform.value = on ? 1 : 0;
  updateCutPlane();
  document.querySelector('[data-act=section]').classList.toggle('on', on);
}
function updateCutPlane() {
  const b = model.box;
  const ax = sect.axis;
  const v = b.min[ax] + (b.max[ax] - b.min[ax]) * sect.pos;
  const n = new THREE.Vector3(ax === 'x' ? 1 : 0, ax === 'y' ? 1 : 0, ax === 'z' ? 1 : 0);
  if (!sect.flip) n.negate();
  // keep the side where n·p + c >= 0
  cutPlane.normal.copy(n);
  cutPlane.constant = -n.dot(new THREE.Vector3(ax === 'x' ? v : 0, ax === 'y' ? v : 0, ax === 'z' ? v : 0));
  requestRender();
}

/* ----------------------------------------------------- picking & selection */
const raycaster = new THREE.Raycaster();
function pick(clientX, clientY) {
  const ndc = new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const targets = model.meshes.filter((m) => isVisibleChain(m));
  for (const m of targets) if (!m.geometry.boundsTree) m.geometry.computeBoundsTree();
  const hits = raycaster.intersectObjects(targets, false);
  for (const h of hits) {
    if (cutUniform.value && cutPlane.distanceToPoint(h.point) < 0) continue;
    return h;
  }
  return null;
}

let selected = null;
const HL = new THREE.Color(0x3a7bd5);
function select(mesh) {
  clearSelection();
  if (!mesh) return;
  selected = mesh;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  mesh.userData.origMat = mesh.material;
  mesh.material = mats.map((m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; if (c.emissive) c.emissive = HL.clone().multiplyScalar(0.55); return c; });
  if (!Array.isArray(mesh.userData.origMat)) mesh.material = mesh.material[0];
  $('selName').textContent = mesh.name || 'Part';
  $('selChip').hidden = false;
  reportPanel();
  requestRender();
}
function clearSelection() {
  if (selected && selected.userData.origMat) {
    (Array.isArray(selected.material) ? selected.material : [selected.material]).forEach((m) => m.dispose());
    selected.material = selected.userData.origMat;
    delete selected.userData.origMat;
  }
  selected = null;
  $('selChip').hidden = true;
  reportPanel();
  requestRender();
}
$('selChip').addEventListener('click', (e) => {
  const a = e.target.dataset.sel;
  if (!a || !selected) return;
  if (a === 'focus') fitView(null, selected);
  if (a === 'hide') { selected.visible = false; clearSelection(); refreshParts(); }
  if (a === 'isolate') {
    const keep = selected;
    modelRoot.traverse((o) => { if (o.isMesh) o.visible = o === keep; });
    for (let p = keep.parent; p; p = p.parent) p.visible = true;
    fitView(null, keep); refreshParts();
  }
  if (a === 'close') clearSelection();
  requestRender();
});

/* -------------------------------------------------------------- measuring */
function setMeasure(on) {
  measure.active = on;
  $('measurePanel').hidden = !on;
  document.querySelector('[data-act=measure]').classList.toggle('on', on);
  if (on) { closeSheet(); clearSelection(); }
  if (!on) clearMeasure();
  updateMeasureText();
  reportPanel();
}
function clearMeasure() {
  measure.pts = [];
  if (measure.line) { scene.remove(measure.line); measure.line.geometry.dispose(); measure.line = null; }
  $('markers').innerHTML = '';
  updateMeasureText();
  requestRender();
}
function snapPoint(hit, cx, cy) {
  if (!$('snapVerts').checked || !hit.face) return hit.point.clone();
  const pos = hit.object.geometry.attributes.position;
  let best = null, bestD = 22 * 22;
  for (const vi of [hit.face.a, hit.face.b, hit.face.c]) {
    const w = new THREE.Vector3().fromBufferAttribute(pos, vi).applyMatrix4(hit.object.matrixWorld);
    const s = w.clone().project(camera);
    const sx = (s.x + 1) / 2 * window.innerWidth, sy = (1 - s.y) / 2 * window.innerHeight;
    const d = (sx - cx) ** 2 + (sy - cy) ** 2;
    if (d < bestD) { bestD = d; best = w; }
  }
  return best || hit.point.clone();
}
function addMeasurePoint(cx, cy) {
  const hit = pick(cx, cy);
  if (!hit) return;
  const p = snapPoint(hit, cx, cy);
  if (measure.pts.length >= 2) clearMeasure();
  measure.pts.push(p);
  if (measure.pts.length === 2) {
    const g = new THREE.BufferGeometry().setFromPoints(measure.pts);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x4da3ff, depthTest: false, transparent: true }));
    l.renderOrder = 999;
    l.userData.helper = true;
    measure.line = l;
    scene.add(l);
  }
  const mk = $('markers');
  mk.innerHTML = measure.pts.map(() => '<div class="mk"></div>').join('') + (measure.pts.length === 2 ? '<div class="mlabel"></div>' : '');
  updateMeasureText();
  requestRender();
}
function unitLabel() { return model.unit === 'unitless' ? '' : ' ' + model.unit; }
function fmtLen(v) {
  const a = Math.abs(v);
  const d = a === 0 ? 3 : a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : 4;
  return v.toFixed(d);
}
function updateMeasureText() {
  const t = $('measureText');
  const u = unitLabel();
  if (!measure.pts.length) { t.innerHTML = 'Tap a point on the model'; return; }
  const [a, b] = measure.pts;
  if (!b) { t.innerHTML = `P1 (${fmtLen(a.x)}, ${fmtLen(a.y)}, ${fmtLen(a.z)})${u}<br>Tap a second point`; return; }
  const d = b.clone().sub(a);
  t.innerHTML = `<b>${fmtLen(d.length())}${u}</b><br>ΔX ${fmtLen(Math.abs(d.x))} &nbsp; ΔY ${fmtLen(Math.abs(d.y))} &nbsp; ΔZ ${fmtLen(Math.abs(d.z))}`;
  const lbl = document.querySelector('.mlabel');
  if (lbl) lbl.textContent = fmtLen(d.length()) + u;
}
function toScreen(p) {
  const s = p.clone().project(camera);
  return [(s.x + 1) / 2 * window.innerWidth, (1 - s.y) / 2 * window.innerHeight];
}
function updateMarkers() {
  if (!measure.pts.length) return;
  const dots = document.querySelectorAll('#markers .mk');
  measure.pts.forEach((p, i) => { const [x, y] = toScreen(p); if (dots[i]) { dots[i].style.left = x + 'px'; dots[i].style.top = y + 'px'; } });
  const lbl = document.querySelector('.mlabel');
  if (lbl && measure.pts.length === 2) {
    const [x, y] = toScreen(measure.pts[0].clone().add(measure.pts[1]).multiplyScalar(0.5));
    lbl.style.left = x + 'px'; lbl.style.top = y + 'px';
  }
}
$('measureClear').onclick = clearMeasure;
$('measureDone').onclick = () => setMeasure(false);

/* -------------------------------------------------------- tap detection */
let down = null, lastTap = 0, lastTapPos = null, multiTouch = false;
const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary) { multiTouch = true; return; }
  multiTouch = false;
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
  tween = null;
});
el.addEventListener('pointerup', (e) => {
  if (!e.isPrimary || !down || multiTouch) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const dt = performance.now() - down.t;
  down = null;
  if (moved > 10 || dt > 400 || !model.loaded) return;
  const now = performance.now();
  const isDouble = lastTapPos && now - lastTap < 320 && Math.hypot(e.clientX - lastTapPos[0], e.clientY - lastTapPos[1]) < 30;
  lastTap = now; lastTapPos = [e.clientX, e.clientY];
  if (isDouble) {
    // double tap: re-center rotation on the tapped point
    const hit = pick(e.clientX, e.clientY);
    if (hit) {
      const off = hit.point.clone().sub(controls.target);
      animateTo(camera.position.clone().add(off), hit.point.clone());
    }
    return;
  }
  if (measure.active) { addMeasurePoint(e.clientX, e.clientY); return; }
  const hit = pick(e.clientX, e.clientY);
  if (hit) { if (hit.object !== selected) select(hit.object); }
  else clearSelection();
});
el.addEventListener('pointermove', () => requestRender());
el.addEventListener('wheel', () => requestRender(), { passive: true });

/* ------------------------------------------------------------------ sheets */
let sheetKind = null;
function openSheet(kind) {
  if (sheetKind === kind) { closeSheet(); return; }
  if (kind !== 'measure' && measure.active) setMeasure(false);
  sheetKind = kind;
  const titles = { views: 'Views', style: 'Display', section: 'Section view', parts: 'Parts', info: 'Model info', settings: 'Settings' };
  $('sheetTitle').textContent = titles[kind];
  renderSheet();
  $('sheet').hidden = false;
  reportPanel();
}
function closeSheet() { sheetKind = null; $('sheet').hidden = true; reportPanel(); }
$('sheetClose').onclick = closeSheet;
function reportPanel() { if (Android && Android.setPanelOpen) Android.setPanelOpen(!!sheetKind || measure.active || !!selected); }

function seg(name, options, value) {
  return `<div class="seg" data-seg="${name}">${options.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
function chk(name, label, on) { return `<label class="chk"><input type="checkbox" data-chk="${name}" ${on ? 'checked' : ''}> ${label}</label>`; }

function renderSheet() {
  const b = $('sheetBody');
  if (sheetKind === 'views') {
    b.innerHTML = `<div class="grid3">
      <button data-view="top">Top</button><button data-view="front">Front</button><button data-view="right">Right</button>
      <button data-view="bottom">Bottom</button><button data-view="back">Back</button><button data-view="left">Left</button></div>
      <div class="grid3"><button data-view="iso">Isometric</button><button data-view="fit">Fit all</button><button data-view="showall">Show all</button></div>
      <div class="lbl">Projection</div>${seg('ortho', [[false, 'Perspective'], [true, 'Orthographic']], S.ortho)}
      <div class="lbl">Rotation</div>${seg('controls', [['orbit', 'Orbit (turntable)'], ['free', 'Free (trackball)']], S.controls)}`;
  } else if (sheetKind === 'style') {
    b.innerHTML = `${seg('style', [['shaded', 'Shaded'], ['edges', 'Edges'], ['wire', 'Wireframe'], ['xray', 'X-ray']], S.style)}
      ${model.isCad ? '' : chk('smooth', 'Smooth shading (for scans / organic meshes)', S.smooth)}
      ${chk('grid', 'Show grid', S.grid)}${chk('gizmo', 'Show axes', S.gizmo)}
      <div class="lbl">Background</div>${seg('theme', [['dark', 'Dark'], ['light', 'Light']], S.theme)}`;
  } else if (sheetKind === 'section') {
    b.innerHTML = `${chk('sectOn', 'Enable section cut', sect.on)}
      <div class="lbl">Cut plane normal</div>${seg('sectAxis', [['x', 'X'], ['y', 'Y'], ['z', 'Z']], sect.axis)}
      <div class="lbl">Position <span id="sectVal"></span></div>
      <input type="range" id="sectPos" min="0" max="1000" value="${Math.round(sect.pos * 1000)}">
      <div class="btnRow"><button id="sectFlip">Flip side</button><button id="sectCenter">Center</button></div>
      <p class="note">Cut faces show in red.</p>`;
    updateSectVal();
  } else if (sheetKind === 'parts') {
    b.innerHTML = `<ul class="tree" id="treeList"></ul><div class="btnRow"><button id="partsShowAll">Show all</button><button id="partsHideAll">Hide all</button></div>`;
    refreshParts();
  } else if (sheetKind === 'info') {
    b.innerHTML = infoHtml();
  } else if (sheetKind === 'settings') {
    b.innerHTML = `<div class="lbl">Up axis</div>${seg('up', [['z', 'Z up (CAD / 3D print)'], ['y', 'Y up']], S.up)}
      <div class="lbl">STEP / IGES tessellation</div>${seg('quality', [['draft', 'Draft'], ['normal', 'Normal'], ['fine', 'Fine']], S.quality)}
      <div class="lbl">Units for mesh files (STL, OBJ…)</div>${seg('meshUnit', [['mm', 'mm'], ['in', 'inch'], ['m', 'm'], ['unitless', 'none']], S.meshUnit)}
      <p class="note">STEP / IGES are always converted to millimetres. Tessellation changes apply on the next open (or tap Reload).</p>
      <div class="btnRow"><button id="reload">Reload model</button></div>
      <p class="note">PartView · offline, no ads, no tracking. Uses three.js (MIT) and OpenCascade via occt-import-js (LGPL-2.1).</p>`;
  }
}
function updateSectVal() {
  const v = $('sectVal'); if (!v || !model.loaded) return;
  const b = model.box, ax = sect.axis;
  v.textContent = '— ' + sect.axis.toUpperCase() + ' = ' + fmtLen(b.min[ax] + (b.max[ax] - b.min[ax]) * sect.pos) + unitLabel();
}

function infoHtml() {
  if (!model.loaded) return '<p class="note">No model loaded.</p>';
  const box = visibleBox();
  const s = box.getSize(new THREE.Vector3());
  const u = unitLabel();
  const { vol, area } = volumeArea();
  const parts = model.meshes.length;
  const rows = [
    ['File', model.name], ['Format', model.format.toUpperCase()], ['File size', fmtBytes(model.bytes)],
    ['Bodies / meshes', parts.toLocaleString()], ['Triangles', countTris().toLocaleString()],
    ['Size X', fmtLen(s.x) + u], ['Size Y', fmtLen(s.y) + u], ['Size Z', fmtLen(s.z) + u],
    ['Min', `${fmtLen(box.min.x)}, ${fmtLen(box.min.y)}, ${fmtLen(box.min.z)}`],
    ['Max', `${fmtLen(box.max.x)}, ${fmtLen(box.max.y)}, ${fmtLen(box.max.z)}`],
    ['Surface area', fmtLen(area) + (u ? u + '²' : '')],
    ['Volume', fmtLen(Math.abs(vol)) + (u ? u + '³' : '')],
  ];
  if (model.unit === 'mm' && Math.abs(vol) > 0) rows.push(['Volume', (Math.abs(vol) / 1000).toFixed(3) + ' cm³']);
  return `<table class="info">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${esc(String(v))}</td></tr>`).join('')}</table>
    <p class="note">Values cover visible parts. Volume is only meaningful for closed (watertight) solids.${model.isCad ? '' : ' Mesh units are set in Settings.'}</p>`;
}
function volumeArea() {
  let vol = 0, area = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
  for (const m of model.meshes) {
    if (!isVisibleChain(m)) continue;
    m.updateMatrixWorld();
    const g = m.userData.flatGeo || m.geometry;
    const pos = g.attributes.position, idx = g.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
      vol += a.dot(ab.copy(b).cross(c)) / 6;
      area += ab.subVectors(b, a).cross(ac.subVectors(c, a)).length() / 2;
    }
  }
  return { vol, area };
}

let treeRows = [];
function refreshParts() {
  const ul = $('treeList');
  if (!ul || !model.tree) return;
  treeRows = [];
  const walk = (t, depth) => {
    treeRows.push({ t, depth });
    for (const c of t.children) walk(c, depth + 1);
  };
  // skip an unnamed single root level
  let root = model.tree;
  if (root.children.length === 1 && root.children[0].children.length) root = root.children[0];
  if (!root.children.length) treeRows.push({ t: root, depth: 0 });
  else for (const c of root.children) walk(c, 0);
  if (treeRows.length > 3000) treeRows = treeRows.slice(0, 3000);
  ul.innerHTML = treeRows.map(({ t, depth }, i) => {
    const vis = t.obj.visible;
    const grp = t.children.length > 0;
    const sw = !grp && t.obj.userData.swatch ? `<span class="sw" style="background:${t.obj.userData.swatch}"></span>` : '';
    return `<li style="padding-left:${depth * 14}px"><button class="eye ${vis ? '' : 'off'}" data-i="${i}" data-a="eye">${svg(vis ? 'eye' : 'eyeOff')}</button>${sw}<button class="nm ${grp ? 'grp' : ''} ${t.obj === selected ? 'sel' : ''}" data-i="${i}" data-a="sel">${esc(t.name || 'Unnamed')}</button></li>`;
  }).join('');
}
$('sheetBody').addEventListener('click', (e) => {
  const t = e.target.closest('button, input');
  if (!t) return;
  const segEl = t.closest('[data-seg]');
  if (segEl && t.dataset.v !== undefined) {
    const key = segEl.dataset.seg, raw = t.dataset.v;
    const val = raw === 'true' ? true : raw === 'false' ? false : raw;
    segEl.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === t));
    onSetting(key, val);
    return;
  }
  if (t.dataset.view) {
    const v = t.dataset.view;
    if (v === 'fit') fitView(null);
    else if (v === 'showall') { modelRoot.traverse((o) => (o.visible = true)); fitView(null); }
    else fitView(v);
    return;
  }
  if (t.dataset.a) {
    const row = treeRows[+t.dataset.i];
    if (!row) return;
    if (t.dataset.a === 'eye') {
      row.t.obj.visible = !row.t.obj.visible;
      if (!row.t.obj.visible && selected && !isVisibleChain(selected)) clearSelection();
      refreshParts(); requestRender();
    } else {
      const o = row.t.obj;
      if (o.isMesh) { o.visible = true; select(o); } else { clearSelection(); }
      fitView(null, o);
      refreshParts();
    }
    return;
  }
  if (t.id === 'partsShowAll') { modelRoot.traverse((o) => (o.visible = true)); refreshParts(); requestRender(); }
  if (t.id === 'partsHideAll') { model.meshes.forEach((m) => (m.visible = false)); clearSelection(); refreshParts(); requestRender(); }
  if (t.id === 'sectFlip') { sect.flip = !sect.flip; updateCutPlane(); }
  if (t.id === 'sectCenter') { sect.pos = 0.5; $('sectPos').value = 500; updateCutPlane(); updateSectVal(); }
  if (t.id === 'reload' && model.source) { closeSheet(); loadBuffer(model.source.name, model.source.buf, model.source.meta); }
});
$('sheetBody').addEventListener('change', (e) => {
  const c = e.target.dataset.chk;
  if (!c) return;
  const on = e.target.checked;
  if (c === 'sectOn') setSection(on);
  else onSetting(c, on);
});
$('sheetBody').addEventListener('input', (e) => {
  if (e.target.id === 'sectPos') {
    sect.pos = e.target.value / 1000;
    if (!sect.on) { setSection(true); const cb = document.querySelector('[data-chk=sectOn]'); if (cb) cb.checked = true; }
    updateCutPlane(); updateSectVal();
  }
});
document.addEventListener('click', (e) => { // segmented control in section sheet
  const s = e.target.closest('[data-seg=sectAxis] button');
  if (s) { sect.axis = s.dataset.v; updateCutPlane(); updateSectVal(); }
});

function onSetting(key, val) {
  if (key === 'sectAxis') return;
  S[key] = val; saveSettings();
  switch (key) {
    case 'ortho': setProjection(val); break;
    case 'controls': makeControls(); requestRender(); break;
    case 'style': applyStyle(); break;
    case 'smooth': applySmooth(val); break;
    case 'grid': buildGrid(); break;
    case 'gizmo': requestRender(); break;
    case 'theme': document.body.className = val; applyStyle(); buildGrid(); break;
    case 'up': makeControls(); buildGrid(); fitView('iso'); break;
    case 'meshUnit': if (model.loaded && !model.isCad) { model.unit = val; updateMeasureText(); } break;
  }
}

/* ----------------------------------------------------------------- toolbar */
$('toolbar').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'fit') fitView(null);
  else if (a === 'measure') setMeasure(!measure.active);
  else if (a === 'snap') snapshot();
  else openSheet(a);
});
$('btnInfo').onclick = () => model.loaded ? openSheet('info') : toast('Open a model first');
$('btnSettings').onclick = () => openSheet('settings');
$('btnOpen').onclick = openPicker;
$('homeOpen').onclick = openPicker;

function snapshot() {
  render();
  const url = renderer.domElement.toDataURL('image/png');
  const base = (model.name || 'model').replace(/\.[^.]+$/, '');
  if (Android && Android.shareImage) Android.shareImage(url, base + '.png');
  else { const a = document.createElement('a'); a.href = url; a.download = base + '.png'; a.click(); }
}

/* ----------------------------------------------------------- file opening */
function openPicker() {
  if (Android && Android.pickFile) Android.pickFile();
  else $('fileInput').click();
}
$('fileInput').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  showLoading(true, 'Reading ' + f.name + '…');
  const buf = await f.arrayBuffer();
  e.target.value = '';
  loadBuffer(f.name, buf);
});

// called from Android: model bytes are served at /model/<token>
async function openFromApp(token, name) {
  closeSheet();
  showLoading(true, 'Reading ' + name + '…');
  try {
    const r = await fetch('/model/' + encodeURIComponent(token));
    if (!r.ok) throw new Error('Could not read file (' + r.status + ')');
    const buf = await r.arrayBuffer();
    await loadBuffer(name, buf);
  } catch (e) { showLoading(false); toast(e.message); }
}

function renderRecents() {
  let list = [];
  try { list = Android && Android.getRecents ? JSON.parse(Android.getRecents()) : []; } catch (e) {}
  $('recentWrap').hidden = !list.length;
  $('recentList').innerHTML = list.map((r) => `<li><button class="rOpen" data-id="${esc(r.id)}"><span class="rName">${esc(r.name)}</span><span class="rMeta">${esc(r.meta || '')}</span></button><button class="rDel" data-del="${esc(r.id)}">${svg('close')}</button></li>`).join('');
}
$('recentList').addEventListener('click', (e) => {
  const o = e.target.closest('[data-id]'), d = e.target.closest('[data-del]');
  if (d && Android) { Android.removeRecent(d.dataset.del); renderRecents(); }
  else if (o && Android) Android.openRecent(o.dataset.id);
});

/* --------------------------------------------------------------- helpers */
function showLoading(on, text) { $('loading').hidden = !on; if (text) setLoadingText(text); }
function setLoadingText(t) { $('loadingText').textContent = t; }
let toastTimer = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 3200);
}
function fmtBytes(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Back button handling from Android; returns true if something was closed
function back() {
  if (sheetKind) { closeSheet(); return true; }
  if (measure.active) { setMeasure(false); reportPanel(); return true; }
  if (selected) { clearSelection(); reportPanel(); return true; }
  return false;
}

window.PV = { openFromApp, back, renderRecents, loadBuffer, toast, showLoading };

/* ------------------------------------------------------------------- init */
makeControls();
camera.position.set(100, -100, 80);
controls.target.set(0, 0, 0);
controls.update();
resize();
renderRecents();
loop();
if (Android && Android.ready) Android.ready();
