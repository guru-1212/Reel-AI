# ReelStory AI: work status

Last updated: 28 Dec 2026, 15:17

**Now:** The app has its own voices with feeling. They work by themselves: no key, no internet, nothing to press. They speak on this computer; the phone test is next.

**Download (always the newest):** https://github.com/guru-1212/Reel-AI/releases/latest/download/ReelStory.apk

✅ done and checked · 🔄 in progress · ⬜ not started · 📱 needs a test on your phone

## Milestones

| # | Milestone | Status | Notes |
|---|---|---|---|
| M0 | Setup: project, checks, APK build | ✅ | Types, lint and 153 tests pass. GitHub builds, signs and publishes the APK by itself |
| M1 | 3D scene to MP4, with phone speed test 📱 | 🔄 | MP4 export works on this computer |
| M2 | "The Last Door" as a finished video 📱 | 🔄 | 25 seconds, 1080×1920, with music and sound effects. No voices in it yet: they come from the phone |
| M3 | Story reader: text to scenes | ✅ | The four example stories are read without open questions |
| M4 | Storyboard and editor | ✅ | Scenes, people, sound and export screens, with undo and autosave |
| M5 | Voices, music, subtitles 📱 | 🔄 | Own voices with feeling in English and Hindi, made by themselves. Marathi, Telugu and Tamil use the phone's voice. Has to be heard on the phone |
| M6 | More people, places, actions, genres | 🔄 | 12 people, 15 places, 26 actions |
| M7 | Hindi, Marathi, Telugu, Tamil 📱 | 🔄 | Word lists written. A native speaker has to check them |
| M8 | Speed, reliability, release APK, reel upload 📱 | 🔄 | Share button written, not tested on a phone. Posting straight to an account not started |

## Work done so far

| Work | Status | Result |
|---|---|---|
| Plan and refined brief | ✅ | [docs/PLAN.md](docs/PLAN.md) |
| Story reader and editing | ✅ | Covered by the tests |
| Skill file and prompt for other AIs | ✅ | [SKILL.md](public/skill/SKILL.md), [guide](docs/SCRIPT_GUIDE.md). Every phrase in it is tested |
| Own voices inside the app | ✅ | 34 lines of the 8 ready scripts spoken on this computer; a speech recogniser understood 31 of them fully |
| App screens | ✅ | A 16-step test taps through them and exports a video |
| Ready scripts | ✅ | 8 in the Scripts tab, all with a feeling for every line |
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
| Videos came out without voices | ✅ Voices are now made by themselves when a story opens, and before export |
| The phone's voice has no feeling, and Google's needs a key | ✅ The app now has its own voices. Old flat voices are replaced when a story is opened |
| Someone who walked in talked with their back to the camera | ✅ Fixed, with a test |
| A man became a woman when the next sentence introduced a woman | ✅ Fixed, with a test |
| `PRIYA` and `Priya` became two people | ✅ Fixed, with a test |
| English directions with Telugu, Hindi, Tamil or Marathi speech lost the people | ✅ Fixed, with a test |
| Reading a scene again made the narrator read the directions aloud | ✅ Fixed, with a test |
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
| 1 | Update the app, open "The Last Door", wait for the voices and listen | You |
| 2 | Fix what the phone test shows | Claude |
| 3 | Post straight to Instagram, YouTube and others | Claude |
| 4 | Exercises for gym videos, and a face from a photo | Claude |

## Known risks

| Risk | When we will know |
|---|---|
| 3D export may be slow on the iQOO Neo 6 | First phone test |
| Some languages may have no offline voice on the phone | First phone test |
| The voices may take minutes on the phone (one long line took about 10 to 20 seconds here) | First phone test |
| Feeling is made with pitch, speed, breath and shaking: less natural than a human actor | When you listen |
| A face from a photo will be similar, not the same | When it is built |
