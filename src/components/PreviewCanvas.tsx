import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  CloudUpload,
  Eye,
  CopyCheck,
  Loader2,
  Upload,
  Camera,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { PhotoItem, WatermarkConfig } from '../types/watermark';
import {
  drawBaseImageWithRotation,
  ensureFontsLoaded,
  loadImageElement,
  renderWatermarkedCanvas,
} from '../lib/watermarkRenderer';

interface PreviewCanvasProps {
  photo: PhotoItem | null;
  config: WatermarkConfig;
  isSavingToDrive: boolean;
  onDownloadSingle: () => void;
  onSaveSingleToDrive: () => void;
  onApplyMetadataToAll: () => void;
  onRotateActive: (deltaDegrees: 90 | -90) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onOpenLiveCamera: () => void;
  totalPhotos: number;
}

export const PreviewCanvas: React.FC<PreviewCanvasProps> = ({
  photo,
  config,
  isSavingToDrive,
  onDownloadSingle,
  onSaveSingleToDrive,
  onApplyMetadataToAll,
  onRotateActive,
  onUploadFiles,
  onOpenLiveCamera,
  totalPhotos,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const emptyInputRef = useRef<HTMLInputElement>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [isDraggingEmpty, setIsDraggingEmpty] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!photo) {
      loadedImageRef.current = null;
      return;
    }

    const draw = async () => {
      setIsRendering(true);
      try {
        await ensureFontsLoaded(config);
        const img = await loadImageElement(photo.src);
        if (cancelled) return;
        loadedImageRef.current = img;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const rotation = photo.rotation ?? 0;

        if (showOriginal) {
          drawBaseImageWithRotation(canvas, img, rotation);
        } else {
          renderWatermarkedCanvas(canvas, img, photo.metadata, config, rotation);
        }
      } catch (err) {
        console.error('Canvas render error:', err);
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    };

    draw();
    return () => {
      cancelled = true;
    };
  }, [photo, config, showOriginal]);

  if (!photo) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingEmpty(true);
        }}
        onDragLeave={() => setIsDraggingEmpty(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingEmpty(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onUploadFiles(e.dataTransfer.files);
          }
        }}
        className={`flex-1 flex flex-col items-center justify-center min-h-[380px] border border-dashed rounded-xl bg-white p-8 text-center transition-colors ${
          isDraggingEmpty ? 'border-blue-700 bg-blue-50/40' : 'border-neutral-300'
        }`}
      >
        <input
          ref={emptyInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onUploadFiles(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />
        <div className="w-12 h-12 rounded-xl bg-neutral-100 text-neutral-600 flex items-center justify-center mb-4">
          <Upload className="w-6 h-6" />
        </div>
        <p className="font-display text-lg font-semibold text-neutral-900">
          Mulai dengan Foto Anda
        </p>
        <p className="mt-1.5 text-sm text-neutral-500 max-w-md leading-relaxed">
          Seret dan lepas foto ke area ini, pilih dari perangkat, atau ambil foto langsung menggunakan kamera live dengan lokasi GPS & detail perangkat otomatis.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => emptyInputRef.current?.click()}
            className="px-4 py-2.5 text-xs font-semibold text-neutral-800 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Upload className="w-4 h-4" />
            <span>Unggah Foto</span>
          </button>
          <button
            type="button"
            onClick={onOpenLiveCamera}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap min-h-[40px]"
          >
            <Camera className="w-4 h-4" />
            <span>Buka Kamera Live</span>
          </button>
        </div>
      </div>
    );
  }

  const rotation = photo.rotation ?? 0;
  const swapDims = rotation === 90 || rotation === 270;
  const displayWidth = swapDims ? photo.height : photo.width;
  const displayHeight = swapDims ? photo.width : photo.height;

  const sizeKb =
    photo.fileSizeBytes >= 1024 * 1024
      ? `${(photo.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.round(photo.fileSizeBytes / 1024)} KB`;

  return (
    <div className="flex flex-col bg-white border border-neutral-200 rounded-xl overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3 bg-white">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-neutral-900 truncate max-w-[260px] sm:max-w-sm">
            {photo.name}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 tabular-nums mt-0.5">
            <span>
              {displayWidth} × {displayHeight} px
            </span>
            {rotation !== 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-blue-700 font-medium">{rotation}°</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{sizeKb}</span>
            {photo.metadata.deviceName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[180px]">{photo.metadata.deviceName}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onMouseDown={() => setShowOriginal(true)}
            onMouseUp={() => setShowOriginal(false)}
            onMouseLeave={() => setShowOriginal(false)}
            onTouchStart={() => setShowOriginal(true)}
            onTouchEnd={() => setShowOriginal(false)}
            className="px-3 py-2 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer select-none min-h-[36px]"
            title="Tekan & tahan untuk membandingkan foto asli"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showOriginal ? 'Foto Asli' : 'Bandingkan'}</span>
          </button>

          {totalPhotos > 1 && (
            <button
              type="button"
              onClick={onApplyMetadataToAll}
              className="px-3 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[36px]"
              title="Salin lokasi & catatan dari foto ini ke semua foto di antrean"
            >
              <CopyCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Terapkan Lokasi ke Semua</span>
              <span className="sm:hidden">Ke Semua</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDownloadSingle}
            className="px-3.5 py-2 text-xs font-medium text-neutral-800 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[36px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh</span>
          </button>

          <button
            type="button"
            onClick={onSaveSingleToDrive}
            disabled={isSavingToDrive}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60 min-h-[36px]"
          >
            {isSavingToDrive ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" />
            )}
            <span>{isSavingToDrive ? 'Menyimpan...' : 'Simpan ke Drive'}</span>
          </button>
        </div>
      </div>

      {/* Live Canvas Stage */}
      <div className="relative bg-neutral-100/80 flex items-center justify-center p-3 sm:p-5 min-h-[280px] sm:min-h-[430px] max-h-[62vh]">
        <canvas
          ref={canvasRef}
          className="max-w-full max-h-[56vh] w-auto h-auto rounded-lg shadow-sm object-contain bg-neutral-200"
        />
        {isRendering && (
          <div className="absolute bottom-3 right-3 px-2.5 py-1 bg-neutral-900/80 text-white text-[11px] rounded-md">
            Merender pratinjau...
          </div>
        )}
      </div>

      {/* Rotation Controls Bar (always visible on desktop, tablet, and mobile) */}
      <div className="px-4 py-2.5 border-t border-neutral-200 bg-white flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-neutral-600">
          Orientasi Foto {rotation !== 0 ? `(${rotation}°)` : ''}
        </span>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onRotateActive(-90)}
            className="px-3 py-1.5 text-xs font-medium text-neutral-800 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            title="Putar foto ke kiri 90°"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Putar Kiri 90°</span>
          </button>
          <button
            type="button"
            onClick={() => onRotateActive(90)}
            className="px-3 py-1.5 text-xs font-medium text-neutral-800 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            title="Putar foto ke kanan 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Putar Kanan 90°</span>
          </button>
        </div>
      </div>
    </div>
  );
};
