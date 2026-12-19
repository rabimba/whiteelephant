import confetti from 'canvas-confetti';
import { Check, Copy, Eye, EyeOff, RotateCcw, Snowflake } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  asSelectorState,
  buildSummaryText,
  getOrderedPlayers,
  isGiftFrozen,
  type GameAction,
  type PublicGameState,
} from '../engine';

interface FinishedScreenProps {
  state: PublicGameState;
  isHost: boolean;
  onDispatch: (action: GameAction) => void;
  onNewParty: () => void;
}

export function FinishedScreen({
  state,
  isHost,
  onDispatch,
  onNewParty,
}: FinishedScreenProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    confetti({
      particleCount: 90,
      spread: 75,
      origin: { y: 0.55 },
      colors: ['#991b1b', '#166534', '#f59e0b', '#fef3c7'],
    });
  }, []);

  const selectorState = asSelectorState(state);
  const ordered = getOrderedPlayers(selectorState);

  const handleCopyRecap = async () => {
    const text = buildSummaryText(selectorState);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt('Copy recap for your group chat:', text);
    }
  };

  const handleToggleReveal = () => {
    const next = !state.revealGivers;
    onDispatch({ type: 'SET_REVEAL_GIVERS', reveal: next });
    if (next) {
      confetti({ particleCount: 70, spread: 80, origin: { y: 0.45 } });
    }
  };

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-4 py-6">
      <div className="mb-5 text-center">
        <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 to-amber-600 text-3xl shadow-lg">
          🎉
        </div>
        <h1 className="text-3xl font-black tracking-tight text-red-950">
          What a Haul!
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Here&apos;s what everyone is taking home!
        </p>
      </div>

      {isHost && state.rules.usePhysicalTags && (
        <button
          onClick={handleToggleReveal}
          className="mb-4 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-700 to-emerald-900 px-5 py-3 text-sm font-extrabold text-white shadow-md active:scale-[0.98]"
        >
          {state.revealGivers ? (
            <>
              <EyeOff className="h-4 w-4" />
              Hide Who Brought What
            </>
          ) : (
            <>
              <Eye className="h-4 w-4" />
              Reveal Who Brought What! 🤫
            </>
          )}
        </button>
      )}

      <div className="space-y-2.5 pb-6">
        {ordered.map((p) => {
          const gift = state.gifts.find(
            (g) => g.isOpened && g.currentHolderId === p.id
          );
          const giver =
            gift && state.revealGivers
              ? state.players.find((gp) => gp.id === gift.broughtByPlayerId)
              : null;
          const frozen = gift ? isGiftFrozen(selectorState, gift) : false;

          return (
            <div
              key={p.id}
              className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-white p-3.5 shadow-sm"
            >
              {gift?.photoDataUrl ? (
                <img
                  src={gift.photoDataUrl}
                  alt={gift.title ?? 'Gift'}
                  className="h-14 w-14 shrink-0 rounded-2xl object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-3xl">
                  {gift?.emoji ?? '🎁'}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-stone-500">
                  {p.avatarEmoji} {p.name}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-base font-extrabold text-stone-900">
                    {gift?.title ?? '—'}
                  </span>
                  {frozen && (
                    <Snowflake className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                  )}
                </div>
                {giver && (
                  <div className="text-xs font-semibold text-emerald-700">
                    Brought by {giver.avatarEmoji} {giver.name}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-auto space-y-2.5">
        <button
          onClick={handleCopyRecap}
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-red-800 px-5 py-3 text-sm font-extrabold text-white shadow-md active:scale-[0.98]"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4" />
              Recap Copied for Group Chat!
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              Copy Recap for Group Chat
            </>
          )}
        </button>

        {isHost && (
          <button
            onClick={() => {
              if (window.confirm('Play another round with the same group?')) {
                onDispatch({ type: 'BACK_TO_LOBBY' });
              }
            }}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-bold text-stone-800 active:scale-[0.98]"
          >
            <RotateCcw className="h-4 w-4" />
            Play Again (Same Crew)
          </button>
        )}

        <button
          onClick={onNewParty}
          className="w-full py-2 text-center text-xs font-bold text-stone-500"
        >
          Back to Home Screen
        </button>
      </div>
    </div>
  );
}
