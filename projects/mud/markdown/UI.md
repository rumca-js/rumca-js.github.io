# UI Overview

## Screens

- **Start Menu (`#screen-menu`)**: Entry screen with Start Game, Continue Saved Game, and Options buttons.
- **Options (`#screen-options`)**: Settings screen for UI theme, map display mode, audio toggle, and on-screen mobile controls.
- **Character Creator (`#screen-creator`)**: Hero setup screen for name, race, class, D&D attributes, and starting skills.
- **Main Game (`#screen-game`)**: Primary play view containing the top HUD bar, map panel, and narrative/command panel.

## Main Game Elements

- **Top HUD (`header.topbar`)**: Displays player name, class, HP, Stamina, Mana (when applicable), AC, and quick buttons for Stats, Inventory, Commands, Save, and Options.
- **Map Panel (`#map-panel` / `#map-container`)**: Renders the 2D grid world in the selected display mode (`ascii`, `glyph`, `svg`, or hidden).
- **Cell Banner (`#cell-banner`)**: Shows the current location name, coordinates, cell description, nearby objects, ground items, nearby characters, and available exits.
- **Inline Dialog (`#inline-dialog`)**: Appears between the cell banner and command input during an active NPC conversation; displays NPC speech, numbered response buttons (`1`, `2`, `3`, ...), optional dialog diagram, and closes on exit without adding to command history.
- **Mobile Controls (`#mobile-controls`)**: Optional on-screen D-pad and quick-action buttons toggled via Options.
- **Command Suggestions (`#command-suggestions`)**: Autocomplete bar above the input listing nearby NPCs, objects, ground items, inventory items, and spells.
- **Command Input (`#command-form` / `#command-input`)**: Text prompt for entering game commands, cycling command history (`ArrowUp` / `ArrowDown`), and selecting numbered dialog responses.
- **Narrative Log (`#log-output`)**: Scrollable output below the command input showing executed commands, combat results, item actions, and world events.
- **Modal Overlay (`#modal-overlay`)**: Closable popup window for Stats, Inventory/Equipment, Commands Help, and the Game Menu (`Escape`).
