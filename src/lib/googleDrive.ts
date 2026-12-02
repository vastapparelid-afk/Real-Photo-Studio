import { DriveFileItem, WatermarkPreset } from '../types/watermark';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const APP_FOLDER_NAME = 'Marka Studio';
const PRESETS_FILE_NAME = 'marka-presets.json';

export class DriveAuthError extends Error {
  constructor(message = 'Sesi Google Drive berakhir. Silakan hubungkan kembali akun Google Anda.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

async function handleDriveResponse(res: Response) {
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let detail = '';
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || '';
    } catch {
      detail = res.statusText;
    }
    throw new Error(detail || `Google Drive request failed (${res.status})`);
  }
  return res;
}

export async function ensureAppFolder(accessToken: string): Promise<string> {
  const query = encodeURIComponent(
    `name='${APP_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const searchRes = await fetch(
    `${DRIVE_FILES_API}?q=${query}&fields=files(id,name)&spaces=drive`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  await handleDriveResponse(searchRes);
  const searchData = await searchRes.json();

  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id as string;
  }

  const createRes = await fetch(DRIVE_FILES_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: APP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'Folder penyimpanan otomatis foto watermark dan preset Marka Studio.',
    }),
  });
  await handleDriveResponse(createRes);
  const folder = await createRes.json();
  return folder.id as string;
}

export async function uploadBlobToDrive(
  accessToken: string,
  folderId: string,
  blob: Blob,
  fileName: string,
  mimeType: string,
  description?: string
): Promise<DriveFileItem> {
  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType,
    description: description || 'Foto ber-watermark dibuat dengan Marka Studio',
  };

  const boundary = `marka_boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;
  const endPart = `\r\n--${boundary}--`;

  const multipartBody = new Blob([metadataPart, blob, endPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const res = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,mimeType,size,createdTime,webViewLink,description`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: multipartBody,
    }
  );
  await handleDriveResponse(res);
  return (await res.json()) as DriveFileItem;
}

export async function listSavedDrivePhotos(
  accessToken: string,
  folderId: string
): Promise<DriveFileItem[]> {
  const query = encodeURIComponent(
    `'${folderId}' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder' and name!='${PRESETS_FILE_NAME}'`
  );
  const res = await fetch(
    `${DRIVE_FILES_API}?q=${query}&orderBy=createdTime desc&pageSize=60&fields=files(id,name,mimeType,size,createdTime,webViewLink,description)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  await handleDriveResponse(res);
  const data = await res.json();
  return (data.files || []) as DriveFileItem[];
}

export async function fetchDriveFileObjectUrl(
  accessToken: string,
  fileId: string
): Promise<string> {
  const res = await fetch(`${DRIVE_FILES_API}/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(res);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function deleteDriveFile(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(`${DRIVE_FILES_API}/${fileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(res);
}

async function findPresetsFileId(
  accessToken: string,
  folderId: string
): Promise<string | null> {
  const query = encodeURIComponent(
    `'${folderId}' in parents and name='${PRESETS_FILE_NAME}' and trashed=false`
  );
  const res = await fetch(`${DRIVE_FILES_API}?q=${query}&fields=files(id)`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(res);
  const data = await res.json();
  return data.files?.[0]?.id || null;
}

export async function loadPresetsFromDrive(
  accessToken: string,
  folderId: string
): Promise<WatermarkPreset[] | null> {
  const fileId = await findPresetsFileId(accessToken, folderId);
  if (!fileId) return null;

  const res = await fetch(`${DRIVE_FILES_API}/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await handleDriveResponse(res);
  const parsed = await res.json();
  if (Array.isArray(parsed)) {
    return parsed as WatermarkPreset[];
  }
  return null;
}

export async function savePresetsToDrive(
  accessToken: string,
  folderId: string,
  presets: WatermarkPreset[]
): Promise<void> {
  const existingId = await findPresetsFileId(accessToken, folderId);
  const jsonBlob = new Blob([JSON.stringify(presets, null, 2)], {
    type: 'application/json',
  });

  if (!existingId) {
    await uploadBlobToDrive(
      accessToken,
      folderId,
      jsonBlob,
      PRESETS_FILE_NAME,
      'application/json',
      'Pengaturan preset watermark akun Marka Studio'
    );
    return;
  }

  const res = await fetch(`${DRIVE_UPLOAD_API}/${existingId}?uploadType=media`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: jsonBlob,
  });
  await handleDriveResponse(res);
}
