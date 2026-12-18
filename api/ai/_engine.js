// Mesin AI Risk Register untuk Vercel Functions.
// Bila GEMINI_API_KEY terpasang di environment Vercel, prompt diteruskan ke
// Gemini. Bila tidak, dipakai mesin lokal berbasis aturan agar tombol AI
// tetap berfungsi. Tidak ada API key yang di-hardcode.
const clamp = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const meaningful = (v) => clamp(v, 3000).replace(/[^a-zA-Z0-9]/g, '').length >= 8;

export function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

async function geminiJson(prompt) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
      }),
    }
  );
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  try { return { model, json: JSON.parse(text) }; } catch { return null; }
}

const GROUP_HINTS = [
  ['Keselamatan Kebakaran', /kebakaran|api|apar|hidran|sprinkler|asap|evakuasi kebakaran/i],
  ['Bahan dan Limbah Berbahaya', /b3|limbah|kimia|tumpahan|ipal|gas bertekanan/i],
  ['Utilitas', /listrik|genset|hvac|tata udara|ac |air bersih|pompa|lift|gas medis|panel|plumbing|pipa/i],
  ['Peralatan Medis', /alat medis|peralatan medis|alkes|kalibrasi|ventilator|monitor pasien/i],
  ['Keamanan', /pencurian|akses|kekerasan|cctv|keamanan|satpam/i],
  ['Konstruksi dan Renovasi', /konstruksi|renovasi|kontraktor|debu|icra|gondola/i],
  ['Pengelolaan Kedaruratan dan Bencana', /gempa|banjir|bencana|wabah|darurat|evakuasi/i],
  ['Keselamatan', /jatuh|terpeleset|kepleset|licin|apd|cedera|kecelakaan|jamur|lembab|lembap/i],
];
const CATEGORY_HINTS = [
  ['Clinical/Patient Safety', /pasien|klinis|medis|infeksi|tindakan/i],
  ['Technology', /sistem informasi|jaringan|aplikasi|data|server|komunikasi/i],
  ['Legal/Regulatory', /peraturan|akreditasi|izin|kepatuhan|regulasi|standar/i],
  ['Financial', /biaya|keuangan|aset|kerugian finansial|klaim|bpjs/i],
  ['Human Capital', /petugas|karyawan|staf|kompetensi|pelatihan/i],
  ['Hazard', /kebakaran|jatuh|licin|cedera|kecelakaan|b3|limbah|gempa|banjir/i],
  ['Operational', /operasional|pemeliharaan|jadwal|layanan|fasilitas/i],
];

function pick(hints, text, fallback) {
  for (const [name, re] of hints) if (re.test(text)) return name;
  return fallback;
}

function fillPillars(p) {
  const risk = clamp(p.risk, 2500);
  const penyebab = clamp(p.penyebab, 2500);
  const group = clamp(p.riskGroup, 80) || 'Keselamatan';
  const subject = (risk || penyebab || `risiko ${group}`).replace(/\.$/, '');
  const filled = {
    risk: risk || `Risiko gangguan keselamatan dan operasional terkait ${group.toLowerCase()} di area rumah sakit`,
    penyebab: penyebab || `Pengendalian dan pemeliharaan terkait ${group.toLowerCase()} belum berjalan konsisten sesuai SOP`,
    impactDescription: clamp(p.impactDescription, 3000) || [
      '1. Cedera atau gangguan keselamatan pasien, staf, dan pengunjung',
      '2. Gangguan operasional dan mutu pelayanan rumah sakit',
      '3. Kerugian finansial dan kerusakan aset/fasilitas',
      '4. Penurunan kredibilitas serta potensi tuntutan hukum',
    ].join('\n'),
    mitigationPlan: clamp(p.mitigationPlan, 3000) || [
      `1. Melakukan inspeksi dan preventive maintenance berkala terkait ${group.toLowerCase()} sesuai checklist dan SOP`,
      '2. Memasang rambu peringatan dan melakukan sosialisasi kepada petugas serta pengguna area',
      '3. Melakukan monitoring dan audit kepatuhan secara berkala oleh unit terkait',
      '4. Menindaklanjuti setiap temuan dan insiden melalui pelaporan serta perbaikan terencana',
    ].join('\n'),
    measurement: clamp(p.measurement, 3000) || [
      `1. Kepatuhan pelaksanaan mitigasi ${group} — Target 100%`,
      'Numerator : Jumlah kegiatan mitigasi yang terlaksana sesuai jadwal dan SOP',
      'Denominator : Total seluruh kegiatan mitigasi yang dipantau dalam periode berjalan',
      '',
      `2. Tidak ada kejadian ${subject.charAt(0).toLowerCase()}${subject.slice(1)} — Target 0 kejadian`,
    ].join('\n'),
  };
  return filled;
}

