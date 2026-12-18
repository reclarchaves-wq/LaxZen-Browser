export type PlatformShell = 'auto' | 'windows' | 'android' | 'ios';
export type ResolvedPlatform = 'windows' | 'android' | 'ios';
export type ThemeMode = 'light' | 'dark' | 'system';
export type SearchEngineId = 'duckduckgo' | 'google' | 'bing' | 'brave';

export interface FairnessFinding {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'rtp' | 'dark-pattern' | 'wagering' | 'rng' | 'odds';
  title: string;
  detail: string;
}

export interface PageFairnessReport {
  url: string;
  scannedAt: number;
  isCasinoOrGaming: boolean;
  detectedRtpPercent: number | null;
  advertisedHouseEdge: number | null;
  rolloverRequirement: string | null;
  provablyFairDetected: boolean;
  verdict: 'neutral' | 'fair' | 'caution' | 'rigged-risk';
  findings: FairnessFinding[];
}

export interface NetworkHeaderEntry {
  name: string;
  value: string;
}

export interface ProxiedPagePayload {
  url: string;
  finalUrl: string;
  title: string;
  description: string;
  html: string;
  textPreview: string;
  statusCode: number;
  contentType: string;
  responseTimeMs: number;
  headers: NetworkHeaderEntry[];
  fairness: PageFairnessReport;
  viewMode: 'reader' | 'frame';
}

export interface BrowserTab {
  id: string;
  title: string;
  url: string;
  historyStack: string[];
  historyIndex: number;
  isLoading: boolean;
  isIncognito: boolean;
  isPinned: boolean;
  faviconLetter?: string;
  pageData?: ProxiedPagePayload | null;
  error?: string | null;
  fairnessReport?: PageFairnessReport | null;
}

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  visitedAt: number;
}

export interface BookmarkEntry {
  id: string;
  url: string;
  title: string;
  createdAt: number;
  folder?: string;
}

export interface DownloadEntry {
  id: string;
  filename: string;
  sourceUrl: string;
  sizeBytes: number;
  mimeType: string;
  downloadedAt: number;
  content: string;
}

export interface SavedCredential {
  id: string;
  origin: string;
  username: string;
  passwordMasked: string;
  updatedAt: number;
}

export interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
  displayDomain: string;
}

export interface CasinoRoundLog {
  id: string;
  timestamp: number;
  game: string;
  wager: number;
  payout: number;
  expectedRtp: number; // e.g. 98.0 for 98%
  won: boolean;
  rollValue?: number;
  targetThreshold?: number;
  serverSeedHash?: string;
  clientSeed?: string;
  nonce?: number;
}

export interface BrowserSettings {
  searchEngine: SearchEngineId;
  theme: ThemeMode;
  platformShell: PlatformShell;
  showBookmarksBar: boolean;
  homePage: string;
  defaultZoom: number;
  fairPlayAutoScan: boolean;
  fairPlayMinRtpAlert: number;
}
