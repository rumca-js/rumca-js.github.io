
# 
It is a mud game

 - every big decitions should be stored in this file (Decision log)

# technology
 - it is a web page
 - should be hostable on github pages
 - javascripts, css, html, etc. can be used

## Editor (not the focus right now)
 - editor requires changing files. not necessarily created from start
 - python flask server, where edit is via page canvas?
 - most probably levels will be edited with a chatbot

## Not editor
 - I would like to extend worlds / levels with chatbot (AI, like antigravity / claude)
 - provide markdown file which some recommendation how to create levels, characters, items

# startup
 - should have start game, options button
 - start leads into character creator: it is a fantasy world, with typical races, classes (including Mage), full D&D-style attributes, and selectable skills
 - skills are attached to the hero and affect performance / success of actions (e.g. chopping, persuasion, lockpicking, spellcasting)

# character
 - should have health, stamina, etc.
 - should have equipment (can be opened via keyboard binding? opened by default? closable window?)
 - there should be some predefined commands like 'shout' which allows character to shout, 'whisper'.
 - character should have some stats. also can be opened (or is opened by defuault? or closable window?)
 - we should be able to attack other characters, using full D&D-style fight mechanics (attributes, modifiers, skill checks, d20 rolls)
 - turn-based: nearby / active characters act after the player acts (so the player is never attacked while typing)

# UI
 - each world cell will have description which appears above user input
 - the input should be nice, should allow to input user commands
 - there should be means to open all supported commands. Eventually there can be many commands
 - all commands are typed into the command input, including cardinal movement (`n`, `s`, `e`, `w`)
 - interactions with objects/world use explicit commands (e.g. `open door`, `sit chair`, `chop tree`, `drop <item>`)
 - dropped items stay on the ground for up to 10 turns before vanishing
 - there should be a map above? not really how things should be displayed. ascii? small glyphs? small SVG elements? the engine should be written to easily switch between display modes? there should be different type of objects: "wall", "goblin", "troll", "human". each have their own characteristics: health, equipment, aggressivenes.
 - we will want to have NPCs, with dialogs, so dialog should also be kept somehow, easy extendible by users, and we should be able to easily "view" diagrams of them. Maybe in editor?
 - I want to have some sounds as assets. previous solution had it somehow: /home/hunter/WorkDir/git/rumca-js.github.io/projects/keyboard
 - it should support adding actions, so we could chop a tree, if we have axe, etc.
 - it should be able to change UI theme, so theming would be nice to heave (easily extendiable by user, at least color)

# Directories:
 - assets/tools - or assets/items or assets/weapons
 - assets/characters - where differnt characters are stored, and new ones can be created, with unique names (or maybe there should be some generators for races, with some predefined options?

# World
 - world is a 2D grid composed of cells (3D navigation is out of scope; stairs/portals can transition between 2D maps if needed). We can move from cell to cell. Sometimes if there is a wall - you cannot move through it. If something is solid: you cannot move to a wardrobe; you can move over a chair
 - you should be able to sit on a chair
 - each action could have each own sound
 - Each cell has description. Some cells might 'activators', so when user enters it, a trap is triggered, or light appears, or npc enters, or something
 - doors are opened/closed with explicit commands (e.g. `open door`, `close door`)
 - a house can be multi cell (or other bigger structures)
 - I should be able to add new sounds, as files, to 'play kinda in a loop if required', to make sounds or a market, wind, etc.). Probably mp3? but by default use some simple means like in /home/hunter/WorkDir/git/rumca-js.github.io/projects/keyboard
 - save state / persistence (`localStorage`): implemented for options and game save/continue
 - switching from a file representing a part of world (starter village?) should be seamless

# Decisions
 - mobile support: responsive layout + optional on-screen D-pad / quick-action buttons (toggled in Options) is enough for now
 - UI layout: current tile description appears above the command input; command history appears below the command input
 - map display mode: supports `ascii`, `glyph`, `svg`, and `none` (`Disabled (Text Only)`) in Options
 - keyboard quit: `Escape` closes any open modal, or opens the Game Menu (Resume, Save, Options, Quit to Main Menu) when on the game screen; `quit` / `exit` commands also open it
 - description highlighting: `data/config.json` configures colors for objects, characters, hostile enemies, items, and locations in descriptions and logs
 - command suggestions: typing a command opens a suggestion bar listing all nearby NPCs, objects, ground items, inventory items, and spells without filtering by verb compatibility
 - per-entity `acceptedCommands`: incompatible `<verb> <target>` combinations (e.g. `open Iron Sword`) return `"You cannot <verb> <target>."`
 - inventory actions: supports `equip`, `unequip`, `use`, and `drop` (both typed and via Inventory window buttons); dropped items last 10 turns on the ground
 - story & authoring docs: `markdown/STORY.md` (premise, character arc, areas) and `markdown/CONTENT_GUIDE.md` (JSON schemas)
 - cell descriptions: all cell, terrain legend, building floor, and dynamic cell descriptions (e.g. chopped tree stumps) must be at least 3 sentences long
 - map viewport: 15x11 odd-sized viewport centered on the player, with out-of-bounds cells rendered black
 - world borders: every playable 2D map/space is surrounded by `#` walls along its outer perimeter
 - death markers: defeated NPCs and slain players leave a persistent skull marker (`☠` / `💀` / SVG skull) on the death cell
 - leveling & progression: XP progress bars appear in both Top HUD and Stats window; leveling up (`level * 100` XP) grants +1 attribute point spendable in the Stats window
 - last command output: a dedicated Last Command Output box below the command input displays the latest command's output separately from the full narrative history
 - multi-level worlds: `portal` terrain/activators and `enter`/`travel` commands transition seamlessly between `starter-village` and `druid-orchard` (and future levels)

# Decisions to be resolved
 - how many characters or items be on a cell?
