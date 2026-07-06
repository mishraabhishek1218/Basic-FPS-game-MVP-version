# Product Requirements Document (PRD)
## Jungle FPS: Operation Predator Hunt

**Version:** 1.0 (MVP)
**Date:** July 2026
**Author:** Manus AI
**Status:** Draft for Review

---

## 1. Executive Summary

*Jungle FPS: Operation Predator Hunt* is a single-level, browser-based First-Person Shooter (FPS) game set in the Amazon jungle during a stormy night. The player controls a modern spec-ops soldier tasked with eliminating eleven alien predators — ten regular enemies and one high-HP boss — all visually modeled after the classic Predator from the 1987 film franchise. The mission is further complicated by a secondary objective: protect fifty NPC villagers from being hunted by the predators. If all fifty villagers perish before the mission is complete, the player fails.

The game is designed for desktop browsers on macOS, controlled via mouse and keyboard, and built using the Babylon.js WebGL/WebGPU engine. This document defines the full product requirements for the Minimum Viable Product (MVP) release.

---

## 2. Goals and Success Criteria

The primary goal of the MVP is to deliver a complete, playable, single-session game loop that demonstrates the core mechanics, visual aesthetic, and tension of the design concept. Success is measured against the following criteria:

| Criterion | Target |
| :--- | :--- |
| Stable frame rate on macOS desktop browser | 30+ FPS consistently |
| All 11 predators are spawned and functional with AI | 100% |
| All 50 villagers are spawned and killable by predators | 100% |
| Win and loss conditions correctly trigger | All 4 conditions verified |
| Weapon switching (Gun ↔ Axe) functional | Both weapons operational |
| 20-minute timer and ammo replenishment timer functional | Verified |
| Level loads and is playable end-to-end | Single session completion |

---

## 3. Target Audience and Platform

The game targets players who enjoy tense, time-pressured survival FPS experiences. The design draws inspiration from games like *Far Cry* (stylized realism, dense jungle environments) and *Aliens vs. Predator* (asymmetric threat design). No installation is required; the game runs entirely in the browser, lowering the barrier to play.

**Platform Specification:**

| Attribute | Specification |
| :--- | :--- |
| Platform | Desktop Web Browser |
| Primary OS | macOS |
| Browser Target | Chrome (latest), Safari (latest), Firefox (latest) |
| Rendering API | WebGL 2.0 (primary), WebGPU (progressive enhancement) |
| Input Devices | Mouse + Keyboard |
| Screen Resolution | 1920×1080 minimum recommended |
| Installation | None required (browser-native) |

---

## 4. Game Concept and Narrative

### 4.1 Setting and Premise

The game takes place in a single, continuous level set deep within the Amazon rainforest. The time is night, and a violent tropical storm has descended on the jungle, reducing visibility and amplifying the ambient tension. Ancient stone ruins — crumbling temples, overgrown archways, and moss-covered statues — are scattered along the path, serving as both cover and atmospheric landmarks.

A group of fifty indigenous villagers has been trapped in the jungle, unable to evacuate due to the storm. Unknown to them, a hunting party of extraterrestrial predators has arrived in the region, drawn by the conflict and the opportunity to hunt. The player's soldier has been inserted into the area with a single directive: neutralize the alien threat and ensure the survival of the villagers.

### 4.2 Characters

**The Soldier (Player Character):** A modern spec-ops operative in full tactical gear — helmet, body armor, and night-vision equipment. The soldier is silent (no voice lines in MVP) and is represented in first-person view.

**The Regular Predators (×10):** Alien warriors modeled closely after the classic cinematic Predator design. Each features long dreadlock-style appendages, a bio-mask with targeting sensors, mandibles, wrist blades, and a bio-mechanical body suit. They patrol the jungle aggressively and will attack any target they detect — soldier or villager.

