# Webblox

Roblox's official `WebClientApp` (Emscripten/wasm) in a cross-origin-isolated page.

    npm run vendor      # fetch engine + content into vendor/webclient/<version>/ (add -- --core-only to skip content)
    npm start           # http://localhost:8080  (COOP/COEP set)

Open `/player.html?placeId=<id>` as a top-level tab.

## Status
- [x] vendor script (version, pinned flags, core files, metadata-driven content with size checks)
- [x] COOP/COEP server, engine served same-origin from `/engine/`
- [x] host page with required DOM ids, `__wasmLoaderContext`
- [x] launcher (paste link / place ID; search UI)
- [ ] service worker -> page -> Wisp/epoxy fetch bridge (+ cookie jar, CORP/ACAO headers on synthetic responses)
- [ ] join rewrites (gamejoin, gameFqdn, rbx-user-agent, join-game-instance)
- [ ] Scramjet sign-in + .ROBLOSECURITY from IndexedDB, launch-URI plugin, friend join
