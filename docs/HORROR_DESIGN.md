# Horror design: the haunting (iteration 7)

Code: `src/game/Haunting.ts` (director, fear, events), `src/game/HauntArt.ts` (procedural figures and decals), new sounds in `src/audio/AudioManager.ts`.

## Idea
Orrin is the physical threat. The house itself is haunted by Ida, his dead daughter (the "seventh voice"). She never hurts the player; she makes every room feel unsafe and keeps the tension up between Orrin's patrols.

## Director
- One scare at a time. First after ~40 s, then every 22-48 s, faster on later nights and at higher fear.
- Weighted random choice with per-event cooldowns. Nothing fires during a chase, near Orrin (< 9 m), while a note is open, or after an ending.
- Test hook: `?scare=<name>` or `window.__haunt.run('<name>')`.

## Scares (event name: what happens)
- door face (on opening a door): a pale face leans out from behind the far jamb, sometimes low. Gone when you approach or stare; sometimes the door slams afterwards.
- corridor: Ida (or a black silhouette) stands at the end of a corridor; vanishes when you approach, look away, or stare (torch flickers).
- approach: torch fails three times; each time she is closer; the last time she is right in front of you.
- shade_dash: a black shape crosses the corridor ahead.
- peripheral (fear > 0.6): a figure at the edge of vision, gone when you turn.
- whisper_behind: whisper and breath behind your head; turn fast and you catch her for a split second.
- bed_hand: a hand slides out from under the bed and snaps back when you come close.
- writing: words appear on the wall behind you ("ОБЕРНИСЬ", "ТЫ СЕДЬМОЙ"...).
- footprints: wet or bloody footprints appear one by one, walking away from you.
- slam, door_creep, knock (then the knocked door shows the face when opened), steps_above, steps_behind, lights_out, fall, laugh, cry, hum, scream, scratch, tv, radio, clock13, hidden (breathing outside the wardrobe), rocking chair in the nursery (stops when looked at), dripping in bathrooms.

## Fear
0..1. Rises with Orrin's proximity, chase, darkness, hiding and each scare; decays slowly.
Drives a vignette, film grain, red pulse on jolts, heartbeat with a small FOV pulse, hallucinations, and at high fear a subliminal face flash during stings.

## Story details (fixed decals, placed by ray against real walls)
Tally marks of previous tenants (F10, B3), "ЖИЛЕЦ №6 БЫЛ ЗДЕСЬ", child handprints and three crayon drawings in the nursery, "ОН СЛЫШИТ" and a blood smear in F6, family photos with Ida's face scratched out (G2, F1, G6), "НЕ ДЫШИ" in the bathroom, stains, drag marks to the recording room, "ПРОСТИ МЕНЯ ИДА", "ТИШЕ ТИШЕ ТИШЕ".

## Verified headless
Build and typecheck clean, no console errors; wall writing renders correctly; corridor apparition spawns and is visible. Not yet verified on a phone: bed hand and door face (need props, which crash headless Chromium).
