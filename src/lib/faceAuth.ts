// Face Recognition login Admin FMSGA.
// Library @vladmandic/face-api dimuat lazy (dynamic import) agar bundle utama
// tetap ringan. Model di-host sendiri di /models/v1 (domain aplikasi, cache
// immutable) agar tidak bergantung CDN dan login berikutnya instan dari
// cache browser. File .bin disimpan sebagai teks base64 (.bin.b64) karena
// jalur push repo hanya menerima teks UTF-8; di browser di-decode kembali
// menjadi ArrayBuffer lalu dimuat via loadFromWeightMap. Modelnya persis
// sama dengan sebelumnya (tiny detector + landmark tiny + recognition),
// jadi descriptor yang sudah tersimpan tetap kompatibel.
// Yang disimpan hanya descriptor numerik 128 angka, bukan foto wajah.

export const FACE_MATCH_THRESHOLD = 0.5;
export const FACE_DESCRIPTOR_LENGTH = 128;

const FACE_MODEL_BASE = '/models/v1';
const FACE_MODEL_LOAD_TIMEOUT_MS = 30000;

type FaceApiModule = typeof import('@vladmandic/face-api');

interface FaceModelDef {
  manifest: string;
  // File weights base64; model recognition dipecah beberapa part agar
  // lolos batas ukuran push repo, digabung lagi di browser.
  weightsB64Parts: string[];
  // Ukuran byte kedua file, untuk progres unduhan yang nyata.
  bytes: number;
  net: (faceapi: FaceApiModule) => { loadFromWeightMap: (map: never) => void };
}

const FACE_MODELS: FaceModelDef[] = [
  {
    manifest: 'tiny_face_detector_model-weights_manifest.json',
    weightsB64Parts: ['tiny_face_detector_model.bin.b64'],
    bytes: 3219 + 257764,
    net: (faceapi) => faceapi.nets.tinyFaceDetector,
  },
  {
    manifest: 'face_landmark_68_tiny_model-weights_manifest.json',
    weightsB64Parts: ['face_landmark_68_tiny_model.bin.b64'],
    bytes: 4806 + 102968,
    net: (faceapi) => faceapi.nets.faceLandmark68TinyNet,
  },
  {
    manifest: 'face_recognition_model-weights_manifest.json',
    weightsB64Parts: [
      'face_recognition_model.bin.b64.part00',
      'face_recognition_model.bin.b64.part01',
      'face_recognition_model.bin.b64.part02',
      'face_recognition_model.bin.b64.part03',
    ],
    bytes: 19615 + 8592044,
    net: (faceapi) => faceapi.nets.faceRecognitionNet,
  },
];

const FACE_MODELS_TOTAL_BYTES = FACE_MODELS.reduce((sum, m) => sum + m.bytes, 0);

