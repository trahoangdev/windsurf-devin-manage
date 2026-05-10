import { useState } from 'react';
import { Eye, EyeOff, MoreVertical } from 'lucide-react';
import ActionMenu from './ActionMenu';

const GROUP_ORDER = ['Pro', 'Enterprise', 'Teams', 'Trial', 'Free', 'Devin', 'Other'];

const GROUP_COLORS = {
  Pro: { bg: 'bg-[#e2ddfd]', text: 'text-[#2e2460]', border: 'border-l-[#2e2460]' },
  Enterprise: { bg: 'bg-[#ffd7f0]', text: 'text-[#111111]', border: 'border-l-[#e16540]' },
  Teams: { bg: 'bg-[#ffef99]', text: 'text-[#111111]', border: 'border-l-[#fbc768]' },
  Trial: { bg: 'bg-[#b7efb2]', text: 'text-[#111111]', border: 'border-l-[#47d096]' },
  Free: { bg: 'bg-[#f4f3ef]', text: 'text-[#6d6c6b]', border: 'border-l-[#6d6c6b]' },
  Devin: { bg: 'bg-[#e2ddfd]', text: 'text-[#2e2460]', border: 'border-l-[#2e2460]' },
  Other: { bg: 'bg-[#f4f3ef]', text: 'text-[#6d6c6b]', border: 'border-l-[#ecebea]' },
};

function getTokenStatus(account) {
  if (!account.apiKey) {
    return { text: 'Not Retrieved', color: 'bg-[#f4f3ef] text-[#6d6c6b]' };
  }
  if (!account.refreshToken) {
    return { text: 'Incomplete', color: 'bg-[#ffef99] text-[#111111]' };
  }
  return { text: 'OK', color: 'bg-[#b7efb2] text-[#111111]' };
}

function AccountRow({ account, index, onAction }) {
  const [showPassword, setShowPassword] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const tokenStatus = getTokenStatus(account);
  const usage = account.usage !== undefined ? `${account.usage}%` : '-';
  const expiryDate = account.expiresAt
    ? new Date(account.expiresAt).toLocaleDateString('en-US')
    : '-';

  return (
    <tr className="border-b border-black/5 transition-colors hover:bg-[#f4f3ef]/70">
      <td className="px-4 py-4 text-sm text-[#6d6c6b]">{index}</td>
      <td className="px-4 py-4 text-sm font-medium text-[#111111]">{account.email}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm text-[#6d6c6b]">
            {showPassword ? account.password : '••••••'}
          </span>
          <button
            onClick={() => setShowPassword(!showPassword)}
            className="rounded-lg p-1 text-[#6d6c6b] hover:bg-[#f4f3ef] hover:text-[#111111]"
          >
            {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>
      </td>
      <td className="px-4 py-3">
        <span className="rounded-full bg-[#f4f3ef] px-2.5 py-1 text-xs font-medium text-[#111111]">{account.type || '-'}</span>
      </td>
      <td className="px-4 py-4 text-center text-sm text-[#111111]">
        {account.credits !== undefined ? account.credits : '-'}
      </td>
      <td className="px-4 py-4 text-center text-sm text-[#111111]">
        {account.usedCredits !== undefined ? account.usedCredits : '-'}
      </td>
      <td className="px-4 py-4 text-center text-sm text-[#111111]">
        {account.credits !== undefined && account.usedCredits !== undefined
          ? account.credits - account.usedCredits
          : '-'}
      </td>
      <td className="px-4 py-4 text-center">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            account.usage > 80
              ? 'bg-[#ffd7f0] text-[#111111]'
              : account.usage > 50
              ? 'bg-[#ffef99] text-[#111111]'
              : 'bg-[#b7efb2] text-[#111111]'
          }`}
        >
          {usage}
        </span>
      </td>
      <td className="px-4 py-4 text-sm text-[#6d6c6b]">{expiryDate}</td>
      <td className="px-4 py-4">
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tokenStatus.color}`}>Token {tokenStatus.text}</span>
      </td>
      <td className="max-w-32 truncate px-4 py-4 text-sm text-[#6d6c6b]">
        {account.note || '-'}
      </td>
      <td className="relative px-4 py-4">
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="rounded-lg p-2 text-[#6d6c6b] hover:bg-[#f4f3ef] hover:text-[#111111]"
        >
          <MoreVertical size={16} />
        </button>
        {menuOpen && (
          <ActionMenu
            account={account}
            onClose={() => setMenuOpen(false)}
            onAction={onAction}
          />
        )}
      </td>
    </tr>
  );
}

function AccountGroup({ type, accounts, startIndex, onAction }) {
  if (accounts.length === 0) return null;

  const colors = GROUP_COLORS[type] || GROUP_COLORS.Other;

  return (
    <>
      <tr>
        <td
          colSpan={12}
          className={`border-l-4 px-4 py-2.5 ${colors.bg} ${colors.text} ${colors.border}`}
        >
          <span className="text-xs font-bold uppercase tracking-[0.16em]">{type}</span>
          <span className="ml-2 text-xs opacity-70">({accounts.length})</span>
        </td>
      </tr>
      {accounts.map((account, idx) => (
        <AccountRow
          key={account.id}
          account={account}
          index={startIndex + idx + 1}
          onAction={onAction}
        />
      ))}
    </>
  );
}

export default function AccountTable({ groupedAccounts, onAction }) {
  // Precompute the starting index for each group
  const startIndices = {};
  let idx = 0;
  GROUP_ORDER.forEach((type) => {
    startIndices[type] = idx;
    idx += (groupedAccounts[type] || []).length;
  });

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-black/8 bg-[#f4f3ef]">
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              ID
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Email
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Password
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Type
            </th>
            <th className="px-4 py-3 text-center text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Credits
            </th>
            <th className="px-4 py-3 text-center text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Used
            </th>
            <th className="px-4 py-3 text-center text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Remaining
            </th>
            <th className="px-4 py-3 text-center text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Usage
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Expiry Date
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              TOKEN
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Note
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.18em] text-[#6d6c6b]">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {GROUP_ORDER.map((type) => (
            <AccountGroup
              key={type}
              type={type}
              accounts={groupedAccounts[type] || []}
              startIndex={startIndices[type]}
              onAction={onAction}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
