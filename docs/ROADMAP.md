# One project, eight starting points

The same scene should work as a story paragraph, a comic panel, a storyboard frame and a narrated clip. Keep tools equally discoverable. A teacher can start with a PDF, an illustrator with an image, or a filmmaker with an audio track. No workflow should require generating a story first.

## Shipped in the audit branch

The dashboard now leads with eight equal links to import, write, edit, storyboard, comic, image, audio and video tools. It places usage metrics below creation and explains local storage to unverified users. The independent voice generator remains in navigation. Studio pages load on demand. Local recovery and the save indicator distinguish browser storage from confirmed cloud writes.

[Open the responsive editor study](editor.html) in a browser to change captions and scene durations. It uses an illustrative project.

## Next design iteration

1. Replace the sidebar's long tool list with Home, Projects, Templates, Assets and Settings. Keep all eight tools in the workspace switcher. Show a project name, device or cloud status, undo, redo and export throughout. Make save status accessible below 640 pixels.
2. Use a 240px scene list, flexible canvas and 304px property inspector on desktop. Collapse the inspector to a drawer on tablet. On phones, stack the preview above a Scenes, Edit, Assets and Export tab bar. Reserve the timeline for audio and video. Preserve selection and playhead when switching panels.
3. Use Inter with system fallback, violet #7C3AED for primary actions, cyan #06B6D4 for accents and #0F1117 or #F8FAFC for surfaces. Use dark foreground on cyan. Verify contrast, visible focus, reduced motion, 44px touch targets and keyboard alternatives to drag actions. Pair icons with words. Make retry and cancel available during generation.
4. Validate with creators from each workflow. Ask each to start without assistance, reuse an asset in a second tool, recover a previous version and export. Target four of five successes per task and no lost work. Record first export time by workflow with consent. Never log prompts, files or keys.

## Product sequence

| Order | Deliverable | Acceptance gate |
| --- | --- | --- |
| 1 | Recoverable projects | Preserve edits during refresh, close, quota exhaustion and simultaneous edits on two devices. Show both versions before resolving conflicts. |
| 2 | Asset library | Scope assets by account. Let users reuse, relink, export and delete them. Distinguish local files from cloud metadata. A second device reports missing files explicitly. |
| 3 | Scene interchange | Share stable scene IDs, dialogue, character references and duration across tools. Preview conversions as a new version. Never silently truncate a project. |
| 4 | Visual consistency | Pin reference characters, palette, framing and style per project. Regenerate only selected panels. Include manual editing without a provider. |
| 5 | In-context AI | Review suggestions as diffs before applying. Display provider, data sent and estimated cost before generation. Provide translated narration and captions as alternate tracks. |
| 6 | Delivery | Offer portrait, square and landscape presets with safe-area preview, captions, audio meters and estimated memory. Validate playable exports on low-memory devices. |

Start with recovery and media portability. The most serious risk is a project that opens on another device with missing assets. Release one workflow pair first, story and storyboard, to validate the shared scene model. Keep the other entry points intact. Extend the model to comics and media after round-trip tests pass. Deploy migrations behind a flag with read compatibility for existing drafts and an export backup before conversion.
