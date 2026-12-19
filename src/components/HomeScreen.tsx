import { BookOpen, Gift, Play, Smartphone, Users, Wifi } from 'lucide-react';
import { useState } from 'react';
import { PLAYER_AVATARS } from '../lib/avatars';
import type { SavedSession } from '../lib/storage';

interface HomeScreenProps {
  initialRoomCode: string | null;
  savedSession: SavedSession | null;
  onHostParty: (name: string, emoji: string) => void;
  onJoinParty: (roomCode: string, name: string, emoji: string) => void;
  onStartLocal: () => void;
  onResumeSession: () => void;
  onOpenRules: () => void;
}

export function HomeScreen({
  initialRoomCode,
  savedSession,
  onHostParty,
  onJoinParty,
  onStartLocal,
  onResumeSession,
  onOpenRules,
}: HomeScreenProps) {
  const [tab, setTab] = useState<'join' | 'host'>(initialRoomCode ? 'join' : 'host');
  const [name, setName] = useState(savedSession?.myName ?? '');
  const [emoji, setEmoji] = useState(savedSession?.myEmoji ?? '🎅');
  const [roomCode, setRoomCode] = useState(initialRoomCode ?? '');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter your name first!');
      return;
    }
    if (tab === 'host') {
      setError('');
      onHostParty(cleanName, emoji);
    } else {
      const cleanCode = roomCode.trim().toUpperCase();
      if (cleanCode.length < 3) {
        setError('Enter the room code from the host.');
        return;
      }
      setError('');
      onJoinParty(cleanCode, cleanName, emoji);
    }
  };

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 py-6">
      <div className="mb-5 text-center">
        <div className="mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-[26px] bg-gradient-to-br from-red-700 to-red-900 text-4xl shadow-lg shadow-red-900/20">
          🎁
        </div>
        <h1 className="text-3xl font-black tracking-tight text-red-950">
          White Elephant
        </h1>
        <p className="mt-1 text-sm font-medium text-stone-600">
          Mobile gift exchange • Automatic rules • Partner protection ❤️
        </p>
      </div>

      {savedSession && savedSession.mode !== 'home' && !initialRoomCode && (
        <button
          onClick={onResumeSession}
          className="animate-pop-in mb-4 flex min-h-[56px] w-full items-center justify-between rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-4 py-3 text-left shadow-sm active:scale-[0.99]"
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Resume Previous Game
            </div>
            <div className="text-sm font-extrabold text-emerald-950">
              {savedSession.mode === 'local'
                ? 'One-Device Party'
                : `Room ${savedSession.roomCode} (${savedSession.mode === 'host' ? 'Host' : savedSession.myName})`}
            </div>
          </div>
          <Play className="h-5 w-5 text-emerald-700" />
        </button>
      )}

      <div className="rounded-3xl border border-amber-200/80 bg-white p-5 shadow-md">
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('host');
              setError('');
            }}
            className={`min-h-[42px] rounded-xl text-sm font-bold transition ${
              tab === 'host'
                ? 'bg-white text-red-900 shadow-sm'
                : 'text-stone-600'
            }`}
          >
            Host Party
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('join');
              setError('');
            }}
            className={`min-h-[42px] rounded-xl text-sm font-bold transition ${
              tab === 'join'
                ? 'bg-white text-red-900 shadow-sm'
                : 'text-stone-600'
            }`}
          >
            Join Room
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'join' && (
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600">
                Room Code
              </label>
              <input
                type="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                maxLength={8}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="e.g. ELF7K"
                className="min-h-[48px] w-full rounded-2xl border-2 border-stone-200 bg-stone-50 px-4 text-center font-mono text-xl font-black tracking-[0.2em] text-red-900 outline-none focus:border-red-600 focus:bg-white"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600">
              Your Name
            </label>
            <input
              type="text"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Maya"
              className="min-h-[48px] w-full rounded-2xl border-2 border-stone-200 bg-stone-50 px-4 text-base font-semibold text-stone-900 outline-none focus:border-red-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600">
              Pick Your Icon
            </label>
            <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
              {PLAYER_AVATARS.slice(0, 10).map((av) => (
                <button
                  key={av}
                  type="button"
                  onClick={() => setEmoji(av)}
                  className={`flex h-11 items-center justify-center rounded-xl text-2xl transition active:scale-90 ${
                    emoji === av
                      ? 'bg-red-100 ring-2 ring-red-700'
                      : 'bg-stone-100 hover:bg-stone-200/70'
                  }`}
                >
                  {av}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-center text-xs font-bold text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-red-800 px-5 py-3 text-base font-extrabold text-white shadow-md shadow-red-900/20 active:scale-[0.98]"
          >
            {tab === 'host' ? (
              <>
                <Users className="h-5 w-5" />
                Create Party Room
              </>
            ) : (
              <>
                <Wifi className="h-5 w-5" />
                Join Party Room
              </>
            )}
          </button>
        </form>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          onClick={onStartLocal}
          className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-stone-200 bg-white px-3 py-2.5 text-center shadow-sm active:scale-[0.98]"
        >
          <div className="flex items-center gap-1.5 text-sm font-bold text-stone-800">
            <Smartphone className="h-4 w-4 text-emerald-700" />
            One Device
          </div>
          <span className="text-[11px] text-stone-500">Offline / Pass-and-Play</span>
        </button>

        <button
          onClick={onOpenRules}
          className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-stone-200 bg-white px-3 py-2.5 text-center shadow-sm active:scale-[0.98]"
        >
          <div className="flex items-center gap-1.5 text-sm font-bold text-stone-800">
            <BookOpen className="h-4 w-4 text-amber-700" />
            Game Rules
          </div>
          <span className="text-[11px] text-stone-500">$25–$30 • Max 2 steals</span>
        </button>
      </div>

      <div className="mt-auto pt-6 text-center text-[11px] text-stone-500">
        <div className="inline-flex items-center gap-1">
          <Gift className="h-3.5 w-3.5 text-red-700" />
          Works on iPhone Safari &amp; Android • Zero login required
        </div>
      </div>
    </div>
  );
}
