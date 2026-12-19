import { pickSafeGiftToOpen } from './matching';
import { getPlayerByDrawOrder, getStealEligibility, isGiftFrozen } from './rules';
import {
  DEFAULT_RULES,
  type GameAction,
  type GameState,
  type Gift,
  type LogEntry,
  type Player,
  type RuleConfig,
} from './types';

function makeLog(
  state: GameState,
  type: LogEntry['type'],
  message: string,
  extra: Partial<LogEntry> = {},
  timestamp = Date.now()
): LogEntry {
  return {
    id: `log-${state.version + 1}-${state.logs.length}`,
    timestamp,
    type,
    message,
    ...extra,
  };
}

function cloneCore(state: GameState): Omit<GameState, 'actionLog' | 'baseSnapshot'> {
  return {
    version: state.version,
    roomCode: state.roomCode,
    phase: state.phase,
    rules: { ...state.rules },
    players: state.players.map((p) => ({ ...p })),
    gifts: state.gifts.map((g) => ({
      ...g,
      stolenByPlayerIds: [...g.stolenByPlayerIds],
    })),
    currentActorId: state.currentActorId,
    nextTurnIndex: state.nextTurnIndex,
    lastSteal: state.lastSteal ? { ...state.lastSteal } : null,
    pendingUnwrap: state.pendingUnwrap ? { ...state.pendingUnwrap } : null,
    finalSwapUsed: state.finalSwapUsed,
    revealGivers: state.revealGivers,
    openedCounter: state.openedCounter,
    logs: state.logs.map((l) => ({ ...l })),
  };
}

export function createInitialState(
  roomCode: string,
  rules: Partial<RuleConfig> = {}
): GameState {
  const core: Omit<GameState, 'actionLog' | 'baseSnapshot'> = {
    version: 0,
    roomCode: roomCode.toUpperCase(),
    phase: 'LOBBY',
    rules: { ...DEFAULT_RULES, ...rules },
    players: [],
    gifts: [],
    currentActorId: null,
    nextTurnIndex: 1,
    lastSteal: null,
    pendingUnwrap: null,
    finalSwapUsed: false,
    revealGivers: false,
    openedCounter: 0,
    logs: [],
  };
  const secretSalt = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const baseWithSalt = {
    ...cloneCore(core as GameState),
    _idSalt: secretSalt,
  };
  return {
    ...core,
    actionLog: [],
    baseSnapshot: baseWithSalt,
  };
}

function hashOpaqueId(seed: string): string {
  // Pure deterministic 2x32-bit mixing hash (no Math.random inside reducer so undo replay matches 100%)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  h1 = (h1 ^ (h1 >>> 16)) >>> 0;
  h2 = (h2 ^ (h2 >>> 13)) >>> 0;
  return `g_${h1.toString(36)}${h2.toString(36)}`;
}

function makeOpaqueGiftId(state: GameState, index = 0): string {
  const salt = `${state.roomCode}:${state.baseSnapshot?.version ?? 0}:${state.version}:${index}:${state.gifts.length}`;
  // Mix with the secret per-room baseSnapshot salt (never sent over the network)
  const secret = (state.baseSnapshot as { _idSalt?: string } | null)?._idSalt ?? '';
  return hashOpaqueId(`${secret}|${salt}`);
}

function ensureTagPoolForNoTagMode(state: GameState): Gift[] {
  if (state.rules.usePhysicalTags) return state.gifts;
  const existing = state.gifts.filter((g) => !g.isOpened || g.currentHolderId);
  if (existing.length === state.players.length) return existing;
  return state.players.map((_, idx) => ({
    id: makeOpaqueGiftId(state, idx),
    physicalTag: `${idx + 1}`,
    broughtByPlayerId: '',
    isOpened: false,
    currentHolderId: null,
    stealCount: 0,
    stolenByPlayerIds: [],
  }));
}

