import React, { useRef, useState } from 'react';
import { Upload, Check, Trash2, Layers, Camera } from 'lucide-react';
import { PhotoItem } from '../types/watermark';

interface PhotoQueueProps {
  photos: PhotoItem[];
  activePhotoId: string | null;
  onSelectActive: (id: string) => void;
  onToggleBatchSelect: (id: string) => void;
  onSelectAllBatch: (selected: boolean) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onRemovePhoto: (id: string) => void;
  onOpenBatchModal: () => void;
  onOpenLiveCamera: () => void;
}

export const PhotoQueue: React.FC<PhotoQueueProps> = ({
  photos,
  activePhotoId,
  onSelectActive,
  onToggleBatchSelect,
  onSelectAllBatch,
  onUploadFiles,
  onRemovePhoto,
  onOpenBatchModal,
  onOpenLiveCamera,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const selectedCount = photos.filter((p) => p.selectedForBatch).length;
  const allSelected = photos.length > 0 && selectedCount === photos.length;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`bg-white border rounded-xl p-4 transition-colors ${
        isDragging ? 'border-blue-700 bg-blue-50/40' : 'border-neutral-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 text-xs text-neutral-600">
          <span className="font-display text-sm font-semibold text-neutral-900">
            Antrean Foto ({photos.length})
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{selectedCount} dipilih untuk proses massal</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {photos.length > 0 && (
            <button
              type="button"
              onClick={() => onSelectAllBatch(!allSelected)}
              className="px-3 py-1.5 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[34px]"
            >
              {allSelected ? 'Batal Pilih Semua' : 'Pilih Semua'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenLiveCamera}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[34px]"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Kamera Live</span>
          </button>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[34px]"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Tambah Foto</span>
          </button>

          {selectedCount > 0 && (
            <button
              type="button"
              onClick={onOpenBatchModal}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[34px]"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Proses {selectedCount} Foto</span>
            </button>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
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

      {photos.length === 0 ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full py-8 border border-dashed border-neutral-300 rounded-lg flex flex-col items-center justify-center text-center hover:border-blue-600 transition-colors cursor-pointer"
        >
          <Upload className="w-5 h-5 text-neutral-400 mb-2" />
          <p className="text-sm font-medium text-neutral-800">
            Seret beberapa foto ke sini atau klik untuk memilih
          </p>
          <p className="text-xs text-neutral-500 mt-1">
            Mendukung JPG, PNG, WebP · Ekstraksi otomatis GPS, tanggal, dan nama perangkat
          </p>
        </button>
      ) : (
        <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
          {photos.map((item) => {
            const isActive = item.id === activePhotoId;
            return (
              <div
                key={item.id}
                className={`group relative shrink-0 w-32 sm:w-36 rounded-lg border overflow-hidden transition-all ${
                  isActive
                    ? 'border-blue-700 ring-2 ring-blue-700/20'
                    : 'border-neutral-200 hover:border-neutral-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectActive(item.id)}
                  className="block w-full text-left cursor-pointer focus-visible:outline-none"
                >
                  <div className="aspect-[4/3] bg-neutral-100 overflow-hidden">
                    <img
                      src={item.src}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-2 bg-white">
                    <p className="text-[11px] font-medium text-neutral-900 truncate">
                      {item.name}
                    </p>
                    <p className="text-[10px] text-neutral-500 truncate mt-0.5">
                      {item.metadata.locationName}
                    </p>
                  </div>
                </button>

                {/* Batch Checkbox */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleBatchSelect(item.id);
                  }}
                  aria-label={
                    item.selectedForBatch ? 'Hapus dari pilihan massal' : 'Pilih untuk proses massal'
                  }
                  className={`absolute top-1.5 left-1.5 w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                    item.selectedForBatch
                      ? 'bg-blue-700 text-white shadow-sm'
                      : 'bg-white/90 text-transparent border border-neutral-300 hover:border-neutral-500'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                </button>

                {/* Remove button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemovePhoto(item.id);
                  }}
                  aria-label="Hapus foto dari antrean"
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-white/90 text-neutral-600 hover:text-red-600 hover:bg-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          {/* Quick Camera Tile */}
          <button
            type="button"
            onClick={onOpenLiveCamera}
            className="shrink-0 w-28 sm:w-32 rounded-lg border border-dashed border-blue-300 hover:border-blue-700 hover:bg-blue-50/40 flex flex-col items-center justify-center gap-1.5 text-blue-700 transition-colors cursor-pointer min-h-[112px]"
          >
            <Camera className="w-4 h-4" />
            <span className="text-[11px] font-medium">Kamera Live</span>
          </button>

          {/* Quick Add Tile */}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="shrink-0 w-28 sm:w-32 rounded-lg border border-dashed border-neutral-300 hover:border-blue-700 hover:bg-blue-50/30 flex flex-col items-center justify-center gap-1.5 text-neutral-500 hover:text-blue-700 transition-colors cursor-pointer min-h-[112px]"
          >
            <Upload className="w-4 h-4" />
            <span className="text-[11px] font-medium">Unggah Foto</span>
          </button>
        </div>
      )}
    </div>
  );
};
