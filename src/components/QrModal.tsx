import { Check, Copy, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { buildJoinUrl } from '../lib/ids';

interface QrModalProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  connectedCount?: number;
}

export function QrModal({ open, onClose, roomCode, connectedCount }: QrModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;
  const joinUrl = buildJoinUrl(roomCode);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback prompt
      window.prompt('Copy this invite link:', joinUrl);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-pop-in safe-bottom w-full max-w-sm rounded-t-3xl bg-[#fefaf3] p-6 text-center shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-red-900">Invite Friends</h2>
          <button
            onClick={onClose}
            aria-label="Close invite modal"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-200/70 text-stone-700 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-sm text-stone-600">
          Open the iPhone Camera app and point it here to join instantly!
        </p>

        <div className="mx-auto inline-flex rounded-3xl border-4 border-white bg-white p-4 shadow-md">
          <QRCodeSVG
            value={joinUrl}
            size={210}
            level="M"
            fgColor="#1c1917"
            bgColor="#ffffff"
          />
        </div>

        <div className="mt-4">
          <div className="text-xs font-bold uppercase tracking-widest text-stone-500">
            Room Code
          </div>
          <div className="mt-1 font-mono text-3xl font-black tracking-[0.22em] text-red-800">
            {roomCode}
          </div>
          {typeof connectedCount === 'number' && (
            <div className="mt-1 text-xs font-medium text-emerald-700">
              {connectedCount} guest phone{connectedCount === 1 ? '' : 's'} connected
            </div>
          )}
        </div>

        <button
          onClick={handleCopy}
          className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-5 py-3 text-base font-bold text-white shadow-sm active:scale-[0.98]"
        >
          {copied ? (
            <>
              <Check className="h-5 w-5" />
              Link Copied!
            </>
          ) : (
            <>
              <Copy className="h-5 w-5" />
              Copy Invite Link
            </>
          )}
        </button>
      </div>
    </div>
  );
}
