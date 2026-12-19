import type { Gift, Player, RuleConfig } from './types';

export function isPlayerAllowedToOpenGift(
  player: Player,
  gift: Gift,
  rules: RuleConfig
): boolean {
  // Never open the gift you brought yourself (when physical tags are tracked)
  if (rules.usePhysicalTags) {
    if (gift.broughtByPlayerId && gift.broughtByPlayerId === player.id) {
      return false;
    }
    if (
      rules.blockPartnerOpen &&
      player.partnerId &&
      gift.broughtByPlayerId === player.partnerId
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Checks if a complete matching exists between `players` and `gifts`
 * where every player can be matched to a distinct gift they are allowed to open.
 * Uses Kuhn's augmenting path algorithm (O(V * E), sub-millisecond for 50+ players).
 */
export function hasValidRemainingMatching(
  players: Player[],
  gifts: Gift[],
  rules: RuleConfig
): boolean {
  if (players.length === 0) return true;
  if (gifts.length < players.length) return false;

  // adjacency[playerIdx] = list of allowed giftIdx
  const adj: number[][] = players.map((p) => {
    const allowed: number[] = [];
    for (let j = 0; j < gifts.length; j++) {
      if (isPlayerAllowedToOpenGift(p, gifts[j], rules)) {
        allowed.push(j);
      }
    }
    return allowed;
  });

  // giftMatch[giftIdx] = matched playerIdx or -1
  const giftMatch = new Array<number>(gifts.length).fill(-1);

  const tryMatch = (playerIdx: number, visited: boolean[]): boolean => {
    for (const giftIdx of adj[playerIdx]) {
      if (visited[giftIdx]) continue;
      visited[giftIdx] = true;
      if (giftMatch[giftIdx] === -1 || tryMatch(giftMatch[giftIdx], visited)) {
        giftMatch[giftIdx] = playerIdx;
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i < players.length; i++) {
    const visited = new Array<boolean>(gifts.length).fill(false);
    if (!tryMatch(i, visited)) {
      return false;
    }
  }

  return true;
}

export interface GiftPickResult {
  gift: Gift;
  relaxedRule: boolean;
}

/**
 * Picks an unopened gift for `actor` that obeys self/partner rules AND
 * preserves a valid complete matching for all remaining gift-less players.
 */
export function pickSafeGiftToOpen(
  players: Player[],
  gifts: Gift[],
  actorId: string,
  rules: RuleConfig,
  preferredGiftId?: string,
  randomRoll = Math.random()
): GiftPickResult | null {
  const actor = players.find((p) => p.id === actorId);
  if (!actor) return null;

  const unopened = gifts.filter((g) => !g.isOpened);
  if (unopened.length === 0) return null;

  // Players who currently do NOT hold any opened gift (other than actor)
  const holders = new Set(
    gifts.filter((g) => g.isOpened && g.currentHolderId).map((g) => g.currentHolderId!)
  );
  const otherWaitingPlayers = players.filter(
    (p) => p.id !== actorId && !holders.has(p.id)
  );

  // Filter directly allowed gifts
  const allowedGifts = unopened.filter((g) => isPlayerAllowedToOpenGift(actor, g, rules));

  // Filter to those keeping remaining players deadlock-free
  const safeGifts = allowedGifts.filter((candidate) => {
    const remaining = unopened.filter((g) => g.id !== candidate.id);
    return hasValidRemainingMatching(otherWaitingPlayers, remaining, rules);
  });

  if (preferredGiftId) {
    const preferredSafe = safeGifts.find((g) => g.id === preferredGiftId);
    if (preferredSafe) return { gift: preferredSafe, relaxedRule: false };

    const preferredAllowed = allowedGifts.find((g) => g.id === preferredGiftId);
    if (preferredAllowed && safeGifts.length === 0) {
      return { gift: preferredAllowed, relaxedRule: true };
    }
  }

  const pickFrom = (list: Gift[]) => {
    const clamped = Math.max(0, Math.min(0.999999, randomRoll));
    return list[Math.floor(clamped * list.length)];
  };

  if (safeGifts.length > 0) {
    return { gift: pickFrom(safeGifts), relaxedRule: false };
  }

  if (allowedGifts.length > 0) {
    return { gift: pickFrom(allowedGifts), relaxedRule: true };
  }

  // Last-resort fallback (e.g., impossible 2-player partnered setup) so game never deadlocks
  return { gift: pickFrom(unopened), relaxedRule: true };
}
