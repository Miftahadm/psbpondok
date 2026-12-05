import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Camera,
  RefreshCw,
  CheckCircle2,
  Upload,
  Sliders,
  Image as ImageIcon
} from 'lucide-react';
import { UploadedDocumentMeta } from '../types';

export type PasFotoBgColor = 'merah' | 'biru';

interface DocumentCameraStudioModalProps {
  isOpen: boolean;
  docType: UploadedDocumentMeta['docType'];
  docLabel: string;
  initialMode: 'camera' | 'file';
  initialFile?: File | null;
  defaultBgColor?: PasFotoBgColor;
  onClose: () => void;
  onConfirmFile: (processedFile: File, bgColorUsed?: PasFotoBgColor) => void;
}

const BG_HEX: Record<PasFotoBgColor, { hex: string; rgb: [number, number, number]; label: string }> = {
  merah: {
    hex: '#C8102E',
    rgb: [200, 16, 46],
    label: 'Background Merah (SD / MI)'
  },
  biru: {
    hex: '#0057B7',
    rgb: [0, 87, 183],
    label: 'Background Biru (SMP / SMA)'
  }
};

export const DocumentCameraStudioModal: React.FC<DocumentCameraStudioModalProps> = ({
  isOpen,
  docType,
  docLabel,
  initialMode,
  initialFile,
  defaultBgColor = 'biru',
  onClose,
  onConfirmFile
}) => {
  const isPasFoto = docType === 'foto';

  const [step, setStep] = useState<'capture' | 'preview'>(
    initialFile ? 'preview' : 'capture'
  );
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    isPasFoto ? 'user' : 'environment'
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [rawImageSrc, setRawImageSrc] = useState<string | null>(null);
  const [bgColor, setBgColor] = useState<PasFotoBgColor>(defaultBgColor);
  const [bgTolerance, setBgTolerance] = useState<number>(48);
  const [enableAutoBgReplace, setEnableAutoBgReplace] = useState<boolean>(true);
  const [processedDataUrl, setProcessedDataUrl] = useState<string | null>(null);
  const [outputDimensions, setOutputDimensions] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCameraStream = useCallback(async () => {
    stopCameraStream();
    setCameraError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Kamera browser tidak tersedia. Gunakan tombol Ambil/Pilih Foto di bawah.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: isPasFoto ? 1200 : 1600 },
          height: { ideal: isPasFoto ? 1600 : 1200 }
        },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      setCameraError(
        'Akses kamera langsung tidak diizinkan atau perangkat tidak mendukung. Silakan klik tombol "Buka Kamera / Pilih Gambar" di bawah.'
      );
    }
  }, [facingMode, isPasFoto, stopCameraStream]);

  // Load initialFile if user selected a file from device
  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      return;
    }

    if (initialFile) {
      stopCameraStream();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setRawImageSrc(reader.result);
          setStep('preview');
        }
      };
      reader.readAsDataURL(initialFile);
    } else if (initialMode === 'camera') {
      setStep('capture');
      startCameraStream();
    }

    return () => {
      stopCameraStream();
    };
  }, [isOpen, initialFile, initialMode, startCameraStream, stopCameraStream]);

  // Automatically resize image and apply Red/Blue background for Pas Foto
  useEffect(() => {
    if (!rawImageSrc) return;

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (isPasFoto) {
        // Automatic 3:4 Standard Pas Foto size (600 x 800 px)
        const targetW = 600;
        const targetH = 800;
        canvas.width = targetW;
        canvas.height = targetH;
        setOutputDimensions(`${targetW} × ${targetH} px (Rasio 3:4 Otomatis)`);

        // Fill base background with selected Red or Blue color
        const targetBg = BG_HEX[bgColor];
        ctx.fillStyle = targetBg.hex;
        ctx.fillRect(0, 0, targetW, targetH);

        // Compute center-crop of source image into 3:4 aspect ratio
        const srcRatio = img.width / img.height;
        const targetRatio = targetW / targetH;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;

        if (srcRatio > targetRatio) {
          sw = img.height * targetRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / targetRatio;
          sy = (img.height - sh) / 2;
        }

        // Draw cropped image onto an offscreen canvas for background flood-fill replacement
        const offCanvas = document.createElement('canvas');
        offCanvas.width = targetW;
        offCanvas.height = targetH;
        const offCtx = offCanvas.getContext('2d');

        if (offCtx) {
          offCtx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

          if (enableAutoBgReplace) {
            const imgData = offCtx.getImageData(0, 0, targetW, targetH);
            const data = imgData.data;

            // Sample corner & top-edge background colors
            const samplePoints = [
              [4, 4],
              [targetW - 5, 4],
              [Math.floor(targetW / 2), 4],
              [4, Math.floor(targetH * 0.25)],
              [targetW - 5, Math.floor(targetH * 0.25)]
            ];

            const samples: [number, number, number][] = samplePoints.map(([px, py]) => {
              const idx = (py * targetW + px) * 4;
              return [data[idx], data[idx + 1], data[idx + 2]];
            });

            const isBackgroundPixel = (r: number, g: number, b: number) => {
              for (const [sr, sg, sb] of samples) {
                const dist = Math.sqrt(
                  (r - sr) * (r - sr) + (g - sg) * (g - sg) + (b - sb) * (b - sb)
                );
                if (dist <= bgTolerance * 1.45) {
                  return true;
                }
              }
              return false;
            };

            // Flood-fill BFS from top, left, and right borders so clothing/face inside is protected
            const visited = new Uint8Array(targetW * targetH);
            const queue = new Int32Array(targetW * targetH);
            let head = 0;
            let tail = 0;

            const enqueue = (x: number, y: number) => {
              if (x < 0 || x >= targetW || y < 0 || y >= targetH) return;
              const pos = y * targetW + x;
              if (visited[pos]) return;
              const pIdx = pos * 4;
              if (isBackgroundPixel(data[pIdx], data[pIdx + 1], data[pIdx + 2])) {
                visited[pos] = 1;
                queue[tail++] = pos;
              }
            };

            // Seed top edge, left edge (upper 85%), and right edge (upper 85%)
            for (let x = 0; x < targetW; x++) {
              enqueue(x, 0);
            }
            const sideLimit = Math.floor(targetH * 0.88);
            for (let y = 0; y < sideLimit; y++) {
              enqueue(0, y);
              enqueue(targetW - 1, y);
            }

            const [tr, tg, tb] = targetBg.rgb;

            while (head < tail) {
              const pos = queue[head++];
              const pIdx = pos * 4;
              data[pIdx] = tr;
              data[pIdx + 1] = tg;
              data[pIdx + 2] = tb;
              data[pIdx + 3] = 255;

              const x = pos % targetW;
              const y = (pos - x) / targetW;

              if (x > 0) enqueue(x - 1, y);
              if (x + 1 < targetW) enqueue(x + 1, y);
              if (y > 0) enqueue(x, y - 1);
              if (y + 1 < targetH) enqueue(x, y + 1);
            }

            offCtx.putImageData(imgData, 0, 0);
          }

          ctx.drawImage(offCanvas, 0, 0);

          // Draw subtle clean studio border in selected background color
          ctx.strokeStyle = targetBg.hex;
          ctx.lineWidth = 10;
          ctx.strokeRect(0, 0, targetW, targetH);
        }
      } else {
        // Automatic Document Resizing (Max 1280px on longest side for fast upload & high clarity)
        const maxDim = 1280;
        let targetW = img.width;
        let targetH = img.height;

        if (targetW > maxDim || targetH > maxDim) {
          if (targetW > targetH) {
            targetH = Math.round((targetH * maxDim) / targetW);
            targetW = maxDim;
          } else {
            targetW = Math.round((targetW * maxDim) / targetH);
            targetH = maxDim;
          }
        }

        canvas.width = targetW;
        canvas.height = targetH;
        setOutputDimensions(`${targetW} × ${targetH} px (Ukuran Otomatis)`);
        ctx.drawImage(img, 0, 0, targetW, targetH);
      }

      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      setProcessedDataUrl(dataUrl);
    };
    img.src = rawImageSrc;
  }, [rawImageSrc, isPasFoto, bgColor, bgTolerance, enableAutoBgReplace]);

  if (!isOpen) return null;

  const handleCapturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = vw;
    tempCanvas.height = vh;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      // Mirror front camera
      ctx.translate(vw, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, vw, vh);

    const capturedUrl = tempCanvas.toDataURL('image/jpeg', 0.92);
    stopCameraStream();
    setRawImageSrc(capturedUrl);
    setStep('preview');
  };

  const handleFallbackFileInput = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    stopCameraStream();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawImageSrc(reader.result);
        setStep('preview');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAndUse = async () => {
    if (!processedDataUrl) return;
    const res = await fetch(processedDataUrl);
    const blob = await res.blob();
    const suffix = isPasFoto ? `_Latar_${bgColor.toUpperCase()}` : '';
    const fileName = `${docType.toUpperCase()}${suffix}_${Date.now()}.jpg`;
    const finalFile = new File([blob], fileName, { type: 'image/jpeg' });
    onConfirmFile(finalFile, isPasFoto ? bgColor : undefined);
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-islamic-pattern px-5 py-4 text-white border-b-2 border-[#C59B27] flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base">
              {isPasFoto
                ? 'Studio Pas Foto Santri (Latar Merah / Biru & Ukuran Otomatis)'
                : `Kamera & Penyesuaian Ukuran Berkas: ${docLabel}`}
            </h3>
            <p className="text-xs text-[#E5C158]">
              {isPasFoto
                ? 'Pilih warna background Merah (SD/MI) atau Biru (SMP/SMA) sebelum diunggah'
                : 'Ukuran dan resolusi gambar disesuaikan secara otomatis'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* STEP 1: LIVE CAMERA CAPTURE */}
          {step === 'capture' && (
            <div className="space-y-4">
              {isPasFoto && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#0B4F32]">
                    Pilih Warna Background Pas Foto Sebelum Ambil Foto:
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setBgColor('merah')}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        bgColor === 'merah'
                          ? 'bg-[#C8102E] text-white border-[#C8102E] shadow-sm'
                          : 'bg-white text-stone-700 border-stone-300 hover:border-[#C8102E]'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-[#C8102E] border border-white shrink-0" />
                      <span>Background Merah (SD)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBgColor('biru')}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        bgColor === 'biru'
                          ? 'bg-[#0057B7] text-white border-[#0057B7] shadow-sm'
                          : 'bg-white text-stone-700 border-stone-300 hover:border-[#0057B7]'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-[#0057B7] border border-white shrink-0" />
                      <span>Background Biru (SMP/SMA)</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="relative rounded-xl overflow-hidden bg-stone-900 aspect-3/4 max-h-88 mx-auto flex items-center justify-center border-2 border-stone-300">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  }`}
                />

                {/* Visual Portrait / Document Frame Guide */}
                {isPasFoto && (
                  <div
                    className="absolute inset-4 rounded-xl border-2 border-dashed pointer-events-none flex flex-col justify-end p-2 text-center"
                    style={{ borderColor: BG_HEX[bgColor].hex }}
                  >
                    <span className="text-[11px] font-semibold bg-black/60 text-white px-2 py-0.5 rounded mx-auto">
                      Posisikan wajah & bahu di dalam bingkai 3:4
                    </span>
                  </div>
                )}

                {cameraError && (
                  <div className="absolute inset-0 bg-stone-900/95 p-6 flex flex-col items-center justify-center text-center text-white space-y-3">
                    <Camera className="w-8 h-8 text-[#E5C158]" />
                    <p className="text-xs text-stone-200 leading-relaxed">{cameraError}</p>
                    <label className="cursor-pointer px-4 py-2 rounded-lg bg-[#C59B27] text-[#06301E] text-xs font-bold inline-flex items-center gap-1.5">
                      <Upload className="w-4 h-4" />
                      <span>Buka Kamera Perangkat / Pilih Gambar</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture={isPasFoto ? 'user' : 'environment'}
                        className="hidden"
                        onChange={(e) => handleFallbackFileInput(e.target.files)}
                      />
                    </label>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
                  }
                  className="px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Putar Kamera ({facingMode === 'user' ? 'Depan' : 'Belakang'})</span>
                </button>

                <div className="flex items-center gap-2">
                  <label className="cursor-pointer px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Pilih File Foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFallbackFileInput(e.target.files)}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    disabled={Boolean(cameraError)}
                    className="px-5 py-2 rounded-lg bg-[#0B4F32] text-white text-xs font-bold hover:bg-[#083b25] disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-[#E5C158]" />
                    <span>Jepret Foto</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: PREVIEW, BACKGROUND COLOR SELECTION (MERAH / BIRU) & AUTO-RESIZE */}
          {step === 'preview' && (
            <div className="space-y-4">
              {isPasFoto && (
                <div className="p-3.5 rounded-xl bg-[#F6F5F0] border border-stone-200 space-y-3">
                  <div className="text-xs font-bold text-[#0B4F32]">
                    Pilihan Warna Background Pas Foto:
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setBgColor('merah')}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        bgColor === 'merah'
                          ? 'bg-[#C8102E] text-white border-[#C8102E] shadow-sm'
                          : 'bg-white text-stone-700 border-stone-300 hover:border-[#C8102E]'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-[#C8102E] border border-white shrink-0" />
                      <span>Background Merah (SD / MI)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBgColor('biru')}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        bgColor === 'biru'
                          ? 'bg-[#0057B7] text-white border-[#0057B7] shadow-sm'
                          : 'bg-white text-stone-700 border-stone-300 hover:border-[#0057B7]'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-[#0057B7] border border-white shrink-0" />
                      <span>Background Biru (SMP / SMA)</span>
                    </button>
                  </div>

                  <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-stone-200/80">
                    <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enableAutoBgReplace}
                        onChange={(e) => setEnableAutoBgReplace(e.target.checked)}
                      />
                      <span>Ganti Warna Latar Otomatis ke {bgColor === 'merah' ? 'Merah' : 'Biru'}</span>
                    </label>

                    {enableAutoBgReplace && (
                      <div className="flex items-center gap-2 text-xs text-stone-600">
                        <Sliders className="w-3.5 h-3.5 text-[#0B4F32]" />
                        <span>Intensitas Latar:</span>
                        <input
                          type="range"
                          min={15}
                          max={90}
                          value={bgTolerance}
                          onChange={(e) => setBgTolerance(Number(e.target.value))}
                          className="w-24 accent-[#0B4F32]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Processed Canvas Image Preview */}
              <div className="flex flex-col items-center justify-center p-3 rounded-xl bg-stone-100 border border-stone-200">
                {processedDataUrl ? (
                  <img
                    src={processedDataUrl}
                    alt="Pratinjau Berkas"
                    className={`rounded-lg shadow-md object-contain ${
                      isPasFoto ? 'w-48 h-64' : 'max-h-64'
                    }`}
                  />
                ) : (
                  <div className="h-48 flex items-center justify-center text-xs text-stone-500">
                    Memproses ukuran gambar otomatis...
                  </div>
                )}
                <div className="mt-2 text-[11px] font-mono-tabular font-semibold text-[#0B4F32]">
                  {outputDimensions}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => {
                    setRawImageSrc(null);
                    setStep('capture');
                    startCameraStream();
                  }}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Ulangi Foto Kamera</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAndUse}
                    disabled={!processedDataUrl}
                    className="px-5 py-2 rounded-lg bg-[#0B4F32] text-white text-xs font-bold hover:bg-[#083b25] flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#E5C158]" />
                    <span>Gunakan & Unggah ke Aplikasi</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
