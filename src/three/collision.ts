export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function createBoxCollider(x: number, z: number, w: number, d: number, pad = 0.25): BoxCollider {
  return {
    minX: x - w * 0.5 - pad,
    maxX: x + w * 0.5 + pad,
    minZ: z - d * 0.5 - pad,
    maxZ: z + d * 0.5 + pad,
  };
}

/**
 * Resolves circle (player radius r) against all axis-aligned building/object colliders
 * so the character and 1st-person camera can NEVER pass through or look inside buildings.
 */
export function resolveCollisions(
  pos: { x: number; z: number },
  colliders: BoxCollider[],
  radius = 0.52
): { x: number; z: number } {
  let x = pos.x;
  let z = pos.z;

  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      const closestX = Math.max(c.minX, Math.min(x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          // Inside box: push out toward nearest face
          const dLeft = x - c.minX;
          const dRight = c.maxX - x;
          const dTop = z - c.minZ;
          const dBottom = c.maxZ - z;
          const m = Math.min(dLeft, dRight, dTop, dBottom);
          if (m === dLeft) x = c.minX - radius;
          else if (m === dRight) x = c.maxX + radius;
          else if (m === dTop) z = c.minZ - radius;
          else z = c.maxZ + radius;
        }
      }
    }
  }

  return { x, z };
}
