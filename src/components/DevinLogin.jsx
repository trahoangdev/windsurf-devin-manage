import { useState, useRef, useEffect } from 'react';
import { X, Mail } from 'lucide-react';

export default function DevinLogin({ onClose, onSave }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [detectedOtp, setDetectedOtp] = useState('');
  const [resultData, setResultData] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    if (processing) {
      const start = Date.now();
      timerRef.current = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setElapsed(0);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [processing]);

  const getEffectiveEmail = () => email.trim().toLowerCase();

  const cancelProcessing = () => {
    if (abortRef.current) abortRef.current.abort();
    setProcessing(false);
    setStep('email');
    setError('');
    setStatusMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const effectiveEmail = getEffectiveEmail();
    if (!effectiveEmail || !effectiveEmail.includes('@')) {
      setError('Please enter a valid email');
      return;
    }

    setProcessing(true);
    setError('');
    setDetectedOtp('');
    setStatusMessage('Checking Devin account...');
    setStep('processing');

    const abortController = new AbortController();
    abortRef.current = abortController;

    try {
      // Step 1: Call /api/devin/login → checks email + sends OTP via Devin API
      setCurrentStep(1);
      setStatusMessage('Sending OTP code via Devin...');
      const loginResp = await fetch('/api/devin/login', {
        signal: abortController.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: effectiveEmail }),
      });
      const loginData = await loginResp.json();

      if (!loginData.success) {
        setError(loginData.error || 'Failed to send OTP');
        setProcessing(false);
        setStep('email');
        return;
      }

      const emailVerificationToken = loginData.emailVerificationToken;

      // Step 2: Poll emailfake for the OTP code
      setCurrentStep(2);
      setStatusMessage('Waiting for OTP from emailfake...');
      const otpResp = await fetch('/api/email/wait-for-otp', {
        signal: abortController.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: effectiveEmail, timeout: 300000 }),
      });
      const otpData = await otpResp.json();

      if (!otpData.success || !otpData.otp) {
        setError(otpData.error || 'Could not detect OTP from email');
        setProcessing(false);
        setStep('email');
        return;
      }

      const otp = otpData.otp;
      setDetectedOtp(otp);

      // Step 3: Verify OTP with Devin → get devinToken
      setCurrentStep(3);
      setStatusMessage('Verifying OTP with Devin...');
      const verifyResp = await fetch('/api/devin/verify', {
        signal: abortController.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailVerificationToken, code: otp }),
      });
      const verifyData = await verifyResp.json();

      if (!verifyData.success) {
        setError(verifyData.error || 'OTP verification failed');
        setProcessing(false);
        setStep('email');
        return;
      }

      // Save account
      const accountData = {
        email: effectiveEmail,
        password: '',
        type: 'Devin',
        note: 'Logged in via Devin OTP',
        name: effectiveEmail.split('@')[0],
        devinEmail: effectiveEmail,
        devinToken: verifyData.devinToken || '',
        devinUserId: verifyData.devinUserId || '',
        devinLinkedAt: new Date().toISOString(),
      };

      setResultData(accountData);
      onSave(accountData);
      setStep('done');
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Login failed');
      setStep('email');
    }

    setProcessing(false);
    setStatusMessage('');
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-800">
            {step === 'done' ? 'Login Successful' : 'Login Windsurf via Devin'}
          </h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg text-gray-500">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {step === 'email' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Devin Email (emailfake)
                </label>
                <div className="flex items-center gap-2">
                  <Mail size={16} className="text-gray-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your-email@emailfake-domain.com"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                    autoFocus
                  />
                </div>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-700 space-y-1">
                <p><strong>How this works:</strong></p>
                <ol className="list-decimal list-inside space-y-1 text-xs">
                  <li>Send OTP via Devin API (app.devin.ai/api/auth1/email/start)</li>
                  <li>Auto-fetch OTP from api.emailfake.com inbox</li>
                  <li>Verify OTP with Devin (app.devin.ai/api/auth1/email/complete)</li>
                  <li>Get Devin auth token and save account</li>
                </ol>
              </div>

              {error && (
                <div className="text-red-500 text-sm bg-red-50 p-3 rounded-lg">{error}</div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processing || !email}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 transition-colors"
                >
                  Login with Devin OTP
                </button>
              </div>
            </form>
          )}

          {step === 'processing' && (
            <div className="py-4 space-y-4">
              <div className="space-y-2">
                {[
                  { num: 1, label: 'Send OTP via Devin' },
                  { num: 2, label: 'Detect OTP from emailfake' },
                  { num: 3, label: 'Verify OTP with Devin' },
                ].map(({ num, label }) => (
                  <div key={num} className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm ${
                    currentStep === num ? 'bg-blue-50 text-blue-700 font-medium' :
                    currentStep > num ? 'bg-green-50 text-green-700' : 'text-gray-400'
                  }`}>
                    {currentStep > num ? (
                      <svg className="w-5 h-5 text-green-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : currentStep === num ? (
                      <div className="animate-spin w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full shrink-0" />
                    ) : (
                      <div className="w-5 h-5 rounded-full border-2 border-gray-300 shrink-0" />
                    )}
                    <span>{label}</span>
                    {currentStep === num && currentStep === 2 && (
                      <span className="ml-auto text-xs text-blue-500 font-mono">{elapsed}s</span>
                    )}
                  </div>
                ))}
              </div>

              {detectedOtp && (
                <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-2 text-center">
                  <p className="text-xs text-indigo-600">OTP detected:</p>
                  <p className="text-xl font-mono font-bold tracking-widest text-indigo-800">{detectedOtp}</p>
                </div>
              )}

              <div className="text-center">
                <p className="text-xs text-gray-500">{getEffectiveEmail()}</p>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={cancelProcessing}
                  className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors text-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {step === 'done' && (
            <>
              <div className="text-center py-4">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-gray-800">Devin Login Successful</h3>
                <p className="text-sm text-gray-500 mt-1">{getEffectiveEmail()}</p>
              </div>

              {detectedOtp && (
                <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 text-center">
                  <p className="text-xs text-indigo-600 mb-1">OTP code used:</p>
                  <p className="text-2xl font-mono font-bold tracking-widest text-indigo-800">{detectedOtp}</p>
                </div>
              )}

              {resultData && (
                <div className="text-xs text-gray-500 space-y-1">
                  <p><strong>Devin Token:</strong> {resultData.devinToken ? '✓' : '✗'}</p>
                  <p><strong>Devin User ID:</strong> {resultData.devinUserId || '-'}</p>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
