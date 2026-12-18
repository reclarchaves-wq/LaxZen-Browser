import type { CasinoRoundLog, FairnessFinding, PageFairnessReport } from '../types/browser.ts';

/**
 * Converts a Uint8Array buffer to a lowercase hexadecimal string.
 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generates a high-entropy cryptographic Client Seed using WebCrypto CSPRNG
 * so online casino platforms cannot predict or bias player seed entropy.
 */
export function generateCryptographicClientSeed(byteLength = 16): string {
  const arr = new Uint8Array(byteLength);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

/**
 * Computes SHA-256 hex digest using WebCrypto SubtleCrypto.
 */
export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(hashBuffer));
}

/**
 * Computes HMAC-SHA256 hex digest using WebCrypto SubtleCrypto.
 */
export async function hmacSha256Hex(keyText: string, messageText: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(keyText),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(messageText));
  return bytesToHex(new Uint8Array(sig));
}

export interface ProvablyFairVerificationResult {
  seedCommitmentValid: boolean;
  computedServerSeedHash: string;
  hmacHex: string;
  normalizedRoll0to100: number;
  normalizedFloat: number;
}

/**
 * Verifies a standard Provably Fair casino round:
 * 1. Confirms SHA-256(serverSeed) === committedServerSeedHash
 * 2. Computes HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}`)
 * 3. Derives deterministic roll 0.00 - 99.99 from first 8 hex characters (32-bit uniform slice)
 */
export async function verifyProvablyFairRound(params: {
  serverSeed: string;
  committedServerSeedHash: string;
  clientSeed: string;
  nonce: number;
}): Promise<ProvablyFairVerificationResult> {
  const computedServerSeedHash = await sha256Hex(params.serverSeed.trim());
  const seedCommitmentValid =
    params.committedServerSeedHash.trim().toLowerCase() === computedServerSeedHash.toLowerCase();

  const message = `${params.clientSeed.trim()}:${params.nonce}`;
  const hmacHex = await hmacSha256Hex(params.serverSeed.trim(), message);

  // Standard 52-bit / 32-bit uniform modulo mapping
  const sliceHex = hmacHex.slice(0, 8);
  const intVal = parseInt(sliceHex, 16);
  const normalizedFloat = intVal / 0xffffffff;
  const normalizedRoll0to100 = Math.floor((intVal % 10000)) / 100;

  return {
    seedCommitmentValid,
    computedServerSeedHash,
    hmacHex,
    normalizedRoll0to100,
    normalizedFloat,
  };
}

export interface SessionStatisticalAudit {
  totalRounds: number;
  totalWagered: number;
  totalReturned: number;
  observedRtp: number;
  advertisedRtp: number;
  rtpDelta: number;
  winRatePercent: number;
  expectedWinRatePercent: number;
  zScore: number;
  pValueApprox: number;
  verdict: 'insufficient-data' | 'within-expected' | 'variance-caution' | 'anomaly-detected';
  verdictLabel: string;
  summary: string;
}

/**
 * Standard normal cumulative distribution approximation for two-tailed p-value.
 */
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804 * Math.exp((-z * z) / 2);
  const prob =
    d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - prob : prob;
}

/**
 * Performs statistical Z-score & RTP variance analysis on logged casino rounds
 * to detect whether a platform's live payout behavior diverges significantly
 * from its advertised legal RTP / equal-chance probability.
 */
