import exifr from 'exifr';
import { PhotoMetadata } from '../types/watermark';

export interface GeocodedPlace {
  locationName: string;
  addressDetail: string;
  latitude: number;
  longitude: number;
}

export function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${y}-${m}-${d}T${h}:${min}`;
}

export function detectBrowserDeviceFallback(): string {
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'Apple iPhone';
  if (/iPad/i.test(ua)) return 'Apple iPad';
  if (/Android/i.test(ua)) {
    const match = ua.match(/Android [^;]+;\s*([^)]+)\)/);
    if (match && match[1]) {
      return match[1].replace(/Build\/.*$/, '').trim();
    }
    return 'Android Smartphone';
  }
  if (/Mac OS X/i.test(ua)) return 'Desktop Studio · macOS';
  if (/Windows/i.test(ua)) return 'Desktop Studio · Windows';
  return 'Digital Camera';
}

export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<{ locationName: string; addressDetail: string }> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        latitude
      )}&lon=${encodeURIComponent(longitude)}&zoom=16&addressdetails=1`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );
    if (!res.ok) throw new Error('Geocoding unavailable');
    const data = await res.json();
    const addr = data.address || {};

    const primaryParts = [
      addr.suburb || addr.neighbourhood || addr.village || addr.town || addr.city_district,
      addr.city || addr.county || addr.state_district,
    ].filter(Boolean);

    const secondaryParts = [
      addr.road,
      addr.state,
      addr.country,
    ].filter(Boolean);

    const locationName =
      primaryParts.length > 0
        ? primaryParts.join(', ')
        : data.name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;

    const addressDetail =
      secondaryParts.length > 0
        ? secondaryParts.join(', ')
        : data.display_name || 'Koordinat GPS Terverifikasi';

    return { locationName, addressDetail };
  } catch {
    return {
      locationName: `${latitude.toFixed(4)}°, ${longitude.toFixed(4)}°`,
      addressDetail: 'Lokasi berdasarkan koordinat GPS',
    };
  }
}

