import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  ImagePlus,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { MAYAPADA_LOGO_DATA_URL } from '../assets/mayapadaLogo';
import {
  PDF_CONFIG_STORAGE_KEY,
  PdfExportConfig,
  PdfSignatureBlock,
  createDefaultPdfConfig,
  createDefaultPdfSignatures,
} from '../assets/defaultSignatures';
import {
  ComputedHospitalRisk,
  DocumentMetadata,
  RiskLevel,
} from '../types/riskRegister';
import {
  DashboardAnalytics,
  formatPercent,
  groupComputedRisks,
} from '../lib/riskEngine';
import {
  PDF_SCOPE_OPTIONS,
  PdfSheetScope,
  SHEET_SUBTITLE_MAP,
  exportHospitalPdfDocument,
} from '../lib/hospitalPdfExport';

interface PdfPreviewModalProps {
  open: boolean;
  initialScope: PdfSheetScope;
  metadata: DocumentMetadata;
  risks: ComputedHospitalRisk[];
  analytics: DashboardAnalytics;
  onClose: () => void;
  onToast: (msg: string) => void;
  onBrowserPrintCurrent: () => void;
  onBrowserPrintFull: () => void;
}

export function loadSavedPdfConfig(metadata: DocumentMetadata): PdfExportConfig {
  const defaults = createDefaultPdfConfig({
    namaInstansi: metadata.namaInstansi,
    tahun: metadata.tahun,
    unitLabel: '',
  });

  try {
    const raw = localStorage.getItem(PDF_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PdfExportConfig>;
    const defaultSigs = createDefaultPdfSignatures();
    const savedSigs = Array.isArray(parsed.signatures) ? parsed.signatures : defaultSigs;

    const normalizedSigs: PdfSignatureBlock[] = defaultSigs.map((def, idx) => {
      const match = savedSigs.find((s) => s?.id === def.id) ?? savedSigs[idx];
      if (!match) return def;
      return {
        id: def.id,
        defaultBadge: def.defaultBadge,
        enabled: typeof match.enabled === 'boolean' ? match.enabled : def.enabled,
        roleLabel: typeof match.roleLabel === 'string' ? match.roleLabel.replace(/\bK3(?:RS|L)\b/gi, 'HSE') : def.roleLabel,
        name: typeof match.name === 'string' ? match.name.replace(/\bK3(?:RS|L)\b/gi, 'HSE') : def.name,
        title: typeof match.title === 'string' ? match.title.replace(/\bK3(?:RS|L)\b/gi, 'HSE') : def.title,
        imageDataUrl:
          match.imageDataUrl === null
            ? null
            : typeof match.imageDataUrl === 'string' && match.imageDataUrl.startsWith('data:image/')
              ? match.imageDataUrl
              : def.imageDataUrl,
      };
    });

    const rawDocTitle =
      typeof parsed.docTitle === 'string' && parsed.docTitle.trim()
        ? parsed.docTitle.replace(/\bK3(?:RS|L)\b/gi, 'HSE')
        : defaults.docTitle;
    const normalizedDocTitle = /CONSOLIDATED\s+RISK\s+ASSESSMENT\s+FMS-GA/i.test(rawDocTitle)
      ? 'RISK ASSESSMENT FMSGA'
      : rawDocTitle;

    const rawUnit =
      typeof parsed.unitLabel === 'string' ? parsed.unitLabel.replace(/\bK3(?:RS|L)\b/gi, 'HSE') : '';
    const cleanedUnit = /^Unit\s*:/i.test(rawUnit.trim()) ? '' : rawUnit;

    return {
      namaInstansi:
        typeof parsed.namaInstansi === 'string' && parsed.namaInstansi.trim()
          ? parsed.namaInstansi.replace(/\bK3(?:RS|L)\b/gi, 'HSE')
          : defaults.namaInstansi,
      docTitle: normalizedDocTitle,
      unitLabel: cleanedUnit,
      tahun: metadata.tahun || defaults.tahun,
      signatures: normalizedSigs,
    };
  } catch {
    return defaults;
  }
}

/**
 * Converts an uploaded PNG/JPG/WebP signature image into a clean transparent RGBA PNG DataURL
 * by gently removing near-white paper backgrounds so there is never a gray box in PDF or preview.
 */
function processSignatureUploadToTransparentPng(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar tanda tangan.'));
    reader.onload = () => {
      const rawUrl = String(reader.result ?? '');
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tanda tangan tidak didukung.'));
      img.onload = () => {
        const maxWidth = 520;
        const maxHeight = 200;
        const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }

        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a === 0) continue;

          // Remove near-white paper background pixels smoothly
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const maxCh = Math.max(r, g, b);
          const minCh = Math.min(r, g, b);
          const saturation = maxCh - minCh;

          if (lum > 236 && saturation < 24) {
            data[i + 3] = 0;
          } else if (lum > 205 && saturation < 26) {
            const fade = Math.max(0, Math.min(1, (236 - lum) / 31));
            data[i + 3] = Math.round(a * fade);
          }
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function getPreviewBadgeClass(level: RiskLevel | null): string {
  if (level === 'High') return 'bg-[#DC2626] text-white';
  if (level === 'Moderate') return 'bg-[#F59E0B] text-slate-900';
  if (level === 'Low') return 'bg-[#009E49] text-white';
  return 'bg-slate-100 text-slate-500';
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  open,
  initialScope,
  metadata,
  risks,
  analytics,
  onClose,
  onToast,
  onBrowserPrintCurrent,
  onBrowserPrintFull,
}) => {
  const [scope, setScope] = useState<PdfSheetScope>(initialScope);
  const [config, setConfig] = useState<PdfExportConfig>(() => loadSavedPdfConfig(metadata));
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (open) {
      setScope(initialScope);
      setConfig((prev) => ({ ...prev, tahun: metadata.tahun }));
    }
  }, [open, initialScope, metadata.tahun]);

  useEffect(() => {
    try {
      localStorage.setItem(PDF_CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota errors
    }
  }, [config]);

  const activeSignatures = useMemo(
    () => config.signatures.filter((s) => s.enabled),
    [config.signatures]
  );

  const groupedAll = useMemo(() => groupComputedRisks(risks), [risks]);
  const priorityRisks = useMemo(() => risks.filter((r) => r.isPriority), [risks]);
  const groupedPriority = useMemo(() => groupComputedRisks(priorityRisks), [priorityRisks]);

  if (!open) return null;

  const updateSignature = (id: string, patch: Partial<PdfSignatureBlock>) => {
    setConfig((prev) => ({
      ...prev,
      signatures: prev.signatures.map((sig) =>
        sig.id === id ? { ...sig, ...patch } : sig
      ),
    }));
  };

  const handleUploadSignatureImage = async (
    id: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const transparentPng = await processSignatureUploadToTransparentPng(file);
      updateSignature(id, { imageDataUrl: transparentPng });
      onToast('Gambar tanda tangan diperbarui dengan latar transparan.');
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Gagal memproses gambar tanda tangan.'
      );
    }
  };

  const handleResetDefaults = () => {
    const reset = createDefaultPdfConfig({
      namaInstansi: metadata.namaInstansi,
      tahun: metadata.tahun,
      unitLabel: '',
    });
    setConfig(reset);
    try {
      localStorage.removeItem(PDF_CONFIG_STORAGE_KEY);
    } catch {
      // ignore
    }
    onToast('Pengaturan kop & 3 tanda tangan dikembalikan ke bawaan resmi.');
  };

  const handleDownloadPdf = () => {
    setDownloading(true);
    window.setTimeout(() => {
      try {
        exportHospitalPdfDocument({
          scope,
          config,
          risks,
          analytics,
        });
        onToast('File PDF vektor tajam berhasil diunduh.');
      } catch (err) {
        console.error('PDF export error:', err);
        onToast('Gagal membuat file PDF. Coba ulangi.');
      } finally {
        setDownloading(false);
      }
    }, 60);
  };

  const previewSheetSubtitle =
    scope === 'full'
      ? 'LAPORAN LENGKAP 5 SHEET RESMI'
      : SHEET_SUBTITLE_MAP[scope];

  const cleanHeadline = (() => {
    const t = (config.docTitle || 'RISK ASSESSMENT FMSGA').toUpperCase();
    const y = (config.tahun || String(new Date().getFullYear())).trim();
    return y && !t.includes(y) ? `${t} TAHUN ${y}` : t;
  })();

  const renderPreviewTable = (targetScope: Exclude<PdfSheetScope, 'full'>) => {
    if (targetScope === 'consolidated') {
      return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold text-[#003B63] bg-sky-50/80 border border-sky-200/70 rounded-lg px-2.5 py-1.5">
            <span>Total: {analytics.totalRisks} Risiko</span>
            <span className="text-slate-300">|</span>
            <span>Priority: {analytics.priorityRisks}</span>
            <span className="text-slate-300">|</span>
            <span className="text-[#DC2626]">High (12-25): {analytics.highCount}</span>
            <span className="text-slate-300">|</span>
            <span className="text-amber-700">Moderate (5-11): {analytics.mediumCount}</span>
            <span className="text-slate-300">|</span>
            <span className="text-[#009E49]">Low (1-4): {analytics.lowCount}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <div className="text-[10px] font-bold text-[#005A9C] mb-1">
                A. Rekapitulasi Berdasarkan Risk Category
              </div>
              <table className="w-full border-collapse text-[9.5px]">
                <thead>
                  <tr className="bg-[#003B63] text-white">
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-7">No</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-left">Risk Category</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-10">Total</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-10 bg-[#009E49]">Low</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-10 bg-[#F59E0B] text-slate-900">Mod</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-10 bg-[#DC2626]">High</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.categoryConsolidation.rows.map((row) => (
                    <tr key={row.label} className="even:bg-slate-50/60">
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center">{row.no}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5">{row.label}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center font-bold">{row.total}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center">{row.low}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center">{row.medium}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center">{row.high}</td>
                    </tr>
                  ))}
                  <tr className="bg-sky-50 font-bold text-[#003B63]">
                    <td className="border border-slate-300 px-1.5 py-1" colSpan={2}>
                      TOTAL KESELURUHAN
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1 text-center">
                      {analytics.categoryConsolidation.totals.total}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1 text-center">
                      {analytics.categoryConsolidation.totals.low}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1 text-center">
                      {analytics.categoryConsolidation.totals.medium}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1 text-center">
                      {analytics.categoryConsolidation.totals.high}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <div className="text-[10px] font-bold text-[#005A9C] mb-1">
                B. Rekapitulasi 8 Kelompok Risiko MFK
              </div>
              <table className="w-full border-collapse text-[9.5px]">
                <thead>
                  <tr className="bg-[#003B63] text-white">
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-7">No</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-left">Risk Group (MFK)</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-10">Total</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-10 bg-[#009E49]">Low</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-10 bg-[#F59E0B] text-slate-900">Mod</th>
                    <th className="border border-slate-300 px-1.5 py-1 text-center w-10 bg-[#DC2626]">High</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.groupConsolidation.rows.map((row) => (
                    <tr key={row.label} className="even:bg-slate-50/60">
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center">{row.no}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5">{row.label}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center font-bold">{row.total}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center">{row.low}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center">{row.medium}</td>
                      <td className="border border-slate-200 px-1.5 py-0.5 text-center">{row.high}</td>
                    </tr>
                  ))}
                  <tr className="bg-sky-50 font-bold text-[#003B63]">
                    <td className="border border-slate-300 px-1.5 py-1" colSpan={2}>
                      TOTAL KESELURUHAN
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1 text-center">
                      {analytics.groupConsolidation.totals.total}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1 text-center">
                      {analytics.groupConsolidation.totals.low}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1 text-center">
                      {analytics.groupConsolidation.totals.medium}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1 text-center">
                      {analytics.groupConsolidation.totals.high}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (targetScope === 'all-risk') {
      return (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[8.8px] leading-snug">
            <thead>
              <tr className="bg-[#003B63] text-white">
                <th className="border border-slate-300 px-1 py-1 text-center w-6">No</th>
                <th className="border border-slate-300 px-1.5 py-1 text-left w-20">Category</th>
                <th className="border border-slate-300 px-1.5 py-1 text-left">Risk</th>
                <th className="border border-slate-300 px-1.5 py-1 text-left">Penyebab</th>
                <th className="border border-slate-300 px-1 py-1 text-center w-12">Inherent</th>
                <th className="border border-slate-300 px-1.5 py-1 text-left">Mitigation Plan</th>
                <th className="border border-slate-300 px-1 py-1 text-left w-16">Owner</th>
              </tr>
            </thead>
            <tbody>
              {groupedAll.map((grp) => (
                <React.Fragment key={grp.group}>
                  <tr className="bg-[#2E7D32] text-white font-bold">
                    <td colSpan={7} className="border border-slate-300 px-2 py-0.5 text-[8.5px]">
                      {grp.banner}
                    </td>
                  </tr>
                  {grp.items.map((item) => (
                    <tr key={item.uid} className="align-top even:bg-slate-50/50">
                      <td className="border border-slate-200 px-1 py-1 text-center">{item.groupNo}</td>
                      <td className="border border-slate-200 px-1.5 py-1">{item.riskCategory}</td>
                      <td className="border border-slate-200 px-1.5 py-1 font-medium text-slate-900">
                        {item.risk}
                      </td>
                      <td className="border border-slate-200 px-1.5 py-1 text-slate-700">
                        {item.penyebab}
                      </td>
                      <td
                        className={`border border-slate-200 px-1 py-1 text-center font-bold align-middle ${getPreviewBadgeClass(
                          item.inherentLevel
                        )}`}
                      >
                        {item.inherentRisk} ({item.inherentLevel})
                      </td>
                      <td className="border border-slate-200 px-1.5 py-1 whitespace-pre-line text-slate-700">
                        {item.mitigationPlan}
                      </td>
                      <td className="border border-slate-200 px-1 py-1 whitespace-pre-line text-slate-600">
                        {item.riskOwner}
                      </td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (targetScope === 'priority') {
      return (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[8.6px] leading-snug">
            <thead>
              <tr className="bg-[#003B63] text-white">
                <th className="border border-slate-300 px-1 py-1 text-center w-6">No</th>
                <th className="border border-slate-300 px-1.5 py-1 text-left">Risk</th>
                <th className="border border-slate-300 px-1 py-1 text-center w-12">Inherent</th>
                <th className="border border-slate-300 px-1.5 py-1 text-left">Mitigation Plan</th>
                <th className="border border-slate-300 px-1.5 py-1 text-left">Measurement (KPI)</th>
              </tr>
            </thead>
            <tbody>
              {groupedPriority.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-slate-200 p-4 text-center text-slate-500 italic">
                    Belum ada data Risk Assessment Priority.
                  </td>
                </tr>
              ) : (
                groupedPriority.map((grp) => (
                  <React.Fragment key={grp.group}>
                    <tr className="bg-[#2E7D32] text-white font-bold">
                      <td colSpan={5} className="border border-slate-300 px-2 py-0.5 text-[8.5px]">
                        {grp.banner}
                      </td>
                    </tr>
                    {grp.items.map((item, idx) => (
                      <tr key={item.uid} className="align-top even:bg-slate-50/50">
                        <td className="border border-slate-200 px-1 py-1 text-center">{idx + 1}</td>
                        <td className="border border-slate-200 px-1.5 py-1 font-medium text-slate-900">
                          {item.risk}
                        </td>
                        <td
                          className={`border border-slate-200 px-1 py-1 text-center font-bold align-middle ${getPreviewBadgeClass(
                            item.inherentLevel
                          )}`}
                        >
                          {item.inherentRisk} ({item.inherentLevel})
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1 whitespace-pre-line text-slate-700">
                          {item.mitigationPlan}
                        </td>
                        <td className="border border-slate-200 px-1.5 py-1 whitespace-pre-line text-slate-700">
                          {item.measurement || '—'}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      );
    }

    const evalGroups = targetScope === 'eval-priority' ? groupedPriority : groupedAll;
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[8.6px] leading-snug">
          <thead>
            <tr className="bg-[#003B63] text-white">
              <th className="border border-slate-300 px-1 py-1 text-center w-6">No</th>
              <th className="border border-slate-300 px-1.5 py-1 text-left">Risk</th>
              <th className="border border-slate-300 px-1 py-1 text-center w-12">Inherent</th>
              <th className="border border-slate-300 px-1.5 py-1 text-left">Mitigation Plan</th>
              <th className="border border-slate-300 px-1 py-1 text-center w-14">Impl. Sem.1</th>
              <th className="border border-slate-300 px-1 py-1 text-center w-14">Residual</th>
              <th className="border border-slate-300 px-1 py-1 text-center w-12">RPN</th>
            </tr>
          </thead>
          <tbody>
            {evalGroups.map((grp) => (
              <React.Fragment key={grp.group}>
                <tr className="bg-[#2E7D32] text-white font-bold">
                  <td colSpan={7} className="border border-slate-300 px-2 py-0.5 text-[8.5px]">
                    {grp.banner}
                  </td>
                </tr>
                {grp.items.map((item, idx) => (
                  <tr key={item.uid} className="align-top even:bg-slate-50/50">
                    <td className="border border-slate-200 px-1 py-1 text-center">
                      {targetScope === 'eval-priority' ? idx + 1 : item.groupNo}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1 font-medium text-slate-900">
                      {item.risk}
                    </td>
                    <td
                      className={`border border-slate-200 px-1 py-1 text-center font-bold align-middle ${getPreviewBadgeClass(
                        item.inherentLevel
                      )}`}
                    >
                      {item.inherentRisk}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1 whitespace-pre-line text-slate-700">
                      {item.mitigationPlan}
                    </td>
                    <td className="border border-slate-200 px-1 py-1 text-center">
                      {item.implementationSem1?.trim() || 'Belum'}
                    </td>
                    <td
                      className={`border border-slate-200 px-1 py-1 text-center font-bold align-middle ${getPreviewBadgeClass(
                        item.residualLevel
                      )}`}
                    >
                      {item.residualRiskScore !== null ? item.residualRiskScore : 'Belum'}
                    </td>
                    <td className="border border-slate-200 px-1 py-1 text-center font-semibold text-[#003B63]">
                      {item.achievementRpnSem1 !== null
                        ? formatPercent(item.achievementRpnSem1, 0)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-[#002847]/45 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-preview-modal-title"
    >
      <div className="liquid-glass-strong w-full max-w-[1380px] h-[94vh] flex flex-col overflow-hidden animate-ios-in border border-white/85">
        {/* Top Modal Header */}
        <div className="px-5 py-3.5 border-b border-white/80 bg-white/65 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#003B63] to-[#005A9C] text-white flex items-center justify-center shadow-sm shrink-0">
              <FileText className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="pdf-preview-modal-title"
                className="text-sm sm:text-base font-bold text-[#003B63] truncate"
              >
                Pratinjau &amp; Editor Dokumen PDF Resmi
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Teks vektor tajam (editable di Nitro Pro / Acrobat) · Kop &amp; 3 blok tanda tangan dapat disesuaikan langsung
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                if (scope === 'full') onBrowserPrintFull();
                else onBrowserPrintCurrent();
              }}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/85 hover:bg-white border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Browser</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-bold shadow-md shadow-[#003B63]/20 transition-all cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Menyusun PDF...' : 'Unduh File .PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau PDF"
              className="p-2 rounded-xl bg-white/75 hover:bg-white text-slate-500 hover:text-slate-800 border border-white/80 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main 2-Pane Split Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT PANE: Panel Kontrol Edit Dokumen */}
          <aside className="w-full lg:w-[390px] xl:w-[415px] shrink-0 border-b lg:border-b-0 lg:border-r border-white/80 bg-white/55 overflow-y-auto ehs-scroll p-4 space-y-4">
            {/* 1. Pilihan Lembar / Cakupan PDF */}
            <section className="rounded-2xl bg-white/80 border border-white/95 p-3.5 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#003B63] uppercase tracking-wider">
                  1. Cakupan Dokumen PDF
                </h3>
                <span className="text-[10.5px] font-semibold text-[#009E49]">A4 Landscape</span>
              </div>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as PdfSheetScope)}
                aria-label="Pilih lembar dokumen PDF"
                className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-semibold text-[#003B63] focus:outline-none focus:ring-2 focus:ring-[#005A9C]/30"
              >
                {PDF_SCOPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500">
                {PDF_SCOPE_OPTIONS.find((o) => o.id === scope)?.shortDesc}
              </p>
            </section>

            {/* 2. Editor Kop Header */}
            <section className="rounded-2xl bg-white/80 border border-white/95 p-3.5 space-y-2.5 shadow-xs">
              <h3 className="text-xs font-bold text-[#003B63] uppercase tracking-wider">
                2. Edit Kop Header Dokumen
              </h3>
              <div className="space-y-2">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                    Judul Dokumen
                  </label>
                  <input
                    type="text"
                    value={config.docTitle}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, docTitle: e.target.value }))
                    }
                    className="w-full rounded-xl bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005A9C]/30"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                      Nama Instansi
                    </label>
                    <input
                      type="text"
                      value={config.namaInstansi}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, namaInstansi: e.target.value }))
                      }
                      className="w-full rounded-xl bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005A9C]/30"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                      Tahun
                    </label>
                    <input
                      type="text"
                      value={config.tahun}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, tahun: e.target.value }))
                      }
                      className="w-full rounded-xl bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005A9C]/30"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                    Sub-Keterangan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={config.unitLabel}
                    placeholder="Kosongkan untuk tampilan kop ringkas"
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, unitLabel: e.target.value }))
                    }
                    className="w-full rounded-xl bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#005A9C]/30"
                  />
                </div>
              </div>
            </section>

            {/* 3. Pengaturan Blok Tanda Tangan Bawah */}
            <section className="rounded-2xl bg-white/80 border border-white/95 p-3.5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-[#003B63] uppercase tracking-wider">
                    3. Blok Tanda Tangan Bawah
                  </h3>
                  <p className="text-[10.5px] text-slate-500">
                    Aktif: {activeSignatures.length} dari 3 kolom (tata letak otomatis seimbang)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10.5px] font-semibold text-slate-700 transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {config.signatures.map((sig) => (
                  <div
                    key={sig.id}
                    className={`rounded-xl border p-3 transition-all ${
                      sig.enabled
                        ? 'bg-white border-[#B8D9EE] shadow-xs'
                        : 'bg-slate-50/75 border-slate-200/80 opacity-75'
                    }`}
                  >
                    {/* Toggle Header */}
                    <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                      <span className="flex items-center gap-2 text-xs font-bold text-[#003B63]">
                        <span
                          className={`w-4.5 h-4.5 rounded-md flex items-center justify-center border transition-colors ${
                            sig.enabled
                              ? 'bg-[#009E49] border-[#009E49] text-white'
                              : 'bg-white border-slate-300 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                        <input
                          type="checkbox"
                          checked={sig.enabled}
                          onChange={(e) =>
                            updateSignature(sig.id, { enabled: e.target.checked })
                          }
                          className="sr-only"
                        />
                        <span>Tampilkan {sig.defaultBadge}</span>
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                          sig.enabled
                            ? 'bg-emerald-50 text-[#009E49]'
                            : 'bg-slate-200/80 text-slate-500'
                        }`}
                      >
                        {sig.enabled ? 'Aktif' : 'Disembunyikan'}
                      </span>
                    </label>

                    {sig.enabled && (
                      <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                              Label Keterangan
                            </label>
                            <input
                              type="text"
                              value={sig.roleLabel}
                              onChange={(e) =>
                                updateSignature(sig.id, { roleLabel: e.target.value })
                              }
                              className="w-full rounded-lg bg-slate-50/80 border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005A9C]/25"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                              Jabatan
                            </label>
                            <input
                              type="text"
                              value={sig.title}
                              onChange={(e) =>
                                updateSignature(sig.id, { title: e.target.value })
                              }
                              className="w-full rounded-lg bg-slate-50/80 border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005A9C]/25"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                            Nama Pejabat
                          </label>
                          <input
                            type="text"
                            value={sig.name}
                            onChange={(e) =>
                              updateSignature(sig.id, { name: e.target.value })
                            }
                            className="w-full rounded-lg bg-slate-50/80 border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#003B63] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005A9C]/25"
                          />
                        </div>

                        {/* Signature Image Thumbnail + Replace/Remove Controls */}
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="h-11 w-28 rounded-lg bg-white border border-dashed border-slate-200 flex items-center justify-center px-1.5 overflow-hidden">
                            {sig.imageDataUrl ? (
                              <img
                                src={sig.imageDataUrl}
                                alt={`Tanda tangan ${sig.name}`}
                                className="max-h-10 max-w-full object-contain mix-blend-multiply select-none"
                              />
                            ) : (
                              <span className="text-[9.5px] text-slate-400 italic text-center leading-tight">
                                Kosong (TTD Basah)
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#005A9C]/10 hover:bg-[#005A9C]/15 text-[#003B63] text-[10.5px] font-semibold cursor-pointer transition-colors">
                              <ImagePlus className="w-3.5 h-3.5 text-[#005A9C]" />
                              <span>Ganti Gambar</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => void handleUploadSignatureImage(sig.id, e)}
                                className="sr-only"
                              />
                            </label>

                            {sig.imageDataUrl && (
                              <button
                                type="button"
                                onClick={() => updateSignature(sig.id, { imageDataUrl: null })}
                                title="Hapus gambar tanda tangan untuk ruang TTD basah"
                                className="inline-flex items-center justify-center p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </aside>

          {/* RIGHT PANE: Kanvas Pratinjau Kertas Putih (A4 Landscape Live Preview) */}
          <div className="flex-1 min-w-0 bg-slate-200/75 overflow-y-auto ehs-scroll p-3 sm:p-6 flex flex-col items-center">
            <div className="w-full max-w-[960px] mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-600 px-1">
              <span>Pratinjau Langsung Kertas A4 Landscape</span>
              <span className="text-[#005A9C]">
                {scope === 'full'
                  ? '5 Sheet Resmi (Pratinjau Consolidated + Risk All + TTD Bawah)'
                  : PDF_SCOPE_OPTIONS.find((o) => o.id === scope)?.label}
              </span>
            </div>

            {/* White A4 Landscape Paper Canvas */}
            <div className="pdf-paper w-full max-w-[960px] bg-white rounded-xl shadow-xl border border-slate-300/80 p-5 sm:p-7 flex flex-col justify-between min-h-[600px]">
              <div>
                {/* Top Dual Brand Accent Strip */}
                <div className="flex h-1.5 w-full rounded-full overflow-hidden mb-3.5">
                  <div className="w-[72%] bg-[#003B63]" />
                  <div className="w-[28%] bg-[#009E49]" />
                </div>

                {/* Live Editable Kop Header */}
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 pb-3 border-b-2 border-[#003B63]">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={MAYAPADA_LOGO_DATA_URL}
                      width={1122}
                      height={329}
                      alt="Mayapada Hospital"
                      className="h-9 sm:h-10 w-auto object-contain shrink-0 select-none"
                    />
                    <div className="h-10 w-px bg-sky-200 shrink-0 hidden sm:block" />
                    <div className="min-w-0">
                      <div className="text-[9.5px] font-extrabold tracking-wider text-[#005A9C] uppercase truncate">
                        {config.namaInstansi || 'MAYAPADA HOSPITAL KUNINGAN'}
                      </div>
                      <h4 className="text-sm sm:text-[15px] font-extrabold text-[#003B63] tracking-tight leading-snug">
                        {cleanHeadline}
                      </h4>
                      <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {config.unitLabel?.trim() ? `${config.unitLabel} · ` : ''}Tahun :{' '}
                        {config.tahun}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 rounded-lg bg-sky-50 border border-sky-200 px-3 py-1.5 text-center min-w-[165px]">
                    <div className="text-[8.5px] font-bold tracking-wider text-[#009E49] uppercase">
                      LEMBAR DOKUMEN RESMI
                    </div>
                    <div className="text-[10px] font-extrabold text-[#003B63] mt-0.5">
                      {previewSheetSubtitle}
                    </div>
                  </div>
                </div>

                {/* Live Sheet Content Preview */}
                <div className="mt-4">
                  {scope === 'full' ? (
                    <div className="space-y-5">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#003B63] mb-1.5">
                          Sheet 1 · Consolidated Risk Register
                        </div>
                        {renderPreviewTable('consolidated')}
                      </div>
                      <div className="pt-3 border-t border-dashed border-slate-300">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#003B63] mb-1.5">
                          Sheet 2–5 · Risk Assessment All, Priority, &amp; Evaluasi Semester 1 (tercetak lengkap per halaman saat unduh .PDF)
                        </div>
                        {renderPreviewTable('all-risk')}
                      </div>
                    </div>
                  ) : (
                    renderPreviewTable(scope)
                  )}
                </div>
              </div>

              {/* Live Dynamic Bottom Signature Block (0 / 1 / 2 / 3 Active Columns) */}
              {activeSignatures.length > 0 && (
                <div className="mt-8 pt-5 border-t border-slate-200">
                  <div
                    className={
                      activeSignatures.length === 3
                        ? 'grid grid-cols-1 sm:grid-cols-3 gap-6 text-center'
                        : activeSignatures.length === 2
                          ? 'grid grid-cols-1 sm:grid-cols-2 gap-10 text-center max-w-[700px] mx-auto'
                          : 'flex justify-end text-center pr-4'
                    }
                  >
                    {activeSignatures.map((sig) => (
                      <div
                        key={sig.id}
                        className={`flex flex-col items-center ${
                          activeSignatures.length === 1 ? 'w-60' : ''
                        }`}
                      >
                        <div className="text-[11px] font-bold text-slate-700">
                          {sig.roleLabel || 'Mengetahui:'}
                        </div>

                        <div className="h-16 w-44 my-1.5 flex items-center justify-center">
                          {sig.imageDataUrl ? (
                            <img
                              src={sig.imageDataUrl}
                              alt={`Tanda tangan ${sig.name}`}
                              className="max-h-15 max-w-42 object-contain mix-blend-multiply select-none"
                            />
                          ) : (
                            <div className="h-14 w-full" aria-hidden="true" />
                          )}
                        </div>

                        <div className="w-44 border-b border-slate-400 mb-1.5" />

                        <div className="text-[12px] font-extrabold text-[#003B63] leading-tight">
                          {sig.name || '—'}
                        </div>
                        <div className="text-[10.5px] font-medium text-slate-600 mt-0.5">
                          {sig.title || '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Paper Footer Bar */}
              <div className="mt-6 pt-2.5 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-400">
                <span>
                  {config.namaInstansi} · FMSGA · Tahun {config.tahun}
                </span>
                <span>Halaman 1 dari 1 (Pratinjau)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