export function auditSessionStatistics(rounds: CasinoRoundLog[]): SessionStatisticalAudit {
  const totalRounds = rounds.length;
  if (totalRounds === 0) {
    return {
      totalRounds: 0,
      totalWagered: 0,
      totalReturned: 0,
      observedRtp: 0,
      advertisedRtp: 98,
      rtpDelta: 0,
      winRatePercent: 0,
      expectedWinRatePercent: 49,
      zScore: 0,
      pValueApprox: 1,
      verdict: 'insufficient-data',
      verdictLabel: 'No rounds recorded',
      summary: 'Log or simulate rounds to audit live payout fairness against advertised odds.',
    };
  }

  let totalWagered = 0;
  let totalReturned = 0;
  let wins = 0;
  let rtpSum = 0;

  for (const r of rounds) {
    totalWagered += r.wager;
    totalReturned += r.payout;
    if (r.won) wins += 1;
    rtpSum += r.expectedRtp;
  }

  const advertisedRtp = rtpSum / totalRounds;
  const observedRtp = totalWagered > 0 ? (totalReturned / totalWagered) * 100 : 0;
  const rtpDelta = observedRtp - advertisedRtp;

  // Binomial Z-test on even-money / payout-adjusted expected win probability
  // For standard 2x payout at advertisedRtp%, expected p = (advertisedRtp / 100) / 2
  const expectedP = Math.min(0.95, Math.max(0.05, advertisedRtp / 200));
  const observedP = wins / totalRounds;
  const stdErr = Math.sqrt((expectedP * (1 - expectedP)) / totalRounds);
  const zScore = stdErr > 0 ? (observedP - expectedP) / stdErr : 0;
  const pValueApprox = Math.min(1, Math.max(0.0001, 2 * (1 - normalCdf(Math.abs(zScore)))));

  if (totalRounds < 15) {
    return {
      totalRounds,
      totalWagered,
      totalReturned,
      observedRtp,
      advertisedRtp,
      rtpDelta,
      winRatePercent: observedP * 100,
      expectedWinRatePercent: expectedP * 100,
      zScore,
      pValueApprox,
      verdict: 'insufficient-data',
      verdictLabel: 'Low sample size',
      summary: `Collected ${totalRounds} rounds. Record at least 15 rounds for statistically reliable Z-score detection.`,
    };
  }

  if (zScore <= -2.58 || rtpDelta <= -12) {
    return {
      totalRounds,
      totalWagered,
      totalReturned,
      observedRtp,
      advertisedRtp,
      rtpDelta,
      winRatePercent: observedP * 100,
      expectedWinRatePercent: expectedP * 100,
      zScore,
      pValueApprox,
      verdict: 'anomaly-detected',
      verdictLabel: 'Statistical anomaly detected',
      summary: `Observed RTP (${observedRtp.toFixed(2)}%) trails advertised RTP (${advertisedRtp.toFixed(2)}%) with Z = ${zScore.toFixed(2)} (p = ${pValueApprox.toFixed(4)}). Payouts are significantly below fair expectation.`,
    };
  }

  if (zScore <= -1.65 || rtpDelta <= -6) {
    return {
      totalRounds,
      totalWagered,
      totalReturned,
      observedRtp,
      advertisedRtp,
      rtpDelta,
      winRatePercent: observedP * 100,
      expectedWinRatePercent: expectedP * 100,
      zScore,
      pValueApprox,
      verdict: 'variance-caution',
      verdictLabel: 'Elevated negative variance',
      summary: `Observed RTP is ${Math.abs(rtpDelta).toFixed(2)}% below advertised expectation. Continue auditing or rotate client seed before raising stakes.`,
    };
  }

  return {
    totalRounds,
    totalWagered,
    totalReturned,
    observedRtp,
    advertisedRtp,
    rtpDelta,
    winRatePercent: observedP * 100,
    expectedWinRatePercent: expectedP * 100,
    zScore,
    pValueApprox,
    verdict: 'within-expected',
    verdictLabel: 'Consistent with fair odds',
    summary: `Observed payout behavior aligns within normal statistical variance of the advertised ${advertisedRtp.toFixed(2)}% RTP.`,
  };
}

/**
 * Inspects page text & markup for casino / gaming indicators, advertised RTP,
 * wagering rollover traps, dynamic odds adjustment, and provably fair disclosures.
 */
