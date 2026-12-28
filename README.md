# Yerevan Transit

City bus driving simulator on the real map of central Yerevan (Three.js, plain ES modules, no build step).

## Run locally

1. From the project root start a static server: `python3 -m http.server 8000`
2. Open http://localhost:8000/index.html in Chrome, Edge or Safari (WebGL 2 required).

Three.js 0.187.0 is loaded from cdn.jsdelivr.net through the import map in `index.html`, so the page needs internet access. `npm install` is only needed to run modules under Node (same pinned version). `src/vendor/Sky.js` is the r188 Sky shader the sky and cloud patches expect.

## Menu

Pick a route, time of day, traffic and graphics quality, then:

- Start: drive the route yourself
- Demo drive: the autopilot drives the selected route (press K or any drive key to take over)
- Explore: free camera over the city

## Driving

| Key | Action |
| --- | --- |
| W / Up | Throttle (pulls into D from N) |
| S / Down | Brake |
| A D / Left Right | Steer |
| Shift + W/S | Fine throttle / brake |
| Space | Parking brake |
| R, N, D | Gear R, N, D (D when stopped, Shift+D while rolling) |
| O | Doors |
| H | Horn |
| Q / E | Left / right indicator |
| F | Hazard lights |
| L | Headlights |
| J | Air conditioning on/off |
| U | Open / close windows |
| 1 / 2 / 3 | Answer a passenger asking at a stop (Yes / No or route number) |
| C | Camera: cab (first person), chase, top, rear |
| Mouse drag (cab) | Look around: down at the wheel, back along the aisle; click to lock the pointer |
| Mouse drag / wheel (chase) | Orbit / zoom the chase camera |
| V | Reset look |
| K | Autopilot on/off |
| Esc or the pause button | Pause (Continue / End trip) |

The bus starts with the parking brake on; W or D releases it. Stop inside the stop zone at the kerb, open the doors, wait for boarding, close the doors and pull out.

R selects reverse from standstill (about 8 km/h, beeper and reverse lights); the rear camera with red/yellow/green distance lines switches on by itself. The suspension follows the road surface, so potholes and rough asphalt shake the bus; hitting them fast costs comfort. The cabin heats up on summer afternoons: turn on the AC (J) or open the windows (U), otherwise passengers complain. Passengers comment on your driving, ask for stops and thank you when they leave; people at a stop sometimes ask where the bus goes and wait for your answer.

Fines: red light, STOP sign, failing to give way or to yield to pedestrians, driving with doors open, skipping a stop, leaving the route, collisions (only when the bus moves into a car, a pedestrian or an obstacle at more than about 1 m/s; a stopped bus or a car driving into the bus is not fined) and speeding (more than 5 km/h over the limit for 3 s; after a lower limit sign there are 5 s to slow down). Each fine toast names the reason. Comfort drops with harsh braking, sharp turns, potholes, a hot or cold cabin and collisions, and slowly recovers while you drive smoothly.

## Graphics

Quality sets the render pixel ratio cap (low 1, medium 1.25, high 1.5; never the full retina ratio) plus traffic, crowd and shadow detail. Dynamic resolution lowers the internal resolution when frames take longer than 18 ms and raises it again when they are fast; `__game.stats()` reports `pixelRatio` and `dynScale`.

## Explore

WASD move, Q/E height, Shift sprint, drag to look, C cruise, X 40/60 km/h, Esc or the Menu button back to the menu.

## Debug

M motion blur, B bloom, G grade, [ ] time of day, P stats overlay.

Test hooks in the console: `window.__game.start({ routeId, hour, traffic, quality, autopilot })`, `state()`, `stats()`, `setAutopilot(on)`, `teleportToStop(index)`, `setInput(controls | null)`, `pause()`, `resume()`, `menu()`, `explore(config)`, `camera(view, yaw, pitch)`, `people()`, `simulate(seconds, step, each)` (runs the drive simulation without rendering, for QA); look-dev hooks stay on `window.__yerevan`.

## Credits

Map data © OpenStreetMap contributors (ODbL). Terrain: AWS Terrain Tiles (Mapzen, SRTM). People and seated drivers: Microsoft Rocketbox Avatar Library (MIT, `assets/people/LICENSE-Rocketbox.txt`). Asphalt textures: Poly Haven "Asphalt 01" (CC0). Full list in `assets/CREDITS.md`.

## Career (v3)

The menu is now a career hub: Drive, Garage, Missions, Achievements, Settings and Credits tabs, with the level, XP bar and balance always in the top right corner (arrow keys move between tabs, Enter on a route starts it).

