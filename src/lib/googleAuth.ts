import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  Auth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export interface AuthUserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

let auth: Auth;
try {
  auth = initializeAuth(app, {
    persistence: [
      indexedDBLocalPersistence,
      browserLocalPersistence,
      browserSessionPersistence,
      inMemoryPersistence,
    ],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  auth = getAuth(app);
}

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

const provider = new GoogleAuthProvider();
DRIVE_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedFallbackUser: AuthUserProfile | null = null;

function mapFirebaseUser(user: User): AuthUserProfile {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

function loadGisScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    const win = window as any;
    if (win.google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Gagal memuat layanan Google Identity Services.')),
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Gagal memuat layanan Google Identity Services.'));
    document.head.appendChild(script);
  });
}

async function fetchDriveUserProfile(accessToken: string): Promise<AuthUserProfile> {
  try {
    const res = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink,permissionId)',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (res.ok) {
      const data = await res.json();
      const u = data?.user || {};
      if (u.emailAddress || u.displayName) {
        return {
          uid: u.permissionId || u.emailAddress || `gis-${Date.now()}`,
          email: u.emailAddress || null,
          displayName: u.displayName || u.emailAddress || 'Pengguna Google',
          photoURL: u.photoLink || null,
        };
      }
    }
  } catch {
    // Fallback to OAuth userinfo below
  }

  try {
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (userInfoRes.ok) {
      const info = await userInfoRes.json();
      return {
        uid: info.sub || info.email || `gis-${Date.now()}`,
        email: info.email || null,
        displayName: info.name || info.email || 'Pengguna Google',
        photoURL: info.picture || null,
      };
    }
  } catch {
    // Use minimal profile fallback
  }

  return {
    uid: `gis-${Date.now()}`,
    email: null,
    displayName: 'Pengguna Google',
    photoURL: null,
  };
}

async function signInWithGisFallback(loginHint?: string): Promise<{
  user: AuthUserProfile;
  accessToken: string;
}> {
  const clientId = (firebaseConfig as any).oAuthClientId;
  if (!clientId) {
    throw new Error('Konfigurasi Google OAuth Client ID tidak tersedia.');
  }
  await loadGisScript();

  const token = await new Promise<string>((resolve, reject) => {
    const win = window as any;
    const oauth2 = win.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('Google Identity Services tidak siap di browser ini.'));
      return;
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPES.join(' '),
      callback: (response: any) => {
        if (response?.error) {
          if (response.error === 'popup_closed') {
            const canceled = new Error('Login Google dibatalkan.');
            (canceled as any).code = 'auth/popup-closed-by-user';
            reject(canceled);
          } else if (response.error === 'access_denied') {
            const denied = new Error(
              response.error_description ||
                'Akses login Google ditolak atau akun belum diizinkan.'
            );
            (denied as any).code = 'auth/access-denied';
            reject(denied);
          } else {
            const err = new Error(response.error_description || response.error);
            (err as any).code = response.error;
            reject(err);
          }
          return;
        }
        if (!response?.access_token) {
          reject(new Error('Token akses Google Drive tidak diterima.'));
          return;
        }
        resolve(response.access_token as string);
      },
      error_callback: (err: any) => {
        if (err?.type === 'popup_closed') {
          const canceled = new Error('Login Google dibatalkan.');
          (canceled as any).code = 'auth/popup-closed-by-user';
          reject(canceled);
        } else if (err?.type === 'popup_failed_to_open') {
          const blocked = new Error('Popup login diblokir oleh browser.');
          (blocked as any).code = 'auth/popup-blocked';
          reject(blocked);
        } else {
          reject(new Error(err?.message || 'Gagal membuka jendela login Google.'));
        }
      },
    });

    tokenClient.requestAccessToken(
      loginHint
        ? { hint: loginHint }
        : { prompt: 'select_account' }
    );
  });

  const profile = await fetchDriveUserProfile(token);
  cachedAccessToken = token;
  cachedFallbackUser = profile;
  return { user: profile, accessToken: token };
}

