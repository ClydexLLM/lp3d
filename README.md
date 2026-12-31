# LP3D

A small first-person multiplayer forest built with Three.js and a Node WebSocket server. One shared world, anonymous names, low-poly trees/rocks/terrain, and procedural textured surfaces.

## Play

Open `https://lp3d.clydex.qd.je`, enter a name, and select **Enter forest**. Click the game view to capture the mouse.

- **W/A/S/D** — walk
- **Mouse** — look around
- **Esc** — release the mouse; click the view to resume
- Other players appear as named low-poly avatars.

## Run locally

```cmd
cd server
npm install
node server.mjs
node static.mjs
```

Open `http://127.0.0.1:8080/?server=ws://127.0.0.1:25566` in a browser. The static server is for development only; production static files use GitHub Pages.

For the public tunnel, run `start-lp3d.cmd` from the project root. It starts the game server on port `25566` if needed and keeps the Serveo forwarding `lp3d:80:127.0.0.1:25566` reconnecting. The client reads `server-config.json`; a `?server=ws://host:port` query overrides it for local development.

## Layout

- `game.js` — first-person controls, procedural forest/textures, avatars, and client networking
- `server/server.mjs` — player registry and authoritative position relay
- `server/static.mjs` — local no-cache static server
- `start-lp3d.cmd` — Windows server/tunnel launcher
- `vendor/three.module.js` — bundled Three.js r160 runtime

The repository is deployed to GitHub Pages with `CNAME` set to `lp3d.clydex.qd.je`. DNS must point `lp3d` to `ClydexLLM.github.io`; GitHub issues the subdomain certificate after DNS/Pages validation.
