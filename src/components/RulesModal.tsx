import { X } from 'lucide-react';
import type { RuleConfig } from '../engine';
import { DEFAULT_RULES_TEXT } from '../lib/avatars';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  rules?: RuleConfig;
}

export function RulesModal({ open, onClose, rules }: RulesModalProps) {
  if (!open) return null;

  const budget = rules?.budgetText ?? '$25–$30';
  const maxSteals = rules?.maxStealsPerGift ?? 2;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-pop-in safe-bottom max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[#fefaf3] p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-extrabold tracking-tight text-red-900">
            🎁 Game Rules
          </h2>
          <button
            onClick={onClose}
            aria-label="Close rules"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-200/70 text-stone-700 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {DEFAULT_RULES_TEXT.map((section) => (
            <div
              key={section.heading}
              className="rounded-2xl border border-amber-200/80 bg-white p-4 shadow-sm"
            >
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-red-800">
                {section.heading}
              </h3>
              <ul className="space-y-2 text-[15px] leading-snug text-stone-700">
                {section.items.map((item) => {
                  const text = item
                    .replace('$25–$30', budget)
                    .replace('maximum of 2 times', `maximum of ${maxSteals} time${maxSteals === 1 ? '' : 's'}`);
                  return <li key={item}>{text}</li>;
                })}
              </ul>
            </div>
          ))}

          {rules?.allowPlayer1FinalSwap && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
              <strong>Bonus Rule ON:</strong> Player #1 gets one optional final swap after the last gift is opened!
            </div>
          )}

          {rules?.usePhysicalTags && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
              <strong>Secret Tag Trick:</strong> Stick numbers <code>#1, #2, #3…</code> on wrapped gifts. Each player secretly picks their own tag in the lobby — the app guarantees no one opens their own or their partner&apos;s gift without spoiling surprises!
            </div>
          )}
        </div>

        <button
          onClick={onClose}
          className="mt-5 min-h-[48px] w-full rounded-2xl bg-red-800 px-5 py-3 text-base font-bold text-white shadow-sm active:scale-[0.98]"
        >
          Got it — Let&apos;s Play! 🎄
        </button>
      </div>
    </div>
  );
}
