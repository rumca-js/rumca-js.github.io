/**
 * D&D-style dice rolling, attribute modifiers, skill checks, and combat resolution.
 */

export function attrModifier(score) {
  return Math.floor((Number(score || 10) - 10) / 2);
}

export function rollDice(expr, rng = Math.random) {
  if (typeof expr === "number") return { total: expr, rolls: [expr], modifier: 0 };
  const match = String(expr).trim().match(/^(\d+)d(\d+)([+-]\d+)?$/i);
  if (!match) return { total: 1, rolls: [1], modifier: 0 };

  const count = parseInt(match[1], 10);
  const sides = parseInt(match[2], 10);
  const modifier = match[3] ? parseInt(match[3], 10) : 0;

  const rolls = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const r = Math.floor(rng() * sides) + 1;
    rolls.push(r);
    sum += r;
  }
  return { total: Math.max(1, sum + modifier), rolls, modifier };
}

export function skillCheck(actor, skillId, dc, skillsCatalog, rng = Math.random) {
  const skillDef = skillsCatalog.find((s) => s.id === skillId);
  const attr = skillDef ? skillDef.attr : "DEX";
  const mod = attrModifier(actor.attributes?.[attr] ?? 10);
  const proficient = actor.skills?.includes(skillId) ? 2 : 0;
  const d20 = Math.floor(rng() * 20) + 1;
  const total = d20 + mod + proficient;

  return {
    success: total >= dc,
    d20,
    mod,
    proficient,
    total,
    dc,
    attr,
  };
}

export function resolveAttack(attacker, defender, weapon, rng = Math.random) {
  const attr = weapon?.attackAttr || "STR";
  const attrMod = attacker.attributes
    ? attrModifier(attacker.attributes[attr] ?? 10)
    : attacker.attackBonus ?? 2;

  const d20 = Math.floor(rng() * 20) + 1;
  const isCrit = d20 === 20;
  const isFumble = d20 === 1;
  const attackRoll = d20 + attrMod;
  const targetAc = defender.ac ?? 10;
  const hit = isCrit || (!isFumble && attackRoll >= targetAc);

  let damage = 0;
  if (hit) {
    const dmgExpr = weapon?.damage || attacker.damage || "1d4";
    const base = rollDice(dmgExpr, rng).total;
    const bonus = attacker.attributes ? Math.max(0, attrMod) : 0;
    damage = isCrit ? base * 2 + bonus : base + bonus;
  }

  return {
    hit,
    isCrit,
    isFumble,
    d20,
    attackRoll,
    targetAc,
    damage: Math.max(hit ? 1 : 0, damage),
  };
}
