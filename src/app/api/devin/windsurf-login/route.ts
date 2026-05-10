import { NextRequest, NextResponse } from 'next/server';
import { io, Socket } from 'socket.io-client';

/* ── Constants ─────────────────────────────────────────────── */
const WINDSURF_BASE = 'https://windsurf.com';
const DEVIN_AUTH_PREFIX = '/_devin-auth';
const WINDSURF_BACKEND = '/_backend';
const SEAT_MANAGEMENT_SERVICE = 'exa.seat_management_pb.SeatManagementService';

const EMAILFAKE_API_URL = 'https://api.emailfake.com';
const EMAILFAKE_WS_URL = 'wss://emailfake.com';
const POLL_INTERVAL = 2000;
const MAX_POLL_TIME = 300000;
const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

/* ── Windsurf auth1 helpers ───────────────────────────────── */

async function checkConnections(email: string) {
  const resp = await fetch(`${WINDSURF_BASE}${DEVIN_AUTH_PREFIX}/connections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product: 'windsurf', email }),
    cache: 'no-store',
  });
  if (!resp.ok) throw new Error(`Connection check failed (${resp.status}): ${await resp.text()}`);
  return await resp.json();
}

async function sendOtp(email: string) {
  const resp = await fetch(`${WINDSURF_BASE}${DEVIN_AUTH_PREFIX}/email/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, mode: 'login', product: 'Windsurf' }),
    cache: 'no-store',
  });
  if (!resp.ok) throw new Error(`Send OTP failed (${resp.status}): ${await resp.text()}`);
  return await resp.json();
}

async function completeEmailVerification(emailVerificationToken: string, code: string) {
  const resp = await fetch(`${WINDSURF_BASE}${DEVIN_AUTH_PREFIX}/email/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email_verification_token: emailVerificationToken, code, mode: 'login' }),
    cache: 'no-store',
  });
  if (!resp.ok) throw new Error(`Email verification failed (${resp.status}): ${await resp.text()}`);
  return await resp.json();
}

async function windsurfPostAuth(auth1Token: string) {
  const url = `${WINDSURF_BASE}${WINDSURF_BACKEND}/${SEAT_MANAGEMENT_SERVICE}/WindsurfPostAuth`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Devin-Auth1-Token': auth1Token },
    body: JSON.stringify({}),
    cache: 'no-store',
  });
  if (!resp.ok) throw new Error(`WindsurfPostAuth failed (${resp.status}): ${await resp.text()}`);
  return await resp.json();
}

/* ── Windsurf data helpers (plan status + API key) ──────── */

const REGISTER_BASE = 'https://register.windsurf.com';
const WEB_BACKEND = 'https://web-backend.windsurf.com';

async function getPlanStatus(sessionToken: string) {
  const url = `${WEB_BACKEND}/${SEAT_MANAGEMENT_SERVICE}/GetPlanStatus`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Auth-Token': sessionToken },
    body: JSON.stringify({ auth_token: sessionToken }),
    cache: 'no-store',
  });
  if (!resp.ok) return null;
  const data = await resp.json();
  const ps = data.planStatus || data;
  const promptCredits = Math.round((ps.availablePromptCredits || 0) / 100);
  const flowCredits = Math.round((ps.availableFlowCredits || 0) / 100);
  const totalCredits = promptCredits + flowCredits;

  // Usage based on daily quota remaining (e.g. 22% remaining = 78% used)
  const dailyRemaining = ps.dailyQuotaRemainingPercent ?? 100;
  const weeklyRemaining = ps.weeklyQuotaRemainingPercent ?? 100;
  const usagePercentage = Math.round(100 - dailyRemaining);
  const usedCredits = Math.round(totalCredits * (100 - dailyRemaining) / 100);
  const remainingCredits = totalCredits - usedCredits;
  const dailyQuotaResetAt = ps.dailyQuotaResetAt || (ps.dailyQuotaResetAtUnix ? new Date(Number(ps.dailyQuotaResetAtUnix) * 1000).toISOString() : null);
  const weeklyQuotaResetAt = ps.weeklyQuotaResetAt || (ps.weeklyQuotaResetAtUnix ? new Date(Number(ps.weeklyQuotaResetAtUnix) * 1000).toISOString() : null);

  return {
    planName: ps.planInfo?.planName || 'Free',
    totalCredits,
    usedCredits,
    remainingCredits,
    promptCredits,
    flowCredits,
    usagePercentage,
    dailyQuotaRemainingPercent: dailyRemaining,
    weeklyQuotaRemainingPercent: weeklyRemaining,
    dailyQuotaResetAt,
    weeklyQuotaResetAt,
    planStart: ps.planStart || null,
    planEnd: ps.planEnd || null,
    extraUsageBalance: ps.extraUsageBalance ?? ps.extraUsageBalanceUsd ?? 0,
    expiresAt: ps.planEnd || ps.expiresAt || null,
  };
}

async function getApiKey(sessionToken: string) {
  const url = `${REGISTER_BASE}/${SEAT_MANAGEMENT_SERVICE}/RegisterUser`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firebase_id_token: sessionToken }),
    cache: 'no-store',
  });
  if (!resp.ok) return null;
  const data = await resp.json();
  return {
    apiKey: data.api_key || '',
    name: data.name || '',
    apiServerUrl: data.api_server_url || '',
  };
}

/* ── Emailfake OTP helpers (copied from wait-for-otp) ──── */

function parseMessageLinks(html: string): string[] {
  const re = new RegExp(`href="(${EMAILFAKE_API_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/[^"]+/[a-f0-9]{20,})"`, 'gi');
  const links: string[] = [];
  let m;
  while ((m = re.exec(html)) !== null) links.push(m[1]);
  return links;
}

