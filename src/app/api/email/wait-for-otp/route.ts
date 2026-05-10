import { NextRequest, NextResponse } from 'next/server';
import { io, Socket } from 'socket.io-client';

const EMAILFAKE_API_URL = 'https://api.emailfake.com';
const EMAILFAKE_WS_URL = 'wss://emailfake.com';

const POLL_INTERVAL = 2000;
const MAX_POLL_TIME = 300000;

const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

export async function POST(request: NextRequest) {
  try {
    const { email, timeout = MAX_POLL_TIME } = await request.json();
    if (!email || !email.includes('@')) {
      return NextResponse.json({ success: false, error: 'Invalid email' }, { status: 400 });
    }

    const [user, domain] = email.split('@');
    if (!user || !domain) {
      return NextResponse.json({ success: false, error: 'Invalid email format' }, { status: 400 });
    }

    // Step 1: Validate the email on api.emailfake.com
    const validationResult = await validateEmail(user, domain);
    if (!validationResult.valid) {
      return NextResponse.json({ success: false, error: `Domain not supported: ${domain}` }, { status: 400 });
    }

    // Step 2: Wait for OTP using WebSocket (primary) + HTTP polling (fallback)
    const result = await waitForOtp(user, domain, Math.min(timeout, MAX_POLL_TIME));

    return NextResponse.json(result);
  } catch (error) {
    console.error('Email OTP watcher error:', error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

async function validateEmail(user: string, domain: string): Promise<{ valid: boolean; uptime?: string }> {
  try {
    const params = new URLSearchParams({ usr: user, dmn: domain });
    const resp = await fetch(`${EMAILFAKE_API_URL}/check_adres_validation3.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      cache: 'no-store',
    });
    const text = await resp.text();
    const data = JSON.parse(text);
    return { valid: data.status === 'good', uptime: data.uptime };
  } catch {
    return { valid: false };
  }
}

// Parse message links from the inbox listing HTML
function parseMessageLinks(html: string): string[] {
  const linkRegex = new RegExp(
    `href="(${EMAILFAKE_API_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/[^"]+/[a-f0-9]{20,})"`,
    'gi',
  );
  const links: string[] = [];
  let match;
  while ((match = linkRegex.exec(html)) !== null) {
    links.push(match[1]);
  }
  return links;
}

// Extract the message hash from a detail URL
function extractHash(detailUrl: string): string {
  const parts = detailUrl.split('/');
  return parts[parts.length - 1] || '';
}

// Fetch the detail page of a specific message and extract the OTP
async function fetchMessageOtp(detailUrl: string, user: string, domain: string): Promise<string | null> {
  try {
    const hash = extractHash(detailUrl);
    const surl = `${domain}/${user}/${hash}`;
    const resp = await fetch(detailUrl, {
      headers: {
        ...FETCH_HEADERS,
        'Cookie': `surl=${surl}`,
        'Referer': `${EMAILFAKE_API_URL}/${domain}/${user}`,
      },
      cache: 'no-store',
    });
    if (!resp.ok) return null;
    const html = await resp.text();
    return extractOtpFromDetail(html);
  } catch {
    return null;
  }
}

// Extract OTP from the detail page HTML
// Primary: <div class="code">NNNNNN</div> inside mess_bodiyy
// Fallback: regex patterns on stripped text of mess_bodiyy
function extractOtpFromDetail(html: string): string | null {
  // Try to extract from <div class="code">...</div> first (Devin login code format)
  const codeBlockMatch = html.match(/<div\s+class="code"[^>]*>\s*(\d{6})\s*<\/div>/i);
  if (codeBlockMatch) {
    return codeBlockMatch[1];
  }

  // Try to extract from mess_bodiyy section
  const bodyMatch = html.match(/class="e7m\s+mess_bodiyy"[^>]*>([\s\S]*?)(?:<div\s+class="e7m\s+border-right">|$)/i);
  const bodyHtml = bodyMatch ? bodyMatch[1] : html;

  // Strip HTML tags and decode
  const text = bodyHtml
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[^;]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Fallback OTP patterns on body text (Devin uses 6-digit codes)
  const patterns = [
    /\b(?:otp|code|verification|verify|login\s*code)[:\s]*(\d{6})\b/i,
    /\b(\d{6})\s*(?:is|are)\s*(?:your|the)\s*(?:otp|code|verification)/i,
    /(?:login|verification|verify)\s*code[^\d]{0,20}(\d{6})\b/i,
    /\b(\d{6})\b[^\d]{0,20}(?:login|verification|verify)\s*code/i,
    /\b(\d{6})\b/,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      return match[1] || null;
    }
  }
  return null;
}

// Extract OTP directly from WebSocket new_email data (tddata HTML snippet)
function extractOtpFromWsData(tddata: string): string | null {
  if (!tddata) return null;
  const text = tddata
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[^;]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const patterns = [
    /\b(?:otp|code|verification|verify|login\s*code)[:\s]*(\d{6})\b/i,
    /(?:login|verification|verify)\s*code[^\d]{0,20}(\d{6})\b/i,
    /\b(\d{6})\b/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1] || null;
  }
  return null;
}

