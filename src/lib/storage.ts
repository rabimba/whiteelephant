import type { GameState } from '../engine';

const SESSION_KEY = 'we_session_v1';
const HOST_STATE_PREFIX = 'we_host_state_v1_';
const MUTE_KEY = 'we_sound_muted_v1';

export type AppMode = 'home' | 'local' | 'host' | 'guest';

export interface SavedSession {
  mode: AppMode;
  roomCode: string;
  myPlayerId: string;
  myName: string;
  myEmoji: string;
}

export function loadSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedSession;
  } catch {
    return null;
  }
}

export function saveSession(session: SavedSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore quota errors
  }
}

export function loadHostState(roomCode: string): GameState | null {
  try {
    const raw = localStorage.getItem(HOST_STATE_PREFIX + roomCode.toUpperCase());
    if (!raw) return null;
    return JSON.parse(raw) as GameState;
  } catch {
    return null;
  }
}

export function saveHostState(state: GameState): void {
  try {
    localStorage.setItem(
      HOST_STATE_PREFIX + state.roomCode.toUpperCase(),
      JSON.stringify(state)
    );
  } catch {
    // Fallback 1: strip photos from actionLog (keeps visible gift thumbnails)
    try {
      const lean: GameState = {
        ...state,
        actionLog: state.actionLog.map((a) =>
          a.type === 'COMPLETE_OPEN' ? { ...a, photoDataUrl: undefined } : a
        ),
      };
      localStorage.setItem(
        HOST_STATE_PREFIX + state.roomCode.toUpperCase(),
        JSON.stringify(lean)
      );
    } catch {
      // Fallback 2: strip photos everywhere so game state is never lost on full iOS quota
      try {
        const minimal: GameState = {
          ...state,
          gifts: state.gifts.map((g) => ({ ...g, photoDataUrl: undefined })),
          actionLog: state.actionLog.map((a) =>
            a.type === 'COMPLETE_OPEN' ? { ...a, photoDataUrl: undefined } : a
          ),
        };
        localStorage.setItem(
          HOST_STATE_PREFIX + state.roomCode.toUpperCase(),
          JSON.stringify(minimal)
        );
      } catch {
        // ignore
      }
    }
  }
}

export function clearHostState(roomCode: string): void {
  try {
    localStorage.removeItem(HOST_STATE_PREFIX + roomCode.toUpperCase());
  } catch {
    // ignore
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}
