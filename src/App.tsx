import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  EyeOff,
  HardDrive,
  Home,
  Lock,
  MoreVertical,
  Plus,
  RotateCw,
  Scale,
  Search,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { clearAccessToken, googleSignIn, initAuth, logout } from './auth/googleAuth';
import { BuiltInPages } from './components/BuiltInPages';
import { DevToolsDrawer } from './components/DevToolsDrawer';
import { FairPlayPanel } from './components/FairPlayPanel';
import { MenuActionId, ThreeDotsMenu } from './components/ThreeDotsMenu';
import { processNavigationInput } from './security/arnisEngine';
import {
  BookmarkEntry,
  BrowserSettings,
  BrowserTab,
  CasinoRoundLog,
  DownloadEntry,
  HistoryEntry,
  PlatformShell,
  ProxiedPagePayload,
  ResolvedPlatform,
  SavedCredential,
  SearchEngineId,
  SearchResultItem,
} from './types/browser';

const STORAGE_KEYS = {
  bookmarks: 'meridian_bookmarks_v1',
  history: 'meridian_history_v1',
  downloads: 'meridian_downloads_v1',
  credentials: 'meridian_credentials_v1',
  settings: 'meridian_settings_v1',
  rounds: 'meridian_fairplay_rounds_v1',
};

const DEFAULT_SETTINGS: BrowserSettings = {
  searchEngine: 'duckduckgo',
  theme: 'light',
  platformShell: 'auto',
  showBookmarksBar: true,
  homePage: 'browser://newtab',
  defaultZoom: 100,
  fairPlayAutoScan: true,
  fairPlayMinRtpAlert: 94,
};