// Fetch the inbox listing page
async function fetchInboxListing(user: string, domain: string): Promise<string | null> {
  try {
    const surl = `${domain}/${user}/`;
    const resp = await fetch(`${EMAILFAKE_API_URL}/${domain}/${user}`, {
      headers: {
        ...FETCH_HEADERS,
        'Cookie': `surl=${surl}`,
      },
      cache: 'no-store',
    });
    if (!resp.ok) return null;
    return await resp.text();
  } catch {
    return null;
  }
}

// Combined OTP watcher: WebSocket (realtime) + HTTP polling (fallback)
async function waitForOtp(
  user: string,
  domain: string,
  timeout: number,
): Promise<{ success: boolean; otp?: string; error?: string }> {
  const sanitizedUser = user.replace(/[^a-zA-Z_0-9.-]/g, '').toLowerCase();
  const sanitizedDomain = domain.toLowerCase();
  const channel = `${sanitizedUser}@${sanitizedDomain}`;

  const seenHashes = new Set<string>();
  let initialScanDone = false;

  return new Promise((resolve) => {
    let settled = false;
    let socket: Socket | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const finish = (result: { success: boolean; otp?: string; error?: string }) => {
      if (settled) return;
      settled = true;
      if (pollTimer) clearInterval(pollTimer);
      clearTimeout(failTimer);
      if (socket) {
        try { socket.disconnect(); } catch { /* ignore */ }
      }
      resolve(result);
    };

    // --- WebSocket listener (primary, realtime) ---
    try {
      socket = io(EMAILFAKE_WS_URL, {
        path: '/socket.io',
        transports: ['websocket'],
        reconnection: true,
        reconnectionAttempts: 5,
        timeout: 10000,
      });

      socket.on('connect', () => {
        console.log(`[WS] Connected, watching: ${channel}`);
        socket!.emit('watch_for_my_email', channel);
      });

      socket.on('new_email', async (data: string) => {
        if (settled) return;
        try {
          const msg = JSON.parse(data);
          console.log(`[WS] New email received for ${channel}`);

          // Try extracting OTP from the inline data first
          const inlineOtp = extractOtpFromWsData(msg.tddata);
          if (inlineOtp) {
            console.log(`[WS] OTP found inline: ${inlineOtp}`);
            finish({ success: true, otp: inlineOtp });
            return;
          }

          // Otherwise fetch the detail page using clickgo URL
          if (msg.clickgo) {
            const detailUrl = msg.clickgo.startsWith('http')
              ? msg.clickgo
              : `${EMAILFAKE_API_URL}/${msg.clickgo}`;
            const otp = await fetchMessageOtp(detailUrl, sanitizedUser, sanitizedDomain);
            if (otp) {
              console.log(`[WS] OTP found from detail: ${otp}`);
              finish({ success: true, otp });
              return;
            }
          }
        } catch (err) {
          console.error('[WS] Error processing new_email:', err);
        }
      });

      socket.on('reconnect', () => {
        if (!settled && socket) {
          console.log(`[WS] Reconnected, re-watching: ${channel}`);
          socket.emit('watch_for_my_email', channel);
        }
      });

      socket.on('connect_error', (err) => {
        console.warn(`[WS] Connection error: ${err.message}`);
      });
    } catch (err) {
      console.warn('[WS] Failed to initialize WebSocket:', err);
    }

    // --- Initial inbox scan (MUST run immediately, before OTP email arrives) ---
    (async () => {
      try {
        const listingHtml = await fetchInboxListing(sanitizedUser, sanitizedDomain);
        if (listingHtml) {
          const links = parseMessageLinks(listingHtml);
          for (const link of links) {
            seenHashes.add(extractHash(link));
          }
          console.log(`[Poll] Initial scan: ${seenHashes.size} existing messages recorded`);
        }
      } catch {
        // Initial scan failed, will treat all messages as new
      }
      initialScanDone = true;
    })();

    // --- HTTP polling (fallback, catches emails that arrived before WS connected) ---
    pollTimer = setInterval(async () => {
      if (settled || !initialScanDone) return;

      try {
        const listingHtml = await fetchInboxListing(sanitizedUser, sanitizedDomain);
        if (!listingHtml) return;

        const links = parseMessageLinks(listingHtml);
        if (links.length === 0) return;

        for (const link of links) {
          const hash = extractHash(link);
          if (!seenHashes.has(hash)) {
            seenHashes.add(hash);
            const otp = await fetchMessageOtp(link, sanitizedUser, sanitizedDomain);
            if (otp) {
              console.log(`[Poll] OTP found in new message: ${otp}`);
              finish({ success: true, otp });
              return;
            }
          }
        }
      } catch {
        // Poll failed, try again next interval
      }
    }, POLL_INTERVAL);

    const failTimer = setTimeout(() => {
      finish({ success: false, error: 'Timeout waiting for OTP email' });
    }, timeout);
  });
}
