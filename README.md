<div align="center">

# 🎥 ReelFilters

**Real-time AR hand-tracking video filters — runs entirely in your browser.**

[![Built with React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Mediapipe](https://img.shields.io/badge/Mediapipe-HandLandmarker-FF6F00?logo=google&logoColor=white)](https://developers.google.com/mediapipe)

</div>

---

ReelFilters uses Google's MediaPipe `HandLandmarker` to track your hands in real time and builds a dynamic **quadrilateral mask** between your fingers. A suite of GPU-accelerated Canvas filters renders only *inside* that polygon — creating a magical "window" effect with your hands.

Multi-user support is built in: anyone can log in by name and their session history is stored locally.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🤲 **Real-Time Hand Tracking** | MediaPipe HandLandmarker, up to 2 hands at 30+ FPS |
| 🎭 **Dynamic Masking** | Filter applied inside a live polygon formed by index fingers & thumbs |
| 👌 **Pinch-to-Cycle** | Pinch thumb + index finger to skip to the next filter |
| 🎬 **Record & Export** | One-tap WebM recording (VP9/VP8 @ up to 50 Mbps) |
| 👥 **Multi-User Login** | Name-based login with session history stored in localStorage |
| 🌐 **Zero Backend** | Fully client-side — no server, no cloud, no signups |
| 📱 **Cross-Platform** | Desktop & mobile browsers; adapts to any webcam framerate |

---

## 🎨 Filter Roster

> Filters are composited using our custom `CanvasCompositor` pipeline — Sobel edge detection, difference blending, LUT colour mapping, and more.

| Icon | Filter Name |
|------|-------------|
| ⚡ | Glitch Grid (Permanent) |
| ☢️ | Neon Hazard |
| 🩸 | Cyber Blood |
| 🧪 | Toxic Sludge |
| 👻 | Ghost Static |
| 🕶️ | Thermal Vision |
| 💻 | Matrix Rain |
| 🌈 | Rainbow Distortion |
| ✏️ | Charcoal Sketch |
| 🤖 | Neon Face Scan |

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** v18 or later
- **npm** v9 or later
- A browser with webcam access (Chrome/Edge recommended for best performance)

### Installation

```bash
# 1. Clone the repo
git clone <your-repo-url>
cd reel-op

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Open **http://localhost:5173** in your browser and grant camera permissions.

### Build for Production

```bash
npm run build      # type-check + bundle → dist/
npm run preview    # preview the production build locally
```

---

## 👥 Multi-User Login

When you open ReelFilters you'll be greeted by a **login screen** asking for your name.

- **New users** — enter any name and press *Enter ReelFilters*. A user record is created instantly.
- **Returning users** — your name appears as a one-click chip at the bottom. The greeting changes to *"Welcome back!"*.
- **Multiple users** — up to 8 recent profiles are shown as chips. Each user's session count and last-seen time are tracked.
- **Switch user** — click *Switch user* in the top-right of the main view to return to the login screen.

### How the "database" works

All data lives in the browser's `localStorage` under two keys:

| Key | Content |
|-----|---------|
| `reel-op:users` | `UserRecord[]` — array of all known users (name, firstSeen, lastLogin, sessionCount) |
| `reel-op:currentUser` | `string` — name of the currently active user (cleared on logout) |

> **Privacy**: Nothing is sent to any server. You can clear all data at any time by opening DevTools → Application → Local Storage → Delete.

---

## 🗂️ Project Structure

```
reel-op/
├── public/                    # Static assets served as-is
│   ├── favicon.svg
│   └── manifest.json
│
├── src/
│   ├── assets/                # Bundled static assets (images, fonts, etc.)
│   │
│   ├── components/            # React UI components
│   │   ├── login/             # ← Login screen
│   │   │   ├── LoginPage.tsx
│   │   │   └── LoginPage.css
│   │   ├── CameraView.tsx     # Webcam + Canvas rendering layer
│   │   ├── CameraView.css
│   │   ├── FilterLabel.tsx    # HUD overlay showing current filter name
│   │   ├── FilterLabel.css
│   │   ├── StatusBar.tsx      # Hand count + record button
│   │   └── StatusBar.css
│   │
│   ├── context/               # React contexts
│   │   └── UserContext.tsx    # currentUser, allUsers, login(), logout()
│   │
│   ├── db/                    # Data persistence layer
│   │   └── userDb.ts          # localStorage multi-user database utilities
│   │
│   ├── engine/                # Core AR & rendering engine
│   │   ├── AREngine.ts        # Orchestrates MediaPipe + rendering loop
│   │   ├── CanvasCompositor.ts# Filter compositing pipeline (main engine)
│   │   ├── FilterRenderer.ts  # Individual filter implementations
│   │   ├── HandTracker.ts     # MediaPipe HandLandmarker wrapper
│   │   ├── glSetup.ts         # WebGL / Canvas context helpers
│   │   └── shaders.ts         # GLSL / Canvas 2D shader definitions
│   │
│   ├── App.tsx                # Root component — login gate + layout
│   ├── App.css
│   ├── index.css              # Global design tokens & base styles
│   └── main.tsx               # React DOM entry point
│
├── index.html                 # HTML shell
├── vite.config.ts
├── tsconfig.json
└── package.json
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | React 19 + TypeScript 6 |
| **Build Tool** | Vite 8 (HMR, ESM, tree-shaking) |
| **AI Tracking** | MediaPipe Tasks Vision — `HandLandmarker` (WASM, runs on-device) |
| **Rendering** | HTML5 Canvas 2D API |
| **Recording** | `MediaRecorder` API (VP9/VP8 WebM) |
| **User Data** | Browser `localStorage` |
| **Linting** | oxlint |

---

## ⌨️ Gestures & Controls

| Action | Gesture / UI |
|---|---|
| Cycle filter forward | **Pinch** (thumb + index finger together) |
| Cycle filter via UI | Click the **filter label** chip at the bottom |
| Start / stop recording | Click the 🔴 **Record** button in the status bar |
| Switch user | Click **Switch user** in the top-right corner |

---

## 🤝 Contributing

Issues and PRs are welcome! Some ideas to explore:

- New filter implementations in `FilterRenderer.ts`
- WebGL-accelerated compositing pass
- Export recording as GIF / MP4
- Server-side user database (Firebase / Supabase)

Please open an issue first for significant changes so we can discuss the approach.

---

## 📄 License

MIT © ReelFilters contributors
