import React, { useState, useRef, useEffect } from 'react';
import { LogOut, RefreshCw, ChevronDown } from 'lucide-react';
import { AuthUserProfile } from '../lib/googleAuth';

export type ActiveView = 'studio' | 'batch' | 'drive';

interface HeaderProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  user: AuthUserProfile | null;
  hasDriveToken: boolean;
  isSigningIn: boolean;
  onGoogleSignIn: () => void;
  onLogout: () => void;
  selectedCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeView,
  onChangeView,
  user,
  hasDriveToken,
  isSigningIn,
  onGoogleSignIn,
  onLogout,
  selectedCount,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-neutral-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('studio')}
          className="font-display text-lg font-bold tracking-tight text-neutral-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
        >
          Real Photo Studio
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => onChangeView('studio')}
            className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              activeView === 'studio'
                ? 'border-blue-700 text-neutral-900 font-semibold'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Editor Studio
          </button>
          <button
            type="button"
            onClick={() => onChangeView('batch')}
            className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              activeView === 'batch'
                ? 'border-blue-700 text-neutral-900 font-semibold'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Download Results ({selectedCount})
          </button>
          <button
            type="button"
            onClick={() => onChangeView('drive')}
            className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              activeView === 'drive'
                ? 'border-blue-700 text-neutral-900 font-semibold'
                : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Google Drive
          </button>
        </nav>

        {/* Zone 3: Primary Account Action */}
        <div className="flex items-center gap-2 shrink-0" ref={menuRef}>
          {!user || !hasDriveToken ? (
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={isSigningIn}
              className="gsi-material-button"
              aria-label="Sign in with Google"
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
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isSigningIn
                    ? 'Menghubungkan...'
                    : user && !hasDriveToken
                    ? 'Hubungkan Drive'
                    : 'Sign in with Google'}
                </span>
              </div>
            </button>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 transition-colors cursor-pointer min-h-[38px]"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Akun Google'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-blue-700 text-white text-xs font-semibold flex items-center justify-center">
                    {(user.email || 'U')[0].toUpperCase()}
                  </div>
                )}
                <span className="hidden sm:inline text-xs font-medium text-neutral-800 max-w-[150px] truncate">
                  {user.email || user.displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-500" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-neutral-200 rounded-xl shadow-lg py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-neutral-100">
                    <p className="text-sm font-semibold text-neutral-900 truncate">
                      {user.displayName || 'Pengguna Google'}
                    </p>
                    <p className="text-xs text-neutral-500 truncate mt-0.5">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onGoogleSignIn();
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-medium text-neutral-700 hover:bg-neutral-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-neutral-500" />
                    <span>Ganti Akun Gmail</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-medium text-red-600 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Keluar Akun</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Compact Mobile Navigation Row */}
      <div className="md:hidden border-t border-neutral-100 px-4 flex items-center justify-around bg-white">
        <button
          type="button"
          onClick={() => onChangeView('studio')}
          className={`flex-1 py-2.5 text-xs font-medium text-center border-b-2 whitespace-nowrap ${
            activeView === 'studio'
              ? 'border-blue-700 text-blue-700 font-semibold'
              : 'border-transparent text-neutral-600'
          }`}
        >
          Editor
        </button>
        <button
          type="button"
          onClick={() => onChangeView('batch')}
          className={`flex-1 py-2.5 text-xs font-medium text-center border-b-2 whitespace-nowrap ${
            activeView === 'batch'
              ? 'border-blue-700 text-blue-700 font-semibold'
              : 'border-transparent text-neutral-600'
          }`}
        >
          Massal ({selectedCount})
        </button>
        <button
          type="button"
          onClick={() => onChangeView('drive')}
          className={`flex-1 py-2.5 text-xs font-medium text-center border-b-2 whitespace-nowrap ${
            activeView === 'drive'
              ? 'border-blue-700 text-blue-700 font-semibold'
              : 'border-transparent text-neutral-600'
          }`}
        >
          Google Drive
        </button>
      </div>
    </header>
  );
};