export interface FaceModelProgress {
  state: 'idle' | 'loading' | 'ready' | 'error';
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

let faceModelProgress: FaceModelProgress = {
  state: 'idle',
  loadedBytes: 0,
  totalBytes: FACE_MODELS_TOTAL_BYTES,
  percent: 0,
};
const progressListeners = new Set<(progress: FaceModelProgress) => void>();

function setFaceModelProgress(patch: Partial<FaceModelProgress>): void {
  const prevPercent = faceModelProgress.percent;
  const prevState = faceModelProgress.state;
  faceModelProgress = { ...faceModelProgress, ...patch };
  faceModelProgress.percent =
    faceModelProgress.state === 'ready'
      ? 100
      : Math.min(
          99,
          Math.floor((faceModelProgress.loadedBytes / faceModelProgress.totalBytes) * 100)
        );
  // Unduhan datang per-chunk kecil; memberi tahu React di tiap chunk membuat
  // HP sibuk render ulang. Cukup saat persen/status berubah.
  if (faceModelProgress.percent !== prevPercent || faceModelProgress.state !== prevState) {
    progressListeners.forEach((listener) => listener(faceModelProgress));
  }
}

export function getFaceModelProgress(): FaceModelProgress {
  return faceModelProgress;
}

export function subscribeFaceModelProgress(
  listener: (progress: FaceModelProgress) => void
): () => void {
  progressListeners.add(listener);
  listener(faceModelProgress);
  return () => {
    progressListeners.delete(listener);
  };
}

async function fetchWithProgress(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Gagal mengunduh model wajah (${response.status}): ${url}`);
  }
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    setFaceModelProgress({
      loadedBytes: faceModelProgress.loadedBytes + buffer.byteLength,
    });
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      setFaceModelProgress({
        loadedBytes: faceModelProgress.loadedBytes + value.byteLength,
      });
    }
  }
  const out = new Uint8Array(received);
  let offset = 0;
  chunks.forEach((chunk) => {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  });
  return out;
}

async function base64ToArrayBuffer(base64: string): Promise<ArrayBuffer> {
  // Decode native browser jauh lebih cepat daripada loop JS per karakter
  // untuk weights recognition yang base64-nya ~8,6 MB.
  const response = await fetch(`data:application/octet-stream;base64,${base64}`);
  return response.arrayBuffer();
}

// Cache hasil decode (bukan base64) di Cache Storage: login berikutnya
// melewati unduhan DAN decode base64, tinggal baca ArrayBuffer lokal.
const FACE_CACHE_NAME = 'fmsga-face-models-v2';

async function readCachedModel(
  model: FaceModelDef
): Promise<{ manifestText: string; weightData: ArrayBuffer } | null> {
  try {
    if (!('caches' in window)) return null;
    const cache = await caches.open(FACE_CACHE_NAME);
    const [manifestRes, weightsRes] = await Promise.all([
      cache.match(`/face-cache/${model.manifest}`),
      cache.match(`/face-cache/${model.manifest}.weights`),
    ]);
    if (!manifestRes || !weightsRes) return null;
    const [manifestText, weightData] = await Promise.all([
      manifestRes.text(),
      weightsRes.arrayBuffer(),
    ]);
    if (!manifestText || weightData.byteLength === 0) return null;
    setFaceModelProgress({
      loadedBytes: faceModelProgress.loadedBytes + model.bytes,
    });
    return { manifestText, weightData };
  } catch {
    return null;
  }
}

function storeCachedModel(
  model: FaceModelDef,
  manifestText: string,
  weightData: ArrayBuffer
): void {
  if (!('caches' in window)) return;
  void caches
    .open(FACE_CACHE_NAME)
    .then((cache) =>
      Promise.all([
        cache.put(`/face-cache/${model.manifest}`, new Response(manifestText)),
        cache.put(
          `/face-cache/${model.manifest}.weights`,
          new Response(weightData.slice(0))
        ),
      ])
    )
    .catch(() => undefined);
}

let faceApiPromise: Promise<FaceApiModule> | null = null;

async function doLoadFaceModels(): Promise<FaceApiModule> {
  setFaceModelProgress({ state: 'loading', loadedBytes: 0 });
  try {
    // Library, unduhan/cache model, dan decode berjalan paralel; tiap model
    // langsung dimuat ke net-nya begitu datanya siap, tidak menunggu model
    // terbesar selesai.
    const importPromise = import('@vladmandic/face-api');
    const decoder = new TextDecoder();
    await Promise.all(
      FACE_MODELS.map(async (model) => {
        const cached = await readCachedModel(model);
        let manifestText: string;
        let weightData: ArrayBuffer;
        if (cached) {
          manifestText = cached.manifestText;
          weightData = cached.weightData;
        } else {
          const [manifestBytes, ...weightsParts] = await Promise.all([
            fetchWithProgress(`${FACE_MODEL_BASE}/${model.manifest}`),
            ...model.weightsB64Parts.map((part) =>
              fetchWithProgress(`${FACE_MODEL_BASE}/${part}`)
            ),
          ]);
          const weightsBytes = new Uint8Array(
            weightsParts.reduce((sum, part) => sum + part.byteLength, 0)
          );
          let weightsOffset = 0;
          weightsParts.forEach((part) => {
            weightsBytes.set(part, weightsOffset);
            weightsOffset += part.byteLength;
          });
          manifestText = decoder.decode(manifestBytes);
          weightData = await base64ToArrayBuffer(decoder.decode(weightsBytes));
          storeCachedModel(model, manifestText, weightData);
        }
        const faceapi = await importPromise;
        const manifest = JSON.parse(manifestText) as Array<{ weights: unknown[] }>;
        const specs = manifest.flatMap((group) => group.weights);
        const weightMap = faceapi.tf.io.decodeWeights(
          weightData,
          specs as Parameters<typeof faceapi.tf.io.decodeWeights>[1]
        );
        model.net(faceapi).loadFromWeightMap(weightMap as never);
      })
    );
    const faceapi = await importPromise;
    // Panaskan backend (kompilasi shader WebGL) sekarang, saat preload,
    // supaya pemindaian pertama tidak menanggungnya. Kegagalan pemanasan
    // tidak menggagalkan login.
    try {
      const warmCanvas = document.createElement('canvas');
      warmCanvas.width = 224;
      warmCanvas.height = 224;
      await faceapi
        .detectSingleFace(
          warmCanvas,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 })
        )
        .withFaceLandmarks(true)
        .withFaceDescriptor();
    } catch {
      // abaikan: pemindaian nyata akan mencoba lagi
    }
    setFaceModelProgress({ state: 'ready', loadedBytes: FACE_MODELS_TOTAL_BYTES });
    return faceapi;
  } catch (err) {
    setFaceModelProgress({ state: 'error' });
    throw err;
  }
}

export function loadFaceModels(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = doLoadFaceModels().catch((err) => {
      // Izinkan percobaan ulang bila model gagal dimuat (mis. jaringan).
      faceApiPromise = null;
      throw err;
    });
  }
  // Batas waktu per pemanggilan: unduhan yang lambat tidak menggantung
  // tanpa akhir. Unduhan di belakang layar tetap berlanjut mengisi cache,
  // jadi Coba Lagi berikutnya biasanya jauh lebih cepat.
  return Promise.race([
    faceApiPromise,
    new Promise<never>((_, reject) => {
      window.setTimeout(
        () => reject(new Error('FACE_MODEL_TIMEOUT')),
        FACE_MODEL_LOAD_TIMEOUT_MS
      );
    }),
  ]);
}

// Panaskan model sedini mungkin (modal Login dibuka / tab Admin dipilih /
// nomor ID diketik) agar saat klik Lanjut Verifikasi Wajah model sudah siap.
export function preloadFaceModels(): void {
  // Hormati mode hemat data: preload hanya optimasi, login tetap memuat
  // model saat benar-benar dibutuhkan.
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  if (connection?.saveData) return;
  loadFaceModels().catch(() => undefined);
}

export interface FaceCapture {
  descriptor: number[];
  score: number;
}

// Canvas kecil dipakai ulang: frame kamera HP sering jauh lebih besar dari
// yang diminta, dan deteksi di frame penuh membuat HP lemot. Descriptor
// tetap dari model recognition yang sama sehingga kompatibel dengan data
// wajah yang sudah tersimpan.
let captureCanvas: HTMLCanvasElement | null = null;

function downscaleFrame(video: HTMLVideoElement): HTMLCanvasElement {
  const targetWidth = 320;
  const scale = targetWidth / Math.max(1, video.videoWidth || targetWidth);
  const targetHeight = Math.max(1, Math.round((video.videoHeight || 240) * scale));
  if (!captureCanvas) captureCanvas = document.createElement('canvas');
  if (captureCanvas.width !== targetWidth) captureCanvas.width = targetWidth;
  if (captureCanvas.height !== targetHeight) captureCanvas.height = targetHeight;
  const ctx = captureCanvas.getContext('2d');
  if (ctx) ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
  return captureCanvas;
}

export async function captureFaceDescriptor(
  video: HTMLVideoElement
): Promise<FaceCapture | null> {
  const faceapi = await loadFaceModels();
  const result = await faceapi
    .detectSingleFace(
      downscaleFrame(video),
      new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 })
    )
    .withFaceLandmarks(true)
    .withFaceDescriptor();
  if (!result) return null;
  return {
    descriptor: Array.from(result.descriptor),
    score: result.detection.score,
  };
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export function isValidFaceDescriptor(raw: unknown): raw is number[] {
  return (
    Array.isArray(raw) &&
    raw.length === FACE_DESCRIPTOR_LENGTH &&
    raw.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

export function averageDescriptors(samples: number[][]): number[] {
  const out = new Array<number>(FACE_DESCRIPTOR_LENGTH).fill(0);
  samples.forEach((sample) => {
    for (let i = 0; i < FACE_DESCRIPTOR_LENGTH; i += 1) {
      out[i] += sample[i] / samples.length;
    }
  });
  return out;
}

// --- Cadangan descriptor di perangkat ini ---
// Dipakai selama Code.gs backend belum di-redeploy dengan kolom
// FACE DESCRIPTOR: pendaftaran wajah tersimpan lokal agar Admin tidak
// terkunci, lalu otomatis diunggah ke Google Sheets setelah backend siap.
export const FACE_DESCRIPTORS_STORAGE_KEY = 'fmsga_mhk_face_descriptors_v1';

function loadLocalFaceMap(): Record<string, number[]> {
  try {
    const raw = localStorage.getItem(FACE_DESCRIPTORS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const map: Record<string, number[]> = {};
    Object.entries(parsed).forEach(([employeeId, descriptor]) => {
      if (isValidFaceDescriptor(descriptor)) map[employeeId] = descriptor;
    });
    return map;
  } catch {
    return {};
  }
}

export function loadLocalFaceDescriptor(employeeId: string): number[] | null {
  return loadLocalFaceMap()[employeeId] || null;
}

export function saveLocalFaceDescriptor(employeeId: string, descriptor: number[]): void {
  try {
    const map = loadLocalFaceMap();
    map[employeeId] = descriptor;
    localStorage.setItem(FACE_DESCRIPTORS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function clearLocalFaceDescriptor(employeeId: string): void {
  try {
    const map = loadLocalFaceMap();
    delete map[employeeId];
    localStorage.setItem(FACE_DESCRIPTORS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}
