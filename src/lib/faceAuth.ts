// Face Recognition login Admin FMSGA.
// Library @vladmandic/face-api dimuat lazy (dynamic import) agar bundle utama
// tetap ringan; model dimuat dari CDN jsDelivr versi terpaku (pinned).
// Yang disimpan hanya descriptor numerik 128 angka, bukan foto wajah.

export const FACE_MATCH_THRESHOLD = 0.5;
export const FACE_DESCRIPTOR_LENGTH = 128;

const FACE_MODEL_URL =
  'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model';

type FaceApiModule = typeof import('@vladmandic/face-api');

let faceApiPromise: Promise<FaceApiModule> | null = null;

export function loadFaceModels(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = (async () => {
      const faceapi = await import('@vladmandic/face-api');
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(FACE_MODEL_URL),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(FACE_MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(FACE_MODEL_URL),
      ]);
      return faceapi;
    })().catch((err) => {
      // Izinkan percobaan ulang bila model gagal dimuat (mis. jaringan).
      faceApiPromise = null;
      throw err;
    });
  }
  return faceApiPromise;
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