function extractHash(url: string) { return url.split('/').pop() || ''; }

async function fetchInboxListing(user: string, domain: string): Promise<string | null> {
  try {
    const resp = await fetch(`${EMAILFAKE_API_URL}/${domain}/${user}`, {
      headers: { ...FETCH_HEADERS, 'Cookie': `surl=${domain}/${user}/` },
      cache: 'no-store',
    });
    return resp.ok ? await resp.text() : null;
  } catch { return null; }
}

async function fetchMessageOtp(detailUrl: string, user: string, domain: string): Promise<string | null> {
  try {
    const hash = extractHash(detailUrl);
    const resp = await fetch(detailUrl, {
      headers: { ...FETCH_HEADERS, 'Cookie': `surl=${domain}/${user}/${hash}`, 'Referer': `${EMAILFAKE_API_URL}/${domain}/${user}` },
      cache: 'no-store',
    });
    if (!resp.ok) return null;
    return extractOtpFromHtml(await resp.text());
  } catch { return null; }
}

function extractOtpFromHtml(html: string): string | null {
  const codeBlock = html.match(/<div\s+class="code"[^>]*>\s*(\d{6})\s*<\/div>/i);
  if (codeBlock) return codeBlock[1];

  const bodyMatch = html.match(/class="e7m\s+mess_bodiyy"[^>]*>([\s\S]*?)(?:<div\s+class="e7m\s+border-right">|$)/i);
  const text = (bodyMatch ? bodyMatch[1] : html)
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, ' ').replace(/&[^;]+;/g, ' ').replace(/\s+/g, ' ').trim();

  const patterns = [
    /\b(?:otp|code|verification|verify|login\s*code)[:\s]*(\d{6})\b/i,
    /\b(\d{6})\s*(?:is|are)\s*(?:your|the)\s*(?:otp|code|verification)/i,
    /(?:login|verification|verify)\s*code[^\d]{0,20}(\d{6})\b/i,
    /\b(\d{6})\b/,
  ];
  for (const p of patterns) { const m = text.match(p); if (m) return m[1] || null; }
  return null;
}

function extractOtpFromWsData(tddata: string): string | null {
  if (!tddata) return null;
  const text = tddata.replace(/<[^>]*>/g, ' ').replace(/&[^;]+;/g, ' ').replace(/\s+/g, ' ').trim();
  const m = text.match(/\b(\d{6})\b/);
  return m ? m[1] : null;
}

/* ── Core: scan inbox → send OTP → wait for NEW email ──── */

