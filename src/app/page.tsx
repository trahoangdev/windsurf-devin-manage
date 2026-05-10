'use client';

import { useState, useCallback, useRef } from 'react';
import { Plus, Download, Upload, RefreshCw, Search, Bot } from 'lucide-react';
import AccountTable from '@/components/AccountTable';
import AccountModal from '@/components/AccountModal';
import DevinLogin from '@/components/DevinLogin';
import Toast from '@/components/Toast';
import { Storage, Account } from '@/lib/storage';
import { AccountApi } from '@/lib/accountApi';

function getAccountsByType(accounts: Account[]) {
  const grouped: Record<string, Account[]> = {
    Pro: [],
    Enterprise: [],
    Teams: [],
    Trial: [],
    Free: [],
    Devin: [],
    Other: [],
  };

  accounts.forEach((account) => {
    const type = (account.type || '').toLowerCase().trim();
    if (!type || type === '-') {
      grouped.Other.push(account);
    } else if (type.includes('pro')) {
      grouped.Pro.push(account);
    } else if (type.includes('enterprise')) {
      grouped.Enterprise.push(account);
    } else if (type.includes('team')) {
      grouped.Teams.push(account);
    } else if (type.includes('trial')) {
      grouped.Trial.push(account);
    } else if (type.includes('free')) {
      grouped.Free.push(account);
    } else if (type.includes('devin')) {
      grouped.Devin.push(account);
    } else {
      grouped.Other.push(account);
    }
  });

  return grouped;
}

