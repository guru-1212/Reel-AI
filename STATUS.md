# ReelStory AI: work status

Last updated: 28 Dec 2026, 13:22

**Now:** The first APK build on GitHub passed. It isn't on the download page, because the 3 signing secrets are not set. Nothing has been tested on a phone yet.

**Download:** https://github.com/guru-1212/Reel-AI/releases (empty until the secrets are added and a new build has run)

✅ done and checked · 🔄 in progress · ⬜ not started · 📱 needs a test on your phone

## Milestones

| # | Milestone | Status | Notes |
|---|---|---|---|
| M0 | Setup: project, checks, APK build | 🔄 | Types, lint and 46 tests pass. The APK builds on GitHub. Own signing key made, its secrets still to be added |
| M1 | 3D scene to MP4, with phone speed test 📱 | 🔄 | MP4 export works on this computer |
| M2 | "The Last Door" as a finished video 📱 | 🔄 | 25 seconds, 1080×1920, with music and sound effects. No voices in it yet: they come from the phone |
| M3 | Story reader: text to scenes | ✅ | The four example stories are read without open questions |
| M4 | Storyboard and editor | ✅ | Scenes, people, sound and export screens, with undo and autosave |
| M5 | Voices, music, subtitles 📱 | 🔄 | Phone voices and own recordings are written, not tested on a phone |
| M6 | More people, places, actions, genres | 🔄 | 12 people, 15 places, 26 actions |
| M7 | Hindi, Marathi, Telugu, Tamil 📱 | 🔄 | Word lists written. A native speaker has to check them |
| M8 | Speed, reliability, release APK, reel upload 📱 | 🔄 | Share button written, not tested on a phone. Posting straight to an account not started |

## Work done so far

| Work | Status | Result |
|---|---|---|
| Plan and refined brief | ✅ | [docs/PLAN.md](docs/PLAN.md) |
| Story reader and editing | ✅ | Covered by the tests |
| App screens | ✅ | A 12-step test taps through them and exports a video |
| Example stories | ✅ | Horror, news, emotional, comedy. All drawn and looked at |
| 15 places | ✅ | All drawn and looked at |
| 12 ready-made people | ✅ | Shoulders, hair edges and clothes fixed |
| Body movements | ✅ | 39 free animations (CC0), plus wave, point, hug and handshake made in code |
| MP4 export | ✅ | H.264 video and AAC sound, file checked with FFmpeg |
| Music and sound effects | 🔄 | 11 styles and 22 effects without distortion. Loudness still has to be judged by ear |
| Rain, fog, fire | 🔄 | Written, looks not checked |
| Android app | 🔄 | Voices, microphone, saving and sharing compile. Not tried on a phone |
| In-app updates | 🔄 | Written. Can be tested once two versions are released |

## Problems found

| Problem | Status |
|---|---|
| Two people stood inside each other after walking | ✅ Fixed, with a test |
| The person in front hid the one speaking | ✅ Fixed |
| A dance was filmed as a close-up of the face | ✅ Fixed, with a test |
| News stories were not placed in the studio | ✅ Fixed, with a test |
| Titles were hard to read on a plain background | ✅ Fixed |
| Last sound cut off, dark seconds at the end of "The Last Door" | ✅ Fixed |
| Patches on the men's jeans | ✅ Fixed |

## Next steps

| Order | Step | Who |
|---|---|---|
| 1 | Add the 3 signing secrets on GitHub. The new key is made and checked ([docs/UPDATES.md](docs/UPDATES.md)) | You |
| 2 | Start a new build, so the APK appears on the download page | You or Claude |
| 3 | Install it on the iQOO Neo 6, export "The Last Door", note the time it takes | You |
| 4 | Fix what the phone test shows | Claude |
| 5 | Post straight to Instagram, YouTube and others | Claude |
| 6 | Exercises for gym videos, and a face from a photo | Claude |

## Known risks

| Risk | When we will know |
|---|---|
| 3D export may be slow on the iQOO Neo 6 | First phone test |
| Some languages may have no offline voice on the phone | First phone test |
| A face from a photo will be similar, not the same | When it is built |
