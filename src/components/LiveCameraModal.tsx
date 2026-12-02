import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  RefreshCw,
  X,
  MapPin,
  Smartphone,
  Clock,
  CloudSun,
  Loader2,
  Check,
  Upload,
} from 'lucide-react';
import { PhotoMetadata } from '../types/watermark';
import {
  detectDetailedDeviceName,
  fetchLiveWeatherCondition,
  LiveWeatherInfo,
  reverseGeocode,
  toLocalDateTimeInputValue,
} from '../lib/exifUtils';

export interface CapturedLivePhotoPayload {
  file: File;
  width: number;
  height: number;
  metadata: PhotoMetadata;
}

interface LiveCameraModalProps {
  open: boolean;
  onCapture: (payload: CapturedLivePhotoPayload) => void;
  onFallbackFilePick: (files: FileList) => void;
  onClose: () => void;
}

export const LiveCameraModal: React.FC<LiveCameraModalProps> = ({
  open,
  onCapture,
  onFallbackFilePick,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [videoDims, setVideoDims] = useState<{ width: number; height: number } | null>(null);
  const [resolvedFacing, setResolvedFacing] = useState<'environment' | 'user' | null>(null);

  // Live Clock
  const [now, setNow] = useState<Date>(() => new Date());

  // Live Device Info
  const [deviceName, setDeviceName] = useState<string>('Mendeteksi perangkat...');
  const [baseCameraSpec, setBaseCameraSpec] = useState<string>('Live Camera');
  const [cameraSpec, setCameraSpec] = useState<string>('Live Camera');

  // Live GPS & Location
  const [liveCoords, setLiveCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    altitude: number | null;
  } | null>(null);
  const [locationName, setLocationName] = useState<string>('Mencari lokasi live...');
  const [addressDetail, setAddressDetail] = useState<string>('Mengaktifkan GPS perangkat...');
  const [gpsStatusError, setGpsStatusError] = useState<string | null>(null);
  const lastGeocodedRef = useRef<{ lat: number; lng: number } | null>(null);

  // Live Weather / Condition
  const [weatherInfo, setWeatherInfo] = useState<LiveWeatherInfo | null>(null);
  const [customConditionNote, setCustomConditionNote] = useState<string>('');
  const [capturedCount, setCapturedCount] = useState<number>(0);

  const stopActiveStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setVideoDims(null);
    setResolvedFacing(null);
  }, []);

  // Tick live clock every second while modal is open
  useEffect(() => {
    if (!open) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [open]);

  // Start / restart camera stream using native sensor aspect ratio
  const startCamera = useCallback(async () => {
    if (!open) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Browser ini tidak mendukung akses kamera langsung. Gunakan tombol Kamera Bawaan HP di bawah.'
      );
      return;
    }

    setIsStartingCamera(true);
    setCameraError(null);
    stopActiveStream();

    try {
      const primaryConstraint: MediaTrackConstraints = selectedDeviceId
        ? {
            deviceId: { exact: selectedDeviceId },
            width: { ideal: 1920 },
          }
        : {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
          };

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: primaryConstraint,
          audio: false,
        });
      } catch (firstErr: any) {
        if (firstErr?.name === 'NotAllowedError') {
          throw firstErr;
        }
        // Fallback without width hint so strict mobile/webcam drivers use native defaults
        stream = await navigator.mediaDevices.getUserMedia({
          video: selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId } }
            : { facingMode },
          audio: false,
        });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }

      const activeTrack = stream.getVideoTracks()[0];
      const trackSettings = activeTrack?.getSettings();
      const trackFacing =
        trackSettings?.facingMode === 'user' || trackSettings?.facingMode === 'environment'
          ? trackSettings.facingMode
          : null;
      setResolvedFacing(trackFacing);

      const devInfo = await detectDetailedDeviceName(activeTrack?.label);
      setDeviceName(devInfo.deviceName);
      setBaseCameraSpec(devInfo.cameraSpec);

      if (trackSettings?.width && trackSettings?.height) {
        setVideoDims({ width: trackSettings.width, height: trackSettings.height });
        setCameraSpec(`${devInfo.cameraSpec} · ${trackSettings.width}×${trackSettings.height}`);
      } else {
        setCameraSpec(devInfo.cameraSpec);
      }

      // Enumerate available cameras once permission is granted
      const allDevs = await navigator.mediaDevices.enumerateDevices();
      setDevices(allDevs.filter((d) => d.kind === 'videoinput'));
    } catch (err: any) {
      setCameraError(
        err?.name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Izinkan akses kamera di browser atau gunakan Kamera Bawaan HP.'
          : 'Kamera tidak tersedia atau sedang digunakan aplikasi lain.'
      );
    } finally {
      setIsStartingCamera(false);
    }
  }, [open, facingMode, selectedDeviceId, stopActiveStream]);

  useEffect(() => {
    if (open) {
      setCapturedCount(0);
      void startCamera();
    } else {
      stopActiveStream();
    }
    return () => stopActiveStream();
  }, [open, startCamera, stopActiveStream]);

  // Live GPS + Reverse Geocoding + Live Weather watcher
  useEffect(() => {
    if (!open) return;
    if (!navigator.geolocation) {
      setGpsStatusError('Geolocation tidak didukung browser.');
      return;
    }

    setGpsStatusError(null);
    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy);
        const altitude =
          typeof pos.coords.altitude === 'number' ? Math.round(pos.coords.altitude) : null;

        setLiveCoords({ lat, lng, accuracy, altitude });
        setGpsStatusError(null);

        // Only re-fetch reverse geocode & weather if moved > ~35m or first fix
        const prev = lastGeocodedRef.current;
        const movedEnough =
          !prev ||
          Math.abs(prev.lat - lat) > 0.00035 ||
          Math.abs(prev.lng - lng) > 0.00035;

        if (movedEnough) {
          lastGeocodedRef.current = { lat, lng };
          const [geo, weather] = await Promise.all([
            reverseGeocode(lat, lng),
            fetchLiveWeatherCondition(lat, lng),
          ]);
          setLocationName(geo.locationName);
          setAddressDetail(geo.addressDetail);
          if (weather) {
            setWeatherInfo(weather);
          }
        }
      },
      (err) => {
        setGpsStatusError(
          err.code === 1
            ? 'Izin lokasi GPS ditolak. Aktifkan lokasi untuk menempelkan koordinat live.'
            : 'Menunggu sinyal GPS yang akurat...'
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [open]);

  if (!open) return null;

  const syncVideoDimensions = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    setVideoDims((prev) => (prev && prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    setCameraSpec(`${baseCameraSpec} · ${w}×${h}`);
  };

  const isFrontMirrored =
    resolvedFacing === 'user' || (facingMode === 'user' && !selectedDeviceId);

  const handleToggleFacing = () => {
    setSelectedDeviceId('');
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const w = video.videoWidth;
    const h = video.videoHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (isFrontMirrored) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const captureDate = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const stampName = `live_${captureDate.getFullYear()}${pad(
          captureDate.getMonth() + 1
        )}${pad(captureDate.getDate())}_${pad(captureDate.getHours())}${pad(
          captureDate.getMinutes()
        )}${pad(captureDate.getSeconds())}.jpg`;

        const file = new File([blob], stampName, { type: 'image/jpeg' });

        const liveConditionParts: string[] = [];
        if (weatherInfo) {
          liveConditionParts.push(weatherInfo.summary);
        }
        if (liveCoords) {
          const altText =
            liveCoords.altitude !== null ? ` · Elevasi ${liveCoords.altitude}m` : '';
          liveConditionParts.push(`Akurasi GPS ±${liveCoords.accuracy}m${altText}`);
        }
        if (customConditionNote.trim()) {
          liveConditionParts.unshift(customConditionNote.trim());
        }

        const metadata: PhotoMetadata = {
          locationName:
            locationName === 'Mencari lokasi live...'
              ? 'Lokasi Live Perangkat'
              : locationName,
          addressDetail:
            addressDetail === 'Mengaktifkan GPS perangkat...'
              ? 'Pengambilan foto langsung'
              : addressDetail,
          latitude: liveCoords?.lat ?? null,
          longitude: liveCoords?.lng ?? null,
          dateTimeIso: toLocalDateTimeInputValue(captureDate),
          deviceName,
          lensInfo: cameraSpec,
          customNote: liveConditionParts.join(' · '),
        };

        setCapturedCount((c) => c + 1);
        onCapture({
          file,
          width: w,
          height: h,
          metadata,
        });
      },
      'image/jpeg',
      0.95
    );
  };

  const formattedClock = now.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const formattedDate = now.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-neutral-950/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl bg-white border border-neutral-200 rounded-xl overflow-hidden shadow-2xl flex flex-col max-h-[96dvh]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold text-neutral-900">
              Kamera Langsung (HP & Webcam)
            </h2>
            <p className="text-[11px] text-neutral-500 truncate">
              {videoDims
                ? `Skala asli kamera: ${videoDims.width} × ${videoDims.height} px (${
                    videoDims.height > videoDims.width ? 'Potret' : 'Lanskap'
                  })`
                : 'Mengambil foto real-life dengan perangkat, cuaca live, waktu, dan lokasi GPS otomatis.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer shrink-0"
            aria-label="Tutup kamera"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Viewfinder */}
        <div className="relative bg-neutral-950 flex-1 min-h-[240px] flex items-center justify-center overflow-hidden p-1.5 sm:p-3">
          {cameraError ? (
            <div className="p-6 text-center max-w-md space-y-4">
              <Camera className="w-8 h-8 text-neutral-400 mx-auto" />
              <p className="text-sm text-neutral-200 leading-relaxed">{cameraError}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={startCamera}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-neutral-800 hover:bg-neutral-700 rounded-lg cursor-pointer"
                >
                  Coba Lagi
                </button>
                <button
                  type="button"
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Kamera Bawaan HP</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="relative flex items-center justify-center max-w-full max-h-[58dvh]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={syncVideoDimensions}
                onResize={syncVideoDimensions}
                style={
                  videoDims
                    ? { aspectRatio: `${videoDims.width} / ${videoDims.height}` }
                    : undefined
                }
                className={`block max-w-full max-h-[58dvh] w-auto h-auto object-contain rounded-md bg-black ${
                  isFrontMirrored ? '-scale-x-100' : ''
                }`}
              />

              {isStartingCamera && (
                <div className="absolute inset-0 bg-neutral-950/75 flex items-center justify-center gap-2 text-xs text-white rounded-md">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mengaktifkan kamera...</span>
                </div>
              )}

              {/* Live Telemetry HUD Overlay */}
              <div className="absolute bottom-2.5 left-2.5 right-2.5 bg-neutral-950/70 backdrop-blur-xs border border-white/15 rounded-lg p-2.5 text-white space-y-1 pointer-events-none">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                  <span className="font-semibold flex items-center gap-1.5 truncate">
                    <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span className="truncate">{locationName}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-blue-300 shrink-0">
                    {liveCoords
                      ? `${liveCoords.lat.toFixed(5)}, ${liveCoords.lng.toFixed(5)} (±${liveCoords.accuracy}m)`
                      : gpsStatusError || 'Mencari GPS...'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-200">
                  <span className="flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="w-3 h-3 text-neutral-400" />
                    {formattedDate} · {formattedClock}
                  </span>
                  <span className="flex items-center gap-1">
                    <Smartphone className="w-3 h-3 text-neutral-400" />
                    {deviceName}
                  </span>
                  {weatherInfo && (
                    <span className="flex items-center gap-1 text-amber-200">
                      <CloudSun className="w-3 h-3" />
                      {weatherInfo.summary}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Native Mobile Camera Input Fallback */}
          <input
            ref={nativeCameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onFallbackFilePick(e.target.files);
                e.target.value = '';
                onClose();
              }
            }}
            className="hidden"
          />
        </div>

        {/* Live Controls & Device/Condition Adjustments */}
        <div className="p-4 bg-white border-t border-neutral-200 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                Perangkat Terdeteksi (Bisa Disesuaikan)
              </label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                Catatan Keadaan Lapangan (Opsional)
              </label>
              <input
                type="text"
                value={customConditionNote}
                onChange={(e) => setCustomConditionNote(e.target.value)}
                placeholder="Mis. Survei Lapangan · Kondisi Ramai"
                className="w-full px-3 py-1.5 text-xs bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleFacing}
                className="px-3 py-2 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{facingMode === 'environment' ? 'Kamera Belakang' : 'Kamera Depan'}</span>
              </button>

              {devices.length > 1 && (
                <select
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  className="px-2.5 py-2 text-xs bg-neutral-100 border border-neutral-200 rounded-lg max-w-[160px]"
                  aria-label="Pilih kamera"
                >
                  <option value="">Otomatis</option>
                  {devices.map((dev, idx) => (
                    <option key={dev.deviceId} value={dev.deviceId}>
                      {dev.label || `Kamera ${idx + 1}`}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-2">
              {capturedCount > 0 && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Selesai ({capturedCount} Foto)</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCaptureFrame}
                disabled={Boolean(cameraError) || isStartingCamera}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg flex items-center gap-2 cursor-pointer disabled:opacity-50 min-h-[40px]"
              >
                <Camera className="w-4 h-4" />
                <span>Ambil Foto Live</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
