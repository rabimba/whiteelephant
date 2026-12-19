import type { GameState, Gift, StealEligibility } from './types';

export function isGiftFrozen(state: GameState, gift: Gift): boolean {
  if (state.rules.maxStealsPerGift <= 0) return false;
  return gift.stealCount >= state.rules.maxStealsPerGift;
}

export function getStealEligibility(
  state: GameState,
  actorId: string,
  giftId: string
): StealEligibility {
  if (state.phase !== 'PLAYING' && state.phase !== 'FINAL_SWAP') {
    return {
      allowed: false,
      reason: 'NOT_YOUR_TURN',
      shortLabel: 'Game paused',
      message: 'Stealing is only available during active play.',
    };
  }

  if (state.currentActorId !== actorId) {
    return {
      allowed: false,
      reason: 'NOT_YOUR_TURN',
      shortLabel: 'Wait your turn',
      message: 'It is not your turn right now.',
    };
  }

  const actor = state.players.find((p) => p.id === actorId);
  const gift = state.gifts.find((g) => g.id === giftId);
  if (!actor || !gift) {
    return {
      allowed: false,
      reason: 'NOT_OPENED',
      shortLabel: 'Unavailable',
      message: 'Gift or player not found.',
    };
  }

  if (!gift.isOpened || !gift.currentHolderId) {
    return {
      allowed: false,
      reason: 'NOT_OPENED',
      shortLabel: 'Wrapped',
      message: 'This gift has not been opened yet.',
    };
  }

  if (gift.currentHolderId === actorId) {
    return {
      allowed: false,
      reason: 'OWN_GIFT_HOLDER',
      shortLabel: 'Yours',
      message: 'You already hold this gift!',
    };
  }

  if (isGiftFrozen(state, gift)) {
    return {
      allowed: false,
      reason: 'FROZEN',
      shortLabel: 'Frozen',
      message: `Frozen after ${state.rules.maxStealsPerGift} steal${state.rules.maxStealsPerGift === 1 ? '' : 's'}!`,
    };
  }

  if (
    state.phase === 'PLAYING' &&
    state.lastSteal &&
    state.lastSteal.fromPlayerId === actorId &&
    state.lastSteal.giftId === giftId
  ) {
    return {
      allowed: false,
      reason: 'IMMEDIATE_STEAL_BACK',
      shortLabel: 'No steal-back',
      message: 'You cannot immediately steal back the gift just taken from you.',
    };
  }

  if (gift.stolenByPlayerIds.includes(actorId)) {
    return {
      allowed: false,
      reason: 'ALREADY_STOLEN_BY_ACTOR',
      shortLabel: 'Already stole',
      message: 'You have already stolen this gift earlier in the game.',
    };
  }

  if (
    state.rules.blockPartnerStealHolder &&
    actor.partnerId &&
    gift.currentHolderId === actor.partnerId
  ) {
    return {
      allowed: false,
      reason: 'PARTNER_HOLDER',
      shortLabel: "Partner's",
      message: "You can't steal from your own partner! ❤️",
    };
  }

  if (
    state.rules.usePhysicalTags &&
    gift.broughtByPlayerId &&
    gift.broughtByPlayerId === actorId
  ) {
    return {
      allowed: false,
      reason: 'SELF_BROUGHT',
      shortLabel: 'Off-limits',
      message: "You can't steal the gift you brought yourself!",
    };
  }

  if (
    state.rules.usePhysicalTags &&
    state.rules.blockPartnerGiftViaSteal &&
    actor.partnerId &&
    gift.broughtByPlayerId === actor.partnerId
  ) {
    return {
      allowed: false,
      reason: 'PARTNER_BRINGER',
      // Neutral label preserves who-brought-what surprise until the final reveal
      shortLabel: 'Off-limits',
      message: "This gift isn't eligible for you to steal under the game rules.",
    };
  }

  return { allowed: true };
}

export function getUnopenedGifts(state: GameState): Gift[] {
  return state.gifts.filter((g) => !g.isOpened);
}

export function getOpenedGifts(state: GameState): Gift[] {
  return state.gifts
    .filter((g) => g.isOpened)
    .sort((a, b) => (b.openedOrder ?? 0) - (a.openedOrder ?? 0));
}

export function getEligibleStealGifts(state: GameState, actorId: string): Gift[] {
  return state.gifts.filter((g) => getStealEligibility(state, actorId, g.id).allowed);
}

export function getPlayerByDrawOrder(state: GameState, order: number) {
  return state.players.find((p) => p.drawOrder === order) ?? null;
}

export function getOrderedPlayers(state: GameState) {
  return [...state.players].sort((a, b) => {
    if (a.drawOrder !== null && b.drawOrder !== null) return a.drawOrder - b.drawOrder;
    if (a.drawOrder !== null) return -1;
    if (b.drawOrder !== null) return 1;
    return a.joinedAt - b.joinedAt;
  });
}

export function isPlayerDeadlocked(state: GameState, actorId: string): boolean {
  if (state.phase !== 'PLAYING') return false;
  if (state.currentActorId !== actorId) return false;
  if (state.pendingUnwrap?.playerId === actorId) return false;
  return (
    getUnopenedGifts(state).length === 0 &&
    getEligibleStealGifts(state, actorId).length === 0
  );
}

export function areAllTagsRegistered(state: GameState): boolean {
  if (!state.rules.usePhysicalTags) return state.players.length >= 2;
  if (state.players.length < 2) return false;
  const registeredByPlayer = new Set(state.gifts.map((g) => g.broughtByPlayerId));
  return state.players.every((p) => registeredByPlayer.has(p.id));
}

export function getGiftBroughtBy(state: GameState, playerId: string): Gift | null {
  return state.gifts.find((g) => g.broughtByPlayerId === playerId) ?? null;
}

export function getGiftHeldBy(state: GameState, playerId: string): Gift | null {
  return state.gifts.find((g) => g.isOpened && g.currentHolderId === playerId) ?? null;
}

/**
 * Generates a short human-readable message describing whose turn it is and why.
 */
export function getTurnStatusLabel(state: GameState): string {
  if (state.phase === 'LOBBY') return 'Waiting in lobby';
  if (state.phase === 'DRAW') return 'Draw playing order';
  if (state.phase === 'FINISHED') return 'Exchange complete!';
  const actor = state.players.find((p) => p.id === state.currentActorId);
  if (!actor) return '';
  if (state.phase === 'FINAL_SWAP') {
    return `${actor.name} gets the final bonus swap!`;
  }
  if (state.lastSteal && state.lastSteal.fromPlayerId === actor.id) {
    return `${actor.name}'s gift was stolen — pick or steal!`;
  }
  const openedCount = state.gifts.filter((g) => g.isOpened).length;
  if (openedCount === 0) {
    return `${actor.name} goes first — open a mystery gift!`;
  }
  return `${actor.name}'s turn — open or steal!`;
}
