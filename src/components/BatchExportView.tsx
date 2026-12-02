import React from 'react';
import {
  CloudUpload,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  Check,
} from 'lucide-react';
import {
  BatchDownloadMode,
  BatchExportProgress,
  ExportFormat,
  PhotoItem,
  WatermarkConfig,
} from '../types/watermark';
import { formatCoordinates, formatWatermarkDate } from '../lib/watermarkRenderer';

interface BatchExportViewProps {
  photos: PhotoItem[];
  config: WatermarkConfig;
  progress: BatchExportProgress;
  isDriveConnected: boolean;
  userEmail: string | null;
  onUpdateConfig: (partial: Partial<WatermarkConfig>) => void;
  onToggleBatchSelect: (id: string) => void;
  onSelectAllBatch: (selected: boolean) => void;
  onStartBatchZip: () => void;
  onStartBatchDrive: () => void;
  onConnectDrive: () => void;
  onBackToStudio: () => void;
}

export const BatchExportView: React.FC<BatchExportViewProps> = ({
  photos,
  config,
  progress,
  isDriveConnected,
  userEmail,
  onUpdateConfig,
  onToggleBatchSelect,
  onSelectAllBatch,
  onStartBatchZip,
  onStartBatchDrive,
  onConnectDrive,
  onBackToStudio,
}) => {
  const selectedPhotos = photos.filter((p) => p.selectedForBatch);
  const allSelected = photos.length > 0 && selectedPhotos.length === photos.length;
  const isBusy = progress.status === 'processing';
  const downloadMode = config.batchDownloadMode || 'individual';
  const formatExtLabel = config.exportFormat === 'image/png' ? 'PNG' : 'JPEG';
  const pct =
    progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackToStudio}
            className="text-xs font-medium text-neutral-600 hover:text-neutral-900 flex items-center gap-1.5 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Editor</span>
          </button>
          <h1 className="font-display text-2xl font-bold tracking-tight text-neutral-900">
            Proses Watermark Massal
          </h1>
          <p className="text-sm text-neutral-600 mt-1">
            Terapkan watermark ke seluruh foto terpilih secara bersamaan dan simpan ke perangkat atau Google Drive Anda.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={onStartBatchZip}
            disabled={isBusy || selectedPhotos.length === 0}
            className="px-4 py-2.5 text-xs font-semibold text-neutral-800 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50 min-h-[40px] whitespace-nowrap shrink-0"
          >
            {isBusy &&
            (progress.destination === 'zip' || progress.destination === 'individual') ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {downloadMode === 'zip'
                ? `Unduh ZIP (${selectedPhotos.length})`
                : selectedPhotos.length === 1
                ? `Unduh Foto (${formatExtLabel})`
                : `Unduh Per File (${selectedPhotos.length})`}
            </span>
          </button>

          {isDriveConnected ? (
            <button
              type="button"
              onClick={onStartBatchDrive}
              disabled={isBusy || selectedPhotos.length === 0}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50 min-h-[40px] whitespace-nowrap shrink-0"
            >
              {isBusy && progress.destination === 'drive' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>Simpan ke Google Drive ({selectedPhotos.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectDrive}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center gap-2 cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
            >
              <CloudUpload className="w-4 h-4" />
              <span>Hubungkan Google Drive</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress / Result Banner */}
      {progress.status !== 'idle' && (
        <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {progress.status === 'processing' && (
                <Loader2 className="w-4 h-4 text-blue-700 animate-spin" />
              )}
              {progress.status === 'done' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              )}
              {progress.status === 'error' && (
                <AlertCircle className="w-4 h-4 text-red-600" />
              )}
              <span className="text-sm font-semibold text-neutral-900">
                {progress.status === 'processing'
                  ? `Memproses ${progress.currentFileName}...`
                  : progress.status === 'done'
                  ? progress.destination === 'drive'
                    ? `${progress.uploadedCount} foto berhasil disimpan ke folder Marka Studio di Google Drive (${userEmail}).`
                    : progress.destination === 'individual'
                    ? progress.total === 1 && progress.currentFileName
                      ? `Foto "${progress.currentFileName}" berhasil diunduh sesuai pengaturan ekspor.`
                      : `${progress.completed} foto (${formatExtLabel}) berhasil diunduh per file.`
                    : `${progress.completed} foto berhasil dikemas dalam file ZIP.`
                  : progress.errorMessage || 'Terjadi kesalahan saat memproses batch.'}
              </span>
            </div>
            <span className="font-mono text-xs tabular-nums text-neutral-600">
              {progress.completed} / {progress.total} ({pct}%)
            </span>
          </div>
          <div className="w-full h-2 bg-neutral-100 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                progress.status === 'error'
                  ? 'bg-red-600'
                  : progress.status === 'done'
                  ? 'bg-emerald-600'
                  : 'bg-blue-700'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Export Settings Card */}
        <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-neutral-900">
            Pengaturan Ekspor
          </h2>

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1.5">
              Metode Unduh
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    id: 'individual',
                    label: `Per File (.${config.exportFormat === 'image/png' ? 'png' : 'jpg'})`,
                  },
                  { id: 'zip', label: 'Arsip ZIP (.zip)' },
                ] as { id: BatchDownloadMode; label: string }[]
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdateConfig({ batchDownloadMode: mode.id })}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    downloadMode === mode.id
                      ? 'border-blue-700 bg-blue-50 text-blue-800 font-semibold'
                      : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-neutral-500 mt-1.5 leading-relaxed">
              {downloadMode === 'individual'
                ? `Setiap foto diunduh terpisah dalam format ${formatExtLabel} sesuai pengaturan di bawah.`
                : `Seluruh foto (${formatExtLabel}) dikemas menjadi satu berkas .zip.`}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1.5">
              Format Berkas
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'image/jpeg', label: 'JPEG (Ringkas)' },
                  { id: 'image/png', label: 'PNG (Lossless)' },
                ] as { id: ExportFormat; label: string }[]
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => onUpdateConfig({ exportFormat: fmt.id })}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    config.exportFormat === fmt.id
                      ? 'border-blue-700 bg-blue-50 text-blue-800 font-semibold'
                      : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          </div>

          {config.exportFormat === 'image/jpeg' && (
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-neutral-700">Kualitas JPEG</span>
                <span className="font-mono tabular-nums text-neutral-500">
                  {Math.round(config.exportQuality * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.0}
                step={0.02}
                value={config.exportQuality}
                onChange={(e) =>
                  onUpdateConfig({ exportQuality: parseFloat(e.target.value) })
                }
                className="w-full studio-slider cursor-pointer"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1">
              Awalan Nama Berkas
            </label>
            <input
              type="text"
              value={config.filePrefix}
              onChange={(e) => onUpdateConfig({ filePrefix: e.target.value })}
              placeholder="marka_"
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
            />
          </div>

          <div className="pt-2 border-t border-neutral-200 text-xs text-neutral-600 space-y-1">
            <p className="font-medium text-neutral-800">Tujuan Penyimpanan Cloud</p>
            <p>
              {isDriveConnected && userEmail
                ? `Folder "Marka Studio" pada akun ${userEmail}`
                : 'Belum terhubung ke Google Drive. Masuk dengan akun Gmail Anda untuk menyimpan langsung ke Drive.'}
            </p>
          </div>
        </div>

        {/* Selected Photos Table */}
        <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between gap-3">
            <h2 className="font-display text-sm font-semibold text-neutral-900">
              Daftar Foto ({selectedPhotos.length} dari {photos.length} terpilih)
            </h2>
            <button
              type="button"
              onClick={() => onSelectAllBatch(!allSelected)}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              {allSelected ? 'Batal Pilih Semua' : 'Pilih Semua'}
            </button>
          </div>

          {photos.length === 0 ? (
            <div className="p-10 text-center text-sm text-neutral-500">
              Belum ada foto di antrean. Kembali ke Editor untuk mengunggah foto.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  onClick={() => onToggleBatchSelect(photo.id)}
                  className="px-4 sm:px-5 py-3 flex items-center gap-3.5 hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <button
                    type="button"
                    aria-label={`Pilih ${photo.name}`}
                    className={`w-5 h-5 rounded flex items-center justify-center shrink-0 transition-colors ${
                      photo.selectedForBatch
                        ? 'bg-blue-700 text-white'
                        : 'border border-neutral-300 bg-white text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  </button>

                  <img
                    src={photo.src}
                    alt={photo.name}
                    referrerPolicy="no-referrer"
                    className="w-14 h-11 rounded-md object-cover bg-neutral-100 shrink-0"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-neutral-900 truncate">
                      {photo.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 mt-0.5">
                      <span className="truncate max-w-[180px]">
                        {photo.metadata.locationName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatWatermarkDate(
                          photo.metadata.dateTimeIso,
                          config.dateFormat,
                          config.timezoneLabel
                        )}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[140px]">
                        {photo.metadata.deviceName}
                      </span>
                    </div>
                  </div>

                  <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-neutral-400 shrink-0">
                    {formatCoordinates(photo.metadata.latitude, photo.metadata.longitude)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
