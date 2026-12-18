import React, { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Dice5,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  History,
  KeyRound,
  Monitor,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { GoogleDriveWorkspace } from './GoogleDriveWorkspace';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  auditSessionStatistics,
  generateCryptographicClientSeed,
  hmacSha256Hex,
  sha256Hex,
} from '../fairness/fairPlayEngine';
import {
  BookmarkEntry,
  BrowserSettings,
  CasinoRoundLog,
  DownloadEntry,
  HistoryEntry,
  PlatformShell,
  SavedCredential,
  SearchEngineId,
  SearchResultItem,
  ThemeMode,
} from '../types/browser';

interface BuiltInPagesProps {
  url: string;
  onNavigate: (url: string) => void;
  bookmarks: BookmarkEntry[];
  onRemoveBookmark: (id: string) => void;
  history: HistoryEntry[];
  onClearHistory: () => void;
  downloads: DownloadEntry[];
  onTriggerDownload: (d: DownloadEntry) => void;
  onClearDownloads: () => void;
  credentials: SavedCredential[];
  onAddCredential: (origin: string, username: string) => void;
  onRemoveCredential: (id: string) => void;
  settings: BrowserSettings;
  onUpdateSettings: (patch: Partial<BrowserSettings>) => void;
  searchResults: SearchResultItem[];
  isSearching: boolean;
  casinoRounds: CasinoRoundLog[];
  onRecordCasinoRound: (round: CasinoRoundLog) => void;
  onOpenFairPlay: (prefill?: {
    serverSeed: string;
    serverSeedHash: string;
    clientSeed: string;
    nonce: number;
  }) => void;
  driveAuth: {
    isCheckingAuth: boolean;
    needsAuth: boolean;
    user: User | null;
    accessToken: string | null;
    isSigningIn: boolean;
    authNotice: string | null;
    onSignIn: () => void;
    onSignOut: () => void;
    onAuthExpired: () => void;
  };
  onNotify: (msg: string) => void;
}

const QUICK_DIALS = [
  {
    title: 'Google Drive',
    subtitle: 'Files & Cloud Storage',
    url: 'browser://drive',
    isDrive: true,
  },
  {
    title: 'FairPlay Casino Bench',
    subtitle: 'Equal-odds & RNG audit lab',
    url: 'browser://casino-lab',
    isCasino: true,
  },
  {
    title: 'Wikipedia',
    subtitle: 'Encyclopedia',
    url: 'https://en.wikipedia.org/wiki/Main_Page',
  },
  {
    title: 'Hacker News',
    subtitle: 'Tech & Security',
    url: 'https://news.ycombinator.com',
  },
  {
    title: 'MDN Web Docs',
    subtitle: 'Web Standards',
    url: 'https://developer.mozilla.org/en-US/',
  },
  {
    title: 'Sir Lax Chat',
    subtitle: 'Web App',
    url: 'https://https-chat-sir-lax-com.vercel.app/',
  },
];

