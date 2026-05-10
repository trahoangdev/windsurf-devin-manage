import { useState } from 'react';
import { X } from 'lucide-react';

function formatDateTime(value) {
  return value ? new Date(value).toLocaleString('en-US') : '-';
}

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString('en-US') : '-';
}

function getInitialFormData(account) {
  if (account) {
    return {
      email: account.email || '',
      password: account.password || '',
      apiKey: account.apiKey || '',
      note: account.note || '',
    };
  }
  return {
    email: '',
    password: '',
    apiKey: '',
    note: '',
  };
}

export default function AccountModal({ account, onClose, onSave, mode = 'add' }) {
  const [formData, setFormData] = useState(() => getInitialFormData(account));
  const isViewMode = mode === 'view';

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/45 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-black/8 bg-white shadow-[var(--shadow-ample-xl)]">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-black/8 bg-white/95 px-6 py-4 backdrop-blur">
          <h2 className="text-xl font-bold tracking-[-0.02em] text-[#111111]">
            {isViewMode ? 'Account Details' : account ? 'Edit Account' : 'Add Account'}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-[#6d6c6b] hover:bg-[#f4f3ef] hover:text-[#111111]"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* Email */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">
              Email {!isViewMode && '*'}
            </label>
            <input
              type="email"
              required={!isViewMode}
              readOnly={isViewMode}
              value={formData.email}
              onChange={(e) => handleChange('email', e.target.value)}
              className={`ample-input h-11 w-full px-4 text-sm ${isViewMode ? 'cursor-default bg-[#f4f3ef]' : ''}`}
              placeholder="example@email.com"
            />
          </div>

          {/* Password */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">
              Password {!isViewMode && '*'}
            </label>
            <input
              type="text"
              required={!isViewMode}
              readOnly={isViewMode}
              value={formData.password}
              onChange={(e) => handleChange('password', e.target.value)}
              className={`ample-input h-11 w-full px-4 text-sm ${isViewMode ? 'cursor-default bg-[#f4f3ef]' : ''}`}
              placeholder="Password"
            />
          </div>

          {/* API Key (optional) */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">
              API Key <span className="font-normal normal-case tracking-normal text-[#6d6c6b]">(optional)</span>
            </label>
            <input
              type="text"
              readOnly={isViewMode}
              value={formData.apiKey}
              onChange={(e) => handleChange('apiKey', e.target.value)}
              className={`ample-input h-11 w-full px-4 text-sm ${isViewMode ? 'cursor-default bg-[#f4f3ef]' : ''}`}
              placeholder="API Key"
            />
          </div>

          {/* Show more read-only information in view mode */}
          {isViewMode && account && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">Type</label>
                  <div className="rounded-xl border border-black/8 bg-[#f4f3ef] px-3 py-2 text-[#111111]">
                    {account.type || '-'}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">Credits</label>
                  <div className="rounded-xl border border-black/8 bg-[#f4f3ef] px-3 py-2 text-[#111111]">
                    {account.credits !== undefined ? account.credits : '-'}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">Used</label>
                  <div className="rounded-xl border border-black/8 bg-[#f4f3ef] px-3 py-2 text-[#111111]">
                    {account.usedCredits !== undefined ? account.usedCredits : '-'}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">Usage</label>
                  <div className="rounded-xl border border-black/8 bg-[#f4f3ef] px-3 py-2 text-[#111111]">
                    {account.usage !== undefined ? `${account.usage}%` : '-'}
                  </div>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">Expiry Date</label>
                <div className="rounded-xl border border-black/8 bg-[#f4f3ef] px-3 py-2 text-[#111111]">
                  {formatDate(account.expiresAt)}
                </div>
              </div>
              <div className="space-y-3 rounded-xl border border-black/8 bg-[radial-gradient(386.06%_162.79%_at_-13.1926%_-17.1008%,rgba(232,64,13,0.20)_0%,rgba(255,238,216,0.55)_26.1559%,rgba(208,178,255,0.42)_84.1533%)] p-4">
                <div className="font-bold tracking-[-0.01em] text-[#111111]">Windsurf Usage Summary</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Daily quota</label>
                    <div className="px-3 py-2 bg-white border border-orange-100 rounded-lg text-gray-700">
                      {account.dailyQuotaRemainingPercent !== undefined ? `${account.dailyQuotaRemainingPercent}% remaining` : '-'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Weekly quota</label>
                    <div className="px-3 py-2 bg-white border border-orange-100 rounded-lg text-gray-700">
                      {account.weeklyQuotaRemainingPercent !== undefined ? `${account.weeklyQuotaRemainingPercent}% remaining` : '-'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Daily reset</label>
                    <div className="px-3 py-2 bg-white border border-orange-100 rounded-lg text-gray-700 text-xs">
                      {formatDateTime(account.dailyQuotaResetAt)}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Weekly reset</label>
                    <div className="px-3 py-2 bg-white border border-orange-100 rounded-lg text-gray-700 text-xs">
                      {formatDateTime(account.weeklyQuotaResetAt)}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Prompt credits</label>
                    <div className="px-3 py-2 bg-white border border-orange-100 rounded-lg text-gray-700">
                      {account.promptCredits !== undefined ? account.promptCredits : '-'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Flow credits</label>
                    <div className="px-3 py-2 bg-white border border-orange-100 rounded-lg text-gray-700">
                      {account.flowCredits !== undefined ? account.flowCredits : '-'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Plan start</label>
                    <div className="px-3 py-2 bg-white border border-orange-100 rounded-lg text-gray-700 text-xs">
                      {formatDateTime(account.planStart)}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Plan end</label>
                    <div className="px-3 py-2 bg-white border border-orange-100 rounded-lg text-gray-700 text-xs">
                      {formatDateTime(account.planEnd || account.expiresAt)}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-gray-600 mb-1">Extra usage balance available</label>
                    <div className="px-3 py-2 bg-white border border-orange-100 rounded-lg text-gray-700">
                      {account.extraUsageBalance !== undefined ? `$${Number(account.extraUsageBalance).toFixed(2)}` : '-'}
                    </div>
                  </div>
                </div>
              </div>
              {account.refreshToken && (
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">Refresh Token</label>
                  <div className="max-h-20 overflow-y-auto break-all rounded-xl border border-black/8 bg-[#f4f3ef] px-3 py-2 font-mono text-xs text-[#111111]">
                    {account.refreshToken}
                  </div>
                </div>
              )}
              {account.devinEmail && (
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">Devin Email</label>
                  <div className="rounded-xl border border-black/8 bg-[#f4f3ef] px-3 py-2 text-[#111111]">
                    {account.devinEmail}
                  </div>
                </div>
              )}
              {account.devinLinkedAt && (
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">Devin Linked At</label>
                  <div className="rounded-xl border border-black/8 bg-[#f4f3ef] px-3 py-2 text-[#111111]">
                    {new Date(account.devinLinkedAt).toLocaleString('en-US')}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Note */}
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-[0.14em] text-[#6d6c6b]">
              Note <span className="font-normal normal-case tracking-normal text-[#6d6c6b]">(optional)</span>
            </label>
            <input
              type="text"
              readOnly={isViewMode}
              value={formData.note}
              onChange={(e) => handleChange('note', e.target.value)}
              className={`ample-input h-11 w-full px-4 text-sm ${isViewMode ? 'cursor-default bg-[#f4f3ef]' : ''}`}
              placeholder="Notes"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="ample-btn-light px-4 py-2 text-sm font-medium"
            >
              {isViewMode ? 'Close' : 'Cancel'}
            </button>
            {!isViewMode && (
              <button
                type="submit"
                className="ample-btn-dark px-4 py-2 text-sm font-medium"
              >
                {account ? 'Save' : 'Add'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
