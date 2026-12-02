/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useApiIsLoaded,
  useApiLoadingStatus,
  APILoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  LocateFixed,
  MapPin,
  Search,
  X,
  Loader2,
  Check,
  Navigation,
} from 'lucide-react';
import { getCurrentBrowserPosition, reverseGeocode } from '../lib/exifUtils';

interface GoogleMapPickerModalProps {
  open: boolean;
  initialLat: number | null;
  initialLng: number | null;
  initialLocationName: string;
  initialAddressDetail: string;
  onConfirm: (result: {
    latitude: number;
    longitude: number;
    locationName: string;
    addressDetail: string;
  }) => void;
  onClose: () => void;
}

const DEFAULT_CENTER = { lat: -6.2, lng: 106.816666 }; // Jakarta default

function triggerQuotaBannerIfNeeded(err: unknown) {
  const msg = String((err as any)?.message || err || '');
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('Quota')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

interface InnerPickerProps {
  initialLat: number | null;
  initialLng: number | null;
  initialLocationName: string;
  initialAddressDetail: string;
  onConfirm: GoogleMapPickerModalProps['onConfirm'];
  onClose: () => void;
}

const GoogleMapPickerInner: React.FC<InnerPickerProps> = ({
  initialLat,
  initialLng,
  initialLocationName,
  initialAddressDetail,
  onConfirm,
  onClose,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const isLoaded = useApiIsLoaded();
  const apiStatus = useApiLoadingStatus();

  const startLat = initialLat ?? DEFAULT_CENTER.lat;
  const startLng = initialLng ?? DEFAULT_CENTER.lng;

  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: startLat,
    lng: startLng,
  });
  const [latInput, setLatInput] = useState<string>(startLat.toFixed(6));
  const [lngInput, setLngInput] = useState<string>(startLng.toFixed(6));
  const [locationName, setLocationName] = useState<string>(initialLocationName);
  const [addressDetail, setAddressDetail] = useState<string>(initialAddressDetail);
  const [isResolvingAddr, setIsResolvingAddr] = useState(false);

  // Places Autocomplete (New) state with Session Token
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);

  useEffect(() => {
    if (!placesLib || !searchText.trim()) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setIsSearching(true);
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const res =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: searchText.trim(),
            sessionToken: sessionTokenRef.current,
          });
        setSuggestions(res.suggestions || []);
      } catch (err) {
        triggerQuotaBannerIfNeeded(err);
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 260);

    return () => clearTimeout(timer);
  }, [placesLib, searchText]);

  const resolveCoordsAddress = useCallback(async (lat: number, lng: number) => {
    setIsResolvingAddr(true);
    try {
      const geo = await reverseGeocode(lat, lng);
      setLocationName(geo.locationName);
      setAddressDetail(geo.addressDetail);
    } finally {
      setIsResolvingAddr(false);
    }
  }, []);

  const updatePoint = useCallback(
    (lat: number, lng: number, panMap = true, shouldReverseGeocode = true) => {
      const roundedLat = Number(lat.toFixed(6));
      const roundedLng = Number(lng.toFixed(6));
      setCoords({ lat: roundedLat, lng: roundedLng });
      setLatInput(roundedLat.toFixed(6));
      setLngInput(roundedLng.toFixed(6));
      if (panMap && map) {
        map.panTo({ lat: roundedLat, lng: roundedLng });
      }
      if (shouldReverseGeocode) {
        void resolveCoordsAddress(roundedLat, roundedLng);
      }
    },
    [map, resolveCoordsAddress]
  );

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!suggestion.placePrediction) return;
    setErrorMsg(null);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      });

      const loc = place.location;
      if (loc) {
        const lat = loc.lat();
        const lng = loc.lng();
        updatePoint(lat, lng, false, false);
        if (map) {
          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else {
            map.setCenter({ lat, lng });
            map.setZoom(16);
          }
        }
        setLocationName(place.displayName || suggestion.placePrediction.text.text);
        setAddressDetail(place.formattedAddress || '');
      }
      setSearchText('');
      setSuggestions([]);
      sessionTokenRef.current = null;
    } catch (err) {
      triggerQuotaBannerIfNeeded(err);
      setErrorMsg('Gagal mengambil detail lokasi dari Google Places.');
    }
  };

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      const latLng = ev.detail?.latLng;
      if (!latLng) return;
      updatePoint(latLng.lat, latLng.lng, false, true);
    },
    [updatePoint]
  );

  const handleMarkerDragEnd = useCallback(
    (ev: google.maps.MapMouseEvent) => {
      const latLng = ev.latLng;
      if (!latLng) return;
      updatePoint(latLng.lat(), latLng.lng(), true, true);
    },
    [updatePoint]
  );

  const handleManualCoordApply = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLat = parseFloat(latInput);
    const parsedLng = parseFloat(lngInput);
    if (
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setErrorMsg('Koordinat tidak valid. Latitude (-90 s.d. 90), Longitude (-180 s.d. 180).');
      return;
    }
    setErrorMsg(null);
    updatePoint(parsedLat, parsedLng, true, true);
    if (map) {
      map.setZoom(16);
    }
  };

  const handleUseCurrentGps = async () => {
    setIsLocatingGps(true);
    setErrorMsg(null);
    try {
      const pos = await getCurrentBrowserPosition();
      updatePoint(pos.latitude, pos.longitude, true, true);
      if (map) map.setZoom(16);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengambil GPS perangkat.');
    } finally {
      setIsLocatingGps(false);
    }
  };

  const isAuthOrLoadError =
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="flex flex-col max-h-[92vh] bg-white rounded-xl overflow-hidden border border-neutral-200 shadow-2xl">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-neutral-900">
            Pilih Lokasi di Google Maps
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Cari tempat, klik peta, atau geser pin merah untuk menentukan titik koordinat secara manual.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer"
          aria-label="Tutup pemilih peta"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Search Bar & GPS */}
      <div className="px-4 sm:px-5 py-3 bg-neutral-50 border-b border-neutral-200 space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari nama tempat, jalan, gedung, atau kota di Google Maps..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:border-blue-700"
            />
            {isSearching && (
              <Loader2 className="w-3.5 h-3.5 text-blue-700 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            )}

            {suggestions.length > 0 && (
              <ul className="absolute left-0 right-0 top-full mt-1 bg-white border border-neutral-200 rounded-lg shadow-lg z-30 divide-y divide-neutral-100 max-h-56 overflow-y-auto">
                {suggestions.map((item, idx) => (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50/60 transition-colors flex items-start gap-2.5 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-neutral-900 truncate">
                          {item.placePrediction?.mainText?.text ||
                            item.placePrediction?.text.text}
                        </p>
                        {item.placePrediction?.secondaryText?.text && (
                          <p className="text-[11px] text-neutral-500 truncate">
                            {item.placePrediction.secondaryText.text}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={handleUseCurrentGps}
            disabled={isLocatingGps}
            className="px-3.5 py-2 text-xs font-medium text-neutral-800 bg-white border border-neutral-300 hover:bg-neutral-100 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            {isLocatingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5 text-blue-700" />
            )}
            <span>GPS Perangkat</span>
          </button>
        </div>

        {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
      </div>

      {/* Interactive Google Map Viewport */}
      <div className="relative w-full h-[300px] sm:h-[360px] bg-neutral-100">
        {isAuthOrLoadError ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-semibold text-neutral-800">
              Google Maps tidak dapat dimuat
            </p>
            <p className="text-xs text-neutral-500 mt-1 max-w-md">
              Periksa koneksi internet atau kuota Google Maps API Anda. Anda tetap dapat memasukkan koordinat Latitude & Longitude secara manual di bawah.
            </p>
          </div>
        ) : (
          <>
            {!isLoaded && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-neutral-100/80 text-xs text-neutral-600 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                <span>Memuat Google Maps...</span>
              </div>
            )}
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: startLat, lng: startLng }}
              defaultZoom={initialLat !== null ? 15 : 12}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={true}
              fullscreenControl={false}
              onClick={handleMapClick}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              <AdvancedMarker
                position={coords}
                draggable={true}
                onDragEnd={handleMarkerDragEnd}
                title="Geser pin untuk menentukan titik koordinat"
              >
                <Pin
                  background="#1D4ED8"
                  borderColor="#1E3A8A"
                  glyphColor="#FFFFFF"
                />
              </AdvancedMarker>
            </GoogleMap>
          </>
        )}
      </div>

      {/* Manual Coordinates + Resolved Place Footer */}
      <div className="p-4 sm:p-5 bg-white border-t border-neutral-200 space-y-3 overflow-y-auto">
        <form
          onSubmit={handleManualCoordApply}
          className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end"
        >
          <div>
            <label className="block text-[11px] font-medium text-neutral-600 mb-1">
              Latitude (Manual)
            </label>
            <input
              type="text"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700 focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-neutral-600 mb-1">
              Longitude (Manual)
            </label>
            <input
              type="text"
              value={lngInput}
              onChange={(e) => setLngInput(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700 focus:bg-white"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 text-xs font-medium text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[34px]"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Pindah ke Koordinat</span>
          </button>
        </form>

        <div className="pt-2 border-t border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-neutral-900 truncate">
                {isResolvingAddr
                  ? 'Mengambil nama lokasi...'
                  : locationName || 'Titik Terpilih'}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-blue-700 shrink-0">
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </span>
            </div>
            <p className="text-[11px] text-neutral-500 truncate mt-0.5">
              {addressDetail || 'Geser pin pada peta atau ketik nama lokasi'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirm({
                  latitude: coords.lat,
                  longitude: coords.lng,
                  locationName:
                    locationName || `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
                  addressDetail:
                    addressDetail || `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`,
                })
              }
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Gunakan Titik Ini</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const GoogleMapPickerModal: React.FC<GoogleMapPickerModalProps> = ({
  open,
  initialLat,
  initialLng,
  initialLocationName,
  initialAddressDetail,
  onConfirm,
  onClose,
}) => {
  if (!open) return null;

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-neutral-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl">
        <APIProvider apiKey={apiKey} language="id" region="ID">
          <GoogleMapPickerInner
            initialLat={initialLat}
            initialLng={initialLng}
            initialLocationName={initialLocationName}
            initialAddressDetail={initialAddressDetail}
            onConfirm={onConfirm}
            onClose={onClose}
          />
        </APIProvider>
      </div>
    </div>
  );
};
