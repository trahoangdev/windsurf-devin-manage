import {
  RefreshCw,
  Key,
  Eye,
  Zap,
  Download,
  CreditCard,
  Mail,
  Lock,
  Code,
  Copy,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const commonItems = [
  { id: 'refreshToken', label: 'Refresh Token', icon: RefreshCw, color: 'text-[#328efa]' },
  { id: 'editPassword', label: 'Edit Local Password', icon: Key, color: 'text-gray-600' },
  { id: 'viewDetails', label: 'View Details', icon: Eye, color: 'text-gray-600' },
  { id: 'refreshPoints', label: 'Refresh Credits', icon: Zap, color: 'text-gray-600' },
  { id: 'exportAccount', label: 'Export Account', icon: Download, color: 'text-gray-600' },
  { id: 'getCardLink', label: 'Get Card Link', icon: CreditCard, color: 'text-[#47d096]' },
  { divider: true },
];

const devinItems = [
  { id: 'refreshToken', label: 'Refresh Devin Token', icon: RefreshCw, color: 'text-[#2e2460]' },
  { id: 'openUsage', label: 'Open Usage Page', icon: CreditCard, color: 'text-[#e16540]' },
  { id: 'viewDetails', label: 'View Details', icon: Eye, color: 'text-gray-600' },
  { divider: true },
];

const copyItems = [
  { id: 'copyEmail', label: 'Copy Email', icon: Mail, color: 'text-gray-600' },
  { id: 'copyPassword', label: 'Copy Password', icon: Lock, color: 'text-gray-600' },
  { id: 'copyApiKey', label: 'Copy API Key', icon: Code, color: 'text-gray-600' },
  { id: 'copyToken', label: 'Copy Token', icon: Copy, color: 'text-gray-600' },
  { divider: true },
];

const deleteItem = { id: 'delete', label: 'Delete Account', icon: Trash2, color: 'text-red-500' };

export default function ActionMenu({ account, onClose, onAction }) {
  const menuRef = useRef(null);
  const [position, setPosition] = useState({ top: 0, right: 0 });

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        onClose();
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  useEffect(() => {
    if (menuRef.current) {
      const parent = menuRef.current.parentElement;
      if (parent) {
        const rect = parent.getBoundingClientRect();
        const menuHeight = 400;
        const viewportHeight = window.innerHeight;
        
        let top = rect.bottom + 4;
        if (top + menuHeight > viewportHeight) {
          top = Math.max(10, viewportHeight - menuHeight - 10);
        }
        
        setPosition({
          top,
          right: window.innerWidth - rect.right,
        });
      }
    }
  }, []);

  const handleClick = (actionId) => {
    onAction(actionId, account);
    onClose();
  };

  const isDevin = account.devinEmail || account.windsurfSessionToken || account.type?.toLowerCase() === 'devin';
  const menuItems = isDevin ? [...devinItems, ...copyItems, deleteItem] : [...commonItems, ...copyItems, deleteItem];

  return (
    <div
      ref={menuRef}
      className="fixed z-50 max-h-96 w-56 overflow-y-auto rounded-xl border border-black/8 bg-white/95 py-2 shadow-[var(--shadow-ample-xl)] backdrop-blur"
      style={{ top: position.top, right: position.right }}
    >
      {menuItems.map((item, index) =>
        item.divider ? (
          <div key={index} className="border-t border-gray-100 my-1" />
        ) : (
          <button
            key={item.id}
            onClick={() => handleClick(item.id)}
            className={`mx-1.5 flex w-[calc(100%-12px)] items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-[#f4f3ef] ${item.color}`}
          >
            <item.icon size={14} />
            {item.label}
          </button>
        )
      )}
    </div>
  );
}
