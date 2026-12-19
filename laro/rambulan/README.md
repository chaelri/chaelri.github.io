# Rambulan

Offline island brawl for 2 to 4 players. Everyone shares ONE screen on the Mac (the camera zooms to keep all fighters in frame); each phone is a twin-stick controller.

```
python3 laro/rambulan/server.py
```

**No Python (web build):** open `https://chaelri.github.io/laro/rambulan/` on the iPad (or any device) as the screen. Phones scan its QR and pair over WebRTC (`js/link.js`); the Firebase RTDB path `rambulan_rooms/<room>` only carries the one-time offer/answer and is the fallback relay if the direct channel won't open. Needs internet on the hotspot; during play inputs go device-to-device. `?web=1` forces this mode against the local server.

**iPad as the screen via the Mac server:** open `http://<mac-ip>:8830/tv` (the server prints the exact link).

Or double-click **Laro.command** on the Desktop and pick Rambulan.

Needs the `karera/` folder next to it: three.js, the glTF loader and the critter models are served from there.

## How a match goes

- Loot chests (hold LOOT next to one). Loot pops out with a rarity beam: gray common, blue rare, purple epic, gold legendary. The courtyard chest is always gold.
- Weapons: Kamao (fists), Arnis, Tirador, Ripple, Boga, Paltik, Bazooka. Items: Buko Juice (+40 HP), Kalasag (+50 shield), Bomba (thrown), Rubber Shoes (speed).
- Walk over ammo for a gun you hold, or onto an empty slot. Tap LOOT on top of something to swap it into your hands.
- The storm starts shrinking after 18 s and closes over about 90 s. Last one standing wins the round; first to 3 rounds wins the match.
- Knocked out players become a **multo**: float around and drop a ghost bomb every 5 s.
- **Ults:** blue orbs around the island (and dealing damage) fill your ULT. Yhon Yhon = Belly Flop (leap + slam), Axolotl = Tidal Wave (cone blast + slow), Capybara = Hot Spring (full heal + shield, scald nearby), Hedgehog = Spike Storm (spikes all around).
- **King Yhon** drops into the courtyard 20-30 s into a round. Whoever lands the last hit wears his crown (+25% damage for the round) and he bursts into Bazooka, Paltik, Kalasag, Rubber Shoes, Buko and ult orbs.
- Change critter any time: from the phone's CRITTER button (applies next round if you're mid-fight) or by clicking a player card in the Mac lobby.
- Whatever a knocked-out player carried spills on the ground.

## Phone (sideways)

Left thumb anywhere = move. Right thumb anywhere = aim, and it fires while pushed (with light aim assist). SWAP, USE and LOOT are top right.

Keyboard at the Mac (testing): K adds a keyboard player, WASD move, arrows aim + fire, F loot, G use, R swap, Q ult. Enter starts, Esc lobby, M mute.

## Files

- `js/sim.js`: the match (pure JS). `js/map.js`: island layout + collision. `_selftest.mjs`: `node laro/rambulan/_selftest.mjs 30` plays bot matches and checks them.
- `js/render.js`: three.js island, shared camera. `js/main.js` + `index.html`: lobby, HUD, kill feed. `phone.html`: controller.
- `server.py`: same stdlib relay as Karera, port 8830.
