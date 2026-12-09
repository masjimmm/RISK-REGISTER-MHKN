import { HospitalWorkbookState } from '../types/riskRegister';

export const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbywZA41Dwky3oeCWtxxMCoMVqW0bi06MdGXSi5BdcioYTd6gm2kBDIY-GhOv6Jc5gElyQ/exec';

export const VALID_ADMIN_PINS = ['666666', '888888'] as const;
export const GAS_URL_STORAGE_KEY = 'hse_mhk_gas_web_app_url_v3';
export const GAS_AUTOSYNC_STORAGE_KEY = 'hse_mhk_gas_autosync_v3';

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
  const targetUrl = (webAppUrl || DEFAULT_GAS_URL).trim();
  if (!isValidGasUrl(targetUrl)) {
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
    const res = await fetch(targetUrl, {
      method: 'POST',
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
  const targetUrl = (webAppUrl || DEFAULT_GAS_URL).trim();
  if (!isValidGasUrl(targetUrl)) {
    return {
      ok: false,
      message: 'URL Web App Google Apps Script tidak valid.',
    };
  }

  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const pinParam =
      pin && pin.trim() ? `&pin=${encodeURIComponent(pin.trim())}` : '';
    const tahunParam =
      tahun && tahun.trim() ? `&tahun=${encodeURIComponent(tahun.trim())}` : '';
    const url = `${targetUrl}${sep}action=pull${tahunParam}${pinParam}&_t=${Date.now()}`;
    const res = await fetch(url);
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
  '/**',
  ' * ============================================================================',
  ' * GOOGLE APPS SCRIPT (Code.gs) — RISK REGISTER FMSGA (MULTI-TAHUN DALAM 1 FILE)',
  ' * MAYAPADA HOSPITAL KUNINGAN | RISK ASSESSMENT FMSGA',
  ' * ============================================================================',
  ' */',
  '',
  "var VALID_PINS = ['666666', '888888'];",
  '',
  'var DEFAULT_EXEC_URL =',
  "  'https://script.google.com/macros/s/AKfycbywZA41Dwky3oeCWtxxMCoMVqW0bi06MdGXSi5BdcioYTd6gm2kBDIY-GhOv6Jc5gElyQ/exec';",
  '',
  'var RISK_CATEGORIES = [',
  "  'Operational',",
  "  'Clinical/Patient Safety',",
  "  'Strategic',",
  "  'Financial',",
  "  'Human Capital',",
  "  'Legal/Regulatory',",
  "  'Technology',",
  "  'Hazard'",
  '];',
  '',
  'var RISK_GROUPS = [',
  "  'Keselamatan',",
  "  'Keselamatan Kebakaran',",
  "  'Pengelolaan Kedaruratan dan Bencana',",
  "  'Keamanan',",
  "  'Konstruksi dan Renovasi',",
  "  'Bahan dan Limbah Berbahaya',",
  "  'Utilitas',",
  "  'Peralatan Medis',",
  "  'Lainnya'",
  '];',
  '',
  'var GROUP_BANNERS = {',
  "  'Keselamatan': 'KESELAMATAN',",
  "  'Keselamatan Kebakaran': 'KESELAMATAN KEBAKARAN',",
  "  'Pengelolaan Kedaruratan dan Bencana': 'PENGELOLAAN KEDARURATAN DAN BENCANA',",
  "  'Keamanan': 'KEAMANAN',",
  "  'Konstruksi dan Renovasi': 'KONSTRUKSI DAN RENOVASI',",
  "  'Bahan dan Limbah Berbahaya': 'BAHAN DAN LIMBAH BERBAHAYA',",
  "  'Utilitas': 'UTILITAS',",
  "  'Peralatan Medis': 'PERALATAN MEDIS',",
  "  'Lainnya': 'LAINNYA'",
  '};',
  '',
  'function isPinAuthorized_(pin) {',
  "  return VALID_PINS.indexOf(String(pin || '').trim()) !== -1;",
  '}',
  '',
  'function jsonOut_(obj) {',
  '  return ContentService',
  '    .createTextOutput(JSON.stringify(obj))',
  '    .setMimeType(ContentService.MimeType.JSON);',
  '}',
  '',
  'function getOrCreateSheet_(ss, name) {',
  '  var sheet = ss.getSheetByName(name);',
  '  if (!sheet) sheet = ss.insertSheet(name);',
  '  sheet.setFrozenRows(0);',
  '  sheet.setFrozenColumns(0);',
  '  return sheet;',
  '}',
  '',
  'function getRiskFill_(score) {',
  '  var s = Number(score);',
  "  if (!s || s <= 0) return '#FFFFFF';",
  "  if (s >= 12) return '#FEE2E2';",
  "  if (s >= 5) return '#FEF3C7';",
  "  return '#DCFCE7';",
  '}',
  '',
  'function getRiskFontColor_(score) {',
  '  var s = Number(score);',
  "  if (s >= 12) return '#B91C1C';",
  "  if (s >= 5) return '#B45309';",
  "  return '#15803D';",
  '}',
  '',
  'function readYearBundle_(ss, yearSuffix) {',
  "  var suffix = yearSuffix ? (' ' + yearSuffix) : '';",
  "  var wsAll = ss.getSheetByName('Risk Assessment All Risk' + suffix);",
  '  if (!wsAll) return null;',
  '',
  "  var wsPrio = ss.getSheetByName('Risk Assessment Priority' + suffix);",
  "  var wsEvalAll = ss.getSheetByName('Evaluasi Semester 1 All Risk' + suffix);",
  '',
  "  var headerText = wsAll.getRange('A1:F4').getValues().map(function(row) {",
  "    return row.join(' ');",
  "  }).join(' ');",
  '  var tahunMatch = headerText.match(/Tahun\\s*:\\s*(\\d{4})/i) || headerText.match(/\\b(20\\d{2})\\b/);',
  '  var detectedYear = yearSuffix || (tahunMatch ? tahunMatch[1].trim() : String(new Date().getFullYear()));',
  '',
  '  var metadata = {',
  "    namaInstansi: 'MAYAPADA HOSPITAL KUNINGAN',",
  "    unit: 'FMSGA',",
  "    unitFullName: 'Facility Management Service dan General Affairs',",
  '    tahun: detectedYear',
  '  };',
  '',
  '  var prioMap = {};',
  '  if (wsPrio && wsPrio.getLastRow() >= 6) {',
  '    var pVals = wsPrio.getRange(6, 1, wsPrio.getLastRow() - 5, 12).getValues();',
  '    for (var p = 0; p < pVals.length; p++) {',
  "      var pCat = String(pVals[p][1] || '').trim();",
  '      if (!pCat || RISK_CATEGORIES.indexOf(pCat) === -1) continue;',
  "      var pRiskKey = String(pVals[p][2] || '').trim().toLowerCase();",
  '      prioMap[pRiskKey] = {',
  "        measurement: String(pVals[p][9] || '')",
  '      };',
  '    }',
  '  }',
  '',
  '  var evalMap = {};',
  '  if (wsEvalAll && wsEvalAll.getLastRow() >= 7) {',
  '    var eVals = wsEvalAll.getRange(7, 1, wsEvalAll.getLastRow() - 6, 10).getValues();',
  '    for (var k = 0; k < eVals.length; k++) {',
  "      var eCat = String(eVals[k][1] || '').trim();",
  '      if (!eCat || RISK_CATEGORIES.indexOf(eCat) === -1) continue;',
  "      var eRiskKey = String(eVals[k][2] || '').trim().toLowerCase();",
  '      evalMap[eRiskKey] = {',
  "        implementationSem1: String(eVals[k][5] || ''),",
  '        evalSeveritySem1: Number(eVals[k][6]) || 0,',
  '        evalLikelihoodSem1: Number(eVals[k][7]) || 0',
  '      };',
  '    }',
  '  }',
  '',
  '  var risks = [];',
  '  if (wsAll.getLastRow() >= 6) {',
  '    var vals = wsAll.getRange(6, 1, wsAll.getLastRow() - 5, 12).getValues();',
  '    for (var i = 0; i < vals.length; i++) {',
  "      var cat = String(vals[i][1] || '').trim();",
  "      var grp = String(vals[i][2] || '').trim();",
  "      var riskTxt = String(vals[i][3] || '').trim();",
  '      if (!riskTxt || RISK_CATEGORIES.indexOf(cat) === -1) continue;',
  '',
  '      var key = riskTxt.toLowerCase();',
  '      var sev = Math.min(5, Math.max(1, Number(vals[i][6]) || 1));',
  '      var lik = Math.min(5, Math.max(1, Number(vals[i][7]) || 1));',
  '      var pInfo = prioMap[key];',
  "      var eInfo = evalMap[key] || { implementationSem1: '', evalSeveritySem1: 0, evalLikelihoodSem1: 0 };",
  "      var normalizedGrp = grp.toLowerCase() === 'renovasi konstruksi' ? 'Konstruksi dan Renovasi' : grp;",
  '',
  '      risks.push({',
  "        uid: 'fms-' + detectedYear + '-risk-' + (risks.length + 1),",
  '        riskCategory: cat,',
  "        riskGroup: RISK_GROUPS.indexOf(normalizedGrp) !== -1 ? normalizedGrp : 'Keselamatan',",
  '        risk: riskTxt,',
  "        penyebab: String(vals[i][4] || ''),",
  "        impactDescription: String(vals[i][5] || ''),",
  '        severity: sev,',
  '        likelihood: lik,',
  "        mitigationPlan: String(vals[i][9] || ''),",
  "        riskOwner: String(vals[i][10] || ''),",
  '        dueDate: String(vals[i][11] || detectedYear),',
  '        isPriority: Boolean(pInfo),',
  "        measurement: pInfo ? pInfo.measurement : '',",
  '        implementationSem1: eInfo.implementationSem1,',
  '        evalSeveritySem1: eInfo.evalSeveritySem1,',
  '        evalLikelihoodSem1: eInfo.evalLikelihoodSem1',
  '      });',
  '    }',
  '  }',
  '',
  '  return { tahun: detectedYear, metadata: metadata, risks: risks };',
  '}',
  '',
  'function doGet(e) {',
  '  try {',
  '    var params = (e && e.parameter) ? e.parameter : {};',
  '',
  '    if (!params.action && HtmlService) {',
  '      try {',
  "        var template = HtmlService.createTemplateFromFile('Index');",
  '        template.scriptUrl = ScriptApp.getService().getUrl() || DEFAULT_EXEC_URL;',
  '        return template.evaluate()',
  "          .setTitle('Koneksi Risk Register FMSGA — Mayapada Hospital Kuningan')",
  '          .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);',
  '      } catch (htmlErr) {}',
  '    }',
  '',
  '    var ss = SpreadsheetApp.getActiveSpreadsheet();',
  '    var sheets = ss.getSheets();',
  '    var availableYears = [];',
  '',
  '    sheets.forEach(function(sh) {',
  '      var name = sh.getName();',
  '      var m = name.match(/^Risk Assessment All Risk\\s+(20\\d{2})$/i);',
  '      if (m && availableYears.indexOf(m[1]) === -1) availableYears.push(m[1]);',
  '    });',
  '    availableYears.sort();',
  '',
  '    var yearsMap = {};',
  '    availableYears.forEach(function(yr) {',
  '      var b = readYearBundle_(ss, yr);',
  '      if (b) yearsMap[yr] = b;',
  '    });',
  '',
  "    var legacyBundle = readYearBundle_(ss, '');",
  '    if (legacyBundle && !yearsMap[legacyBundle.tahun]) {',
  '      yearsMap[legacyBundle.tahun] = legacyBundle;',
  '      if (availableYears.indexOf(legacyBundle.tahun) === -1) {',
  '        availableYears.push(legacyBundle.tahun);',
  '        availableYears.sort();',
  '      }',
  '    }',
  '',
  '    if (availableYears.length === 0) {',
  '      return jsonOut_({ ok: false, error: \'Belum ada data Risk Assessment di Google Sheets.\' });',
  '    }',
  '',
  "    var requestedYear = String(params.tahun || params.year || '').trim();",
  '    if (requestedYear && !yearsMap[requestedYear]) {',
  '      return jsonOut_({',
  '        ok: true,',
  '        availableYears: availableYears,',
  '        metadata: {',
  "          namaInstansi: 'MAYAPADA HOSPITAL KUNINGAN',",
  "          unit: 'FMSGA',",
  "          unitFullName: 'Facility Management Service dan General Affairs',",
  '          tahun: requestedYear',
  '        },',
  '        risks: [],',
  '        timestamp: new Date().toISOString()',
  '      });',
  '    }',
  '',
  '    var targetYear = requestedYear || availableYears[availableYears.length - 1];',
  '    var activeBundle = yearsMap[targetYear];',
  '',
  '    return jsonOut_({',
  '      ok: true,',
  '      availableYears: availableYears,',
  '      metadata: activeBundle.metadata,',
  '      risks: activeBundle.risks,',
  '      timestamp: new Date().toISOString()',
  '    });',
  '  } catch (err) {',
  '    return jsonOut_({ ok: false, error: String(err) });',
  '  }',
  '}',
  '',
  'function doPost(e) {',
  '  try {',
  '    if (!e || !e.postData || !e.postData.contents) {',
  "      return jsonOut_({ ok: false, error: 'Data POST kosong.' });",
  '    }',
  '',
  '    var payload = JSON.parse(e.postData.contents);',
  '    if (!isPinAuthorized_(payload.pin)) {',
  "      return jsonOut_({ ok: false, error: 'PIN Admin tidak valid.' });",
  '    }',
  '',
  '    var meta = payload.metadata || {',
  "      namaInstansi: 'MAYAPADA HOSPITAL KUNINGAN',",
  "      unit: 'FMSGA',",
  '      tahun: String(new Date().getFullYear())',
  '    };',
  '    var yr = String(payload.tahun || meta.tahun || new Date().getFullYear()).trim();',
  "    var suffix = ' ' + yr;",
  '    var rawRisks = Array.isArray(payload.risks) ? payload.risks : [];',
  '    var ss = SpreadsheetApp.getActiveSpreadsheet();',
  '',
  "    var sAllName = 'Risk Assessment All Risk' + suffix;",
  "    var sConName = 'Consolidated Risk' + suffix;",
  "    var sPrioName = 'Risk Assessment Priority' + suffix;",
  "    var sEvalPrioName = 'Evaluasi Semester 1 Risk Priority' + suffix;",
  "    var sEvalAllName = 'Evaluasi Semester 1 All Risk' + suffix;",
  '',
  '    var grouped = [];',
  '    RISK_GROUPS.forEach(function(g) {',
  '      var list = rawRisks.filter(function(r) { return r.riskGroup === g; });',
  '      if (list.length > 0) grouped.push({ group: g, banner: GROUP_BANNERS[g] || g.toUpperCase(), items: list });',
  '    });',
  '',
  '    var ws1 = getOrCreateSheet_(ss, sAllName);',
  '    ws1.clear();',
  "    ws1.getRange('A1:L1').merge().setValue('RISK ASSESSMENT FMSGA TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws1.getRange('A2:L2').merge().setValue(meta.namaInstansi).setFontWeight('bold').setFontSize(10).setFontColor('#005A9C');",
  "    ws1.getRange('A3:L3').merge().setValue('Tahun : ' + yr).setFontSize(10);",
  '',
  "    var h1 = ['Nomor', 'RISK CATEGORY', 'RISK GROUP', 'RISK', 'PENYEBAB', 'IMPACT DESCRIPTION', 'SEVERITY', 'LIKELIHOOD', 'INHERENT RISK', 'MITIGATION PLAN', 'RISK OWNER', 'DUE DATE'];",
  "    ws1.getRange(6, 1, 1, 12).setValues([h1]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);",
  '',
  '    var r1 = 7;',
  '    var sheet1RowByUid = {};',
  '    grouped.forEach(function(grp) {',
  "      ws1.getRange(r1, 1, 1, 12).merge().setValue(grp.banner).setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold');",
  '      r1++;',
  '      grp.items.forEach(function(item, idx) {',
  '        sheet1RowByUid[item.uid] = r1;',
  '        var score = Number(item.severity) * Number(item.likelihood);',
  '        ws1.getRange(r1, 1, 1, 12).setValues([[',
  '          idx + 1, item.riskCategory, item.riskGroup, item.risk, item.penyebab, item.impactDescription,',
  "          Number(item.severity), Number(item.likelihood), '=G' + r1 + '*H' + r1,",
  '          item.mitigationPlan, item.riskOwner, item.dueDate || yr',
  "        ]]).setVerticalAlignment('middle').setWrap(true);",
  "        ws1.getRange(r1, 9).setBackground(getRiskFill_(score)).setFontColor(getRiskFontColor_(score)).setFontWeight('bold').setHorizontalAlignment('center');",
  "        ws1.getRange(r1, 1).setHorizontalAlignment('center');",
  "        ws1.getRange(r1, 7, 1, 2).setHorizontalAlignment('center');",
  "        ws1.getRange(r1, 12).setHorizontalAlignment('center');",
  '        r1++;',
  '      });',
  '    });',
  '    var lastRow1 = Math.max(7, r1 - 1);',
  '',
  '    var ws2 = getOrCreateSheet_(ss, sConName);',
  '    ws2.clear();',
  "    ws2.getRange('A1:M1').merge().setValue('RISK ASSESSMENT FMSGA TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws2.getRange('A2:M2').merge().setValue(meta.namaInstansi + '  |  Tahun : ' + yr).setFontSize(10);",
  '',
  "    ws2.getRange('A5:F5').merge().setValue('RISK ASSESSMENT FMSGA ' + yr + ' BERDASARKAN RISK CATEGORY').setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');",
  "    ws2.getRange('H5:M5').merge().setValue('RISK ASSESSMENT FMSGA ' + yr + ' BERDASARKAN RISK GROUP').setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');",
  '',
  "    ws2.getRange(6, 1, 1, 6).setValues([['Nomor', 'RISK CATEGORY', 'Total Risks', 'Low', 'Moderate', 'High']]).setFontWeight('bold').setHorizontalAlignment('center');",
  "    ws2.getRange(6, 8, 1, 6).setValues([['Nomor', 'RISK GROUP', 'Total Risks', 'Low', 'Moderate', 'High']]).setFontWeight('bold').setHorizontalAlignment('center');",
  "    ws2.getRange('A6:C6').setBackground('#005A9C').setFontColor('#FFFFFF');",
  "    ws2.getRange('D6').setBackground('#009E49').setFontColor('#FFFFFF');",
  "    ws2.getRange('E6').setBackground('#F59E0B').setFontColor('#0F172A');",
  "    ws2.getRange('F6').setBackground('#DC2626').setFontColor('#FFFFFF');",
  "    ws2.getRange('H6:J6').setBackground('#005A9C').setFontColor('#FFFFFF');",
  "    ws2.getRange('K6').setBackground('#009E49').setFontColor('#FFFFFF');",
  "    ws2.getRange('L6').setBackground('#F59E0B').setFontColor('#0F172A');",
  "    ws2.getRange('M6').setBackground('#DC2626').setFontColor('#FFFFFF');",
  '',
  '    var catRng = "\'" + sAllName + "\'!$B$7:$B$" + lastRow1;',
  '    var grpRng = "\'" + sAllName + "\'!$C$7:$C$" + lastRow1;',
  '    var scrRng = "\'" + sAllName + "\'!$I$7:$I$" + lastRow1;',
  '',
  '    for (var ci = 0; ci < RISK_CATEGORIES.length; ci++) {',
  '      var cr = 7 + ci;',
  '      ws2.getRange(cr, 1, 1, 6).setValues([[',
  '        ci + 1, RISK_CATEGORIES[ci],',
  "        '=SUMPRODUCT((' + catRng + '=B' + cr + ')*1)',",
  "        '=SUMPRODUCT((' + catRng + '=B' + cr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=1)*(' + scrRng + '<=4))',",
  "        '=SUMPRODUCT((' + catRng + '=B' + cr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=5)*(' + scrRng + '<=11))',",
  "        '=SUMPRODUCT((' + catRng + '=B' + cr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=12))'",
  '      ]]);',
  '    }',
  '    for (var gi = 0; gi < RISK_GROUPS.length; gi++) {',
  '      var gr = 7 + gi;',
  '      ws2.getRange(gr, 8, 1, 6).setValues([[',
  '        gi + 1, RISK_GROUPS[gi],',
  "        '=SUMPRODUCT((' + grpRng + '=I' + gr + ')*1)',",
  "        '=SUMPRODUCT((' + grpRng + '=I' + gr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=1)*(' + scrRng + '<=4))',",
  "        '=SUMPRODUCT((' + grpRng + '=I' + gr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=5)*(' + scrRng + '<=11))',",
  "        '=SUMPRODUCT((' + grpRng + '=I' + gr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=12))'",
  '      ]]);',
  '    }',
  '    var catEndRow = 6 + RISK_CATEGORIES.length;',
  '    var catTotRow = catEndRow + 1;',
  '    var grpEndRow = 6 + RISK_GROUPS.length;',
  '    var grpTotRow = grpEndRow + 1;',
  "    ws2.getRange('A' + catTotRow + ':B' + catTotRow).merge().setValue('Total Risks').setFontWeight('bold').setHorizontalAlignment('right');",
  "    ws2.getRange('C' + catTotRow + ':F' + catTotRow).setFormulas([['=SUM(C7:C' + catEndRow + ')', '=SUM(D7:D' + catEndRow + ')', '=SUM(E7:E' + catEndRow + ')', '=SUM(F7:F' + catEndRow + ')']]).setFontWeight('bold').setHorizontalAlignment('center');",
  "    ws2.getRange('H' + grpTotRow + ':I' + grpTotRow).merge().setValue('Total Risks').setFontWeight('bold').setHorizontalAlignment('right');",
  "    ws2.getRange('J' + grpTotRow + ':M' + grpTotRow).setFormulas([['=SUM(J7:J' + grpEndRow + ')', '=SUM(K7:K' + grpEndRow + ')', '=SUM(L7:L' + grpEndRow + ')', '=SUM(M7:M' + grpEndRow + ')']]).setFontWeight('bold').setHorizontalAlignment('center');",
  '',
  '    var ws3 = getOrCreateSheet_(ss, sPrioName);',
  '    ws3.clear();',
  "    ws3.getRange('A1:L1').merge().setValue('RISK ASSESSMENT PRIORITY TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws3.getRange('A2:L2').merge().setValue(meta.namaInstansi + '  |  Tahun : ' + yr).setFontSize(10);",
  "    var h3 = ['Nomor', 'RISK CATEGORY', 'RISK', 'PENYEBAB', 'IMPACT DESCRIPTION', 'SEVERITY', 'LIKELIHOOD', 'INHERENT RISK', 'MITIGATION PLAN', 'MEASUREMENT', 'RISK OWNER', 'DUE DATE'];",
  "    ws3.getRange(6, 1, 1, 12).setValues([h3]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);",
  '',
  '    var r3 = 7;',
  '    grouped.forEach(function(grp) {',
  '      var pItems = grp.items.filter(function(x) { return x.isPriority; });',
  '      if (!pItems.length) return;',
  "      ws3.getRange(r3, 1, 1, 12).merge().setValue(grp.banner).setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold');",
  '      r3++;',
  '      pItems.forEach(function(item, idx) {',
  '        var score = Number(item.severity) * Number(item.likelihood);',
  '        ws3.getRange(r3, 1, 1, 12).setValues([[',
  '          idx + 1, item.riskCategory, item.risk, item.penyebab, item.impactDescription,',
  "          Number(item.severity), Number(item.likelihood), '=F' + r3 + '*G' + r3,",
  "          item.mitigationPlan, item.measurement || '', item.riskOwner, item.dueDate || yr",
  "        ]]).setVerticalAlignment('middle').setWrap(true);",
  "        ws3.getRange(r3, 8).setBackground(getRiskFill_(score)).setFontColor(getRiskFontColor_(score)).setFontWeight('bold').setHorizontalAlignment('center');",
  '        r3++;',
  '      });',
  '    });',
  '',
  '    var ws4 = getOrCreateSheet_(ss, sEvalPrioName);',
  '    ws4.clear();',
  "    ws4.getRange('A1:N1').merge().setValue('EVALUASI SEMESTER 1 RISK PRIORITY TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws4.getRange('A2:N2').merge().setValue(meta.namaInstansi + '  |  Tahun : ' + yr).setFontSize(10);",
  '',
  "    var h4Top = ['Nomor', 'RISK CATEGORY', 'RISK', 'PENYEBAB', 'IMPACT DESCRIPTION', 'SEVERITY', 'LIKELIHOOD', 'INHERENT RISK', 'MITIGATION PLAN', 'MEASUREMENT', 'MONITORING & EVALUASI', '', '', 'ACHIEVEMENTS OF RPN SEMESTER 1'];",
  "    var h4Sub = ['', '', '', '', '', '', '', '', '', '', 'SEVERITY', 'LIKELIHOOD', 'RISK SCORE', ''];",
  "    ws4.getRange(6, 1, 1, 14).setValues([h4Top]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);",
  "    ws4.getRange(7, 1, 1, 14).setValues([h4Sub]).setBackground('#009E49').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');",
  '    for (var col4 = 1; col4 <= 10; col4++) ws4.getRange(6, col4, 2, 1).merge();',
  "    ws4.getRange('K6:M6').merge().setBackground('#007A3D');",
  "    ws4.getRange('N6:N7').merge().setBackground('#005A9C');",
  '',
  '    var r4 = 8;',
  '    grouped.forEach(function(grp) {',
  '      var pItems = grp.items.filter(function(x) { return x.isPriority; });',
  '      if (!pItems.length) return;',
  "      ws4.getRange(r4, 1, 1, 14).merge().setValue(grp.banner).setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold');",
  '      r4++;',
  '      pItems.forEach(function(item, idx) {',
  '        var evaluated = Number(item.evalSeveritySem1) >= 1 && Number(item.evalLikelihoodSem1) >= 1;',
  '        var resScore = evaluated ? Number(item.evalSeveritySem1) * Number(item.evalLikelihoodSem1) : 0;',
  '        ws4.getRange(r4, 1, 1, 14).setValues([[',
  '          idx + 1, item.riskCategory, item.risk, item.penyebab, item.impactDescription,',
  "          Number(item.severity), Number(item.likelihood), '=F' + r4 + '*G' + r4,",
  "          item.mitigationPlan, item.measurement || '',",
  "          evaluated ? Number(item.evalSeveritySem1) : '',",
  "          evaluated ? Number(item.evalLikelihoodSem1) : '',",
  "          '=IF(OR(K' + r4 + '=\"\",L' + r4 + '=\"\"),\"\",K' + r4 + '*L' + r4 + ')',",
  "          '=IF(OR(M' + r4 + '=\"\",H' + r4 + '=0),\"\",(H' + r4 + '-M' + r4 + ')/H' + r4 + ')'",
  "        ]]).setVerticalAlignment('middle').setWrap(true);",
  "        ws4.getRange(r4, 14).setNumberFormat('0%').setHorizontalAlignment('center');",
  '        if (!evaluated) {',
  "          ws4.getRange(r4, 1, 1, 14).setBackground('#FDE68A');",
  '        } else {',
  "          ws4.getRange(r4, 13).setBackground(getRiskFill_(resScore)).setFontColor(getRiskFontColor_(resScore)).setFontWeight('bold').setHorizontalAlignment('center');",
  '        }',
  '        r4++;',
  '      });',
  '    });',
  '',
  '    var ws5 = getOrCreateSheet_(ss, sEvalAllName);',
  '    ws5.clear();',
  "    ws5.getRange('A1:J1').merge().setValue('EVALUASI SEMESTER 1 ALL RISK TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws5.getRange('A2:J2').merge().setValue(meta.namaInstansi + '  |  Tahun : ' + yr).setFontSize(10);",
  '',
  "    var h5Top = ['Nomor', 'RISK CATEGORY', 'RISK', 'PENYEBAB', 'IMPACT DESCRIPTION', 'IMPLEMENTATION OF MITIGATION SEMESTER 1', 'FIRST SEMESTER I RESIDUAL RISK', '', '', 'ACHIEVEMENTS OF RPN SEMESTER 1'];",
  "    var h5Sub = ['', '', '', '', '', '', 'SEVERITY', 'LIKELIHOOD', 'RISK SCORE', ''];",
  "    ws5.getRange(6, 1, 1, 10).setValues([h5Top]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);",
  "    ws5.getRange(7, 1, 1, 10).setValues([h5Sub]).setBackground('#009E49').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');",
  '    for (var col5 = 1; col5 <= 6; col5++) ws5.getRange(6, col5, 2, 1).merge();',
  "    ws5.getRange('G6:I6').merge().setBackground('#007A3D');",
  "    ws5.getRange('J6:J7').merge().setBackground('#005A9C');",
  '',
  '    var r5 = 8;',
  '    grouped.forEach(function(grp) {',
  "      ws5.getRange(r5, 1, 1, 10).merge().setValue(grp.banner).setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold');",
  '      r5++;',
  '      grp.items.forEach(function(item, idx) {',
  '        var evaluated = Number(item.evalSeveritySem1) >= 1 && Number(item.evalLikelihoodSem1) >= 1;',
  '        var resScore = evaluated ? Number(item.evalSeveritySem1) * Number(item.evalLikelihoodSem1) : 0;',
  '        var srcRow = sheet1RowByUid[item.uid] || 7;',
  '        var allRef = "\'" + sAllName + "\'!I" + srcRow;',
  "        var rpnFormula = '=IF(OR(I' + r5 + '=\"\",' + allRef + '=0),\"\",(' + allRef + '-I' + r5 + ')/' + allRef + ')';",
  '        ws5.getRange(r5, 1, 1, 10).setValues([[',
  '          idx + 1, item.riskCategory, item.risk, item.penyebab, item.impactDescription,',
  "          item.implementationSem1 || '',",
  "          evaluated ? Number(item.evalSeveritySem1) : '',",
  "          evaluated ? Number(item.evalLikelihoodSem1) : '',",
  "          '=IF(OR(G' + r5 + '=\"\",H' + r5 + '=\"\"),\"\",G' + r5 + '*H' + r5 + ')',",
  '          rpnFormula',
  "        ]]).setVerticalAlignment('middle').setWrap(true);",
  "        ws5.getRange(r5, 10).setNumberFormat('0%').setHorizontalAlignment('center');",
  '        if (!evaluated) {',
  "          ws5.getRange(r5, 1, 1, 10).setBackground('#FDE68A');",
  '        } else {',
  "          ws5.getRange(r5, 9).setBackground(getRiskFill_(resScore)).setFontColor(getRiskFontColor_(resScore)).setFontWeight('bold').setHorizontalAlignment('center');",
  '        }',
  '        r5++;',
  '      });',
  '    });',
  '',
  '    return jsonOut_({',
  '      ok: true,',
  "      message: 'Berhasil menyinkronkan 5 sheet Tahun ' + yr + ' berisi ' + rawRisks.length + ' risiko ke Google Sheets.',",
  '      timestamp: new Date().toISOString()',
  '    });',
  '  } catch (err) {',
  '    return jsonOut_({ ok: false, error: String(err) });',
  '  }',
  '}',
];

export const GOOGLE_APPS_SCRIPT_CODE = GOOGLE_APPS_SCRIPT_LINES.join('\n');