export async function riskAssist(body) {
  const mode = clamp(body.mode, 30);
  const targetField = clamp(body.targetField, 30);
  const pillars = {
    risk: clamp(body.risk, 2500), penyebab: clamp(body.penyebab, 2500),
    impactDescription: clamp(body.impactDescription, 3000),
    mitigationPlan: clamp(body.mitigationPlan, 3000), measurement: clamp(body.measurement, 3000),
  };
  const filledCount = Object.values(pillars).filter(meaningful).length;
  if (!['complete', 'single', 'crosscheck'].includes(mode)) return [400, { error: 'Mode asisten AI tidak valid.' }];
  if (filledCount === 0) return [400, { error: 'Input terlalu singkat, mohon tuliskan minimal 1 frasa kejadian atau penyebab' }];
  if (mode === 'crosscheck' && filledCount < 2) return [400, { error: 'Isi minimal 2 kolom dengan frasa yang jelas sebelum menjalankan Cross-Check Keselarasan AI.' }];
  if (mode === 'complete' && filledCount === 5) return [400, { error: 'Kelima kolom sudah terisi. Gunakan tombol Cross-Check Keselarasan AI untuk mengaudit keselarasan isinya.' }];

  const ai = await geminiJson(
    `Anda asisten Risk Register rumah sakit. Mode=${mode}, target=${targetField}, kategori=${clamp(body.riskCategory, 80)}, grup=${clamp(body.riskGroup, 80)}. ` +
    `Data 5 pilar: ${JSON.stringify(pillars)}. ` +
    (mode === 'crosscheck'
      ? 'Balas JSON {alignmentScore:number 0-100,status:"selaras"|"kurang_nyambung"|"tidak_selaras",statusLabel:string,checks:{riskVsPenyebab:{ok:boolean,note:string},riskVsImpact:{ok:boolean,note:string},mitigationCoverage:{ok:boolean,note:string},mitigationVsMeasurement:{ok:boolean,note:string}},correctionPoints:string[],revised:{risk,penyebab,impactDescription,mitigationPlan,measurement}} dalam Bahasa Indonesia.'
      : 'Lengkapi hanya kolom kosong, kolom terisi kembalikan apa adanya. Impact dan Mitigation daftar bernomor 3-4 poin. Measurement format KPI Target 100% Numerator/Denominator dan Target 0 kejadian. Balas JSON {risk,penyebab,impactDescription,mitigationPlan,measurement,summaryNote} Bahasa Indonesia tanpa markdown.')
  ).catch(() => null);

  if (mode === 'crosscheck') {
    if (ai?.json?.checks && ai.json.revised) return [200, { model: ai.model, ...ai.json }];
    const words = (s) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
    const overlap = (a, b) => {
      const A = words(a), B = words(b);
      if (!A.size || !B.size) return 0;
      let n = 0; A.forEach((w) => { if (B.has(w)) n++; });
      return n / Math.min(A.size, B.size);
    };
    const revised = fillPillars({ ...pillars, riskGroup: body.riskGroup });
    const checks = {
      riskVsPenyebab: overlap(pillars.risk, pillars.penyebab),
      riskVsImpact: overlap(pillars.risk, pillars.impactDescription),
      mitigationCoverage: overlap(pillars.penyebab + ' ' + pillars.impactDescription, pillars.mitigationPlan),
      mitigationVsMeasurement: overlap(pillars.mitigationPlan, pillars.measurement),
    };
    const notes = {
      riskVsPenyebab: 'Penyebab harus langsung memicu kejadian pada kolom Risk.',
      riskVsImpact: 'Impact harus merupakan akibat nyata dari kejadian pada kolom Risk.',
      mitigationCoverage: 'Mitigation Plan harus menjawab penyebab dan menekan dampak.',
      mitigationVsMeasurement: 'Measurement harus mengukur langsung pelaksanaan Mitigation Plan.',
    };
    const score = Math.round(Object.values(checks).reduce((a, b) => a + Math.min(1, b * 3), 0) / 4 * 100);
    const correctionPoints = Object.entries(checks).filter(([, v]) => v < 0.08).map(([k]) => notes[k]);
    return [200, {
      model: 'mesin-keselarasan-lokal', alignmentScore: score,
      status: score >= 70 ? 'selaras' : score >= 40 ? 'kurang_nyambung' : 'tidak_selaras',
      statusLabel: score >= 70 ? 'Selaras' : score >= 40 ? 'Kurang Nyambung' : 'Tidak Selaras',
      checks: Object.fromEntries(Object.entries(checks).map(([k, v]) => [k, { ok: v >= 0.08, note: v >= 0.08 ? 'Sudah saling terkait.' : notes[k] }])),
      correctionPoints, revised,
    }];
  }

  if (ai?.json?.risk) {
    const { summaryNote, ...filled } = ai.json;
    return [200, { model: ai.model, mode, targetField: targetField || undefined, filled, summaryNote: summaryNote || 'Lima pilar diselaraskan.' }];
  }
  const filled = fillPillars({ ...pillars, riskGroup: body.riskGroup });
  if (mode === 'single' && targetField in filled) {
    // Kolom target disusun ulang dari konteks, kolom lain apa adanya.
    const fresh = fillPillars({ ...pillars, [targetField]: '', riskGroup: body.riskGroup });
    Object.keys(filled).forEach((k) => { filled[k] = k === targetField ? fresh[k] : (pillars[k] || fresh[k]); });
  }
  return [200, {
    model: 'mesin-keselarasan-lokal', mode, targetField: targetField || undefined, filled,
    summaryNote: 'Kolom kosong dilengkapi mengikuti rantai penyebab, risiko, dampak, mitigasi, dan pengukuran.',
  }];
}