export function analyzePageFairness(url: string, rawText: string, rawHtml: string): PageFairnessReport {
  const combined = `${rawText}\n${rawHtml}`.toLowerCase();
  const casinoKeywords = [
    'casino',
    'roulette',
    'blackjack',
    'slots',
    'baccarat',
    'wagering',
    'provably fair',
    'rtp',
    'house edge',
    'jackpot',
    'bet',
    'wager',
    'spin',
    'dice',
  ];

  const matchCount = casinoKeywords.reduce(
    (count, kw) => (combined.includes(kw) ? count + 1 : count),
    0
  );
  const isCasinoOrGaming = matchCount >= 2 || url.includes('casino');

  const findings: FairnessFinding[] = [];

  // Extract RTP %
  const rtpMatch = combined.match(/(?:rtp|return to player)[^0-9]{0,20}(\d{2}(?:\.\d{1,2})?)\s*%/i);
  const detectedRtpPercent = rtpMatch ? parseFloat(rtpMatch[1]) : null;

  // Extract House Edge %
  const edgeMatch = combined.match(/house\s*edge[^0-9]{0,20}(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
  const advertisedHouseEdge = edgeMatch
    ? parseFloat(edgeMatch[1])
    : detectedRtpPercent !== null
      ? Number((100 - detectedRtpPercent).toFixed(2))
      : null;

  // Extract rollover / wagering requirement
  const rolloverMatch = combined.match(/(\d{1,3})\s*x\s*(?:wagering|rollover|playthrough)/i);
  const rolloverRequirement = rolloverMatch ? `${rolloverMatch[1]}x wagering` : null;

  const provablyFairDetected =
    combined.includes('provably fair') ||
    (combined.includes('server seed') && combined.includes('client seed'));

  if (isCasinoOrGaming) {
    if (detectedRtpPercent !== null) {
      if (detectedRtpPercent < 94) {
        findings.push({
          id: 'low-rtp',
          severity: 'critical',
          category: 'rtp',
          title: `Low Return-to-Player (${detectedRtpPercent.toFixed(2)}%)`,
          detail: `House edge is ${(100 - detectedRtpPercent).toFixed(2)}%, well above fair-odds norms (96%–99%).`,
        });
      } else {
        findings.push({
          id: 'rtp-disclosed',
          severity: 'info',
          category: 'rtp',
          title: `Disclosed RTP: ${detectedRtpPercent.toFixed(2)}%`,
          detail: `Advertised house edge is ${(100 - detectedRtpPercent).toFixed(2)}%. Verify actual round outcomes in FairPlay Guard.`,
        });
      }
    } else {
      findings.push({
        id: 'missing-rtp',
        severity: 'warning',
        category: 'rtp',
        title: 'No explicit RTP percentage found on page',
        detail: 'Transparent licensed platforms publish exact Return-to-Player figures per game.',
      });
    }

    if (rolloverMatch && parseInt(rolloverMatch[1], 10) >= 25) {
      findings.push({
        id: 'high-rollover',
        severity: 'warning',
        category: 'wagering',
        title: `Restrictive bonus rollover (${rolloverMatch[1]}x)`,
        detail: 'High wagering multipliers lock player funds and reduce effective expected withdrawal value.',
      });
    }

    if (
      combined.includes('near-miss') ||
      combined.includes('dynamic rtp') ||
      combined.includes('rigged') ||
      combined.includes('loss-chasing') ||
      combined.includes('adaptive odds') ||
      combined.includes('max win cap')
    ) {
      findings.push({
        id: 'predatory-mechanics',
        severity: 'critical',
        category: 'dark-pattern',
        title: 'Potential asymmetric odds or dark-pattern signal',
        detail: 'Detected indicators of adaptive odds, win caps, or near-miss UX bias. Enable strict cryptographic verification.',
      });
    }

    if (provablyFairDetected) {
      findings.push({
        id: 'provably-fair-ok',
        severity: 'info',
        category: 'rng',
        title: 'Provably Fair seed fields detected',
        detail: 'You can verify HMAC-SHA256 seed commitments and rotate your client seed inside FairPlay Guard.',
      });
    } else {
      findings.push({
        id: 'no-provably-fair',
        severity: 'warning',
        category: 'rng',
        title: 'Opaque RNG (no client-seed commitment)',
        detail: 'Outcomes rely solely on server-side RNG without player-verifiable cryptographic hashes.',
      });
    }
  }

  let verdict: PageFairnessReport['verdict'] = 'neutral';
  if (isCasinoOrGaming) {
    const hasCritical = findings.some((f) => f.severity === 'critical');
    const hasWarning = findings.some((f) => f.severity === 'warning');
    if (hasCritical) verdict = 'rigged-risk';
    else if (hasWarning && !provablyFairDetected) verdict = 'caution';
    else verdict = 'fair';
  }

  return {
    url,
    scannedAt: Date.now(),
    isCasinoOrGaming,
    detectedRtpPercent,
    advertisedHouseEdge,
    rolloverRequirement,
    provablyFairDetected,
    verdict,
    findings,
  };
}