export function formatAuthErrorMessage(err: any): string {
  const code = err?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/access-denied':
      return 'Akses akun Google ini ditolak. Jika muncul keterangan aplikasi masih dalam tahap pengujian/belum diverifikasi, pemilik aplikasi perlu mempublikasikan OAuth Consent Screen (Publish App ke In production) di Google Cloud Console agar semua akun Google dapat masuk.';
    case 'auth/unauthorized-domain':
      return `Domain "${host}" belum terdaftar di Authorized Domains Firebase Authentication. Tambahkan domain ini di Firebase Console atau gunakan URL utama aplikasi.`;
    case 'auth/popup-blocked':
      return 'Jendela popup login diblokir oleh browser perangkat Anda. Izinkan popup untuk situs ini atau buka melalui Chrome/Safari.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Browser atau mode privat perangkat ini membatasi penyimpanan sesi login. Gunakan browser utama (Chrome/Safari) tanpa mode penyamaran.';
    case 'auth/network-request-failed':
      return 'Koneksi ke server autentikasi gagal. Periksa jaringan internet, VPN, atau pemblokir iklan di perangkat Anda.';
    case 'auth/missing-initial-state':
      return 'Sesi browser terhapus saat dialihkan (ITP/privasi). Izinkan cookie lintas situs sementara atau gunakan Chrome/Safari utama.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Tunggu beberapa menit lalu coba lagi.';
    default:
      return err?.message || 'Gagal masuk menggunakan akun Google.';
  }
}

export const initAuth = (
  onUserChange: (user: AuthUserProfile | null, accessToken: string | null) => void
) => {
  // Handle return from signInWithRedirect (primarily mobile browsers)
  getRedirectResult(auth)
    .then((result) => {
      if (result?.user) {
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          cachedAccessToken = credential.accessToken;
        }
        onUserChange(mapFirebaseUser(result.user), cachedAccessToken);
      }
    })
    .catch(() => {
      // Ignore stale redirect errors on initial load
    });

  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (!isSigningIn) {
        onUserChange(mapFirebaseUser(user), cachedAccessToken);
      }
    } else if (cachedFallbackUser && cachedAccessToken) {
      onUserChange(cachedFallbackUser, cachedAccessToken);
    } else {
      cachedAccessToken = null;
      cachedFallbackUser = null;
      onUserChange(null, null);
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: AuthUserProfile;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    try {
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        cachedAccessToken = credential.accessToken;
        cachedFallbackUser = null;
        return { user: mapFirebaseUser(result.user), accessToken: cachedAccessToken };
      }

      // Firebase sign-in succeeded without returning an OAuth Drive token: obtain it via GIS
      const gisRes = await signInWithGisFallback(result.user.email || undefined);
      const mergedUser = mapFirebaseUser(result.user);
      cachedFallbackUser = mergedUser;
      return { user: mergedUser, accessToken: gisRes.accessToken };
    } catch (firebaseErr: any) {
      const code = firebaseErr?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        throw firebaseErr;
      }
      if (code === 'auth/network-request-failed') {
        throw new Error(formatAuthErrorMessage(firebaseErr));
      }

      // Fall back to direct Google Identity Services (handles unauthorized-domain, mobile/WebView, etc.)
      try {
        return await signInWithGisFallback();
      } catch (gisErr: any) {
        if (gisErr?.code === 'auth/popup-closed-by-user') {
          throw gisErr;
        }
        const isTopLevelWindow =
          typeof window !== 'undefined' && window.self === window.top;
        if (
          isTopLevelWindow &&
          (code === 'auth/popup-blocked' || gisErr?.code === 'auth/popup-blocked')
        ) {
          await signInWithRedirect(auth, provider);
          throw new Error('Mengalihkan ke halaman login Google...');
        }
        const preferredErr = gisErr?.code ? gisErr : firebaseErr;
        throw new Error(formatAuthErrorMessage(preferredErr));
      }
    }
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const logoutGoogle = async (): Promise<void> => {
  cachedAccessToken = null;
  cachedFallbackUser = null;
  try {
    await auth.signOut();
  } catch {
    // Ignore signOut error if only GIS fallback was active
  }
};
