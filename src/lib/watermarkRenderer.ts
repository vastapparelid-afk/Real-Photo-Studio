import {
  DateFormatOption,
  PhotoMetadata,
  PhotoRotation,
  WatermarkConfig,
} from '../types/watermark';

const MONTHS_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const MONTHS_FULL_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function formatWatermarkDate(
  isoValue: string,
  format: DateFormatOption,
  timezoneLabel: string
): string {
  const date = isoValue ? new Date(isoValue) : new Date();
  if (Number.isNaN(date.getTime())) return isoValue || '';

  const pad = (n: number) => String(n).padStart(2, '0');
  const d = date.getDate();
  const m = date.getMonth();
  const y = date.getFullYear();
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  const tz = timezoneLabel.trim() ? ` ${timezoneLabel.trim()}` : '';

  switch (format) {
    case 'dd-mm-yyyy-sec':
      return `${pad(d)}/${pad(m + 1)}/${y} ${hh}:${mm}:${ss}${tz}`;
    case 'iso-date-time':
      return `${y}-${pad(m + 1)}-${pad(d)} ${hh}:${mm}${tz}`;
    case 'full-day-id':
      return `${DAYS_ID[date.getDay()]}, ${d} ${MONTHS_FULL_ID[m]} ${y} · ${hh}:${mm}${tz}`;
    case 'date-only':
      return `${pad(d)} ${MONTHS_ID[m]} ${y}`;
    case 'dd-mmm-yyyy-time':
    default:
      return `${pad(d)} ${MONTHS_ID[m]} ${y} · ${hh}:${mm}${tz}`;
  }
}

export function formatCoordinates(lat: number | null, lng: number | null): string {
  if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) {
    return 'GPS Tidak Tersedia';
  }
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(5)}° ${latDir}, ${Math.abs(lng).toFixed(5)}° ${lngDir}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function isColorDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.55;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  if (!text) return [];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth || !current) {
      current = test;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }
  if (current) {
    let finalLine = current;
    if (lines.length === maxLines - 1 && words.length > 0) {
      // Truncate cleanly if needed
      while (finalLine.length > 3 && ctx.measureText(finalLine).width > maxWidth) {
        finalLine = finalLine.slice(0, -4) + '...';
      }
    }
    lines.push(finalLine);
  }
  return lines.slice(0, maxLines);
}

function drawMiniMap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  radius: number,
  lat: number | null,
  lng: number | null,
  accentColor: string,
  darkCard: boolean
) {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, size, size, radius);
  ctx.clip();

  // Seed subtle cartographic variation from lat/lng
  const seed = Math.abs(((lat ?? -6.2) * 1000 + (lng ?? 106.8) * 777) % 100) / 100;

  // Map terrain base
  ctx.fillStyle = darkCard ? '#1E293B' : '#EEF2F6';
  ctx.fillRect(x, y, size, size);

  // Subtle green zone / park polygon
  ctx.fillStyle = darkCard ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.18)';
  ctx.beginPath();
  ctx.moveTo(x + size * (0.08 + seed * 0.15), y + size * 0.15);
  ctx.lineTo(x + size * 0.55, y + size * 0.08);
  ctx.lineTo(x + size * 0.45, y + size * 0.48);
  ctx.lineTo(x + size * 0.05, y + size * 0.42);
  ctx.closePath();
  ctx.fill();

  // Subtle water channel / river curve
  ctx.strokeStyle = darkCard ? 'rgba(56, 189, 248, 0.28)' : 'rgba(59, 130, 246, 0.26)';
  ctx.lineWidth = Math.max(2, size * 0.08);
  ctx.beginPath();
  ctx.moveTo(x - size * 0.1, y + size * (0.72 - seed * 0.15));
  ctx.quadraticCurveTo(
    x + size * 0.45,
    y + size * (0.55 + seed * 0.15),
    x + size * 1.1,
    y + size * 0.8
  );
  ctx.stroke();

  // Secondary street grid
  ctx.strokeStyle = darkCard ? 'rgba(148, 163, 184, 0.22)' : 'rgba(100, 116, 139, 0.22)';
  ctx.lineWidth = Math.max(1, size * 0.015);
  for (let i = 1; i <= 4; i++) {
    const pos = i * 0.22;
    ctx.beginPath();
    ctx.moveTo(x + size * pos, y);
    ctx.lineTo(x + size * (pos - 0.08 + seed * 0.1), y + size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x, y + size * pos);
    ctx.lineTo(x + size, y + size * (pos + 0.06 - seed * 0.08));
    ctx.stroke();
  }

  // Primary road arterial
  ctx.strokeStyle = darkCard ? 'rgba(226, 232, 240, 0.48)' : 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = Math.max(1.5, size * 0.042);
  ctx.beginPath();
  ctx.moveTo(x, y + size * (0.35 + seed * 0.15));
  ctx.lineTo(x + size, y + size * (0.62 - seed * 0.12));
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + size * (0.52 - seed * 0.08), y);
  ctx.lineTo(x + size * (0.48 + seed * 0.08), y + size);
  ctx.stroke();

  // Center pin & halo
  const cx = x + size * 0.5;
  const cy = y + size * 0.5;

  ctx.fillStyle = hexToRgba(accentColor, 0.22);
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.19, 0, Math.PI * 2);
  ctx.fill();

  // Pin head
  const pinR = size * 0.095;
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(cx, cy - pinR * 0.35, pinR, Math.PI * 0.82, Math.PI * 2.18);
  ctx.lineTo(cx, cy + pinR * 1.15);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy - pinR * 0.35, pinR * 0.42, 0, Math.PI * 2);
  ctx.fill();

  // North indicator top-right
  const nFont = Math.max(7, Math.round(size * 0.11));
  ctx.font = `700 ${nFont}px "JetBrains Mono", monospace`;
  ctx.fillStyle = darkCard ? 'rgba(226, 232, 240, 0.72)' : 'rgba(30, 41, 59, 0.72)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('N', x + size - size * 0.08, y + size * 0.06);

  // Inner border
  ctx.strokeStyle = darkCard ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.14)';
  ctx.lineWidth = Math.max(1, size * 0.015);
  drawRoundedRectPath(ctx, x, y, size, size, radius);
  ctx.stroke();

  ctx.restore();
}

