import React, { useEffect, useState, useCallback } from 'react';
import {
  Cloud,
  RefreshCw,
  Trash2,
  Download,
  ExternalLink,
  X,
  FolderOpen,
  Loader2,
} from 'lucide-react';
import { DriveFileItem } from '../types/watermark';
import {
  deleteDriveFile,
  fetchDriveFileObjectUrl,
  listSavedDrivePhotos,
} from '../lib/googleDrive';
import { ConfirmDialog } from './ConfirmDialog';

interface DriveGalleryViewProps {
  accessToken: string | null;
  folderId: string | null;
  userEmail: string | null;
  onSignIn: () => void;
  onGoToStudio: () => void;
  onSessionExpired: () => void;
}

export const DriveGalleryView: React.FC<DriveGalleryViewProps> = ({
  accessToken,
  folderId,
  userEmail,
  onSignIn,
  onGoToStudio,
  onSessionExpired,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<DriveFileItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DriveFileItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadFiles = useCallback(async () => {
    if (!accessToken || !folderId) return;
    setIsLoading(true);
    setError(null);
    try {
      const list = await listSavedDrivePhotos(accessToken, folderId);
      setFiles(list);

      // Load image previews safely using bearer token
      const urlMap: Record<string, string> = {};
      await Promise.all(
        list.slice(0, 24).map(async (item) => {
          if (item.mimeType.startsWith('image/')) {
            try {
              urlMap[item.id] = await fetchDriveFileObjectUrl(accessToken, item.id);
            } catch {
              // Ignore single thumbnail load errors
            }
          }
        })
      );
      setThumbUrls((prev) => {
        Object.values(prev).forEach((u) => URL.revokeObjectURL(u));
        return urlMap;
      });
    } catch (err: any) {
      if (err?.name === 'DriveAuthError') {
        onSessionExpired();
      } else {
        setError(err?.message || 'Gagal memuat berkas dari Google Drive.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, folderId, onSessionExpired]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  useEffect(() => {
    return () => {
      Object.values(thumbUrls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [thumbUrls]);

  const handleDownloadFile = async (file: DriveFileItem) => {
    if (!accessToken) return;
    try {
      const url = thumbUrls[file.id] || (await fetchDriveFileObjectUrl(accessToken, file.id));
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err: any) {
      if (err?.name === 'DriveAuthError') onSessionExpired();
    }
  };

  const handleConfirmDelete = async () => {
    if (!accessToken || !deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteDriveFile(accessToken, deleteTarget.id);
      setFiles((prev) => prev.filter((f) => f.id !== deleteTarget.id));
      setDeleteTarget(null);
      if (previewItem?.id === deleteTarget.id) {
        setPreviewItem(null);
      }
    } catch (err: any) {
      if (err?.name === 'DriveAuthError') {
        onSessionExpired();
      } else {
        setError(err?.message || 'Gagal menghapus berkas dari Google Drive.');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  if (!accessToken || !folderId) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-neutral-200 rounded-xl p-8 space-y-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
            <Cloud className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-neutral-900">
            Penyimpanan Google Drive Pribadi
          </h1>
          <p className="text-sm text-neutral-600 leading-relaxed">
            Masuk menggunakan akun Gmail Anda untuk menyimpan foto ber-watermark dan preset kustomisasi langsung di folder{' '}
            <span className="font-semibold text-neutral-800">Marka Studio</span> pada Google Drive masing-masing akun.
          </p>
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={onSignIn}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">Sign in with Google</span>
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-neutral-900">
            Arsip Google Drive
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 mt-1">
            <span>Akun: {userEmail}</span>
            <span aria-hidden="true">·</span>
            <span>Folder: Marka Studio</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{files.length} berkas tersimpan</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadFiles}
            disabled={isLoading}
            className="px-3.5 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
          <button
            type="button"
            onClick={onGoToStudio}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            Buat Watermark Baru
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
          {error}
        </div>
      )}

      {isLoading && files.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="bg-white border border-neutral-200 rounded-xl overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/3] bg-neutral-200" />
              <div className="p-3.5 space-y-2">
                <div className="h-3.5 bg-neutral-200 rounded w-3/4" />
                <div className="h-3 bg-neutral-100 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : files.length === 0 ? (
        <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-12 text-center space-y-3">
          <FolderOpen className="w-8 h-8 text-neutral-400 mx-auto" />
          <p className="font-display text-base font-semibold text-neutral-900">
            Folder Marka Studio Masih Kosong
          </p>
          <p className="text-sm text-neutral-500 max-w-md mx-auto">
            Simpan foto dari Editor Studio atau Proses Massal untuk mengarsipkannya di Google Drive akun {userEmail}.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {files.map((file) => {
            const thumb = thumbUrls[file.id];
            const sizeText = file.size
              ? `${Math.round(parseInt(file.size, 10) / 1024)} KB`
              : '';
            const dateText = file.createdTime
              ? new Date(file.createdTime).toLocaleDateString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })
              : '';

            return (
              <div
                key={file.id}
                className="bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setPreviewItem(file)}
                  className="aspect-[4/3] bg-neutral-100 overflow-hidden cursor-pointer relative group"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={file.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-neutral-400">
                      <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                  )}
                </button>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-neutral-900 truncate">
                      {file.name}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 mt-1 tabular-nums">
                      {dateText && <span>{dateText}</span>}
                      {dateText && sizeText && <span aria-hidden="true">·</span>}
                      {sizeText && <span>{sizeText}</span>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDownloadFile(file)}
                        className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-md cursor-pointer"
                        title="Unduh foto"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-md"
                          title="Buka di Google Drive"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(file)}
                      className="p-1.5 text-neutral-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                      title="Hapus dari Google Drive"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-neutral-950/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-4xl w-full bg-white rounded-xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
              <p className="text-sm font-semibold text-neutral-900 truncate">
                {previewItem.name}
              </p>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 text-neutral-500 hover:text-neutral-900 rounded-lg cursor-pointer"
                aria-label="Tutup pratinjau"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-neutral-900 flex items-center justify-center max-h-[75vh] p-4">
              {thumbUrls[previewItem.id] ? (
                <img
                  src={thumbUrls[previewItem.id]}
                  alt={previewItem.name}
                  referrerPolicy="no-referrer"
                  className="max-h-[68vh] w-auto object-contain rounded"
                />
              ) : (
                <Loader2 className="w-6 h-6 text-white animate-spin" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Explicit Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Berkas dari Google Drive?"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.name}" dari folder Marka Studio di Google Drive (${userEmail})? Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus Berkas"
        cancelLabel="Batal"
        isDanger
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
