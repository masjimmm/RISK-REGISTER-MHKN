import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CloudDownload,
  CloudUpload,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_GAS_URL,
  GOOGLE_APPS_SCRIPT_CODE,
  buildConnectHtmlFile,
  downloadTextFile,
  isValidAdminPin,
  isValidGasUrl,
} from '../lib/gasSync';

interface PinAdminModalProps {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  activePin: string | null;
  gasUrl: string;
  autoSync: boolean;
  syncStatus: {
    state: 'idle' | 'syncing' | 'ok' | 'error';
    message?: string;
    lastSync?: string;
  };
  onUnlockSuccess: (pin: string) => void;
  onLogout: () => void;
  onSaveGasUrl: (url: string) => void;
  onToggleAutoSync: (enabled: boolean) => void;
  onPushToSheets: () => Promise<void>;
  onPullFromSheets: () => Promise<void>;
  onExportJson: () => void;
  onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDownloadMasterExcel: () => Promise<void>;
  onLoadSampleData: () => void;
  onClearWorkbook: () => void;
}

export function PinAdminModal({
  open,
  onClose,
  isAdmin,
  activePin,
  gasUrl,
  autoSync,
  syncStatus,
  onUnlockSuccess,
  onLogout,
  onSaveGasUrl,
  onToggleAutoSync,
  onPushToSheets,
  onPullFromSheets,
  onExportJson,
  onImportJson,
  onDownloadMasterExcel,
  onLoadSampleData,
  onClearWorkbook,
}: PinAdminModalProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [urlDraft, setUrlDraft] = useState(gasUrl || DEFAULT_GAS_URL);
  const [urlSavedFeedback, setUrlSavedFeedback] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [downloadingMaster, setDownloadingMaster] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const pinInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setPinInput('');
      setPinError(null);
      setConfirmClear(false);
      setUrlSavedFeedback(false);
      return;
    }
    setUrlDraft(gasUrl || DEFAULT_GAS_URL);
    if (!isAdmin) {
      window.setTimeout(() => pinInputRef.current?.focus(), 60);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, isAdmin, gasUrl, onClose]);

  if (!open) return null;

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.trim();
    if (!isValidAdminPin(clean)) {
      setPinError('PIN salah. Masukkan 6 digit PIN Admin yang terdaftar.');
      setPinInput('');
      pinInputRef.current?.focus();
      return;
    }
    setPinError(null);
    onUnlockSuccess(clean);
  };

  const handleSaveUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveGasUrl(urlDraft.trim());
    setUrlSavedFeedback(true);
    window.setTimeout(() => setUrlSavedFeedback(false), 2200);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Fallback selection copy
      const ta = document.createElement('textarea');
      ta.value = GOOGLE_APPS_SCRIPT_CODE;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    }
  };

  const handleDownloadMasterExcelClick = async () => {
    setDownloadingMaster(true);
    try {
      await onDownloadMasterExcel();
    } finally {
      setDownloadingMaster(false);
    }
  };

  const handleDownloadGsFile = () => {
    downloadTextFile('Code.gs', GOOGLE_APPS_SCRIPT_CODE, 'text/javascript;charset=utf-8');
  };

  const handleDownloadHtmlFile = () => {
    const appOrigin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://riskregistermhkn.vercel.app/';
    const htmlContent = buildConnectHtmlFile(appOrigin, urlDraft.trim() || gasUrl);
    downloadTextFile(
      'Connect_Risk_Register_FMSGA.html',
      htmlContent,
      'text/html;charset=utf-8'
    );
  };

  const hasValidUrl = isValidGasUrl(gasUrl);
  const isBusy = syncStatus.state === 'syncing';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/35 backdrop-blur-sm animate-ios-in no-print">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />

      {!isAdmin ? (
        /* ============ LOCKED STATE: MINIMALIST 6-DIGIT PIN MODAL ONLY ============ */
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pin-admin-title"
          className="relative z-10 w-full max-w-sm liquid-glass-strong overflow-hidden"
        >
          <div className="h-1.5 mayapada-accent-bar" />
          <form onSubmit={handlePinSubmit} className="p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#003B63]/8 border border-[#005A9C]/20 flex items-center justify-center text-[#003B63]">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h2 id="pin-admin-title" className="text-base font-bold text-[#003B63]">
                    Mode Admin
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    MAYAPADA HOSPITAL KUNINGAN · Risk Register FMSGA
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup modal PIN"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="admin-pin-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Masukkan PIN Admin 6 Digit
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-pin-input"
                  ref={pinInputRef}
                  type="password"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setPinInput(digits);
                    if (pinError) setPinError(null);
                  }}
                  placeholder="••••••"
                  className="w-full pl-10 pr-4 py-3 text-center text-lg font-mono font-bold tracking-[0.45em] rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C] text-[#003B63]"
                />
              </div>
              {pinError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs text-[#B91C1C] font-medium"
                >
                  {pinError}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={pinInput.length < 6}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-semibold shadow-sm transition-opacity cursor-pointer disabled:opacity-45"
            >
              Buka Mode Admin
            </button>

            <p className="text-[11px] text-slate-500 text-center leading-relaxed">
              Tanpa PIN, pengunjung tetap dapat melihat Dashboard, tabel, serta mengunduh Excel &amp; PDF.
            </p>
          </form>
        </div>
      ) : (
        /* ============ UNLOCKED STATE: ADMIN & GOOGLE SHEETS DATABASE PANEL ============ */
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-db-title"
          className="relative z-10 w-full max-w-2xl liquid-glass-strong overflow-hidden max-h-[92vh] flex flex-col"
        >
          <div className="h-1.5 mayapada-accent-bar shrink-0" />

          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200/75 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#009E49]/12 border border-[#009E49]/30 flex items-center justify-center text-[#009E49] shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 id="admin-db-title" className="text-sm font-bold text-[#003B63]">
                  Pengaturan Admin &amp; Database Google Sheets
                </h2>
                <div className="text-[11px] text-slate-500 font-mono">
                  Mode Edit Aktif · PIN Terverifikasi {activePin ? '••••' + activePin.slice(-2) : 'OK'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pengaturan admin"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-6 overflow-y-auto ehs-scroll text-xs">
            {/* 1. Download Excel Master & Paket Connect Spreadsheet */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-[#009E49]" />
                  <span>1. Download Excel Master &amp; Paket Connect Spreadsheet</span>
                </div>
                <span className="text-[11px] font-semibold text-[#009E49]">
                  Siap Unggah ke Google Sheets
                </span>
              </div>

              <div className="liquid-glass-inner p-3.5 space-y-3 border-[#B8DEC9]/90 bg-gradient-to-br from-emerald-50/55 via-white/80 to-sky-50/55">
                <p className="text-[11.5px] text-slate-600 leading-relaxed">
                  Unduh <strong>Excel Master (.xlsx)</strong> berisi seluruh 5 sheet resmi berformula
                  aktif + lembar <strong>Panduan &amp; Kode Sync</strong>, lalu unggah ke Google Drive
                  &rarr; <strong>Buka dengan Google Sheets</strong> dan masukkan{' '}
                  <strong>Code.gs</strong> atau file <strong>HTML</strong> agar data langsung sinkron
                  2 arah.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={downloadingMaster}
                    onClick={() => void handleDownloadMasterExcelClick()}
                    className="sm:col-span-3 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#007A3D] to-[#009E49] hover:opacity-95 text-white font-bold shadow-sm transition-opacity cursor-pointer disabled:opacity-60"
                  >
                    {downloadingMaster ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Menyiapkan Excel Master...</span>
                      </>
                    ) : (
                      <>
                        <FileSpreadsheet className="w-4 h-4 shrink-0" />
                        <span>Download Excel Master (.xlsx) — Siap Connect Sheets</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadGsFile}
                    className="sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold transition-colors cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                    <span>Unduh Code.gs</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadHtmlFile}
                    className="sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold transition-colors cursor-pointer"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                    <span>Unduh File HTML</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold transition-colors cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#009E49] shrink-0" />
                        <span className="text-[#009E49]">Code.gs Disalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                        <span>Salin Code.gs</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </section>

            {/* 2. GAS_WEB_APP_URL Input + Status */}
            <section className="space-y-3 pt-4 border-t border-slate-200/75">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>2. URL Web App Google Apps Script (/exec)</span>
                </div>
                <span
                  className={`text-[11px] font-semibold ${
                    hasValidUrl ? 'text-[#009E49]' : 'text-amber-700'
                  }`}
                >
                  {hasValidUrl ? 'Terkonfigurasi' : 'Belum Diatur'}
                </span>
              </div>

              <form onSubmit={handleSaveUrlSubmit} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="flex-1 px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-mono text-[11.5px] focus:outline-none focus:border-[#005A9C]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#005A9C] hover:bg-[#003B63] text-white font-semibold whitespace-nowrap cursor-pointer"
                >
                  {urlSavedFeedback ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Tersimpan</span>
                    </>
                  ) : (
                    <span>Simpan URL</span>
                  )}
                </button>
              </form>

              {/* Two-Way Sync Buttons + Auto-Sync Toggle */}
              <div className="liquid-glass-inner p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!hasValidUrl || isBusy}
                    onClick={() => void onPushToSheets()}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#009E49] hover:bg-[#007A3D] text-white font-semibold transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <CloudUpload className="w-4 h-4 shrink-0" />
                    <span>
                      {isBusy ? 'Menyinkronkan...' : 'Kirim dan Sinkron ke Spreadsheet'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!hasValidUrl || isBusy}
                    onClick={() => void onPullFromSheets()}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#005A9C]/35 text-[#003B63] font-semibold transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <CloudDownload className="w-4 h-4 text-[#005A9C] shrink-0" />
                    <span>Tarik Data dari Spreadsheet</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/75">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoSync}
                      onChange={(e) => onToggleAutoSync(e.target.checked)}
                      className="w-4 h-4 accent-[#009E49] rounded"
                    />
                    <span className="font-semibold text-slate-700">
                      Auto-Sync setiap Admin mengubah data
                    </span>
                  </label>
                  {syncStatus.lastSync && (
                    <span className="text-[11px] font-mono text-slate-500">
                      Terakhir: {syncStatus.lastSync}
                    </span>
                  )}
                </div>

                {syncStatus.message && (
                  <div
                    className={`px-3 py-2 rounded-xl text-[11px] font-medium ${
                      syncStatus.state === 'error'
                        ? 'bg-red-50 text-[#B91C1C] border border-red-200'
                        : syncStatus.state === 'ok'
                          ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                          : 'bg-sky-50 text-[#005A9C] border border-sky-200'
                    }`}
                  >
                    {syncStatus.message}
                  </div>
                )}
              </div>
            </section>

            {/* 3. Kode Google Apps Script (Code.gs) + Copy Button + 3-Step Guide */}
            <section className="space-y-2.5 pt-4 border-t border-slate-200/75">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>3. Kode Google Apps Script · Code.gs</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDownloadGsFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] text-[11px] font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#005A9C]" />
                    <span>Unduh .gs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white text-[11px] font-semibold hover:opacity-95 cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Kode Disalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Kode Apps Script</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <pre className="p-3 rounded-xl bg-[#0F172A] text-slate-100 font-mono text-[10.5px] leading-relaxed max-h-48 overflow-auto ehs-scroll border border-slate-700 select-all">
                <code>{GOOGLE_APPS_SCRIPT_CODE}</code>
              </pre>

              <div className="liquid-glass-inner p-3 text-[11px] text-slate-600 space-y-1">
                <div className="font-bold text-[#003B63]">
                  Panduan Singkat Connect Spreadsheet dalam 4 Langkah:
                </div>
                <ol className="list-decimal list-inside space-y-0.5 leading-relaxed">
                  <li>
                    Klik <strong>Download Excel Master (.xlsx)</strong> di atas &rarr; unggah ke Google Drive &rarr; buka dengan <strong>Google Sheets</strong> &rarr; <strong>File &rarr; Simpan sebagai Google Sheets</strong>.
                  </li>
                  <li>
                    Di Google Sheets, klik <strong>Extensions &rarr; Apps Script</strong>, hapus kode lama, lalu tempel <strong>Code.gs</strong> di atas dan klik <strong>Save</strong>.
                  </li>
                  <li>
                    Klik <strong>Deploy &rarr; New deployment</strong> &rarr; pilih tipe <strong>Web app</strong>.
                  </li>
                  <li>
                    Setel <strong>Execute as: Me</strong> dan <strong>Who has access: Anyone</strong> &rarr; klik <strong>Deploy</strong>, lalu salin URL <code>/exec</code> ke kolom di atas.
                  </li>
                </ol>
              </div>
            </section>

            {/* 4. Utilitas Backup & Reset Data */}
            <section className="space-y-2.5 pt-4 border-t border-slate-200/75">
              <div className="font-bold text-[#003B63]">4. Utilitas Backup &amp; Data Lokal</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onExportJson}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F2F8FC] border border-slate-200 text-[#003B63] font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>Simpan JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F2F8FC] border border-slate-200 text-[#003B63] font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>Muat JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={onImportJson}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => {
                    onLoadSampleData();
                    setConfirmClear(false);
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F2F8FC] border border-slate-200 text-[#003B63] font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#009E49]" />
                  <span>Muat Data Contoh FMS-GA</span>
                </button>
              </div>

              {confirmClear ? (
                <div className="bg-red-50 border border-red-200 p-3 rounded-xl flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#B91C1C] font-medium">
                    Yakin ingin mengosongkan seluruh baris Risk Register?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearWorkbook();
                        setConfirmClear(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white font-semibold cursor-pointer"
                    >
                      Ya, Kosongkan
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-slate-500 hover:text-[#B91C1C] hover:bg-red-50/80 border border-dashed border-slate-200 hover:border-red-200 rounded-xl font-medium transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Kosongkan Data</span>
                </button>
              )}
            </section>
          </div>

          {/* Footer Logout */}
          <div className="px-6 py-3.5 border-t border-slate-200/75 bg-white/55 flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-slate-500">
              Keluar untuk mengunci kembali panel ini ke Mode Lihat Saja.
            </span>
            <button
              type="button"
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 text-slate-700 hover:text-[#B91C1C] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar Mode Admin</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
