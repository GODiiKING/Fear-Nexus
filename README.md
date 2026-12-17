# Fear Nexus

![Start Menu Screenshot](images/homebg.png)

A post-apocalyptic top-down survival shooter. Face the relentless swarm. Uncover the truth behind the Fear Nexus.

[Play Live Demo](https://dineshvanputten.com/FearNexus/index.html)

![Visual Studio Code](https://img.shields.io/badge/Visual%20Studio%20Code-0078d7.svg?style=for-the-badge&logo=visual-studio-code&logoColor=white)
![HTML5](https://img.shields.io/badge/html5-%23E34F26.svg?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/css3-%231572B6.svg?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/javascript-%23323330.svg?style=for-the-badge&logo=javascript&logoColor=%23F7DF1E)

---

## 📖 Overview
Fear Nexus is a high-intensity survival experience. As Zizius, you are trapped in a world where fear is a weapon. Fight off waves of experimental undead, manage your resources, and survive the encroaching darkness.

## 🕹️ Controls
| Action | Key |
| :--- | :--- |
| Move Forward | W |
| Move Backward | S |
| Aim | Mouse Movement |
| Fire | Left Click |
| Astra (after buying it in the Upgrade Store) | Left Click when ready: no magic cost, 8 s cooldown (otherwise a normal shot) |
| Health ability / Magic ability | 1 / 2 |
| Upgrade Store / Perk Store | Z / X (pressing the other key switches stores) |
| Pause menu (Resume, Settings, Exit to Menu) | ESC |
| Advance dialogue | Left Click **inside** the dialogue box (hold to fast-forward) |
| Restart | R (on Game Over) |

## 🚀 Key Features
* Dynamic Survival: Difficulty scales as you survive longer.
* Fluid Animation: Custom-rendered sprite sequences for movement and combat.
* Immersive Audio: Atmospheric soundscapes and reactive combat effects.
* Infinite Terrain: Seamlessly looping world architecture.

---

## 🛠️ Tech Stack & Structure
### Built With
* Canvas API: For high-performance 2D rendering.
* Bootstrap: For responsive UI and menu layouts.
* Local Storage: Persistent high-score tracking.

### Project Map
```text
/FearNexus
├── audio/          # Music & SFX
├── assetsplayer/   # Animated character sprites
├── images/         # Backgrounds & UI elements
├── index.html      # Start Menu
├── style.css       # Core styling
└── script.js       # Game logic & loop