function drawMicroIcon(
  ctx: CanvasRenderingContext2D,
  type: 'pin' | 'clock' | 'camera',
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.2, size * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const r = size * 0.42;
  if (type === 'pin') {
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.2, r * 0.72, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(cx, cy + r);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.2, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'clock') {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.45);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + r * 0.38, cy + r * 0.18);
    ctx.stroke();
  } else if (type === 'camera') {
    const bw = r * 1.9;
    const bh = r * 1.35;
    drawRoundedRectPath(ctx, cx - bw / 2, cy - bh / 2 + r * 0.1, bw, bh, r * 0.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.1, r * 0.36, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

interface TextLineItem {
  kind: 'title' | 'address' | 'coords' | 'datetime' | 'device' | 'note';
  text: string;
}

function buildTextLines(metadata: PhotoMetadata, config: WatermarkConfig): TextLineItem[] {
  const items: TextLineItem[] = [];
  if (config.showLocationName && metadata.locationName.trim()) {
    items.push({ kind: 'title', text: metadata.locationName.trim() });
  }
  if (config.showAddressDetail && metadata.addressDetail.trim()) {
    items.push({ kind: 'address', text: metadata.addressDetail.trim() });
  }
  if (config.showCoordinates) {
    items.push({
      kind: 'coords',
      text: formatCoordinates(metadata.latitude, metadata.longitude),
    });
  }
  if (config.showDateTime) {
    items.push({
      kind: 'datetime',
      text: formatWatermarkDate(metadata.dateTimeIso, config.dateFormat, config.timezoneLabel),
    });
  }
  if (config.showDeviceName && metadata.deviceName.trim()) {
    const devText = metadata.lensInfo.trim()
      ? `${metadata.deviceName.trim()} · ${metadata.lensInfo.trim()}`
      : metadata.deviceName.trim();
    items.push({ kind: 'device', text: devText });
  }
  if (config.showCustomNote && metadata.customNote.trim()) {
    items.push({ kind: 'note', text: metadata.customNote.trim() });
  }
  return items;
}

export async function ensureFontsLoaded(config: WatermarkConfig): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.all([
      document.fonts.load(`${config.fontWeight} 24px "${config.fontFamily}"`),
      document.fonts.load(`500 18px "JetBrains Mono"`),
    ]);
  } catch {
    // Fallback to loaded system/browser fonts if font API rejects
  }
}

