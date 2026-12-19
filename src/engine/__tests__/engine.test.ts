import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createInitialState,
  getStealEligibility,
  hasValidRemainingMatching,
  isGiftFrozen,
  pickSafeGiftToOpen,
  projectStateForViewer,
  undoLastAction,
  type GameState,
} from '../index';

function setupCrew(
  names: string[],
  couples: Array<[number, number]>,
  opts: { usePhysicalTags?: boolean; allowPlayer1FinalSwap?: boolean; blockPartnerGiftViaSteal?: boolean } = {}
): GameState {
  let state = createInitialState('TEST1', {
    usePhysicalTags: opts.usePhysicalTags ?? true,
    allowPlayer1FinalSwap: opts.allowPlayer1FinalSwap ?? false,
    blockPartnerGiftViaSteal: opts.blockPartnerGiftViaSteal ?? true,
  });

  names.forEach((name, idx) => {
    state = applyAction(state, {
      type: 'ADD_PLAYER',
      player: {
        id: `p${idx + 1}`,
        name,
        avatarEmoji: '🎁',
        isHost: idx === 0,
        joinedAt: idx,
      },
    });
  });

  for (const [a, b] of couples) {
    state = applyAction(state, {
      type: 'SET_PARTNER_PAIR',
      playerAId: `p${a}`,
      playerBId: `p${b}`,
    });
  }

  if (state.rules.usePhysicalTags) {
    names.forEach((_, idx) => {
      state = applyAction(state, {
        type: 'REGISTER_GIFT_TAG',
        playerId: `p${idx + 1}`,
        physicalTag: `${idx + 1}`,
      });
    });
  }

  state = applyAction(state, { type: 'START_DRAW' });
  state = applyAction(state, {
    type: 'DRAW_ALL_REMAINING',
    numbers: names.map((_, idx) => idx + 1),
  });
  state = applyAction(state, { type: 'START_GAME' });
  return state;
}

function openGiftForCurrent(state: GameState, title: string, randomRoll = 0): GameState {
  const actorId = state.currentActorId!;
  let next = applyAction(state, { type: 'INITIATE_OPEN', playerId: actorId, randomRoll });
  const pending = next.pendingUnwrap!;
  expect(pending).toBeTruthy();
  next = applyAction(next, {
    type: 'COMPLETE_OPEN',
    playerId: actorId,
    giftId: pending.giftId,
    title,
    emoji: '🎁',
  });
  return next;
}