async function waitForNewOtp(
  user: string, domain: string, timeout: number,
): Promise<{ success: boolean; otp?: string; error?: string }> {
  return new Promise((resolve) => {
    let settled = false;
    let socket: Socket | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    const seenHashes = new Set<string>();
    let initialScanDone = false;

    const finish = (result: { success: boolean; otp?: string; error?: string }) => {
      if (settled) return;
      settled = true;
      if (pollTimer) clearInterval(pollTimer);
      clearTimeout(failTimer);
      if (socket) { try { socket.disconnect(); } catch { /* */ } }
      resolve(result);
    };

    // WebSocket listener
    try {
      socket = io(EMAILFAKE_WS_URL, {
        path: '/socket.io', transports: ['websocket'],
        reconnection: true, reconnectionAttempts: 5, timeout: 10000,
      });
      socket.on('connect', () => {
        console.log(`[WS] Connected, watching: ${user}@${domain}`);
        socket!.emit('watch_for_my_email', `${user}@${domain}`);
      });
      socket.on('new_email', async (data: string) => {
        if (settled || !initialScanDone) return;
        try {
          const msg = JSON.parse(data);
          console.log(`[WS] New email received`);
          const otp = extractOtpFromWsData(msg.tddata);
          if (otp) { finish({ success: true, otp }); return; }
          if (msg.clickgo) {
            const url = msg.clickgo.startsWith('http') ? msg.clickgo : `${EMAILFAKE_API_URL}/${msg.clickgo}`;
            const o = await fetchMessageOtp(url, user, domain);
            if (o) { finish({ success: true, otp: o }); return; }
          }
        } catch { /* */ }
      });
      socket.on('reconnect', () => {
        if (!settled && socket) socket.emit('watch_for_my_email', `${user}@${domain}`);
      });
    } catch { /* */ }

    // Initial scan (immediate)
    (async () => {
      try {
        const html = await fetchInboxListing(user, domain);
        if (html) { for (const l of parseMessageLinks(html)) seenHashes.add(extractHash(l)); }
        console.log(`[Poll] Initial scan: ${seenHashes.size} existing messages recorded`);
      } catch { /* */ }
      initialScanDone = true;
    })();

    // HTTP polling fallback
    pollTimer = setInterval(async () => {
      if (settled || !initialScanDone) return;
      try {
        const html = await fetchInboxListing(user, domain);
        if (!html) return;
        for (const link of parseMessageLinks(html)) {
          const hash = extractHash(link);
          if (!seenHashes.has(hash)) {
            seenHashes.add(hash);
            const otp = await fetchMessageOtp(link, user, domain);
            if (otp) { console.log(`[Poll] OTP found: ${otp}`); finish({ success: true, otp }); return; }
          }
        }
      } catch { /* */ }
    }, POLL_INTERVAL);

    const failTimer = setTimeout(() => {
      finish({ success: false, error: 'Timeout waiting for OTP email' });
    }, timeout);
  });
}

