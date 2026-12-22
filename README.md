# StoryFrame AI

A React multimedia workspace for writing, importing documents, planning scenes, illustrating comics, recording narration and exporting video. This audit branch builds on [muthuthangam2005/StoryFrameAI](https://github.com/muthuthangam2005/StoryFrameAI) at 96b2f7b. The upstream tree has no root license. Some files contain SPDX headers. Preserve attribution and clarify redistribution rights before commercial reuse.

## Local development

Use Node 24, Bun 1.3.14, Java 21 and FFmpeg with ffprobe. Bun installs the pinned dependencies. Use Node to run scripts.

```sh
bun install --frozen-lockfile --ignore-scripts
npm install --global firebase-tools@14.27.0
npx playwright install --with-deps chromium firefox webkit
npm run lint
npm run lint:rules
npm test
VITE_USE_EMULATORS=true npm run build
npm run test:integration
```

Integration tests start local Auth and Firestore with the demo-storyframe ID and a dedicated app server. Keep ports 3201, 9099 and 18083 free. No provider key or external Firebase account is needed. The browser tests intercept generation requests and block remote hosts. The Express backend does not accept unsigned emulator tokens. The mock responses are confined to Playwright. The production build and emulator build require different environment settings.

For manual local development, start the emulators and app in separate terminals.

```sh
firebase emulators:start --project demo-storyframe --only auth,firestore
VITE_USE_EMULATORS=true npm run dev
```

Visit http://localhost:3000 and sign up with a disposable address. Use the verification link printed by the Auth emulator. Unverified accounts use device drafts. Test media is in browser IndexedDB. Clearing browser storage removes local files.

## Architecture and deployment

React Router loads studio pages on demand. ProjectContext coordinates IndexedDB and Firestore. Express verifies Firebase tokens and brokers provider requests. PDF.js and Mammoth extract files in the browser. Canvas, Web Audio and FFmpeg WASM render exports locally.

For a separate deployment, create your own Firebase project, enable email authentication, configure authorized domains and deploy the reviewed rules. Supply VITE_FIREBASE_CONFIG as the Firebase web app JSON to both build and runtime, with firestoreDatabaseId set to the desired database. Set VITE_USE_EMULATORS=false. Never put private keys or service credentials in VITE variables. Grant the admin boolean custom claim through a trusted Admin SDK process to verified administrators and refresh their ID tokens. Prior email-based roles no longer apply. Configure a projects index on ownerId ascending and updatedAt descending. Rebuild with npm run build and serve with NODE_ENV=production npm start. The Vite preview command does not run the API.

Mount a private persistent directory outside the web root at STORYFRAME_DATA_DIR. It defaults to ~/.storyframe. SQLite retains the last 100 contact submissions and per-user usage counters. Run one server process per database. Protect this directory with disk encryption, access controls and backups. Provider keys remain in encrypted process memory until deleted or restarted. A vault encryption key alone does not persist credentials. Restarting the server requires reconnecting provider keys.

See [audit](docs/AUDIT.md) and [product roadmap](docs/ROADMAP.md). To publish the reviewed branch, authenticate GitHub CLI as jerrish18 with fork creation and push access, run gh auth setup-git, then run scripts/fork.sh. It verifies the public fork parent and pushes storyframe-audit without force or changing upstream.
