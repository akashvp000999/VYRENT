# VYRENT

**Version 2.0.0 (Build 2)** — Private, on-device personal vault for **People**, **Notes**, **Graphs & Charts**, **Quick Memo** drawings, **Want to Buy** items, and **Websites**. Everything stays locally on your device.

## Download & Install (Free)

- **Android APK (GitHub Releases)**: Open the **Releases** section on this repository and download **`vyrent-v*.apk`** directly to your phone.
- **Web Bundle (GitHub Releases)**: Download **`vyrent-v*-web.zip`** from the same release page.
- **Browser Install**: Open the hosted VYRENT web app in Chrome, Edge, or Safari and select **Install app** / **Add to Home Screen**.
- **Source Code**: Click **Code → Download ZIP** on GitHub or clone the repository.

## Features

- **People**: Contacts with custom fields, categories, DP images, person-only files (PDF, audio, images, docs), relationships map, direct Call / WhatsApp / Instagram actions, Recycle Bin with full-detail previews, and **vCard (`.vcf`) Import/Export**.
- **Notes, Graphs & Quick Memo**: Rich notes, merged **Graphs & Charts** templates (bar, line, area, pie, donut, scatter, radar, mind map, flowchart, and more) with **pinch-to-zoom**, and full-screen **Quick Memo** drawing with autosave.
- **Want to Buy & Website**: Save links from Amazon, Flipkart, Meesho, Myntra, and any website with automatic first-image detection and 1-tap manual image uploads.
- **Security**: Salted PBKDF2 **4- or 6-digit PIN lock**, auto-lock timer, failed-attempt cooldown, and **WebAuthn biometric unlock** (over HTTPS in a standalone browser tab).
- **Full Backup & Restore**: Export and import everything—including profile, people, images, PDFs, files, links, notes, and multi-page drawings—as a single JSON file.

## Run Locally

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
npm start
```

## Publishing a New Release Asset on GitHub

1. Push your changes to GitHub.
2. Create and push a version tag (for example `v2.0.0`):
   ```bash
   git tag v2.0.0
   git push origin v2.0.0
   ```
   Or go to **Actions → Build & Publish Release Asset → Run workflow** and enter `v2.0.0`.
3. GitHub Actions automatically type-checks, tests, builds, and attaches `vyrent-v2.0.0-web.zip` to the **Releases** page so anyone can download it for free.
