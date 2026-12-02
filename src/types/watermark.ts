export type WatermarkTemplate =
  | 'editorial-card'
  | 'minimal-bar'
  | 'field-telemetry'
  | 'signature-stamp';

export type WatermarkPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'full-bottom-bar'
  | 'tiled-pattern';

export type FontFamilyOption =
  | 'Plus Jakarta Sans'
  | 'Outfit'
  | 'DM Sans'
  | 'Playfair Display'
  | 'Lora'
  | 'JetBrains Mono';

export type DateFormatOption =
  | 'dd-mmm-yyyy-time'
  | 'dd-mm-yyyy-sec'
  | 'iso-date-time'
  | 'full-day-id'
  | 'date-only';

export type ExportFormat = 'image/jpeg' | 'image/png';

export type BatchDownloadMode = 'individual' | 'zip';

export interface PhotoMetadata {
  locationName: string;
  addressDetail: string;
  latitude: number | null;
  longitude: number | null;
  dateTimeIso: string; // ISO string or YYYY-MM-DDTHH:mm
  deviceName: string;
  lensInfo: string;
  customNote: string;
}

export type PhotoRotation = 0 | 90 | 180 | 270;

export interface PhotoItem {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
  fileSizeBytes: number;
  rotation?: PhotoRotation;
  selectedForBatch: boolean;
  metadata: PhotoMetadata;
  exifLoaded: boolean;
}

export interface WatermarkConfig {
  template: WatermarkTemplate;
  position: WatermarkPosition;
  textAlign: 'left' | 'center' | 'right';

  // Content toggles
  showMapBadge: boolean;
  showLocationName: boolean;
  showAddressDetail: boolean;
  showCoordinates: boolean;
  showDateTime: boolean;
  showDeviceName: boolean;
  showCustomNote: boolean;
  dateFormat: DateFormatOption;
  timezoneLabel: string;

  // Typography
  fontFamily: FontFamilyOption;
  fontWeight: '400' | '600' | '700';
  fontScale: number; // 0.6 to 1.8
  letterSpacing: number; // -0.02 to 0.15 em

  // Layout & Geometry
  edgeMarginPct: number; // 1.5 to 8
  cardPadding: number; // 10 to 32
  borderRadius: number; // 0 to 24
  mapSizeScale: number; // 0.7 to 1.4

  // Colors & Transparency
  textColor: string;
  accentColor: string;
  bgColor: string;
  textOpacity: number; // 0.1 to 1.0
  bgOpacity: number; // 0.0 to 0.95
  borderOpacity: number; // 0.0 to 0.6
  textShadowStrength: number; // 0.0 to 1.0

  // Export settings
  exportFormat: ExportFormat;
  exportQuality: number; // 0.7 to 1.0
  filePrefix: string;
  batchDownloadMode: BatchDownloadMode;
}

export interface WatermarkPreset {
  id: string;
  name: string;
  description: string;
  config: WatermarkConfig;
  createdAt: string;
  isDefault?: boolean;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  createdTime?: string;
  webViewLink?: string;
  description?: string;
}

export interface BatchExportProgress {
  total: number;
  completed: number;
  currentFileName: string;
  status: 'idle' | 'processing' | 'done' | 'error';
  destination: 'individual' | 'zip' | 'drive';
  errorMessage?: string;
  uploadedCount: number;
}
