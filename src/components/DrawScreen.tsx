import { Dices, Play, Shuffle } from 'lucide-react';
import { getOrderedPlayers, asSelectorState, type GameAction, type PublicGameState } from '../engine';

interface DrawScreenProps {
  state: PublicGameState;
  myPlayerId: string;
  isHost: boolean;
  isLocal: boolean;
  onDispatch: (action: GameAction) => void;
  onLeave: () => void;
}

export function DrawScreen({
  state,
  myPlayerId,
  isHost,
  isLocal,
  onDispatch,
  onLeave,
}: DrawScreenProps) {
  const ordered = getOrderedPlayers(asSelectorState(state));
  const me = state.players.find((p) => p.id === myPlayerId);
  const allDrawn = state.players.every((p) => p.drawOrder !== null);
  const drawnCount = state.players.filter((p) => p.drawOrder !== null).length;

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-4 py-5">
      <div className="mb-5 text-center">
        <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-3xl shadow-sm">
          🎲
        </div>
        <h1 className="text-2xl font-black text-red-950">Draw Your Number!</h1>
        <p className="mt-1 text-sm text-stone-600">
          {allDrawn
            ? 'Playing order is set! Let the gift stealing begin!'
            : `${drawnCount} of ${state.players.length} players have drawn.`}
        </p>
      </div>

      {/* Prominent Personal Draw Card (Multiplayer) */}
      {!isLocal && me && (
        <div className="mb-5 rounded-3xl border-2 border-red-200 bg-white p-5 text-center shadow-md">
          {me.drawOrder === null ? (
            <>
              <p className="mb-3 text-sm font-semibold text-stone-600">
                Tap below to draw your turn number!
              </p>
              <button
                onClick={() =>
                  onDispatch({ type: 'DRAW_NUMBER', playerId: me.id })
                }
                className="animate-turn-pulse flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-red-800 px-5 py-3 text-lg font-black text-white shadow-md active:scale-95"
              >
                <Dices className="h-6 w-6" />
                Draw My Number!
              </button>
            </>
          ) : (
            <div className="animate-pop-in">
              <div className="text-xs font-bold uppercase tracking-widest text-stone-500">
                Your Playing Order
              </div>
              <div className="mt-1 text-6xl font-black text-red-800">
                #{me.drawOrder}
              </div>
              <p className="mt-1 text-xs font-medium text-stone-500">
                {me.drawOrder === 1
                  ? 'You go FIRST and unwrap the very first gift! 🎁'
                  : `You go ${ordinal(me.drawOrder)}!`}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Everyone's Order List */}
      <div className="space-y-2 pb-28">
        {ordered.map((p) => {
          const isMe = p.id === myPlayerId && !isLocal;
          return (
            <div
              key={p.id}
              className={`flex min-h-[60px] items-center justify-between rounded-2xl border px-4 py-2.5 shadow-sm transition ${
                p.drawOrder !== null
                  ? isMe
                    ? 'border-red-300 bg-red-50'
                    : 'border-emerald-200 bg-white'
                  : 'border-stone-200 bg-stone-50/70'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-2xl">{p.avatarEmoji}</span>
                <div>
                  <div className="text-sm font-extrabold text-stone-900">
                    {p.name}{' '}
                    {isMe && <span className="text-xs font-bold text-red-700">(you)</span>}
                  </div>
                  <div className="text-[11px] font-medium text-stone-500">
                    {p.drawOrder === null ? 'Waiting to draw…' : `Turn #${p.drawOrder}`}
                  </div>
                </div>
              </div>

              {p.drawOrder !== null ? (
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-800 text-lg font-black text-white shadow-sm">
                  {p.drawOrder}
                </div>
              ) : isLocal || isHost ? (
                <button
                  onClick={() =>
                    onDispatch({ type: 'DRAW_NUMBER', playerId: p.id })
                  }
                  className="min-h-[40px] rounded-xl bg-amber-500 px-3.5 text-xs font-extrabold text-white active:scale-95"
                >
                  Draw
                </button>
              ) : (
                <div className="h-11 w-11 rounded-2xl border-2 border-dashed border-stone-300" />
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Sticky Action */}
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-amber-200/80 bg-[#fefaf3]/95 px-4 pt-3 backdrop-blur-md">
        <div className="mx-auto max-w-md space-y-2">
          {isHost ? (
            allDrawn ? (
              <button
                onClick={() => onDispatch({ type: 'START_GAME' })}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-5 py-3 text-base font-extrabold text-white shadow-md active:scale-[0.98]"
              >
                <Play className="h-5 w-5" />
                Start Gift Exchange! 🎄
              </button>
            ) : (
              <button
                onClick={() => onDispatch({ type: 'DRAW_ALL_REMAINING' })}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 px-5 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
              >
                <Shuffle className="h-4 w-4" />
                Randomly Draw Remaining ({state.players.length - drawnCount})
              </button>
            )
          ) : (
            <div className="rounded-2xl bg-amber-50 px-4 py-3 text-center text-sm font-bold text-amber-900 ring-1 ring-amber-200">
              {allDrawn
                ? 'Waiting for host to begin the exchange!'
                : 'Draw your number while everyone joins in!'}
            </div>
          )}
          <button
            onClick={() => {
              if (window.confirm('Leave this party room?')) onLeave();
            }}
            className="w-full py-1 text-center text-xs font-bold text-stone-400"
          >
            Leave Room
          </button>
        </div>
      </div>
    </div>
  );
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
