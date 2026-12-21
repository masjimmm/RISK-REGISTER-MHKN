import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BASE64_LEN = 7_000_000; // ~5 MB raw binary
const MAX_SEARCH_ITEMS = 200;
const MAX_EMBEDDING_CACHE = 1000;

const RISK_CATEGORY_CRITERIA: Record<string, string> = {
  Operational:
    'Gangguan operasional harian, prosedur kerja fasilitas, pemeliharaan gedung, atau kelancaran layanan pendukung rumah sakit.',
  'Clinical/Patient Safety':
    'Risiko yang berdampak langsung pada keselamatan pasien, mutu pelayanan klinis, perawatan medis, atau peralatan medis penunjang hidup.',
  Strategic:
    'Risiko terkait reputasi rumah sakit, pencapaian target strategis manajemen, atau keberlangsungan bisnis jangka panjang.',
  Financial:
    'Risiko kerugian finansial, kerusakan aset bernilai tinggi, pembengkakan biaya perbaikan, atau denda keuangan.',
  'Human Capital':
    'Risiko terkait keselamatan staf, kompetensi sumber daya manusia, ketersediaan tenaga kerja, atau ergonomi pekerja.',
  'Legal/Regulatory':
    'Risiko ketidakpatuhan terhadap peraturan perundang-undangan, akreditasi rumah sakit, perizinan K3/HSE, atau regulasi lingkungan.',
  Technology:
    'Risiko kegagalan sistem teknologi informasi, jaringan komunikasi, otomasi gedung, atau perangkat lunak operasional.',
  Hazard:
    'Risiko bahaya fisik, kebakaran, bencana alam, bahan berbahaya dan beracun, limbah B3, atau potensi kecelakaan kerja fisik di area fasilitas.',
};

const RISK_GROUP_CRITERIA: Record<string, string> = {
  Keselamatan:
    'Keselamatan umum lingkungan rumah sakit, permukaan licin, jatuh, ergonomi, keselamatan pekerja dan pengunjung di area fasilitas.',
  'Keselamatan Kebakaran':
    'Bahaya kebakaran, sistem proteksi kebakaran aktif/pasif, APAR, hidran, sprinkler, alarm kebakaran, jalur evakuasi asap/api.',
  'Pengelolaan Kedaruratan dan Bencana':
    'Kesiapsiagaan tanggap darurat, gempa bumi, banjir, wabah, kegagalan massal, dan rencana evakuasi bencana rumah sakit.',
  Keamanan:
    'Keamanan fisik gedung, kontrol akses, pencurian, kekerasan terhadap staf/pasien, CCTV, dan perlindungan area sensitif.',
  'Konstruksi dan Renovasi':
    'Pekerjaan konstruksi, renovasi, debu/ICRA, bising, getaran, dan keselamatan kontraktor di lingkungan rumah sakit.',
  'Bahan dan Limbah Berbahaya':
    'Pengelolaan bahan kimia B3, gas bertekanan berbahaya, tumpahan bahan kimia, TPS limbah B3 medis/non-medis, dan IPAL.',
  Utilitas:
    'Sistem utilitas vital rumah sakit meliputi listrik, genset, air bersih, HVAC/tata udara, gas medis, lift, dan sistem perpipaan.',
  'Peralatan Medis':
    'Pemeliharaan, kalibrasi, keandalan, dan keselamatan operasional alat kesehatan atau peralatan medis klinis.',
  Lainnya:
    'Risiko fasilitas, dukungan operasional, atau keselamatan rumah sakit lainnya yang berada di luar 8 kelompok utama MFK.',
};

const SEVERITY_RUBRIC: string[] = [
  'Level 1 (Tidak Signifikan): Tidak ada cedera atau hanya pertolongan pertama ringan; tidak mengganggu layanan rumah sakit; kerugian minimal.',
  'Level 2 (Ringan): Cedera ringan yang memerlukan penanganan medis singkat; gangguan operasional sementara berskala kecil.',
  'Level 3 (Sedang): Cedera atau penyakit akibat kerja dengan kehilangan hari kerja; kerusakan fasilitas sedang atau gangguan unit terbatas.',
  'Level 4 (Berat): Cedera berat, rawat inap, atau cacat sebagian; gangguan serius pada layanan kritis rumah sakit atau kerugian aset besar.',
  'Level 5 (Sangat Berat / Katastropik): Kematian, cacat permanen total, insiden keselamatan pasien fatal, kebakaran besar, atau terhentinya operasional rumah sakit.',
];

const LIKELIHOOD_RUBRIC: string[] = [
  'Level 1 (Sangat Jarang): Hampir tidak pernah terjadi; hanya mungkin pada kondisi luar biasa lebih dari 5 tahun sekali.',
  'Level 2 (Jarang): Pernah terjadi sesekali di fasilitas serupa sekitar 1 kali dalam 2 sampai 5 tahun.',
  'Level 3 (Kadang-kadang): Dapat terjadi beberapa kali dalam 1 sampai 2 tahun pada operasional rutin rumah sakit.',
  'Level 4 (Sering): Terjadi berulang beberapa kali dalam setahun pada aktivitas fasilitas atau utilitas.',
  'Level 5 (Hampir Pasti): Sangat mungkin terjadi berulang setiap bulan atau pada sebagian besar pelaksanaan aktivitas harian.',
];