**The Boss Predator (×1):** A larger, more imposing version of the regular predator. The Boss spawns at the ancient ruins at the end of the linear path after all ten regular predators are defeated. It has substantially higher HP and represents the climax of the level.

**The Villagers (×50):** Environmental NPC characters representing indigenous jungle inhabitants. They do not fight and cannot be interacted with directly. Their survival is a passive timer and pressure mechanic.

---

## 5. Gameplay Mechanics

### 5.1 Player Movement and Controls

The player navigates the jungle in first-person perspective with full 360-degree freedom of movement. The Pointer Lock API is used to capture mouse input for seamless camera control, ensuring the cursor does not leave the game window during play. The following table defines the complete control scheme:

| Action | Input |
| :--- | :--- |
| Move Forward | W |
| Move Backward | S |
| Strafe Left | A |
| Strafe Right | D |
| Run / Sprint | Left Shift (hold) |
| Jump | Spacebar |
| Look / Aim | Mouse Movement |
| Fire Gun / Swing Axe | Left Mouse Button |
| Throw Axe | Right Mouse Button (when Axe equipped) |
| Switch Weapon | Q or Mouse Scroll Wheel |
| Pause / Menu | Escape |

### 5.2 Weapon System

The soldier carries two weapons and can switch between them at any time using the Q key or the mouse scroll wheel. The active weapon is displayed in the lower-right corner of the HUD.

**Primary Weapon — Assault Rifle (Gun):**
The gun is a semi-automatic firearm with a limited magazine. Ammunition is finite and does not replenish from pickups in the environment. Instead, the game implements an automatic ammo replenishment mechanic: every five minutes of real-time play, the soldier's ammo is fully restored. A countdown timer on the HUD shows the time remaining until the next replenishment. This creates a rhythm of careful resource management alternating with periods of full firepower.

**Secondary Weapon — Combat Axe:**
The axe can be used in two modes. In melee mode (Left Mouse Button), the soldier swings the axe in a short-range arc, dealing high damage to any predator within reach. In throw mode (Right Mouse Button), the soldier hurls the axe forward in a physics-driven arc. The thrown axe travels through the air, affected by gravity, and deals damage upon impact with an enemy. After being thrown, the axe must be retrieved from where it landed, or the player can switch back to the gun. This creates a tactical trade-off: throwing the axe is powerful but leaves the player temporarily without their melee option.

### 5.3 Enemy Behavior — Predator AI

The Predator AI is designed to be straightforward and aggressive, prioritizing clarity of threat over complex stealth mechanics. Each predator operates on a simple Finite State Machine (FSM) with the following states:

| State | Trigger Condition | Behavior |
| :--- | :--- | :--- |
| **Patrol** | Default state on spawn | Moves between predefined waypoints along the level path. |
| **Alert** | Player or villager enters detection radius | Stops, turns toward the target, plays an alert animation. |
| **Chase** | Continuous line-of-sight to target | Moves directly toward the target at increased speed. |
| **Attack** | Within melee range of target | Swings wrist blades, dealing damage to the player or instantly killing a villager. |
| **Dead** | HP reaches 0 | Plays death animation, mesh is removed, score is updated. |

