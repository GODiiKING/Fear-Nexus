# Legacy / unused files

These files were **not loaded by `gameplay.html`** (or could not run) and are kept here only for reference.
They were moved out of `js/` because several of them defined the same globals as the live managers
(`PerkManager`, `PerkStoreManager`, `UpgradeManager`, `LevelUpManager`) and would silently overwrite them
if anyone ever added a `<script>` tag for them.

| File | Why it is legacy |
| --- | --- |
| `perkmanager.js` | Older `PerkManager` / `PerkStoreManager` (no pause handling). Superseded by `js/levelupmanager.js`. |
| `upgrademanager.js` | Older `UpgradeManager` / `LevelUpManager` / `PerkStoreManager` that targets a non-existent `#perk_store_panel`. |
| `storymanager.js` | Old canvas-based story renderer. Replaced by the DOM-based `NovelEngine`. `gameplay.html` referenced it as `storyManager.js` (capital M) which 404s on case-sensitive hosts. |
| `demon.js` | ES-module class that imports a non-existent export from `enemy.js`; never loaded. |
| `boss.js` | Unused `Boss` class (the live boss is spawned in `js/enemy.js`). |
| `storydata.js` | Duplicate of the dialogue data that lives in `js/novelengine.js`. |
