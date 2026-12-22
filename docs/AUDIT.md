# StoryFrame AI engineering review

Baseline 96b2f7b from muthuthangam2005/StoryFrameAI. The audit branch keeps the original history. The public fork request was denied by GitHub with HTTP 403. No upstream changes were pushed.

## Findings with reproductions

| Priority | How to reproduce on baseline | Observed effect | Branch change |
| --- | --- | --- | --- |
| Critical | Give a verified account one browser draft, reject the initial project list request and refresh. | Project list stays empty while the toast says local drafts are shown. | Publish owned browser drafts before fetching the cloud list. |
| Critical | Merge local version 2 with remote version 1 under the same project ID. | The older remote version appears. | Keep the higher local version. Mark newly edited drafts pending until the associated cloud write succeeds. |
| High | Reject a cloud save, then manually save again. | A success toast could follow a failed write. | Distinguish local-only, successful sync and failed storage. Acknowledge only the matching local revision. |
| High | Render one two-second scene with a one-second test tone and inspect the file in ffprobe. | H.264 contained only one frame lasting 0.041667 seconds while AAC lasted 2 seconds. | Apply the 24 fps filter before trimming. The test file has 48 frames and two 2.000-second streams. |
| High | Restart the original server after a contact submission or provider request. | Contacts, usage and vault entries disappear. | Store contact history and usage in SQLite. Keep credentials ephemeral and disclose that limit. |
| High | Start the source in a separate deployment. | The original Firebase project and administrator email are selected by default. | Supply independent configuration and verified admin claims. |
| Medium | Inspect the production entry script. | 2,606.17 kB minified, 775.51 kB gzip. | Lazy studio imports reduce it to about 1,638 kB and 499 kB gzip. This measures the main file, not total transfer or load time. |
| Medium | Open the original dashboard. | Storyboard and editor are absent from quick actions. | Eight equal actions precede usage metrics. |

## Remaining priorities

1. Preserve and reconcile simultaneous cloud writes. Test closing the tab during the 1.5-second debounce, editing from two devices, exhausted storage and long offline sessions. Earlier equal-version drafts have no pending marker. Offer both copies in ambiguous cases.
2. Review project serialization. The cloud writer currently caps scenes at 40, duration at 60 seconds, comics at 12 pages and omits some per-scene flags. The video helper accepts 180 seconds. Warn before truncation and add full round-trip tests before shipping.
3. Make media portable and account-specific. Browser-only data and the shared audio library need account isolation on shared devices and recovery after changing devices. Cloud metadata alone cannot restore media files.
4. Validate the production Firebase composite indexes, administrator provisioning, contact retention and deletion policy. Add durable quota coordination before deploying multiple replicas. Check long exports and large files on low-memory phones.
5. Reduce the remaining entry chunk. Measure cold load and interaction latency over a throttled connection. Profile shared workspace imports before optimizing.

## Test evidence

The production build, TypeScript check, Firestore rules ESLint check and frozen dependency check passed using Node 24.22.3 and Bun 1.3.14. The baseline lockfile used format 2, which this Bun release could not read. The branch regenerates it in format 1. The initial install needed retries for two packages. Their downloaded archives matched upstream SHA-512 integrity values. A production server served the health endpoint, /app/video and the WebAssembly core with the correct MIME type.

| Area | What the checks establish |
| --- | --- |
| Components and helpers | 19 Vitest cases passed across project recovery and CRUD, timeline math, selection, export cancellation and simulated client responses. |
| Persistence | A second Node process read the first process's contact and usage counters from SQLite. Other accounts did not inherit those counters. |
| Firebase | The local Auth emulator registered, verified, authenticated and deleted a disposable user. The Firestore emulator allowed owner CRUD and a claimed administrator read, denied foreign and anonymous reads and rejected all 12 supplied negative fixtures. These fixtures have overlapping validation failures and do not prove every policy independently. |
| Providers | In-process dummy credentials, user isolation and removal, story normalization, comic panels, malformed JSON, rate limits and WAV assembly passed. The API client handled success, timeout and quota errors across six mocked routes. |
| Writing | A simulated story was created, opened in the editor and reopened from browser storage after sign-out and sign-in. |
| Files | Tested text, generated PDF and DOCX imports, mocked image OCR, empty text, invalid signatures, a file over 10 MB and unknown extensions. |
| Storyboard, comics and images | Authenticated route rendering was exercised. Scene ordering and timing and the comic response adapter were checked separately. Manual panel layout, actual image quality and crop gestures need further testing. |
| Audio and video | Local audio library reuse, WAV assembly and a synthetic tone in a two-second Chromium MP4 were checked. FFprobe confirmed both tracks. Cancellation was tested before rendering. Long exports, mid-encode cancellation, microphone input and real voices remain unverified. |
| Responsive design | Dashboard screenshots at viewport widths of 390, 768 and 1440 pixels. No WCAG A or AA violations found by the selected axe checks on the mobile Chromium dashboard. Keyboard Tab smoke check on home. The editor design study was separately checked at 390 and 1440 pixels and tested for scene selection, caption editing and duration recalculation. |

The tests use local demo projects. No production Firebase writes or paid AI calls were made. Live OAuth, live provider accuracy, physical mobile devices, screen readers, production index availability, sustained load, and hosted GitHub Actions have not been verified. Emulator tests were run against separately started processes because the combined launcher timed out on the initial machine. The original port 8080 was occupied. CI uses 18083 and its own runner.

## Browser coverage and limits

The suite exercises protected navigation, a new account, dashboard widths, 15 authenticated routes, simulated generation, editor opening, the non-admin redirect, sign-out, sign-in, draft reopening, imports, and independent IndexedDB persistence across reloads. Only Chromium runs the real MP4 encode. The browser tests mock the external font stylesheet. The machine needed local WebKit libraries before launch.

An earlier WebKit run reported Firestore Listen access-control errors and a rejected fetch during full-page transitions while a project was open. The saved story still appeared after sign-in. Retain hard navigation during sync as a release check on deployed Safari with its actual Firebase origin. The in-app tour uses the Dashboard link and separately verifies persisted IndexedDB data after a page reload. Firefox also reported one network failure during the first sign-in tour. It passed on rerun with the stylesheet mocked. These observations do not establish a production outage.

Across the original runs and focused reruns, 13 browser scenarios passed. Chromium passed five, Firefox four and WebKit four. The six final navigation and IndexedDB reload cases passed in one rerun across all three engines. The two non-Chromium MP4 scenarios are intentional skips. The hard-navigation observation above remains outside that passing set.
