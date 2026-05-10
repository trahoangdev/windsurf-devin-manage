import { useState, useRef, useEffect } from 'react';
import { X, Mail } from 'lucide-react';

export default function DevinLogin({ onClose, onSave }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [resultData, setResultData] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [logs, setLogs] = useState([]);
  const abortRef = useRef(null);
  const timerRef = useRef(null);
  const logTimerRef = useRef(null);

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

  useEffect(() => {
    return () => {
      if (logTimerRef.current) clearInterval(logTimerRef.current);
    };
  }, []);

  const getEffectiveEmail = () => email.trim().toLowerCase();

  const addLog = (message, level = 'info') => {
    const time = new Date().toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLogs((prev) => [...prev, { time, message, level }].slice(-80));
  };

  const startActivityLog = (effectiveEmail) => {
    if (logTimerRef.current) clearInterval(logTimerRef.current);
    const scheduledLogs = [
      [0, `Preparing Devin → Windsurf login for ${effectiveEmail}`],
      [1, 'Checking Windsurf auth1 connection method'],
      [2, 'Snapshotting current emailfake inbox messages'],
      [3, 'Sending OTP request through Windsurf auth1'],
      [5, 'Waiting for new OTP email event'],
      [8, 'Still watching inbox and polling fallback channel'],
      [12, 'If OTP email arrives, backend will verify automatically'],
      [18, 'Login can take longer when emailfake is slow'],
      [28, 'Still running. Keeping session request alive'],
    ];
    let index = 0;
    const start = Date.now();
    scheduledLogs[0] && addLog(scheduledLogs[0][1]);
    index = 1;
    logTimerRef.current = setInterval(() => {
      const seconds = Math.floor((Date.now() - start) / 1000);
      while (scheduledLogs[index] && seconds >= scheduledLogs[index][0]) {
        addLog(scheduledLogs[index][1]);
        index += 1;
      }
    }, 500);
  };

  const cancelProcessing = () => {
    if (abortRef.current) abortRef.current.abort();
    setProcessing(false);
    setStep('email');
    setError('');
    setStatusMessage('');
    addLog('Process canceled by user', 'warn');
    if (logTimerRef.current) clearInterval(logTimerRef.current);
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
    setLogs([]);
    setStatusMessage('Starting Windsurf login via Devin...');
    setStep('processing');
    setCurrentStep(1);
    startActivityLog(effectiveEmail);

    const abortController = new AbortController();
    abortRef.current = abortController;

    try {
      // Single API call handles everything:
      // check connections → scan inbox → send OTP → wait for OTP → verify → exchange for Windsurf session
      const resp = await fetch('/api/devin/windsurf-login', {
        signal: abortController.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: effectiveEmail, timeout: 300000 }),
      });
      const data = await resp.json();
      addLog(`API response received (${resp.status})`);

      if (!data.success) {
        addLog(data.error || 'Windsurf login failed', 'error');
        setError(data.error || 'Windsurf login failed');
        setProcessing(false);
        setStep('email');
        if (logTimerRef.current) clearInterval(logTimerRef.current);
        return;
      }

      setCurrentStep(4);
      addLog('OTP verified and Windsurf session token obtained', 'success');
      addLog('Fetching plan status, quota, usage, and API key', 'success');

      // Save account with full Windsurf data (session, plan, API key)
      const accountData = {
        email: effectiveEmail,
        password: '',
        type: data.planName || 'Devin',
        note: 'Logged in via Devin → Windsurf',
        name: data.name || effectiveEmail.split('@')[0],
        devinEmail: effectiveEmail,
        devinLinkedAt: new Date().toISOString(),
        windsurfSessionToken: data.sessionToken || '',
        windsurfAuth1Token: data.auth1Token || '',
        windsurfAccountId: data.accountId || '',
        windsurfOrgId: data.primaryOrgId || '',
        // Plan data
        credits: data.totalCredits ?? undefined,
        usedCredits: data.usedCredits ?? undefined,
        remainingCredits: data.remainingCredits ?? undefined,
        promptCredits: data.promptCredits ?? undefined,
        flowCredits: data.flowCredits ?? undefined,
        usage: data.usagePercentage ?? undefined,
        expiresAt: data.expiresAt || '',
        dailyQuotaRemainingPercent: data.dailyQuotaRemainingPercent ?? undefined,
        weeklyQuotaRemainingPercent: data.weeklyQuotaRemainingPercent ?? undefined,
        dailyQuotaResetAt: data.dailyQuotaResetAt || '',
        weeklyQuotaResetAt: data.weeklyQuotaResetAt || '',
        planStart: data.planStart || '',
        planEnd: data.planEnd || '',
        extraUsageBalance: data.extraUsageBalance ?? undefined,
        // API key data
        apiKey: data.apiKey || '',
        apiServerUrl: data.apiServerUrl || '',
        refreshToken: data.sessionToken || '',
      };

      setResultData(accountData);
      onSave(accountData);
      addLog('Account saved successfully', 'success');
      setStep('done');
    } catch (err) {
      if (err.name === 'AbortError') return;
      addLog(err instanceof Error ? err.message : 'Login failed', 'error');
      setError(err instanceof Error ? err.message : 'Login failed');
      setStep('email');
    }

    setProcessing(false);
    setStatusMessage('');
    if (logTimerRef.current) clearInterval(logTimerRef.current);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/45 p-4 backdrop-blur-sm">
      <div className="w-full max-w-5xl overflow-hidden rounded-2xl border border-black/8 bg-white shadow-[var(--shadow-ample-xl)]">
        <div className="flex items-center justify-between border-b border-black/8 bg-white/95 px-6 py-4">
          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">Devin bridge</div>
            <h2 className="text-xl font-bold tracking-[-0.02em] text-[#111111]">
            {step === 'done' ? 'Login Successful' : 'Login Windsurf via Devin'}
            </h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-[#6d6c6b] hover:bg-[#f4f3ef] hover:text-[#111111]">
            <X size={20} />
          </button>
        </div>

        <div className="no-scrollbar grid max-h-[78vh] grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4 p-6">
            {step === 'email' && (
              <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">
                  Devin Email (emailfake)
                </label>
                <div className="flex items-center gap-2">
                  <Mail size={16} className="text-[#6d6c6b]" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your-email@emailfake-domain.com"
                    className="ample-input h-11 w-full px-4 text-sm"
                    autoFocus
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-black/8 bg-[#f4f3ef] p-4 text-sm text-[#111111]">
                <p><strong>How this works:</strong></p>
                <ol className="list-inside list-decimal space-y-1 text-xs leading-5 text-[#6d6c6b]">
                  <li>Check email & send OTP via Windsurf auth1</li>
                  <li>Auto-detect OTP from emailfake inbox</li>
                  <li>Verify OTP → get auth1 token</li>
                  <li>Exchange for Windsurf session token</li>
                </ol>
              </div>

              {error && (
                <div className="rounded-xl border border-[#ffd7f0] bg-[#ffd7f0]/60 p-3 text-sm text-[#111111]">{error}</div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="ample-btn-light px-4 py-2 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processing || !email}
                  className="ample-btn-dark flex items-center gap-2 px-4 py-2 text-sm font-medium disabled:opacity-50"
                >
                  Login with Devin OTP
                </button>
              </div>
              </form>
            )}

            {step === 'processing' && (
              <div className="space-y-4 py-4">
              <div className="space-y-2">
                {[
                  { num: 1, label: 'Send OTP & wait for email' },
                  { num: 2, label: 'Verify OTP → auth1 token' },
                  { num: 3, label: 'Exchange for Windsurf session' },
                  { num: 4, label: 'Save account' },
                ].map(({ num, label }) => (
                  <div key={num} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${
                    currentStep === num ? 'bg-[#e2ddfd] text-[#2e2460] font-medium' :
                    currentStep > num ? 'bg-[#b7efb2] text-[#111111]' : 'text-[#6d6c6b]'
                  }`}>
                    {currentStep > num ? (
                      <svg className="h-5 w-5 shrink-0 text-[#47d096]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : currentStep === num ? (
                      <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[#2e2460] border-t-transparent" />
                    ) : (
                      <div className="h-5 w-5 shrink-0 rounded-full border-2 border-[#ecebea]" />
                    )}
                    <span>{label}</span>
                    {currentStep === num && currentStep === 1 && (
                      <span className="ml-auto font-mono text-xs text-[#2e2460]">{elapsed}s</span>
                    )}
                  </div>
                ))}
              </div>

              <div className="text-center">
                <p className="text-xs text-[#6d6c6b]">{getEffectiveEmail()}</p>
                <p className="mt-1 text-xs text-[#6d6c6b]/70">All steps are handled server-side</p>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={cancelProcessing}
                  className="ample-btn-light px-4 py-2 text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
              </div>
            )}

            {step === 'done' && (
              <>
              <div className="text-center py-4">
                <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#b7efb2]">
                  <svg className="h-8 w-8 text-[#111111]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="text-lg font-bold tracking-[-0.01em] text-[#111111]">Windsurf Login Successful</h3>
                <p className="mt-1 text-sm text-[#6d6c6b]">{getEffectiveEmail()}</p>
              </div>

              {resultData && (
                <div className="space-y-1 rounded-xl border border-black/8 bg-[#f4f3ef] p-3 text-xs text-[#6d6c6b]">
                  <p><strong>Type:</strong> {resultData.type || '-'}</p>
                  <p><strong>Credits:</strong> {resultData.credits ?? '-'} | <strong>Used:</strong> {resultData.usedCredits ?? '-'} | <strong>Remaining:</strong> {resultData.credits != null && resultData.usedCredits != null ? resultData.credits - resultData.usedCredits : '-'}</p>
                  <p><strong>Daily:</strong> {resultData.dailyQuotaRemainingPercent != null ? `${resultData.dailyQuotaRemainingPercent}% remaining` : '-'} | <strong>Weekly:</strong> {resultData.weeklyQuotaRemainingPercent != null ? `${resultData.weeklyQuotaRemainingPercent}% remaining` : '-'}</p>
                  <p><strong>Usage:</strong> {resultData.usage != null ? `${resultData.usage}%` : '-'} | <strong>Expiry:</strong> {resultData.expiresAt ? new Date(resultData.expiresAt).toLocaleDateString('en-US') : '-'}</p>
                  <p><strong>API Key:</strong> {resultData.apiKey ? '✓ obtained' : '✗'} | <strong>Session:</strong> {resultData.windsurfSessionToken ? '✓' : '✗'}</p>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="ample-btn-dark px-4 py-2 text-sm font-medium"
                >
                  Done
                </button>
              </div>
              </>
            )}
          </div>

          <div className="border-t border-black/8 bg-[#272625] p-4 text-white lg:border-l lg:border-t-0">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">Screen logs</div>
                <div className="text-sm font-bold tracking-[-0.01em]">Activity stream</div>
              </div>
              <div className={`h-2.5 w-2.5 rounded-full ${processing ? 'animate-pulse bg-[#99fff9]' : step === 'done' ? 'bg-[#b7efb2]' : 'bg-white/30'}`} />
            </div>

            <div className="no-scrollbar h-[420px] overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-3 font-mono text-[11px] leading-5">
              {logs.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-white/45">
                  <div className="mb-2 rounded-full border border-white/10 px-3 py-1 text-[10px] uppercase tracking-[0.18em]">Idle</div>
                  <p>Logs will appear here when the login flow starts.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {logs.map((log, index) => (
                    <div key={`${log.time}-${index}`} className="grid grid-cols-[68px_10px_1fr] gap-2">
                      <span className="text-white/35">{log.time}</span>
                      <span className={
                        log.level === 'success' ? 'text-[#b7efb2]' :
                        log.level === 'error' ? 'text-[#ffd7f0]' :
                        log.level === 'warn' ? 'text-[#ffef99]' : 'text-[#99fff9]'
                      }>
                        ●
                      </span>
                      <span className={
                        log.level === 'success' ? 'text-[#b7efb2]' :
                        log.level === 'error' ? 'text-[#ffd7f0]' :
                        log.level === 'warn' ? 'text-[#ffef99]' : 'text-white/80'
                      }>
                        {log.message}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-5 text-white/60">
              Backend flow runs in one API call. These logs mirror expected milestones while the server scans inbox, verifies OTP, exchanges session, and fetches usage data.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
