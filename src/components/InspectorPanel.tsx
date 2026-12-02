import React, { useState } from 'react';
import {
  MapPin,
  Calendar,
  Smartphone,
  LocateFixed,
  Search,
  LayoutGrid,
  Type,
  Bookmark,
  Plus,
  Trash2,
  Loader2,
  Check,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Map as MapIcon,
} from 'lucide-react';
import {
  DateFormatOption,
  FontFamilyOption,
  PhotoMetadata,
  WatermarkConfig,
  WatermarkPosition,
  WatermarkPreset,
  WatermarkTemplate,
} from '../types/watermark';
import {
  GeocodedPlace,
  getCurrentBrowserPosition,
  reverseGeocode,
  searchLocations,
} from '../lib/exifUtils';

type InspectorTab = 'content' | 'layout' | 'typography' | 'presets';

interface InspectorPanelProps {
  config: WatermarkConfig;
  metadata: PhotoMetadata;
  presets: WatermarkPreset[];
  isDriveConnected: boolean;
  isSyncingPresets: boolean;
  onUpdateConfig: (partial: Partial<WatermarkConfig>) => void;
  onUpdateMetadata: (partial: Partial<PhotoMetadata>) => void;
  onApplyPreset: (preset: WatermarkPreset) => void;
  onSavePreset: (name: string, description: string) => void;
  onDeletePreset: (preset: WatermarkPreset) => void;
  onOpenMapPicker: () => void;
}

const FONT_OPTIONS: { value: FontFamilyOption; label: string; category: string }[] = [
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', category: 'Modern Sans' },
  { value: 'Outfit', label: 'Outfit', category: 'Geometris' },
  { value: 'DM Sans', label: 'DM Sans', category: 'Teknis Bersih' },
  { value: 'Playfair Display', label: 'Playfair Display', category: 'Editorial Serif' },
  { value: 'Lora', label: 'Lora', category: 'Klasik Serif' },
  { value: 'JetBrains Mono', label: 'JetBrains Mono', category: 'Monospace GPS' },
];

const TEMPLATE_OPTIONS: {
  id: WatermarkTemplate;
  name: string;
  desc: string;
}[] = [
  { id: 'editorial-card', name: 'Kartu Editorial', desc: 'Kotak rapi dengan peta & detail lengkap' },
  { id: 'minimal-bar', name: 'Bar Minimalis', desc: 'Garis aksen bersih untuk tampilan modern' },
  { id: 'field-telemetry', name: 'Telemetri GPS', desc: 'Ikon lapangan & data koordinat presisi' },
  { id: 'signature-stamp', name: 'Tipografi Cap', desc: 'Teks transparan langsung di atas foto' },
];

const GRID_POSITIONS: { id: WatermarkPosition; label: string }[] = [
  { id: 'top-left', label: 'Atas Kiri' },
  { id: 'top-center', label: 'Atas Tengah' },
  { id: 'top-right', label: 'Atas Kanan' },
  { id: 'middle-left', label: 'Tengah Kiri' },
  { id: 'center', label: 'Tengah' },
  { id: 'middle-right', label: 'Tengah Kanan' },
  { id: 'bottom-left', label: 'Bawah Kiri' },
  { id: 'bottom-center', label: 'Bawah Tengah' },
  { id: 'bottom-right', label: 'Bawah Kanan' },
];

