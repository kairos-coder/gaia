# Battle Olympus — GDD (house build)
Source note: Gemini GDD chat https://gemini.google.com/app/02618dcc92c20e0b (sign-in walled to fetch; incorporated from brief: 12 layers, tiers, bosses, joystick, sprite specs). House rulings override: 12 Olympians stay the Twelve; Hades + Hestia are the house/user templates, final animations generated last.

## Core loop
Pick Hades (gate) or Hestia (hearth) → climb 12 layered terraces of Olympus → each layer gated by one Olympian boss → defeat boss, gate opens, walk through → summit after Zeus.

## 12 layers / 4 tiers
- Tier I Foothills: 1 Hermes, 2 Dionysus, 3 Aphrodite
- Tier II Slopes: 4 Artemis, 5 Apollo, 6 Demeter
- Tier III Clouds: 7 Hephaestus, 8 Ares, 9 Athena
- Tier IV Summit: 10 Hera, 11 Poseidon, 12 Zeus
Sky hue/altitude lightens per layer; minimap dots right edge; terrace stack shows ✓ cleared / current lit / locked above.

## Controls (phone-first)
Left virtual joystick (analog move, facing flips), right 👊 Strike / ✨ Special (2 energy) / 🛡️ Guard (halve hit, +energy). Keyboard arrows + space/E/Q fallback. Boss advances to range and attacks on cooldown; strike range-gated so movement matters.

## Sprite specs
8-frame grids, 4x2 sheet, side profile facing right, same scale/ground line, plain dark background, no text/moon/temple, dark storybook engraving. Real grids live: Aphrodite, Artemis, Apollo, Ares, Athena. Placeholder statues (GRID PENDING): Hermes, Dionysus, Demeter, Hephaestus, Hera, Poseidon, Zeus — swap in as pack grids land. Hades/Hestia user templates last.

## Map (Matthew ruling 2026-12-17)
Full pixel map: 12 concentric layered vertical rings fill the screen (360x640 pixel buffer, nearest-neighbor). Outer ring = Hermes, inner ring = Zeus, summit temple at center. Each ring is a walkable terrace band (joystick roams the ring); cliff wall at each ring's inner edge blocks inward movement except through that ring's gate. Gates spiral by golden angle (137.5° per ring) so the climb winds around the mountain. Current ring lit, cleared dimmed, locked dark. Tier palettes: foothills green, slopes rock brown, clouds blue-grey + snow, summit gold. Gatekeeper chases on its ring; defeat opens gate, walk inward.