let cachedEmbedClient: GoogleGenAI | null = null;
let cachedDecisionsClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getApiKey(): string {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return '';
  }
  return key;
}

function getEmbedAi(): GoogleGenAI | null {
  const key = getApiKey();
  if (!key) return null;
  if (!cachedEmbedClient || cachedApiKey !== key) {
    cachedApiKey = key;
    cachedEmbedClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedDecisionsClient = new GoogleGenAI({
      apiKey: key,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedEmbedClient;
}

function getDecisionsAi(): GoogleGenAI | null {
  const key = getApiKey();
  if (!key) return null;
  if (!cachedDecisionsClient || cachedApiKey !== key) {
    getEmbedAi();
  }
  return cachedDecisionsClient;
}

// In-memory embedding cache keyed by SHA-256 of normalized risk text
const embeddingCache = new Map<string, number[]>();

function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function setEmbeddingCache(key: string, vec: number[]): void {
  if (embeddingCache.size >= MAX_EMBEDDING_CACHE) {
    const oldestKey = embeddingCache.keys().next().value;
    if (oldestKey) embeddingCache.delete(oldestKey);
  }
  embeddingCache.set(key, vec);
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!Number.isFinite(denom) || denom === 0) return 0;
  return dot / denom;
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

// Basic in-memory sliding-window rate limiter for AI endpoints
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 60;

function apiRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const timestamps = (rateBuckets.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Terlalu banyak permintaan AI dalam satu menit. Silakan coba lagi sebentar.',
    });
    return;
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  next();
}

function clampScore1to5(val: number): 1 | 2 | 3 | 4 | 5 {
  const rounded = Math.round(val);
  if (rounded <= 1) return 1;
  if (rounded === 2) return 2;
  if (rounded === 3) return 3;
  if (rounded === 4) return 4;
  return 5;
}

function extractScoreProbabilities(probabilities: Record<string, number> | undefined, count: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = probabilities?.[String(i)];
    result.push(typeof v === 'number' && Number.isFinite(v) ? v : 0);
  }
  return result;
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(getApiKey()) });
  });

  // 1) Calibrated Risk Scoring, Classification & Priority Triage via gemini-decision-1
  app.post('/api/ai/decision-score', apiRateLimit, async (req: Request, res: Response) => {
    const decisionsAi = getDecisionsAi();
    if (!decisionsAi) {
      res.status(503).json({
        error:
          'Layanan kalibrasi AI belum aktif karena GEMINI_API_KEY belum dikonfigurasi pada server.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const risk = clampString(body?.risk, 3000);
    const penyebab = clampString(body?.penyebab, 3000);
    const impactDescription = clampString(body?.impactDescription, 3000);
    const mitigationPlan = clampString(body?.mitigationPlan, 3000);
    const riskOwner = clampString(body?.riskOwner, 500);
    const currentCategory = clampString(body?.currentCategory, 100);
    const currentGroup = clampString(body?.currentGroup, 100);
    const currentSeverity =
      typeof body?.currentSeverity === 'number' &&
      body.currentSeverity >= 1 &&
      body.currentSeverity <= 5
        ? Math.round(body.currentSeverity)
        : undefined;
    const currentLikelihood =
      typeof body?.currentLikelihood === 'number' &&
      body.currentLikelihood >= 1 &&
      body.currentLikelihood <= 5
        ? Math.round(body.currentLikelihood)
        : undefined;

    if (!risk) {
      res.status(400).json({ error: 'Pernyataan risiko wajib diisi sebelum menjalankan kalibrasi.' });
      return;
    }

    const structuredInput = JSON.stringify({
      instansi: 'MAYAPADA HOSPITAL KUNINGAN',
      unit: 'Facility Management Service dan General Affairs',
      risk,
      penyebab: penyebab || '(Belum diisi)',
      impactDescription: impactDescription || '(Belum diisi)',
      mitigationPlan: mitigationPlan || '(Belum diisi)',
      riskOwner: riskOwner || '(Belum diisi)',
      penilaianSaatIni: {
        riskCategory: currentCategory || undefined,
        riskGroup: currentGroup || undefined,
        severity: currentSeverity,
        likelihood: currentLikelihood,
      },
    });

    try {
      const response = await decisionsAi.decisions.create({
        model: 'gemini-decision-1',
        input: [{ type: 'text', text: structuredInput }],
        questions: {
          is_priority: {
            type: 'noul',
            instructions:
              'Tentukan apakah risiko fasilitas rumah sakit ini layak masuk daftar Risk Priority tahunan Mayapada Hospital Kuningan.',
            criteria: {
              true_description:
                'Layak masuk Risk Priority: memiliki skor inherent risiko minimal Moderate/High (>= 5), atau berpotensi mengganggu keselamatan pasien, keselamatan jiwa/kebakaran, kontinuitas utilitas vital, atau kepatuhan akreditasi rumah sakit.',
              false_description:
                'Non-Prioritas: risiko rendah (skor 1-4) dengan dampak terbatas dan tidak mengancam keselamatan pasien, nyawa, atau operasional vital.',
            },
          },
          risk_category: {
            type: 'choice',
            instructions:
              'Pilih satu Risk Category resmi Hospital Risk Register yang paling tepat menggambarkan risiko fasilitas ini.',
            criteria: RISK_CATEGORY_CRITERIA,
          },
          risk_group: {
            type: 'choice',
            instructions:
              'Pilih satu kelompok pilar MFK (Risk Group) resmi yang paling tepat untuk risiko fasilitas rumah sakit ini.',
            criteria: RISK_GROUP_CRITERIA,
          },
          severity_rubric: {
            type: 'score',
            instructions:
              'Nilai tingkat keparahan dampak (Severity) inherent risiko rumah sakit ini berdasarkan rubrik 5 tingkat dari paling ringan hingga katastropik.',
            criteria: SEVERITY_RUBRIC,
          },
          likelihood_rubric: {
            type: 'score',
            instructions:
              'Nilai tingkat kemungkinan kejadian (Likelihood) inherent risiko rumah sakit ini berdasarkan rubrik 5 tingkat dari sangat jarang hingga hampir pasti.',
            criteria: LIKELIHOOD_RUBRIC,
          },
        },
      });

      const answers = response.answers;
      const priorityAns = answers?.is_priority;
      const categoryAns = answers?.risk_category;
      const groupAns = answers?.risk_group;
      const sevAns = answers?.severity_rubric;
      const likAns = answers?.likelihood_rubric;

      if (
        !priorityAns ||
        priorityAns.type !== 'noul' ||
        !categoryAns ||
        categoryAns.type !== 'choice' ||
        !groupAns ||
        groupAns.type !== 'choice' ||
        !sevAns ||
        sevAns.type !== 'score' ||
        !likAns ||
        likAns.type !== 'score'
      ) {
        res.status(502).json({
          error: 'Respons kalibrasi dari gemini-decision-1 tidak lengkap. Silakan coba lagi.',
        });
        return;
      }

      // score returned by gemini-decision-1 is 0-indexed across criteria (0..4) -> map to 1..5
      const sevExpected1to5 = Math.min(5, Math.max(1, sevAns.score + 1));
      const likExpected1to5 = Math.min(5, Math.max(1, likAns.score + 1));

      const recommendedSeverity = clampScore1to5(sevExpected1to5);
      const recommendedLikelihood = clampScore1to5(likExpected1to5);

      res.json({
        model: 'gemini-decision-1',
        isPriority: {
          recommended: priorityAns.noul >= 0.5,
          probability: Number(priorityAns.noul.toFixed(4)),
          confidence: Number(priorityAns.confidence.toFixed(4)),
        },
        riskCategory: {
          recommended: categoryAns.choice || currentCategory || 'Hazard',
          confidence: Number(categoryAns.confidence.toFixed(4)),
          probabilities: categoryAns.probabilities ?? {},
        },
        riskGroup: {
          recommended: groupAns.choice || currentGroup || 'Keselamatan',
          confidence: Number(groupAns.confidence.toFixed(4)),
          probabilities: groupAns.probabilities ?? {},
        },
        severity: {
          recommended: recommendedSeverity,
          expectedScore: Number(sevExpected1to5.toFixed(2)),
          confidence: Number(sevAns.confidence.toFixed(4)),
          probabilities: extractScoreProbabilities(sevAns.probabilities, SEVERITY_RUBRIC.length),
        },
        likelihood: {
          recommended: recommendedLikelihood,
          expectedScore: Number(likExpected1to5.toFixed(2)),
          confidence: Number(likAns.confidence.toFixed(4)),
          probabilities: extractScoreProbabilities(likAns.probabilities, LIKELIHOOD_RUBRIC.length),
        },
        projectedInherentRisk: recommendedSeverity * recommendedLikelihood,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kesalahan tidak diketahui';
      console.error('[decision-score] Gemini Decisions API error:', msg);
      res.status(502).json({
        error: `Gagal menjalankan kalibrasi keputusan AI: ${msg}`,
      });
    }
  });

  // 2) Semantic & Multimodal Search/Match via gemini-embedding-2 + Cosine Similarity
  app.post('/api/ai/semantic-search', apiRateLimit, async (req: Request, res: Response) => {
    const embedAi = getEmbedAi();
    if (!embedAi) {
      res.status(503).json({
        error:
          'Layanan pencarian semantik belum aktif karena GEMINI_API_KEY belum dikonfigurasi pada server.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const query = clampString(body?.query, 1000);
    const rawImage = body?.image as { data?: unknown; mimeType?: unknown } | undefined;
    const rawItems = body?.items;

    let imagePayload: { data: string; mimeType: string } | null = null;
    if (rawImage && typeof rawImage === 'object') {
      const mimeType = typeof rawImage.mimeType === 'string' ? rawImage.mimeType.trim() : '';
      const data = typeof rawImage.data === 'string' ? rawImage.data.trim() : '';
      if (data) {
        if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
          res.status(400).json({
            error: 'Format gambar harus PNG, JPEG, atau WebP.',
          });
          return;
        }
        if (data.length > MAX_IMAGE_BASE64_LEN) {
          res.status(400).json({
            error: 'Ukuran gambar terlalu besar. Maksimal 5 MB.',
          });
          return;
        }
        if (!/^[A-Za-z0-9+/=]+$/.test(data)) {
          res.status(400).json({
            error: 'Data gambar base64 tidak valid.',
          });
          return;
        }
        imagePayload = { data, mimeType };
      }
    }

    if (!query && !imagePayload) {
      res.status(400).json({
        error: 'Masukkan kata kunci pencarian atau unggah foto bahaya untuk mencari kecocokan.',
      });
      return;
    }

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      res.status(400).json({ error: 'Daftar risiko untuk dicocokkan tidak boleh kosong.' });
      return;
    }

    if (rawItems.length > MAX_SEARCH_ITEMS) {
      res.status(400).json({
        error: `Jumlah maksimum baris untuk pencarian semantik adalah ${MAX_SEARCH_ITEMS}.`,
      });
      return;
    }

    const items: Array<{ uid: string; text: string; hash: string }> = [];
    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') continue;
      const itemObj = raw as { uid?: unknown; text?: unknown };
      const uid = clampString(itemObj.uid, 120);
      const text = clampString(itemObj.text, 2500);
      if (uid && text) {
        items.push({ uid, text, hash: hashText(text) });
      }
    }

    if (items.length === 0) {
      res.status(400).json({ error: 'Tidak ada item risiko yang valid untuk dicocokkan.' });
      return;
    }

    try {
      // Build multimodal or text query parts for gemini-embedding-2
      const queryParts: Array<
        { text: string } | { inlineData: { data: string; mimeType: string } }
      > = [];
      if (query) {
        queryParts.push({ text: query });
      }
      if (imagePayload) {
        queryParts.push({
          inlineData: {
            data: imagePayload.data,
            mimeType: imagePayload.mimeType,
          },
        });
      }

      const queryEmbedResponse = await embedAi.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [{ role: 'user', parts: queryParts }],
      });

      const queryVector = queryEmbedResponse.embeddings?.[0]?.values;
      if (!queryVector || queryVector.length === 0) {
        res.status(502).json({
          error: 'Model gemini-embedding-2 tidak mengembalikan vektor embedding untuk kueri.',
        });
        return;
      }

      // Compute embeddings only for items not already in server cache
      const uncached = items.filter((item) => !embeddingCache.has(item.hash));
      if (uncached.length > 0) {
        const BATCH_SIZE = 32;
        for (let i = 0; i < uncached.length; i += BATCH_SIZE) {
          const batch = uncached.slice(i, i + BATCH_SIZE);
          const batchResponse = await embedAi.models.embedContent({
            model: 'gemini-embedding-2',
            contents: batch.map((b) => b.text),
          });
          const vectors = batchResponse.embeddings ?? [];
          if (vectors.length !== batch.length) {
            res.status(502).json({
              error: 'Jumlah vektor embedding tidak sesuai dengan jumlah data risiko.',
            });
            return;
          }
          batch.forEach((item, idx) => {
            const values = vectors[idx]?.values;
            if (values && values.length > 0) {
              setEmbeddingCache(item.hash, values);
            }
          });
        }
      }

      const matches = items
        .map((item) => {
          const vec = embeddingCache.get(item.hash);
          const similarity = vec ? cosineSimilarity(queryVector, vec) : 0;
          return {
            uid: item.uid,
            similarity: Number(similarity.toFixed(4)),
          };
        })
        .sort((a, b) => b.similarity - a.similarity);

      res.json({
        model: 'gemini-embedding-2',
        mode: imagePayload && query ? 'multimodal' : imagePayload ? 'image' : 'text',
        matches,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kesalahan tidak diketahui';
      console.error('[semantic-search] Gemini Embedding API error:', msg);
      res.status(502).json({
        error: `Gagal menjalankan pencarian semantik AI: ${msg}`,
      });
    }
  });

  // 3) 5-Pillar Risk Register AI Assistant (Auto-Complete & 5-Way Cross-Check via gemini-4-hydrogen)
  const RISK_ASSIST_SYSTEM_INSTRUCTION = [
    'Anda adalah Spesialis Senior Manajemen Risiko Fasilitas & Keselamatan Rumah Sakit (FMS-GA & HSE) di MAYAPADA HOSPITAL KUNINGAN.',
    'Tugas Anda adalah melengkapi dan mengaudit keselarasan 5 pilar Risk Register: RISK (kejadian risiko), PENYEBAB (akar masalah), IMPACT DESCRIPTION (dampak), MITIGATION PLAN (rencana mitigasi), dan MEASUREMENT (Indikator Mutu, Target, Numerator, Denominator).',
    'ATURAN WAJIB ANTI-HALUSINASI (HARUS DIPATUHI 100%):',
    '1. DILARANG mengarang regulasi palsu, nomor dokumen/SOP fiktif, merek alat fiktif, angka statistik fiktif, atau prosedur yang tidak relevan dengan operasional rumah sakit.',
    '2. WAJIB mengacu pada konteks nyata pengelolaan gedung, utilitas rumah sakit (listrik, genset, UPS, gas medis, HVAC, air bersih, IPAL, lift), peralatan medis, bahan & limbah B3, keselamatan kebakaran (APAR, hydrant, sprinkler, alarm, jalur evakuasi), keamanan gedung, renovasi/konstruksi (PCRA/ICRA), dan keselamatan pasien/staf di Mayapada Hospital Kuningan (Divisi FMS-GA & HSE).',
    '3. Gunakan istilah "HSE" untuk keselamatan dan kesehatan kerja rumah sakit. DILARANG menggunakan istilah "K3RS".',
    '4. DILARANG mengarang fakta di luar konteks input pengguna. Pastikan rantai logika sebab-akibat & pengukuran 100% nyambung: PENYEBAB memicu RISK, RISK menimbulkan IMPACT DESCRIPTION, MITIGATION PLAN secara langsung memutus PENYEBAB serta mencegah/mengurangi setiap poin IMPACT DESCRIPTION, dan MEASUREMENT mengukur secara kuantitatif keberhasilan MITIGATION PLAN serta nihilnya kejadian RISK.',
    '5. Format IMPACT DESCRIPTION dan MITIGATION PLAN WAJIB berupa daftar bernomor bersih ("1. ...\\n2. ...\\n3. ...") dalam Bahasa Indonesia profesional, singkat, konkret, dan operasional. DILARANG menggunakan simbol markdown seperti **, *, #, atau bullet strip.',
    '6. Format MEASUREMENT WAJIB mengikuti format baku KPI rumah sakit yang bersih tanpa simbol markdown:\n1. [Nama indikator kepatuhan atau pelaksanaan mitigasi sesuai Mitigation Plan] — Target 100%\nNumerator : Jumlah [aktivitas/petugas/peralatan/ruang/unit yang patuh atau selesai dimitigasi]\nDenominator : Total seluruh [aktivitas/petugas/peralatan/ruang/unit yang dipantau dalam periode berjalan]\n\n2. Tidak ada kejadian [risiko/insiden sesuai kolom RISK] — Target 0 kejadian',
    '7. RISK dan PENYEBAB ditulis dalam 1-2 kalimat lugas, spesifik, dan teknis tanpa simbol markdown.',
  ].join('\n');

  function stripMarkdownAndSanitize(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/\bK3(?:RS|L)\b/gi, 'HSE')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/\r\n/g, '\n')
      .trim();
  }

  function normalizeNumberedList(raw: unknown): string {
    const cleaned = stripMarkdownAndSanitize(raw);
    if (!cleaned) return '';
    const lines = cleaned
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => line.replace(/^(?:[-*•]|\d+[.)])\s*/, '').trim())
      .filter((line) => line.length > 0);
    if (lines.length === 0) return '';
    return lines.map((line, idx) => `${idx + 1}. ${line}`).join('\n');
  }

  function normalizeMeasurementText(raw: unknown): string {
    const cleaned = stripMarkdownAndSanitize(raw);
    if (!cleaned) return '';
    return cleaned
      .replace(/([^\n])\s*(Numerator\s*:)/gi, '$1\n$2')
      .replace(/([^\n])\s*(Denominator\s*:)/gi, '$1\n$2')
      .replace(/([^\n])\s*(2\.\s+Tidak\s+ada\s+kejadian)/gi, '$1\n\n$2')
      .split('\n')
      .map((line) => line.replace(/^\s*[-*•]\s*/, '').trimEnd())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function stripEmptyListPrefix(raw: string): string {
    return raw
      .split('\n')
      .map((line) => line.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim())
      .filter((line) => line.length > 0)
      .join(' ')
      .trim();
  }

  function isMeaningfulPillarInput(raw: string): boolean {
    const core = stripEmptyListPrefix(raw);
    if (!core) return false;
    const words = core.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
    const alphaLen = core.replace(/[^A-Za-zÀ-ÿ]/g, '').length;
    return words.length >= 2 && alphaLen >= 8;
  }

  function isMeaningfulMeasurementInput(raw: string): boolean {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    // Treat default empty template stubs as empty so AI can auto-generate real KPIs
    const withoutTemplateTokens = trimmed
      .replace(/1\.\s*Indikator\s+(kepatuhan|pencapaian)\s+mitigasi\.?/gi, '')
      .replace(/Target\s*100%/gi, '')
      .replace(/Numerator\s*:\s*\.*/gi, '')
      .replace(/Denominator\s*:\s*\.*/gi, '')
      .trim();
    if (!withoutTemplateTokens) return false;
    return isMeaningfulPillarInput(withoutTemplateTokens);
  }

  app.post('/api/ai/risk-assist', apiRateLimit, async (req: Request, res: Response) => {
    const genAi = getEmbedAi();
    if (!genAi) {
      res.status(503).json({
        error:
          'Asisten AI 5 Pilar belum aktif karena GEMINI_API_KEY belum dikonfigurasi pada server.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const mode = clampString(body?.mode, 30);
    const targetField = clampString(body?.targetField, 30);
    const riskCategory = clampString(body?.riskCategory, 80) || 'Hazard';
    const riskGroup = clampString(body?.riskGroup, 80) || 'Keselamatan';
    const risk = clampString(body?.risk, 2500);
    const penyebab = clampString(body?.penyebab, 2500);
    const impactDescription = clampString(body?.impactDescription, 3000);
    const mitigationPlan = clampString(body?.mitigationPlan, 3000);
    const measurement = clampString(body?.measurement, 3000);

    if (mode !== 'complete' && mode !== 'single' && mode !== 'crosscheck') {
      res.status(400).json({ error: 'Mode asisten AI tidak valid.' });
      return;
    }

    const validTargets = new Set([
      'risk',
      'penyebab',
      'impactDescription',
      'mitigationPlan',
      'measurement',
    ]);
    if (mode === 'single' && !validTargets.has(targetField)) {
      res.status(400).json({ error: 'Kolom target asisten AI tidak valid.' });
      return;
    }

    const pillarEntries = [
      { key: 'risk', label: 'RISK', value: risk, filled: isMeaningfulPillarInput(risk) },
      {
        key: 'penyebab',
        label: 'PENYEBAB',
        value: penyebab,
        filled: isMeaningfulPillarInput(penyebab),
      },
      {
        key: 'impactDescription',
        label: 'IMPACT DESCRIPTION',
        value: impactDescription,
        filled: isMeaningfulPillarInput(impactDescription),
      },
      {
        key: 'mitigationPlan',
        label: 'MITIGATION PLAN',
        value: mitigationPlan,
        filled: isMeaningfulPillarInput(mitigationPlan),
      },
      {
        key: 'measurement',
        label: 'MEASUREMENT',
        value: measurement,
        filled: isMeaningfulMeasurementInput(measurement),
      },
    ] as const;

    const meaningfulPillars = pillarEntries.filter((p) => p.filled);

    if (meaningfulPillars.length === 0) {
      res.status(400).json({
        error: 'Input terlalu singkat, mohon tuliskan minimal 1 frasa kejadian atau penyebab',
      });
      return;
    }

    if (mode === 'single') {
      const otherMeaningful = meaningfulPillars.filter((p) => p.key !== targetField);
      if (otherMeaningful.length === 0) {
        res.status(400).json({
          error:
            'Input terlalu singkat, mohon tuliskan minimal 1 frasa kejadian atau penyebab pada kolom lain terlebih dahulu.',
        });
        return;
      }
    }

    if (mode === 'crosscheck' && meaningfulPillars.length < 2) {
      res.status(400).json({
        error:
          'Isi minimal 2 kolom dengan frasa yang jelas sebelum menjalankan Cross-Check Keselarasan AI.',
      });
      return;
    }

    const emptyPillars = pillarEntries.filter((p) => !p.filled).map((p) => p.label);

    if (mode === 'complete' && emptyPillars.length === 0) {
      res.status(400).json({
        error:
          'Kelima kolom sudah terisi. Gunakan tombol Cross-Check Keselarasan AI untuk mengaudit keselarasan isinya.',
      });
      return;
    }

    const contextPayload = JSON.stringify(
      {
        instansi: 'MAYAPADA HOSPITAL KUNINGAN',
        unit: 'FMS-GA & HSE',
        riskCategory,
        riskGroup,
        pillars: {
          risk: pillarEntries[0].filled ? risk : '',
          penyebab: pillarEntries[1].filled ? penyebab : '',
          impactDescription: pillarEntries[2].filled ? impactDescription : '',
          mitigationPlan: pillarEntries[3].filled ? mitigationPlan : '',
          measurement: pillarEntries[4].filled ? measurement : '',
        },
      },
      null,
      2
    );

    try {
      if (mode === 'complete' || mode === 'single') {
        const prompt =
          mode === 'complete'
            ? [
                'Lengkapi HANYA kolom-kolom yang masih kosong dari data 5 pilar risiko rumah sakit berikut agar membentuk rantai sebab-akibat dan indikator pengukuran yang 100% logis, teknis, dan sesuai standar operasional FMS-GA & HSE.',
                'Untuk kolom yang SUDAH terisi, kembalikan isinya apa adanya tanpa mengubah maksud pengguna.',
                'Untuk kolom yang KOSONG, isilah dengan konten nyata dan operasional untuk rumah sakit: IMPACT DESCRIPTION & MITIGATION PLAN berupa daftar bernomor 3-4 poin konkret, dan MEASUREMENT berupa indikator kepatuhan Target 100% (dengan Numerator dan Denominator yang mengukur langsung MITIGATION PLAN) serta indikator 2 Target 0 kejadian sesuai RISK.',
                `Data input:\n${contextPayload}`,
              ].join('\n\n')
            : targetField === 'measurement'
              ? [
                  'Susun kolom target "measurement" berdasarkan MITIGATION PLAN, RISK, dan RISK GROUP pada data berikut.',
                  'Gunakan format baku KPI rumah sakit:\n1. [Nama indikator kepatuhan / pelaksanaan mitigasi sesuai Mitigation Plan] — Target 100%\nNumerator : Jumlah [aktivitas/petugas/peralatan/ruang/unit yang patuh atau selesai dimitigasi]\nDenominator : Total seluruh [aktivitas/petugas/peralatan/ruang/unit yang dipantau dalam periode berjalan]\n\n2. Tidak ada kejadian [risiko/insiden sesuai kolom RISK] — Target 0 kejadian',
                  'Pastikan satuan Numerator dan Denominator konkret, masuk akal, dan mengukur langsung langkah mitigasi. Kembalikan kelima field dalam JSON (field selain measurement kembalikan seperti input aslinya).',
                  `Data input:\n${contextPayload}`,
                ].join('\n\n')
              : [
                  `Fokus menyusun/menyempurnakan kolom target "${targetField}" agar 100% selaras secara sebab-akibat dengan kolom-kolom lain yang sudah terisi pada data berikut.`,
                  'Kembalikan kelima field dalam JSON; kolom selain target kembalikan seperti input aslinya, dan isi kolom target dengan hasil yang presisi, realistis untuk rumah sakit, dan bebas markdown.',
                  `Data input:\n${contextPayload}`,
                ].join('\n\n');

        const response = await genAi.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction: RISK_ASSIST_SYSTEM_INSTRUCTION,
            seed: 42,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                risk: {
                  type: Type.STRING,
                  description:
                    'Pernyataan kejadian risiko spesifik di rumah sakit (1-2 kalimat bersih tanpa markdown).',
                },
                penyebab: {
                  type: Type.STRING,
                  description:
                    'Akar penyebab teknis, perilaku, atau sistem yang langsung memicu risiko.',
                },
                impactDescription: {
                  type: Type.STRING,
                  description:
                    'Daftar bernomor 1., 2., 3. dampak terhadap keselamatan pasien, staf, aset, atau operasional rumah sakit dipisahkan newline.',
                },
                mitigationPlan: {
                  type: Type.STRING,
                  description:
                    'Daftar bernomor 1., 2., 3. langkah pencegahan dan pengendalian nyata FMS-GA & HSE yang menjawab penyebab dan dampak dipisahkan newline.',
                },
                measurement: {
                  type: Type.STRING,
                  description:
                    'Format baku KPI Measurement rumah sakit berisi indikator 1 (Target 100%, Numerator, Denominator sesuai Mitigation Plan) dan indikator 2 (Tidak ada kejadian sesuai Risk, Target 0 kejadian) tanpa markdown.',
                },
                summaryNote: {
                  type: Type.STRING,
                  description: 'Ringkasan 1 kalimat yang menjelaskan keterkaitan 5 pilar yang disusun.',
                },
              },
              required: [
                'risk',
                'penyebab',
                'impactDescription',
                'mitigationPlan',
                'measurement',
                'summaryNote',
              ],
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim()) as {
          risk?: string;
          penyebab?: string;
          impactDescription?: string;
          mitigationPlan?: string;
          measurement?: string;
          summaryNote?: string;
        };

        res.json({
          model: 'gemini-4-hydrogen',
          mode,
          targetField: mode === 'single' ? targetField : undefined,
          filled: {
            risk: stripMarkdownAndSanitize(parsed.risk),
            penyebab: stripMarkdownAndSanitize(parsed.penyebab),
            impactDescription: normalizeNumberedList(parsed.impactDescription),
            mitigationPlan: normalizeNumberedList(parsed.mitigationPlan),
            measurement: normalizeMeasurementText(parsed.measurement),
          },
          summaryNote: stripMarkdownAndSanitize(parsed.summaryNote),
        });
        return;
      }

      // mode === 'crosscheck' (5-Pillar Audit including MEASUREMENT)
      const auditPrompt = [
        'Lakukan AUDIT CROSS-CHECK 5 PILAR secara ketat dan objektif terhadap kelima pilar Risk Register rumah sakit berikut:',
        '1. Cek RISK <-> PENYEBAB: Apakah penyebab benar-benar memicu kejadian risiko tersebut dan tidak melenceng topik?',
        '2. Cek RISK <-> IMPACT DESCRIPTION: Apakah dampak yang tertulis masuk akal, spesifik, dan proporsional untuk fasilitas rumah sakit?',
        '3. Cek PENYEBAB & IMPACT <-> MITIGATION PLAN: Apakah setiap akar penyebab dan poin dampak sudah memiliki langkah mitigasi konkret (tidak ada celah bahaya tanpa solusi)?',
        '4. Cek MITIGATION PLAN <-> MEASUREMENT: Apakah indikator, Target, Numerator, dan Denominator pada MEASUREMENT benar-benar mengukur keberhasilan MITIGATION PLAN (tidak melenceng topik dan satuannya masuk akal seperti jumlah ruang/petugas/peralatan/inspeksi/laporan)?',
        'Jika masih ada kolom yang kosong, nyatakan dengan jelas sebagai celah yang perlu dilengkapi dan berikan rancangan perbaikannya pada objek "revised".',
        'Berikan skor keselarasan 0-100, status ("selaras" jika skor >= 80 dan tidak ada celah kritis; "kurang_nyambung" jika 50-79 atau ada celah; "tidak_selaras" jika < 50 atau kontradiktif), poin koreksi spesifik, dan objek "revised" berisi versi kelima kolom yang sudah diselaraskan 100% bersih tanpa markdown.',
        `Data input:\n${contextPayload}`,
      ].join('\n\n');

      const response = await genAi.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: auditPrompt,
        config: {
          systemInstruction: RISK_ASSIST_SYSTEM_INSTRUCTION,
          seed: 42,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              alignmentScore: {
                type: Type.INTEGER,
                description: 'Skor keselarasan logis 5 pilar dari 0 sampai 100.',
              },
              status: {
                type: Type.STRING,
                description:
                  'Salah satu nilai persis: "selaras", "kurang_nyambung", atau "tidak_selaras".',
              },
              statusLabel: {
                type: Type.STRING,
                description: 'Label ringkas status keselarasan dalam Bahasa Indonesia.',
              },
              checks: {
                type: Type.OBJECT,
                properties: {
                  riskVsPenyebab: {
                    type: Type.OBJECT,
                    properties: {
                      ok: { type: Type.BOOLEAN },
                      note: { type: Type.STRING },
                    },
                    required: ['ok', 'note'],
                  },
                  riskVsImpact: {
                    type: Type.OBJECT,
                    properties: {
                      ok: { type: Type.BOOLEAN },
                      note: { type: Type.STRING },
                    },
                    required: ['ok', 'note'],
                  },
                  mitigationCoverage: {
                    type: Type.OBJECT,
                    properties: {
                      ok: { type: Type.BOOLEAN },
                      note: { type: Type.STRING },
                    },
                    required: ['ok', 'note'],
                  },
                  mitigationVsMeasurement: {
                    type: Type.OBJECT,
                    properties: {
                      ok: { type: Type.BOOLEAN },
                      note: { type: Type.STRING },
                    },
                    required: ['ok', 'note'],
                  },
                },
                required: [
                  'riskVsPenyebab',
                  'riskVsImpact',
                  'mitigationCoverage',
                  'mitigationVsMeasurement',
                ],
              },
              correctionPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'Daftar poin koreksi atau celah spesifik yang ditemukan (kosongkan jika sudah 100% selaras).',
              },
              revised: {
                type: Type.OBJECT,
                properties: {
                  risk: { type: Type.STRING },
                  penyebab: { type: Type.STRING },
                  impactDescription: { type: Type.STRING },
                  mitigationPlan: { type: Type.STRING },
                  measurement: { type: Type.STRING },
                },
                required: [
                  'risk',
                  'penyebab',
                  'impactDescription',
                  'mitigationPlan',
                  'measurement',
                ],
              },
            },
            required: [
              'alignmentScore',
              'status',
              'statusLabel',
              'checks',
              'correctionPoints',
              'revised',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        alignmentScore?: number;
        status?: string;
        statusLabel?: string;
        checks?: {
          riskVsPenyebab?: { ok?: boolean; note?: string };
          riskVsImpact?: { ok?: boolean; note?: string };
          mitigationCoverage?: { ok?: boolean; note?: string };
          mitigationVsMeasurement?: { ok?: boolean; note?: string };
        };
        correctionPoints?: string[];
        revised?: {
          risk?: string;
          penyebab?: string;
          impactDescription?: string;
          mitigationPlan?: string;
          measurement?: string;
        };
      };

      const score = Math.max(0, Math.min(100, Math.round(Number(parsed.alignmentScore ?? 0))));
      const normalizedStatus: 'selaras' | 'kurang_nyambung' | 'tidak_selaras' =
        parsed.status === 'selaras' ||
        parsed.status === 'kurang_nyambung' ||
        parsed.status === 'tidak_selaras'
          ? parsed.status
          : score >= 80
            ? 'selaras'
            : score >= 50
              ? 'kurang_nyambung'
              : 'tidak_selaras';

      const fallbackLabel =
        normalizedStatus === 'selaras'
          ? 'Selaras & Logis'
          : normalizedStatus === 'kurang_nyambung'
            ? 'Kurang Nyambung / Ada Celah'
            : 'Tidak Selaras / Perlu Revisi';

      res.json({
        model: 'gemini-4-hydrogen',
        alignmentScore: score,
        status: normalizedStatus,
        statusLabel: stripMarkdownAndSanitize(parsed.statusLabel) || fallbackLabel,
        checks: {
          riskVsPenyebab: {
            ok: Boolean(parsed.checks?.riskVsPenyebab?.ok),
            note: stripMarkdownAndSanitize(parsed.checks?.riskVsPenyebab?.note),
          },
          riskVsImpact: {
            ok: Boolean(parsed.checks?.riskVsImpact?.ok),
            note: stripMarkdownAndSanitize(parsed.checks?.riskVsImpact?.note),
          },
          mitigationCoverage: {
            ok: Boolean(parsed.checks?.mitigationCoverage?.ok),
            note: stripMarkdownAndSanitize(parsed.checks?.mitigationCoverage?.note),
          },
          mitigationVsMeasurement: {
            ok: Boolean(parsed.checks?.mitigationVsMeasurement?.ok),
            note: stripMarkdownAndSanitize(parsed.checks?.mitigationVsMeasurement?.note),
          },
        },
        correctionPoints: Array.isArray(parsed.correctionPoints)
          ? parsed.correctionPoints.map((pt) => stripMarkdownAndSanitize(pt)).filter(Boolean)
          : [],
        revised: {
          risk: stripMarkdownAndSanitize(parsed.revised?.risk),
          penyebab: stripMarkdownAndSanitize(parsed.revised?.penyebab),
          impactDescription: normalizeNumberedList(parsed.revised?.impactDescription),
          mitigationPlan: normalizeNumberedList(parsed.revised?.mitigationPlan),
          measurement: normalizeMeasurementText(parsed.revised?.measurement),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kesalahan tidak diketahui';
      console.error('[risk-assist] Gemini API error:', msg);
      res.status(502).json({
        error: `Gagal memproses Asisten AI 5 Pilar: ${msg}`,
      });
    }
  });

  // Ensure unmatched /api/* routes always return JSON 404 instead of SPA HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Frontend serving: Vite middleware in development, static dist in production
  if (!IS_PROD) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Risk Register FMSGA] Server aktif di http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('[Risk Register FMSGA] Gagal memulai server:', err);
  process.exit(1);
});
