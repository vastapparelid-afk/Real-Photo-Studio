import React, { useEffect, useState, useCallback } from 'react';
import JSZip from 'jszip';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import {
  BatchExportProgress,
  PhotoItem,
  PhotoMetadata,
  PhotoRotation,
  WatermarkConfig,
  WatermarkPreset,
} from './types/watermark';
import {
  BUILTIN_PRESETS,
  DEFAULT_WATERMARK_CONFIG,
} from './lib/defaults';
import {
  AuthUserProfile,
  clearAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from './lib/googleAuth';
import {
  ensureAppFolder,
  loadPresetsFromDrive,
  savePresetsToDrive,
  uploadBlobToDrive,
} from './lib/googleDrive';
import { extractPhotoMetadata } from './lib/exifUtils';
import { loadImageElement, renderPhotoToBlob } from './lib/watermarkRenderer';
import { ActiveView, Header } from './components/Header';
import { PreviewCanvas } from './components/PreviewCanvas';
import { PhotoQueue } from './components/PhotoQueue';
import { InspectorPanel } from './components/InspectorPanel';
import { BatchExportView } from './components/BatchExportView';
import { DriveGalleryView } from './components/DriveGalleryView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GoogleMapPickerModal } from './components/GoogleMapPickerModal';
import { CapturedLivePhotoPayload, LiveCameraModal } from './components/LiveCameraModal';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('studio');
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [driveFolderId, setDriveFolderId] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [config, setConfig] = useState<WatermarkConfig>(DEFAULT_WATERMARK_CONFIG);

  const [customPresets, setCustomPresets] = useState<WatermarkPreset[]>([]);
  const [isSyncingPresets, setIsSyncingPresets] = useState(false);
  const [presetToDelete, setPresetToDelete] = useState<WatermarkPreset | null>(null);

  const [isSavingSingleDrive, setIsSavingSingleDrive] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchExportProgress>({
    total: 0,
    completed: 0,
    currentFileName: '',
    status: 'idle',
    destination: 'zip',
    uploadedCount: 0,
  });

  const [toast, setToast] = useState<ToastState | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [isLiveCameraOpen, setIsLiveCameraOpen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Bootstrap Drive folder & user presets when signed in with token
  const bootstrapDriveWorkspace = useCallback(
    async (token: string) => {
      try {
        const folderId = await ensureAppFolder(token);
        setDriveFolderId(folderId);
        setIsSyncingPresets(true);
        const savedPresets = await loadPresetsFromDrive(token, folderId);
        if (savedPresets) {
          setCustomPresets(savedPresets.filter((p) => !p.isDefault));
        }
      } catch (err: any) {
        if (err?.name === 'DriveAuthError') {
          clearAccessToken();
          setAccessToken(null);
          setDriveFolderId(null);
        } else {
          showToast('error', err?.message || 'Gagal menghubungkan folder Google Drive.');
        }
      } finally {
        setIsSyncingPresets(false);
      }
    },
    [showToast]
  );

  // Initialize Firebase Auth listener (supports both popup and mobile redirect return)
  useEffect(() => {
    const unsub = initAuth((authUser, token) => {
      setUser(authUser);
      setAccessToken(token);
      if (!authUser || !token) {
        setDriveFolderId(null);
        if (!authUser) setCustomPresets([]);
      } else {
        void bootstrapDriveWorkspace(token);
      }
    });
    return () => unsub();
  }, [bootstrapDriveWorkspace]);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const { user: loggedInUser, accessToken: token } = await googleSignIn();
      setUser(loggedInUser);
      setAccessToken(token);
      await bootstrapDriveWorkspace(token);
      showToast(
        'success',
        `Terhubung sebagai ${loggedInUser.email}. Penyimpanan Google Drive siap digunakan.`
      );
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        const msg = err?.message || 'Gagal masuk menggunakan akun Google.';
        setAuthError(msg);
        showToast('error', msg);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutGoogle();
    setUser(null);
    setAccessToken(null);
    setDriveFolderId(null);
    setCustomPresets([]);
    showToast('success', 'Anda telah keluar dari akun Google.');
  };

  const handleSessionExpired = useCallback(() => {
    clearAccessToken();
    setAccessToken(null);
    setDriveFolderId(null);
    showToast(
      'error',
      'Sesi Google Drive Anda telah berakhir. Klik "Hubungkan Drive" untuk melanjutkan.'
    );
  }, [showToast]);

  const activePhoto = photos.find((p) => p.id === activePhotoId) || photos[0] || null;
  const selectedCount = photos.filter((p) => p.selectedForBatch).length;
  const allPresets = [...customPresets, ...BUILTIN_PRESETS];

  const handleUpdateConfig = (partial: Partial<WatermarkConfig>) => {
    setConfig((prev) => ({ ...prev, ...partial }));
  };

  const handleUpdateActiveMetadata = (partial: Partial<PhotoMetadata>) => {
    if (!activePhoto) return;
    setPhotos((prev) =>
      prev.map((item) =>
        item.id === activePhoto.id
          ? { ...item, metadata: { ...item.metadata, ...partial } }
          : item
      )
    );
  };

  const handleApplyMetadataToAll = () => {
    if (!activePhoto) return;
    const { locationName, addressDetail, latitude, longitude, customNote } =
      activePhoto.metadata;
    setPhotos((prev) =>
      prev.map((item) => ({
        ...item,
        metadata: {
          ...item.metadata,
          locationName,
          addressDetail,
          latitude,
          longitude,
          customNote,
        },
      }))
    );
    showToast(
      'success',
      'Keterangan lokasi dan catatan diterapkan ke seluruh foto di antrean.'
    );
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const validFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (validFiles.length === 0) {
      showToast('error', 'Pilih berkas gambar yang valid (JPG, PNG, atau WebP).');
      return;
    }

    const newItems: PhotoItem[] = await Promise.all(
      validFiles.map(async (file, idx) => {
        const objectUrl = URL.createObjectURL(file);
        let width = 1600;
        let height = 1200;
        try {
          const img = await loadImageElement(objectUrl);
          width = img.naturalWidth || 1600;
          height = img.naturalHeight || 1200;
        } catch {
          // fallback dimensions
        }

        const metadata = await extractPhotoMetadata(file);
        return {
          id: `upload-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          src: objectUrl,
          width,
          height,
          fileSizeBytes: file.size,
          selectedForBatch: true,
          exifLoaded: true,
          metadata,
        };
      })
    );

    setPhotos((prev) => {
      // If only untouched initial samples were present, keep them or append smoothly
      return [...prev, ...newItems];
    });
    if (newItems[0]) {
      setActivePhotoId(newItems[0].id);
    }
    showToast(
      'success',
      `${newItems.length} foto ditambahkan dan metadata EXIF diekstrak otomatis.`
    );
  };

  const handleCaptureLivePhoto = (payload: CapturedLivePhotoPayload) => {
    const objectUrl = URL.createObjectURL(payload.file);
    const newItem: PhotoItem = {
      id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: payload.file.name,
      src: objectUrl,
      width: payload.width,
      height: payload.height,
      fileSizeBytes: payload.file.size,
      selectedForBatch: true,
      exifLoaded: true,
      metadata: payload.metadata,
    };
    setPhotos((prev) => [...prev, newItem]);
    setActivePhotoId(newItem.id);
    showToast(
      'success',
      `Foto kamera live diambil (${payload.metadata.deviceName} · ${payload.metadata.locationName}).`
    );
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target && target.src.startsWith('blob:')) {
        URL.revokeObjectURL(target.src);
      }
      const next = prev.filter((p) => p.id !== id);
      if (activePhotoId === id) {
        setActivePhotoId(next[0]?.id || null);
      }
      return next;
    });
  };

  const handleToggleBatchSelect = (id: string) => {
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, selectedForBatch: !p.selectedForBatch } : p
      )
    );
  };

  const handleSelectAllBatch = (selected: boolean) => {
    setPhotos((prev) => prev.map((p) => ({ ...p, selectedForBatch: selected })));
  };

  const buildOutputFilename = (originalName: string) => {
    const ext = config.exportFormat === 'image/png' ? 'png' : 'jpg';
    const base = originalName.replace(/\.[^.]+$/, '');
    return `${config.filePrefix}${base}.${ext}`;
  };

  const handleRotateActivePhoto = (deltaDegrees: 90 | -90) => {
    if (!activePhoto) return;
    setPhotos((prev) =>
      prev.map((p) => {
        if (p.id !== activePhoto.id) return p;
        const current = p.rotation ?? 0;
        const next = (((current + deltaDegrees + 360) % 360) as PhotoRotation);
        return { ...p, rotation: next };
      })
    );
  };

  const handleDownloadSingle = async () => {
    if (!activePhoto) return;
    try {
      const blob = await renderPhotoToBlob(
        activePhoto.src,
        activePhoto.metadata,
        config,
        activePhoto.rotation ?? 0
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildOutputFilename(activePhoto.name);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('success', 'Foto ber-watermark berhasil diunduh.');
    } catch (err: any) {
      showToast('error', err?.message || 'Gagal mengekspor foto.');
    }
  };

  const handleSaveSingleToDrive = async () => {
    if (!activePhoto) return;
    if (!accessToken || !driveFolderId) {
      await handleGoogleSignIn();
      return;
    }

    setIsSavingSingleDrive(true);
    try {
      const blob = await renderPhotoToBlob(
        activePhoto.src,
        activePhoto.metadata,
        config,
        activePhoto.rotation ?? 0
      );
      const outName = buildOutputFilename(activePhoto.name);
      await uploadBlobToDrive(
        accessToken,
        driveFolderId,
        blob,
        outName,
        config.exportFormat,
        `Lokasi: ${activePhoto.metadata.locationName} | Perangkat: ${activePhoto.metadata.deviceName}`
      );
      showToast(
        'success',
        `"${outName}" tersimpan ke Google Drive (${user?.email}).`
      );
    } catch (err: any) {
      if (err?.name === 'DriveAuthError') {
        handleSessionExpired();
      } else {
        showToast('error', err?.message || 'Gagal mengunggah foto ke Google Drive.');
      }
    } finally {
      setIsSavingSingleDrive(false);
    }
  };

  const handleStartBatchZip = async () => {
    const targets = photos.filter((p) => p.selectedForBatch);
    if (targets.length === 0) return;

    const downloadMode = config.batchDownloadMode || 'individual';
    const usedNames = new Set<string>();
    const makeUniqueOutputFilename = (originalName: string) => {
      const candidate = buildOutputFilename(originalName);
      if (!usedNames.has(candidate)) {
        usedNames.add(candidate);
        return candidate;
      }
      const dotIdx = candidate.lastIndexOf('.');
      const stem = dotIdx >= 0 ? candidate.slice(0, dotIdx) : candidate;
      const ext = dotIdx >= 0 ? candidate.slice(dotIdx) : '';
      let counter = 2;
      let unique = `${stem}_${counter}${ext}`;
      while (usedNames.has(unique)) {
        counter++;
        unique = `${stem}_${counter}${ext}`;
      }
      usedNames.add(unique);
      return unique;
    };

    if (downloadMode === 'individual') {
      setBatchProgress({
        total: targets.length,
        completed: 0,
        currentFileName: targets[0].name,
        status: 'processing',
        destination: 'individual',
        uploadedCount: 0,
      });

      let lastOutName = '';
      try {
        for (let i = 0; i < targets.length; i++) {
          const photo = targets[i];
          const outName = makeUniqueOutputFilename(photo.name);
          lastOutName = outName;
          setBatchProgress((prev) => ({
            ...prev,
            currentFileName: outName,
            completed: i,
          }));

          const blob = await renderPhotoToBlob(
            photo.src,
            photo.metadata,
            config,
            photo.rotation ?? 0
          );
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = outName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1500);

          if (i < targets.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 280));
          }
        }

        setBatchProgress({
          total: targets.length,
          completed: targets.length,
          currentFileName: targets.length === 1 ? lastOutName : '',
          status: 'done',
          destination: 'individual',
          uploadedCount: targets.length,
        });
      } catch (err: any) {
        setBatchProgress((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: err?.message || 'Gagal mengunduh foto.',
        }));
      }
      return;
    }

    setBatchProgress({
      total: targets.length,
      completed: 0,
      currentFileName: targets[0].name,
      status: 'processing',
      destination: 'zip',
      uploadedCount: 0,
    });

    try {
      const zip = new JSZip();
      for (let i = 0; i < targets.length; i++) {
        const photo = targets[i];
        setBatchProgress((prev) => ({
          ...prev,
          currentFileName: photo.name,
          completed: i,
        }));
        const blob = await renderPhotoToBlob(
          photo.src,
          photo.metadata,
          config,
          photo.rotation ?? 0
        );
        zip.file(makeUniqueOutputFilename(photo.name), blob);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `marka-studio-batch-${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      setBatchProgress({
        total: targets.length,
        completed: targets.length,
        currentFileName: '',
        status: 'done',
        destination: 'zip',
        uploadedCount: targets.length,
      });
    } catch (err: any) {
      setBatchProgress((prev) => ({
        ...prev,
        status: 'error',
        errorMessage: err?.message || 'Gagal membuat berkas ZIP.',
      }));
    }
  };

  const handleStartBatchDrive = async () => {
    if (!accessToken || !driveFolderId) {
      await handleGoogleSignIn();
      return;
    }

    const targets = photos.filter((p) => p.selectedForBatch);
    if (targets.length === 0) return;

    setBatchProgress({
      total: targets.length,
      completed: 0,
      currentFileName: targets[0].name,
      status: 'processing',
      destination: 'drive',
      uploadedCount: 0,
    });

    let uploaded = 0;
    try {
      for (let i = 0; i < targets.length; i++) {
        const photo = targets[i];
        setBatchProgress((prev) => ({
          ...prev,
          currentFileName: photo.name,
          completed: i,
        }));
        const blob = await renderPhotoToBlob(
          photo.src,
          photo.metadata,
          config,
          photo.rotation ?? 0
        );
        const outName = buildOutputFilename(photo.name);
        await uploadBlobToDrive(
          accessToken,
          driveFolderId,
          blob,
          outName,
          config.exportFormat,
          `Lokasi: ${photo.metadata.locationName} | Perangkat: ${photo.metadata.deviceName}`
        );
        uploaded++;
      }

      setBatchProgress({
        total: targets.length,
        completed: targets.length,
        currentFileName: '',
        status: 'done',
        destination: 'drive',
        uploadedCount: uploaded,
      });
    } catch (err: any) {
      if (err?.name === 'DriveAuthError') {
        handleSessionExpired();
      }
      setBatchProgress((prev) => ({
        ...prev,
        status: 'error',
        uploadedCount: uploaded,
        errorMessage: err?.message || 'Gagal mengunggah sebagian foto ke Google Drive.',
      }));
    }
  };

  const handleSavePreset = async (name: string, description: string) => {
    const newPreset: WatermarkPreset = {
      id: `custom-${Date.now()}`,
      name,
      description,
      config: { ...config },
      createdAt: new Date().toISOString(),
      isDefault: false,
    };

    const nextPresets = [newPreset, ...customPresets];
    setCustomPresets(nextPresets);

    if (accessToken && driveFolderId) {
      setIsSyncingPresets(true);
      try {
        await savePresetsToDrive(accessToken, driveFolderId, nextPresets);
        showToast('success', `Preset "${name}" disimpan ke Google Drive akun Anda.`);
      } catch (err: any) {
        if (err?.name === 'DriveAuthError') {
          handleSessionExpired();
        } else {
          showToast('error', 'Preset disimpan lokal, namun gagal sinkron ke Drive.');
        }
      } finally {
        setIsSyncingPresets(false);
      }
    } else {
      showToast('success', `Preset "${name}" disimpan untuk sesi ini.`);
    }
  };

  const handleRequestDeletePreset = (preset: WatermarkPreset) => {
    if (accessToken && driveFolderId) {
      setPresetToDelete(preset);
    } else {
      setCustomPresets((prev) => prev.filter((p) => p.id !== preset.id));
    }
  };

  const handleConfirmDeletePreset = async () => {
    if (!presetToDelete) return;
    const nextPresets = customPresets.filter((p) => p.id !== presetToDelete.id);
    setCustomPresets(nextPresets);
    setPresetToDelete(null);

    if (accessToken && driveFolderId) {
      setIsSyncingPresets(true);
      try {
        await savePresetsToDrive(accessToken, driveFolderId, nextPresets);
        showToast('success', 'Preset berhasil dihapus dari Google Drive.');
      } catch (err: any) {
        if (err?.name === 'DriveAuthError') {
          handleSessionExpired();
        } else {
          showToast('error', 'Gagal memperbarui daftar preset di Google Drive.');
        }
      } finally {
        setIsSyncingPresets(false);
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50 text-neutral-900">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        activeView={activeView}
        onChangeView={setActiveView}
        user={user}
        hasDriveToken={Boolean(accessToken && driveFolderId)}
        isSigningIn={isSigningIn}
        onGoogleSignIn={handleGoogleSignIn}
        onLogout={handleLogout}
        selectedCount={selectedCount}
      />

      {authError && (
        <div className="bg-red-50 border-b border-red-200 text-red-800 px-4 py-2.5 text-xs flex items-center justify-between gap-3">
          <div className="max-w-[1440px] mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{authError}</span>
            </div>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="p-1 text-red-500 hover:text-red-800 cursor-pointer shrink-0"
              aria-label="Tutup pesan error login"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-neutral-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-start gap-2.5 text-xs">
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-neutral-400 hover:text-white cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <main className="flex-1">
        {activeView === 'studio' && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 sm:py-5">
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_370px] gap-5 items-start">
              {/* Left Workspace: Live Canvas + Multi-Photo Queue */}
              <div className="space-y-4 min-w-0">
                <PreviewCanvas
                  photo={activePhoto}
                  config={config}
                  isSavingToDrive={isSavingSingleDrive}
                  onDownloadSingle={handleDownloadSingle}
                  onSaveSingleToDrive={handleSaveSingleToDrive}
                  onApplyMetadataToAll={handleApplyMetadataToAll}
                  onRotateActive={handleRotateActivePhoto}
                  onUploadFiles={handleUploadFiles}
                  onOpenLiveCamera={() => setIsLiveCameraOpen(true)}
                  totalPhotos={photos.length}
                />

                <PhotoQueue
                  photos={photos}
                  activePhotoId={activePhoto?.id || null}
                  onSelectActive={setActivePhotoId}
                  onToggleBatchSelect={handleToggleBatchSelect}
                  onSelectAllBatch={handleSelectAllBatch}
                  onUploadFiles={handleUploadFiles}
                  onRemovePhoto={handleRemovePhoto}
                  onOpenBatchModal={() => setActiveView('batch')}
                  onOpenLiveCamera={() => setIsLiveCameraOpen(true)}
                />
              </div>

              {/* Right Sidebar: Detailed Customization Controls */}
              <InspectorPanel
                config={config}
                metadata={
                  activePhoto?.metadata || {
                    locationName: '',
                    addressDetail: '',
                    latitude: null,
                    longitude: null,
                    dateTimeIso: '',
                    deviceName: '',
                    lensInfo: '',
                    customNote: '',
                  }
                }
                presets={allPresets}
                isDriveConnected={Boolean(accessToken && driveFolderId)}
                isSyncingPresets={isSyncingPresets}
                onUpdateConfig={handleUpdateConfig}
                onUpdateMetadata={handleUpdateActiveMetadata}
                onApplyPreset={(preset) => {
                  setConfig({ ...preset.config });
                  showToast('success', `Preset "${preset.name}" diterapkan.`);
                }}
                onSavePreset={handleSavePreset}
                onDeletePreset={handleRequestDeletePreset}
                onOpenMapPicker={() => setIsMapPickerOpen(true)}
              />
            </div>
          </div>
        )}

        {activeView === 'batch' && (
          <BatchExportView
            photos={photos}
            config={config}
            progress={batchProgress}
            isDriveConnected={Boolean(accessToken && driveFolderId)}
            userEmail={user?.email || null}
            onUpdateConfig={handleUpdateConfig}
            onToggleBatchSelect={handleToggleBatchSelect}
            onSelectAllBatch={handleSelectAllBatch}
            onStartBatchZip={handleStartBatchZip}
            onStartBatchDrive={handleStartBatchDrive}
            onConnectDrive={handleGoogleSignIn}
            onBackToStudio={() => setActiveView('studio')}
          />
        )}

        {activeView === 'drive' && (
          <DriveGalleryView
            accessToken={accessToken}
            folderId={driveFolderId}
            userEmail={user?.email || null}
            onSignIn={handleGoogleSignIn}
            onGoToStudio={() => setActiveView('studio')}
            onSessionExpired={handleSessionExpired}
          />
        )}
      </main>

      {/* Preset Delete Confirmation for Google Drive */}
      <ConfirmDialog
        open={Boolean(presetToDelete)}
        title="Hapus Preset dari Google Drive?"
        description={`Preset "${presetToDelete?.name}" akan dihapus dari berkas pengaturan akun Google Drive (${user?.email}).`}
        confirmLabel="Hapus Preset"
        cancelLabel="Batal"
        isDanger
        onConfirm={handleConfirmDeletePreset}
        onCancel={() => setPresetToDelete(null)}
      />

      <GoogleMapPickerModal
        open={isMapPickerOpen}
        initialLat={activePhoto?.metadata.latitude ?? null}
        initialLng={activePhoto?.metadata.longitude ?? null}
        initialLocationName={activePhoto?.metadata.locationName ?? ''}
        initialAddressDetail={activePhoto?.metadata.addressDetail ?? ''}
        onConfirm={(picked) => {
          handleUpdateActiveMetadata({
            latitude: picked.latitude,
            longitude: picked.longitude,
            locationName: picked.locationName,
            addressDetail: picked.addressDetail,
          });
          setIsMapPickerOpen(false);
          showToast('success', `Titik lokasi Google Maps diterapkan (${picked.latitude.toFixed(5)}, ${picked.longitude.toFixed(5)}).`);
        }}
        onClose={() => setIsMapPickerOpen(false)}
      />

      <LiveCameraModal
        open={isLiveCameraOpen}
        onCapture={handleCaptureLivePhoto}
        onFallbackFilePick={handleUploadFiles}
        onClose={() => setIsLiveCameraOpen(false)}
      />
    </div>
  );
}
