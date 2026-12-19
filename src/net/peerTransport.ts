import Peer, { type DataConnection } from 'peerjs';
import {
  hostPeerIdForRoom,
  type ClientToHostMessage,
  type ConnectionStatus,
  type HostToClientMessage,
} from './protocol';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

const PEER_OPTIONS = {
  debug: 0,
  config: {
    iceServers: ICE_SERVERS,
  },
};

export interface HostPeerCallbacks {
  onStatus: (status: ConnectionStatus, detail?: string) => void;
  onClientMessage: (playerId: string, msg: ClientToHostMessage) => void;
  onConnectedCount: (count: number) => void;
}

/**
 * Host side PeerJS manager.
 * Survives iOS Safari tab backgrounding by automatically reconnecting to signaling
 * on `visibilitychange` and `online` events, and tracking each connected guest by playerId.
 */
export class HostPeerServer {
  private peer: Peer | null = null;
  private roomCode: string;
  private callbacks: HostPeerCallbacks;
  private conns = new Map<string, DataConnection>(); // playerId -> DataConnection
  private anonConns = new Set<DataConnection>();
  private destroyed = false;
  private retryTimer: number | null = null;
  private retryAttempt = 0;

  constructor(roomCode: string, callbacks: HostPeerCallbacks) {
    this.roomCode = roomCode.toUpperCase();
    this.callbacks = callbacks;
    this.connect();
    window.addEventListener('visibilitychange', this.handleWake);
    window.addEventListener('online', this.handleWake);
  }

  private handleWake = () => {
    if (this.destroyed) return;
    if (document.visibilityState !== 'visible') return;
    if (!this.peer || this.peer.destroyed) {
      this.connect();
    } else if (this.peer.disconnected) {
      try {
        this.callbacks.onStatus('reconnecting', 'Reconnecting room...');
        this.peer.reconnect();
      } catch {
        this.connect();
      }
    }
  };

  private scheduleRetry(reason?: string) {
    if (this.destroyed || this.retryTimer !== null) return;
    const delay = Math.min(6000, 1000 * Math.pow(1.6, this.retryAttempt));
    this.retryAttempt += 1;
    this.callbacks.onStatus('reconnecting', reason || 'Reconnecting...');
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  private connect() {
    if (this.destroyed) return;
    this.callbacks.onStatus(this.retryAttempt > 0 ? 'reconnecting' : 'connecting');

    if (this.peer && !this.peer.destroyed) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
    }

    const peerId = hostPeerIdForRoom(this.roomCode);
    const peer = new Peer(peerId, PEER_OPTIONS);
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed || this.peer !== peer) return;
      this.retryAttempt = 0;
      this.callbacks.onStatus('connected');
    });

    peer.on('connection', (conn) => {
      if (this.destroyed || this.peer !== peer) return;
      this.attachConnection(conn);
    });

    peer.on('disconnected', () => {
      if (this.destroyed || this.peer !== peer) return;
      this.callbacks.onStatus('reconnecting', 'Signal interrupted');
      try {
        peer.reconnect();
      } catch {
        this.scheduleRetry();
      }
    });

    peer.on('error', (err) => {
      if (this.destroyed || this.peer !== peer) return;
      // unavailable-id often happens briefly when host refreshes on iOS Safari
      if (err.type === 'unavailable-id') {
        if (this.retryAttempt >= 5) {
          this.callbacks.onStatus('error', 'Room code is already in use by another tab or device.');
          return;
        }
        this.scheduleRetry('Resuming room...');
      } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed') {
        this.scheduleRetry('Connection paused — retrying...');
      } else {
        this.callbacks.onStatus('error', err.message || 'Connection issue');
      }
    });
  }

  private attachConnection(conn: DataConnection) {
    this.anonConns.add(conn);
    let boundPlayerId: string | null = null;

    conn.on('data', (raw) => {
      const msg = raw as ClientToHostMessage;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'PING') {
        try {
          conn.send({ type: 'PONG', ts: msg.ts } satisfies HostToClientMessage);
        } catch {
          // ignore
        }
        return;
      }

      if (msg.type === 'HELLO') {
        boundPlayerId = msg.playerId;
        this.anonConns.delete(conn);
        const existing = this.conns.get(msg.playerId);
        if (existing && existing !== conn) {
          try {
            existing.close();
          } catch {
            // ignore
          }
        }
        this.conns.set(msg.playerId, conn);
        this.callbacks.onConnectedCount(this.conns.size);
        this.callbacks.onClientMessage(msg.playerId, msg);
        return;
      }

      if (msg.type === 'ACTION') {
        const sender = boundPlayerId ?? msg.playerId;
        this.callbacks.onClientMessage(sender, msg);
      }
    });

    const cleanup = () => {
      this.anonConns.delete(conn);
      if (boundPlayerId && this.conns.get(boundPlayerId) === conn) {
        this.conns.delete(boundPlayerId);
        this.callbacks.onConnectedCount(this.conns.size);
      }
    };

    conn.on('close', cleanup);
    conn.on('error', cleanup);
  }

  public sendTo(playerId: string, msg: HostToClientMessage): void {
    const conn = this.conns.get(playerId);
    if (conn && conn.open) {
      try {
        conn.send(msg);
      } catch {
        // ignore transient send error
      }
    }
  }

  public getConnectedPlayerIds(): string[] {
    return Array.from(this.conns.entries())
      .filter(([, c]) => c.open)
      .map(([id]) => id);
  }

  public reconnectNow(): void {
    this.retryAttempt = 0;
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.connect();
  }

  public destroy(): void {
    this.destroyed = true;
    window.removeEventListener('visibilitychange', this.handleWake);
    window.removeEventListener('online', this.handleWake);
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    for (const c of this.conns.values()) {
      try {
        c.close();
      } catch {
        // ignore
      }
    }
    this.conns.clear();
    this.anonConns.clear();
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peer = null;
  }
}

