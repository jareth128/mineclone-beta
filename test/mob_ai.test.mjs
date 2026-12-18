import assert from 'node:assert/strict';
import test from 'node:test';
import { createMobAI, onMobHit, updateMobAI } from '../src/mob_ai.mjs';

test('passive mobs flee from the attacker after being hit', () => {
  const ai = createMobAI('cow');
  assert.equal(onMobHit(ai, { x: 0, z: 0 }), true);

  const action = updateMobAI(ai, { x: 1, z: 0 }, { x: 10, z: 0 }, 0.1);
  assert.equal(action.mode, 'fleeing');
  assert.ok(action.velocity.x > 0);
  assert.equal(action.attackDamage, null);
});

test('passive mobs return to idle when their flee interval expires', () => {
  const ai = createMobAI('pig');
  onMobHit(ai, { x: 0, z: 0 });

  const action = updateMobAI(ai, { x: 1, z: 0 }, { x: 2, z: 0 }, 3);
  assert.equal(action.mode, 'idle');
  assert.deepEqual(action.velocity, { x: 0, z: 0 });
});

test('hostile mobs chase visible players and stop when they cannot see them', () => {
  const ai = createMobAI('spider');
  const chasing = updateMobAI(ai, { x: 0, z: 0 }, { x: 6, z: 0 }, 0.1);
  assert.equal(chasing.mode, 'chasing');
  assert.ok(chasing.velocity.x > 0);

  const hidden = updateMobAI(
    ai,
    { x: 0, z: 0 },
    { x: 6, z: 0 },
    0.1,
    { canSeePlayer: false },
  );
  assert.equal(hidden.mode, 'idle');
  assert.deepEqual(hidden.velocity, { x: 0, z: 0 });
});

test('hostile mobs attack for the configured damage and respect cooldowns', () => {
  for (const [type, damage] of [
    ['spider', 1.5],
    ['zombie', 3.5],
    ['skeleton', 2.5],
  ]) {
    const ai = createMobAI(type);
    const first = updateMobAI(ai, { x: 0, z: 0 }, { x: 1, z: 0 }, 0);
    assert.equal(first.mode, 'attacking', type);
    assert.equal(first.attackDamage, damage, type);

    const tooSoon = updateMobAI(ai, { x: 0, z: 0 }, { x: 1, z: 0 }, 0.1);
    assert.equal(tooSoon.attackDamage, null, type);

    const readyAgain = updateMobAI(ai, { x: 0, z: 0 }, { x: 1, z: 0 }, 2);
    assert.equal(readyAgain.attackDamage, damage, type);
  }
});

test('hit events do not make hostile mobs flee', () => {
  const ai = createMobAI('zombie');
  assert.equal(onMobHit(ai, { x: 0, z: 0 }), false);
  assert.equal(ai.mode, 'idle');
});

test('invalid mob types and negative time steps are rejected', () => {
  assert.throws(() => createMobAI('ghost'), RangeError);
  assert.throws(() => createMobAI('toString'), RangeError);
  assert.throws(
    () => updateMobAI(createMobAI('cow'), { x: 0, z: 0 }, { x: 1, z: 0 }, -1),
    RangeError,
  );
});