Detection is based on a combination of distance (a radius sphere) and line-of-sight (a raycast from the predator's head toward the target). Predators will not see through dense jungle foliage or solid ruins walls, creating natural opportunities for the player to use cover.

### 5.4 NPC Villager Mechanics

The fifty villagers are distributed across the level in small clusters of three to five, positioned near the ancient ruins and along the jungle path. They do not move or interact with the player. Their sole mechanical function is to serve as targets for the predators and as the player's secondary failure condition.

When a predator enters attack range of a villager, the villager is instantly killed. A notification appears on the HUD ("Villager Lost — X remaining"), and the villager counter decrements. The predator then resumes patrol or continues toward the player. If the villager count reaches zero, the game immediately transitions to the Loss state.

The distribution of villagers across the level means that predators patrolling different sections of the map will threaten different villager clusters simultaneously, forcing the player to prioritize threats and move efficiently through the level rather than camping in one location.

### 5.5 Boss Predator Encounter

The Boss Predator spawns at the ancient temple ruins at the far end of the linear path, triggered by the death of the tenth regular predator. A text notification appears on screen: *"The Hunt Leader has arrived."* The boss is visually distinguished from regular predators by its larger scale and a distinct color treatment (e.g., darker bio-mask, more elaborate armor detailing).

The Boss Predator uses the same FSM as regular predators but with the following enhanced attributes:

| Attribute | Regular Predator | Boss Predator |
| :--- | :--- | :--- |
| Health Points (HP) | 100 HP | 500 HP |
| Movement Speed | Standard | 15% faster |
| Attack Damage | 25 HP per hit | 40 HP per hit |
| Detection Radius | 20 units | 30 units |
| Score Value | 100 points | 500 points |

### 5.6 Win and Loss Conditions

The game session has a single win condition and three loss conditions. All conditions are evaluated every frame within the main game loop.

**Win Condition:** All ten regular predators and the Boss Predator are defeated while at least one villager remains alive and the 20-minute timer has not expired.

**Loss Condition 1 — Soldier Death:** The player's HP reaches zero. This is the standard FPS failure state.

**Loss Condition 2 — Villager Extinction:** All fifty villagers are killed by the predators. This loss condition creates a secondary layer of urgency beyond the player's own survival.

**Loss Condition 3 — Time Expiry:** The 20-minute session timer reaches zero before all objectives are completed.

---

## 6. Level Design

### 6.1 Layout and Structure

The level follows a linear corridor design, meaning the player has a clear start point and a clear end point (the boss arena at the ancient temple). The jungle dressing creates the illusion of a vast, open environment, but invisible collision walls and dense foliage prevent the player from straying off the intended path. This design choice simplifies the MVP scope significantly while still delivering a rich, immersive experience.

The level is divided into three distinct zones:

| Zone | Name | Description | Predators | Villager Clusters |
| :--- | :--- | :--- | :--- | :--- |
| Zone 1 | The Jungle Entrance | Dense canopy, narrow path, first predator encounters. | 3 | 4 clusters (×15 villagers) |
| Zone 2 | The Ruined Outpost | Partially collapsed stone structures, wider combat area. | 4 | 4 clusters (×20 villagers) |
| Zone 3 | The Temple Arena | Open stone courtyard, the boss encounter area. | 3 + Boss | 3 clusters (×15 villagers) |

### 6.2 Atmosphere and Visual Style

The visual target is stylized realism, comparable to the *Far Cry* series. This means high-quality PBR materials on all surfaces, dense particle-based rain effects, and dynamic shadows cast by the directional moonlight breaking through the storm clouds. The following atmospheric elements define the level's look and feel:

**Lighting:** The primary light source is a low-intensity directional light simulating diffused moonlight through storm clouds. Secondary light sources include the muzzle flash of the player's gun, the glowing eyes of the predators, and flickering torches near the ancient ruins. Ambient light is kept very low to create genuine darkness and tension.

**Fog:** Babylon.js exponential fog (`FogMode.EXP2`) is applied at a density that limits visibility to approximately thirty to forty meters. This serves both an atmospheric purpose (the storm) and a performance purpose (reducing the number of objects rendered at any given time).

**Rain and Storm:** A particle system generates falling rain across the entire level. A looping ambient audio track (post-MVP) will include thunder, heavy rain, and jungle sounds.

**Ancient Ruins:** Stone structures with moss, vines, and water-stained surfaces. These serve as the primary cover elements in combat and as the visual anchor points that break up the jungle monotony.

---

## 7. User Interface (HUD)

For the MVP, all interactions are text-based. There are no voiced lines, cutscenes, or interactive dialogue trees. The HUD is designed to be minimal and non-intrusive, displaying only critical gameplay information.

| HUD Element | Position | Description |
| :--- | :--- | :--- |
| Health Bar | Bottom-left | Visual bar + numeric value (e.g., 75/100 HP). |
| Ammo Counter | Bottom-right | Current ammo / max ammo (e.g., 18/30). |
| Ammo Replenish Timer | Below Ammo Counter | Countdown to next auto-replenishment (e.g., "Ammo Reload in 3:42"). |
| Villager Counter | Top-right | "Villagers: 38/50" in red text, flashes when a villager dies. |
| Session Timer | Top-center | "20:00" counting down, turns red below 5 minutes. |
| Active Weapon Indicator | Bottom-right (above ammo) | Icon or text label showing "GUN" or "AXE". |
| Crosshair / Reticle | Center screen | Simple dot or crosshair. |
| Objective Notifications | Top-left (timed) | Text notifications for key events (e.g., "Predator Eliminated — 7 remaining"). |
| Score | Top-left (persistent) | Running score total. |

---

## 8. Scoring System

The game tracks a score throughout the session, providing a secondary metric for player performance beyond the binary win/loss outcome.

| Event | Score Value |
| :--- | :--- |
| Regular Predator Killed | +100 points |
| Boss Predator Killed | +500 points |
| Villager Saved (alive at game end) | +10 points per villager |
| Player Died (respawn penalty, if applicable) | −50 points |
| Time Bonus (seconds remaining × 5) | Variable |

---

## 9. Out of Scope for MVP

The following features are explicitly excluded from the MVP to maintain scope and delivery timeline. They represent the natural roadmap for subsequent releases.

**Audio:** Voice lines for the soldier and villagers, spatial 3D audio for enemy footsteps, and a dynamic music score are all post-MVP. The engine supports these natively and they can be layered in without architectural changes.

**Multiple Levels:** The PRD defines a single level. A multi-level structure with increasing difficulty is a natural v2 feature.

**Advanced AI Behaviors:** Predator cloaking (a signature ability from the films), coordinated flanking tactics, and ranged shoulder cannon attacks are excluded from MVP. The current AI is intentionally straightforward.

**Mobile Support:** The game is designed for desktop browsers. Mobile/touch controls are not in scope for MVP.

**Leaderboard / Persistence:** No server-side score persistence or leaderboard is included in the MVP. All state is session-local.

**Multiplayer:** Single-player only.

---

## 10. Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| Performance degradation with 50+ active NPCs | Medium | High | Use object pooling for villagers; only update AI for predators within a certain radius of the player. |
| GLTF/GLB model assets not available for Predator character | High | High | Use procedurally generated or low-poly placeholder meshes for MVP; replace with high-quality assets in v1.1. |
| Pointer Lock API not supported in all browsers | Low | Medium | Provide a fallback control scheme; display a browser compatibility warning. |
| Thrown axe physics causing performance spikes | Low | Medium | Limit the axe to a single physics object; reuse the same mesh on throw. |
| Fog density making the game too dark to play | Medium | Medium | Expose a simple brightness/fog density slider in the pause menu. |

---

## References

[1] Utsubo, "Three.js vs Babylon.js vs PlayCanvas: Which 3D Library Should You Choose in 2026?", https://www.utsubo.com/blog/threejs-vs-babylonjs-vs-playcanvas-comparison

[2] Babylon.js Documentation, ".glTF File Loader Plugin", https://doc.babylonjs.com/features/featuresDeepDive/importers/glTF

[3] Babylon.js Forum, "First Person Shooter (FPS) gaming engine (alpha version demo)", https://forum.babylonjs.com/t/first-person-shooter-fps-gaming-engine-alpha-version-demo/52564

[4] Babylon.js Blog, "Part 3 - Babylon.js 9.0: OpenPBR and additional engine updates", https://blogs.windows.com/windowsdeveloper/2026/04/02/part-3-babylon-js-9-0-openpbr-and-additional-engine-updates/
