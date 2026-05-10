import { useEffect } from 'react';
import { CheckCircle, XCircle, Info, X } from 'lucide-react';

const icons = {
  success: CheckCircle,
  error: XCircle,
  info: Info,
};

const colors = {
  success: 'bg-[#b7efb2] border-black/8 text-[#111111]',
  error: 'bg-[#ffd7f0] border-black/8 text-[#111111]',
  info: 'bg-[#e2ddfd] border-black/8 text-[#2e2460]',
};

const iconColors = {
  success: 'text-[#111111]',
  error: 'text-[#e16540]',
  info: 'text-[#2e2460]',
};

export default function Toast({ message, type = 'info', onClose, duration = 3000 }) {
  useEffect(() => {
    if (duration > 0) {
      const timer = setTimeout(onClose, duration);
      return () => clearTimeout(timer);
    }
  }, [duration, onClose]);

  const Icon = icons[type];

  return (
    <div
      className={`fixed right-4 top-4 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 shadow-[var(--shadow-ample-xl)] ${colors[type]}`}
    >
      <Icon size={20} className={iconColors[type]} />
      <span className="text-sm font-medium">{message}</span>
      <button onClick={onClose} className="rounded-lg p-1 hover:bg-black/5">
        <X size={16} />
      </button>
    </div>
  );
}