describe('White Elephant Game Engine', () => {
  it('enforces self and partner restrictions on opening with 3 couples + 1 solo (7 players)', () => {
    // p1-p2, p3-p4, p5-p6 are couples; p7 is solo
    for (let trial = 0; trial < 30; trial++) {
      let state = setupCrew(
        ['A', 'B', 'C', 'D', 'E', 'F', 'Solo'],
        [
          [1, 2],
          [3, 4],
          [5, 6],
        ]
      );

      while (state.phase === 'PLAYING') {
        const actor = state.players.find((p) => p.id === state.currentActorId)!;
        const roll = ((trial * 17 + state.openedCounter * 7) % 100) / 100;
        const next = applyAction(state, {
          type: 'INITIATE_OPEN',
          playerId: actor.id,
          randomRoll: roll,
        });
        const pending = next.pendingUnwrap!;
        const gift = next.gifts.find((g) => g.id === pending.giftId)!;

        // Never open own or partner's gift!
        expect(gift.broughtByPlayerId).not.toBe(actor.id);
        expect(gift.broughtByPlayerId).not.toBe(actor.partnerId);
        expect(pending.relaxedRule).toBe(false);

        state = applyAction(next, {
          type: 'COMPLETE_OPEN',
          playerId: actor.id,
          giftId: gift.id,
          title: `Gift ${gift.physicalTag}`,
        });
      }

      expect(state.phase).toBe('FINISHED');
      expect(state.gifts.every((g) => g.isOpened && g.currentHolderId)).toBe(true);
    }
  });

  it('prevents deadlock for 4 couples (8 players) across 30 randomized runs', () => {
    for (let trial = 0; trial < 30; trial++) {
      let state = setupCrew(
        ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
        [
          [1, 2],
          [3, 4],
          [5, 6],
          [7, 8],
        ]
      );

      while (state.phase === 'PLAYING') {
        const actor = state.players.find((p) => p.id === state.currentActorId)!;
        const roll = ((trial * 31 + state.openedCounter * 13) % 100) / 100;
        const next = applyAction(state, {
          type: 'INITIATE_OPEN',
          playerId: actor.id,
          randomRoll: roll,
        });
        const gift = next.gifts.find((g) => g.id === next.pendingUnwrap!.giftId)!;
        expect(gift.broughtByPlayerId).not.toBe(actor.id);
        expect(gift.broughtByPlayerId).not.toBe(actor.partnerId);
        expect(next.pendingUnwrap!.relaxedRule).toBe(false);
        state = applyAction(next, {
          type: 'COMPLETE_OPEN',
          playerId: actor.id,
          giftId: gift.id,
          title: `Gift ${gift.physicalTag}`,
        });
      }
      expect(state.phase).toBe('FINISHED');
    }
  });

  it('supports 20 players cleanly', () => {
    const names = Array.from({ length: 20 }, (_, i) => `P${i + 1}`);
    const couples: Array<[number, number]> = [
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 8],
      [9, 10],
    ];
    let state = setupCrew(names, couples);
    while (state.phase === 'PLAYING') {
      state = openGiftForCurrent(state, `Item ${state.openedCounter + 1}`);
    }
    expect(state.phase).toBe('FINISHED');
    expect(state.gifts.filter((g) => g.isOpened)).toHaveLength(20);
  });

  it('enforces Rule 5 (no immediate steal-back), Rule 6 (max 2 steals/freeze), and Rule 7 (no repeat steal by same person)', () => {
    // 5 solo players so partner rules don't interfere
    let state = setupCrew(['P1', 'P2', 'P3', 'P4', 'P5'], [], { usePhysicalTags: false });

    // P1 opens Waffle Maker
    state = openGiftForCurrent(state, 'Waffle Maker');
    const waffle = state.gifts.find((g) => g.title === 'Waffle Maker')!;
    expect(state.currentActorId).toBe('p2');

    // P2 opens Cozy Blanket
    state = openGiftForCurrent(state, 'Cozy Blanket');
    expect(state.currentActorId).toBe('p3');

    // P3 steals Waffle Maker from P1 (steal 1/2)
    state = applyAction(state, { type: 'STEAL_GIFT', actorId: 'p3', giftId: waffle.id });
    expect(state.currentActorId).toBe('p1');
    expect(state.gifts.find((g) => g.id === waffle.id)!.stealCount).toBe(1);

    // Rule 5: P1 cannot immediately steal back Waffle Maker
    const stealBackCheck = getStealEligibility(state, 'p1', waffle.id);
    expect(stealBackCheck.allowed).toBe(false);
    expect(stealBackCheck.reason).toBe('IMMEDIATE_STEAL_BACK');

    // P1 steals Cozy Blanket from P2 instead
    const blanket = state.gifts.find((g) => g.title === 'Cozy Blanket')!;
    state = applyAction(state, { type: 'STEAL_GIFT', actorId: 'p1', giftId: blanket.id });
    expect(state.currentActorId).toBe('p2');

    // P2 steals Waffle Maker from P3 (steal 2/2 -> FROZEN!)
    state = applyAction(state, { type: 'STEAL_GIFT', actorId: 'p2', giftId: waffle.id });
    const frozenWaffle = state.gifts.find((g) => g.id === waffle.id)!;
    expect(frozenWaffle.stealCount).toBe(2);
    expect(isGiftFrozen(state, frozenWaffle)).toBe(true);
    expect(state.currentActorId).toBe('p3');

    // Rule 6: Even after P3 opens a new gift and P4 acts, Waffle Maker stays frozen
    state = openGiftForCurrent(state, 'Candle');
    expect(state.currentActorId).toBe('p4');
    const frozenCheck = getStealEligibility(state, 'p4', waffle.id);
    expect(frozenCheck.allowed).toBe(false);
    expect(frozenCheck.reason).toBe('FROZEN');

    // Rule 7: Raise maxSteals to 5 and confirm P3 STILL cannot steal Waffle Maker twice
    const relaxedState = applyAction(state, {
      type: 'UPDATE_RULES',
      rules: { maxStealsPerGift: 5 },
    });
    const moved = {
      ...relaxedState,
      currentActorId: 'p3',
      lastSteal: null,
    };
    const repeatCheck = getStealEligibility(moved, 'p3', waffle.id);
    expect(repeatCheck.allowed).toBe(false);
    expect(repeatCheck.reason).toBe('ALREADY_STOLEN_BY_ACTOR');
  });

  it('enforces partner stealing rules and honours blockPartnerGiftViaSteal toggle', () => {
    // p1-p2 couple, p3-p4 solo
    let state = setupCrew(['A1', 'A2', 'S1', 'S2'], [[1, 2]], {
      blockPartnerGiftViaSteal: true,
    });

    // p1 opens a gift (cannot be tag 1 or 2 -> gets tag 3 brought by S1)
    state = openGiftForCurrent(state, 'Mug', 0);
    const giftHeldByP1 = state.gifts.find((g) => g.currentHolderId === 'p1')!;
    expect(giftHeldByP1.broughtByPlayerId).toBe('p3');

    // p2's turn: cannot steal Mug because partner p1 holds it
    expect(state.currentActorId).toBe('p2');
    const stealPartnerHolder = getStealEligibility(state, 'p2', giftHeldByP1.id);
    expect(stealPartnerHolder.allowed).toBe(false);
    expect(stealPartnerHolder.reason).toBe('PARTNER_HOLDER');

    // p2 opens a gift (gets tag 4 brought by S2)
    state = openGiftForCurrent(state, 'Tea Set', 0);

    // p3 opens a gift — since p1 & p2 hold tags 3 & 4, p3 must get tag 1 or 2 (let's pick tag 1 brought by p1)
    const p1Gift = state.gifts.find((g) => g.broughtByPlayerId === 'p1')!;
    const p3Pick = applyAction(state, { type: 'INITIATE_OPEN', playerId: 'p3', preferredGiftId: p1Gift.id });
    state = applyAction(p3Pick, {
      type: 'COMPLETE_OPEN',
      playerId: 'p3',
      giftId: p1Gift.id,
      title: 'A1 Secret Gift',
    });

    // p4 opens tag 2 (brought by p2)
    state = openGiftForCurrent(state, 'A2 Secret Gift', 0);
    expect(state.phase).toBe('FINISHED');

    // Simulate active turn for p2 checking p1's gift (brought by partner p1, held by p3)
    const simState: GameState = { ...state, phase: 'PLAYING', currentActorId: 'p2' };
    const blocked = getStealEligibility(simState, 'p2', p1Gift.id);
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('PARTNER_BRINGER');
    expect(blocked.shortLabel).toBe('Off-limits');

    // When toggle is turned OFF, p2 CAN steal partner-brought gift held by p3
    const allowedState = applyAction(simState, {
      type: 'UPDATE_RULES',
      rules: { blockPartnerGiftViaSteal: false },
    });
    expect(getStealEligibility(allowedState, 'p2', p1Gift.id).allowed).toBe(true);
  });

  it('supports exact event-sourced Undo across steal and freeze', () => {
    let state = setupCrew(['P1', 'P2', 'P3'], [], { usePhysicalTags: false });
    state = openGiftForCurrent(state, 'Espresso Cup');
    const cup = state.gifts.find((g) => g.title === 'Espresso Cup')!;
    const beforeSteal = state;

    state = applyAction(state, { type: 'STEAL_GIFT', actorId: 'p2', giftId: cup.id });
    expect(state.currentActorId).toBe('p1');
    expect(state.gifts.find((g) => g.id === cup.id)!.stealCount).toBe(1);

    const undone = undoLastAction(state);
    expect(undone.currentActorId).toBe(beforeSteal.currentActorId);
    expect(undone.gifts.find((g) => g.id === cup.id)!.stealCount).toBe(0);
    expect(undone.gifts.find((g) => g.id === cup.id)!.currentHolderId).toBe('p1');
    expect(undone.gifts.find((g) => g.id === cup.id)!.stolenByPlayerIds).toEqual([]);
    expect(undone.lastSteal).toBeNull();
  });

  it('supports optional Player #1 final swap cleanly', () => {
    let state = setupCrew(['P1', 'P2', 'P3'], [], {
      usePhysicalTags: false,
      allowPlayer1FinalSwap: true,
    });
    state = openGiftForCurrent(state, 'Socks');
    state = openGiftForCurrent(state, 'Board Game');
    state = openGiftForCurrent(state, 'Speakers');

    expect(state.phase).toBe('FINAL_SWAP');
    expect(state.currentActorId).toBe('p1');

    const speakers = state.gifts.find((g) => g.title === 'Speakers')!;
    const socks = state.gifts.find((g) => g.title === 'Socks')!;

    state = applyAction(state, { type: 'STEAL_GIFT', actorId: 'p1', giftId: speakers.id });
    expect(state.phase).toBe('FINISHED');
    expect(state.gifts.find((g) => g.id === speakers.id)!.currentHolderId).toBe('p1');
    expect(state.gifts.find((g) => g.id === socks.id)!.currentHolderId).toBe('p3');
  });

  it('strips secret gift ownership in projected state and exposes eligibility for active player', () => {
    let state = setupCrew(['A1', 'A2', 'S1', 'S2'], [[1, 2]], {
      blockPartnerGiftViaSteal: true,
    });
    state = openGiftForCurrent(state, 'Lamp', 0);

    // Project for p2 (whose partner p1 holds Lamp)
    const projForP2 = projectStateForViewer(state, 'p2');
    const otherGifts = projForP2.gifts.filter((g) => g.broughtByPlayerId !== 'p2');
    expect(otherGifts.every((g) => g.broughtByPlayerId === '')).toBe(true);
    // Unopened tags not owned by p2 must be masked as '?'
    expect(
      projForP2.gifts
        .filter((g) => !g.isOpened && g.broughtByPlayerId !== 'p2')
        .every((g) => g.physicalTag === '?')
    ).toBe(true);

    // Active player receives host-computed eligibility without leaking givers
    const lamp = projForP2.gifts.find((g) => g.isOpened)!;
    expect(projForP2.viewerStealEligibility?.[lamp.id]?.allowed).toBe(false);
    expect(projForP2.viewerStealEligibility?.[lamp.id]?.reason).toBe('PARTNER_HOLDER');
    expect(projForP2.allTagsReady).toBe(true);
    expect(projForP2.registeredPlayerIds).toHaveLength(4);
  });

  it('handles impossible 2-player partnered setup gracefully without crashing', () => {
    const state = setupCrew(['A', 'B'], [[1, 2]]);
    expect(hasValidRemainingMatching(state.players, state.gifts, state.rules)).toBe(false);
    expect(projectStateForViewer(state, 'p1').hasValidPartnerMatching).toBe(false);
    const pick = pickSafeGiftToOpen(state.players, state.gifts, 'p1', state.rules);
    expect(pick).not.toBeNull();
    expect(pick!.relaxedRule).toBe(true);
  });

  it('uses opaque gift IDs and masks pendingUnwrap.giftId for other viewers', () => {
    let state = setupCrew(['A1', 'A2', 'S1', 'S2'], [[1, 2]]);
    for (const g of state.gifts) {
      expect(g.id).toMatch(/^g_[a-z0-9]+$/);
      expect(g.id).not.toBe(`gift-${g.broughtByPlayerId}`);
    }

    state = applyAction(state, { type: 'INITIATE_OPEN', playerId: 'p1', randomRoll: 0 });
    const projForActor = projectStateForViewer(state, 'p1');
    const projForOther = projectStateForViewer(state, 'p2');

    expect(projForActor.pendingUnwrap?.giftId).toBe(state.pendingUnwrap?.giftId);
    expect(projForActor.pendingUnwrap?.physicalTag).not.toBe('?');
    expect(projForOther.pendingUnwrap?.giftId).toBe('');
    expect(projForOther.pendingUnwrap?.physicalTag).toBe('?');
  });

  it('blocks spoofed COMPLETE_OPEN without matching pendingUnwrap and blocks mid-game REGISTER_GIFT_TAG', () => {
    let state = setupCrew(['A1', 'A2', 'S1', 'S2'], [[1, 2]]);
    const partnerGift = state.gifts.find((g) => g.broughtByPlayerId === 'p2')!;

    // Attempt to open partner's gift directly without INITIATE_OPEN
    const bypassed = applyAction(state, {
      type: 'COMPLETE_OPEN',
      playerId: 'p1',
      giftId: partnerGift.id,
      title: 'Cheated Open',
    });
    expect(bypassed).toBe(state);

    // Initiate legitimate open for p1, then try swapping giftId to partner's gift
    state = applyAction(state, { type: 'INITIATE_OPEN', playerId: 'p1', randomRoll: 0 });
    const swapped = applyAction(state, {
      type: 'COMPLETE_OPEN',
      playerId: 'p1',
      giftId: partnerGift.id,
      title: 'Swapped Open',
    });
    expect(swapped).toBe(state);

    // Mid-game tag change must be ignored
    const retagged = applyAction(state, {
      type: 'REGISTER_GIFT_TAG',
      playerId: 'p1',
      physicalTag: '99',
    });
    expect(retagged).toBe(state);
  });

  it('prevents HOST_ADVANCE_TURN from finishing early when unopened gifts remain', () => {
    let state = setupCrew(['P1', 'P2', 'P3'], [], { usePhysicalTags: false });
    state = openGiftForCurrent(state, 'Gift A');
    state = openGiftForCurrent(state, 'Gift B');
    const giftA = state.gifts.find((g) => g.title === 'Gift A')!;

    // P3 steals A from P1 → P1 is the only giftless player, and Gift C is still unopened
    state = applyAction(state, { type: 'STEAL_GIFT', actorId: 'p3', giftId: giftA.id });
    expect(state.currentActorId).toBe('p1');
    expect(state.gifts.filter((g) => !g.isOpened)).toHaveLength(1);

    const skipped = applyAction(state, { type: 'HOST_ADVANCE_TURN' });
    expect(skipped.phase).toBe('PLAYING');
    expect(skipped.currentActorId).toBe('p1');
  });

  it('swaps gifts on HOST_OVERRIDE_TRANSFER so no player ends up holding two gifts', () => {
    let state = setupCrew(['P1', 'P2', 'P3'], [], { usePhysicalTags: false });
    state = openGiftForCurrent(state, 'Mug');
    state = openGiftForCurrent(state, 'Scarf');
    const mug = state.gifts.find((g) => g.title === 'Mug')!;
    const scarf = state.gifts.find((g) => g.title === 'Scarf')!;

    state = applyAction(state, {
      type: 'HOST_OVERRIDE_TRANSFER',
      giftId: mug.id,
      toPlayerId: 'p2',
    });

    expect(state.gifts.find((g) => g.id === mug.id)!.currentHolderId).toBe('p2');
    expect(state.gifts.find((g) => g.id === scarf.id)!.currentHolderId).toBe('p1');
  });
});
