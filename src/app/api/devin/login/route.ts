import { NextRequest, NextResponse } from 'next/server';

const DEVIN_API = 'https://app.devin.ai';

// Step 1: Check email connections + send OTP code
// Client calls this first, then polls emailfake for OTP, then calls /api/devin/verify
export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();

    if (!email || !email.includes('@')) {
      return NextResponse.json({ success: false, error: 'Valid email is required' }, { status: 400 });
    }

    // 1a. Check if this email has a Devin account
    const connResp = await fetch(`${DEVIN_API}/api/auth1/connections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product: 'devin', email }),
    });

    if (!connResp.ok) {
      const errText = await connResp.text();
      return NextResponse.json(
        { success: false, error: `Devin connection check failed: ${errText}` },
        { status: connResp.status }
      );
    }

    const connData = await connResp.json();

    // If not found, return error
    if (connData.method === 'not_found') {
      return NextResponse.json(
        { success: false, error: 'No Devin account found for this email' },
        { status: 404 }
      );
    }

    // 1b. Send OTP code to the email
    const startResp = await fetch(`${DEVIN_API}/api/auth1/email/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, mode: 'login' }),
    });

    if (!startResp.ok) {
      const errText = await startResp.text();
      return NextResponse.json(
        { success: false, error: `Failed to send OTP: ${errText}` },
        { status: startResp.status }
      );
    }

    const startData = await startResp.json();

    console.log(`Devin OTP sent to ${email}`);

    return NextResponse.json({
      success: true,
      emailVerificationToken: startData.email_verification_token,
      message: 'OTP code sent to email',
    });
  } catch (error) {
    console.error('Devin login error:', error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
