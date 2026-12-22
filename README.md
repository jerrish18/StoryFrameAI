# StoryFrame AI

StoryFrame AI is a full-stack storytelling and multimedia studio built with React, TypeScript, Vite, Express, Firebase Auth/Firestore, IndexedDB, FFmpeg.wasm, Free Neural TTS (`msedge-tts`), and **AI Horde** free image generation.

## Key Features

- **Continuous Creative Workflow Bar**: Persistent 5-stage navigation (`Start → Story & Edit → Visuals → Audio → Video & Export`) with progress states and Back/Next links across studio pages.
- **Clean Neutral & Indigo Theme**: Consistent light and dark studio themes with accessible focus states, progressive disclosure, and global quick finder (`Cmd/Ctrl + K`).
- **AI Horde Default Free Image Generation**:
  - Enabled by default without requiring a user API key (uses official AI Horde v2 anonymous access via the backend proxy).
  - Live model discovery (`GET /api/ai/horde/models`), asynchronous submit/check/status polling with progressive backoff, queue/ETA display when returned by AI Horde, cancellation (`DELETE /api/ai/horde/cancel/:id`), and safe server-side R2 image fetching.
  - Default **20 free anonymous images/day per authenticated user** (UTC reset), configurable by administrators in the Admin Panel (`/app/admin`). Completed non-faulted, uncensored jobs are charged once; failed, censored, and cancelled jobs are not charged.
  - No silent fallback to paid providers. Optional BYOK keys remain supported in Provider Settings (`/app/vault`).
- **Unified Media Library (`/app/media`)**: Per-user UID-scoped IndexedDB library for images, narration clips, background music, and video exports with inline preview, search, filter, rename, download, copy-to-project, and delete.
- **Standalone Free Audio Generator (`/app/free-audio`)**: Upload PDF, DOCX, TXT, or images, paste text, choose a supported language and voice, preview, download, and import into video projects.
- **Video & Storyboard Studios**: Scene ordering (drag-and-drop, up/down, shuffle), include/exclude selection, manual durations, image crop/resize/adjust modal, batch scene generation (max 2 concurrent AI Horde jobs with Stop & Retry Failed), and in-browser MP4 export via FFmpeg.wasm.

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

The server listens on `http://localhost:3000`.

## Environment Variables

See `.env.example` for supported variables (never commit secrets):

- `GEMINI_API_KEY`: Optional server-side Gemini API key for story/text generation.
- `APP_URL`: Public application URL.
- `VAULT_ENCRYPTION_KEY`: Optional 32-byte key/passphrase for encrypting in-memory BYOK provider keys (AES-256-GCM).
- `AI_HORDE_CLIENT_AGENT`: Client-Agent identifier sent to AI Horde API v2 (default `StoryFrameAI:1.0.0:https://storyframe-ai.ai.studio`).
- `AI_HORDE_DAILY_LIMIT`: Daily free anonymous AI Horde image limit per authenticated user (default `20`).

## Scripts

- `npm run dev` — Start development server (`tsx server.ts`) with Vite middleware.
- `npm run build` — Build production frontend bundle (`vite build`).
- `npm run start` — Run production Express server (`node server.ts`).
- `npm run lint` — Type-check TypeScript (`tsc --noEmit`).
- `npm test` — Run automated Vitest suite (`vitest run tests`).

## Known Limitations

- **AI Horde volunteer GPU queues**: Generation times and worker availability depend on the public AI Horde network and cannot be guaranteed.
- **BYOK key vault storage**: Provider keys are encrypted in server memory with AES-256-GCM and reset when the server process restarts.
- **Prompt-guided scene consistency**: AI Horde storyboard consistency is prompt-guided (style + character descriptions), not locked identity conditioning.
