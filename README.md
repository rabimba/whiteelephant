# 🎁 White Elephant Gift Exchange (Mobile PWA)

A festive, zero-setup Progressive Web App designed for **iPhone (iOS Safari)** and Android phones to run a White Elephant gift exchange — deployed right on **GitHub Pages** with **no backend server or accounts required**.

## Features

- **Any Number of Players**: Built for ~8 friends, works smoothly for 2 to 50+.
- **Automatic Rule Enforcement**:
  - Random number draw (`1..N`) for playing order
  - Player #1 opens first; following players open or steal
  - Victim immediately takes the next turn when stolen from
  - No immediate steal-back of the gift just taken from you
  - Max **2 steals per gift** (freezes automatically with 🧊 badge; configurable)
  - A gift can never be stolen by the same person twice
  - Optional Player #1 **Final Bonus Swap** toggle (default OFF)
- **Partner Rule Without Spoilers ❤️**:
  - Pair any number of couples + solo players in the lobby
  - Players secretly register the sticker tag (`#1…#N`) on the gift they brought
  - **Blind Mystery Pick** directs the active player to an eligible wrapped gift (`"Go grab Gift #4!"`) without revealing who brought what
  - **Bipartite matching deadlock prevention** guarantees the last players are never stuck with only their own or their partner's gift
  - Blocks stealing directly from your partner (and optionally blocks holding the gift your partner brought)
  - Big **"Reveal Who Brought What!"** button after the game ends!
- **Built for iPhones (iOS Safari / PWA)**:
  - Zero-setup WebRTC multiplayer (PeerJS) with QR code join from the iPhone Camera app
  - Auto-reconnect + state re-sync on `visibilitychange` (returning from Camera/Messages/lock screen)
  - Screen Wake Lock on the host phone (iOS 16.4+)
  - Safe-area inset support, `100dvh` layout, `16px` inputs (no auto-zoom)
  - Lightweight client-side photo compression for opened gifts
  - Web Audio chimes (works on iOS where vibration isn't supported)
  - Built-in **One-Device Pass-and-Play** offline mode + **Host Tap-on-Behalf** fallback if a guest's phone dies
- **Exact Event-Sourced Undo**: Host can undo mistakes cleanly, even unfreezing a gift.

## Local Development & Tests

```bash
npm install
npm test       # Runs Vitest game engine suite
npm run dev    # Start local dev server (accessible on LAN from your iPhone)
npm run build  # Type-check + build production PWA to dist/
```

## Deploying to GitHub Pages

1. Push this repo to GitHub on branch `main`.
2. In your repository on GitHub, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. The included [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) automatically runs tests, sets the correct repository subpath (`VITE_BASE_PATH`), builds the PWA, and deploys it!

## Party Hosting Tips (iOS)

- Put everyone on the same **Wi-Fi** if possible (WebRTC uses public STUN without a TURN server, so same Wi-Fi is most reliable; strict cellular networks may require switching to Wi-Fi or using the built-in host fallback).
- When testing locally with `npm run dev`, open the app using your laptop's **LAN IP** (not `localhost:5173`) so QR codes work on iPhones.
- Stick numbers `#1, #2, #3…` on the wrapped gifts as guests arrive.
- Host taps **Create Party Room** and shows the QR code — guests scan it with the **iPhone Camera app**!
- Keep the host phone's tab open (Wake Lock helps keep the screen on). If someone's phone locks or dies, the host can open **Host Controls → Play Turn for [Name]** to keep the party moving.
- You can also tap **Share → Add to Home Screen** on iOS Safari for full-screen app mode.
