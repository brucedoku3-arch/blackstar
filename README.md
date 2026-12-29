# BLACKSTAR: THE LONG WAY HOME

An original Ghanaian 3D open-world action adventure built with React, Three.js and Rapier physics.

## The campaign

- Six acts and 30 story missions.
- Bruce is the lead character. Slimboy, Agovi and Kweku Storm remain selectable crew members.
- The story moves through Accra, Tema, Koforidua, Kumasi, Cape Coast, Takoradi and Tamale.
- Driving, regional highway routes, timed checkpoint runs, evidence recovery, wanted levels, police response, NPC conversations, crew support and territory control.
- Reputation ranks increase the player's health capacity as the campaign develops.
- Seven repeatable-looking district war sites, with two escalating gang waves and a district captain before a territory can be reclaimed.
- Regional street races, purchasable businesses with upgrades and passive income, and seven vehicle garages with persistent tuning and repairs.

## Controls

| Action | Control |
| --- | --- |
| Move | W A S D |
| Sprint | Space |
| Jump | Left Shift |
| Crouch | C |
| Enter / exit vehicle | F |
| Aim | Right mouse button |
| Fire | Left mouse button |
| Switch character | F1 Bruce · F2 Slimboy · F3 Agovi · F4 Kweku |
| Character special | B |
| Interact / talk / recover | Tab |
| World map | M |
| Fighting style | U |
| Weapon wheel | Hold Q |
| Quick-cycle weapon | E |
| Start / cancel a taxi fare (while driving a taxi) | T |
| Start / cancel a cargo delivery (while driving the cargo truck) | O |
| Buy a marked business / inspect an owned business | P |
| Enter / cancel a regional street race | I |
| Upgrade / repair the current vehicle at a blue garage marker | G |
| Start a two-wave district turf war at a red marker / heavy melee elsewhere | K |

Regional city traffic and police arrivals now use each town's perimeter-road circuit, not Accra's ring roads.
| Pause | Escape |

The in-game HUD and menu show additional vehicle, combat and interaction controls.

## Campaign saves

Campaign progress is saved after mission completion, at the crew hideout, when pausing and when the game closes normally. Saves retain unlocked mission, cash, respect, controlled territories, selected crew member and weapon loadout.

Browser saves stay in that browser profile. The Windows desktop edition stores its game profile locally through Electron. Owned businesses and business-day payout progress are saved with the campaign.

## Run from source

Requirements: Bun and a graphics driver with WebGL support.

```bash
bun install --frozen-lockfile
bun run dev
```

Validation:

```bash
bun run lint
bun run test:progression
bun run build
```

## Windows PC release

The **Blackstar Windows PC build** workflow creates both:
- A Windows installer with Start Menu and Desktop shortcuts.
- A portable Windows executable.

Open the repository's **Actions** tab, select the latest successful **Blackstar Windows PC build** run, and download the `BLACKSTAR-Windows-PC` artifact. Extract the ZIP and run the installer or portable executable.

The installer is built for 64-bit Windows. The game automatically selects a reduced graphics path on detected low-end hardware.
