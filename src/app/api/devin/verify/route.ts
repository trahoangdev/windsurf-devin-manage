import { NextRequest, NextResponse } from 'next/server';

const DEVIN_API = 'https://app.devin.ai';

// Step 2: Verify OTP code and get Devin auth token
export async function POST(request: NextRequest) {
  try {
    const { emailVerificationToken, code } = await request.json();

    if (!emailVerificationToken) {
      return NextResponse.json(
        { success: false, error: 'emailVerificationToken is required' },
        { status: 400 }
      );
    }
    if (!code) {
      return NextResponse.json(
        { success: false, error: 'OTP code is required' },
        { status: 400 }
      );
    }

    const resp = await fetch(`${DEVIN_API}/api/auth1/email/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email_verification_token: emailVerificationToken,
        code,
        mode: 'login',
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      return NextResponse.json(
        { success: false, error: `OTP verification failed: ${errText}` },
        { status: resp.status }
      );
    }

    const data = await resp.json();

    console.log(`Devin OTP verified, user_id: ${data.user_id}`);

    return NextResponse.json({
      success: true,
      devinToken: data.token,
      devinUserId: data.user_id,
    });
  } catch (error) {
    console.error('Devin verify error:', error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
