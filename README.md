# Tempo — Live AI Move Evaluator

Share your screen and get real-time chess-style move ratings (`!!`, `!`, `★`, `?!`, `?`, `??`) displayed in a floating overlay with a dynamic advantage bar and punchy commentary.

## Features

- **Live Screen Share + Floating Overlay** — Capture any window, game, or browser tab with a repositionable chess-rating overlay (`TL`, `TR`, `BL`, `BR`).
- **Auto-Eval & Frame-Change Detection** — Automatically evaluates screen changes every `5s`, `8s`, or `15s` while skipping static frames.
- **Pop-out & Fullscreen Modes** — Use Document Picture-in-Picture (Chrome/Edge) to float the rating card above other windows, or go fullscreen for OBS capture.
- **Screenshot Upload & Paste** — Drop, upload, or paste (`Ctrl+V` / `⌘+V`) any screenshot anytime.
- **Installable App (PWA)** — Install Tempo as a standalone desktop or mobile app with offline app-shell caching.
- **Local Move Ledger** — Stores scored moves and advantage shifts in `localStorage`.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your Gemini API key:
   ```env
   GEMINI_API_KEY="YOUR_KEY"
   ```
3. Run in development:
   ```bash
   npm run dev
   ```
4. Build and run in production:
   ```bash
   npm run build
   npm start
   ```

The server listens on `http://localhost:3000` (or `PORT`). Node.js `>= 22` is recommended for running `server.ts` directly.

## Build Windows (`.exe`) & Android (`.apk`)

This repository includes isolated native wrappers and a cloud workflow so you do not need Android Studio or Windows installed locally:

- **Windows (`.exe`)** — `desktop/` (Electron + `electron-builder`, builds both installer and portable `.exe` with native desktop screen-capture support).
- **Android (`.apk`)** — `android-app/` (Capacitor Android project, builds `app-debug.apk`).

To generate both downloadable files:
1. Push this repository to GitHub.
2. Open the **Actions** tab → select **Build Windows EXE & Android APK** → click **Run workflow** (optionally pass your custom published HTTPS URL in `app_url`).
3. When both jobs finish, download `Tempo-Windows-EXE` (`.exe`) and `Tempo-Android-APK` (`.apk`) from the workflow **Artifacts** section.
