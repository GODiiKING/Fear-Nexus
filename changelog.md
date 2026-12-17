# Changelog

## [1.0.0] - 2025-01-22
### Added
- Initial commit

## [1.0.0] - 2025-01-24
### Added
- Update README.md

## [1.0.0] - 2025-01-25
### Added
- Update README.md

## [1.0.0] - 2025-02-25
### Changed
- Delete WhatsApp Audio 2025-01-08 at 11.14.18_154a14a1.mp3

## [1.0.0] - 2025-04-23
### Added
- Add index.html with basic structure and Bootstrap integration
- Update README.md with detailed documentation and additional sections
- Update README.md with additional sections and improvements
- Update README.md and add UML diagram images
- Update README.md with detailed project documentation
- Merge branch 'main' of https://github.com/GODiiKING/Fear-Nexus

## [1.0.0] - 2026-06-14
### Refactored
- Organize asset directory and update documentation

## [1.0.0] - 2026-06-21
### Added
- Added "enemy.js"
- Added "character.js" and "game.js"
- Added "config.js", "entities.js" and "collisions.js"
### Fixed
- All the mechanics, arrays, and functions have been renamed from "zombie" to "enemy."
- Moved every image into a folder

## [1.0.0] - 2026-06-26
### Added
- Added abilitysystem for the player
- Added health/magic bars and fix game layout
- Implement health/magic resource tracker and UI binding and health bar rendering for enemy entities
### Changed
- Improve enemy/boss spawn logic and optimize spawn interval scaling
## [1.1.0] - Final playtest pass
### Added
- Pause menu (ESC) with Resume / Settings / Exit to Menu and a working Settings screen
  (text speed, fullscreen, Master/Music/Dialogue/Effects/UI volume, background audio, vibration; persisted in localStorage).
- Typewriter dialogue driven by the Text Speed setting; right-click-inside-the-textbox input with hold-to-fast-forward.
- On-screen control hints, Soul-purchase notifications (top-right), purchase / denied toasts.
- Upgrade Store Soul costs, requirements and status per card; Astra on left click with HUD cooldown indicator;
  Sanguine Aura, Mana Zone and Asmodeus gameplay effects; visual + audio feedback for them.
### Fixed
- Restart bug: duplicated input listeners, orphaned spawn timers, stale parallel enemy arrays, shrinking spawn interval,
  extra game loops created by the stores. Pausing/stores/dialogue now go through one `GameLoop` controller.
- Dialogue advanced twice per click and on clicks outside the textbox.
- Both stores could be open at once and the game kept running behind them.
- Lifesteal / Manasteal lowered HP / magic when max was above 100 and triggered on normal shots.
- Perks Horde Cleaver, Titan Slayer, Cosmic Shell, Time Warp and Starlight Wisdom had no effect.
- Aiming was off when the game was scaled (fullscreen). `storyManager.js` case mismatch 404.
### Removed
- Dead / duplicate scripts moved to `legacy/` (see `legacy/README.md`). Undocumented right-click magic shot removed.

## [1.1.1]
### Changed
- Dialogue now advances with the LEFT mouse button inside the textbox (hold to fast-forward); the click that ends a dialogue no longer fires a shot.
- Astra no longer costs magic; it is limited only by its 8 s cooldown.
- The round progress text on the canvas is replaced by a round HUD: round label, goal, segmented kill bar with count, and a boss health bar on boss rounds.
### Fixed
- Rapid left-clicking could start a text selection or an icon drag and hand control to the browser's own mouse UI; selection, dragging and every context-menu path (capture-phase listeners, Menu key, middle/aux click) are now blocked.

## [1.2.0]
### Added
- Voice lines for Zizius and Asmodeus (audio/dialogue/). Each dialogue line plays its voice clip on the Dialogue + Master volume; the clip stops when you advance, the scene ends, a new run starts, or the tab goes to the background (if Background Audio is off).
- Voice lines now pause when the pause menu opens and continue from the same spot on resume.
