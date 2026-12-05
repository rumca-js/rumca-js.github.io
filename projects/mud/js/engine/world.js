/**
 * 2D Grid World representation, cell lookups, props, buildings, and activators.
 */

export class World {
  constructor(worldData, buildingsData, propsCatalog, npcCatalog) {
    this.id = worldData.id;
    this.name = worldData.name;
    this.width = worldData.width;
    this.height = worldData.height;
    this.spawn = { ...worldData.spawn };
    this.defaultAmbient = worldData.defaultAmbient || null;
    this.grid = [];
    this.npcs = [];

    const propMap = new Map(propsCatalog.map((p) => [p.type, p]));
    const buildings = buildingsData?.buildings || [];

    for (let y = 0; y < this.height; y++) {
      const rowStr = worldData.rows[y] || "";
      const row = [];
      for (let x = 0; x < this.width; x++) {
        const ch = rowStr[x] || ".";
        const base = worldData.legend[ch] || { terrain: "grass", passable: true, description: "" };
        const override = worldData.cells?.[`${x},${y}`] || {};
        const building = buildings.find(
          (b) =>
            x >= b.bounds.x &&
            x < b.bounds.x + b.bounds.w &&
            y >= b.bounds.y &&
            y < b.bounds.y + b.bounds.h
        );

        const props = [];
        if (base.prop && propMap.has(base.prop)) {
          props.push({ ...propMap.get(base.prop), id: `${base.prop}-${x}-${y}` });
        }
        if (Array.isArray(override.props)) {
          for (const p of override.props) {
            props.push({ ...(propMap.get(p.type) || {}), ...p });
          }
        }

        row.push({
          x,
          y,
          symbol: ch,
          terrain: base.terrain,
          passable: base.passable,
          description:
            override.description ||
            (building && base.terrain === "floor" ? building.floorDescription : base.description),
          buildingName: building ? building.name : null,
          props,
          items: (override.items || []).map((id) =>
            typeof id === "string" ? { id, ttl: null } : { ...id }
          ),
          activator: override.activator ? { ...override.activator, triggered: false } : null,
          ambientSound: override.ambientSound || null,
          lit: false,
          skull: false,
        });
      }
      this.grid.push(row);
    }

    const npcMap = new Map(npcCatalog.map((n) => [n.id, n]));
    for (let i = 0; i < (worldData.spawns || []).length; i++) {
      const sp = worldData.spawns[i];
      const tpl = npcMap.get(sp.npcId);
      if (!tpl) continue;
      this.npcs.push({
        ...tpl,
        instanceId: `${tpl.id}-${i}`,
        x: sp.x,
        y: sp.y,
        maxHp: tpl.hp,
        hp: tpl.hp,
        alive: true,
        alerted: false,
      });
    }
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  getCell(x, y) {
    if (!this.inBounds(x, y)) return null;
    return this.grid[y][x];
  }

  isPassable(x, y) {
    const cell = this.getCell(x, y);
    if (!cell) return false;
    if (cell.props.some((p) => p.openable)) {
      return cell.props.every((p) => !p.openable || p.open);
    }
    if (!cell.passable) return false;
    if (cell.props.some((p) => p.passable === false)) return false;
    if (this.getNpcAt(x, y)) return false;
    return true;
  }

  getNpcAt(x, y) {
    return this.npcs.find((n) => n.alive && n.x === x && n.y === y) || null;
  }

  getNearbyNpcs(x, y, radius = 1) {
    return this.npcs.filter(
      (n) => n.alive && Math.abs(n.x - x) + Math.abs(n.y - y) <= radius
    );
  }

  getAdjacentCells(x, y) {
    const dirs = [
      [0, 0],
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    return dirs.map(([dx, dy]) => this.getCell(x + dx, y + dy)).filter(Boolean);
  }

  spawnNpc(npcTemplate, x, y) {
    const npc = {
      ...npcTemplate,
      instanceId: `${npcTemplate.id}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      x,
      y,
      maxHp: npcTemplate.hp,
      hp: npcTemplate.hp,
      alive: true,
      alerted: true,
    };
    this.npcs.push(npc);
    return npc;
  }
}
