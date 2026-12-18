import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2, ScanFace, ShieldCheck, X } from 'lucide-react';
import {
  FACE_MATCH_THRESHOLD,
  FaceModelProgress,
  averageDescriptors,
  captureFaceDescriptor,
  euclideanDistance,
  getFaceModelProgress,
  loadFaceModels,
  subscribeFaceModelProgress,
} from '../lib/faceAuth';

interface FaceAuthStepProps {
  adminName: string;
  mode: 'enroll' | 'verify';
  storedDescriptor: number[] | null;
  localOnlyWarning: boolean;
  // Mengembalikan pesan pemberitahuan yang perlu dibaca Admin sebelum masuk,
  // atau null bila boleh langsung masuk.
  onVerified: (descriptor: number[]) => Promise<string | null>;
  // Dipanggil setelah Admin membaca pemberitahuan dari onVerified.
  onNoticeDone: () => void;
  onCancel: () => void;
}

type Phase = 'loading' | 'scanning' | 'error' | 'done';

const ENROLL_SAMPLES = 1;
const SCAN_INTERVAL_MS = 350;
const SCAN_TIMEOUT_MS = 20000;

export function FaceAuthStep({
  adminName,
  mode,
  storedDescriptor,
  localOnlyWarning,
  onVerified,
  onNoticeDone,
  onCancel,
}: FaceAuthStepProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cancelledRef = useRef(false);
  const [phase, setPhase] = useState<Phase>('loading');
  const [message, setMessage] = useState('Menyiapkan kamera dan model pengenalan wajah...');
  const [samples, setSamples] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [restartTick, setRestartTick] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [modelProgress, setModelProgress] = useState<FaceModelProgress>(
    getFaceModelProgress()
  );

  useEffect(() => subscribeFaceModelProgress(setModelProgress), []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    cancelledRef.current = false;
    let scanTimer: number | undefined;
    let startedAt = Date.now();
    const collected: number[][] = [];
    let mismatchCount = 0;

    const fail = (text: string) => {
      if (cancelledRef.current) return;
      setPhase('error');
      setMessage(text);
      stopCamera();
    };

    const succeed = async (descriptor: number[]) => {
      if (cancelledRef.current) return;
      setPhase('done');
      setMessage(
        mode === 'enroll'
          ? 'Wajah berhasil didaftarkan. Menyimpan data wajah...'
          : 'Wajah cocok. Verifikasi berhasil.'
      );
      stopCamera();
      try {
        const resultNotice = await onVerified(descriptor);
        if (!cancelledRef.current && resultNotice) {
          setNotice(resultNotice);
          setMessage('Selesai.');
        }
      } catch {
        // onVerified menangani kegagalannya sendiri; langkah ini selesai.
      }
    };

    const scan = async () => {
      if (cancelledRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2) {
        scanTimer = window.setTimeout(() => void scan(), SCAN_INTERVAL_MS);
        return;
      }
      if (Date.now() - startedAt > SCAN_TIMEOUT_MS) {
        fail(
          'Wajah belum terdeteksi dalam 20 detik. Dekatkan wajah ke kamera, hadapkan ke cahaya, lepas masker/kacamata hitam, lalu tekan Coba Lagi.'
        );
        return;
      }
      try {
        const capture = await captureFaceDescriptor(video);
        if (cancelledRef.current) return;
        if (!capture) {
          setMessage('Mencari wajah... posisikan wajah di dalam bingkai dan tatap kamera.');
        } else if (mode === 'enroll') {
          collected.push(capture.descriptor);
          setSamples(collected.length);
          if (collected.length >= ENROLL_SAMPLES) {
            await succeed(averageDescriptors(collected));
            return;
          }
          setMessage(`Wajah terdeteksi. Tetap tatap kamera (${collected.length}/${ENROLL_SAMPLES})...`);
        } else if (storedDescriptor) {
          const distance = euclideanDistance(capture.descriptor, storedDescriptor);
          if (distance <= FACE_MATCH_THRESHOLD) {
            await succeed(capture.descriptor);
            return;
          }
          mismatchCount += 1;
          setMessage(
            mismatchCount >= 4
              ? 'Wajah tidak cocok dengan data terdaftar untuk nomor ID ini. Pastikan Anda pemilik ID tersebut, lepas masker/kacamata hitam, dan perbaiki pencahayaan. Bila tetap gagal, minta Admin lain mereset wajah Anda di menu Kelola Admin.'
              : 'Wajah terdeteksi tetapi belum cocok. Tatap kamera dan dekati sedikit...'
          );
        }
      } catch {
        fail('Gagal memindai wajah. Periksa kamera lalu coba lagi.');
        return;
      }
      if (!cancelledRef.current) {
        scanTimer = window.setTimeout(() => void scan(), SCAN_INTERVAL_MS);
      }
    };

    const start = async () => {
      setPhase('loading');
      setSamples(0);
      setNotice(null);
      setCameraReady(false);
      setMessage('Membuka kamera dan memuat model wajah...');
      if (!navigator.mediaDevices?.getUserMedia) {
        fail('Browser ini tidak mendukung akses kamera. Gunakan Chrome/Edge terbaru di perangkat berkamera.');
        return;
      }
      // Muat model dan buka kamera bersamaan agar tidak menunggu bergantian.
      const modelsReady = loadFaceModels();
      modelsReady.catch(() => undefined);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 320, max: 640 },
            height: { ideal: 240, max: 480 },
            frameRate: { ideal: 15, max: 15 },
          },
          audio: false,
        });
        if (cancelledRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          fail('Izin kamera ditolak. Izinkan akses kamera untuk situs ini di pengaturan browser, lalu coba lagi. Tanpa kamera, login Admin tidak dapat dilanjutkan.');
        } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
          fail('Kamera tidak ditemukan di perangkat ini. Login Admin wajib verifikasi wajah, gunakan perangkat berkamera.');
        } else {
          fail('Kamera tidak dapat dibuka. Tutup aplikasi lain yang memakai kamera, lalu coba lagi.');
        }
        return;
      }
      if (cancelledRef.current) return;
      setCameraReady(true);
      setMessage('Kamera aktif. Menunggu model wajah siap...');
      try {
        await modelsReady;
      } catch (err) {
        fail(
          err instanceof Error && err.message === 'FACE_MODEL_TIMEOUT'
            ? 'Memuat model wajah lebih dari 30 detik. Unduhan tetap berlanjut di belakang layar, jadi tekan Coba Lagi — biasanya jauh lebih cepat. Bila tetap lambat, periksa koneksi internet Anda.'
            : 'Gagal memuat model pengenalan wajah. Periksa koneksi internet lalu tekan Coba Lagi.'
        );
        return;
      }
      if (cancelledRef.current) return;
      startedAt = Date.now();
      setPhase('scanning');
      setMessage(
        mode === 'enroll'
          ? 'Daftarkan wajah Anda: posisikan wajah di dalam bingkai dan tatap kamera.'
          : 'Verifikasi wajah: posisikan wajah di dalam bingkai dan tatap kamera.'
      );
      void scan();
    };

    void start();
    return () => {
      cancelledRef.current = true;
      if (scanTimer) window.clearTimeout(scanTimer);
      stopCamera();
    };
    // onVerified/storedDescriptor stabil selama langkah ini tampil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, restartTick, stopCamera]);

  return (
    <div className="space-y-4">
      <div className="text-center space-y-1">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#009E49]">
          <ScanFace className="w-4 h-4" />
          <span>{mode === 'enroll' ? 'PENDAFTARAN WAJAH' : 'VERIFIKASI WAJAH'}</span>
        </div>
        <p className="text-xs text-slate-600">
          {adminName} — login Admin wajib{' '}
          {mode === 'enroll' ? 'mendaftarkan wajah sekali' : 'verifikasi wajah'} sebelum masuk.
        </p>
      </div>

      <div className="relative mx-auto w-full max-w-[320px] aspect-[4/3] rounded-2xl overflow-hidden bg-slate-900 border border-[#C6DCEB]">
        <video
          ref={videoRef}
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover -scale-x-100"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          <div className="w-[46%] h-[78%] rounded-[50%] border-2 border-dashed border-white/80" />
        </div>
        {phase === 'loading' && !cameraReady && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/70 text-white text-[11px] font-semibold px-6 text-center">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span>
              {!cameraReady
                ? 'Membuka kamera...'
                : modelProgress.state === 'ready'
                  ? 'Kamera aktif, model siap. Menyiapkan pemindaian...'
                  : `Kamera aktif — memuat model wajah ${modelProgress.percent}%`}
            </span>
            {cameraReady && modelProgress.state === 'loading' && (
              <div className="w-full max-w-[220px] h-1.5 rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full bg-[#00C853] transition-all duration-300"
                  style={{ width: `${modelProgress.percent}%` }}
                />
              </div>
            )}
          </div>
        )}
        {phase === 'loading' && cameraReady && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full bg-slate-900/75 text-white text-[11px] font-semibold px-3 py-1.5 whitespace-nowrap">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>
              {modelProgress.state === 'ready'
                ? 'Menyiapkan pemindaian...'
                : `Memuat model wajah ${modelProgress.percent}%`}
            </span>
          </div>
        )}
        {phase === 'done' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-emerald-900/60 text-white text-[11px] font-bold">
            <ShieldCheck className="w-8 h-8" />
            <span>{mode === 'enroll' ? 'Wajah terdaftar' : 'Wajah cocok'}</span>
          </div>
        )}
      </div>

      {mode === 'enroll' && phase === 'scanning' && (
        <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
          {Array.from({ length: ENROLL_SAMPLES }).map((_, i) => (
            <span
              key={i}
              className={`w-2.5 h-2.5 rounded-full ${i < samples ? 'bg-[#009E49]' : 'bg-slate-300'}`}
            />
          ))}
        </div>
      )}

      <p
        role={phase === 'error' ? 'alert' : 'status'}
        className={`px-3 py-2 rounded-xl text-[11px] font-medium leading-relaxed border ${
          phase === 'error'
            ? 'bg-red-50 text-[#B91C1C] border-red-200'
            : 'bg-sky-50 text-[#003B63] border-sky-200'
        }`}
      >
        {phase === 'loading' && cameraReady && modelProgress.state === 'loading'
          ? `Kamera aktif. Memuat model wajah ${modelProgress.percent}% — sekali saja, login berikutnya instan dari cache.`
          : message}
      </p>

      {localOnlyWarning && phase !== 'done' && (
        <p className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800 leading-relaxed">
          Backend Apps Script belum di-redeploy untuk data wajah, jadi pendaftaran wajah
          sementara tersimpan di perangkat ini saja. Setelah Code.gs terbaru ter-deploy,
          data wajah otomatis tersimpan permanen di Google Sheets.
        </p>
      )}

      {notice && (
        <p className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800 leading-relaxed">
          {notice}
        </p>
      )}

      <p className="text-[11px] leading-relaxed text-slate-500 text-center">
        Lepas masker dan kacamata hitam, hadapkan wajah ke cahaya. Yang disimpan hanya
        data numerik wajah, bukan foto.
      </p>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>Batal</span>
        </button>
        {notice && (
          <button
            type="button"
            onClick={onNoticeDone}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#007A3D] to-[#009E49] text-white text-xs font-bold cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Masuk sebagai Admin</span>
          </button>
        )}
        {phase === 'error' && (
          <button
            type="button"
            onClick={() => setRestartTick((t) => t + 1)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#007A3D] to-[#009E49] text-white text-xs font-bold cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Coba Lagi</span>
          </button>
        )}
      </div>
    </div>
  );
}