const SEARCH_ENGINE_URLS: Record<SearchEngineId, string> = {
  duckduckgo: 'https://duckduckgo.com/?q=',
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  brave: 'https://search.brave.com/search?q=',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getTitleForInternalUrl(url: string): string {
  const route = url.split('?')[0].toLowerCase();
  if (route === 'browser://newtab') return 'New Tab';
  if (route === 'browser://casino-lab') return 'FairPlay Casino Bench';
  if (route === 'browser://history') return 'History';
  if (route === 'browser://downloads') return 'Downloads';
  if (route === 'browser://bookmarks') return 'Bookmarks';
  if (route === 'browser://drive') return 'Google Drive';
  if (route === 'browser://passwords') return 'Passwords & Autofill';
  if (route === 'browser://settings') return 'Settings';
  if (route === 'browser://help') return 'About LaxZen';
  if (route === 'browser://search') {
    const q = new URLSearchParams(url.split('?')[1] || '').get('q') || '';
    return q ? `${q} - Search` : 'Search';
  }
  return url;
}

function createTab(url = 'browser://newtab', isIncognito = false): BrowserTab {
  return {
    id: `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: getTitleForInternalUrl(url),
    url,
    historyStack: [url],
    historyIndex: 0,
    isLoading: false,
    isIncognito,
    isPinned: false,
    pageData: null,
    error: null,
    fairnessReport: null,
  };
}

export default function App() {
  const [settings, setSettings] = useState<BrowserSettings>(() =>
    loadJson<BrowserSettings>(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  );
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>(() =>
    loadJson<BookmarkEntry[]>(STORAGE_KEYS.bookmarks, [
      {
        id: 'bm_drive',
        url: 'browser://drive',
        title: 'Google Drive',
        createdAt: Date.now(),
      },
      {
        id: 'bm_1',
        url: 'browser://casino-lab',
        title: 'FairPlay Casino Bench',
        createdAt: Date.now(),
      },
      {
        id: 'bm_2',
        url: 'https://en.wikipedia.org/wiki/Main_Page',
        title: 'Wikipedia',
        createdAt: Date.now(),
      },
    ])
  );
  const [history, setHistory] = useState<HistoryEntry[]>(() =>
    loadJson<HistoryEntry[]>(STORAGE_KEYS.history, [])
  );
  const [downloads, setDownloads] = useState<DownloadEntry[]>(() =>
    loadJson<DownloadEntry[]>(STORAGE_KEYS.downloads, [])
  );
  const [credentials, setCredentials] = useState<SavedCredential[]>(() =>
    loadJson<SavedCredential[]>(STORAGE_KEYS.credentials, [])
  );
  const [casinoRounds, setCasinoRounds] = useState<CasinoRoundLog[]>(() =>
    loadJson<CasinoRoundLog[]>(STORAGE_KEYS.rounds, [])
  );

  const [tabs, setTabs] = useState<BrowserTab[]>(() => [createTab('browser://newtab', false)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0]?.id || '');
  const [omniboxValue, setOmniboxValue] = useState('');
  const [zoom, setZoom] = useState<number>(settings.defaultZoom);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isFairPlayOpen, setIsFairPlayOpen] = useState(false);
  const [fairPlayPrefill, setFairPlayPrefill] = useState<{
    serverSeed: string;
    serverSeedHash: string;
    clientSeed: string;
    nonce: number;
  } | null>(null);
  const [isDevToolsOpen, setIsDevToolsOpen] = useState(false);
  const [isFindOpen, setIsFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findMatches, setFindMatches] = useState(0);
  const [findActiveIndex, setFindActiveIndex] = useState(0);
  const [isTabGridOpen, setIsTabGridOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExited, setIsExited] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [readerOverride, setReaderOverride] = useState<Record<string, boolean>>({});
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  // Google Workspace / Drive OAuth session state (token strictly in memory)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const omniboxRef = useRef<HTMLInputElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const readerContainerRef = useRef<HTMLDivElement>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0],
    [tabs, activeTabId]
  );

  // Sync theme to document root
  useEffect(() => {
    const root = document.documentElement;
    const isIncognito = activeTab?.isIncognito;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const shouldDark =
      isIncognito ||
      settings.theme === 'dark' ||
      (settings.theme === 'system' && prefersDark);
    root.classList.toggle('dark', shouldDark);
  }, [settings.theme, activeTab?.isIncognito]);

  // Responsive viewport tracking
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Initialize Firebase Auth state listener for Google Drive
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setGoogleUser(signedInUser);
        setGoogleToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Resolve active platform layout (Windows, Android, or iOS)
  const resolvedPlatform: ResolvedPlatform = useMemo(() => {
    if (settings.platformShell !== 'auto') return settings.platformShell;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    if (viewportWidth < 640) return 'android';
    return 'windows';
  }, [settings.platformShell, viewportWidth]);

  // Persist local state
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  }, [settings]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarks));
  }, [bookmarks]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
  }, [history]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.downloads, JSON.stringify(downloads));
  }, [downloads]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.credentials, JSON.stringify(credentials));
  }, [credentials]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.rounds, JSON.stringify(casinoRounds));
  }, [casinoRounds]);

  // Sync omnibox text with active tab URL
  useEffect(() => {
    if (!activeTab) return;
    setOmniboxValue(activeTab.url === 'browser://newtab' ? '' : activeTab.url);
  }, [activeTab?.id, activeTab?.url]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const res = await googleSignIn();
      if (res) {
        setGoogleUser(res.user);
        setGoogleToken(res.accessToken);
        setNeedsAuth(false);
        showToast(`Connected Google Drive (${res.user.email || 'Signed in'})`);
      }
    } catch {
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsSigningIn(false);
    }
  }, [showToast]);

  const handleGoogleSignOut = useCallback(async () => {
    await logout();
    setGoogleUser(null);
    setGoogleToken(null);
    setNeedsAuth(true);
    showToast('Signed out of Google Drive');
  }, [showToast]);

  const handleGoogleAuthExpired = useCallback(() => {
    clearAccessToken();
    setGoogleToken(null);
    setNeedsAuth(true);
    setAuthNotice('Your Google Drive session expired. Please sign in again.');
  }, []);

  const triggerBrowserFileDownload = useCallback((entry: DownloadEntry) => {
    const blob = new Blob([entry.content], { type: entry.mimeType });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = entry.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
  }, []);

  const addDownloadAndTrigger = useCallback(
    (filename: string, mimeType: string, content: string) => {
      const entry: DownloadEntry = {
        id: `dl_${Date.now()}`,
        filename,
        sourceUrl: activeTab?.url || 'browser://newtab',
        sizeBytes: new Blob([content]).size,
        mimeType,
        downloadedAt: Date.now(),
        content,
      };
      setDownloads((prev) => [entry, ...prev.slice(0, 49)]);
      triggerBrowserFileDownload(entry);
      showToast(`Saved ${filename} to Downloads`);
    },
    [activeTab?.url, showToast, triggerBrowserFileDownload]
  );

  const loadTabUrl = useCallback(
    async (tabId: string, targetUrl: string, pushHistory = true) => {
      const tabSnapshot = tabs.find((t) => t.id === tabId);
      const isIncognito = tabSnapshot?.isIncognito ?? false;

      if (targetUrl.startsWith('browser://')) {
        const title = getTitleForInternalUrl(targetUrl);
        setTabs((prev) =>
          prev.map((t) => {
            if (t.id !== tabId) return t;
            const nextStack = pushHistory
              ? [...t.historyStack.slice(0, t.historyIndex + 1), targetUrl]
              : t.historyStack;
            const nextIdx = pushHistory ? nextStack.length - 1 : t.historyIndex;
            return {
              ...t,
              url: targetUrl,
              title,
              historyStack: nextStack,
              historyIndex: nextIdx,
              isLoading: false,
              pageData: null,
              error: null,
              fairnessReport: null,
            };
          })
        );

        if (targetUrl.startsWith('browser://search')) {
          const q = new URLSearchParams(targetUrl.split('?')[1] || '').get('q') || '';
          setIsSearching(true);
          try {
            const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
            const data = (await res.json()) as { results?: SearchResultItem[] };
            setSearchResults(data.results || []);
          } catch {
            setSearchResults([]);
          } finally {
            setIsSearching(false);
          }
        }
        return;
      }

      // External URL load
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== tabId) return t;
          const nextStack = pushHistory
            ? [...t.historyStack.slice(0, t.historyIndex + 1), targetUrl]
            : t.historyStack;
          const nextIdx = pushHistory ? nextStack.length - 1 : t.historyIndex;
          return {
            ...t,
            url: targetUrl,
            title: (() => {
              try {
                return new URL(targetUrl).hostname;
              } catch {
                return targetUrl;
              }
            })(),
            historyStack: nextStack,
            historyIndex: nextIdx,
            isLoading: true,
            error: null,
          };
        })
      );

      try {
        const res = await fetch(`/api/browse?url=${encodeURIComponent(targetUrl)}`);
        const data = (await res.json()) as ProxiedPagePayload & { error?: string };
        if (!res.ok || data.error) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        setTabs((prev) =>
          prev.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  url: data.finalUrl || targetUrl,
                  title: data.title || targetUrl,
                  isLoading: false,
                  pageData: data,
                  error: null,
                  fairnessReport: data.fairness,
                }
              : t
          )
        );

        if (!isIncognito) {
          setHistory((prev) => [
            {
              id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              url: data.finalUrl || targetUrl,
              title: data.title || targetUrl,
              visitedAt: Date.now(),
            },
            ...prev.slice(0, 199),
          ]);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network connection failed';
        setTabs((prev) =>
          prev.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  isLoading: false,
                  pageData: null,
                  error: msg,
                }
              : t
          )
        );
      }
    },
    [tabs]
  );

  const navigateActiveTab = useCallback(
    (rawInput: string) => {
      if (!activeTab) return;
      const searchBase = SEARCH_ENGINE_URLS[settings.searchEngine];
      const nav = processNavigationInput(rawInput, searchBase);
      if (!nav.ok) {
        showToast(nav.reason || 'Navigation blocked');
        return;
      }
      loadTabUrl(activeTab.id, nav.normalizedUrl, true);
    },
    [activeTab, loadTabUrl, settings.searchEngine, showToast]
  );

  const handleBack = useCallback(() => {
    if (!activeTab || activeTab.historyIndex <= 0) return;
    const prevIdx = activeTab.historyIndex - 1;
    const target = activeTab.historyStack[prevIdx];
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? { ...t, historyIndex: prevIdx } : t))
    );
    loadTabUrl(activeTab.id, target, false);
  }, [activeTab, loadTabUrl]);

  const handleForward = useCallback(() => {
    if (!activeTab || activeTab.historyIndex >= activeTab.historyStack.length - 1) return;
    const nextIdx = activeTab.historyIndex + 1;
    const target = activeTab.historyStack[nextIdx];
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? { ...t, historyIndex: nextIdx } : t))
    );
    loadTabUrl(activeTab.id, target, false);
  }, [activeTab, loadTabUrl]);

  const handleReload = useCallback(() => {
    if (!activeTab) return;
    loadTabUrl(activeTab.id, activeTab.url, false);
  }, [activeTab, loadTabUrl]);

  const openNewTab = useCallback(
    (url = 'browser://newtab', incognito = activeTab?.isIncognito ?? false) => {
      const next = createTab(url, incognito);
      setTabs((prev) => [...prev, next]);
      setActiveTabId(next.id);
      if (url !== 'browser://newtab') {
        setTimeout(() => loadTabUrl(next.id, url, false), 0);
      }
      return next.id;
    },
    [activeTab?.isIncognito, loadTabUrl]
  );

  const closeTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length <= 1) {
          const replacement = createTab('browser://newtab', false);
          setActiveTabId(replacement.id);
          return [replacement];
        }
        const idx = prev.findIndex((t) => t.id === tabId);
        const filtered = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          const nextActive = filtered[Math.min(idx, filtered.length - 1)];
          if (nextActive) setActiveTabId(nextActive.id);
        }
        return filtered;
      });
    },
    [activeTabId]
  );

  const isBookmarked = useMemo(
    () => Boolean(activeTab && bookmarks.some((b) => b.url === activeTab.url)),
    [activeTab, bookmarks]
  );

  const toggleBookmark = useCallback(() => {
    if (!activeTab) return;
    if (isBookmarked) {
      setBookmarks((prev) => prev.filter((b) => b.url !== activeTab.url));
      showToast('Bookmark removed');
    } else {
      setBookmarks((prev) => [
        {
          id: `bm_${Date.now()}`,
          url: activeTab.url,
          title: activeTab.title || activeTab.url,
          createdAt: Date.now(),
        },
        ...prev,
      ]);
      showToast('Bookmark added');
    }
  }, [activeTab, isBookmarked, showToast]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  // Find in page logic
  useEffect(() => {
    if (!isFindOpen || !findQuery.trim()) {
      setFindMatches(0);
      setFindActiveIndex(0);
      return;
    }
    const container = readerContainerRef.current;
    if (!container) return;
    const text = container.innerText || '';
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = text.match(new RegExp(escaped, 'gi'));
    setFindMatches(matches ? matches.length : 0);
    setFindActiveIndex(matches && matches.length > 0 ? 1 : 0);
  }, [findQuery, isFindOpen, activeTab?.url, activeTab?.pageData]);

  const handleMenuAction = useCallback(
    (action: MenuActionId) => {
      switch (action) {
        case 'new-tab':
          openNewTab('browser://newtab', activeTab?.isIncognito ?? false);
          break;
        case 'new-window': {
          const fresh = createTab('browser://newtab', false);
          setTabs([fresh]);
          setActiveTabId(fresh.id);
          showToast('Started fresh browser window');
          break;
        }
        case 'new-incognito': {
          const inc = createTab('browser://newtab', true);
          setTabs((prev) => [...prev, inc]);
          setActiveTabId(inc.id);
          showToast('Incognito mode enabled');
          break;
        }
        case 'history':
          openNewTab('browser://history');
          break;
        case 'downloads':
          openNewTab('browser://downloads');
          break;
        case 'bookmarks':
          openNewTab('browser://bookmarks');
          break;
        case 'google-drive':
          openNewTab('browser://drive');
          break;
        case 'passwords':
          openNewTab('browser://passwords');
          break;
        case 'zoom-in':
          setZoom((z) => Math.min(200, z + 10));
          break;
        case 'zoom-out':
          setZoom((z) => Math.max(50, z - 10));
          break;
        case 'zoom-reset':
          setZoom(100);
          break;
        case 'fullscreen':
          toggleFullscreen();
          break;
        case 'print':
          window.print();
          break;
        case 'find':
          setIsFindOpen(true);
          setTimeout(() => findInputRef.current?.focus(), 20);
          break;
        case 'fairplay':
          setIsFairPlayOpen(true);
          break;
        case 'copy-link':
          if (activeTab?.url) {
            navigator.clipboard?.writeText(activeTab.url).catch(() => {});
            showToast('URL copied to clipboard');
          }
          break;
        case 'save-snapshot': {
          const html =
            activeTab?.pageData?.html ||
            `<html><head><title>${activeTab?.title || 'Snapshot'}</title></head><body><h1>${activeTab?.title}</h1><p>${activeTab?.url}</p></body></html>`;
          addDownloadAndTrigger(
            `${(activeTab?.title || 'page').replace(/[^a-z0-9]/gi, '_').slice(0, 32)}.html`,
            'text/html',
            html
          );
          break;
        }
        case 'share-link':
          if (navigator.share && activeTab) {
            navigator.share({ title: activeTab.title, url: activeTab.url }).catch(() => {});
          } else if (activeTab?.url) {
            navigator.clipboard?.writeText(activeTab.url).catch(() => {});
            showToast('Link copied for sharing');
          }
          break;
        case 'devtools':
          setIsDevToolsOpen((v) => !v);
          break;
        case 'clear-data':
          setHistory([]);
          showToast('Browsing history cleared');
          break;
        case 'settings':
          openNewTab('browser://settings');
          break;
        case 'help':
          openNewTab('browser://help');
          break;
        case 'exit':
          setIsExited(true);
          break;
      }
    },
    [activeTab, addDownloadAndTrigger, openNewTab, showToast, toggleFullscreen]
  );

  // Global keyboard shortcuts matching Chrome / Edge
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleMenuAction('new-tab');
      } else if (mod && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        if (activeTab) closeTab(activeTab.id);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleMenuAction('new-incognito');
      } else if (mod && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        handleMenuAction('history');
      } else if (mod && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        handleMenuAction('downloads');
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleMenuAction('bookmarks');
      } else if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleMenuAction('find');
      } else if (mod && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        omniboxRef.current?.focus();
        omniboxRef.current?.select();
      } else if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        handleMenuAction('zoom-in');
      } else if (mod && e.key === '-') {
        e.preventDefault();
        handleMenuAction('zoom-out');
      } else if (mod && e.key === '0') {
        e.preventDefault();
        handleMenuAction('zoom-reset');
      } else if (e.key === 'F12') {
        e.preventDefault();
        handleMenuAction('devtools');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, closeTab, handleMenuAction]);

  // Intercept link clicks inside proxied reader HTML
  const handleReaderClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement).closest('a');
    if (!target) return;
    const href = target.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('blocked:')) return;
    e.preventDefault();
    navigateActiveTab(href);
  };

  if (isExited) {
    return (
      <div className="h-full flex items-center justify-center bg-slate-100 dark:bg-zinc-950 text-slate-900 dark:text-white p-6">
        <div className="max-w-sm w-full p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-4">
          <h1 className="text-lg font-bold">LaxZen Browser Closed</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All active window sessions have been closed cleanly.
          </p>
          <button
            type="button"
            onClick={() => {
              const fresh = createTab('browser://newtab', false);
              setTabs([fresh]);
              setActiveTabId(fresh.id);
              setIsExited(false);
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            Reopen Browser Window
          </button>
        </div>
      </div>
    );
  }

  const canGoBack = Boolean(activeTab && activeTab.historyIndex > 0);
  const canGoForward = Boolean(
    activeTab && activeTab.historyIndex < activeTab.historyStack.length - 1
  );

  const activeFairness = activeTab?.fairnessReport ?? activeTab?.pageData?.fairness ?? null;
  const isExternalUrl = Boolean(activeTab && !activeTab.url.startsWith('browser://'));
  const showReader =
    activeTab?.pageData &&
    (readerOverride[activeTab.id] ?? activeTab.pageData.viewMode === 'reader');

  const fairnessIndicatorColor =
    activeFairness?.verdict === 'rigged-risk'
      ? 'text-rose-600 dark:text-rose-400'
      : activeFairness?.verdict === 'caution'
        ? 'text-amber-600 dark:text-amber-400'
        : activeFairness?.verdict === 'fair'
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-slate-500 dark:text-slate-400';

  const OmniboxForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        navigateActiveTab(omniboxValue);
        omniboxRef.current?.blur();
      }}
      className="flex-1 min-w-0 relative flex items-center"
    >
      <div className="w-full flex items-center h-9 md:h-8 rounded-full bg-slate-100 dark:bg-zinc-800/90 border border-transparent focus-within:border-blue-500 focus-within:bg-white dark:focus-within:bg-zinc-950 px-2.5 gap-2 transition-colors">
        <button
          type="button"
          onClick={() => setIsFairPlayOpen(true)}
          title="Site security & FairPlay odds check"
          className="p-1 rounded-full hover:bg-slate-200/70 dark:hover:bg-zinc-700 shrink-0"
        >
          {activeTab?.isIncognito ? (
            <EyeOff className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
          ) : activeFairness?.verdict === 'rigged-risk' ? (
            <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          ) : activeFairness?.verdict === 'caution' ? (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          ) : activeFairness?.verdict === 'fair' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          )}
        </button>

        <input
          ref={omniboxRef}
          type="text"
          value={omniboxValue}
          onChange={(e) => setOmniboxValue(e.target.value)}
          placeholder="Search or enter web address"
          aria-label="Address bar"
          className="flex-1 min-w-0 bg-transparent text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none truncate"
        />

        {zoom !== 100 && (
          <button
            type="button"
            onClick={() => setZoom(100)}
            title="Click to reset zoom"
            className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-slate-200 shrink-0"
          >
            {zoom}%
          </button>
        )}

        <button
          type="button"
          onClick={toggleBookmark}
          aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark this tab'}
          className="p-1 rounded-full hover:bg-slate-200/70 dark:hover:bg-zinc-700 shrink-0"
        >
          <Star
            className={`w-3.5 h-3.5 ${
              isBookmarked
                ? 'fill-blue-600 text-blue-600 dark:fill-blue-400 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          />
        </button>
      </div>
    </form>
  );

  // Outer shell frame class: simulates mobile frame cleanly when explicitly switched on desktop, or fills 100% viewport natively
  const isSimulatedMobileFrame =
    settings.platformShell !== 'auto' &&
    (settings.platformShell === 'android' || settings.platformShell === 'ios') &&
    viewportWidth >= 768;

  return (
    <div
      className={`h-full w-full flex flex-col ${
        isSimulatedMobileFrame
          ? 'bg-slate-200 dark:bg-zinc-950 items-center justify-center p-4'
          : 'bg-white dark:bg-zinc-950'
      }`}
    >
      <div
        className={
          isSimulatedMobileFrame
            ? 'w-[412px] h-[820px] max-h-full rounded-[28px] border border-slate-300 dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col bg-white dark:bg-zinc-950 relative'
            : 'w-full h-full flex flex-col bg-white dark:bg-zinc-950 relative'
        }
      >
        {/* WINDOWS DESKTOP CHROME (Tab Strip + Navigation Toolbar) */}
        {resolvedPlatform === 'windows' && (
          <header className="no-print bg-slate-200/80 dark:bg-zinc-900 border-b border-slate-300/80 dark:border-zinc-800 select-none shrink-0 relative z-30">
            {/* Tab Strip */}
            <div className="flex items-end gap-1 px-2 pt-1.5 overflow-x-auto">
              {tabs.map((tab) => {
                const isActive = tab.id === activeTab?.id;
                return (
                  <div
                    key={tab.id}
                    onClick={() => setActiveTabId(tab.id)}
                    role="tab"
                    aria-selected={isActive}
                    className={`group flex items-center gap-2 h-8 px-3 rounded-t-lg max-w-[220px] min-w-[110px] cursor-pointer text-xs transition-colors shrink-0 ${
                      isActive
                        ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white font-medium'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-300/50 dark:hover:bg-zinc-800/70'
                    }`}
                  >
                    {tab.isIncognito && <EyeOff className="w-3.5 h-3.5 shrink-0 text-slate-500" />}
                    <span className="truncate flex-1">{tab.title}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                      aria-label={`Close ${tab.title}`}
                      className="w-4 h-4 rounded-full flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-slate-200 dark:hover:bg-zinc-700 shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => openNewTab('browser://newtab')}
                aria-label="New tab"
                className="w-7 h-7 mb-0.5 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-300/60 dark:hover:bg-zinc-800 shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Navigation Bar */}
            <div className="bg-white dark:bg-zinc-950 px-2.5 py-1.5 flex items-center gap-1.5 relative">
              <button
                type="button"
                onClick={handleBack}
                disabled={!canGoBack}
                aria-label="Back"
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleForward}
                disabled={!canGoForward}
                aria-label="Forward"
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleReload}
                aria-label="Reload"
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <RotateCw className={`w-4 h-4 ${activeTab?.isLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => navigateActiveTab(settings.homePage)}
                aria-label="Home"
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <Home className="w-4 h-4" />
              </button>

              {OmniboxForm}

              <button
                type="button"
                onClick={() => openNewTab('browser://drive')}
                aria-label="Google Drive"
                title={googleToken ? `Google Drive (${googleUser?.email || 'Connected'})` : 'Google Drive'}
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800 shrink-0 ${
                  googleToken
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <HardDrive className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsFairPlayOpen((v) => !v)}
                aria-label="FairPlay Odds Guard"
                title="FairPlay Odds Guard"
                className={`w-8 h-8 rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800 shrink-0 ${fairnessIndicatorColor}`}
              >
                <Scale className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsMenuOpen((v) => !v)}
                aria-label="Customize and control browser"
                aria-expanded={isMenuOpen}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-800 shrink-0"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              <ThreeDotsMenu
                isOpen={isMenuOpen}
                onClose={() => setIsMenuOpen(false)}
                zoom={zoom}
                isFullscreen={isFullscreen}
                platform={resolvedPlatform}
                platformSetting={settings.platformShell}
                onChangePlatformSetting={(p: PlatformShell) =>
                  setSettings((prev) => ({ ...prev, platformShell: p }))
                }
                onAction={handleMenuAction}
              />
            </div>

            {/* Bookmarks Bar */}
            {settings.showBookmarksBar && bookmarks.length > 0 && (
              <div className="bg-white dark:bg-zinc-950 border-t border-slate-100 dark:border-zinc-900 px-3 py-1 flex items-center gap-1 overflow-x-auto">
                {bookmarks.slice(0, 8).map((bm) => (
                  <button
                    key={bm.id}
                    type="button"
                    onClick={() => navigateActiveTab(bm.url)}
                    className="px-2.5 py-1 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Bookmark className="w-3 h-3 text-slate-400" />
                    <span className="max-w-[140px] truncate">{bm.title}</span>
                  </button>
                ))}
              </div>
            )}
          </header>
        )}

        {/* ANDROID CHROME TOP BAR */}
        {resolvedPlatform === 'android' && (
          <header className="no-print bg-white dark:bg-zinc-950 border-b border-slate-200 dark:border-zinc-800 px-2 py-2 flex items-center gap-1.5 relative z-30 shrink-0">
            <button
              type="button"
              onClick={() => navigateActiveTab('browser://newtab')}
              aria-label="Home"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-800 shrink-0"
            >
              <Home className="w-4 h-4" />
            </button>

            {OmniboxForm}

            <button
              type="button"
              onClick={() => setIsFairPlayOpen(true)}
              aria-label="FairPlay Guard"
              className={`min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800 shrink-0 ${fairnessIndicatorColor}`}
            >
              <Scale className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsTabGridOpen((v) => !v)}
              aria-label="Switch tabs"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
            >
              <span className="w-6 h-6 rounded-md border-2 border-slate-700 dark:border-slate-300 text-[11px] font-bold flex items-center justify-center tabular-nums">
                {tabs.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsMenuOpen((v) => !v)}
              aria-label="More options"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-800 shrink-0"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            <ThreeDotsMenu
              isOpen={isMenuOpen}
              onClose={() => setIsMenuOpen(false)}
              zoom={zoom}
              isFullscreen={isFullscreen}
              platform={resolvedPlatform}
              platformSetting={settings.platformShell}
              onChangePlatformSetting={(p: PlatformShell) =>
                setSettings((prev) => ({ ...prev, platformShell: p }))
              }
              onAction={handleMenuAction}
            />
          </header>
        )}

        {/* iOS COMPACT TOP HEADER */}
        {resolvedPlatform === 'ios' && (
          <header className="no-print bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-slate-200 dark:border-zinc-800 px-3 py-2 flex items-center gap-2 z-30 shrink-0">
            {OmniboxForm}
            <button
              type="button"
              onClick={handleReload}
              aria-label="Reload"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300"
            >
              <RotateCw className={`w-4 h-4 ${activeTab?.isLoading ? 'animate-spin' : ''}`} />
            </button>
          </header>
        )}

        {/* FIND IN PAGE BAR */}
        {isFindOpen && (
          <div className="no-print bg-slate-100 dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 px-4 py-1.5 flex items-center justify-end gap-2 z-20 shrink-0">
            <div className="flex items-center gap-2 bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 rounded-lg px-2.5 py-1">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                ref={findInputRef}
                type="text"
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                placeholder="Find in page..."
                className="text-xs bg-transparent focus:outline-none w-44 text-slate-900 dark:text-white"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {findActiveIndex}/{findMatches}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setFindActiveIndex((i) => (findMatches > 0 ? (i <= 1 ? findMatches : i - 1) : 0))
              }
              aria-label="Previous match"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-zinc-800"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setFindActiveIndex((i) => (findMatches > 0 ? (i >= findMatches ? 1 : i + 1) : 0))
              }
              aria-label="Next match"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-zinc-800"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsFindOpen(false)}
              aria-label="Close find bar"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* MOBILE TAB GRID OVERLAY (Android & iOS) */}
        {isTabGridOpen && (
          <div className="absolute inset-0 z-40 bg-slate-100 dark:bg-zinc-950 flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Open Tabs ({tabs.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    openNewTab('browser://newtab');
                    setIsTabGridOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Tab</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTabGridOpen(false)}
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 gap-3 content-start">
              {tabs.map((tab) => (
                <div
                  key={tab.id}
                  onClick={() => {
                    setActiveTabId(tab.id);
                    setIsTabGridOpen(false);
                  }}
                  className={`p-3 rounded-xl border cursor-pointer space-y-2 ${
                    tab.id === activeTab?.id
                      ? 'border-blue-600 bg-white dark:bg-zinc-900'
                      : 'border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{tab.title}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-zinc-800"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">{tab.url}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MAIN BROWSER VIEWPORT */}
        <main className="flex-1 overflow-auto relative bg-white dark:bg-zinc-950">
          {activeTab?.isLoading ? (
            <div className="h-full flex flex-col items-center justify-center p-8 space-y-3 text-slate-500">
              <RotateCw className="w-6 h-6 animate-spin text-blue-600" />
              <div className="text-xs font-medium">Loading {activeTab.url}...</div>
            </div>
          ) : activeTab?.error ? (
            <div className="h-full flex items-center justify-center p-6">
              <div className="max-w-md w-full p-6 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 space-y-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  This site could not be loaded inside the viewport
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeTab.error}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReload}
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateActiveTab('browser://newtab')}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium"
                  >
                    Return to New Tab
                  </button>
                </div>
              </div>
            </div>
          ) : !isExternalUrl && activeTab ? (
            <div
              style={{ zoom: zoom / 100 }}
              ref={readerContainerRef}
              className="min-h-full"
            >
              <BuiltInPages
                url={activeTab.url}
                onNavigate={navigateActiveTab}
                bookmarks={bookmarks}
                onRemoveBookmark={(id) =>
                  setBookmarks((prev) => prev.filter((b) => b.id !== id))
                }
                history={history}
                onClearHistory={() => {
                  setHistory([]);
                  showToast('History cleared');
                }}
                downloads={downloads}
                onTriggerDownload={triggerBrowserFileDownload}
                onClearDownloads={() => setDownloads([])}
                credentials={credentials}
                onAddCredential={(origin, username) =>
                  setCredentials((prev) => [
                    {
                      id: `cred_${Date.now()}`,
                      origin,
                      username,
                      passwordMasked: '••••••••••••',
                      updatedAt: Date.now(),
                    },
                    ...prev,
                  ])
                }
                onRemoveCredential={(id) =>
                  setCredentials((prev) => prev.filter((c) => c.id !== id))
                }
                settings={settings}
                onUpdateSettings={(patch) =>
                  setSettings((prev) => ({ ...prev, ...patch }))
                }
                searchResults={searchResults}
                isSearching={isSearching}
                casinoRounds={casinoRounds}
                onRecordCasinoRound={(round) =>
                  setCasinoRounds((prev) => [round, ...prev.slice(0, 199)])
                }
                onOpenFairPlay={(prefill) => {
                  if (prefill) setFairPlayPrefill(prefill);
                  setIsFairPlayOpen(true);
                }}
                driveAuth={{
                  isCheckingAuth,
                  needsAuth,
                  user: googleUser,
                  accessToken: googleToken,
                  isSigningIn,
                  authNotice,
                  onSignIn: handleGoogleSignIn,
                  onSignOut: handleGoogleSignOut,
                  onAuthExpired: handleGoogleAuthExpired,
                }}
                onNotify={showToast}
              />
            </div>
          ) : activeTab?.pageData ? (
            <div className="h-full flex flex-col">
              {/* Subtle External Page Control Bar (Reader vs Live Frame + FairPlay Notice if Gaming) */}
              <div className="no-print px-4 py-2 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                    {activeTab.pageData.title}
                  </span>
                  {activeFairness?.isCasinoOrGaming && (
                    <button
                      type="button"
                      onClick={() => setIsFairPlayOpen(true)}
                      className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      <span>
                        FairPlay Audit:{' '}
                        {activeFairness.detectedRtpPercent
                          ? `${activeFairness.detectedRtpPercent}% RTP`
                          : activeFairness.verdict}
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setReaderOverride((prev) => ({
                        ...prev,
                        [activeTab.id]: !showReader,
                      }))
                    }
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-zinc-700 hover:bg-white dark:hover:bg-zinc-800 text-slate-700 dark:text-slate-200"
                  >
                    {showReader ? 'Switch to Live Frame' : 'Switch to Reader View'}
                  </button>
                  <a
                    href={activeTab.pageData.finalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-zinc-700 hover:bg-white dark:hover:bg-zinc-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                  >
                    <span>External Tab</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {showReader ? (
                <div
                  ref={readerContainerRef}
                  onClick={handleReaderClick}
                  style={{ zoom: zoom / 100 }}
                  className="flex-1 overflow-auto p-6 md:p-10 bg-white dark:bg-zinc-950 text-slate-900 dark:text-slate-100"
                >
                  <article className="max-w-3xl mx-auto space-y-4">
                    <h1 className="text-2xl font-bold">{activeTab.pageData.title}</h1>
                    {activeTab.pageData.description && (
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {activeTab.pageData.description}
                      </p>
                    )}
                    <div
                      className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed space-y-3 [&_a]:text-blue-600 [&_a]:underline [&_img]:max-w-full [&_img]:rounded-lg [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-semibold"
                      dangerouslySetInnerHTML={{ __html: activeTab.pageData.html }}
                    />
                  </article>
                </div>
              ) : (
                <iframe
                  src={activeTab.pageData.finalUrl}
                  title={activeTab.pageData.title}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                  referrerPolicy="no-referrer"
                  className="flex-1 w-full h-full border-0 bg-white"
                />
              )}
            </div>
          ) : null}
        </main>

        {/* DEVELOPER TOOLS DRAWER */}
        {activeTab && (
          <DevToolsDrawer
            isOpen={isDevToolsOpen}
            onClose={() => setIsDevToolsOpen(false)}
            tab={activeTab}
          />
        )}

        {/* iOS BOTTOM THUMB-ZONE TOOLBAR */}
        {resolvedPlatform === 'ios' && (
          <nav
            aria-label="iOS browser controls"
            className="no-print bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-t border-slate-200 dark:border-zinc-800 px-3 py-1.5 flex items-center justify-between shrink-0 z-30"
          >
            <button
              type="button"
              onClick={handleBack}
              disabled={!canGoBack}
              aria-label="Back"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-30"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleForward}
              disabled={!canGoForward}
              aria-label="Forward"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-30"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setIsFairPlayOpen(true)}
              aria-label="FairPlay Odds Guard"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center ${fairnessIndicatorColor}`}
            >
              <Scale className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setIsTabGridOpen((v) => !v)}
              aria-label="Open tabs"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center"
            >
              <span className="w-6 h-6 rounded-md border-2 border-slate-700 dark:border-slate-300 text-[11px] font-bold flex items-center justify-center tabular-nums">
                {tabs.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIsMenuOpen((v) => !v)}
              aria-label="Browser menu"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-700 dark:text-slate-200"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            <ThreeDotsMenu
              isOpen={isMenuOpen}
              onClose={() => setIsMenuOpen(false)}
              zoom={zoom}
              isFullscreen={isFullscreen}
              platform={resolvedPlatform}
              platformSetting={settings.platformShell}
              onChangePlatformSetting={(p: PlatformShell) =>
                setSettings((prev) => ({ ...prev, platformShell: p }))
              }
              onAction={handleMenuAction}
            />
          </nav>
        )}

        {/* FAIRPLAY ODDS GUARD DRAWER */}
        <FairPlayPanel
          isOpen={isFairPlayOpen}
          onClose={() => setIsFairPlayOpen(false)}
          activeUrl={activeTab?.url || 'browser://newtab'}
          pageReport={activeFairness}
          rounds={casinoRounds}
          onClearRounds={() => {
            setCasinoRounds([]);
            showToast('FairPlay session log reset');
          }}
          onExportReport={addDownloadAndTrigger}
          isDriveConnected={Boolean(googleToken && !needsAuth)}
          onSaveToDrive={async (filename, mimeType, content) => {
            if (!googleToken || needsAuth) {
              setIsFairPlayOpen(false);
              openNewTab('browser://drive');
              return;
            }
            const form = new FormData();
            form.append(
              'metadata',
              new Blob([JSON.stringify({ name: filename, mimeType })], {
                type: 'application/json',
              })
            );
            form.append('file', new Blob([content], { type: mimeType }));
            const res = await fetch(
              'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',
              {
                method: 'POST',
                headers: { Authorization: `Bearer ${googleToken}` },
                body: form,
              }
            );
            if (res.status === 401) {
              handleGoogleAuthExpired();
              setIsFairPlayOpen(false);
              openNewTab('browser://drive');
              return;
            }
            if (res.ok) {
              showToast(`Saved "${filename}" to Google Drive`);
            } else {
              showToast('Could not save report to Google Drive');
            }
          }}
          prefillSeed={fairPlayPrefill}
        />

        {/* TRANSIENT ACTION TOAST */}
        {toastMessage && (
          <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg pointer-events-none">
            {toastMessage}
          </div>
        )}
      </div>
    </div>
  );
}
