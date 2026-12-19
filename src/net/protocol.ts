import type { GameAction, PublicGameState } from '../engine';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export type ClientToHostMessage =
  | {
      type: 'HELLO';
      playerId: string;
      name: string;
      avatarEmoji: string;
      lastKnownVersion: number;
    }
  | {
      type: 'ACTION';
      playerId: string;
      action: GameAction;
    }
  | {
      type: 'PING';
      ts: number;
    };

export type HostToClientMessage =
  | {
      type: 'STATE';
      state: PublicGameState;
    }
  | {
      type: 'NOTICE';
      message: string;
      level?: 'info' | 'warning' | 'error';
    }
  | {
      type: 'PONG';
      ts: number;
    };

export function hostPeerIdForRoom(roomCode: string): string {
  return `we-party-${roomCode.trim().toUpperCase()}`;
}