export const BuiltInPages: React.FC<BuiltInPagesProps> = ({
  url,
  onNavigate,
  bookmarks,
  onRemoveBookmark,
  history,
  onClearHistory,
  downloads,
  onTriggerDownload,
  onClearDownloads,
  credentials,
  onAddCredential,
  onRemoveCredential,
  settings,
  onUpdateSettings,
  searchResults,
  isSearching,
  casinoRounds,
  onRecordCasinoRound,
  onOpenFairPlay,
  driveAuth,
  onNotify,
}) => {
  const [newTabQuery, setNewTabQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState('');
  const [newCredOrigin, setNewCredOrigin] = useState('');
  const [newCredUser, setNewCredUser] = useState('');
  const [revealedCredIds, setRevealedCredIds] = useState<Record<string, boolean>>({});

  // Casino Test Bench interactive state
  const [casinoMode, setCasinoMode] = useState<'fair' | 'rigged'>('fair');
  const [betAmount, setBetAmount] = useState(10);
  const [winChance, setWinChance] = useState(49); // 49% win chance for 2.00x payout => 98% RTP
  const [clientSeed, setClientSeed] = useState(() => generateCryptographicClientSeed(12));
  const [nonce, setNonce] = useState(1);
  const [lastRoll, setLastRoll] = useState<{
    roll: number;
    won: boolean;
    payout: number;
    serverSeed: string;
    serverSeedHash: string;
    clientSeed: string;
    nonce: number;
  } | null>(null);
  const [isRolling, setIsRolling] = useState(false);

  const route = url.split('?')[0].toLowerCase();

  // 1. NEW TAB PAGE
  if (route === 'browser://newtab') {
    const handleNewTabSearch = (e: React.FormEvent) => {
      e.preventDefault();
      if (newTabQuery.trim()) {
        onNavigate(newTabQuery.trim());
        setNewTabQuery('');
      }
    };

    return (
      <div className="min-h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 px-6 py-12 md:py-16">
        <div className="max-w-3xl mx-auto space-y-10">
          <div className="text-center space-y-2">
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
              LaxZen Browser
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Cross-platform browsing for Windows, Android, and iOS with FairPlay equal-odds auditing.
            </p>
          </div>

          <form onSubmit={handleNewTabSearch} className="relative">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={newTabQuery}
              onChange={(e) => setNewTabQuery(e.target.value)}
              placeholder="Search the web or enter a URL..."
              className="w-full h-12 pl-12 pr-28 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm text-slate-900 dark:text-white shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              Go
            </button>
          </form>

          {/* Quick Dials */}
          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Quick Access
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {QUICK_DIALS.map((item) => (
                <button
                  key={item.url}
                  type="button"
                  onClick={() => onNavigate(item.url)}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-blue-400 dark:hover:border-blue-600 text-left transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-zinc-800 flex items-center justify-center mb-2.5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                    {'isDrive' in item && item.isDrive ? (
                      <HardDrive className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    ) : 'isCasino' in item && item.isCasino ? (
                      <Scale className="w-4 h-4" />
                    ) : (
                      <Globe className="w-4 h-4" />
                    )}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {item.subtitle}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Platform Shell & Equal-Odds Quick Launcher */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Scale className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Casino FairPlay & Anti-Rig Guard</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Verify HMAC-SHA256 seed commitments, rotate unpredictable client seeds, and audit live RTP payout fairness so licensed gaming apps cannot skew player odds.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('browser://casino-lab')}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  Open Casino Test Bench
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFairPlay()}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-zinc-800"
                >
                  Open Auditor
                </button>
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Cross-Platform Shell Mode
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Switch chrome ergonomics between Windows desktop, Android mobile, and iOS bottom-bar navigation at any time.
              </p>
              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {(
                  [
                    { id: 'auto', label: 'Auto', Icon: Monitor },
                    { id: 'windows', label: 'Windows', Icon: Monitor },
                    { id: 'android', label: 'Android', Icon: Smartphone },
                    { id: 'ios', label: 'iOS', Icon: Tablet },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateSettings({ platformShell: id })}
                    className={`py-2 px-2 rounded-lg border text-xs font-medium flex flex-col items-center gap-1 transition-colors ${
                      settings.platformShell === id
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Google Drive Workspace Connect Card */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <HardDrive className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Google Drive</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {driveAuth.needsAuth || !driveAuth.accessToken
                  ? 'Connect your Google account to browse, upload, download, and manage Drive files directly inside LaxZen Browser.'
                  : `Signed in as ${driveAuth.user?.email || 'Google User'}.`}
              </p>
            </div>
            <div className="shrink-0">
              {driveAuth.needsAuth || !driveAuth.accessToken ? (
                <GoogleSignInButton
                  onClick={driveAuth.onSignIn}
                  disabled={driveAuth.isSigningIn}
                  label={driveAuth.isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('browser://drive')}
                  className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  Open Google Drive
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 1B. GOOGLE DRIVE WORKSPACE
  if (route === 'browser://drive') {
    return (
      <GoogleDriveWorkspace
        isCheckingAuth={driveAuth.isCheckingAuth}
        needsAuth={driveAuth.needsAuth}
        user={driveAuth.user}
        accessToken={driveAuth.accessToken}
        isSigningIn={driveAuth.isSigningIn}
        authNotice={driveAuth.authNotice}
        onSignIn={driveAuth.onSignIn}
        onSignOut={driveAuth.onSignOut}
        onAuthExpired={driveAuth.onAuthExpired}
        onNotify={onNotify}
      />
    );
  }

  // 2. CASINO FAIRNESS TEST BENCH
  if (route === 'browser://casino-lab') {
    const advertisedRtp = 98.0; // e.g., 49% win chance * 2.00x multiplier = 98% RTP
    const multiplier = Number((advertisedRtp / winChance).toFixed(4));
    const sessionAudit = auditSessionStatistics(casinoRounds);

    const runRounds = async (count: number) => {
      setIsRolling(true);
      try {
        let currentNonce = nonce;
        let latestResult: typeof lastRoll = null;

        for (let i = 0; i < count; i++) {
          const serverSeed = generateCryptographicClientSeed(24);
          const serverSeedHash = await sha256Hex(serverSeed);
          const hmac = await hmacSha256Hex(serverSeed, `${clientSeed}:${currentNonce}`);
          const intVal = parseInt(hmac.slice(0, 8), 16);
          let roll = (intVal % 10000) / 100;

          // If simulating an unfair/rigged operator, bias rolls upward past the win threshold
          if (casinoMode === 'rigged' && roll < winChance) {
            roll = Number(Math.min(99.99, winChance + 12 + (roll % 25)).toFixed(2));
          }

          const won = roll < winChance;
          const payout = won ? Number((betAmount * multiplier).toFixed(2)) : 0;

          const log: CasinoRoundLog = {
            id: `${Date.now()}_${currentNonce}_${i}`,
            timestamp: Date.now(),
            game: casinoMode === 'fair' ? 'Provably Fair Dice' : 'Adaptive House Dice',
            wager: betAmount,
            payout,
            expectedRtp: advertisedRtp,
            won,
            rollValue: roll,
            targetThreshold: winChance,
            serverSeedHash,
            clientSeed,
            nonce: currentNonce,
          };
          onRecordCasinoRound(log);

          latestResult = {
            roll,
            won,
            payout,
            serverSeed,
            serverSeedHash,
            clientSeed,
            nonce: currentNonce,
          };
          currentNonce += 1;
        }

        setNonce(currentNonce);
        if (latestResult) setLastRoll(latestResult);
      } finally {
        setIsRolling(false);
      }
    };

    return (
      <div className="min-h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 md:p-10">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-5">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                FairPlay Casino Verification Bench
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Test equal-chance provably fair RNG against simulated adaptive house bias. Disclosed RTP: 98.00% · House edge: 2.00%
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenFairPlay(
                  lastRoll
                    ? {
                        serverSeed: lastRoll.serverSeed,
                        serverSeedHash: lastRoll.serverSeedHash,
                        clientSeed: lastRoll.clientSeed,
                        nonce: lastRoll.nonce,
                      }
                    : undefined
                )
              }
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Scale className="w-4 h-4" />
              <span>Inspect in FairPlay Guard</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Controls */}
            <div className="lg:col-span-2 p-6 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm font-semibold">Operator Behavior Mode</div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-zinc-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCasinoMode('fair')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      casinoMode === 'fair'
                        ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Equal-Odds Provably Fair
                  </button>
                  <button
                    type="button"
                    onClick={() => setCasinoMode('rigged')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      casinoMode === 'rigged'
                        ? 'bg-white dark:bg-zinc-900 text-rose-700 dark:text-rose-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Simulated House Bias
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Wager Amount
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={betAmount}
                    onChange={(e) => setBetAmount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Roll Under Target (%)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={95}
                    value={winChance}
                    onChange={(e) =>
                      setWinChance(Math.min(95, Math.max(5, Number(e.target.value) || 49)))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Fair Payout Multiplier
                  </label>
                  <div className="px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-800">
                    {multiplier.toFixed(2)}x
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Your Cryptographic Client Seed
                  </label>
                  <button
                    type="button"
                    onClick={() => setClientSeed(generateCryptographicClientSeed(12))}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Rotate client seed</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={clientSeed}
                  onChange={(e) => setClientSeed(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isRolling}
                  onClick={() => runRounds(1)}
                  className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
                >
                  <Dice5 className="w-4 h-4" />
                  <span>Test 1 Roll</span>
                </button>
                <button
                  type="button"
                  disabled={isRolling}
                  onClick={() => runRounds(25)}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold disabled:opacity-50"
                >
                  Run 25-Round Audit Batch
                </button>
              </div>

              {lastRoll && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">
                      Last Roll:{' '}
                      <span className="font-mono tabular-nums">{lastRoll.roll.toFixed(2)}</span>{' '}
                      (Target &lt; {winChance})
                    </span>
                    <span
                      className={`font-semibold ${
                        lastRoll.won
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {lastRoll.won ? `Won +${lastRoll.payout.toFixed(2)}` : 'Loss'}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                    Commitment: {lastRoll.serverSeedHash}
                  </div>
                </div>
              )}
            </div>

            {/* Live FairPlay Guard Readout */}
            <div className="p-6 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-4">
              <div className="flex items-center gap-2">
                {sessionAudit.verdict === 'anomaly-detected' ? (
                  <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                ) : sessionAudit.verdict === 'variance-caution' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
                <h2 className="text-sm font-semibold">Live Statistical Guard</h2>
              </div>

              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {sessionAudit.verdictLabel}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {sessionAudit.summary}
              </p>

              <div className="border-t border-slate-200 dark:border-zinc-800 pt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Rounds Audited</span>
                  <span className="font-mono tabular-nums font-medium">{sessionAudit.totalRounds}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Observed RTP</span>
                  <span className="font-mono tabular-nums font-medium">
                    {sessionAudit.observedRtp.toFixed(2)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Z-Score</span>
                  <span className="font-mono tabular-nums font-medium">
                    {sessionAudit.zScore.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">p-value</span>
                  <span className="font-mono tabular-nums font-medium">
                    {sessionAudit.pValueApprox.toFixed(4)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. SEARCH RESULTS PAGE
  if (route === 'browser://search') {
    const queryParam = new URLSearchParams(url.split('?')[1] || '').get('q') || '';
    return (
      <div className="min-h-full bg-white dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 md:p-10">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="border-b border-slate-200 dark:border-zinc-800 pb-4">
            <h1 className="text-lg font-semibold">Search results for "{queryParam}"</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isSearching
                ? 'Searching live web sources...'
                : `${searchResults.length} results retrieved`}
            </p>
          </div>

          {isSearching ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="space-y-2 animate-pulse">
                  <div className="h-3 w-40 bg-slate-200 dark:bg-zinc-800 rounded" />
                  <div className="h-4 w-72 bg-slate-200 dark:bg-zinc-800 rounded" />
                  <div className="h-3 w-full bg-slate-100 dark:bg-zinc-900 rounded" />
                </div>
              ))}
            </div>
          ) : searchResults.length > 0 ? (
            <div className="space-y-6">
              {searchResults.map((res) => (
                <div key={res.url} className="space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {res.displayDomain}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(res.url)}
                    className="text-base font-medium text-blue-600 dark:text-blue-400 hover:underline text-left block"
                  >
                    {res.title}
                  </button>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {res.snippet}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-sm text-slate-500 dark:text-slate-400">
              No direct matches returned. Try entering a full web URL in the address bar or refining your query.
            </div>
          )}
        </div>
      </div>
    );
  }

  // 4. HISTORY PAGE
  if (route === 'browser://history') {
    const filtered = history.filter(
      (h) =>
        h.title.toLowerCase().includes(historyFilter.toLowerCase()) ||
        h.url.toLowerCase().includes(historyFilter.toLowerCase())
    );

    return (
      <div className="min-h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 md:p-10">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <History className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h1 className="text-xl font-bold">History</h1>
            </div>
            <button
              type="button"
              onClick={onClearHistory}
              disabled={history.length === 0}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear browsing history</span>
            </button>
          </div>

          <input
            type="text"
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value)}
            placeholder="Search history..."
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-slate-200 dark:divide-zinc-800">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No browsing history recorded yet.
              </div>
            ) : (
              filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.url)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-zinc-800/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{item.title || item.url}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                      {item.url}
                    </div>
                  </div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                    {new Date(item.visitedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // 5. DOWNLOADS PAGE
  if (route === 'browser://downloads') {
    return (
      <div className="min-h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 md:p-10">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Download className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h1 className="text-xl font-bold">Downloads</h1>
            </div>
            <button
              type="button"
              onClick={onClearDownloads}
              disabled={downloads.length === 0}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40"
            >
              Clear list
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-slate-200 dark:divide-zinc-800">
            {downloads.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Files you save (page snapshots, FairPlay audit reports, CSV logs) appear here.
              </div>
            ) : (
              downloads.map((d) => (
                <div key={d.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{d.filename}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {(d.sizeBytes / 1024).toFixed(1)} KB · {new Date(d.downloadedAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTriggerDownload(d)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-medium shrink-0"
                  >
                    Download again
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // 6. BOOKMARKS PAGE
  if (route === 'browser://bookmarks') {
    return (
      <div className="min-h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 md:p-10">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex items-center gap-2.5">
            <Bookmark className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h1 className="text-xl font-bold">Bookmarks</h1>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-slate-200 dark:divide-zinc-800">
            {bookmarks.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No bookmarks saved yet. Click the star icon in the address bar to bookmark any page.
              </div>
            ) : (
              bookmarks.map((b) => (
                <div key={b.id} className="px-4 py-3 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onNavigate(b.url)}
                    className="min-w-0 text-left flex-1 group"
                  >
                    <div className="text-sm font-medium group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                      {b.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
                      {b.url}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(b.id)}
                    aria-label="Remove bookmark"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // 7. PASSWORDS & AUTOFILL PAGE
  if (route === 'browser://passwords') {
    const handleCreateCred = (e: React.FormEvent) => {
      e.preventDefault();
      if (!newCredOrigin.trim() || !newCredUser.trim()) return;
      onAddCredential(newCredOrigin.trim(), newCredUser.trim());
      setNewCredOrigin('');
      setNewCredUser('');
    };

    return (
      <div className="min-h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 md:p-10">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h1 className="text-xl font-bold">Passwords and autofill</h1>
          </div>

          <form
            onSubmit={handleCreateCred}
            className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <input
              type="text"
              value={newCredOrigin}
              onChange={(e) => setNewCredOrigin(e.target.value)}
              placeholder="Site origin (e.g. example.com)"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs"
              required
            />
            <input
              type="text"
              value={newCredUser}
              onChange={(e) => setNewCredUser(e.target.value)}
              placeholder="Username or email"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs"
              required
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Entry</span>
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-slate-200 dark:divide-zinc-800">
            {credentials.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No saved credentials in local browser vault.
              </div>
            ) : (
              credentials.map((cred) => (
                <div key={cred.id} className="px-4 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{cred.origin}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {cred.username} · {revealedCredIds[cred.id] ? cred.passwordMasked : '••••••••••••'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedCredIds((prev) => ({ ...prev, [cred.id]: !prev[cred.id] }))
                      }
                      aria-label="Toggle password visibility"
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
                    >
                      {revealedCredIds[cred.id] ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveCredential(cred.id)}
                      aria-label="Delete credential"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // 8. SETTINGS PAGE
  if (route === 'browser://settings') {
    return (
      <div className="min-h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 md:p-10">
        <div className="max-w-2xl mx-auto space-y-6">
          <h1 className="text-xl font-bold">Settings</h1>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-slate-200 dark:divide-zinc-800">
            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">Appearance</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Switch browser chrome between Light, Dark, or System
                </div>
              </div>
              <select
                value={settings.theme}
                onChange={(e) => onUpdateSettings({ theme: e.target.value as ThemeMode })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs font-medium"
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </select>
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">Platform Layout Mode</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Adapt toolbar and menu ergonomics for Windows, Android, or iOS
                </div>
              </div>
              <select
                value={settings.platformShell}
                onChange={(e) =>
                  onUpdateSettings({ platformShell: e.target.value as PlatformShell })
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs font-medium"
              >
                <option value="auto">Auto-detect</option>
                <option value="windows">Windows Desktop</option>
                <option value="android">Android</option>
                <option value="ios">iOS</option>
              </select>
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">Search Engine</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Used when typing non-URL queries in the address bar
                </div>
              </div>
              <select
                value={settings.searchEngine}
                onChange={(e) =>
                  onUpdateSettings({ searchEngine: e.target.value as SearchEngineId })
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs font-medium"
              >
                <option value="duckduckgo">DuckDuckGo</option>
                <option value="google">Google</option>
                <option value="bing">Bing</option>
                <option value="brave">Brave Search</option>
              </select>
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">Show Bookmarks Bar</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Pin saved bookmarks directly beneath the address bar
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.showBookmarksBar}
                onChange={(e) => onUpdateSettings({ showBookmarksBar: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium">Automatic FairPlay Casino Auditing</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Automatically inspect wagering pages for RTP disclosures and odds transparency
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.fairPlayAutoScan}
                onChange={(e) => onUpdateSettings({ fairPlayAutoScan: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 9. HELP / ABOUT PAGE
  return (
    <div className="min-h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 md:p-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <h1 className="text-xl font-bold">About LaxZen Browser</h1>
        <div className="p-5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3 text-sm">
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            LaxZen Browser is built for cross-platform browsing across Windows, Android, and iOS, featuring standard keyboard shortcuts, Incognito sessions, and integrated FairPlay odds auditing for online gaming transparency.
          </p>
          <div className="pt-2 border-t border-slate-200 dark:border-zinc-800 grid grid-cols-2 gap-2 text-xs">
            <div className="text-slate-500">New Tab</div>
            <div className="font-mono">Ctrl+T</div>
            <div className="text-slate-500">Close Tab</div>
            <div className="font-mono">Ctrl+W</div>
            <div className="text-slate-500">New Incognito Window</div>
            <div className="font-mono">Ctrl+Shift+N</div>
            <div className="text-slate-500">Find in Page</div>
            <div className="font-mono">Ctrl+F</div>
            <div className="text-slate-500">History / Downloads</div>
            <div className="font-mono">Ctrl+H / Ctrl+J</div>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onNavigate('browser://casino-lab')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Launch FairPlay Casino Verification Bench</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
