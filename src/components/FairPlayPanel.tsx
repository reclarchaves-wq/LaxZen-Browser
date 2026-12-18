import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HardDrive,
  RefreshCw,
  Scale,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  auditSessionStatistics,
  generateCryptographicClientSeed,
  ProvablyFairVerificationResult,
  verifyProvablyFairRound,
} from '../fairness/fairPlayEngine';
import { CasinoRoundLog, PageFairnessReport } from '../types/browser';

interface FairPlayPanelProps {
  isOpen: boolean;
  onClose: () => void;
  activeUrl: string;
  pageReport: PageFairnessReport | null;
  rounds: CasinoRoundLog[];
  onClearRounds: () => void;
  onExportReport: (filename: string, mimeType: string, content: string) => void;
  onSaveToDrive?: (filename: string, mimeType: string, content: string) => Promise<void>;
  isDriveConnected?: boolean;
  prefillSeed?: {
    serverSeed: string;
    serverSeedHash: string;
    clientSeed: string;
    nonce: number;
  } | null;
  onUpdateClientSeed?: (newSeed: string) => void;
}

export const FairPlayPanel: React.FC<FairPlayPanelProps> = ({
  isOpen,
  onClose,
  activeUrl,
  pageReport,
  rounds,
  onClearRounds,
  onExportReport,
  onSaveToDrive,
  isDriveConnected = false,
  prefillSeed,
  onUpdateClientSeed,
}) => {
  const [activeTab, setActiveTab] = useState<'page' | 'crypto' | 'session'>('page');
  const [serverSeed, setServerSeed] = useState(
    '8f4e2a91c0b74d56e91a3f28c4b0e172a9d35f6012c8e4b7a3d9f012e8c4b7a1'
  );
  const [serverSeedHash, setServerSeedHash] = useState(
    '4c75c5b43c32e6e08b36d2d81e53c61fa74587343e19e25fb4b0030c577b932d'
  );
  const [clientSeed, setClientSeed] = useState('laxzen_player_seed_94a1');
  const [nonce, setNonce] = useState(1);
  const [verifyResult, setVerifyResult] = useState<ProvablyFairVerificationResult | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    if (prefillSeed) {
      setServerSeed(prefillSeed.serverSeed);
      setServerSeedHash(prefillSeed.serverSeedHash);
      setClientSeed(prefillSeed.clientSeed);
      setNonce(prefillSeed.nonce);
    }
  }, [prefillSeed]);

  if (!isOpen) return null;

  const sessionAudit = auditSessionStatistics(rounds);

  const handleRunVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifying(true);
    try {
      const res = await verifyProvablyFairRound({
        serverSeed,
        committedServerSeedHash: serverSeedHash,
        clientSeed,
        nonce,
      });
      setVerifyResult(res);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleRotateClientSeed = () => {
    const fresh = generateCryptographicClientSeed(16);
    setClientSeed(fresh);
    if (onUpdateClientSeed) onUpdateClientSeed(fresh);
  };

  const handleExportAuditJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      url: activeUrl,
      pageAudit: pageReport,
      sessionStatistics: sessionAudit,
      recentRounds: rounds.slice(0, 50),
    };
    const domain = (() => {
      try {
        return new URL(activeUrl).hostname.replace(/[^a-z0-9.-]/gi, '_');
      } catch {
        return 'browser_session';
      }
    })();
    onExportReport(
      `fairplay_audit_${domain}.json`,
      'application/json',
      JSON.stringify(payload, null, 2)
    );
  };

  const handleExportRoundsCsv = () => {
    const header = 'timestamp,game,wager,payout,expected_rtp,won,roll,target,nonce\n';
    const body = rounds
      .map(
        (r) =>
          `${new Date(r.timestamp).toISOString()},"${r.game}",${r.wager},${r.payout},${r.expectedRtp},${r.won},${r.rollValue ?? ''},${r.targetThreshold ?? ''},${r.nonce ?? ''}`
      )
      .join('\n');
    onExportReport('fairplay_session_rounds.csv', 'text/csv', header + body);
  };

  const renderVerdictIcon = (verdict: PageFairnessReport['verdict']) => {
    if (verdict === 'fair') return <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    if (verdict === 'caution') return <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />;
    if (verdict === 'rigged-risk') return <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />;
    return <Scale className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" />;
  };

  const verdictText: Record<PageFairnessReport['verdict'], string> = {
    neutral: 'Standard web page (no casino mechanics detected)',
    fair: 'Transparent odds & verifiable RNG signals present',
    caution: 'Incomplete odds disclosure — verify before wagering',
    'rigged-risk': 'Asymmetric odds or high-risk wagering mechanics flagged',
  };

  return (
    <div
      className="fixed inset-y-0 right-0 z-40 w-full sm:w-[440px] bg-white dark:bg-zinc-900 border-l border-slate-200 dark:border-zinc-800 shadow-2xl flex flex-col"
      role="dialog"
      aria-label="FairPlay Odds Guard"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <Scale className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              FairPlay Odds Guard
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Equal-chance player verification & RNG auditor
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close FairPlay panel"
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 dark:text-slate-400"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Navigation */}
      <div className="px-5 pt-3 pb-2 border-b border-slate-200 dark:border-zinc-800">
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-zinc-800 rounded-lg">
          {(
            [
              { id: 'page', label: 'Page Audit' },
              { id: 'crypto', label: 'Seed Proof' },
              { id: 'session', label: `Odds (${rounds.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {activeTab === 'page' && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/50 space-y-2">
              <div className="flex items-start gap-3">
                {renderVerdictIcon(pageReport?.verdict ?? 'neutral')}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {verdictText[pageReport?.verdict ?? 'neutral']}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                    {activeUrl}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-b border-slate-200 dark:border-zinc-800 divide-y divide-slate-200 dark:divide-zinc-800 text-sm">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Gaming / Casino Context</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  {pageReport?.isCasinoOrGaming ? 'Detected' : 'Not detected'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Disclosed RTP</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                  {pageReport?.detectedRtpPercent !== null && pageReport?.detectedRtpPercent !== undefined
                    ? `${pageReport.detectedRtpPercent.toFixed(2)}%`
                    : 'Not published'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Advertised House Edge</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                  {pageReport?.advertisedHouseEdge !== null && pageReport?.advertisedHouseEdge !== undefined
                    ? `${pageReport.advertisedHouseEdge.toFixed(2)}%`
                    : 'Unknown'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Wagering Rollover</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                  {pageReport?.rolloverRequirement || 'None detected'}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Provably Fair Seeds</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  {pageReport?.provablyFairDetected ? 'Present' : 'Not found'}
                </span>
              </div>
            </div>

            {pageReport && pageReport.findings.length > 0 ? (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Page Inspection Findings
                </h3>
                {pageReport.findings.map((finding) => (
                  <div
                    key={finding.id}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-zinc-800 space-y-1"
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                      {finding.severity === 'critical' && (
                        <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      {finding.severity === 'warning' && (
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                      {finding.severity === 'info' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                      <span>{finding.title}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {finding.detail}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                When visiting an online casino or wagering app, LaxZen scans disclosed RTP, house edge, rollover traps, and cryptographic seed commitments automatically.
              </p>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleExportAuditJson}
                className="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Export Fairness Audit Report (.json)</span>
              </button>
              {onSaveToDrive && (
                <button
                  type="button"
                  onClick={() => {
                    const payload = {
                      exportedAt: new Date().toISOString(),
                      url: activeUrl,
                      pageAudit: pageReport,
                      sessionStatistics: sessionAudit,
                      recentRounds: rounds.slice(0, 50),
                    };
                    const domain = (() => {
                      try {
                        return new URL(activeUrl).hostname.replace(/[^a-z0-9.-]/gi, '_');
                      } catch {
                        return 'browser_session';
                      }
                    })();
                    onSaveToDrive(
                      `fairplay_audit_${domain}.json`,
                      'application/json',
                      JSON.stringify(payload, null, 2)
                    );
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <HardDrive className="w-4 h-4" />
                  <span>
                    {isDriveConnected
                      ? 'Save Audit Report to Google Drive'
                      : 'Connect Google Drive to Save Report'}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'crypto' && (
          <form onSubmit={handleRunVerification} className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Verify that an operator committed to its server seed before your bet and did not alter the roll using standard HMAC-SHA256.
            </p>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                Committed Server Seed Hash (SHA-256)
              </label>
              <input
                type="text"
                value={serverSeedHash}
                onChange={(e) => setServerSeedHash(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                Revealed Server Seed
              </label>
              <input
                type="text"
                value={serverSeed}
                onChange={(e) => setServerSeed(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Player Client Seed
                </label>
                <button
                  type="button"
                  onClick={handleRotateClientSeed}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Generate fresh entropy</span>
                </button>
              </div>
              <input
                type="text"
                value={clientSeed}
                onChange={(e) => setClientSeed(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                Bet Nonce
              </label>
              <input
                type="number"
                min={0}
                value={nonce}
                onChange={(e) => setNonce(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={isVerifying}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
            >
              {isVerifying ? 'Computing HMAC-SHA256...' : 'Verify Commitment & Roll'}
            </button>

            {verifyResult && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-semibold">
                  {verifyResult.seedCommitmentValid ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-700 dark:text-emerald-300">
                        Seed commitment verified (No tampering)
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      <span className="text-rose-700 dark:text-rose-300">
                        Hash mismatch — Server seed altered after commitment
                      </span>
                    </>
                  )}
                </div>
                <div className="space-y-1 text-slate-600 dark:text-slate-300">
                  <div>
                    <span className="text-slate-400">Computed SHA-256: </span>
                    <span className="font-mono break-all">{verifyResult.computedServerSeedHash}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">HMAC-SHA256: </span>
                    <span className="font-mono break-all">{verifyResult.hmacHex}</span>
                  </div>
                  <div className="pt-1 flex items-center justify-between border-t border-slate-200 dark:border-zinc-800">
                    <span className="text-slate-500">Deterministic Roll (0–99.99)</span>
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                      {verifyResult.normalizedRoll0to100.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </form>
        )}

        {activeTab === 'session' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/50 space-y-2">
              <div className="flex items-center gap-2">
                {sessionAudit.verdict === 'anomaly-detected' ? (
                  <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                ) : sessionAudit.verdict === 'variance-caution' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {sessionAudit.verdictLabel}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {sessionAudit.summary}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800">
                <div className="text-slate-500 dark:text-slate-400">Observed RTP</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {sessionAudit.observedRtp.toFixed(2)}%
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800">
                <div className="text-slate-500 dark:text-slate-400">Advertised RTP</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {sessionAudit.advertisedRtp.toFixed(2)}%
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800">
                <div className="text-slate-500 dark:text-slate-400">Statistical Z-Score</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {sessionAudit.zScore.toFixed(2)}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800">
                <div className="text-slate-500 dark:text-slate-400">Win Rate</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {sessionAudit.winRatePercent.toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportRoundsCsv}
                disabled={rounds.length === 0}
                className="flex-1 py-2 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={onClearRounds}
                disabled={rounds.length === 0}
                className="py-2 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            {rounds.length > 0 && (
              <div className="border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-zinc-800/70 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Round</th>
                      <th className="text-right px-3 py-2 font-medium">Wager</th>
                      <th className="text-right px-3 py-2 font-medium">Payout</th>
                      <th className="text-right px-3 py-2 font-medium">Roll</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {rounds.slice(0, 20).map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                        <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                          {r.won ? 'Win' : 'Loss'} · {r.game}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {r.wager.toFixed(2)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono tabular-nums font-medium ${
                            r.won ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {r.payout.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {r.rollValue !== undefined ? r.rollValue.toFixed(2) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
