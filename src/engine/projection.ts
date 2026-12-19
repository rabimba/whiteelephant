import { hasValidRemainingMatching } from './matching';
import { areAllTagsRegistered, getStealEligibility } from './rules';
import type { GameState, StealEligibility } from './types';

export type PublicGameState = Omit<GameState, 'actionLog' | 'baseSnapshot'> & {
  /**
   * Host-computed steal eligibility for the viewing player on their turn,
   * so partner-brought gifts can be blocked without exposing `broughtByPlayerId`.
   */
  viewerStealEligibility?: Record<string, StealEligibility>;
  /**
   * Host-computed lobby readiness flags (never leaks which tag belongs to whom).
   */
  allTagsReady: boolean;
  registeredPlayerIds: string[];
  /**
   * True when every registered player can be matched to a distinct non-own/non-partner gift.
   */
  hasValidPartnerMatching: boolean;
};

/**
 * Strips secret gift ownership (`broughtByPlayerId`) and private pending gift
 * metadata before sending state over the network OR displaying on a player's screen
 * so nobody (not even the host!) spoils who brought which wrapped gift.
 */
export function projectStateForViewer(
  state: GameState,
  viewerPlayerId: string | null
): PublicGameState {
  const showAllGivers = state.phase === 'FINISHED' && state.revealGivers;

  let viewerStealEligibility: Record<string, StealEligibility> | undefined;
  if (
    viewerPlayerId &&
    state.currentActorId === viewerPlayerId &&
    (state.phase === 'PLAYING' || state.phase === 'FINAL_SWAP')
  ) {
    viewerStealEligibility = {};
    for (const g of state.gifts) {
      if (g.isOpened) {
        viewerStealEligibility[g.id] = getStealEligibility(state, viewerPlayerId, g.id);
      }
    }
  }

  const allTagsReady = areAllTagsRegistered(state);
  const hasValidPartnerMatching =
    !state.rules.usePhysicalTags ||
    !allTagsReady ||
    hasValidRemainingMatching(state.players, state.gifts, state.rules);

  return {
    version: state.version,
    roomCode: state.roomCode,
    phase: state.phase,
    rules: { ...state.rules },
    players: state.players.map((p) => ({ ...p })),
    gifts: state.gifts.map((g) => ({
      ...g,
      broughtByPlayerId:
        showAllGivers || g.broughtByPlayerId === viewerPlayerId
          ? g.broughtByPlayerId
          : '',
      // Hide physicalTag of unopened gifts from other players during play
      physicalTag:
        showAllGivers ||
        g.isOpened ||
        g.broughtByPlayerId === viewerPlayerId ||
        (state.pendingUnwrap?.playerId === viewerPlayerId &&
          state.pendingUnwrap?.giftId === g.id)
          ? g.physicalTag
          : '?',
      stolenByPlayerIds: [...g.stolenByPlayerIds],
    })),
    currentActorId: state.currentActorId,
    nextTurnIndex: state.nextTurnIndex,
    lastSteal: state.lastSteal ? { ...state.lastSteal } : null,
    pendingUnwrap: state.pendingUnwrap
      ? {
          ...state.pendingUnwrap,
          // Never expose which giftId or tag another player is about to unwrap
          giftId:
            state.pendingUnwrap.playerId === viewerPlayerId
              ? state.pendingUnwrap.giftId
              : '',
          physicalTag:
            state.pendingUnwrap.playerId === viewerPlayerId
              ? state.pendingUnwrap.physicalTag
              : '?',
        }
      : null,
    finalSwapUsed: state.finalSwapUsed,
    revealGivers: state.revealGivers,
    openedCounter: state.openedCounter,
    logs: state.logs.map((l) => ({ ...l })),
    viewerStealEligibility,
    allTagsReady,
    registeredPlayerIds: Array.from(
      new Set(state.gifts.map((g) => g.broughtByPlayerId).filter(Boolean))
    ),
    hasValidPartnerMatching,
  };
}

/**
 * Wraps a PublicGameState back into a GameState-compatible shape for UI selectors.
 */
export function asSelectorState(pub: PublicGameState): GameState {
  return {
    ...pub,
    actionLog: [],
    baseSnapshot: null,
  };
}

/**
 * Generates a clean shareable text summary for the group chat.
 */
export function buildSummaryText(state: GameState): string {
  const lines: string[] = [
    `🎄 White Elephant Gift Exchange Recap 🎁`,
    `Room: ${state.roomCode} • ${state.players.length} players`,
    '',
  ];

  const ordered = [...state.players].sort(
    (a, b) => (a.drawOrder ?? 999) - (b.drawOrder ?? 999)
  );

  for (const p of ordered) {
    const gift = state.gifts.find((g) => g.isOpened && g.currentHolderId === p.id);
    if (!gift) {
      lines.push(`• ${p.avatarEmoji} ${p.name}: (no gift)`);
      continue;
    }
    const giver = state.revealGivers
      ? state.players.find((gp) => gp.id === gift.broughtByPlayerId)
      : null;
    const frozenNote =
      state.rules.maxStealsPerGift > 0 && gift.stealCount >= state.rules.maxStealsPerGift
        ? ' 🧊'
        : '';
    const giverNote = giver ? ` (from ${giver.name})` : '';
    lines.push(
      `• ${p.avatarEmoji} ${p.name} → ${gift.emoji ?? '🎁'} ${gift.title ?? 'Mystery Gift'}${frozenNote}${giverNote}`
    );
  }

  return lines.join('\n');
}