- Loop: pick an owned vehicle, a route and a shift (short is about 6 stops, half, full), drive, earn, buy and customise vehicles, unlock routes, repeat. You start with the minibus and 10 000 AMD on 4 short central routes.
- Pay: 150 AMD fare per boarding, distance pay per km, pay per stop served and a bonus per perfect stop (aligned at the kerb, smooth approach, doors opened quickly), a quality multiplier for comfort, punctuality and a clean trip, a completion bonus by shift, weather (rain, snow, fog) and night bonuses, +25% for trunk routes in the articulated bus and a one-off discovery bonus. Fuel or electricity and wear are charged per km and shown on the reward screen. The autopilot keeps 30% of the pay for the part it drove.
- Levels 1-30 (fast early curve); each level pays money, every second level gives a livery or decoration, and vehicles and routes unlock by level: midibus L3, 12 m bus L6, trolleybus L7 (trolleybus routes need it), articulated bus L9; all routes are open by L12.
- Three daily missions refresh at local midnight, plus one weekly mission; 22 achievements.
- Fairness: the first offence of each kind on a route is a warning with the rule and a tip, not a fine; three clean minutes forgive the last small fine; fines on one trip are capped at half of the pay after costs, so a trip never ends at a loss; no fine for pedestrians who step out at the last moment or when the bus is standing still at a give-way line; snow and fog slow the timetable so you are not late because of the weather. In cold weather J is the heating.
- Save: `localStorage` key `yerevan-transit-career` (versioned, migrated; a broken save is kept as `yerevan-transit-career.corrupt` and a new profile starts). Settings has a reset button with confirmation.

Test hooks: `window.__game.career.get()`, `reset()`, `grant({ money, xp })`, `setDay(n)` (shift the mission day), `unlockAll()`, `on(name, fn)` / `emit(name, data)` for events `fare`, `stopDone`, `levelup`, `unlock`, `mission`, `achievement`, `warning`, `fine`, `forgive`, `tip`, `purchase`, `change`; `__game.start({ routeId, vehicleId, livery, interior, decorations, shift, weather, timeOfDay, autopilot })`.

## Fleet (v3)

Five vehicles with their own model, cab, interior and physics (`src/game/fleetspec.js` is the single list: `FLEET`, `getSpec(id)`): minibus (6.7 m, 18 seats + 6 standing, sliding door), midibus (9.35 m), 12 m city bus, trolleybus (12 m, electric) and articulated bus (18.3 m, two bodies on a turntable with bellows, 3 axles, 4 doors). Cabin capacity is seats + standing.

- Trolleybus: instant electric torque, regenerative braking when you lift off, quiet motor whine. It only runs on the 7 routes with overhead wires (`src/wires.js`); the poles follow the contact wires and dewire when the bus strays too far from them (power drops to a crawl); stop back under the wires and the poles are raised again in about 3 s.
- Articulated bus: the rear body follows the hitch (correct swept path, cuts corners on tight turns), its box collides with buildings and blocks traffic too, anti-jackknife limits the articulation; cameras frame the whole length.
- I: windscreen wipers on/off (`bus.setWipers(on)`, `bus.state.wipers`).
- Garage: the menu Garage tab shows the selected vehicle on a depot turntable (`createShowroom(world, renderer)` in `src/game/showroom.js`: `show(vehicleId, { livery, interior, decorations })`, `setTurntable(on)`, `enter()`, `exit()`, `dispose()`). 7 liveries, 3 interiors and 4 decorations (charm, prayer beads on the mirror, small Armenian flag, curtains) per vehicle.
- Sound: per-vehicle engine profiles (small and mid diesel, city diesel, low-floor diesel, electric), pneumatic or sliding doors, kneeling, validator beep; `world.audio.sfx(name)` for short UI and reward sounds (`coin`, `cash_tick`, `cash_total`, `levelup`, `unlock`, `perfect_stop`, `mission_done`, `achievement`, `purchase`, `warning`, `ui_click`, `ui_hover`, `door_open`, `door_close`, `kneel`, `ticket_beep`).

Test hooks: `__game.start({ routeId, vehicleId: 'minibus' | 'midibus' | 'bus12' | 'trolleybus' | 'artic18', livery, interior, decorations })`; `__game.people().bus.spec` (vehicle data), `.state` (`articulation`, `trailerX/Z/Heading`, `wirePower`, `dewired`, `regen`, `wipers`), `.setLook({ livery, interior, decorations })`; `world.wires.stats()`.
