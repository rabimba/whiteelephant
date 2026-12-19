export type GamePhase = 'LOBBY' | 'DRAW' | 'PLAYING' | 'FINAL_SWAP' | 'FINISHED';

export interface RuleConfig {
  budgetText: string;
  maxStealsPerGift: number;
  blockPartnerOpen: boolean;
  blockPartnerStealHolder: boolean;
  blockPartnerGiftViaSteal: boolean;
  allowPlayer1FinalSwap: boolean;
  usePhysicalTags: boolean;
}

export const DEFAULT_RULES: RuleConfig = {
  budgetText: '$25–$30',
  maxStealsPerGift: 2,
  blockPartnerOpen: true,
  blockPartnerStealHolder: true,
  blockPartnerGiftViaSteal: true,
  allowPlayer1FinalSwap: false,
  usePhysicalTags: true,
};

export interface Player {
  id: string;
  name: string;
  avatarEmoji: string;
  partnerId: string | null;
  drawOrder: number | null; // 1..N
  isHost: boolean;
  joinedAt: number;
}

export interface Gift {
  id: string;
  physicalTag: string; // e.g., "1", "2", ...
  broughtByPlayerId: string; // Hidden in UI/broadcasts until FINISHED + revealGivers
  isOpened: boolean;
  title?: string;
  emoji?: string;
  photoDataUrl?: string;
  currentHolderId: string | null;
  stealCount: number;
  stolenByPlayerIds: string[];
  openedOrder?: number;
}

export interface LastStealInfo {
  giftId: string;
  fromPlayerId: string;
  byPlayerId: string;
}

export interface PendingUnwrap {
  playerId: string;
  giftId: string;
  physicalTag: string;
  relaxedRule?: boolean;
}

export type LogEntryType =
  | 'SYSTEM'
  | 'JOIN'
  | 'DRAW'
  | 'OPEN'
  | 'STEAL'
  | 'FREEZE'
  | 'FINAL_SWAP'
  | 'FINISH'
  | 'OVERRIDE';

export interface LogEntry {
  id: string;
  timestamp: number;
  type: LogEntryType;
  actorId?: string;
  targetPlayerId?: string;
  giftId?: string;
  message: string;
}

export type StealBlockReason =
  | 'NOT_OPENED'
  | 'NOT_YOUR_TURN'
  | 'OWN_GIFT_HOLDER'
  | 'FROZEN'
  | 'IMMEDIATE_STEAL_BACK'
  | 'ALREADY_STOLEN_BY_ACTOR'
  | 'PARTNER_HOLDER'
  | 'SELF_BROUGHT'
  | 'PARTNER_BRINGER';

export interface StealEligibility {
  allowed: boolean;
  reason?: StealBlockReason;
  shortLabel?: string;
  message?: string;
}

export type GameAction =
  | { type: 'UPDATE_RULES'; rules: Partial<RuleConfig> }
  | { type: 'ADD_PLAYER'; player: { id: string; name: string; avatarEmoji: string; isHost?: boolean; joinedAt?: number } }
  | { type: 'REMOVE_PLAYER'; playerId: string }
  | { type: 'UPDATE_PLAYER'; playerId: string; name?: string; avatarEmoji?: string }
  | { type: 'SET_PARTNER_PAIR'; playerAId: string; playerBId: string | null }
  | { type: 'REGISTER_GIFT_TAG'; playerId: string; physicalTag: string; giftId?: string }
  | { type: 'START_DRAW'; timestamp?: number }
  | { type: 'DRAW_NUMBER'; playerId: string; assignedNumber?: number; timestamp?: number }
  | { type: 'DRAW_ALL_REMAINING'; numbers?: number[]; timestamp?: number }
  | { type: 'START_GAME'; timestamp?: number }
  | { type: 'INITIATE_OPEN'; playerId: string; preferredGiftId?: string; randomRoll?: number; timestamp?: number }
  | { type: 'CANCEL_PENDING_OPEN'; playerId: string }
  | { type: 'COMPLETE_OPEN'; playerId: string; giftId: string; title: string; emoji?: string; photoDataUrl?: string; timestamp?: number }
  | { type: 'STEAL_GIFT'; actorId: string; giftId: string; timestamp?: number }
  | { type: 'PASS_FINAL_SWAP'; actorId: string; timestamp?: number }
  | { type: 'FORCE_FINISH'; timestamp?: number }
  | { type: 'SET_REVEAL_GIVERS'; reveal: boolean }
  | { type: 'HOST_OVERRIDE_TRANSFER'; giftId: string; toPlayerId: string; note?: string; timestamp?: number }
  | { type: 'HOST_ADVANCE_TURN'; timestamp?: number }
  | { type: 'UPDATE_GIFT_DETAILS'; giftId: string; title: string; emoji?: string; photoDataUrl?: string }
  | { type: 'BACK_TO_LOBBY' };

export interface GameState {
  version: number;
  roomCode: string;
  phase: GamePhase;
  rules: RuleConfig;
  players: Player[];
  gifts: Gift[];
  currentActorId: string | null;
  nextTurnIndex: number; // 1-based next player scheduled to take a fresh turn
  lastSteal: LastStealInfo | null;
  pendingUnwrap: PendingUnwrap | null;
  finalSwapUsed: boolean;
  revealGivers: boolean;
  openedCounter: number;
  logs: LogEntry[];
  actionLog: GameAction[];
  baseSnapshot: Omit<GameState, 'actionLog' | 'baseSnapshot'> | null;
}
