import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  FileDown,
  HardDrive,
  HelpCircle,
  History,
  KeyRound,
  LogOut,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  Plus,
  PlusSquare,
  Printer,
  Scale,
  Search,
  Settings,
  Share2,
  Smartphone,
  Tablet,
  Trash2,
  Wrench,
} from 'lucide-react';
import { PlatformShell, ResolvedPlatform } from '../types/browser';

export type MenuActionId =
  | 'new-tab'
  | 'new-window'
  | 'new-incognito'
  | 'history'
  | 'downloads'
  | 'bookmarks'
  | 'google-drive'
  | 'passwords'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | 'fullscreen'
  | 'print'
  | 'find'
  | 'fairplay'
  | 'copy-link'
  | 'save-snapshot'
  | 'share-link'
  | 'devtools'
  | 'clear-data'
  | 'settings'
  | 'help'
  | 'exit';

interface ThreeDotsMenuProps {
  isOpen: boolean;
  onClose: () => void;
  zoom: number;
  isFullscreen: boolean;
  platform: ResolvedPlatform;
  platformSetting: PlatformShell;
  onChangePlatformSetting: (p: PlatformShell) => void;
  onAction: (action: MenuActionId) => void;
}

export const ThreeDotsMenu: React.FC<ThreeDotsMenuProps> = ({
  isOpen,
  onClose,
  zoom,
  isFullscreen,
  platform,
  platformSetting,
  onChangePlatformSetting,
  onAction,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [openSubmenu, setOpenSubmenu] = useState<'share' | 'tools' | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setOpenSubmenu(null);
      return;
    }

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const trigger = (action: MenuActionId) => {
    onAction(action);
    if (action !== 'zoom-in' && action !== 'zoom-out' && action !== 'zoom-reset') {
      onClose();
    }
  };

  const isIosSheet = platform === 'ios';

  const rowClass =
    'w-full flex items-center justify-between gap-3 px-3.5 py-2 md:py-1.5 min-h-[44px] md:min-h-[34px] text-left text-[13px] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors rounded-md';

  return (
    <>
      {isIosSheet && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <div
        ref={menuRef}
        role="menu"
        aria-label="Browser menu"
        className={
          isIosSheet
            ? 'fixed bottom-0 left-0 right-0 z-50 max-h-[80vh] overflow-y-auto rounded-t-2xl bg-white dark:bg-zinc-900 border-t border-slate-200 dark:border-zinc-800 shadow-2xl p-2 pb-6'
            : 'absolute right-2 top-full mt-1.5 z-50 w-76 max-h-[82vh] overflow-y-auto rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xl p-1.5'
        }
      >
        {isIosSheet && (
          <div className="w-10 h-1 bg-slate-300 dark:bg-zinc-700 rounded-full mx-auto my-2" />
        )}

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('new-tab')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <PlusSquare className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>New tab</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Ctrl+T</span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('new-window')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <ExternalLink className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>New window</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Ctrl+N</span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('new-incognito')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <EyeOff className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>New Incognito window</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Ctrl+Shift+N</span>
        </button>

        <div className="my-1.5 border-t border-slate-200/80 dark:border-zinc-800" />

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('history')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <History className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>History</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Ctrl+H</span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('downloads')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <Download className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Downloads</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Ctrl+J</span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('bookmarks')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <Bookmark className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Bookmarks</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Ctrl+Shift+O</span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('google-drive')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <HardDrive className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Google Drive</span>
          </span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('passwords')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <KeyRound className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Passwords and autofill</span>
          </span>
        </button>

        <div className="my-1.5 border-t border-slate-200/80 dark:border-zinc-800" />

        {/* Chrome/Edge Inline Zoom Row */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 min-h-[44px] md:min-h-[36px] text-[13px] text-slate-800 dark:text-slate-100">
          <span className="whitespace-nowrap">Zoom</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => trigger('zoom-out')}
              aria-label="Zoom out"
              className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-slate-300"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => trigger('zoom-reset')}
              title="Reset zoom to 100%"
              className="px-2 h-8 md:h-7 flex items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 font-mono text-xs tabular-nums min-w-[46px]"
            >
              {zoom}%
            </button>
            <button
              type="button"
              onClick={() => trigger('zoom-in')}
              aria-label="Zoom in"
              className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-slate-300"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200 dark:bg-zinc-700 mx-1" />
            <button
              type="button"
              onClick={() => trigger('fullscreen')}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="w-8 h-8 md:w-7 md:h-7 flex items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-600 dark:text-slate-300"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="my-1.5 border-t border-slate-200/80 dark:border-zinc-800" />

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('print')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <Printer className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Print...</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Ctrl+P</span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('find')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Find in page...</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Ctrl+F</span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('fairplay')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <Scale className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>FairPlay Odds Guard</span>
          </span>
          <span className="text-[11px] text-slate-400 font-mono">Auditor</span>
        </button>

        {/* Cast, save, and share expandable group */}
        <div>
          <button
            type="button"
            role="menuitem"
            className={rowClass}
            onClick={() => setOpenSubmenu(openSubmenu === 'share' ? null : 'share')}
          >
            <span className="flex items-center gap-3 whitespace-nowrap">
              <Share2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>Cast, save, and share</span>
            </span>
            <ChevronRight
              className={`w-4 h-4 text-slate-400 transition-transform ${
                openSubmenu === 'share' ? 'rotate-90' : ''
              }`}
            />
          </button>
          {openSubmenu === 'share' && (
            <div className="pl-7 pr-1 py-1 space-y-0.5 bg-slate-50/80 dark:bg-zinc-950/60 rounded-md my-0.5">
              <button type="button" className={rowClass} onClick={() => trigger('copy-link')}>
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy current URL</span>
                </span>
              </button>
              <button type="button" className={rowClass} onClick={() => trigger('save-snapshot')}>
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <FileDown className="w-3.5 h-3.5 text-slate-500" />
                  <span>Save page snapshot</span>
                </span>
              </button>
              <button type="button" className={rowClass} onClick={() => trigger('share-link')}>
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Share2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Share page</span>
                </span>
              </button>
            </div>
          )}
        </div>

        {/* More tools expandable group */}
        <div>
          <button
            type="button"
            role="menuitem"
            className={rowClass}
            onClick={() => setOpenSubmenu(openSubmenu === 'tools' ? null : 'tools')}
          >
            <span className="flex items-center gap-3 whitespace-nowrap">
              <Wrench className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>More tools</span>
            </span>
            <ChevronRight
              className={`w-4 h-4 text-slate-400 transition-transform ${
                openSubmenu === 'tools' ? 'rotate-90' : ''
              }`}
            />
          </button>
          {openSubmenu === 'tools' && (
            <div className="pl-7 pr-1 py-1 space-y-0.5 bg-slate-50/80 dark:bg-zinc-950/60 rounded-md my-0.5">
              <button type="button" className={rowClass} onClick={() => trigger('devtools')}>
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Code2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Developer tools</span>
                </span>
                <span className="text-[11px] text-slate-400 font-mono">F12</span>
              </button>
              <button type="button" className={rowClass} onClick={() => trigger('clear-data')}>
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Clear browsing data</span>
                </span>
              </button>
              <div className="px-2 py-1.5">
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                  Platform Layout
                </div>
                <div className="grid grid-cols-4 gap-1 bg-slate-200/70 dark:bg-zinc-800 p-0.5 rounded-md">
                  {(
                    [
                      { id: 'auto', label: 'Auto', Icon: Monitor },
                      { id: 'windows', label: 'Win', Icon: Monitor },
                      { id: 'android', label: 'And', Icon: Smartphone },
                      { id: 'ios', label: 'iOS', Icon: Tablet },
                    ] as const
                  ).map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangePlatformSetting(id)}
                      className={`py-1 text-[11px] font-medium rounded transition-colors ${
                        platformSetting === id
                          ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="my-1.5 border-t border-slate-200/80 dark:border-zinc-800" />

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('settings')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Settings</span>
          </span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('help')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <HelpCircle className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Help</span>
          </span>
        </button>

        <button type="button" role="menuitem" className={rowClass} onClick={() => trigger('exit')}>
          <span className="flex items-center gap-3 whitespace-nowrap">
            <LogOut className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Exit</span>
          </span>
        </button>
      </div>
    </>
  );
};
