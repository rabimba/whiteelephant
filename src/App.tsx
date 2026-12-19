import confetti from 'canvas-confetti';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DrawScreen } from './components/DrawScreen';
import { FinishedScreen } from './components/FinishedScreen';
import { GameBoard } from './components/GameBoard';
import { HomeScreen } from './components/HomeScreen';
import { HostDrawer } from './components/HostDrawer';
import { LobbyScreen } from './components/LobbyScreen';
import { QrModal } from './components/QrModal';
import { RulesModal } from './components/RulesModal';
import {
  applyAction,
  canUndo,
  createInitialState,
  projectStateForViewer,
  undoLastAction,
  type GameAction,
  type GameState,
  type PublicGameState,
} from './engine';
import { initAudioUnlock, playChime, setAudioMuted } from './lib/audio';
import {
  clearRoomCodeFromUrl,
  generatePlayerId,
  generateRoomCode,
  getRoomCodeFromUrl,
} from './lib/ids';
import {
  loadHostState,
  loadMuted,
  loadSession,
  saveHostState,
  saveMuted,
  saveSession,
  type AppMode,
  type SavedSession,
} from './lib/storage';
import { useWakeLock } from './lib/wakeLock';
import { GuestPeerClient, HostPeerServer } from './net/peerTransport';
import type { ClientToHostMessage, ConnectionStatus, HostToClientMessage } from './net/protocol';

function isGuestActionAllowed(senderPlayerId: string, action: GameAction): boolean {
  switch (action.type) {
    case 'REGISTER_GIFT_TAG':
    case 'DRAW_NUMBER':
    case 'INITIATE_OPEN':
    case 'CANCEL_PENDING_OPEN':
    case 'COMPLETE_OPEN':
    case 'UPDATE_PLAYER':
      return action.playerId === senderPlayerId;
    case 'STEAL_GIFT':
    case 'PASS_FINAL_SWAP':
      return action.actorId === senderPlayerId;
    default:
      return false;
  }
}