const TEXT_SWATCHES = ['#FFFFFF', '#F8FAFC', '#0F172A', '#18181B', '#FEF08A', '#93C5FD'];
const BG_SWATCHES = ['#0F172A', '#09090B', '#1E293B', '#FFFFFF', '#F4F4F5', '#1E3A8A'];
const ACCENT_SWATCHES = ['#3B82F6', '#1D4ED8', '#10B981', '#F59E0B', '#EF4444', '#FFFFFF'];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  config,
  metadata,
  presets,
  isDriveConnected,
  isSyncingPresets,
  onUpdateConfig,
  onUpdateMetadata,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onOpenMapPicker,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('content');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodedPlace[]>([]);
  const [isSearchingPlace, setIsSearchingPlace] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetDesc, setNewPresetDesc] = useState('');
  const [showPresetForm, setShowPresetForm] = useState(false);

  const handleSearchPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearchingPlace(true);
    setGpsError(null);
    try {
      const results = await searchLocations(searchQuery);
      setSearchResults(results);
      if (results.length === 0) {
        setGpsError('Lokasi tidak ditemukan. Coba kata kunci kota atau jalan lain.');
      }
    } catch {
      setGpsError('Gagal mencari lokasi. Periksa koneksi internet Anda.');
    } finally {
      setIsSearchingPlace(false);
    }
  };

  const handleDetectGps = async () => {
    setIsDetectingGps(true);
    setGpsError(null);
    try {
      const pos = await getCurrentBrowserPosition();
      const geo = await reverseGeocode(pos.latitude, pos.longitude);
      onUpdateMetadata({
        latitude: pos.latitude,
        longitude: pos.longitude,
        locationName: geo.locationName,
        addressDetail: geo.addressDetail,
      });
    } catch (err: any) {
      setGpsError(err?.message || 'Tidak dapat mengambil GPS saat ini.');
    } finally {
      setIsDetectingGps(false);
    }
  };

  const handleCreatePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    onSavePreset(newPresetName.trim(), newPresetDesc.trim() || 'Preset kustom pengguna');
    setNewPresetName('');
    setNewPresetDesc('');
    setShowPresetForm(false);
  };

  return (
    <aside className="bg-white border border-neutral-200 rounded-xl flex flex-col overflow-hidden">
      {/* Segmented Inspector Navigation */}
      <div className="p-1.5 bg-neutral-100 border-b border-neutral-200 grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('content')}
          className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-h-[38px] ${
            activeTab === 'content'
              ? 'bg-white text-neutral-900 shadow-xs font-semibold'
              : 'text-neutral-600 hover:text-neutral-900'
          }`}
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Keterangan</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('layout')}
          className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-h-[38px] ${
            activeTab === 'layout'
              ? 'bg-white text-neutral-900 shadow-xs font-semibold'
              : 'text-neutral-600 hover:text-neutral-900'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Tata Letak</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('typography')}
          className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-h-[38px] ${
            activeTab === 'typography'
              ? 'bg-white text-neutral-900 shadow-xs font-semibold'
              : 'text-neutral-600 hover:text-neutral-900'
          }`}
        >
          <Type className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Font & Gaya</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('presets')}
          className={`py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-h-[38px] ${
            activeTab === 'presets'
              ? 'bg-white text-neutral-900 shadow-xs font-semibold'
              : 'text-neutral-600 hover:text-neutral-900'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Preset</span>
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="p-4 sm:p-5 space-y-6 lg:max-h-[calc(100vh-170px)] lg:overflow-y-auto">
        {activeTab === 'content' && (
          <>
            {/* Section: Maps & Location */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-neutral-900 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-blue-700" />
                  <span>Maps & Lokasi</span>
                </h3>
                <button
                  type="button"
                  onClick={handleDetectGps}
                  disabled={isDetectingGps}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isDetectingGps ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="w-3.5 h-3.5" />
                  )}
                  <span>GPS Saat Ini</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenMapPicker}
                className="w-full py-2.5 px-3 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Cari & Tentukan Titik di Google Maps</span>
              </button>

              {/* Place Search */}
              <form onSubmit={handleSearchPlace} className="flex gap-1.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari alamat atau nama tempat..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-neutral-50 border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700 focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSearchingPlace}
                  className="px-3 py-2 text-xs font-medium bg-neutral-900 text-white rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
                >
                  {isSearchingPlace ? '...' : 'Cari'}
                </button>
              </form>

              {gpsError && <p className="text-xs text-red-600">{gpsError}</p>}

              {searchResults.length > 0 && (
                <div className="border border-neutral-200 rounded-lg divide-y divide-neutral-100 max-h-40 overflow-y-auto bg-neutral-50">
                  {searchResults.map((place, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        onUpdateMetadata({
                          locationName: place.locationName,
                          addressDetail: place.addressDetail,
                          latitude: place.latitude,
                          longitude: place.longitude,
                        });
                        setSearchResults([]);
                        setSearchQuery('');
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-white transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-medium text-neutral-900 truncate">
                        {place.locationName}
                      </p>
                      <p className="text-[11px] text-neutral-500 truncate">
                        {place.addressDetail}
                      </p>
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Nama Lokasi / Area
                  </label>
                  <input
                    type="text"
                    value={metadata.locationName}
                    onChange={(e) => onUpdateMetadata({ locationName: e.target.value })}
                    placeholder="Contoh: Senayan, Jakarta Selatan"
                    className="w-full px-3 py-2 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Alamat Detail
                  </label>
                  <textarea
                    rows={2}
                    value={metadata.addressDetail}
                    onChange={(e) => onUpdateMetadata({ addressDetail: e.target.value })}
                    placeholder="Jalan, kecamatan, kota, provinsi..."
                    className="w-full px-3 py-2 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700 resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Latitude
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={metadata.latitude ?? ''}
                      onChange={(e) =>
                        onUpdateMetadata({
                          latitude: e.target.value === '' ? null : parseFloat(e.target.value),
                        })
                      }
                      placeholder="-6.225014"
                      className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Longitude
                    </label>
                    <input
                      type="number"
                      step="0.000001"
                      value={metadata.longitude ?? ''}
                      onChange={(e) =>
                        onUpdateMetadata({
                          longitude: e.target.value === '' ? null : parseFloat(e.target.value),
                        })
                      }
                      placeholder="106.809547"
                      className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <ToggleRow
                  label="Peta Mini"
                  checked={config.showMapBadge}
                  onChange={(v) => onUpdateConfig({ showMapBadge: v })}
                />
                <ToggleRow
                  label="Koordinat GPS"
                  checked={config.showCoordinates}
                  onChange={(v) => onUpdateConfig({ showCoordinates: v })}
                />
                <ToggleRow
                  label="Nama Lokasi"
                  checked={config.showLocationName}
                  onChange={(v) => onUpdateConfig({ showLocationName: v })}
                />
                <ToggleRow
                  label="Alamat Detail"
                  checked={config.showAddressDetail}
                  onChange={(v) => onUpdateConfig({ showAddressDetail: v })}
                />
              </div>
            </section>

            <hr className="border-neutral-200" />

            {/* Section: Date & Time */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-neutral-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-700" />
                  <span>Tanggal & Waktu</span>
                </h3>
                <ToggleSwitch
                  checked={config.showDateTime}
                  onChange={(v) => onUpdateConfig({ showDateTime: v })}
                  label="Tampilkan tanggal"
                />
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Waktu Pengambilan
                  </label>
                  <input
                    type="datetime-local"
                    value={metadata.dateTimeIso}
                    onChange={(e) => onUpdateMetadata({ dateTimeIso: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Format Tampilan
                    </label>
                    <select
                      value={config.dateFormat}
                      onChange={(e) =>
                        onUpdateConfig({ dateFormat: e.target.value as DateFormatOption })
                      }
                      className="w-full px-2.5 py-2 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                    >
                      <option value="dd-mmm-yyyy-time">28 Nov 2026 · 17:18</option>
                      <option value="dd-mm-yyyy-sec">28/11/2026 17:18:00</option>
                      <option value="iso-date-time">2026-11-28 17:18</option>
                      <option value="full-day-id">Sabtu, 28 November 2026</option>
                      <option value="date-only">28 Nov 2026 (Tanpa Jam)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Zona
                    </label>
                    <select
                      value={config.timezoneLabel}
                      onChange={(e) => onUpdateConfig({ timezoneLabel: e.target.value })}
                      className="w-full px-2 py-2 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                    >
                      <option value="WIB">WIB</option>
                      <option value="WITA">WITA</option>
                      <option value="WIT">WIT</option>
                      <option value="UTC">UTC</option>
                      <option value="">Tanpa</option>
                    </select>
                  </div>
                </div>
              </div>
            </section>

            <hr className="border-neutral-200" />

            {/* Section: Device & Custom Note */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-neutral-900 flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-blue-700" />
                  <span>Perangkat & Catatan</span>
                </h3>
                <ToggleSwitch
                  checked={config.showDeviceName}
                  onChange={(v) => onUpdateConfig({ showDeviceName: v })}
                  label="Tampilkan perangkat"
                />
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Nama Perangkat / Kamera
                  </label>
                  <input
                    type="text"
                    value={metadata.deviceName}
                    onChange={(e) => onUpdateMetadata({ deviceName: e.target.value })}
                    placeholder="Contoh: iPhone 16 Pro / Canon EOS R5"
                    className="w-full px-3 py-2 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Detail Lensa / EXIF (Opsional)
                  </label>
                  <input
                    type="text"
                    value={metadata.lensInfo}
                    onChange={(e) => onUpdateMetadata({ lensInfo: e.target.value })}
                    placeholder="Contoh: 24mm · f/1.8 · ISO 100"
                    className="w-full px-3 py-2 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-neutral-600">
                      Catatan / Nama Pemilik
                    </label>
                    <ToggleSwitch
                      checked={config.showCustomNote}
                      onChange={(v) => onUpdateConfig({ showCustomNote: v })}
                      label="Tampilkan catatan"
                    />
                  </div>
                  <input
                    type="text"
                    value={metadata.customNote}
                    onChange={(e) => onUpdateMetadata({ customNote: e.target.value })}
                    placeholder="Contoh: © Nama Anda / Dokumentasi Lapangan"
                    className="w-full px-3 py-2 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                  />
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'layout' && (
          <>
            {/* Template Style */}
            <section className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-neutral-900">
                Gaya Template Watermark
              </h3>
              <div className="grid grid-cols-1 gap-2">
                {TEMPLATE_OPTIONS.map((tpl) => {
                  const active = config.template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onUpdateConfig({ template: tpl.id })}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-blue-700 bg-blue-50/50'
                          : 'border-neutral-200 hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-neutral-900">{tpl.name}</span>
                        {active && <Check className="w-3.5 h-3.5 text-blue-700" />}
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-0.5">{tpl.desc}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            <hr className="border-neutral-200" />

            {/* Position 9-Point + Full Bar + Tiled */}
            <section className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-neutral-900">
                Posisi & Tata Letak
              </h3>

              <div className="grid grid-cols-3 gap-1.5 p-2 bg-neutral-50 border border-neutral-200 rounded-lg">
                {GRID_POSITIONS.map((pos) => {
                  const active = config.position === pos.id;
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => onUpdateConfig({ position: pos.id })}
                      title={pos.label}
                      className={`py-2.5 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-700 text-white font-semibold'
                          : 'bg-white text-neutral-600 border border-neutral-200 hover:border-neutral-400'
                      }`}
                    >
                      {pos.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ position: 'full-bottom-bar' })}
                  className={`py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    config.position === 'full-bottom-bar'
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  Bar Bawah Penuh
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ position: 'tiled-pattern' })}
                  className={`py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    config.position === 'tiled-pattern'
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  Pola Diagonal
                </button>
              </div>

              {/* Alignment */}
              {config.position !== 'full-bottom-bar' && config.position !== 'tiled-pattern' && (
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                    Perataan Teks
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 rounded-lg">
                    {(
                      [
                        { id: 'left', icon: AlignLeft, label: 'Kiri' },
                        { id: 'center', icon: AlignCenter, label: 'Tengah' },
                        { id: 'right', icon: AlignRight, label: 'Kanan' },
                      ] as const
                    ).map(({ id, icon: Icon, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onUpdateConfig({ textAlign: id })}
                        className={`py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          config.textAlign === id
                            ? 'bg-white text-neutral-900 shadow-xs'
                            : 'text-neutral-600 hover:text-neutral-900'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <hr className="border-neutral-200" />

            {/* Spacing Sliders */}
            <section className="space-y-4">
              <h3 className="font-display text-sm font-semibold text-neutral-900">
                Proporsi & Jarak
              </h3>

              <SliderField
                label="Jarak dari Tepi Foto"
                valueDisplay={`${config.edgeMarginPct.toFixed(1)}%`}
                min={1}
                max={8}
                step={0.5}
                value={config.edgeMarginPct}
                onChange={(v) => onUpdateConfig({ edgeMarginPct: v })}
              />

              <SliderField
                label="Ruang Dalam Kartu"
                valueDisplay={`${config.cardPadding} px`}
                min={8}
                max={32}
                step={2}
                value={config.cardPadding}
                onChange={(v) => onUpdateConfig({ cardPadding: v })}
              />

              <SliderField
                label="Kelengkungan Sudut"
                valueDisplay={`${config.borderRadius} px`}
                min={0}
                max={24}
                step={2}
                value={config.borderRadius}
                onChange={(v) => onUpdateConfig({ borderRadius: v })}
              />

              {config.showMapBadge && (
                <SliderField
                  label="Ukuran Peta Mini"
                  valueDisplay={`${Math.round(config.mapSizeScale * 100)}%`}
                  min={0.7}
                  max={1.4}
                  step={0.05}
                  value={config.mapSizeScale}
                  onChange={(v) => onUpdateConfig({ mapSizeScale: v })}
                />
              )}
            </section>
          </>
        )}

        {activeTab === 'typography' && (
          <>
            {/* Font Family */}
            <section className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-neutral-900">
                Tipografi & Ukuran Teks
              </h3>

              <div className="space-y-1.5">
                {FONT_OPTIONS.map((font) => {
                  const active = config.fontFamily === font.value;
                  return (
                    <button
                      key={font.value}
                      type="button"
                      onClick={() => onUpdateConfig({ fontFamily: font.value })}
                      className={`w-full px-3 py-2.5 rounded-lg border flex items-center justify-between transition-colors cursor-pointer ${
                        active
                          ? 'border-blue-700 bg-blue-50/50'
                          : 'border-neutral-200 hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <span
                        style={{ fontFamily: `"${font.value}", sans-serif` }}
                        className="text-sm font-medium text-neutral-900"
                      >
                        {font.label}
                      </span>
                      <span className="text-[11px] text-neutral-500">{font.category}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {(
                  [
                    { w: '400', label: 'Regular' },
                    { w: '600', label: 'SemiBold' },
                    { w: '700', label: 'Bold' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.w}
                    type="button"
                    onClick={() => onUpdateConfig({ fontWeight: item.w })}
                    className={`py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      config.fontWeight === item.w
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <SliderField
                label="Skala Ukuran Font"
                valueDisplay={`${Math.round(config.fontScale * 100)}%`}
                min={0.6}
                max={1.7}
                step={0.05}
                value={config.fontScale}
                onChange={(v) => onUpdateConfig({ fontScale: v })}
              />
            </section>

            <hr className="border-neutral-200" />

            {/* Transparency Controls */}
            <section className="space-y-4">
              <h3 className="font-display text-sm font-semibold text-neutral-900">
                Transparansi & Keterbacaan
              </h3>

              <SliderField
                label="Transparansi Teks"
                valueDisplay={`${Math.round(config.textOpacity * 100)}%`}
                min={0.1}
                max={1.0}
                step={0.02}
                value={config.textOpacity}
                onChange={(v) => onUpdateConfig({ textOpacity: v })}
              />

              <SliderField
                label="Transparansi Latar Kartu"
                valueDisplay={`${Math.round(config.bgOpacity * 100)}%`}
                min={0.0}
                max={0.95}
                step={0.02}
                value={config.bgOpacity}
                onChange={(v) => onUpdateConfig({ bgOpacity: v })}
              />

              <SliderField
                label="Opasitas Garis Tepi"
                valueDisplay={`${Math.round(config.borderOpacity * 100)}%`}
                min={0.0}
                max={0.6}
                step={0.02}
                value={config.borderOpacity}
                onChange={(v) => onUpdateConfig({ borderOpacity: v })}
              />

              <SliderField
                label="Intensitas Bayangan"
                valueDisplay={`${Math.round(config.textShadowStrength * 100)}%`}
                min={0.0}
                max={1.0}
                step={0.05}
                value={config.textShadowStrength}
                onChange={(v) => onUpdateConfig({ textShadowStrength: v })}
              />
            </section>

            <hr className="border-neutral-200" />

            {/* Colors */}
            <section className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-neutral-900">
                Palet Warna
              </h3>

              <ColorRow
                label="Warna Teks"
                value={config.textColor}
                swatches={TEXT_SWATCHES}
                onChange={(c) => onUpdateConfig({ textColor: c })}
              />
              <ColorRow
                label="Warna Latar Kartu"
                value={config.bgColor}
                swatches={BG_SWATCHES}
                onChange={(c) => onUpdateConfig({ bgColor: c })}
              />
              <ColorRow
                label="Warna Aksen Peta & Koordinat"
                value={config.accentColor}
                swatches={ACCENT_SWATCHES}
                onChange={(c) => onUpdateConfig({ accentColor: c })}
              />
            </section>
          </>
        )}

        {activeTab === 'presets' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-neutral-900">
                  Preset Pengaturan
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  {isDriveConnected
                    ? isSyncingPresets
                      ? 'Menyinkronkan ke Google Drive...'
                      : 'Tersinkronisasi dengan Google Drive akun Anda'
                    : 'Hubungkan Google Drive untuk menyinkronkan preset antar perangkat'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPresetForm((prev) => !prev)}
                className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Simpan</span>
              </button>
            </div>

            {showPresetForm && (
              <form
                onSubmit={handleCreatePreset}
                className="p-3 bg-neutral-50 border border-neutral-200 rounded-lg space-y-2.5"
              >
                <input
                  type="text"
                  required
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="Nama preset (mis. Proyek Survei 2026)"
                  className="w-full px-3 py-2 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                />
                <input
                  type="text"
                  value={newPresetDesc}
                  onChange={(e) => setNewPresetDesc(e.target.value)}
                  placeholder="Deskripsi singkat (opsional)"
                  className="w-full px-3 py-2 text-xs bg-white border border-neutral-200 rounded-lg focus:outline-none focus:border-blue-700"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPresetForm(false)}
                    className="px-3 py-1.5 text-xs text-neutral-600 hover:text-neutral-900 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-semibold bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
                  >
                    Simpan Preset
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {presets.map((preset) => (
                <div
                  key={preset.id}
                  className="p-3 border border-neutral-200 rounded-lg hover:border-neutral-300 bg-white flex items-start justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="flex-1 text-left cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-neutral-900">{preset.name}</p>
                    <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug">
                      {preset.description}
                    </p>
                  </button>
                  {!preset.isDefault && (
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset)}
                      aria-label={`Hapus preset ${preset.name}`}
                      className="p-1.5 text-neutral-400 hover:text-red-600 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
};

/* Helper subcomponents */

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
        checked ? 'bg-blue-700' : 'bg-neutral-300'
      }`}
    >
      <span
        className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between px-2.5 py-2 bg-neutral-50 border border-neutral-200 rounded-lg">
      <span className="text-xs text-neutral-700 truncate pr-2">{label}</span>
      <ToggleSwitch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function SliderField({
  label,
  valueDisplay,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="font-medium text-neutral-700">{label}</span>
        <span className="font-mono tabular-nums text-neutral-500">{valueDisplay}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full studio-slider cursor-pointer"
      />
    </div>
  );
}

function ColorRow({
  label,
  value,
  swatches,
  onChange,
}: {
  label: string;
  value: string;
  swatches: string[];
  onChange: (hex: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-neutral-700">{label}</span>
        <span className="font-mono tabular-nums text-[11px] text-neutral-500 uppercase">
          {value}
        </span>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        {swatches.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            aria-label={`Pilih warna ${hex}`}
            style={{ backgroundColor: hex }}
            className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
              value.toUpperCase() === hex.toUpperCase()
                ? 'ring-2 ring-blue-700 ring-offset-1 scale-110 border-neutral-400'
                : 'border-neutral-300 hover:scale-105'
            }`}
          />
        ))}
        <label className="relative w-6 h-6 rounded-full border border-neutral-300 overflow-hidden cursor-pointer flex items-center justify-center bg-neutral-100 text-[10px] font-semibold text-neutral-600">
          +
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 opacity-0 cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
}
