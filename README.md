# Postcard Royale

A 20-player top-down 3D battle royale for phone and PC browsers. Empty slots are filled by bots.

## Run it
1. Install Node.js 18 or newer.
2. In this folder: `npm install` then `npm start`.
3. On this computer open http://localhost:3000. Phones and other PCs on the same Wi-Fi open `http://<this computer's IP>:3000`.

Press PLAY ONLINE. The bus leaves 15 seconds after the first player joins the room.
Friends who type the same room code join the same match; a link like `/?room=mates` fills it in.

## Put it on the internet
Push this folder to GitHub, then create a Node web service on a host that supports WebSockets
(Render, Railway or Fly.io, for example). Build command `npm install`, start command `npm start`.
The server reads the `PORT` environment variable. Run a single instance: rooms live in memory.

## Play without a server
`dist/practice.html` is the whole game against 19 bots. `npm run build` regenerates it.

## Controls
| | Phone | PC |
|---|---|---|
| Move / steer parachute | Left thumb | WASD or arrows |
| Aim | Right thumb, or drag from FIRE | Mouse |
| Shoot | Hold FIRE | Click |
| Jump from bus | JUMP | Space |
| Heal (+50) | HEAL | H |
| Swap gun | SWAP | Q |
| Fruit power | POWER | F |
| Grappling hook | Tap a building or tree, or HOOK | Point at it and right-click, E or Shift |

## Full screen on phones
The game asks for full screen when a match starts, and the ⛶ button asks again.
iPhone Safari does not allow this for web pages: host the server, then use Share > Add to Home Screen and open it from the icon.

## Rules
- Stand within range of loot for 2 seconds to collect it.
- You carry two guns. A better gun replaces your weakest. Ground guns have unlimited ammo, with reloads.
- Up to 5 medkits. Shield cells add 50 shield, up to 100.
- Weapon airdrops give a rocket launcher or minigun, 5 medkits, full health and full shield.
- Fruit airdrops give one power for the rest of the match (one per player, dropped on knockout):
  Bulwark Berry (4 s barrier), Ember Mango (exploding fireball and burn), Stretch Lychee (long punch with knockback).
- The storm runs in five rounds of safe time then storm time. The dashed white circle on the map shows where it will close next, and the last round closes completely.
- The grappling hook grabs any building, tower, wall, rock or tree within 48 units, flies over whatever is between, and recharges in 3 seconds.
- Ground guns: pistol, uzi, shotgun (short range), fart gun (lingering gas cloud that hurts and slows), AK-47, sniper, SCAR.
- Airdrop guns: rocket launcher (8 rockets) and minigun (400 rounds, slows you while firing).

## Where to change things
- `shared/sim.js`: guns, map, bots, storm, pickup time
- `client/main.js`: graphics, controls, sound
- `server.js`: rooms and lobby