export async function searchLocations(query: string): Promise<GeocodedPlace[]> {
  if (!query.trim()) return [];
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      query.trim()
    )}&limit=5&addressdetails=1`,
    {
      headers: {
        Accept: 'application/json',
      },
    }
  );
  if (!res.ok) return [];
  const list = await res.json();
  if (!Array.isArray(list)) return [];

  return list.map((item: any) => {
    const addr = item.address || {};
    const title =
      [
        item.name || addr.suburb || addr.city || addr.town,
        addr.city || addr.state || addr.country,
      ]
        .filter(Boolean)
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .slice(0, 2)
        .join(', ') || item.display_name;

    return {
      locationName: title,
      addressDetail: item.display_name || '',
      latitude: parseFloat(item.lat),
      longitude: parseFloat(item.lon),
    };
  });
}

export async function extractPhotoMetadata(file: File): Promise<PhotoMetadata> {
  let latitude: number | null = null;
  let longitude: number | null = null;
  let dateObj = new Date(file.lastModified || Date.now());
  let deviceName = '';
  let lensInfo = '';

  try {
    const parsed = await exifr.parse(file, {
      gps: true,
      exif: true,
      tiff: true,
    });

    if (parsed) {
      if (
        typeof parsed.latitude === 'number' &&
        typeof parsed.longitude === 'number' &&
        !Number.isNaN(parsed.latitude) &&
        !Number.isNaN(parsed.longitude)
      ) {
        latitude = parsed.latitude;
        longitude = parsed.longitude;
      }

      const rawDate = parsed.DateTimeOriginal || parsed.CreateDate || parsed.ModifyDate;
      if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
        dateObj = rawDate;
      }

      const make = typeof parsed.Make === 'string' ? parsed.Make.trim() : '';
      const model = typeof parsed.Model === 'string' ? parsed.Model.trim() : '';

      if (model) {
        deviceName =
          make && !model.toLowerCase().startsWith(make.toLowerCase())
            ? `${make} ${model}`
            : model;
      } else if (make) {
        deviceName = make;
      }

      const focal = parsed.FocalLength ? `${Math.round(parsed.FocalLength)}mm` : '';
      const fNumber = parsed.FNumber ? `f/${parsed.FNumber}` : '';
      const iso = parsed.ISO ? `ISO ${parsed.ISO}` : '';
      lensInfo = [focal, fNumber, iso].filter(Boolean).join(' · ');
    }
  } catch {
    // Gracefully fall back if image has no EXIF segment
  }

  if (!deviceName) {
    deviceName = detectBrowserDeviceFallback();
  }

  let locationName = 'Lokasi Belum Diatur';
  let addressDetail = 'Gunakan GPS perangkat atau cari lokasi manual';

  if (latitude !== null && longitude !== null) {
    const geo = await reverseGeocode(latitude, longitude);
    locationName = geo.locationName;
    addressDetail = geo.addressDetail;
  }

  return {
    locationName,
    addressDetail,
    latitude,
    longitude,
    dateTimeIso: toLocalDateTimeInputValue(dateObj),
    deviceName,
    lensInfo,
    customNote: '',
  };
}

export function getCurrentBrowserPosition(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Browser Anda tidak mendukung fitur Geolocation.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        reject(
          new Error(
            err.code === 1
              ? 'Izin lokasi ditolak. Aktifkan izin lokasi browser atau cari alamat secara manual.'
              : 'Gagal mengambil titik GPS saat ini.'
          )
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

export async function detectDetailedDeviceName(cameraLabel?: string): Promise<{
  deviceName: string;
  cameraSpec: string;
}> {
  let deviceName = detectBrowserDeviceFallback();

  try {
    const navAny = navigator as any;
    if (navAny.userAgentData && typeof navAny.userAgentData.getHighEntropyValues === 'function') {
      const hints = await navAny.userAgentData.getHighEntropyValues([
        'model',
        'platform',
        'platformVersion',
      ]);
      const model = typeof hints?.model === 'string' ? hints.model.trim() : '';
      const platform = typeof hints?.platform === 'string' ? hints.platform.trim() : '';
      if (model) {
        deviceName = model;
      } else if (platform && deviceName.startsWith('Desktop Studio')) {
        deviceName = `Webcam · ${platform}`;
      }
    }
  } catch {
    // Ignore Client Hints errors
  }

  const cleanLabel = cameraLabel
    ? cameraLabel.replace(/\s*\([0-9a-fA-F]{4}:[0-9a-fA-F]{4}\)\s*/g, '').trim()
    : '';

  return {
    deviceName,
    cameraSpec: cleanLabel || 'Live Camera Capture',
  };
}

function weatherCodeToIndonesian(code: number): string {
  if (code === 0) return 'Cerah';
  if (code === 1 || code === 2) return 'Cerah Berawan';
  if (code === 3) return 'Berawan';
  if (code === 45 || code === 48) return 'Berkabut';
  if (code >= 51 && code <= 57) return 'Gerimis';
  if (code >= 61 && code <= 67) return 'Hujan';
  if (code >= 80 && code <= 82) return 'Hujan Lokal';
  if (code >= 95) return 'Hujan Petir';
  return 'Kondisi Normal';
}

export interface LiveWeatherInfo {
  summary: string;
  temperatureC: number;
  humidityPct: number;
  windKmh: number;
}

export async function fetchLiveWeatherCondition(
  latitude: number,
  longitude: number
): Promise<LiveWeatherInfo | null> {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
        latitude
      )}&longitude=${encodeURIComponent(
        longitude
      )}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const cur = data?.current;
    if (!cur || typeof cur.temperature_2m !== 'number') return null;

    const cond = weatherCodeToIndonesian(Number(cur.weather_code ?? 0));
    const temp = Math.round(cur.temperature_2m);
    const humidity = Math.round(cur.relative_humidity_2m ?? 0);
    const wind = Math.round(cur.wind_speed_10m ?? 0);

    return {
      temperatureC: temp,
      humidityPct: humidity,
      windKmh: wind,
      summary: `${cond} · ${temp}°C · Lembap ${humidity}%`,
    };
  } catch {
    return null;
  }
}