export interface GuestPeerCallbacks {
  onStatus: (status: ConnectionStatus, detail?: string) => void;
  onHostMessage: (msg: HostToClientMessage) => void;
  getHelloPayload: () => ClientToHostMessage;
}

/**
 * Guest side PeerJS manager.
 * Built for iOS Safari: sends keepalive pings, reconnects automatically on
 * visibilitychange (returning from Camera/Messages/lock screen) or network blips,
 * and requests a fresh authoritative state snapshot immediately after every reconnect.
 */
export class GuestPeerClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private roomCode: string;
  private callbacks: GuestPeerCallbacks;
  private destroyed = false;
  private retryTimer: number | null = null;
  private pingTimer: number | null = null;
  private retryAttempt = 0;
  private lastPongAt = 0;

  constructor(roomCode: string, callbacks: GuestPeerCallbacks) {
    this.roomCode = roomCode.toUpperCase();
    this.callbacks = callbacks;
    this.lastPongAt = Date.now();
    this.connect();
    window.addEventListener('visibilitychange', this.handleWake);
    window.addEventListener('online', this.handleWake);
    this.pingTimer = window.setInterval(this.sendPing, 8000);
  }

  private sendPing = () => {
    if (this.destroyed || document.visibilityState !== 'visible') return;
    if (this.conn && this.conn.open) {
      // Detect half-open WebRTC connections after Wi-Fi/cellular switch
      if (Date.now() - this.lastPongAt > 20000) {
        this.lastPongAt = Date.now();
        this.scheduleRetry('Connection stalled — reconnecting...');
        this.connectHost();
        return;
      }
      try {
        this.conn.send({ type: 'PING', ts: Date.now() } satisfies ClientToHostMessage);
      } catch {
        this.handleWake();
      }
    } else if (!this.retryTimer) {
      this.handleWake();
    }
  };

  private handleWake = () => {
    if (this.destroyed) return;
    if (document.visibilityState !== 'visible') return;
    if (this.conn && this.conn.open) {
      // Re-sync state in case we missed a turn while backgrounded
      this.send(this.callbacks.getHelloPayload());
      return;
    }
    this.retryAttempt = 0;
    this.connectHost();
  };

  private scheduleRetry(detail?: string) {
    if (this.destroyed || this.retryTimer !== null) return;
    const delay = Math.min(6000, 900 * Math.pow(1.6, this.retryAttempt));
    this.retryAttempt += 1;
    this.callbacks.onStatus('reconnecting', detail || 'Waiting for host...');
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      this.connectHost();
    }, delay);
  }

  private connect() {
    if (this.destroyed) return;
    this.callbacks.onStatus('connecting', 'Connecting to party...');

    if (this.peer && !this.peer.destroyed) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
    }

    const peer = new Peer(PEER_OPTIONS);
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed || this.peer !== peer) return;
      this.connectHost();
    });

    peer.on('disconnected', () => {
      if (this.destroyed || this.peer !== peer) return;
      try {
        peer.reconnect();
      } catch {
        this.scheduleRetry('Reconnecting...');
      }
    });

    peer.on('error', (err) => {
      if (this.destroyed || this.peer !== peer) return;
      if (err.type === 'peer-unavailable') {
        if (this.retryAttempt >= 5) {
          this.callbacks.onStatus('error', 'Room not found — double-check the code and make sure the host phone is open.');
          return;
        }
        this.scheduleRetry('Looking for host room...');
      } else {
        this.scheduleRetry('Reconnecting...');
      }
    });
  }

  private connectHost() {
    if (this.destroyed) return;
    if (!this.peer || this.peer.destroyed) {
      this.connect();
      return;
    }
    if (this.peer.disconnected) {
      try {
        this.peer.reconnect();
      } catch {
        this.connect();
        return;
      }
    }

    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }

    const hostId = hostPeerIdForRoom(this.roomCode);
    const conn = this.peer.connect(hostId, { reliable: true });
    this.conn = conn;

    conn.on('open', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.retryAttempt = 0;
      this.lastPongAt = Date.now();
      this.callbacks.onStatus('connected');
      this.send(this.callbacks.getHelloPayload());
    });

    conn.on('data', (raw) => {
      if (this.destroyed || this.conn !== conn) return;
      const msg = raw as HostToClientMessage;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'PONG') {
        this.lastPongAt = Date.now();
        return;
      }
      this.callbacks.onHostMessage(msg);
    });

    conn.on('close', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.scheduleRetry('Reconnecting to host...');
    });

    conn.on('error', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.scheduleRetry('Reconnecting to host...');
    });
  }

  public send(msg: ClientToHostMessage): boolean {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
        return true;
      } catch {
        this.scheduleRetry('Retrying send...');
        return false;
      }
    }
    this.scheduleRetry('Connecting to host...');
    return false;
  }

  public reconnectNow(): void {
    this.retryAttempt = 0;
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.connectHost();
  }

  public destroy(): void {
    this.destroyed = true;
    window.removeEventListener('visibilitychange', this.handleWake);
    window.removeEventListener('online', this.handleWake);
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    try {
      this.conn?.close();
    } catch {
      // ignore
    }
    this.conn = null;
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peer = null;
  }
}