export default function Home() {
  const [accounts, setAccounts] = useState<Account[]>(() => Storage.getAccounts().accounts || []);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [modalMode, setModalMode] = useState<'add' | 'edit' | 'view'>('add');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [devinModalOpen, setDevinModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const filteredAccounts = accounts.filter(
    (acc) =>
      acc.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      acc.note?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const groupedAccounts = getAccountsByType(filteredAccounts);
  const tokenReadyCount = accounts.filter((account) => account.apiKey && account.refreshToken).length;
  const totalCredits = accounts.reduce((sum, account) => sum + (account.credits || 0), 0);
  const averageUsage = accounts.length
    ? Math.round(accounts.reduce((sum, account) => sum + (account.usage || 0), 0) / accounts.length)
    : 0;

  const handleAddAccount = async (accountData: Partial<Account>) => {
    const result = Storage.addAccount(accountData);
    if (result.success) {
      setAccounts(Storage.getAccounts().accounts || []);
      setModalOpen(false);
      showToast('Account added successfully');
    } else {
      showToast(result.error || 'Failed to add account', 'error');
    }
  };

  const handleUpdateAccount = async (accountData: Partial<Account>) => {
    const result = Storage.updateAccount(accountData);
    if (result.success) {
      setAccounts(Storage.getAccounts().accounts || []);
      setModalOpen(false);
      showToast('Account updated successfully');
    } else {
      showToast(result.error || 'Failed to update account', 'error');
    }
  };

  const handleDeleteAccount = async (id: string) => {
    if (!confirm('Are you sure you want to delete this account?')) return;
    const result = Storage.deleteAccount(id);
    if (result.success) {
      setAccounts(Storage.getAccounts().accounts || []);
      showToast('Account deleted');
    } else {
      showToast(result.error || 'Failed to delete account', 'error');
    }
  };

  const handleRefreshAccount = async (account: Account) => {
    // Devin accounts: use windsurfSessionToken for plan status
    if (account.windsurfSessionToken) {
      showToast('Refreshing Devin account...', 'info');
      try {
        const planResp = await fetch('/api/plan-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ auth_token: account.windsurfSessionToken }),
        });
        const planData = await planResp.json();
        if (!planResp.ok) {
          showToast(`Refresh failed: ${planData.error || planData.details}`, 'error');
          return;
        }
        const ps = planData.planStatus || planData;
        const promptCredits = Math.round((ps.availablePromptCredits || 0) / 100);
        const flowCredits = Math.round((ps.availableFlowCredits || 0) / 100);
        const totalCredits = promptCredits + flowCredits;
        const dailyRemaining = ps.dailyQuotaRemainingPercent ?? 100;
        const weeklyRemaining = ps.weeklyQuotaRemainingPercent ?? 100;
        const usagePercentage = Math.round(100 - dailyRemaining);
        const usedCredits = Math.round(totalCredits * (100 - dailyRemaining) / 100);
        const dailyQuotaResetAt = ps.dailyQuotaResetAt || (ps.dailyQuotaResetAtUnix ? new Date(Number(ps.dailyQuotaResetAtUnix) * 1000).toISOString() : undefined);
        const weeklyQuotaResetAt = ps.weeklyQuotaResetAt || (ps.weeklyQuotaResetAtUnix ? new Date(Number(ps.weeklyQuotaResetAtUnix) * 1000).toISOString() : undefined);

        const updatedData: Partial<Account> = {
          id: account.id,
          type: ps.planInfo?.planName || account.type || 'Devin',
          credits: totalCredits,
          usedCredits,
          remainingCredits: totalCredits - usedCredits,
          promptCredits,
          flowCredits,
          usage: usagePercentage,
          expiresAt: ps.planEnd || ps.expiresAt || undefined,
          dailyQuotaRemainingPercent: dailyRemaining,
          weeklyQuotaRemainingPercent: weeklyRemaining,
          dailyQuotaResetAt,
          weeklyQuotaResetAt,
          planStart: ps.planStart || undefined,
          planEnd: ps.planEnd || undefined,
          extraUsageBalance: ps.extraUsageBalance ?? ps.extraUsageBalanceUsd ?? 0,
        };

        Storage.updateAccount(updatedData);
        setAccounts(Storage.getAccounts().accounts || []);
        showToast(`Refresh successful! Type: ${updatedData.type}, Credits: ${updatedData.credits}`);
      } catch (error) {
        showToast(`Refresh failed: ${(error as Error).message}`, 'error');
      }
      return;
    }

    // Devin accounts without session token: re-login via windsurf-login
    if (account.devinEmail && !account.windsurfSessionToken) {
      showToast('Re-logging in via Devin to get Windsurf session...', 'info');
      try {
        const resp = await fetch('/api/devin/windsurf-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: account.devinEmail, timeout: 300000 }),
        });
        const data = await resp.json();
        if (!data.success) {
          showToast(`Re-login failed: ${data.error}`, 'error');
          return;
        }
        const updatedData: Partial<Account> = {
          id: account.id,
          type: data.planName || account.type || 'Devin',
          credits: data.totalCredits ?? 0,
          usedCredits: data.usedCredits ?? 0,
          remainingCredits: data.remainingCredits ?? undefined,
          promptCredits: data.promptCredits ?? undefined,
          flowCredits: data.flowCredits ?? undefined,
          usage: data.usagePercentage ?? 0,
          expiresAt: data.expiresAt || undefined,
          dailyQuotaRemainingPercent: data.dailyQuotaRemainingPercent ?? undefined,
          weeklyQuotaRemainingPercent: data.weeklyQuotaRemainingPercent ?? undefined,
          dailyQuotaResetAt: data.dailyQuotaResetAt || '',
          weeklyQuotaResetAt: data.weeklyQuotaResetAt || '',
          planStart: data.planStart || '',
          planEnd: data.planEnd || '',
          extraUsageBalance: data.extraUsageBalance ?? undefined,
          apiKey: data.apiKey || account.apiKey || '',
          apiServerUrl: data.apiServerUrl || account.apiServerUrl || '',
          name: data.name || account.name || '',
          refreshToken: data.sessionToken || '',
          windsurfSessionToken: data.sessionToken || '',
          windsurfAuth1Token: data.auth1Token || '',
          windsurfAccountId: data.accountId || '',
          windsurfOrgId: data.primaryOrgId || '',
        };
        Storage.updateAccount(updatedData);
        setAccounts(Storage.getAccounts().accounts || []);
        showToast(`Refresh successful! Type: ${updatedData.type}, Credits: ${updatedData.credits}`);
      } catch (error) {
        showToast(`Re-login failed: ${(error as Error).message}`, 'error');
      }
      return;
    }

    if (!account.refreshToken && !account.password) {
      showToast('This account is missing both refreshToken and password, so it cannot be refreshed', 'error');
      return;
    }

    showToast('Refreshing account information...', 'info');

    try {
      let result;
      if (!account.refreshToken) {
        result = await AccountApi.loginAndGetToken(account.email, account.password);
      } else {
        result = await AccountApi.queryAccount(account);
      }

      if (result.success) {
        const r = result as any;
        const updatedData: Partial<Account> = {
          id: account.id,
          type: r.planName || account.type || '-',
          credits: r.totalCredits || 0,
          usedCredits: r.usedCredits || 0,
          usage: r.usagePercentage || 0,
          expiresAt: r.expiresAt || undefined,
        };

        // Handle newTokenData returned by queryAccount
        if (r.newTokenData) {
          updatedData.idToken = r.newTokenData.idToken;
          updatedData.idTokenExpiresAt = r.newTokenData.idTokenExpiresAt;
          updatedData.refreshToken = r.newTokenData.refreshToken;
        }
        // Handle fields returned directly by loginAndGetToken
        if (r.refreshToken) updatedData.refreshToken = r.refreshToken;
        if (r.idToken) updatedData.idToken = r.idToken;
        if (r.idTokenExpiresAt) updatedData.idTokenExpiresAt = r.idTokenExpiresAt;
        if (r.apiKey) updatedData.apiKey = r.apiKey;
        if (r.name) updatedData.name = r.name;

        Storage.updateAccount(updatedData);
        setAccounts(Storage.getAccounts().accounts || []);
        showToast(`Refresh successful! Type: ${updatedData.type}, Credits: ${updatedData.credits}`);
      } else {
        showToast(`Refresh failed: ${result.error}`, 'error');
      }
    } catch (error) {
      showToast(`Refresh failed: ${(error as Error).message}`, 'error');
    }
  };

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied to clipboard`);
    } catch {
      showToast('Copy failed', 'error');
    }
  };

  const handleAction = (action: string, account: Account) => {
    switch (action) {
      case 'copyEmail':
        copyToClipboard(account.email, 'Email');
        break;
      case 'copyPassword':
        copyToClipboard(account.password, 'Password');
        break;
      case 'copyApiKey':
        if (account.apiKey) copyToClipboard(account.apiKey, 'API Key');
        else showToast('This account does not have an API Key', 'error');
        break;
      case 'copyRefreshToken':
        if (account.refreshToken) copyToClipboard(account.refreshToken, 'Refresh Token');
        else showToast('This account does not have a Refresh Token', 'error');
        break;
      case 'copyToken':
        if (account.idToken) copyToClipboard(account.idToken, 'Token');
        else showToast('This account does not have a Token', 'error');
        break;
      case 'viewDetails':
        setEditingAccount(account);
        setModalMode('view');
        setModalOpen(true);
        break;
      case 'openUsage':
        window.open('https://windsurf.com/subscription/usage', '_blank', 'noopener,noreferrer');
        break;
      case 'edit':
        setEditingAccount(account);
        setModalMode('edit');
        setModalOpen(true);
        break;
      case 'refreshToken':
      case 'refreshCredits':
      case 'refreshPoints':
        handleRefreshAccount(account);
        break;
      case 'delete':
        handleDeleteAccount(account.id);
        break;
    }
  };

  const handleDevinSave = (accountData: Partial<Account>) => {
    const result = Storage.addAccount(accountData);
    if (result.success) {
      setAccounts(Storage.getAccounts().accounts || []);
      setDevinModalOpen(false);
      showToast('Devin account logged in via OTP');
    } else {
      showToast(result.error || 'Failed to login Devin account', 'error');
    }
  };

  const handleExport = () => {
    const result = Storage.exportAccounts(accounts);
    if (result.success) {
      showToast('Export successful');
    } else {
      showToast(result.error || 'Export failed', 'error');
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const result = await Storage.importAccounts(file);
    if (result.success) {
      setAccounts(Storage.getAccounts().accounts || []);
      showToast(`Import successful! Imported ${result.importedCount}, skipped ${result.skippedCount}`);
    } else {
      showToast(result.error || 'Import failed', 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="ample-page min-h-screen text-[#111111]">
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        <div className="mb-6 overflow-hidden rounded-2xl border border-black/8 bg-white/80 p-5 shadow-[var(--shadow-ample-float)] backdrop-blur">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="mb-3 inline-flex items-center rounded-full bg-[#272625] px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-white">
                Account Operations
              </div>
              <h1 className="text-[clamp(2rem,4vw,3.5rem)] font-black leading-none tracking-[-0.04em] text-[#111111]">
                Windsurf Account Manager
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[#6d6c6b]">
                Manage tokens, quota, usage signals, and Devin-powered Windsurf sessions from one crisp control surface.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:min-w-[420px]">
              <div className="rounded-xl bg-[#f4f3ef] p-4">
                <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#6d6c6b]">Accounts</div>
                <div className="mt-2 text-2xl font-black tracking-[-0.04em]">{accounts.length}</div>
              </div>
              <div className="rounded-xl bg-[#e2ddfd] p-4">
                <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#2e2460]">Tokens OK</div>
                <div className="mt-2 text-2xl font-black tracking-[-0.04em]">{tokenReadyCount}</div>
              </div>
              <div className="rounded-xl bg-[#b7efb2] p-4">
                <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#111111]">Usage</div>
                <div className="mt-2 text-2xl font-black tracking-[-0.04em]">{averageUsage}%</div>
              </div>
            </div>
          </div>
        </div>

        <div className="ample-card overflow-hidden">
          <div className="border-b border-black/8 px-5 py-4">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-[-0.02em] text-[#111111]">Account inventory</h2>
                <p className="mt-1 text-xs text-[#6d6c6b]">{filteredAccounts.length} visible · {totalCredits} detected credits</p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center xl:justify-end">
                <div className="relative min-w-[260px]">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6d6c6b]" size={16} />
                  <input
                    type="text"
                    placeholder="Search email or note..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="ample-input h-11 w-full pl-10 pr-4 text-sm"
                  />
                </div>
                <button
                  onClick={() => {
                    setEditingAccount(null);
                    setModalMode('add');
                    setModalOpen(true);
                  }}
                  className="ample-btn-dark flex h-11 items-center gap-2 px-4 text-sm font-medium"
                >
                  <Plus size={16} />
                  Add
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="ample-btn-light flex h-11 items-center gap-2 px-4 text-sm font-medium"
                >
                  <Upload size={16} />
                  Import
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleImport}
                  className="hidden"
                />
                <button
                  onClick={handleExport}
                  className="ample-btn-light flex h-11 items-center gap-2 px-4 text-sm font-medium"
                >
                  <Download size={16} />
                  Export
                </button>
                <button
                  onClick={() => setDevinModalOpen(true)}
                  className="flex h-11 items-center gap-2 rounded-lg bg-[radial-gradient(386.06%_162.79%_at_-13.1926%_-17.1008%,rgb(232,64,13)_0%,rgb(255,238,216)_26.1559%,rgb(208,178,255)_84.1533%)] px-4 text-sm font-bold text-[#111111] shadow-[var(--shadow-ample-float)] transition-transform hover:-translate-y-0.5"
                >
                  <Bot size={16} />
                  Devin Login
                </button>
                <button
                  onClick={() => {
                    accounts.forEach((acc) => handleRefreshAccount(acc));
                  }}
                  className="ample-btn-light flex h-11 items-center gap-2 px-4 text-sm font-medium"
                >
                  <RefreshCw size={16} />
                  Refresh All
                </button>
              </div>
            </div>
          </div>
          <AccountTable groupedAccounts={groupedAccounts} onAction={handleAction} />
        </div>
      </div>

      {modalOpen && (
        <AccountModal
          mode={modalMode}
          account={editingAccount}
          onClose={() => setModalOpen(false)}
          onSave={modalMode === 'add' ? handleAddAccount : handleUpdateAccount}
        />
      )}

      {devinModalOpen && (
        <DevinLogin
          onClose={() => setDevinModalOpen(false)}
          onSave={handleDevinSave}
        />
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
