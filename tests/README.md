# Automated browser tests

Playwright (Python) + Chromium. They serve the game from the parent folder and drive the real page.

    pip install playwright && playwright install chromium
    cd tests
    python3 t1_input_pause_settings.py   # dialogue input, pause menu
    python3 t2_settings.py               # settings: audio categories, fullscreen, vibration, persistence
    python3 t3_restart_stores_abilities.py  # restart stability, store switching, ability costs, lifesteal/manasteal
    python3 t4_perks_upgrades.py         # every perk + upgrade, Astra, Aura, Zone
    python3 t5_misc.py                   # Astra cooldown, Asmodeus, Soul notifications, scaled aiming
    python3 t6_soak.py                   # full real flow, victory, 90 s random-input soak

External CDN/font requests are blocked on purpose (offline), so the Bootstrap/Google-font look is not part of the tests.
