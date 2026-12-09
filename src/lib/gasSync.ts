import { HospitalWorkbookState } from '../types/riskRegister';

export const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbywZA41Dwky3oeCWtxxMCoMVqW0bi06MdGXSi5BdcioYTd6gm2kBDIY-GhOv6Jc5gElyQ/exec';

export const VALID_ADMIN_PINS = ['666666', '888888'] as const;
export const GAS_URL_STORAGE_KEY = 'hse_mhk_gas_web_app_url_v1';
export const GAS_AUTOSYNC_STORAGE_KEY = 'hse_mhk_gas_autosync_v1';

export function isValidAdminPin(pin: string): boolean {
  const clean = pin.trim();
  return (VALID_ADMIN_PINS as readonly string[]).includes(clean);
}

export function isValidGasUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'script.google.com' ||
        parsed.hostname === 'script.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

export interface GasSyncResult {
  ok: boolean;
  message: string;
  data?: Partial<HospitalWorkbookState>;
  availableYears?: string[];
  timestamp?: string;
}

export async function pushWorkbookToSheets(
  webAppUrl: string,
  pin: string,
  state: HospitalWorkbookState
): Promise<GasSyncResult> {
  if (!isValidGasUrl(webAppUrl)) {
    return {
      ok: false,
      message:
        'URL Web App Google Apps Script tidak valid. Pastikan diawali https://script.google.com/ dan diakhiri /exec.',
    };
  }
  if (!isValidAdminPin(pin)) {
    return { ok: false, message: 'PIN Admin tidak valid.' };
  }

  try {
    const res = await fetch(webAppUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'push',
        pin: pin.trim(),
        tahun: state.metadata.tahun,
        metadata: state.metadata,
        risks: state.risks,
      }),
    });

    const text = await res.text();
    let parsed: { ok?: boolean; message?: string; error?: string; timestamp?: string } = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        message:
          'Respon Apps Script bukan JSON. Pastikan Deploy Web App: Execute as Me & Who has access: Anyone.',
      };
    }

    if (parsed.ok) {
      return {
        ok: true,
        message:
          parsed.message ||
          `Berhasil mengirim 5 sheet Tahun ${state.metadata.tahun} ke Google Sheets.`,
        timestamp: parsed.timestamp || new Date().toLocaleTimeString('id-ID'),
      };
    }

    return {
      ok: false,
      message: parsed.error || parsed.message || 'Gagal menyinkronkan ke Google Sheets.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Gagal terhubung ke Google Apps Script: ${err.message}`
          : 'Gagal terhubung ke Google Apps Script.',
    };
  }
}