export async function decisionScore(body) {
  const text = [body.risk, body.penyebab, body.impactDescription, body.mitigationPlan].map((v) => clamp(v, 2500)).join(' ');
  if (!meaningful(text)) return [400, { error: 'Input terlalu singkat untuk kalibrasi AI.' }];
  const ai = await geminiJson(
    `Kalibrasi risiko rumah sakit dari data: ${JSON.stringify(body)}. Balas JSON {isPriority:{recommended:boolean,probability:number,confidence:number},riskCategory:{recommended:string,confidence:number,probabilities:{}},riskGroup:{recommended:string,confidence:number,probabilities:{}},severity:{recommended:number,expectedScore:number,confidence:number,probabilities:number[]},likelihood:{recommended:number,expectedScore:number,confidence:number,probabilities:number[]},projectedInherentRisk:number}. Kategori salah satu Operational, Clinical/Patient Safety, Strategic, Financial, Human Capital, Legal/Regulatory, Technology, Hazard. Grup salah satu Keselamatan, Keselamatan Kebakaran, Pengelolaan Kedaruratan dan Bencana, Keamanan, Konstruksi dan Renovasi, Bahan dan Limbah Berbahaya, Utilitas, Peralatan Medis, FMSGA Department, FMS, HSE, GA, Lainnya. Severity dan likelihood skala 1-5.`
  ).catch(() => null);
  if (ai?.json?.severity) return [200, { model: ai.model, ...ai.json }];

  const category = pick(CATEGORY_HINTS, text, clamp(body.currentCategory, 80) || 'Operational');
  const group = pick(GROUP_HINTS, text, clamp(body.currentGroup, 80) || 'Lainnya');
  let severity = Number(body.currentSeverity) || 3;
  if (/kematian|fatal|katastropik|kebakaran besar/i.test(text)) severity = 5;
  else if (/cedera berat|rawat inap|kecelakaan|kebakaran|pasien/i.test(text)) severity = Math.max(severity, 4);
  else if (/cedera|gangguan operasional|kerusakan/i.test(text)) severity = Math.max(severity, 3);
  let likelihood = Number(body.currentLikelihood) || 3;
  if (/hampir pasti|setiap bulan|berulang|sering/i.test(text)) likelihood = Math.max(likelihood, 4);
  if (/jarang|luar biasa/i.test(text)) likelihood = Math.min(likelihood, 2);
  const probs = (rec) => [1, 2, 3, 4, 5].map((i) => (i === rec ? 0.6 : Math.abs(i - rec) === 1 ? 0.15 : 0.03));
  const score = severity * likelihood;
  return [200, {
    model: 'mesin-kalibrasi-lokal',
    isPriority: { recommended: score >= 12, probability: score >= 12 ? 0.8 : 0.25, confidence: 0.65 },
    riskCategory: { recommended: category, confidence: 0.7, probabilities: { [category]: 0.7 } },
    riskGroup: { recommended: group, confidence: 0.7, probabilities: { [group]: 0.7 } },
    severity: { recommended: severity, expectedScore: severity, confidence: 0.65, probabilities: probs(severity) },
    likelihood: { recommended: likelihood, expectedScore: likelihood, confidence: 0.65, probabilities: probs(likelihood) },
    projectedInherentRisk: score,
  }];
}

export function semanticSearch(body) {
  const query = clamp(body.query, 2000);
  const items = Array.isArray(body.items) ? body.items.slice(0, 300) : [];
  if (!query && !body.image) return [400, { error: 'Kata kunci pencarian kosong.' }];
  const words = (s) => {
    const m = new Map();
    clamp(s, 6000).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
      .filter((w) => w.length > 2).forEach((w) => m.set(w, (m.get(w) || 0) + 1));
    return m;
  };
  const q = words(query);
  const matches = items.map((it) => {
    const d = words(it.text);
    let dot = 0, nq = 0, nd = 0;
    q.forEach((v, k) => { nq += v * v; dot += v * (d.get(k) || 0); });
    d.forEach((v) => { nd += v * v; });
    return { uid: String(it.uid || ''), similarity: nq && nd ? dot / Math.sqrt(nq * nd) : 0 };
  }).filter((m) => m.uid && m.similarity > 0).sort((a, b) => b.similarity - a.similarity).slice(0, 20);
  return [200, { model: 'mesin-pencarian-lokal', mode: body.image ? 'multimodal' : 'text', matches }];
}