export function App() {
  const initialRoomFromUrl = useMemo(() => getRoomCodeFromUrl(), []);
  const [savedSession, setSavedSession] = useState<SavedSession | null>(() => loadSession());

  const [mode, setMode] = useState<AppMode>('home');
  const [roomCode, setRoomCode] = useState<string>('');
  const [myPlayerId, setMyPlayerId] = useState<string>(
    () => savedSession?.myPlayerId || generatePlayerId()
  );
  const [myName, setMyName] = useState<string>(savedSession?.myName || '');
  const [myEmoji, setMyEmoji] = useState<string>(savedSession?.myEmoji || '🎅');

  // Authoritative state (used in 'local' and 'host' modes)
  const [hostState, setHostState] = useState<GameState | null>(null);
  const hostStateRef = useRef<GameState | null>(null);

  // Guest projected state (received from Host)
  const [guestState, setGuestState] = useState<PublicGameState | null>(null);
  const guestStateRef = useRef<PublicGameState | null>(null);

  // Networking
  const hostServerRef = useRef<HostPeerServer | null>(null);
  const guestClientRef = useRef<GuestPeerClient | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [connectionDetail, setConnectionDetail] = useState<string | null>(null);
  const [connectedCount, setConnectedCount] = useState<number>(0);

  // Modals / UX
  const [rulesOpen, setRulesOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [hostDrawerOpen, setHostDrawerOpen] = useState(false);
  const [hostActingAsId, setHostActingAsId] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => loadMuted());
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const lastLogIdRef = useRef<string | null>(null);
  const lastActorIdRef = useRef<string | null>(null);

  useEffect(() => {
    initAudioUnlock();
  }, []);

  useEffect(() => {
    setAudioMuted(muted);
    saveMuted(muted);
  }, [muted]);

  useEffect(() => {
    hostStateRef.current = hostState;
  }, [hostState]);

  useEffect(() => {
    guestStateRef.current = guestState;
  }, [guestState]);

  // Keep screen awake on Host phone (iOS Safari 16.4+)
  useWakeLock(mode === 'host' && hostState?.phase !== 'FINISHED');

  const showToast = useCallback((message: string, duration = 2600) => {
    setToast(message);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, duration);
  }, []);

  const broadcastToAllGuests = useCallback((next: GameState) => {
    const server = hostServerRef.current;
    if (!server) return;
    for (const pid of server.getConnectedPlayerIds()) {
      server.sendTo(pid, {
        type: 'STATE',
        state: projectStateForViewer(next, pid),
      });
    }
  }, []);

  const commitHostState = useCallback(
    (next: GameState) => {
      hostStateRef.current = next;
      setHostState(next);
      saveHostState(next);
      broadcastToAllGuests(next);
    },
    [broadcastToAllGuests]
  );

  // Stop any active peer connections cleanly
  const teardownNetwork = useCallback(() => {
    hostServerRef.current?.destroy();
    hostServerRef.current = null;
    guestClientRef.current?.destroy();
    guestClientRef.current = null;
    setConnectionStatus('idle');
    setConnectionDetail(null);
    setConnectedCount(0);
  }, []);

  useEffect(() => {
    return () => {
      teardownNetwork();
    };
  }, [teardownNetwork]);

  // Start Host Peer Server
  const startHostServer = useCallback(
    (code: string) => {
      teardownNetwork();
      const server = new HostPeerServer(code, {
        onStatus: (status, detail) => {
          setConnectionStatus(status);
          if (status === 'error' && detail) showToast(detail, 3500);
        },
        onConnectedCount: setConnectedCount,
        onClientMessage: (senderId: string, msg: ClientToHostMessage) => {
          const current = hostStateRef.current;
          if (!current) return;

          if (msg.type === 'HELLO') {
            let updated = current;
            const existing = current.players.find((p) => p.id === msg.playerId);
            if (!existing && current.phase === 'LOBBY') {
              updated = applyAction(current, {
                type: 'ADD_PLAYER',
                player: {
                  id: msg.playerId,
                  name: msg.name,
                  avatarEmoji: msg.avatarEmoji,
                  isHost: false,
                },
              });
              commitHostState(updated);
              showToast(`${msg.avatarEmoji} ${msg.name} joined!`);
            } else if (existing) {
              // Ensure latest projected state is sent immediately on reconnect
              server.sendTo(msg.playerId, {
                type: 'STATE',
                state: projectStateForViewer(updated, msg.playerId),
              });
            } else {
              server.sendTo(msg.playerId, {
                type: 'NOTICE',
                level: 'warning',
                message: 'This game has already started!',
              });
            }
            return;
          }

          if (msg.type === 'ACTION') {
            if (!isGuestActionAllowed(senderId, msg.action)) {
              server.sendTo(senderId, {
                type: 'NOTICE',
                level: 'error',
                message: 'Only the host can perform that action.',
              });
              return;
            }
            // Pin deterministic values on host so undo/replay matches 100%
            let act: GameAction = msg.action;
            if (act.type === 'INITIATE_OPEN' && act.randomRoll === undefined) {
              act = { ...act, randomRoll: Math.random() };
            }
            if (act.type === 'DRAW_NUMBER' && act.assignedNumber === undefined) {
              const used = new Set(
                current.players.filter((p) => p.drawOrder !== null).map((p) => p.drawOrder!)
              );
              const available = Array.from(
                { length: current.players.length },
                (_, i) => i + 1
              ).filter((n) => !used.has(n));
              if (available.length > 0) {
                act = {
                  ...act,
                  assignedNumber: available[Math.floor(Math.random() * available.length)],
                };
              }
            }
            const next = applyAction(current, act);
            if (next !== current) {
              commitHostState(next);
            } else {
              if (act.type === 'REGISTER_GIFT_TAG') {
                server.sendTo(senderId, {
                  type: 'NOTICE',
                  level: 'warning',
                  message: `Tag #${act.physicalTag} is already claimed by someone else — pick another!`,
                });
              }
              server.sendTo(senderId, {
                type: 'STATE',
                state: projectStateForViewer(current, senderId),
              });
            }
          }
        },
      });
      hostServerRef.current = server;
    },
    [commitHostState, showToast, teardownNetwork]
  );

  // Start Guest Peer Client
  const startGuestClient = useCallback(
    (code: string, pid: string, name: string, emoji: string) => {
      teardownNetwork();
      const client = new GuestPeerClient(code, {
        onStatus: (status, detail) => {
          setConnectionStatus(status);
          setConnectionDetail(detail ?? null);
        },
        getHelloPayload: () => ({
          type: 'HELLO',
          playerId: pid,
          name,
          avatarEmoji: emoji,
          lastKnownVersion: guestStateRef.current?.version ?? -1,
        }),
        onHostMessage: (msg: HostToClientMessage) => {
          if (msg.type === 'STATE') {
            setGuestState(msg.state);
          } else if (msg.type === 'NOTICE') {
            showToast(msg.message, 3200);
          }
        },
      });
      guestClientRef.current = client;
    },
    [showToast, teardownNetwork]
  );

  // Public state rendered by UI (strictly hides secret givers even on Host phone!)
  const viewState: PublicGameState | null = useMemo(() => {
    if (mode === 'guest') return guestState;
    if (!hostState) return null;
    // In local mode OR when host steps in for a guest's dead phone during active play,
    // project from the active player's perspective so their pending tag and steal eligibility work.
    const isPlayingPhase =
      hostState.phase === 'PLAYING' || hostState.phase === 'FINAL_SWAP';
    const effectiveViewerId =
      mode === 'local'
        ? isPlayingPhase
          ? hostState.currentActorId
          : null
        : isPlayingPhase && hostActingAsId && hostActingAsId === hostState.currentActorId
          ? hostActingAsId
          : myPlayerId;
    return projectStateForViewer(hostState, effectiveViewerId);
  }, [mode, guestState, hostState, myPlayerId, hostActingAsId]);

  // Chimes & subtle confetti feedback on state transitions
  useEffect(() => {
    if (!viewState) return;
    const latest = viewState.logs[viewState.logs.length - 1];
    if (latest && latest.id !== lastLogIdRef.current) {
      if (lastLogIdRef.current !== null) {
        if (latest.type === 'DRAW') playChime('draw');
        else if (latest.type === 'OPEN') playChime('open');
        else if (latest.type === 'STEAL') playChime('steal');
        else if (latest.type === 'FREEZE') {
          playChime('freeze');
          confetti({
            particleCount: 35,
            spread: 60,
            origin: { y: 0.4 },
            colors: ['#0284c7', '#38bdf8', '#e0f2fe', '#ffffff'],
          });
        } else if (latest.type === 'FINISH' || latest.type === 'FINAL_SWAP') {
          playChime('win');
        }
      }
      lastLogIdRef.current = latest.id;
    }

    if (
      mode !== 'local' &&
      viewState.currentActorId === myPlayerId &&
      lastActorIdRef.current !== myPlayerId &&
      (viewState.phase === 'PLAYING' || viewState.phase === 'FINAL_SWAP')
    ) {
      playChime('turn');
      showToast("🎉 It's your turn!");
    }
    lastActorIdRef.current = viewState.currentActorId;
  }, [viewState, mode, myPlayerId, showToast]);

  // Actions from UI
  const dispatch = useCallback(
    (action: GameAction) => {
      if (mode === 'guest') {
        const sent = guestClientRef.current?.send({
          type: 'ACTION',
          playerId: myPlayerId,
          action,
        });
        if (!sent) showToast('Still connecting to host — try again in a moment.');
        return;
      }

      const current = hostStateRef.current;
      if (!current) return;

      // Pin deterministic randomness on Host for clean replay/undo
      let act: GameAction = action;
      if (act.type === 'INITIATE_OPEN' && act.randomRoll === undefined) {
        act = { ...act, randomRoll: Math.random() };
      }
      if (act.type === 'DRAW_NUMBER' && act.assignedNumber === undefined) {
        const used = new Set(
          current.players.filter((p) => p.drawOrder !== null).map((p) => p.drawOrder!)
        );
        const available = Array.from(
          { length: current.players.length },
          (_, i) => i + 1
        ).filter((n) => !used.has(n));
        if (available.length > 0) {
          act = {
            ...act,
            assignedNumber: available[Math.floor(Math.random() * available.length)],
          };
        }
      }
      if (act.type === 'DRAW_ALL_REMAINING' && !act.numbers) {
        const undrawn = current.players.filter((p) => p.drawOrder === null);
        const used = new Set(
          current.players.filter((p) => p.drawOrder !== null).map((p) => p.drawOrder!)
        );
        const pool = Array.from({ length: current.players.length }, (_, i) => i + 1).filter(
          (n) => !used.has(n)
        );
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        act = { ...act, numbers: pool.slice(0, undrawn.length) };
      }

      const next = applyAction(current, act);
      if (next !== current) {
        commitHostState(next);
        if (act.type === 'STEAL_GIFT' || act.type === 'COMPLETE_OPEN' || act.type === 'PASS_FINAL_SWAP') {
          setHostActingAsId(null);
        }
      } else if (act.type === 'REGISTER_GIFT_TAG') {
        showToast(`Tag #${act.physicalTag} is already taken — double-check your sticker!`);
      } else if (act.type === 'HOST_ADVANCE_TURN') {
        showToast('Unopened gifts remain — open or manually transfer a gift before finishing.');
      }
    },
    [mode, myPlayerId, commitHostState, showToast]
  );

  const handleUndo = useCallback(() => {
    const current = hostStateRef.current;
    if (!current || !canUndo(current)) return;
    const rebuilt = undoLastAction(current);
    commitHostState(rebuilt);
    showToast('Undid last move ↩️');
  }, [commitHostState, showToast]);

  const handleHostParty = (name: string, emoji: string) => {
    const code = generateRoomCode();
    const pid = myPlayerId || generatePlayerId();
    setMyPlayerId(pid);
    setMyName(name);
    setMyEmoji(emoji);
    setRoomCode(code);
    clearRoomCodeFromUrl();

    let state = createInitialState(code);
    state = applyAction(state, {
      type: 'ADD_PLAYER',
      player: { id: pid, name, avatarEmoji: emoji, isHost: true },
    });
    commitHostState(state);
    const nextSession: SavedSession = {
      mode: 'host',
      roomCode: code,
      myPlayerId: pid,
      myName: name,
      myEmoji: emoji,
    };
    saveSession(nextSession);
    setSavedSession(nextSession);
    setMode('host');
    startHostServer(code);
    setQrOpen(true);
  };

  const handleJoinParty = (code: string, name: string, emoji: string) => {
    const pid = myPlayerId || generatePlayerId();
    const cleanCode = code.toUpperCase();
    setMyPlayerId(pid);
    setMyName(name);
    setMyEmoji(emoji);
    setRoomCode(cleanCode);
    setGuestState(null);
    const nextSession: SavedSession = {
      mode: 'guest',
      roomCode: cleanCode,
      myPlayerId: pid,
      myName: name,
      myEmoji: emoji,
    };
    saveSession(nextSession);
    setSavedSession(nextSession);
    setMode('guest');
    startGuestClient(cleanCode, pid, name, emoji);
  };

  const handleStartLocal = () => {
    const code = 'LOCAL';
    setRoomCode(code);
    clearRoomCodeFromUrl();
    const savedLocal = loadHostState(code);
    const state = savedLocal && savedLocal.players.length > 0 ? savedLocal : createInitialState(code);
    commitHostState(state);
    const nextSession: SavedSession = {
      mode: 'local',
      roomCode: code,
      myPlayerId,
      myName: myName || 'Host',
      myEmoji,
    };
    saveSession(nextSession);
    setSavedSession(nextSession);
    setMode('local');
  };

  const handleResumeSession = () => {
    const saved = loadSession();
    if (!saved) return;
    setMyPlayerId(saved.myPlayerId);
    setMyName(saved.myName);
    setMyEmoji(saved.myEmoji);
    setRoomCode(saved.roomCode);

    if (saved.mode === 'host' || saved.mode === 'local') {
      const savedState = loadHostState(saved.roomCode);
      if (!savedState) {
        showToast('Previous game not found — start a new room.');
        saveSession(null);
        setSavedSession(null);
        return;
      }
      setHostState(savedState);
      hostStateRef.current = savedState;
      setMode(saved.mode);
      if (saved.mode === 'host') startHostServer(saved.roomCode);
    } else if (saved.mode === 'guest') {
      setGuestState(null);
      setMode('guest');
      startGuestClient(saved.roomCode, saved.myPlayerId, saved.myName, saved.myEmoji);
    }
  };

  const handleLeaveToHome = () => {
    teardownNetwork();
    clearRoomCodeFromUrl();
    setHostActingAsId(null);
    setGuestState(null);
    setSavedSession(loadSession());
    setMode('home');
  };

  const isHost = mode === 'host' || mode === 'local';
  const isLocal = mode === 'local';

  // Connecting Screen for Guest before first state snapshot arrives
  const guestConnecting = mode === 'guest' && !guestState;

  return (
    <div className="relative min-h-[100dvh] bg-[#fefaf3]">
      {/* Subtle floating toast */}
      {toast && (
        <div className="safe-top pointer-events-none fixed inset-x-0 top-3 z-[60] flex justify-center px-4">
          <div className="animate-pop-in rounded-full bg-stone-900/92 px-4 py-2 text-xs font-bold text-white shadow-lg backdrop-blur">
            {toast}
          </div>
        </div>
      )}

      {mode === 'home' && (
        <HomeScreen
          initialRoomCode={initialRoomFromUrl}
          savedSession={savedSession}
          onHostParty={handleHostParty}
          onJoinParty={handleJoinParty}
          onStartLocal={handleStartLocal}
          onResumeSession={handleResumeSession}
          onOpenRules={() => setRulesOpen(true)}
        />
      )}

      {guestConnecting && (
        <div className="safe-top safe-bottom mx-auto flex min-h-[100dvh] max-w-sm flex-col items-center justify-center px-6 text-center">
          <div className="animate-wiggle mb-4 text-6xl">🎁</div>
          <h2 className="text-xl font-black text-red-950">
            {connectionStatus === 'error'
              ? `Couldn't Join ${roomCode}`
              : `Joining Room ${roomCode}…`}
          </h2>
          <p className="mt-2 text-sm text-stone-600">
            {connectionStatus === 'error' && connectionDetail
              ? connectionDetail
              : connectionStatus === 'reconnecting'
                ? 'Looking for the host phone. Make sure the host has the room open!'
                : 'Connecting directly to the host phone…'}
          </p>
          <div className="mt-6 flex gap-2">
            <button
              onClick={() => guestClientRef.current?.reconnectNow()}
              className="min-h-[44px] rounded-2xl bg-red-800 px-5 text-sm font-bold text-white active:scale-95"
            >
              Retry Now
            </button>
            <button
              onClick={handleLeaveToHome}
              className="min-h-[44px] rounded-2xl border border-stone-300 bg-white px-5 text-sm font-bold text-stone-700"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {mode !== 'home' && viewState && viewState.phase === 'LOBBY' && (
        <LobbyScreen
          state={viewState}
          myPlayerId={myPlayerId}
          isHost={isHost}
          isLocal={isLocal}
          connectedCount={connectedCount}
          onDispatch={dispatch}
          onShowQr={() => setQrOpen(true)}
          onOpenRules={() => setRulesOpen(true)}
          onLeave={handleLeaveToHome}
        />
      )}

      {mode !== 'home' && viewState && viewState.phase === 'DRAW' && (
        <DrawScreen
          state={viewState}
          myPlayerId={myPlayerId}
          isHost={isHost}
          isLocal={isLocal}
          onDispatch={dispatch}
          onLeave={handleLeaveToHome}
        />
      )}

      {mode !== 'home' &&
        viewState &&
        (viewState.phase === 'PLAYING' || viewState.phase === 'FINAL_SWAP') && (
          <GameBoard
            state={viewState}
            myPlayerId={myPlayerId}
            isHost={isHost}
            isLocal={isLocal}
            hostActingAsId={hostActingAsId}
            connectionStatus={connectionStatus}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onDispatch={dispatch}
            onOpenHostDrawer={() => setHostDrawerOpen(true)}
            onOpenRules={() => setRulesOpen(true)}
            onLeave={handleLeaveToHome}
          />
        )}

      {mode !== 'home' && viewState && viewState.phase === 'FINISHED' && (
        <FinishedScreen
          state={viewState}
          isHost={isHost}
          onDispatch={dispatch}
          onNewParty={handleLeaveToHome}
        />
      )}

      {/* Shared Modals */}
      <RulesModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        rules={viewState?.rules}
      />

      {roomCode && mode !== 'local' && (
        <QrModal
          open={qrOpen}
          onClose={() => setQrOpen(false)}
          roomCode={roomCode}
          connectedCount={mode === 'host' ? connectedCount : undefined}
        />
      )}

      {isHost && viewState && (
        <HostDrawer
          open={hostDrawerOpen}
          onClose={() => setHostDrawerOpen(false)}
          state={viewState}
          canUndo={hostState ? canUndo(hostState) : false}
          isMultiplayer={!isLocal}
          onUndo={handleUndo}
          onShowQr={() => setQrOpen(true)}
          onAdvanceTurn={() => dispatch({ type: 'HOST_ADVANCE_TURN' })}
          onOverrideTransfer={(giftId, toPlayerId) =>
            dispatch({ type: 'HOST_OVERRIDE_TRANSFER', giftId, toPlayerId })
          }
          onForceFinish={() => dispatch({ type: 'FORCE_FINISH' })}
          onBackToLobby={() => dispatch({ type: 'BACK_TO_LOBBY' })}
          onLeaveRoom={handleLeaveToHome}
          hostActingAsId={hostActingAsId}
          onToggleActAsHost={setHostActingAsId}
        />
      )}
    </div>
  );
}

export default App;