export function drawBaseImageWithRotation(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  rotation: PhotoRotation = 0
): { width: number; height: number } {
  const rawW = img.naturalWidth || img.width;
  const rawH = img.naturalHeight || img.height;
  if (!rawW || !rawH) return { width: 0, height: 0 };

  const swap = rotation === 90 || rotation === 270;
  const width = swap ? rawH : rawW;
  const height = swap ? rawW : rawH;

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: 0, height: 0 };

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  if (rotation !== 0) {
    ctx.rotate((rotation * Math.PI) / 180);
  }
  ctx.drawImage(img, -rawW / 2, -rawH / 2, rawW, rawH);
  ctx.restore();

  return { width, height };
}

export function renderWatermarkedCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  metadata: PhotoMetadata,
  config: WatermarkConfig,
  rotation: PhotoRotation = 0
): void {
  const { width, height } = drawBaseImageWithRotation(canvas, img, rotation);
  if (!width || !height) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const minDim = Math.min(width, height);
  const scale = (minDim / 1000) * config.fontScale;
  const lines = buildTextLines(metadata, config);

  if (lines.length === 0 && !config.showMapBadge) return;

  // Handle tiled diagonal watermark mode
  if (config.position === 'tiled-pattern') {
    const tileLabelParts = [
      config.showCustomNote && metadata.customNote ? metadata.customNote : '',
      config.showLocationName && metadata.locationName ? metadata.locationName : '',
      config.showDateTime
        ? formatWatermarkDate(metadata.dateTimeIso, config.dateFormat, config.timezoneLabel)
        : '',
      config.showDeviceName && metadata.deviceName ? metadata.deviceName : '',
    ].filter(Boolean);

    const tileText = tileLabelParts.join('  ·  ') || 'MARKA STUDIO';
    const tileFontSize = Math.max(12, Math.round(24 * scale));
    ctx.save();
    ctx.font = `${config.fontWeight} ${tileFontSize}px "${config.fontFamily}", sans-serif`;
    ctx.fillStyle = hexToRgba(config.textColor, config.textOpacity);

    if (config.textShadowStrength > 0) {
      ctx.shadowColor = `rgba(0, 0, 0, ${0.45 * config.textShadowStrength})`;
      ctx.shadowBlur = tileFontSize * 0.25;
    }

    ctx.translate(width / 2, height / 2);
    ctx.rotate(-Math.PI / 6);
    const diag = Math.hypot(width, height);
    const textW = ctx.measureText(tileText).width;
    const stepX = textW + tileFontSize * 4.5;
    const stepY = tileFontSize * 5.2;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let yy = -diag; yy <= diag; yy += stepY) {
      const rowOffset = Math.round(yy / stepY) % 2 === 0 ? 0 : stepX * 0.5;
      for (let xx = -diag; xx <= diag; xx += stepX) {
        ctx.fillText(tileText, xx + rowOffset, yy);
      }
    }
    ctx.restore();
    return;
  }

  const marginPx = Math.round(minDim * (config.edgeMarginPct / 100));
  const padPx = Math.round(config.cardPadding * (minDim / 1000) * 1.15);
  const radiusPx = Math.round(config.borderRadius * (minDim / 1000));
  const showCardBox = config.template !== 'signature-stamp' && config.bgOpacity > 0.01;
  const darkCard =
    config.template === 'signature-stamp'
      ? isColorDark(config.textColor) === false
      : isColorDark(config.bgColor);

  const primaryFontPx = Math.max(13, Math.round(25 * scale));
  const secondaryFontPx = Math.max(11, Math.round(17.5 * scale));
  const monoFontPx = Math.max(10, Math.round(15.5 * scale));

  const mapSize =
    config.showMapBadge && config.template !== 'signature-stamp'
      ? Math.round(Math.max(56, 98 * scale * config.mapSizeScale))
      : 0;
  const mapGap = mapSize > 0 ? Math.round(padPx * 0.9) : 0;

  // Handle Full Bottom Bar layout
  if (config.position === 'full-bottom-bar') {
    const barMaxW = width - marginPx * 2;
    const innerW = barMaxW - padPx * 2 - (mapSize > 0 ? mapSize + mapGap : 0);

    const leftLines = lines.filter(
      (l) => l.kind === 'title' || l.kind === 'address' || l.kind === 'coords'
    );
    const rightLines = lines.filter(
      (l) => l.kind === 'datetime' || l.kind === 'device' || l.kind === 'note'
    );

    const leftColMaxW = rightLines.length > 0 ? innerW * 0.56 : innerW;
    const renderedLeft: { kind: TextLineItem['kind']; text: string; font: string; lh: number }[] =
      [];

    for (const item of leftLines) {
      const fSize = item.kind === 'title' ? primaryFontPx : item.kind === 'coords' ? monoFontPx : secondaryFontPx;
      const font =
        item.kind === 'coords'
          ? `500 ${fSize}px "JetBrains Mono", monospace`
          : `${item.kind === 'title' ? config.fontWeight : '400'} ${fSize}px "${config.fontFamily}", sans-serif`;
      ctx.font = font;
      const wrapped = wrapLines(ctx, item.text, leftColMaxW, item.kind === 'address' ? 2 : 1);
      for (const wLine of wrapped) {
        renderedLeft.push({
          kind: item.kind,
          text: wLine,
          font,
          lh: Math.round(fSize * 1.38),
        });
      }
    }

    const renderedRight: { kind: TextLineItem['kind']; text: string; font: string; lh: number }[] =
      [];
    for (const item of rightLines) {
      const fSize = item.kind === 'note' ? secondaryFontPx : secondaryFontPx;
      const font = `${item.kind === 'note' ? '600' : '400'} ${fSize}px "${config.fontFamily}", sans-serif`;
      renderedRight.push({
        kind: item.kind,
        text: item.text,
        font,
        lh: Math.round(fSize * 1.42),
      });
    }

    const leftH = renderedLeft.reduce((acc, l) => acc + l.lh, 0);
    const rightH = renderedRight.reduce((acc, l) => acc + l.lh, 0);
    const contentH = Math.max(leftH, rightH, mapSize);
    const boxH = contentH + padPx * 2;
    const boxX = marginPx;
    const boxY = height - marginPx - boxH;

    ctx.save();
    if (showCardBox) {
      ctx.fillStyle = hexToRgba(config.bgColor, config.bgOpacity);
      drawRoundedRectPath(ctx, boxX, boxY, barMaxW, boxH, radiusPx);
      ctx.fill();

      if (config.borderOpacity > 0.01) {
        ctx.strokeStyle = hexToRgba(config.textColor, config.borderOpacity);
        ctx.lineWidth = Math.max(1, minDim * 0.0015);
        drawRoundedRectPath(ctx, boxX, boxY, barMaxW, boxH, radiusPx);
        ctx.stroke();
      }
    }

    if (mapSize > 0) {
      const mapY = boxY + (boxH - mapSize) / 2;
      drawMiniMap(
        ctx,
        boxX + padPx,
        mapY,
        mapSize,
        Math.max(4, radiusPx * 0.7),
        metadata.latitude,
        metadata.longitude,
        config.accentColor,
        darkCard
      );
    }

    const textStartX = boxX + padPx + (mapSize > 0 ? mapSize + mapGap : 0);
    let curY = boxY + (boxH - leftH) / 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    for (const line of renderedLeft) {
      ctx.font = line.font;
      const alpha =
        line.kind === 'title'
          ? config.textOpacity
          : line.kind === 'coords'
          ? config.textOpacity * 0.82
          : config.textOpacity * 0.78;
      ctx.fillStyle = hexToRgba(
        line.kind === 'coords' ? config.accentColor : config.textColor,
        alpha
      );
      if (config.textShadowStrength > 0 && !showCardBox) {
        ctx.shadowColor = `rgba(0,0,0,${0.6 * config.textShadowStrength})`;
        ctx.shadowBlur = primaryFontPx * 0.35;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fillText(line.text, textStartX, curY);
      curY += line.lh;
    }

    // Hairline vertical divider if both left and right exist
    if (renderedLeft.length > 0 && renderedRight.length > 0) {
      const divX = boxX + barMaxW - padPx - Math.max(width * 0.24, 180 * scale) - padPx * 0.6;
      if (divX > textStartX + 40) {
        ctx.strokeStyle = hexToRgba(config.textColor, 0.16);
        ctx.lineWidth = Math.max(1, minDim * 0.0012);
        ctx.beginPath();
        ctx.moveTo(divX, boxY + padPx * 0.85);
        ctx.lineTo(divX, boxY + boxH - padPx * 0.85);
        ctx.stroke();
      }
    }

    let curRY = boxY + (boxH - rightH) / 2;
    ctx.textAlign = 'right';
    const rightX = boxX + barMaxW - padPx;
    for (const line of renderedRight) {
      ctx.font = line.font;
      const alpha = line.kind === 'note' ? config.textOpacity : config.textOpacity * 0.85;
      ctx.fillStyle = hexToRgba(config.textColor, alpha);
      ctx.fillText(line.text, rightX, curRY);
      curRY += line.lh;
    }

    ctx.restore();
    return;
  }

  // Standard 9-point Card / Telemetry / Minimal / Signature layout
  const maxCardW = Math.min(width - marginPx * 2, Math.max(width * 0.62, 420 * scale));
  const textAreaMaxW = Math.max(
    180,
    maxCardW - padPx * 2 - (mapSize > 0 ? mapSize + mapGap : 0)
  );

  interface PreparedLine {
    kind: TextLineItem['kind'];
    text: string;
    font: string;
    fontPx: number;
    lh: number;
    width: number;
    hasIcon: boolean;
  }

  const preparedLines: PreparedLine[] = [];
  const useIcons = config.template === 'field-telemetry';

  for (const item of lines) {
    const fSize =
      item.kind === 'title'
        ? primaryFontPx
        : item.kind === 'coords'
        ? monoFontPx
        : secondaryFontPx;

    const font =
      item.kind === 'coords'
        ? `500 ${fSize}px "JetBrains Mono", monospace`
        : `${item.kind === 'title' || item.kind === 'note' ? config.fontWeight : '400'} ${fSize}px "${
            config.fontFamily
          }", sans-serif`;

    ctx.font = font;
    const hasIcon = useIcons && (item.kind === 'datetime' || item.kind === 'device' || item.kind === 'title');
    const iconReserve = hasIcon ? fSize * 1.45 : 0;
    const wrapped = wrapLines(
      ctx,
      item.text,
      textAreaMaxW - iconReserve,
      item.kind === 'address' ? 2 : 1
    );

    wrapped.forEach((wText, idx) => {
      const measured = ctx.measureText(wText).width + (idx === 0 ? iconReserve : 0);
      preparedLines.push({
        kind: item.kind,
        text: wText,
        font,
        fontPx: fSize,
        lh: Math.round(fSize * 1.42),
        width: measured,
        hasIcon: hasIcon && idx === 0,
      });
    });
  }

  const actualTextW = preparedLines.reduce((max, l) => Math.max(max, l.width), 0);
  const totalTextH = preparedLines.reduce((sum, l) => sum + l.lh, 0);

  const innerH = Math.max(totalTextH, mapSize);
  const boxW =
    Math.min(
      maxCardW,
      padPx * 2 + (mapSize > 0 ? mapSize + mapGap : 0) + actualTextW + 4
    );
  const boxH = innerH + padPx * 2;

  // Determine box X & Y from 9-point anchor
  let boxX = marginPx;
  let boxY = height - marginPx - boxH;

  if (config.position.includes('center')) {
    if (config.position === 'center') {
      boxX = (width - boxW) / 2;
      boxY = (height - boxH) / 2;
    } else if (config.position.startsWith('top')) {
      boxX = (width - boxW) / 2;
    } else if (config.position.startsWith('bottom')) {
      boxX = (width - boxW) / 2;
    }
  }
  if (config.position.endsWith('right')) {
    boxX = width - marginPx - boxW;
  } else if (config.position.endsWith('left')) {
    boxX = marginPx;
  }

  if (config.position.startsWith('top')) {
    boxY = marginPx;
  } else if (config.position.startsWith('middle')) {
    boxY = (height - boxH) / 2;
  } else if (config.position.startsWith('bottom')) {
    boxY = height - marginPx - boxH;
  }

  ctx.save();

  if (showCardBox) {
    if (config.textShadowStrength > 0) {
      ctx.shadowColor = `rgba(0, 0, 0, ${0.28 * config.textShadowStrength})`;
      ctx.shadowBlur = Math.round(20 * (minDim / 1000));
      ctx.shadowOffsetY = Math.round(6 * (minDim / 1000));
    }

    ctx.fillStyle = hexToRgba(config.bgColor, config.bgOpacity);
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, radiusPx);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    if (config.borderOpacity > 0.01) {
      ctx.strokeStyle = hexToRgba(config.textColor, config.borderOpacity);
      ctx.lineWidth = Math.max(1, minDim * 0.0014);
      drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, radiusPx);
      ctx.stroke();
    }

    // Minimal-bar accent stripe
    if (config.template === 'minimal-bar') {
      ctx.fillStyle = config.accentColor;
      const stripeW = Math.max(3, Math.round(4 * (minDim / 1000)));
      drawRoundedRectPath(
        ctx,
        boxX + padPx * 0.45,
        boxY + padPx * 0.7,
        stripeW,
        boxH - padPx * 1.4,
        stripeW / 2
      );
      ctx.fill();
    }
  }

  const stripeShift = config.template === 'minimal-bar' && showCardBox ? padPx * 0.4 : 0;

  if (mapSize > 0) {
    const mapX = boxX + padPx + stripeShift;
    const mapY = boxY + (boxH - mapSize) / 2;
    drawMiniMap(
      ctx,
      mapX,
      mapY,
      mapSize,
      Math.max(4, radiusPx * 0.7),
      metadata.latitude,
      metadata.longitude,
      config.accentColor,
      darkCard
    );
  }

  const textBlockLeft = boxX + padPx + stripeShift + (mapSize > 0 ? mapSize + mapGap : 0);
  const textBlockRight = boxX + boxW - padPx;
  const textBlockCenter = (textBlockLeft + textBlockRight) / 2;

  let curY = boxY + (boxH - totalTextH) / 2;
  ctx.textBaseline = 'top';

  for (const line of preparedLines) {
    ctx.font = line.font;
    const alpha =
      line.kind === 'title' || line.kind === 'note'
        ? config.textOpacity
        : line.kind === 'coords'
        ? config.textOpacity * 0.9
        : config.textOpacity * 0.82;

    const colorHex = line.kind === 'coords' ? config.accentColor : config.textColor;
    ctx.fillStyle = hexToRgba(colorHex, alpha);

    if (config.textShadowStrength > 0 && !showCardBox) {
      ctx.shadowColor = `rgba(0, 0, 0, ${0.72 * config.textShadowStrength})`;
      ctx.shadowBlur = Math.max(3, line.fontPx * 0.35);
      ctx.shadowOffsetY = Math.max(1, line.fontPx * 0.08);
    } else {
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }

    const iconSize = line.fontPx * 0.9;
    const iconOffset = line.hasIcon ? line.fontPx * 1.35 : 0;

    if (config.textAlign === 'right') {
      ctx.textAlign = 'right';
      ctx.fillText(line.text, textBlockRight, curY);
      if (line.hasIcon) {
        const iconType =
          line.kind === 'title' ? 'pin' : line.kind === 'datetime' ? 'clock' : 'camera';
        drawMicroIcon(
          ctx,
          iconType,
          textBlockRight - line.width + iconSize * 0.45,
          curY + line.fontPx * 0.55,
          iconSize,
          hexToRgba(config.accentColor, alpha)
        );
      }
    } else if (config.textAlign === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(line.text, textBlockCenter + iconOffset * 0.4, curY);
    } else {
      ctx.textAlign = 'left';
      if (line.hasIcon) {
        const iconType =
          line.kind === 'title' ? 'pin' : line.kind === 'datetime' ? 'clock' : 'camera';
        drawMicroIcon(
          ctx,
          iconType,
          textBlockLeft + iconSize * 0.48,
          curY + line.fontPx * 0.55,
          iconSize,
          hexToRgba(config.accentColor, alpha)
        );
      }
      ctx.fillText(line.text, textBlockLeft + iconOffset, curY);
    }

    curY += line.lh;
  }

  ctx.restore();
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk diproses.'));
    img.src = src;
  });
}

export async function renderPhotoToBlob(
  src: string,
  metadata: PhotoMetadata,
  config: WatermarkConfig,
  rotation: PhotoRotation = 0
): Promise<Blob> {
  await ensureFontsLoaded(config);
  const img = await loadImageElement(src);
  const offscreen = document.createElement('canvas');
  renderWatermarkedCanvas(offscreen, img, metadata, config, rotation);

  return new Promise((resolve, reject) => {
    offscreen.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengekspor gambar dari canvas.'));
          return;
        }
        resolve(blob);
      },
      config.exportFormat,
      config.exportQuality
    );
  });
}