/* ── API Route ─────────────────────────────────────────────── */

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, step, emailVerificationToken, code, auth1Token, timeout = MAX_POLL_TIME } = body;

    // Step-by-step API: caller controls individual steps
    if (step === 'check') {
      if (!email) return NextResponse.json({ success: false, error: 'Email required' }, { status: 400 });
      return NextResponse.json({ success: true, ...(await checkConnections(email)) });
    }
    if (step === 'send-otp') {
      if (!email) return NextResponse.json({ success: false, error: 'Email required' }, { status: 400 });
      return NextResponse.json({ success: true, ...(await sendOtp(email)) });
    }
    if (step === 'verify-otp') {
      if (!emailVerificationToken || !code) return NextResponse.json({ success: false, error: 'Token and code required' }, { status: 400 });
      return NextResponse.json({ success: true, ...(await completeEmailVerification(emailVerificationToken, code)) });
    }
    if (step === 'exchange') {
      if (!auth1Token) return NextResponse.json({ success: false, error: 'auth1Token required' }, { status: 400 });
      return NextResponse.json({ success: true, ...(await windsurfPostAuth(auth1Token)) });
    }

    // ─── Full auto flow: one API call does everything ───
    if (!email || !email.includes('@')) {
      return NextResponse.json({ success: false, error: 'Valid email required' }, { status: 400 });
    }
    const [user, domain] = email.split('@');
    console.log(`[WindsurfLogin] Starting full flow for ${email}`);

    // 1) Check connections
    const connections = await checkConnections(email);
    console.log(`[WindsurfLogin] auth_method: ${connections.auth_method?.method}`);

    // 2) Start watching inbox BEFORE sending OTP (prevents race condition)
    console.log(`[WindsurfLogin] Recording existing inbox messages...`);
    const seenHashes = new Set<string>();
    const inboxHtml = await fetchInboxListing(user, domain);
    if (inboxHtml) {
      for (const link of parseMessageLinks(inboxHtml)) seenHashes.add(extractHash(link));
    }
    console.log(`[WindsurfLogin] ${seenHashes.size} existing messages recorded`);

    // 3) Send OTP via auth1
    const otpResult = await sendOtp(email);
    if (!otpResult.email_verification_token) {
      return NextResponse.json({ success: false, error: 'Failed to send OTP' });
    }
    const evToken = otpResult.email_verification_token;
    console.log(`[WindsurfLogin] OTP sent, waiting for email...`);

    // 4) Wait for NEW OTP email (inbox was snapshotted BEFORE OTP was sent)
    const otpEmail = await waitForNewOtp(user, domain, Math.min(timeout, MAX_POLL_TIME));
    if (!otpEmail.success || !otpEmail.otp) {
      return NextResponse.json({ success: false, error: otpEmail.error || 'OTP not received' });
    }
    console.log(`[WindsurfLogin] OTP received: ${otpEmail.otp}`);

    // 5) Verify OTP → get auth1Token
    const verifyResult = await completeEmailVerification(evToken, otpEmail.otp);
    const a1Token = verifyResult.session_token || verifyResult.token || verifyResult.auth1_token;
    if (!a1Token) {
      return NextResponse.json({
        success: false,
        error: 'No auth1Token in verification response',
        verifyKeys: Object.keys(verifyResult),
      });
    }
    console.log(`[WindsurfLogin] auth1Token obtained`);

    // 6) Exchange auth1Token for Windsurf session
    const session = await windsurfPostAuth(a1Token);
    const sToken = session.sessionToken || session.session_token;
    console.log(`[WindsurfLogin] Windsurf session obtained!`);

    // 7) Fetch plan status (credits, usage, expiry)
    let plan: {
      planName?: string;
      totalCredits?: number;
      usedCredits?: number;
      remainingCredits?: number;
      promptCredits?: number;
      flowCredits?: number;
      usagePercentage?: number;
      dailyQuotaRemainingPercent?: number;
      weeklyQuotaRemainingPercent?: number;
      dailyQuotaResetAt?: string | null;
      weeklyQuotaResetAt?: string | null;
      planStart?: string | null;
      planEnd?: string | null;
      extraUsageBalance?: number;
      expiresAt?: string | null;
    } = {};
    try {
      const p = await getPlanStatus(sToken);
      if (p) plan = p;
      console.log(`[WindsurfLogin] Plan: ${plan.planName}, Credits: ${plan.totalCredits}`);
    } catch { console.warn('[WindsurfLogin] Failed to fetch plan status'); }

    // 8) Fetch API key
    let apiData: { apiKey?: string; name?: string; apiServerUrl?: string } = {};
    try {
      const a = await getApiKey(sToken);
      if (a) apiData = a;
      console.log(`[WindsurfLogin] API key: ${apiData.apiKey ? 'obtained' : 'N/A'}`);
    } catch { console.warn('[WindsurfLogin] Failed to fetch API key'); }

    return NextResponse.json({
      success: true,
      sessionToken: sToken,
      auth1Token: a1Token,
      accountId: session.accountId || session.account_id,
      primaryOrgId: session.primaryOrgId || session.primary_org_id,
      email,
      // Plan data
      planName: plan.planName,
      totalCredits: plan.totalCredits,
      usedCredits: plan.usedCredits,
      remainingCredits: plan.remainingCredits,
      promptCredits: plan.promptCredits,
      flowCredits: plan.flowCredits,
      usagePercentage: plan.usagePercentage,
      dailyQuotaRemainingPercent: plan.dailyQuotaRemainingPercent,
      weeklyQuotaRemainingPercent: plan.weeklyQuotaRemainingPercent,
      dailyQuotaResetAt: plan.dailyQuotaResetAt,
      weeklyQuotaResetAt: plan.weeklyQuotaResetAt,
      planStart: plan.planStart,
      planEnd: plan.planEnd,
      extraUsageBalance: plan.extraUsageBalance,
      expiresAt: plan.expiresAt,
      // API key data
      apiKey: apiData.apiKey,
      name: apiData.name,
      apiServerUrl: apiData.apiServerUrl,
    });

  } catch (error) {
    console.error('[WindsurfLogin] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