function transitionAfterAllOpened(
  next: GameState,
  timestamp: number
): void {
  const player1 = getPlayerByDrawOrder(next, 1);
  if (next.rules.allowPlayer1FinalSwap && !next.finalSwapUsed && player1) {
    next.phase = 'FINAL_SWAP';
    next.currentActorId = player1.id;
    next.lastSteal = null;
    next.logs.push(
      makeLog(
        next,
        'FINAL_SWAP',
        `All gifts are opened! ${player1.name} gets the optional final swap.`,
        { actorId: player1.id },
        timestamp
      )
    );
  } else {
    next.phase = 'FINISHED';
    next.currentActorId = null;
    next.lastSteal = null;
    next.logs.push(
      makeLog(next, 'FINISH', 'All gifts are opened! The exchange is complete! 🎉', {}, timestamp)
    );
  }
}

export function applyAction(state: GameState, action: GameAction): GameState {
  const next: GameState = {
    ...cloneCore(state),
    actionLog: state.actionLog,
    baseSnapshot: state.baseSnapshot,
  };

  let changed = false;

  switch (action.type) {
    case 'UPDATE_RULES': {
      next.rules = { ...next.rules, ...action.rules };
      changed = true;
      break;
    }

    case 'ADD_PLAYER': {
      if (state.phase !== 'LOBBY') return state;
      const cleanName = action.player.name.trim();
      if (!cleanName) return state;
      if (next.players.some((p) => p.id === action.player.id)) return state;

      const player: Player = {
        id: action.player.id,
        name: cleanName,
        avatarEmoji: action.player.avatarEmoji || '🎁',
        partnerId: null,
        drawOrder: null,
        isHost: Boolean(action.player.isHost),
        joinedAt: action.player.joinedAt ?? Date.now(),
      };
      next.players.push(player);
      next.logs.push(
        makeLog(next, 'JOIN', `${player.avatarEmoji} ${player.name} joined the party!`, { actorId: player.id }, player.joinedAt)
      );
      changed = true;
      break;
    }

    case 'UPDATE_PLAYER': {
      const target = next.players.find((p) => p.id === action.playerId);
      if (!target) return state;
      if (action.name !== undefined && action.name.trim()) {
        target.name = action.name.trim();
      }
      if (action.avatarEmoji !== undefined && action.avatarEmoji) {
        target.avatarEmoji = action.avatarEmoji;
      }
      changed = true;
      break;
    }

    case 'REMOVE_PLAYER': {
      if (state.phase !== 'LOBBY') return state;
      const target = next.players.find((p) => p.id === action.playerId);
      if (!target) return state;
      // Clear partner link
      for (const p of next.players) {
        if (p.partnerId === target.id) p.partnerId = null;
      }
      next.players = next.players.filter((p) => p.id !== target.id);
      next.gifts = next.gifts.filter((g) => g.broughtByPlayerId !== target.id);
      next.logs.push(
        makeLog(next, 'SYSTEM', `${target.name} left the lobby.`)
      );
      changed = true;
      break;
    }

    case 'SET_PARTNER_PAIR': {
      const playerA = next.players.find((p) => p.id === action.playerAId);
      if (!playerA) return state;
      if (action.playerBId === action.playerAId) return state;

      // Clear playerA's existing partner
      if (playerA.partnerId) {
        const oldPartnerA = next.players.find((p) => p.id === playerA.partnerId);
        if (oldPartnerA) oldPartnerA.partnerId = null;
        playerA.partnerId = null;
      }

      if (action.playerBId) {
        const playerB = next.players.find((p) => p.id === action.playerBId);
        if (!playerB) return state;
        if (playerB.partnerId) {
          const oldPartnerB = next.players.find((p) => p.id === playerB.partnerId);
          if (oldPartnerB) oldPartnerB.partnerId = null;
        }
        playerA.partnerId = playerB.id;
        playerB.partnerId = playerA.id;
      }
      changed = true;
      break;
    }

    case 'REGISTER_GIFT_TAG': {
      // Prevent modifying secret gift tags once the draw or game has started
      if (state.phase !== 'LOBBY') return state;
      const player = next.players.find((p) => p.id === action.playerId);
      if (!player) return state;
      const cleanTag = action.physicalTag.trim();
      if (!cleanTag) return state;

      // Reject if another player already claimed this exact tag
      const conflict = next.gifts.find(
        (g) =>
          g.physicalTag.toLowerCase() === cleanTag.toLowerCase() &&
          g.broughtByPlayerId !== player.id
      );
      if (conflict) return state;

      const existing = next.gifts.find((g) => g.broughtByPlayerId === player.id);
      if (existing) {
        existing.physicalTag = cleanTag;
      } else {
        next.gifts.push({
          id: action.giftId ?? makeOpaqueGiftId(state, next.gifts.length),
          physicalTag: cleanTag,
          broughtByPlayerId: player.id,
          isOpened: false,
          currentHolderId: null,
          stealCount: 0,
          stolenByPlayerIds: [],
        });
      }
      changed = true;
      break;
    }

    case 'START_DRAW': {
      if (next.players.length < 2) return state;
      // If using physical tags, auto-ensure any unregistered player doesn't crash only if disabled
      if (!next.rules.usePhysicalTags) {
        next.gifts = ensureTagPoolForNoTagMode(next);
      }
      next.phase = 'DRAW';
      for (const p of next.players) {
        p.drawOrder = null;
      }
      next.logs.push(
        makeLog(next, 'SYSTEM', 'Time to draw numbers for playing order! 🎲', {}, action.timestamp)
      );
      changed = true;
      break;
    }

    case 'DRAW_NUMBER': {
      if (next.phase !== 'DRAW') return state;
      const player = next.players.find((p) => p.id === action.playerId);
      if (!player || player.drawOrder !== null) return state;

      const used = new Set(
        next.players.filter((p) => p.drawOrder !== null).map((p) => p.drawOrder!)
      );
      const available: number[] = [];
      for (let n = 1; n <= next.players.length; n++) {
        if (!used.has(n)) available.push(n);
      }
      if (available.length === 0) return state;

      const chosen =
        action.assignedNumber !== undefined && available.includes(action.assignedNumber)
          ? action.assignedNumber
          : available[Math.floor(Math.random() * available.length)];

      player.drawOrder = chosen;
      next.logs.push(
        makeLog(next, 'DRAW', `${player.avatarEmoji} ${player.name} drew #${chosen}!`, { actorId: player.id }, action.timestamp)
      );
      changed = true;
      break;
    }

    case 'DRAW_ALL_REMAINING': {
      if (next.phase !== 'DRAW') return state;
      const undrawn = next.players.filter((p) => p.drawOrder === null);
      if (undrawn.length === 0) return state;

      const used = new Set(
        next.players.filter((p) => p.drawOrder !== null).map((p) => p.drawOrder!)
      );
      const available: number[] = [];
      for (let n = 1; n <= next.players.length; n++) {
        if (!used.has(n)) available.push(n);
      }

      // Shuffle deterministically if numbers passed, otherwise random
      let pool = [...available];
      if (action.numbers && action.numbers.length === undrawn.length) {
        const validSet = new Set(available);
        if (action.numbers.every((num) => validSet.has(num))) {
          pool = [...action.numbers];
        }
      } else {
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
      }

      undrawn.forEach((p, idx) => {
        p.drawOrder = pool[idx];
      });

      next.logs.push(
        makeLog(next, 'DRAW', 'All remaining numbers have been drawn!', {}, action.timestamp)
      );
      changed = true;
      break;
    }

    case 'START_GAME': {
      if (next.players.length < 2) return state;
      if (next.players.some((p) => p.drawOrder === null)) return state;
      if (!next.rules.usePhysicalTags) {
        next.gifts = ensureTagPoolForNoTagMode(next);
      } else if (next.gifts.length < next.players.length) {
        return state;
      }

      const firstPlayer = getPlayerByDrawOrder(next, 1);
      if (!firstPlayer) return state;

      next.phase = 'PLAYING';
      next.currentActorId = firstPlayer.id;
      next.nextTurnIndex = 2; // Player #1 is taking turn 1; next fresh player is #2
      next.lastSteal = null;
      next.pendingUnwrap = null;
      next.finalSwapUsed = false;
      next.revealGivers = false;
      next.openedCounter = 0;
      next.logs.push(
        makeLog(
          next,
          'SYSTEM',
          `Let the stealing begin! ${firstPlayer.name} goes first. 🎄`,
          { actorId: firstPlayer.id },
          action.timestamp
        )
      );
      changed = true;
      break;
    }

    case 'INITIATE_OPEN': {
      if (next.phase !== 'PLAYING') return state;
      if (next.currentActorId !== action.playerId) return state;
      if (next.pendingUnwrap) return state;

      const pick = pickSafeGiftToOpen(
        next.players,
        next.gifts,
        action.playerId,
        next.rules,
        action.preferredGiftId,
        action.randomRoll ?? Math.random()
      );
      if (!pick) return state;

      next.pendingUnwrap = {
        playerId: action.playerId,
        giftId: pick.gift.id,
        physicalTag: pick.gift.physicalTag,
        relaxedRule: pick.relaxedRule,
      };
      changed = true;
      break;
    }

    case 'CANCEL_PENDING_OPEN': {
      if (!next.pendingUnwrap) return state;
      if (next.pendingUnwrap.playerId !== action.playerId) return state;
      next.pendingUnwrap = null;
      changed = true;
      break;
    }

    case 'COMPLETE_OPEN': {
      if (next.phase !== 'PLAYING') return state;
      if (next.currentActorId !== action.playerId) return state;
      // Enforce that only the safely assigned pendingUnwrap gift can be opened
      if (
        !next.pendingUnwrap ||
        next.pendingUnwrap.playerId !== action.playerId ||
        next.pendingUnwrap.giftId !== action.giftId
      ) {
        return state;
      }
      const gift = next.gifts.find((g) => g.id === action.giftId);
      if (!gift || gift.isOpened) return state;
      const actor = next.players.find((p) => p.id === action.playerId);
      if (!actor) return state;

      const cleanTitle = action.title.trim() || `Mystery Gift #${gift.physicalTag}`;
      next.openedCounter += 1;
      gift.isOpened = true;
      gift.title = cleanTitle;
      gift.emoji = action.emoji || '🎁';
      if (action.photoDataUrl) gift.photoDataUrl = action.photoDataUrl;
      gift.currentHolderId = actor.id;
      gift.openedOrder = next.openedCounter;

      next.pendingUnwrap = null;
      next.lastSteal = null; // Opening a fresh gift resets the immediate steal-back lock

      next.logs.push(
        makeLog(
          next,
          'OPEN',
          `${actor.avatarEmoji} ${actor.name} opened ${gift.emoji} "${cleanTitle}"${next.rules.usePhysicalTags ? ` (Tag #${gift.physicalTag})` : ''}!`,
          { actorId: actor.id, giftId: gift.id },
          action.timestamp
        )
      );

      // Advance to next scheduled player who hasn't taken their fresh turn yet
      const unopenedCount = next.gifts.filter((g) => !g.isOpened).length;
      if (unopenedCount === 0) {
        transitionAfterAllOpened(next, action.timestamp ?? Date.now());
      } else {
        // Find next player by drawOrder >= nextTurnIndex who does not hold a gift
        const holders = new Set(
          next.gifts.filter((g) => g.isOpened && g.currentHolderId).map((g) => g.currentHolderId!)
        );
        let nextOrder = next.nextTurnIndex;
        let nextPlayer: Player | null = null;
        while (nextOrder <= next.players.length) {
          const candidate = getPlayerByDrawOrder(next, nextOrder);
          if (candidate && !holders.has(candidate.id)) {
            nextPlayer = candidate;
            next.nextTurnIndex = nextOrder + 1;
            break;
          }
          nextOrder += 1;
        }

        if (!nextPlayer) {
          // Fallback: pick any player who doesn't currently hold a gift
          nextPlayer = next.players.find((p) => !holders.has(p.id)) ?? null;
        }

        if (nextPlayer) {
          next.currentActorId = nextPlayer.id;
        } else {
          transitionAfterAllOpened(next, action.timestamp ?? Date.now());
        }
      }

      changed = true;
      break;
    }

    case 'STEAL_GIFT': {
      if (next.pendingUnwrap) return state;
      const eligibility = getStealEligibility(next, action.actorId, action.giftId);
      if (!eligibility.allowed) return state;

      const actor = next.players.find((p) => p.id === action.actorId)!;
      const gift = next.gifts.find((g) => g.id === action.giftId)!;
      const victim = next.players.find((p) => p.id === gift.currentHolderId)!;

      if (next.phase === 'FINAL_SWAP') {
        // Direct swap between Player #1 and victim
        const actorCurrentGift = next.gifts.find(
          (g) => g.isOpened && g.currentHolderId === actor.id
        );
        gift.currentHolderId = actor.id;
        gift.stealCount += 1;
        gift.stolenByPlayerIds.push(actor.id);
        if (actorCurrentGift) {
          actorCurrentGift.currentHolderId = victim.id;
        }
        next.finalSwapUsed = true;
        next.phase = 'FINISHED';
        next.currentActorId = null;
        next.lastSteal = null;

        next.logs.push(
          makeLog(
            next,
            'FINAL_SWAP',
            `🎉 Final Swap! ${actor.name} swapped with ${victim.name} for ${gift.emoji ?? '🎁'} "${gift.title}"!`,
            { actorId: actor.id, targetPlayerId: victim.id, giftId: gift.id },
            action.timestamp
          )
        );
      } else {
        gift.currentHolderId = actor.id;
        gift.stealCount += 1;
        gift.stolenByPlayerIds.push(actor.id);

        next.lastSteal = {
          giftId: gift.id,
          fromPlayerId: victim.id,
          byPlayerId: actor.id,
        };
        next.currentActorId = victim.id;

        const nowFrozen = isGiftFrozen(next, gift);
        next.logs.push(
          makeLog(
            next,
            nowFrozen ? 'FREEZE' : 'STEAL',
            nowFrozen
              ? `🧊 ${actor.name} stole ${gift.emoji ?? '🎁'} "${gift.title}" from ${victim.name} (${gift.stealCount}/${next.rules.maxStealsPerGift}) — FROZEN!`
              : `😈 ${actor.name} stole ${gift.emoji ?? '🎁'} "${gift.title}" from ${victim.name}! (${gift.stealCount}/${next.rules.maxStealsPerGift})`,
            { actorId: actor.id, targetPlayerId: victim.id, giftId: gift.id },
            action.timestamp
          )
        );
      }

      changed = true;
      break;
    }

    case 'PASS_FINAL_SWAP': {
      if (next.phase !== 'FINAL_SWAP') return state;
      if (next.currentActorId !== action.actorId) return state;
      const actor = next.players.find((p) => p.id === action.actorId);
      next.finalSwapUsed = true;
      next.phase = 'FINISHED';
      next.currentActorId = null;
      next.lastSteal = null;
      next.logs.push(
        makeLog(
          next,
          'FINISH',
          `${actor?.name ?? 'Player #1'} kept their gift! Exchange complete! 🎉`,
          { actorId: action.actorId },
          action.timestamp
        )
      );
      changed = true;
      break;
    }

    case 'FORCE_FINISH': {
      next.phase = 'FINISHED';
      next.currentActorId = null;
      next.pendingUnwrap = null;
      next.lastSteal = null;
      next.logs.push(
        makeLog(next, 'FINISH', 'Host wrapped up the exchange! 🎉', {}, action.timestamp)
      );
      changed = true;
      break;
    }

    case 'SET_REVEAL_GIVERS': {
      if (next.phase !== 'FINISHED') return state;
      next.revealGivers = action.reveal;
      changed = true;
      break;
    }

    case 'UPDATE_GIFT_DETAILS': {
      const gift = next.gifts.find((g) => g.id === action.giftId);
      if (!gift) return state;
      if (action.title.trim()) gift.title = action.title.trim();
      if (action.emoji) gift.emoji = action.emoji;
      if (action.photoDataUrl !== undefined) gift.photoDataUrl = action.photoDataUrl;
      changed = true;
      break;
    }

    case 'HOST_OVERRIDE_TRANSFER': {
      const gift = next.gifts.find((g) => g.id === action.giftId);
      const target = next.players.find((p) => p.id === action.toPlayerId);
      if (!gift || !target) return state;
      const prevHolderId = gift.currentHolderId;
      if (prevHolderId === target.id) return state;

      // Never leave a player holding two gifts: swap with target's existing gift if they hold one
      const targetCurrentGift = next.gifts.find(
        (g) => g.isOpened && g.id !== gift.id && g.currentHolderId === target.id
      );
      if (targetCurrentGift) {
        targetCurrentGift.currentHolderId = prevHolderId;
      }

      gift.currentHolderId = target.id;
      gift.isOpened = true;
      if (!gift.title) gift.title = `Gift #${gift.physicalTag}`;
      next.lastSteal = null;
      next.logs.push(
        makeLog(
          next,
          'OVERRIDE',
          targetCurrentGift && prevHolderId
            ? `🛠️ Host swapped "${gift.title}" and "${targetCurrentGift.title}" with ${target.name}.`
            : `🛠️ Host assigned "${gift.title}" to ${target.name}${action.note ? ` (${action.note})` : ''}.`,
          { actorId: prevHolderId ?? undefined, targetPlayerId: target.id, giftId: gift.id },
          action.timestamp
        )
      );
      changed = true;
      break;
    }

    case 'HOST_ADVANCE_TURN': {
      if (next.phase !== 'PLAYING') return state;
      const holders = new Set(
        next.gifts.filter((g) => g.isOpened && g.currentHolderId).map((g) => g.currentHolderId!)
      );
      const waiting = next.players
        .filter((p) => !holders.has(p.id) && p.id !== next.currentActorId)
        .sort((a, b) => (a.drawOrder ?? 999) - (b.drawOrder ?? 999));
      const unopenedCount = next.gifts.filter((g) => !g.isOpened).length;

      if (waiting.length > 0) {
        next.currentActorId = waiting[0].id;
        next.pendingUnwrap = null;
        next.lastSteal = null;
        next.logs.push(
          makeLog(next, 'OVERRIDE', `🛠️ Host moved turn to ${waiting[0].name}.`, { actorId: waiting[0].id }, action.timestamp)
        );
        changed = true;
      } else if (unopenedCount === 0) {
        transitionAfterAllOpened(next, action.timestamp ?? Date.now());
        changed = true;
      } else {
        // Keep current giftless actor active instead of finishing early with unopened gifts
        return state;
      }
      break;
    }

    case 'BACK_TO_LOBBY': {
      next.phase = 'LOBBY';
      next.currentActorId = null;
      next.nextTurnIndex = 1;
      next.lastSteal = null;
      next.pendingUnwrap = null;
      next.finalSwapUsed = false;
      next.revealGivers = false;
      next.openedCounter = 0;
      for (const p of next.players) {
        p.drawOrder = null;
      }
      next.gifts = next.gifts
        .filter((g) => g.broughtByPlayerId)
        .map((g) => ({
          ...g,
          isOpened: false,
          title: undefined,
          emoji: undefined,
          photoDataUrl: undefined,
          currentHolderId: null,
          stealCount: 0,
          stolenByPlayerIds: [],
          openedOrder: undefined,
        }));
      next.logs.push(makeLog(next, 'SYSTEM', 'Game reset back to lobby! Same crew & tags kept.'));
      changed = true;
      break;
    }
  }

  if (!changed) return state;

  next.version = state.version + 1;
  // Record action for deterministic undo (skip huge replay logs on purely local edits if needed)
  next.actionLog = [...state.actionLog, action];
  return next;
}

/**
 * Exact event-sourced UNDO: replays the action log minus the last action.
 */
export function undoLastAction(state: GameState): GameState {
  if (state.actionLog.length === 0 || !state.baseSnapshot) return state;
  const targetLog = state.actionLog.slice(0, -1);
  let rebuilt: GameState = {
    ...cloneCore(state.baseSnapshot as GameState),
    actionLog: [],
    baseSnapshot: state.baseSnapshot,
  };
  for (const act of targetLog) {
    rebuilt = applyAction(rebuilt, act);
  }
  return rebuilt;
}

/**
 * Checks whether the last action is safe to undo in the current phase
 * (e.g., undoing gameplay moves without kicking players out of lobby).
 */
export function canUndo(state: GameState): boolean {
  if (state.actionLog.length === 0) return false;
  const last = state.actionLog[state.actionLog.length - 1];
  return (
    last.type === 'COMPLETE_OPEN' ||
    last.type === 'STEAL_GIFT' ||
    last.type === 'INITIATE_OPEN' ||
    last.type === 'PASS_FINAL_SWAP' ||
    last.type === 'DRAW_NUMBER' ||
    last.type === 'HOST_OVERRIDE_TRANSFER' ||
    last.type === 'HOST_ADVANCE_TURN' ||
    last.type === 'FORCE_FINISH'
  );
}
