import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  Lock,
  Plus,
  QrCode,
  Settings,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import {
  type GameAction,
  type PublicGameState,
} from '../engine';
import { PLAYER_AVATARS } from '../lib/avatars';

interface LobbyScreenProps {
  state: PublicGameState;
  myPlayerId: string;
  isHost: boolean;
  isLocal: boolean;
  connectedCount: number;
  onDispatch: (action: GameAction) => void;
  onShowQr: () => void;
  onOpenRules: () => void;
  onLeave: () => void;
}

export function LobbyScreen({
  state,
  myPlayerId,
  isHost,
  isLocal,
  connectedCount,
  onDispatch,
  onShowQr,
  onOpenRules,
  onLeave,
}: LobbyScreenProps) {
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState(
    PLAYER_AVATARS[state.players.length % PLAYER_AVATARS.length]
  );
  const [tagDraft, setTagDraft] = useState('');
  const [tagTargetPlayerId, setTagTargetPlayerId] = useState<string>(myPlayerId);
  const [showSettings, setShowSettings] = useState(false);

  const allTagsReady = state.allTagsReady;
  const canStartDraw = state.players.length >= 2 && allTagsReady;

  const activeTagPlayerId =
    isLocal || isHost
      ? state.players.some((p) => p.id === tagTargetPlayerId)
        ? tagTargetPlayerId
        : (state.players[0]?.id ?? '')
      : myPlayerId;
  const myRegisteredGift = state.gifts.find(
    (g) => g.broughtByPlayerId === activeTagPlayerId
  );
  const activeTagPlayerRegistered = state.registeredPlayerIds.includes(activeTagPlayerId);
  const showTagSelector =
    isLocal || (isHost && state.players.length > 1);

  const handleAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    const id = `p_loc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    onDispatch({
      type: 'ADD_PLAYER',
      player: { id, name: clean, avatarEmoji: newEmoji, isHost: state.players.length === 0 },
    });
    setNewName('');
    setNewEmoji(PLAYER_AVATARS[(state.players.length + 1) % PLAYER_AVATARS.length]);
  };

  const handleSaveTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tagDraft.trim();
    if (!clean || !activeTagPlayerId) return;
    onDispatch({
      type: 'REGISTER_GIFT_TAG',
      playerId: activeTagPlayerId,
      physicalTag: clean,
    });
    setTagDraft('');
  };

  const usedTagNumbers = state.players.map((_, i) => String(i + 1));

  // Count how many players have registered a gift without revealing who owns which
  const registeredCount = state.registeredPlayerIds.length;

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-4 py-4">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-black text-red-950">Party Lobby</h1>
            {!isLocal && (
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-mono text-xs font-black tracking-wider text-red-900">
                {state.roomCode}
              </span>
            )}
          </div>
          <p className="text-xs font-medium text-stone-500">
            {state.players.length} player{state.players.length === 1 ? '' : 's'}
            {!isLocal && isHost ? ` • ${connectedCount} phone${connectedCount === 1 ? '' : 's'} live` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {!isLocal && (
            <button
              onClick={onShowQr}
              aria-label="Show QR Code"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-emerald-800 shadow-sm active:scale-95"
            >
              <QrCode className="h-5 w-5" />
            </button>
          )}
          <button
            onClick={onOpenRules}
            aria-label="Rules"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-amber-800 shadow-sm active:scale-95"
          >
            <BookOpen className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="space-y-4 pb-28">
        {/* Secret Gift Tag Registration */}
        {state.rules.usePhysicalTags && (
          <section className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
            <div className="mb-1.5 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-emerald-950">
                <Lock className="h-4 w-4 text-emerald-700" />
                Secret Gift Tag
              </h2>
              <span className="rounded-full bg-emerald-200/70 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                {registeredCount}/{state.players.length} ready
              </span>
            </div>
            <p className="mb-3 text-xs leading-relaxed text-emerald-900/80">
              Put a number sticker (<code>#1…#{Math.max(state.players.length, 1)}</code>) on your wrapped gift and privately save it here so you &amp; your partner never pick it!
            </p>

            {showTagSelector && state.players.length > 0 && (
              <div className="mb-3">
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                  Registering secretly for:
                </label>
                <select
                  value={activeTagPlayerId}
                  onChange={(e) => setTagTargetPlayerId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-emerald-300 bg-white px-3 text-base font-semibold text-stone-900"
                >
                  {state.players.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.avatarEmoji} {p.name}{' '}
                      {state.registeredPlayerIds.includes(p.id) ? '✓' : '(needs tag)'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {myRegisteredGift && !isLocal && activeTagPlayerId === myPlayerId ? (
              <div className="flex items-center justify-between rounded-2xl border border-emerald-300 bg-white px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                  <Check className="h-4 w-4 text-emerald-600" />
                  Your gift tag saved privately:
                  <span className="rounded-lg bg-emerald-100 px-2 py-0.5 font-mono text-emerald-950">
                    #{myRegisteredGift.physicalTag}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTagDraft(myRegisteredGift.physicalTag)}
                  className="text-xs font-bold text-emerald-700 underline"
                >
                  Edit
                </button>
              </div>
            ) : activeTagPlayerRegistered && !isLocal && activeTagPlayerId !== myPlayerId ? (
              <div className="mb-2 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-white px-4 py-2.5 text-xs font-bold text-emerald-900">
                <Check className="h-4 w-4 text-emerald-600" />
                Tag already saved for{' '}
                {state.players.find((p) => p.id === activeTagPlayerId)?.name ?? 'player'} (hidden to keep it a surprise!).
              </div>
            ) : null}

            {(!activeTagPlayerRegistered || tagDraft || isLocal || (isHost && activeTagPlayerId !== myPlayerId)) && state.players.length > 0 && (
              <form onSubmit={handleSaveTag} className="mt-2 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    placeholder="Tag # (e.g. 4)"
                    className="min-h-[46px] flex-1 rounded-2xl border-2 border-emerald-200 bg-white px-3.5 text-base font-bold text-stone-900 outline-none focus:border-emerald-600"
                  />
                  <button
                    type="submit"
                    className="flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-emerald-800 px-4 text-sm font-bold text-white active:scale-95"
                  >
                    <Tag className="h-4 w-4" />
                    Save
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {usedTagNumbers.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setTagDraft(num)}
                      className={`min-h-[40px] min-w-[42px] rounded-xl px-2 text-xs font-bold transition ${
                        tagDraft === num
                          ? 'bg-emerald-800 text-white'
                          : 'bg-white text-emerald-900 ring-1 ring-emerald-200'
                      }`}
                    >
                      #{num}
                    </button>
                  ))}
                </div>
              </form>
            )}
          </section>
        )}

        {/* Players Roster & Couples Pairing */}
        <section className="rounded-3xl border border-amber-200/80 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-stone-900">
              <Users className="h-4 w-4 text-red-700" />
              Players &amp; Couples
            </h2>
            <span className="text-[11px] font-medium text-stone-500">
              Pair partners with ❤️
            </span>
          </div>

          <div className="space-y-2">
            {state.players.map((p) => {
              const partner = state.players.find((x) => x.id === p.partnerId);
              const isMe = p.id === myPlayerId && !isLocal;
              return (
                <div
                  key={p.id}
                  className={`rounded-2xl border p-3 ${
                    isMe
                      ? 'border-red-200 bg-red-50/50'
                      : 'border-stone-200 bg-stone-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-2xl shadow-sm">
                        {p.avatarEmoji}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-extrabold text-stone-900">
                          {p.name}{' '}
                          {isMe && (
                            <span className="text-xs font-bold text-red-700">(you)</span>
                          )}
                          {p.isHost && (
                            <span className="ml-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                              Host
                            </span>
                          )}
                          {state.rules.usePhysicalTags && state.registeredPlayerIds.includes(p.id) && (
                            <span className="ml-1 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              Tag ✓
                            </span>
                          )}
                        </div>
                        {partner && (
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                            <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
                            Paired with {partner.name}
                          </div>
                        )}
                      </div>
                    </div>

                    {isHost && (isLocal || !p.isHost) && (
                      <button
                        type="button"
                        aria-label={`Remove ${p.name}`}
                        onClick={() =>
                          onDispatch({ type: 'REMOVE_PLAYER', playerId: p.id })
                        }
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-stone-400 active:bg-red-100 active:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {isHost && state.players.length >= 2 && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <Heart className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                      <select
                        aria-label={`Partner for ${p.name}`}
                        value={p.partnerId ?? ''}
                        onChange={(e) =>
                          onDispatch({
                            type: 'SET_PARTNER_PAIR',
                            playerAId: p.id,
                            playerBId: e.target.value || null,
                          })
                        }
                        className="min-h-[38px] flex-1 rounded-xl border border-stone-200 bg-white px-2.5 text-base text-stone-800"
                      >
                        <option value="">Solo (no partner)</option>
                        {state.players
                          .filter((other) => other.id !== p.id)
                          .map((other) => (
                            <option key={other.id} value={other.id}>
                              Partner: {other.avatarEmoji} {other.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Player (Host / One-Device / Friend without phone) */}
          {isHost && (
            <form onSubmit={handleAddPlayer} className="mt-3 flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={isLocal ? 'Add player name…' : 'Add player manually…'}
                className="min-h-[46px] flex-1 rounded-2xl border-2 border-stone-200 bg-stone-50 px-3.5 text-base font-medium outline-none focus:border-red-600 focus:bg-white"
              />
              <button
                type="submit"
                className="flex min-h-[46px] items-center gap-1 rounded-2xl bg-stone-900 px-4 text-sm font-bold text-white active:scale-95"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>
          )}
        </section>

        {/* Host Rule Settings Accordion */}
        {isHost && (
          <section className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left text-sm font-extrabold text-stone-800"
            >
              <span className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-stone-500" />
                House Rules Settings
              </span>
              {showSettings ? (
                <ChevronUp className="h-4 w-4 text-stone-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-stone-400" />
              )}
            </button>

            {showSettings && (
              <div className="space-y-3 border-t border-stone-100 p-4 text-sm">
                <label className="flex items-center justify-between gap-3">
                  <span className="font-medium text-stone-700">Max steals per gift</span>
                  <select
                    value={state.rules.maxStealsPerGift}
                    onChange={(e) =>
                      onDispatch({
                        type: 'UPDATE_RULES',
                        rules: { maxStealsPerGift: Number(e.target.value) },
                      })
                    }
                    className="min-h-[40px] rounded-xl border border-stone-200 bg-stone-50 px-3 text-base font-bold"
                  >
                    <option value={1}>1 steal</option>
                    <option value={2}>2 steals (default)</option>
                    <option value={3}>3 steals</option>
                    <option value={0}>Unlimited</option>
                  </select>
                </label>

                <label className="flex items-center justify-between gap-3">
                  <span className="font-medium text-stone-700">Gift budget label</span>
                  <input
                    type="text"
                    value={state.rules.budgetText}
                    onChange={(e) =>
                      onDispatch({
                        type: 'UPDATE_RULES',
                        rules: { budgetText: e.target.value },
                      })
                    }
                    className="min-h-[40px] w-28 rounded-xl border border-stone-200 bg-stone-50 px-3 text-right text-base font-bold"
                  />
                </label>

                <ToggleRow
                  label="Track secret gift tags (#1…#N)"
                  checked={state.rules.usePhysicalTags}
                  onChange={(v) =>
                    onDispatch({ type: 'UPDATE_RULES', rules: { usePhysicalTags: v } })
                  }
                />
                {!state.rules.usePhysicalTags && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                    Heads up: Turning off secret gift tags disables checking who brought which gift (opening &amp; stealing partner-brought gifts). Blocking direct steals from your partner still works.
                  </p>
                )}
                <ToggleRow
                  label={
                    state.rules.usePhysicalTags
                      ? "Block opening partner's gift"
                      : "Block opening partner's gift (needs tags)"
                  }
                  checked={state.rules.blockPartnerOpen}
                  disabled={!state.rules.usePhysicalTags}
                  onChange={(v) =>
                    onDispatch({ type: 'UPDATE_RULES', rules: { blockPartnerOpen: v } })
                  }
                />
                <ToggleRow
                  label="Block stealing directly from partner"
                  checked={state.rules.blockPartnerStealHolder}
                  onChange={(v) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: { blockPartnerStealHolder: v },
                    })
                  }
                />
                <ToggleRow
                  label={
                    state.rules.usePhysicalTags
                      ? 'Block stealing a gift partner brought'
                      : 'Block stealing a gift partner brought (needs tags)'
                  }
                  checked={state.rules.blockPartnerGiftViaSteal}
                  disabled={!state.rules.usePhysicalTags}
                  onChange={(v) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: { blockPartnerGiftViaSteal: v },
                    })
                  }
                />
                <ToggleRow
                  label="Player #1 bonus final swap"
                  checked={state.rules.allowPlayer1FinalSwap}
                  onChange={(v) =>
                    onDispatch({
                      type: 'UPDATE_RULES',
                      rules: { allowPlayer1FinalSwap: v },
                    })
                  }
                />
              </div>
            )}
          </section>
        )}

        <button
          onClick={() => {
            if (window.confirm('Leave this lobby?')) onLeave();
          }}
          className="w-full py-2 text-center text-xs font-bold text-stone-400"
        >
          Leave Room
        </button>
      </div>

      {/* Bottom Sticky Action Bar */}
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-amber-200/80 bg-[#fefaf3]/95 px-4 pt-3 backdrop-blur-md">
        <div className="mx-auto max-w-md">
          {isHost ? (
            <>
              {!canStartDraw ? (
                <p className="mb-2 text-center text-xs font-semibold text-amber-800">
                  {state.players.length < 2
                    ? 'Add at least 2 players to start.'
                    : `Waiting for ${state.players.length - registeredCount} player(s) to save their secret gift tag (or toggle tags off in Settings).`}
                </p>
              ) : !state.hasValidPartnerMatching ? (
                <p className="mb-2 rounded-xl bg-amber-100 px-3 py-1.5 text-center text-xs font-semibold text-amber-950">
                  Heads up: This small group/couple pairing can&apos;t avoid own/partner gifts for everyone. Add another player or unpair to guarantee strict partner protection.
                </p>
              ) : null}
              <button
                disabled={!canStartDraw}
                onClick={() => onDispatch({ type: 'START_DRAW' })}
                className="min-h-[52px] w-full rounded-2xl bg-red-800 px-5 py-3 text-base font-extrabold text-white shadow-md active:scale-[0.98] disabled:bg-stone-300 disabled:text-stone-500 disabled:shadow-none"
              >
                Start Number Draw 🎲
              </button>
            </>
          ) : (
            <div className="rounded-2xl bg-amber-50 px-4 py-3 text-center text-sm font-bold text-amber-900 ring-1 ring-amber-200">
              Waiting for the host to start the number draw…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-[42px] w-full items-center justify-between gap-3 text-left disabled:opacity-50"
    >
      <span className="font-medium text-stone-700">{label}</span>
      <span
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${
          checked && !disabled ? 'bg-emerald-600' : 'bg-stone-300'
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
            checked && !disabled ? 'translate-x-5.5' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  );
}
