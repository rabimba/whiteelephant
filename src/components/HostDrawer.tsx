import {
  Flag,
  QrCode,
  RotateCcw,
  SkipForward,
  Undo2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { PublicGameState } from '../engine';

interface HostDrawerProps {
  open: boolean;
  onClose: () => void;
  state: PublicGameState;
  canUndo: boolean;
  isMultiplayer: boolean;
  onUndo: () => void;
  onShowQr: () => void;
  onAdvanceTurn: () => void;
  onOverrideTransfer: (giftId: string, toPlayerId: string) => void;
  onForceFinish: () => void;
  onBackToLobby: () => void;
  onLeaveRoom: () => void;
  hostActingAsId: string | null;
  onToggleActAsHost: (playerId: string | null) => void;
}

export function HostDrawer({
  open,
  onClose,
  state,
  canUndo,
  isMultiplayer,
  onUndo,
  onShowQr,
  onAdvanceTurn,
  onOverrideTransfer,
  onForceFinish,
  onBackToLobby,
  onLeaveRoom,
  hostActingAsId,
  onToggleActAsHost,
}: HostDrawerProps) {
  const [selectedGiftId, setSelectedGiftId] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState('');

  if (!open) return null;

  const openedGifts = state.gifts.filter((g) => g.isOpened);

  const handleTransfer = () => {
    if (!selectedGiftId || !selectedPlayerId) return;
    onOverrideTransfer(selectedGiftId, selectedPlayerId);
    setSelectedGiftId('');
    setSelectedPlayerId('');
    onClose();
  };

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
          <h2 className="text-xl font-extrabold text-red-900">🛠️ Host Controls</h2>
          <button
            onClick={onClose}
            aria-label="Close host controls"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-stone-200/70 text-stone-700 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          <button
            disabled={!canUndo}
            onClick={() => {
              onUndo();
              onClose();
            }}
            className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-left text-sm font-bold text-stone-800 shadow-sm active:scale-[0.99] disabled:opacity-40"
          >
            <Undo2 className="h-5 w-5 text-red-700" />
            Undo Last Move
          </button>

          {isMultiplayer && (
            <button
              onClick={() => {
                onClose();
                onShowQr();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-left text-sm font-bold text-stone-800 shadow-sm active:scale-[0.99]"
            >
              <QrCode className="h-5 w-5 text-emerald-700" />
              Show Room QR Code ({state.roomCode})
            </button>
          )}

          {(state.phase === 'PLAYING' || state.phase === 'FINAL_SWAP') && state.currentActorId && isMultiplayer && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5">
              <div className="mb-1 text-xs font-bold uppercase tracking-wider text-amber-900">
                Phone Battery / Signal Lifesaver
              </div>
              <p className="mb-2.5 text-xs text-amber-800">
                If a guest&apos;s iPhone died or dropped, tap on their behalf from your screen.
              </p>
              <button
                onClick={() => {
                  onToggleActAsHost(
                    hostActingAsId === state.currentActorId ? null : state.currentActorId
                  );
                  onClose();
                }}
                className="min-h-[44px] w-full rounded-xl bg-amber-600 px-3 py-2 text-sm font-bold text-white active:scale-[0.98]"
              >
                {hostActingAsId === state.currentActorId
                  ? 'Stop Acting for Current Player'
                  : `Play Turn for ${state.players.find((p) => p.id === state.currentActorId)?.name ?? 'Player'}`}
              </button>
            </div>
          )}

          {state.phase === 'PLAYING' && (
            <button
              onClick={() => {
                onAdvanceTurn();
                onClose();
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-left text-sm font-bold text-stone-800 shadow-sm active:scale-[0.99]"
            >
              <SkipForward className="h-5 w-5 text-amber-700" />
              Skip / Advance to Next Player
            </button>
          )}

          {openedGifts.length > 0 && state.phase !== 'LOBBY' && (
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-stone-500">
                Manual Gift Transfer (Override)
              </div>
              <div className="space-y-2">
                <select
                  value={selectedGiftId}
                  onChange={(e) => setSelectedGiftId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-200 bg-stone-50 px-3 text-base"
                >
                  <option value="">Choose gift…</option>
                  {openedGifts.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.emoji ?? '🎁'} {g.title}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedPlayerId}
                  onChange={(e) => setSelectedPlayerId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-stone-200 bg-stone-50 px-3 text-base"
                >
                  <option value="">Give to player…</option>
                  {state.players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.avatarEmoji} {p.name}
                    </option>
                  ))}
                </select>
                <button
                  disabled={!selectedGiftId || !selectedPlayerId}
                  onClick={handleTransfer}
                  className="min-h-[44px] w-full rounded-xl bg-stone-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-40"
                >
                  Apply Transfer
                </button>
              </div>
            </div>
          )}

          {(state.phase === 'PLAYING' || state.phase === 'FINAL_SWAP') && (
            <button
              onClick={() => {
                if (window.confirm('End the gift exchange now and show final results?')) {
                  onForceFinish();
                  onClose();
                }
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-left text-sm font-bold text-stone-800 shadow-sm active:scale-[0.99]"
            >
              <Flag className="h-5 w-5 text-emerald-700" />
              Finish Game Now
            </button>
          )}

          {state.phase !== 'LOBBY' && (
            <button
              onClick={() => {
                if (window.confirm('Reset back to the lobby? Players & secret tags stay intact.')) {
                  onBackToLobby();
                  onClose();
                }
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-left text-sm font-bold text-amber-800 shadow-sm active:scale-[0.99]"
            >
              <RotateCcw className="h-5 w-5" />
              Reset Back to Lobby
            </button>
          )}

          <button
            onClick={() => {
              if (window.confirm('Leave this party room?')) {
                onLeaveRoom();
                onClose();
              }
            }}
            className="min-h-[44px] w-full rounded-2xl px-4 py-2 text-center text-sm font-bold text-red-700"
          >
            Exit to Home Screen
          </button>
        </div>
      </div>
    </div>
  );
}
