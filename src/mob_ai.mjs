const MOB_CONFIG = Object.freeze({
  cow: { kind: 'passive', speed: 3, fleeSeconds: 2.5 },
  duck: { kind: 'passive', speed: 3.8, fleeSeconds: 2.5 },
  pig: { kind: 'passive', speed: 3.5, fleeSeconds: 2.5 },
  zombie: {
    kind: 'hostile',
    speed: 2.4,
    sightRange: 12,
    attackRange: 1.4,
    attackCooldown: 1,
    damage: 3.5,
  },
  skeleton: {
    kind: 'hostile',
    speed: 2.2,
    sightRange: 16,
    attackRange: 8,
    attackCooldown: 1.5,
    damage: 2.5,
  },
  spider: {
    kind: 'hostile',
    speed: 3.2,
    sightRange: 12,
    attackRange: 1.6,
    attackCooldown: 1,
    damage: 1.5,
  },
});

function getMobConfig(type) {
  const config = Object.prototype.hasOwnProperty.call(MOB_CONFIG, type)
    ? MOB_CONFIG[type]
    : null;
  if (!config) {
    throw new RangeError(`Unsupported mob type: ${type}`);
  }
  return config;
}

function validateAI(ai) {
  if (
    !ai ||
    typeof ai !== 'object' ||
    typeof ai.type !== 'string' ||
    !Object.prototype.hasOwnProperty.call(MOB_CONFIG, ai.type)
  ) {
    throw new TypeError('AI state must be created with createMobAI().');
  }
}

function readPosition(position, name) {
  if (
    !position ||
    !Number.isFinite(position.x) ||
    !Number.isFinite(position.z)
  ) {
    throw new TypeError(`${name} must have finite x and z coordinates.`);
  }
  return position;
}

function direction(from, to, flee = false) {
  let x = to.x - from.x;
  let z = to.z - from.z;
  if (flee) {
    x = -x;
    z = -z;
  }
  const length = Math.hypot(x, z);
  if (length === 0) {
    return { x: 1, z: 0 };
  }
  return { x: x / length, z: z / length };
}

function stopped(mode) {
  return { mode, velocity: { x: 0, z: 0 }, attackDamage: null };
}

export function createMobAI(type) {
  getMobConfig(type);
  return {
    type,
    mode: 'idle',
    fleeRemaining: 0,
    fleeFrom: null,
    attackCooldownRemaining: 0,
  };
}

export function onMobHit(ai, attackerPosition) {
  validateAI(ai);
  const config = getMobConfig(ai.type);
  if (config.kind !== 'passive') {
    return false;
  }

  ai.fleeFrom = { ...readPosition(attackerPosition, 'attackerPosition') };
  ai.fleeRemaining = config.fleeSeconds;
  ai.mode = 'fleeing';
  return true;
}

/**
 * Returns a horizontal movement velocity and any damage event for this tick.
 * The game loop is responsible for collision-aware movement and applying damage.
 */
export function updateMobAI(
  ai,
  mobPosition,
  playerPosition,
  deltaSeconds,
  { canSeePlayer = true } = {},
) {
  validateAI(ai);
  readPosition(mobPosition, 'mobPosition');
  readPosition(playerPosition, 'playerPosition');
  if (!Number.isFinite(deltaSeconds) || deltaSeconds < 0) {
    throw new RangeError('deltaSeconds must be a finite non-negative number.');
  }
  if (typeof canSeePlayer !== 'boolean') {
    throw new TypeError('canSeePlayer must be a boolean.');
  }

  const config = getMobConfig(ai.type);
  ai.attackCooldownRemaining = Math.max(
    0,
    ai.attackCooldownRemaining - deltaSeconds,
  );

  if (config.kind === 'passive') {
    if (ai.fleeRemaining <= 0 || !ai.fleeFrom) {
      ai.fleeRemaining = 0;
      ai.fleeFrom = null;
      ai.mode = 'idle';
      return stopped(ai.mode);
    }

    ai.fleeRemaining = Math.max(0, ai.fleeRemaining - deltaSeconds);
    if (ai.fleeRemaining === 0) {
      ai.fleeFrom = null;
      ai.mode = 'idle';
      return stopped(ai.mode);
    }

    const away = direction(mobPosition, ai.fleeFrom, true);
    ai.mode = 'fleeing';
    return {
      mode: ai.mode,
      velocity: { x: away.x * config.speed, z: away.z * config.speed },
      attackDamage: null,
    };
  }

  const towardPlayer = direction(mobPosition, playerPosition);
  const distance = Math.hypot(
    playerPosition.x - mobPosition.x,
    playerPosition.z - mobPosition.z,
  );
  if (!canSeePlayer || distance > config.sightRange) {
    ai.mode = 'idle';
    return stopped(ai.mode);
  }

  if (distance <= config.attackRange) {
    ai.mode = 'attacking';
    if (ai.attackCooldownRemaining === 0) {
      ai.attackCooldownRemaining = config.attackCooldown;
      return {
        mode: ai.mode,
        velocity: { x: 0, z: 0 },
        attackDamage: config.damage,
      };
    }
    return stopped(ai.mode);
  }

  ai.mode = 'chasing';
  return {
    mode: ai.mode,
    velocity: {
      x: towardPlayer.x * config.speed,
      z: towardPlayer.z * config.speed,
    },
    attackDamage: null,
  };
}
