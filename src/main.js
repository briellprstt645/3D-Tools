import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { config } from '../config.js';
import { createTraceMask, removeEdgeBackground, traceSilhouette } from './image-processing.js';
import './styles.css';

const $ = (id) => document.getElementById(id);
const canvas = $('scene-canvas');
const viewport = $('viewport');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#111720');
const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
camera.position.set(5, 4, 7);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.075;

scene.add(new THREE.HemisphereLight(0xe6efff, 0x36323b, 2.1));
const keyLight = new THREE.DirectionalLight(0xfff1d5, 3.1);
keyLight.position.set(4, 7, 6);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0x88aaff, 1.4);
fillLight.position.set(-5, 2, -4);
scene.add(fillLight);

const grid = new THREE.GridHelper(12, 24, 0x35404f, 0x28313d);
grid.position.y = -2.1;
scene.add(grid);

let sourceFile = null;
let sourceBitmap = null;
let model = null;
let baseTexture = null;
let rebuildTimer = null;

function resizeRenderer() {
  const { width, height } = viewport.getBoundingClientRect();
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

new ResizeObserver(resizeRenderer).observe(viewport);
window.addEventListener('resize', resizeRenderer);
resizeRenderer();

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

function setStatus(message, type = '') {
  const status = $('status');
  status.textContent = message;
  status.className = `status${type ? ` ${type}` : ''}`;
}

function setLoading(loading) {
  $('loading-state').hidden = !loading;
}

function formatBytes(bytes) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function disposeModel() {
  if (model) {
    scene.remove(model);
    model.traverse((object) => {
      if (object.isMesh) object.geometry.dispose();
    });
    model = null;
  }
  if (baseTexture) {
    baseTexture.dispose();
    baseTexture = null;
  }
}

function updateStats(geometry, shapeCount) {
  const triangles = geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3;
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  $('triangle-count').textContent = Math.round(triangles).toLocaleString('id-ID');
  $('model-size').textContent = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)}`;
  $('shape-count').textContent = String(shapeCount);
}

function updateRangeLabels() {
  $('threshold-value').value = $('threshold').value;
  $('depth-value').value = (Number($('depth').value) / 100).toFixed(2);
  $('bevel-value').value = (Number($('bevel').value) / 100).toFixed(2);
}

function canvasFromPixels(pixels, width, height) {
  const output = document.createElement('canvas');
  output.width = width;
  output.height = height;
  const context = output.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Browser tidak dapat menyiapkan tekstur gambar.');
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
  return output;
}

function orientRing(points, clockwise) {
  const vectors = points.map(([x, y]) => new THREE.Vector2(x, y));
  const isClockwise = THREE.ShapeUtils.isClockWise(vectors);
  return isClockwise === clockwise ? vectors : vectors.reverse();
}

function makeThreeShapes(contours, traceWidth, traceHeight, worldWidth, worldHeight) {
  const toWorld = ([x, y]) => new THREE.Vector2(
    x / traceWidth * worldWidth - worldWidth / 2,
    worldHeight / 2 - y / traceHeight * worldHeight,
  );
  return contours.map(({ outer, holes }) => {
    const outerPoints = orientRing(outer.map(toWorld), true);
    const shape = new THREE.Shape(outerPoints);
    shape.closePath();
    for (const ring of holes) {
      const holePoints = orientRing(ring.map(toWorld), false);
      const path = new THREE.Path(holePoints);
      path.closePath();
      shape.holes.push(path);
    }
    return shape;
  });
}

function applyTextureUvs(geometry, worldWidth, worldHeight) {
  const positions = geometry.attributes.position;
  const uvs = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    uvs[i * 2] = THREE.MathUtils.clamp((x + worldWidth / 2) / worldWidth, 0, 1);
    uvs[i * 2 + 1] = THREE.MathUtils.clamp((y + worldHeight / 2) / worldHeight, 0, 1);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
}

function buildModel() {
  if (!sourceBitmap) {
    setStatus('Unggah gambar untuk mulai membuat model.');
    return;
  }
  setLoading(true);
  $('model-state').textContent = 'Membangun model';
  disposeModel();
  requestAnimationFrame(() => {
    try {
      const width = sourceBitmap.width;
      const height = sourceBitmap.height;
      const imageCanvas = document.createElement('canvas');
      imageCanvas.width = width;
      imageCanvas.height = height;
      const context = imageCanvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Browser tidak dapat membaca gambar.');
      context.drawImage(sourceBitmap, 0, 0);
      const imageData = context.getImageData(0, 0, width, height);
      const pixels = $('remove-background').checked
        ? removeEdgeBackground(imageData.data, width, height)
        : new Uint8ClampedArray(imageData.data);

      const maxSide = config.maxTraceDimension;
      const factor = Math.min(1, maxSide / Math.max(width, height));
      const traceWidth = Math.max(1, Math.round(width * factor));
      const traceHeight = Math.max(1, Math.round(height * factor));
      const mask = createTraceMask(
        pixels,
        width,
        height,
        traceWidth,
        traceHeight,
        Number($('threshold').value),
      );
      const contours = traceSilhouette(mask, traceWidth, traceHeight);
      if (!contours.length) {
        $('empty-state').hidden = false;
        $('download-button').disabled = true;
        $('model-state').textContent = 'Kontur tidak ditemukan';
        setStatus('Tidak ada bentuk terdeteksi. Coba unggah logo dengan latar transparan.', 'error');
        return;
      }

      const worldScale = 4 / Math.max(width, height);
      const worldWidth = width * worldScale;
      const worldHeight = height * worldScale;
      const shapes = makeThreeShapes(contours, traceWidth, traceHeight, worldWidth, worldHeight);
      const depth = Number($('depth').value) / 100;
      const bevelSize = Math.min(Number($('bevel').value) / 100, depth / 4, Math.min(worldWidth, worldHeight) / 20);
      const geometry = new THREE.ExtrudeGeometry(shapes, {
        depth,
        steps: 1,
        bevelEnabled: bevelSize > 0,
        bevelThickness: bevelSize,
        bevelSize,
        bevelSegments: 2,
        curveSegments: 1,
      });
      geometry.translate(0, 0, -depth / 2);
      applyTextureUvs(geometry, worldWidth, worldHeight);
      baseTexture = new THREE.CanvasTexture(canvasFromPixels(pixels, width, height));
      baseTexture.colorSpace = THREE.SRGBColorSpace;
      baseTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const frontMaterial = new THREE.MeshStandardMaterial({
        map: baseTexture,
        color: 0xffffff,
        metalness: 0.05,
        roughness: 0.55,
        side: THREE.DoubleSide,
      });
      const sideMaterial = new THREE.MeshStandardMaterial({
        color: $('side-color').value,
        metalness: 0.12,
        roughness: 0.48,
      });
      model = new THREE.Mesh(geometry, [frontMaterial, sideMaterial]);
      model.name = sourceFile?.name.replace(/\.[^.]+$/, '') || '3D-Tools Model';
      model.rotation.x = 0;
      scene.add(model);
      $('empty-state').hidden = true;
      $('download-button').disabled = false;
      $('rebuild-button').disabled = false;
      $('model-state').textContent = 'Model siap';
      updateStats(geometry, contours.length);
      fitView();
      setStatus(`Model berhasil dibuat dari ${contours.length} bagian gambar.`, 'success');
    } catch (error) {
      console.error('[3D-Tools] Gagal membangun model:', error);
      $('download-button').disabled = true;
      $('model-state').textContent = 'Gagal membangun model';
      setStatus(error.message || 'Model tidak dapat dibuat dari gambar ini.', 'error');
    } finally {
      setLoading(false);
    }
  });
}

function fitView() {
  if (!model) return;
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  controls.target.copy(center);
  const size = bounds.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z, 1);
  camera.position.set(center.x + radius * 1.45, center.y + radius, center.z + radius * 2.3);
  camera.near = Math.max(0.01, radius / 100);
  camera.far = radius * 100;
  camera.updateProjectionMatrix();
  controls.update();
}

function scheduleBuild() {
  updateRangeLabels();
  if (!sourceBitmap) return;
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(buildModel, 180);
}

async function loadFile(file) {
  if (!file) return;
  const supported = ['image/png', 'image/jpeg', 'image/webp'];
  if (!supported.includes(file.type)) {
    setStatus('Format tidak didukung. Gunakan PNG, JPG, atau WebP.', 'error');
    return;
  }
  if (file.size > config.maxUploadBytes) {
    setStatus('File melebihi batas 15 MB.', 'error');
    return;
  }

  setLoading(true);
  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    try {
      const factor = Math.min(1, config.maxImageDimension / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * factor));
      const height = Math.max(1, Math.round(image.naturalHeight * factor));
      const bitmapCanvas = document.createElement('canvas');
      bitmapCanvas.width = width;
      bitmapCanvas.height = height;
      const context = bitmapCanvas.getContext('2d');
      if (!context) throw new Error('Browser tidak dapat membuka gambar.');
      context.drawImage(image, 0, 0, width, height);
      const bitmapContext = bitmapCanvas.getContext('2d', { willReadFrequently: true });
      const bitmap = new Image();
      bitmap.onload = () => {
        sourceBitmap?.close?.();
        sourceBitmap = bitmap;
        sourceFile = file;
        $('file-preview').hidden = false;
        $('source-preview').src = bitmapCanvas.toDataURL('image/png');
        $('source-name').textContent = file.name;
        $('source-dimensions').textContent = `${image.naturalWidth} × ${image.naturalHeight} px`;
        $('upload-zone').hidden = true;
        $('file-size').textContent = formatBytes(file.size);
        $('empty-state').hidden = true;
        setLoading(false);
        buildModel();
      };
      bitmap.onerror = () => {
        URL.revokeObjectURL(imageUrl);
        setLoading(false);
        setStatus('Browser gagal memuat gambar.', 'error');
      };
      bitmap.src = bitmapCanvas.toDataURL('image/png');
    } catch (error) {
      URL.revokeObjectURL(imageUrl);
      setLoading(false);
      setStatus(error.message || 'Gambar tidak dapat dibaca.', 'error');
    }
    URL.revokeObjectURL(imageUrl);
  };
  image.onerror = () => {
    URL.revokeObjectURL(imageUrl);
    setLoading(false);
    setStatus('Gambar tidak dapat dibuka.', 'error');
  };
  image.src = imageUrl;
}

function resetWorkspace() {
  clearTimeout(rebuildTimer);
  disposeModel();
  sourceBitmap?.close?.();
  sourceBitmap = null;
  sourceFile = null;
  $('file-input').value = '';
  $('file-preview').hidden = true;
  $('upload-zone').hidden = false;
  $('file-size').textContent = 'Belum ada file';
  $('empty-state').hidden = false;
  $('model-state').textContent = 'Menunggu gambar';
  $('download-button').disabled = true;
  $('rebuild-button').disabled = true;
  $('triangle-count').textContent = '—';
  $('model-size').textContent = '—';
  $('shape-count').textContent = '—';
  setStatus('Unggah gambar untuk mulai membuat model.');
}

async function downloadModel() {
  if (!model) return;
  const button = $('download-button');
  button.disabled = true;
  setStatus('Menyiapkan file unduhan…');
  try {
    let blob;
    const format = $('export-format').value;
    if (format === 'glb') {
      const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
      const data = await new GLTFExporter().parseAsync(model, { binary: true });
      blob = new Blob([data], { type: 'model/gltf-binary' });
    } else {
      const { STLExporter } = await import('three/addons/exporters/STLExporter.js');
      const data = new STLExporter().parse(model, { binary: true });
      blob = new Blob([data], { type: 'model/stl' });
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${model.name || '3d-tools-model'}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus(`File ${format.toUpperCase()} berhasil disiapkan.`, 'success');
  } catch (error) {
    console.error('[3D-Tools] Gagal mengekspor model:', error);
    setStatus(error.message || 'Ekspor model gagal.', 'error');
  } finally {
    button.disabled = false;
  }
}

$('upload-zone').addEventListener('click', () => $('file-input').click());
$('file-input').addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  event.target.value = '';
  loadFile(file);
});
$('remove-image').addEventListener('click', resetWorkspace);
$('download-button').addEventListener('click', downloadModel);
$('rebuild-button').addEventListener('click', buildModel);
$('reset-view').addEventListener('click', fitView);
for (const id of ['remove-background', 'threshold', 'depth', 'bevel', 'side-color']) {
  $(id).addEventListener('input', scheduleBuild);
  $(id).addEventListener('change', scheduleBuild);
}

viewport.addEventListener('dragover', (event) => {
  event.preventDefault();
  viewport.classList.add('drag-over');
});
viewport.addEventListener('dragleave', () => viewport.classList.remove('drag-over'));
viewport.addEventListener('drop', (event) => {
  event.preventDefault();
  viewport.classList.remove('drag-over');
  loadFile(event.dataTransfer?.files?.[0]);
});
$('upload-zone').addEventListener('dragover', (event) => event.preventDefault());
$('upload-zone').addEventListener('drop', (event) => {
  event.preventDefault();
  loadFile(event.dataTransfer?.files?.[0]);
});

updateRangeLabels();