export async function pullWorkbookFromSheets(
  webAppUrl: string,
  pin?: string | null,
  tahun?: string
): Promise<GasSyncResult> {
  if (!isValidGasUrl(webAppUrl)) {
    return {
      ok: false,
      message: 'URL Web App Google Apps Script tidak valid.',
    };
  }

  try {
    const sep = webAppUrl.includes('?') ? '&' : '?';
    const pinParam =
      pin && pin.trim() ? `&pin=${encodeURIComponent(pin.trim())}` : '';
    const tahunParam =
      tahun && tahun.trim() ? `&tahun=${encodeURIComponent(tahun.trim())}` : '';
    const url = `${webAppUrl.trim()}${sep}action=pull${tahunParam}${pinParam}&_t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
    });
    const text = await res.text();

    let parsed: {
      ok?: boolean;
      message?: string;
      error?: string;
      availableYears?: string[];
      metadata?: HospitalWorkbookState['metadata'];
      risks?: HospitalWorkbookState['risks'];
      timestamp?: string;
    } = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        message: 'Respon Apps Script bukan JSON. Pastikan akses Web App disetel ke Anyone.',
      };
    }

    if (parsed.ok && Array.isArray(parsed.risks)) {
      const yrLabel = parsed.metadata?.tahun || tahun || '';
      return {
        ok: true,
        message:
          parsed.message ||
          `Berhasil menarik ${parsed.risks.length} risiko${yrLabel ? ` (Tahun ${yrLabel})` : ''} dari Google Sheets.`,
        data: {
          metadata: parsed.metadata,
          risks: parsed.risks,
        },
        availableYears: parsed.availableYears,
        timestamp: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
    }

    return {
      ok: false,
      message: parsed.error || parsed.message || 'Data tidak ditemukan di Google Sheets.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Gagal menarik data dari Google Sheets: ${err.message}`
          : 'Gagal menarik data dari Google Sheets.',
    };
  }
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildConnectHtmlFile(appUrl: string, gasUrl: string): string {
  const safeAppUrl = (appUrl || 'https://riskregistermhkn.vercel.app/').replace(/"/g, '&quot;');
  const safeGasUrl = (gasUrl || DEFAULT_GAS_URL).replace(/"/g, '&quot;');
  return [
    '<!DOCTYPE html>',
    '<html lang="id">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    '  <title>Koneksi Risk Register FMSGA — Mayapada Hospital Kuningan</title>',
    '  <style>',
    "    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }",
    '    body { background: #eef6fc; color: #0f172a; min-height: 100vh; display: flex; flex-direction: column; }',
    '    header { background: linear-gradient(90deg, #003B63 0%, #005A9C 65%, #009E49 100%); color: #fff; padding: 12px 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }',
    '    header h1 { font-size: 15px; font-weight: 700; }',
    '    header p { font-size: 11.5px; opacity: 0.9; }',
    '    .actions { display: flex; gap: 8px; flex-wrap: wrap; }',
    '    .btn { display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border-radius: 10px; font-size: 12px; font-weight: 600; text-decoration: none; border: none; cursor: pointer; }',
    '    .btn-primary { background: #ffffff; color: #003B63; }',
    '    .btn-green { background: #009E49; color: #ffffff; }',
    '    .bar { background: #ffffff; border-bottom: 1px solid #cbd5e1; padding: 8px 20px; font-size: 12px; color: #334155; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }',
    '    .bar code { background: #f1f5f9; padding: 2px 6px; border-radius: 6px; color: #003B63; font-size: 11px; }',
    '    iframe { flex: 1; width: 100%; min-height: calc(100vh - 96px); border: 0; background: #ffffff; }',
    '  </style>',
    '</head>',
    '<body>',
    '  <header>',
    '    <div>',
    '      <h1>RISK REGISTER FMSGA — MAYAPADA HOSPITAL KUNINGAN</h1>',
    '      <p>Portal Integrasi Spreadsheet Google Sheets &amp; Aplikasi Web</p>',
    '    </div>',
    '    <div class="actions">',
    `      <a class="btn btn-primary" href="${safeAppUrl}" target="_blank" rel="noopener">Buka Tab Penuh</a>`,
    `      <a class="btn btn-green" href="${safeGasUrl}?action=pull" target="_blank" rel="noopener">Cek Endpoint Web App</a>`,
    '    </div>',
    '  </header>',
    '  <div class="bar">',
    `    <span><strong>Web App:</strong> <code>${safeAppUrl}</code></span>`,
    `    <span><strong>URL Apps Script (/exec):</strong> <code>${safeGasUrl}</code></span>`,
    '  </div>',
    `  <iframe src="${safeAppUrl}" title="Risk Register FMSGA Mayapada Hospital Kuningan" allow="clipboard-read; clipboard-write"></iframe>`,
    '</body>',
    '</html>',
  ].join('\n');
}

const GOOGLE_APPS_SCRIPT_LINES: string[] = [
  'var VALID_PINS = [\'666666\', \'888888\'];',
];

export const GOOGLE_APPS_SCRIPT_CODE = GOOGLE_APPS_SCRIPT_LINES.join('\n');
