# Content Authoring Guide (Levels, Characters, Items, Dialogs)

Use this guide when extending the MUD world manually or with an AI assistant (Antigravity / Claude). All content lives in `data/` as plain JSON.

---

## 0. Global Config (`data/config.json`)

Configure highlight colors for objects, characters, hostile enemies, items, and locations in cell descriptions and logs:
```json
{
  "colors": {
    "object": "#f5d15b",
    "character": "#78b7f2",
    "hostile": "#e05a5a",
    "item": "#58c97a",
    "location": "#e0a94f"
  }
}
```

---

## 1. Adding a World (`data/worlds/<world-id>/`)

Each world folder has `world.json` (and optional `buildings.json`). All cell, `legend`, and `floorDescription` texts must be **at least 3 sentences long** to give rich atmospheric context above the command input.

### `world.json`
```json
{
  "id": "starter-village",
  "name": "Oakhollow Village",
  "width": 16,
  "height": 12,
  "spawn": { "x": 2, "y": 5 },
  "defaultAmbient": "wind",
  "legend": {
    ".": { "terrain": "grass", "passable": true, "description": "Soft grass sways in the breeze." },
    "#": { "terrain": "wall", "passable": false, "description": "A sturdy stone wall blocks the way." },
    "T": { "terrain": "tree", "passable": false, "prop": "tree", "description": "A tall oak tree." }
  },
  "rows": [
    "################",
    "#....T.........#"
  ],
  "cells": {
    "5,4": {
      "description": "A mossy shrine hums faintly.",
      "props": [{ "id": "chair-1", "type": "chair", "name": "wooden chair", "passable": true, "sittable": true }],
      "items": ["health-potion"],
      "activator": {
        "type": "trap",
        "dc": 12,
        "damage": "1d4",
        "message": "A hidden snare snaps at your ankle!",
        "sound": "trap",
        "once": true
      },
      "ambientSound": "market"
    }
  },
  "spawns": [
    { "npcId": "goblin-scout", "x": 11, "y": 3 }
  ]
}
```

### Multi-Cell Buildings (`buildings.json`)
Define interiors cleanly by listing bounds, floor terrain, and description overrides:
```json
{
  "buildings": [
    {
      "id": "tavern",
      "name": "The Rusty Tankard",
      "bounds": { "x": 1, "y": 1, "w": 5, "h": 4 },
      "floorDescription": "Warm hearthlight flickers across worn floorboards."
    }
  ]
}
```

---

## 2. Adding Items (`data/items/weapons.json`, `tools.json`, `props.json`)

```json
{
  "id": "iron-axe",
  "name": "Iron Axe",
  "category": "tool",
  "slot": "mainHand",
  "damage": "1d6",
  "attackAttr": "STR",
  "tags": ["axe", "chop"],
  "description": "A heavy woodcutter's axe. Good for trees and skulls."
}
```
- **Consumables**: add `"category": "consumable"`, `"heal": 8` or `"manaRestore": 6`.
- **Props** (`props.json`): `"passable": false` for solid objects like `wardrobe`, `"passable": true, "sittable": true` for `chair`, `"openable": true` for `door`.
- **Accepted Commands** (optional): any item, prop, or character can define `"acceptedCommands": ["examine", "open", "close"]` to override the default commands allowed on it.

---

## 3. Adding Characters & Enemies (`data/characters/templates.json`, `npcs.json`)

```json
{
  "id": "goblin-scout",
  "name": "Goblin Scout",
  "race": "Goblin",
  "glyph": "g",
  "aggressiveness": "hostile",
  "hp": 10,
  "ac": 12,
  "attackBonus": 3,
  "damage": "1d6+1",
  "xp": 25,
  "loot": ["rusty-dagger"],
  "description": "A wiry goblin clutching a jagged blade."
}
```
- `aggressiveness`: `"hostile"` | `"neutral"` | `"friendly"`
- For named NPCs with conversations, add `"dialogId": "<dialog-file-id>"`.

---

## 4. Adding Dialogs (`data/dialogs/<id>.json`)

Dialogs are directed graphs so they can be rendered as diagrams:
```json
{
  "id": "tavern-keeper",
  "npcName": "Bram the Innkeeper",
  "start": "root",
  "nodes": {
    "root": {
      "text": "Welcome to The Rusty Tankard! Watch the woods—goblins have been spotted.",
      "choices": [
        { "label": "Tell me about the goblins.", "next": "goblins" },
        { "label": "Got any supplies? (Persuasion DC 12)", "next": "supply_ok", "failNext": "supply_fail", "condition": { "skill": "persuasion", "dc": 12 } },
        { "label": "Leave.", "next": null }
      ]
    },
    "goblins": {
      "text": "They lurk east of the village near the old oak trees.",
      "choices": [{ "label": "Back", "next": "root" }]
    },
    "supply_ok": {
      "text": "You seem trustworthy. Take this potion.",
      "effects": [{ "type": "giveItem", "itemId": "health-potion", "once": true }],
      "choices": [{ "label": "Thanks.", "next": null }]
    },
    "supply_fail": {
      "text": "Coins first, traveler. Nothing's free.",
      "choices": [{ "label": "Fair enough.", "next": null }]
    }
  }
}
```

---

## 5. Adding Actions (`data/actions.json`)

```json
{
  "verb": "chop",
  "targetProp": "tree",
  "requiresTag": "axe",
  "skill": "woodcutting",
  "dc": 10,
  "staminaCost": 3,
  "sound": "chop",
  "successText": "With a crisp crack, you fell the tree and gather firewood.",
  "failText": "Your axe bounces off the tough bark.",
  "rewardItem": "firewood",
  "replaceTerrain": "."
}
```
