import { Camera, Check, Sparkles, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Gift, PendingUnwrap } from '../engine';
import { GIFT_EMOJIS } from '../lib/avatars';
import { compressImageFile } from '../lib/image';

interface UnwrapModalProps {
  pending: PendingUnwrap;
  gift?: Gift;
  usePhysicalTags: boolean;
  onComplete: (title: string, emoji: string, photoDataUrl?: string) => void;
  onCancel: () => void;
}

export function UnwrapModal({
  pending,
  usePhysicalTags,
  onComplete,
  onCancel,
}: UnwrapModalProps) {
  const [step, setStep] = useState<'grab' | 'describe'>('grab');
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('🎁');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [compressing, setCompressing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file);
      setPhotoDataUrl(compressed);
    } catch {
      // ignore gracefully on iOS cancel/error
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onComplete(title.trim() || `Gift #${pending.physicalTag}`, emoji, photoDataUrl);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="animate-pop-in safe-bottom max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[#fefaf3] p-5 shadow-2xl sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-red-900">
            {step === 'grab' ? '🎁 Grab Your Gift!' : '✨ What Is It?'}
          </h2>
          <button
            onClick={onCancel}
            aria-label="Cancel opening gift"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-stone-200/70 text-stone-700 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {pending.relaxedRule && (
          <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900">
            Heads up: With this group size/pairing, no strictly partner-free wrapped gift was left, so we picked the closest available gift.
          </div>
        )}

        {step === 'grab' ? (
          <div className="py-2 text-center">
            <div className="animate-wiggle mx-auto mb-3 flex h-28 w-28 flex-col items-center justify-center rounded-3xl border-4 border-red-200 bg-gradient-to-br from-red-600 to-red-800 text-white shadow-lg">
              {usePhysicalTags ? (
                <>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-red-100">
                    Gift Tag
                  </span>
                  <span className="text-4xl font-black">#{pending.physicalTag}</span>
                </>
              ) : (
                <span className="text-5xl">🎁</span>
              )}
            </div>

            <p className="text-lg font-bold text-stone-900">
              {usePhysicalTags
                ? `Go grab wrapped Gift #${pending.physicalTag}!`
                : 'Pick any wrapped gift from the table!'}
            </p>
            <p className="mt-1.5 text-sm text-stone-600">
              {usePhysicalTags
                ? pending.relaxedRule
                  ? 'Unwrap this gift in real life, then tap below to add it to the board.'
                  : "Verified not yours and not your partner's! Unwrap it in real life, then tap below."
                : 'Unwrap it in real life, show everyone, then tap below to add it to the board.'}
            </p>

            <button
              onClick={() => setStep('describe')}
              className="mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-red-800 px-5 py-3 text-base font-extrabold text-white shadow-md active:scale-[0.98]"
            >
              <Sparkles className="h-5 w-5" />
              I Opened It!
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600">
                What did you unwrap?
              </label>
              <input
                type="text"
                autoFocus
                maxLength={48}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Mini Waffle Maker"
                className="min-h-[48px] w-full rounded-2xl border-2 border-stone-200 bg-white px-4 py-2.5 text-base font-semibold text-stone-900 outline-none focus:border-red-600"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600">
                Pick a fun icon
              </label>
              <div className="grid grid-cols-8 gap-1.5">
                {GIFT_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmoji(em)}
                    className={`flex h-10 items-center justify-center rounded-xl text-xl transition active:scale-90 ${
                      emoji === em
                        ? 'scale-105 bg-red-100 ring-2 ring-red-700'
                        : 'bg-white hover:bg-stone-100'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600">
                Quick Photo (optional)
              </label>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handlePhoto(e.target.files?.[0])}
              />
              {photoDataUrl ? (
                <div className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white">
                  <img
                    src={photoDataUrl}
                    alt="Opened gift"
                    className="h-40 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl(undefined)}
                    className="absolute right-2 top-2 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => fileRef.current?.click()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 active:bg-stone-50"
                >
                  <Camera className="h-4 w-4" />
                  {compressing ? 'Shrinking photo…' : 'Take or Choose Photo'}
                </button>
              )}
            </div>

            <button
              type="submit"
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-5 py-3 text-base font-extrabold text-white shadow-md active:scale-[0.98]"
            >
              <Check className="h-5 w-5" />
              Show Everyone!
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
