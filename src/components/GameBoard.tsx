import {
  AlertTriangle,
  BookOpen,
  Gift as GiftIcon,
  History,
  LogOut,
  Settings2,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import {
  asSelectorState,
  getOpenedGifts,
  getOrderedPlayers,
  getStealEligibility,
  getTurnStatusLabel,
  getUnopenedGifts,
  isGiftFrozen,
  type GameAction,
  type PublicGameState,
  type StealEligibility,
} from '../engine';
import type { ConnectionStatus } from '../net/protocol';
import { UnwrapModal } from './UnwrapModal';

interface GameBoardProps {
  state: PublicGameState;
  myPlayerId: string;
  isHost: boolean;
  isLocal: boolean;
  hostActingAsId: string | null;
  connectionStatus: ConnectionStatus;
  muted: boolean;
  onToggleMute: () => void;
  onDispatch: (action: GameAction) => void;
  onOpenHostDrawer: () => void;
  onOpenRules: () => void;
  onLeave: () => void;
}

export function GameBoard({
  state,
  myPlayerId,
  isHost,
  isLocal,
  hostActingAsId,
  connectionStatus,
  muted,
  onToggleMute,
  onDispatch,
  onOpenHostDrawer,
  onOpenRules,
  onLeave,
}: GameBoardProps) {
  const [showLog, setShowLog] = useState(false);

  const selectorState = asSelectorState(state);
  const orderedPlayers = getOrderedPlayers(selectorState);
  const unopenedGifts = getUnopenedGifts(selectorState);
  const openedGifts = getOpenedGifts(selectorState);
  const currentActor = state.players.find((p) => p.id === state.currentActorId);

  // In local mode OR when host is stepping in for a dead phone, the device acts as currentActorId
  const effectiveActorId =
    isLocal || (isHost && hostActingAsId && hostActingAsId === state.currentActorId)
      ? state.currentActorId
      : myPlayerId;

  const isMyTurn =
    Boolean(state.currentActorId) && effectiveActorId === state.currentActorId;
  const isFinalSwap = state.phase === 'FINAL_SWAP';

  const activePending =
    state.pendingUnwrap && state.pendingUnwrap.playerId === effectiveActorId
      ? state.pendingUnwrap
      : null;

  const someoneElseUnwrapping =
    state.pendingUnwrap && state.pendingUnwrap.playerId !== effectiveActorId
      ? state.players.find((p) => p.id === state.pendingUnwrap!.playerId)
      : null;

  const getEligibilityForGift = (giftId: string): StealEligibility => {
    if (!isMyTurn || !effectiveActorId) {
      return { allowed: false, reason: 'NOT_YOUR_TURN' };
    }
    // Always trust the host-computed eligibility map when present (covers Host, Local, and Guest
    // without exposing secret broughtByPlayerId on any screen).
    if (state.viewerStealEligibility && state.viewerStealEligibility[giftId]) {
      return state.viewerStealEligibility[giftId];
    }
    return getStealEligibility(selectorState, effectiveActorId, giftId);
  };

  const anyEligibleSteal = openedGifts.some(
    (g) => getEligibilityForGift(g.id).allowed
  );
  const deadlocked =
    isMyTurn && !isFinalSwap && unopenedGifts.length === 0 && !anyEligibleSteal && !activePending;

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-4 py-3">
      {/* Top Bar */}
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-base font-black text-red-950">
            🎁 White Elephant
          </span>
          {!isLocal && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                connectionStatus === 'connected'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-500'
                    : 'animate-pulse bg-amber-500'
                }`}
              />
              {connectionStatus === 'connected' ? 'Live' : 'Sync…'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 active:scale-95"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setShowLog((v) => !v)}
            aria-label="Toggle activity log"
            className={`flex h-10 w-10 items-center justify-center rounded-full border active:scale-95 ${
              showLog
                ? 'border-red-300 bg-red-100 text-red-800'
                : 'border-stone-200 bg-white text-stone-600'
            }`}
          >
            <History className="h-4 w-4" />
          </button>
          <button
            onClick={onOpenRules}
            aria-label="Rules"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 active:scale-95"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          {isHost ? (
            <button
              onClick={onOpenHostDrawer}
              aria-label="Host controls"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-800 active:scale-95"
            >
              <Settings2 className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={() => {
                if (window.confirm('Leave this party room?')) onLeave();
              }}
              aria-label="Leave room"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 active:scale-95"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Turn Banner */}
      <div
        className={`mb-3 rounded-3xl p-4 shadow-md transition ${
          isMyTurn
            ? 'animate-turn-pulse bg-gradient-to-br from-red-700 to-red-900 text-white'
            : 'border border-amber-200/80 bg-white text-stone-900'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${
                isMyTurn ? 'bg-white/20' : 'bg-amber-50'
              }`}
            >
              {currentActor?.avatarEmoji ?? '🎁'}
            </span>
            <div className="min-w-0">
              <div
                className={`text-[11px] font-bold uppercase tracking-widest ${
                  isMyTurn ? 'text-red-100' : 'text-red-800'
                }`}
              >
                {isFinalSwap
                  ? 'Bonus Final Swap'
                  : isMyTurn
                    ? isLocal
                      ? 'Active Turn'
                      : hostActingAsId
                        ? `Playing for ${currentActor?.name}`
                        : "It's YOUR turn!"
                    : `Turn #${currentActor?.drawOrder ?? '?'}`}
              </div>
              <div className="truncate text-base font-extrabold leading-tight">
                {getTurnStatusLabel(selectorState)}
              </div>
            </div>
          </div>

          <div
            className={`shrink-0 rounded-2xl px-3 py-1.5 text-center ${
              isMyTurn ? 'bg-white/15' : 'bg-stone-100'
            }`}
          >
            <div className="text-lg font-black leading-none">{unopenedGifts.length}</div>
            <div
              className={`text-[9px] font-bold uppercase ${
                isMyTurn ? 'text-red-100' : 'text-stone-500'
              }`}
            >
              Left
            </div>
          </div>
        </div>
      </div>

      {/* Turn Order Ribbon */}
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
        {orderedPlayers.map((p) => {
          const isCurrent = p.id === state.currentActorId;
          const holdsGift = state.gifts.some(
            (g) => g.isOpened && g.currentHolderId === p.id
          );
          return (
            <div
              key={p.id}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition ${
                isCurrent
                  ? 'border-red-700 bg-red-800 text-white shadow-sm'
                  : holdsGift
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-stone-200 bg-white text-stone-600'
              }`}
            >
              <span className="text-[10px] opacity-75">#{p.drawOrder}</span>
              <span>{p.avatarEmoji}</span>
              <span className="max-w-[72px] truncate">{p.name}</span>
            </div>
          );
        })}
      </div>

      {/* Activity Log Drawer (collapsible) */}
      {showLog && (
        <div className="animate-pop-in mb-3 max-h-48 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Play-by-Play
          </div>
          <div className="space-y-1.5">
            {[...state.logs].reverse().slice(0, 12).map((entry) => (
              <div
                key={entry.id}
                className="border-b border-stone-100 pb-1.5 text-xs text-stone-700 last:border-0 last:pb-0"
              >
                {entry.message}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unwrapping Notice for Other Players */}
      {someoneElseUnwrapping && (
        <div className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm font-bold text-amber-900">
          {someoneElseUnwrapping.avatarEmoji} {someoneElseUnwrapping.name} is grabbing &amp; unwrapping a mystery gift…
        </div>
      )}

      {/* Deadlock Alert */}
      {deadlocked && (
        <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <div className="font-extrabold">No eligible steals or wrapped gifts left!</div>
            <p className="mt-0.5 text-xs text-amber-800">
              {isHost
                ? 'Open Host Controls to manually assign the final gift or finish the game.'
                : 'Ask the host to use Host Controls to resolve this edge case.'}
            </p>
          </div>
        </div>
      )}

      {/* Primary Action Card: Open Mystery Gift OR Pass Final Swap */}
      {!isFinalSwap && unopenedGifts.length > 0 && isMyTurn && effectiveActorId && (
        <button
          onClick={() =>
            onDispatch({ type: 'INITIATE_OPEN', playerId: effectiveActorId })
          }
          className="mb-4 flex min-h-[64px] w-full items-center justify-between rounded-3xl border-2 border-emerald-700 bg-gradient-to-r from-emerald-700 to-emerald-900 px-5 py-3.5 text-left text-white shadow-md shadow-emerald-900/20 active:scale-[0.98]"
        >
          <div>
            <div className="flex items-center gap-1.5 text-base font-black">
              <GiftIcon className="h-5 w-5" />
              Open a Mystery Gift
            </div>
            <div className="text-xs font-medium text-emerald-100">
              {unopenedGifts.length} wrapped gift{unopenedGifts.length === 1 ? '' : 's'} left • safe from partner rule
            </div>
          </div>
          <Sparkles className="h-6 w-6 shrink-0 text-amber-300" />
        </button>
      )}

      {isFinalSwap && isMyTurn && effectiveActorId && (
        <div className="mb-4 rounded-3xl border-2 border-amber-300 bg-amber-50 p-4 text-center shadow-sm">
          <div className="text-sm font-extrabold text-amber-950">
            Player #1 Final Swap!
          </div>
          <p className="mt-1 text-xs text-amber-800">
            Swap your gift with any eligible gift below, or keep what you have!
          </p>
          <button
            onClick={() =>
              onDispatch({ type: 'PASS_FINAL_SWAP', actorId: effectiveActorId })
            }
            className="mt-3 min-h-[46px] w-full rounded-2xl bg-amber-600 px-4 text-sm font-extrabold text-white active:scale-[0.98]"
          >
            Keep My Gift &amp; Finish 🎉
          </button>
        </div>
      )}

      {/* Opened Gifts Grid */}
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-extrabold uppercase tracking-widest text-stone-500">
          Opened Gifts ({openedGifts.length})
        </h2>
        {state.rules.maxStealsPerGift > 0 && (
          <span className="text-[11px] font-semibold text-stone-500">
            Freezes at {state.rules.maxStealsPerGift} steal{state.rules.maxStealsPerGift === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {openedGifts.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-amber-200 bg-white/60 p-8 text-center">
          <div className="mb-2 text-5xl">🎄</div>
          <p className="text-sm font-bold text-stone-700">No gifts opened yet!</p>
          <p className="mt-1 text-xs text-stone-500">
            Player #1 kicks things off by unwrapping the first mystery gift.
          </p>
        </div>
      ) : (
        <div className="space-y-3 pb-10">
          {openedGifts.map((gift) => {
            const holder = state.players.find((p) => p.id === gift.currentHolderId);
            const frozen = isGiftFrozen(selectorState, gift);
            const eligibility = getEligibilityForGift(gift.id);
            const maxSteals = state.rules.maxStealsPerGift;

            return (
              <div
                key={gift.id}
                className={`animate-pop-in overflow-hidden rounded-3xl border bg-white shadow-sm transition ${
                  frozen
                    ? 'border-sky-300 bg-sky-50/40'
                    : eligibility.allowed
                      ? 'border-red-200'
                      : 'border-stone-200'
                }`}
              >
                <div className="flex items-stretch gap-3 p-3.5">
                  {gift.photoDataUrl ? (
                    <img
                      src={gift.photoDataUrl}
                      alt={gift.title ?? 'Gift'}
                      className="h-20 w-20 shrink-0 rounded-2xl object-cover shadow-sm"
                    />
                  ) : (
                    <div
                      className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl text-4xl ${
                        frozen ? 'bg-sky-100' : 'bg-amber-50'
                      }`}
                    >
                      {gift.emoji ?? '🎁'}
                    </div>
                  )}

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-base font-extrabold text-stone-900">
                          {gift.title}
                        </h3>
                        {frozen && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-black uppercase text-white">
                            <Snowflake className="h-3 w-3" />
                            Frozen
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-stone-600">
                        Held by{' '}
                        <span className="font-extrabold text-stone-900">
                          {holder ? `${holder.avatarEmoji} ${holder.name}` : '—'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      {/* Steal count pips */}
                      <div className="flex items-center gap-1">
                        {maxSteals > 0 ? (
                          <>
                            {Array.from({ length: maxSteals }).map((_, i) => (
                              <span
                                key={i}
                                className={`h-2.5 w-5 rounded-full ${
                                  i < gift.stealCount
                                    ? frozen
                                      ? 'bg-sky-500'
                                      : 'bg-red-600'
                                    : 'bg-stone-200'
                                }`}
                              />
                            ))}
                            <span className="ml-1 text-[11px] font-bold text-stone-500">
                              {gift.stealCount}/{maxSteals}
                            </span>
                          </>
                        ) : (
                          <span className="text-[11px] font-bold text-stone-500">
                            {gift.stealCount} steal{gift.stealCount === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>

                      {/* Steal Action / Block Reason */}
                      {isMyTurn && effectiveActorId && (
                        eligibility.allowed ? (
                          <button
                            onClick={() =>
                              onDispatch({
                                type: 'STEAL_GIFT',
                                actorId: effectiveActorId,
                                giftId: gift.id,
                              })
                            }
                            className="min-h-[44px] shrink-0 rounded-xl bg-red-800 px-4 text-xs font-black text-white shadow-sm active:scale-95"
                          >
                            {isFinalSwap ? 'Swap!' : 'Steal! 😈'}
                          </button>
                        ) : (
                          eligibility.shortLabel &&
                          eligibility.reason !== 'OWN_GIFT_HOLDER' && (
                            <span
                              title={eligibility.message}
                              className="rounded-xl bg-stone-100 px-2.5 py-1.5 text-[11px] font-bold text-stone-500"
                            >
                              {eligibility.shortLabel}
                            </span>
                          )
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Private Unwrap Modal */}
      {activePending && effectiveActorId && (
        <UnwrapModal
          pending={activePending}
          usePhysicalTags={state.rules.usePhysicalTags}
          onCancel={() =>
            onDispatch({ type: 'CANCEL_PENDING_OPEN', playerId: effectiveActorId })
          }
          onComplete={(title, emoji, photoDataUrl) =>
            onDispatch({
              type: 'COMPLETE_OPEN',
              playerId: effectiveActorId,
              giftId: activePending.giftId,
              title,
              emoji,
              photoDataUrl,
            })
          }
        />
      )}
    </div>
  );
}
