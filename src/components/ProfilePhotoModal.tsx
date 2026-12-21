import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, X } from 'lucide-react';

// Modal foto profil per akun (User/Admin/PSQRM). Foto dipilih dari perangkat,
// digeser/di-zoom di pratinjau lingkaran, lalu dikompres kecil (JPEG persegi
// 192px, diperkecil lagi bila perlu) agar ringan dan muat satu sel Sheets.
const OUTPUT_SIZE = 192;
const MAX_DATA_URL_LENGTH = 42000;

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function ProfileAvatar({
  photo,
  name,
  sizeClass = 'w-7 h-7 text-[10px]',
}: {
  photo: string | null;
  name: string;
  sizeClass?: string;
}) {
  if (photo) {
    return (
      <img
        src={photo}
        alt={`Foto profil ${name}`}
        className={`${sizeClass} rounded-full object-cover shrink-0 ring-2 ring-white shadow-sm`}
        draggable={false}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} rounded-full shrink-0 inline-flex items-center justify-center font-bold text-white shadow-sm bg-gradient-to-br from-[#005A9C] to-[#009E49] ring-2 ring-white`}
    >
      {initialsOf(name)}
    </span>
  );
}

interface ProfilePhotoModalProps {
  open: boolean;
  name: string;
  roleLabel: string;
  photo: string | null;
  saving: boolean;
  onClose: () => void;
  onSave: (photo: string) => void;
  onDelete: () => void;
}

export function ProfilePhotoModal({
  open,
  name,
  roleLabel,
  photo,
  saving,
  onClose,
  onSave,
  onDelete,
}: ProfilePhotoModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPreviewUrl(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setError(null);
  }, [open]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = useCallback((file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('File harus berupa gambar (JPG/PNG/WebP).');
      return;
    }
    setError(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setPreviewUrl(URL.createObjectURL(file));
  }, []);

  const renderCompressed = useCallback((): string | null => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth) return null;
    const view = 240; // ukuran pratinjau px di modal
    const baseScale = Math.max(view / img.naturalWidth, view / img.naturalHeight);
    const scale = baseScale * zoom;
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const left = (view - drawW) / 2 + offset.x;
    const top = (view - drawH) / 2 + offset.y;
    for (const [size, quality] of [
      [OUTPUT_SIZE, 0.82],
      [OUTPUT_SIZE, 0.68],
      [160, 0.62],
      [128, 0.55],
    ] as const) {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      const k = size / view;
      ctx.drawImage(img, left * k, top * k, drawW * k, drawH * k);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_DATA_URL_LENGTH) return dataUrl;
    }
    return null;
  }, [zoom, offset]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Foto profil"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white shadow-2xl p-5 space-y-4 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#003B63]">Foto Profil</h3>
            <p className="text-xs text-slate-500 truncate">
              {name} · {roleLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex justify-center">
          {previewUrl ? (
            <div
              className="relative w-[240px] h-[240px] rounded-full overflow-hidden ring-4 ring-[#E3F2E8] bg-slate-100 touch-none select-none cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => {
                dragRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const drag = dragRef.current;
                if (!drag) return;
                setOffset({
                  x: drag.ox + (e.clientX - drag.x),
                  y: drag.oy + (e.clientY - drag.y),
                });
              }}
              onPointerUp={() => {
                dragRef.current = null;
              }}
              onPointerCancel={() => {
                dragRef.current = null;
              }}
            >
              <img
                ref={imgRef}
                src={previewUrl}
                alt="Pratinjau foto profil"
                draggable={false}
                className="absolute max-w-none pointer-events-none"
                style={{
                  width: imgRef.current
                    ? Math.max(240, (imgRef.current.naturalWidth / imgRef.current.naturalHeight) * 240) * zoom
                    : 240 * zoom,
                  height: imgRef.current
                    ? Math.max(240, (imgRef.current.naturalHeight / imgRef.current.naturalWidth) * 240) * zoom
                    : 240 * zoom,
                  left: '50%',
                  top: '50%',
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                }}
                onLoad={() => setOffset((o) => ({ ...o }))}
              />
            </div>
          ) : (
            <ProfileAvatar photo={photo} name={name} sizeClass="w-[160px] h-[160px] text-5xl" />
          )}
        </div>

        {previewUrl && (
          <label className="block text-xs font-semibold text-slate-600">
            Zoom
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-[#009E49]"
              aria-label="Zoom foto"
            />
            <span className="font-normal text-slate-400">
              Geser foto di lingkaran untuk mengatur posisi.
            </span>
          </label>
        )}

        {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#005A9C] text-white hover:bg-[#003B63] cursor-pointer"
          >
            {photo || previewUrl ? <Camera className="w-3.5 h-3.5" /> : <ImagePlus className="w-3.5 h-3.5" />}
            {photo || previewUrl ? 'Ganti Foto' : 'Pilih Foto'}
          </button>
          {previewUrl && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                const dataUrl = renderCompressed();
                if (!dataUrl) {
                  setError('Foto gagal diproses. Coba gambar lain.');
                  return;
                }
                onSave(dataUrl);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#009E49] text-white hover:bg-[#007A3B] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Menyimpan…' : 'Simpan Foto'}
            </button>
          )}
          {photo && !previewUrl && (
            <button
              type="button"
              disabled={saving}
              onClick={onDelete}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-white border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Foto
            </button>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-slate-400">
          Foto dikompres kecil dan disimpan per akun, tampil di kapsul nama sidebar.
          Ini foto profil pilihanmu, terpisah dari verifikasi wajah login Admin.
        </p>
      </div>
    </div>
  );
}
