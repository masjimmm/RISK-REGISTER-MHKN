import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ImagePlus,
  Loader2,
  Scale,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ComputedHospitalRisk } from '../types/riskRegister';
import { SemanticMatchItem, requestSemanticSearch } from '../lib/aiClient';
import { RiskScoreCell } from './RiskBadgeHeader';

interface SmartSearchModalProps {
  open: boolean;
  risks: ComputedHospitalRisk[];
  onClose: () => void;
  onSelectRisk: (risk: ComputedHospitalRisk) => void;
  onAuditRisk: (risk: ComputedHospitalRisk) => void;
}

const SAMPLE_QUERIES = [
  'Risiko kebakaran ruang panel listrik dan genset',
  'Pasokan gas medis oksigen habis di ruang perawatan kritis',
  'Tumpahan bahan kimia B3 dan paparan limbah medis',
  'Lantai licin atau bahaya jatuh di area fasilitas rumah sakit',
];

export function SmartSearchModal({
  open,
  risks,
  onClose,
  onSelectRisk,
  onAuditRisk,
}: SmartSearchModalProps) {
  const [query, setQuery] = useState('');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imagePayload, setImagePayload] = useState<{ data: string; mimeType: string } | null>(null);
  const [imageName, setImageName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<SemanticMatchItem[]>([]);
  const [searchMode, setSearchMode] = useState<'text' | 'image' | 'multimodal' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const riskByUid = new Map<string, ComputedHospitalRisk>(risks.map((r) => [r.uid, r]));

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Format gambar harus PNG, JPG, atau WebP.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran foto maksimal 5 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) {
        setError('Gagal membaca berkas gambar.');
        return;
      }
      setError(null);
      setImagePreview(dataUrl);
      setImagePayload({
        data: dataUrl.slice(commaIdx + 1),
        mimeType: file.type,
      });
      setImageName(file.name);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const clearImage = () => {
    setImagePreview(null);
    setImagePayload(null);
    setImageName('');
  };

  const runSearch = async (overrideQuery?: string) => {
    const activeQuery = (overrideQuery ?? query).trim();
    if (!activeQuery && !imagePayload) {
      setError('Masukkan deskripsi potensi bahaya atau unggah foto kondisi lapangan terlebih dahulu.');
      return;
    }
    if (risks.length === 0) {
      setError('Belum ada data risiko pada lembar kerja untuk dicocokkan.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await requestSemanticSearch({
        query: activeQuery,
        image: imagePayload,
        risks,
      });
      setMatches(res.matches);
      setSearchMode(res.mode);
    } catch (err) {
      setMatches([]);
      setSearchMode(null);
      setError(err instanceof Error ? err.message : 'Gagal menjalankan pencarian semantik.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/35 backdrop-blur-sm animate-ios-in no-print">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="smart-search-title"
        className="relative z-10 w-full max-w-3xl liquid-glass-strong overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="h-1.5 mayapada-accent-bar shrink-0" />

        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200/75 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#005A9C] to-[#009E49] text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="smart-search-title" className="text-base font-bold text-[#003B63] truncate">
                Pencarian Semantik &amp; Pencocokan Risiko
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                Cocokkan deskripsi insiden atau foto temuan lapangan dengan seluruh daftar risiko
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pencarian cerdas"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto ehs-scroll">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Jelaskan potensi bahaya, insiden, atau kondisi fasilitas rumah sakit..."
                  className="w-full pl-10 pr-9 py-2.5 text-xs rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Hapus kata kunci"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageFile}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#C6DCEB] bg-white/90 hover:bg-white text-xs font-semibold text-[#003B63] whitespace-nowrap cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[#005A9C]" />
                <span>Unggah Foto</span>
              </button>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-semibold shadow-sm whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Mencocokkan...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Cocokkan Risiko</span>
                  </>
                )}
              </button>
            </div>

            {/* Optional Uploaded Hazard Photo Preview */}
            {imagePreview && (
              <div className="liquid-glass-inner p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={imagePreview}
                    alt="Pratinjau foto temuan lapangan"
                    className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#003B63] truncate">
                      {imageName || 'Foto temuan lapangan'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Siap dicocokkan secara multimodal bersama daftar Risk Register HSE
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearImage}
                  className="p-2 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                  title="Hapus foto"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Quick Example Prompts */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-semibold text-slate-500 mr-1">Contoh cepat:</span>
              {SAMPLE_QUERIES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setQuery(sample);
                    void runSearch(sample);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/80 hover:bg-white border border-[#D0E3F0] text-[11px] text-[#003B63] hover:border-[#005A9C] transition-colors cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {/* Error Banner */}
          {error && (
            <div className="rounded-xl bg-red-50/95 border border-red-200 px-4 py-3 flex items-start gap-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div>{error}</div>
            </div>
          )}

          {/* Ranked Results */}
          {matches.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  Menampilkan peringkat kecocokan tertinggi dari{' '}
                  <strong className="text-[#003B63] font-mono tabular-nums">{matches.length}</strong>{' '}
                  risiko terdaftar
                </span>
                {searchMode && (
                  <span className="font-semibold text-[#005A9C] uppercase tracking-wide">
                    Mode:{' '}
                    {searchMode === 'multimodal'
                      ? 'Teks & Foto'
                      : searchMode === 'image'
                        ? 'Foto Lapangan'
                        : 'Semantik Teks'}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {matches.slice(0, 8).map((m, idx) => {
                  const riskRow = riskByUid.get(m.uid);
                  if (!riskRow) return null;
                  const pct = Math.max(0, Math.min(100, Math.round(m.similarity * 100)));
                  const matchColor =
                    pct >= 75
                      ? 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]'
                      : pct >= 55
                        ? 'bg-[#E0F2FE] text-[#0369A1] border-[#7DD3FC]'
                        : 'bg-slate-100 text-slate-600 border-slate-200';

                  return (
                    <div
                      key={m.uid}
                      className="liquid-glass-inner p-3.5 hover:bg-white/95 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-slate-400 tabular-nums">
                            #{idx + 1}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border font-mono text-[11px] font-bold tabular-nums ${matchColor}`}
                          >
                            {pct}% Cocok
                          </span>
                          <span className="text-[11px] font-bold text-[#005A9C]">
                            {riskRow.riskGroup}
                          </span>
                          <span className="text-[11px] text-slate-400">·</span>
                          <span className="text-[11px] font-semibold text-slate-600">
                            {riskRow.riskCategory}
                          </span>
                          {riskRow.isPriority && (
                            <span className="text-[10.5px] font-bold text-amber-600">
                              ★ Prioritas
                            </span>
                          )}
                        </div>

                        <div className="text-xs font-semibold text-slate-900 leading-snug">
                          {riskRow.risk}
                        </div>
                        {riskRow.penyebab && (
                          <div className="text-[11.5px] text-slate-600 line-clamp-2">
                            Penyebab: {riskRow.penyebab}
                          </div>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <RiskScoreCell score={riskRow.inherentRisk} compact />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAuditRisk(riskRow)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#C6DCEB] bg-white hover:bg-sky-50 text-[11px] font-semibold text-[#005A9C] cursor-pointer"
                          >
                            <Scale className="w-3 h-3" />
                            <span>Kalibrasi</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectRisk(riskRow)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#003B63] hover:bg-[#005A9C] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <span>Lihat</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!loading && !error && matches.length === 0 && (
            <div className="liquid-glass-inner p-6 text-center text-xs text-slate-500">
              Masukkan uraian potensi bahaya atau unggah foto temuan lapangan untuk menemukan baris
              Risk Register yang paling relevan berdasarkan kesamaan makna vektor.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
