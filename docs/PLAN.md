# ReelStory AI: refined brief and build plan

Status: **approved, being built**. Progress is in [STATUS.md](../STATUS.md). The 3D engine is three.js, as recommended in section 2.

Paste a story → the app splits it into scenes → 3D characters act it out with voices, music and
subtitles → edit anything → export an MP4. All on the phone, offline, with no paid services.

This replaces the original prompt (`note_1.txt (1)`, which contains the same text twice). Every
feature from it is kept in [Requirements](#4-requirements), with the milestone that delivers it.

---

## 1. What changes from the original prompt

| Original | Now | Why |
|---|---|---|
| Godot 4 inside a Kotlin + Compose app | **three.js inside the same kind of app as videoEditor** (see section 2) | videoEditor already encodes MP4s on the phone this way |
| MP4 export is phase 7 | **MP4 export is milestone 1** | It is the riskiest part, so it is tested before anything is built on it |
| All 14 places, 16 actions and 11 props from the start | **One finished story first**, then more content in batches | One good video proves more than many half-working features |
| "Identify" 16 things from any story | A rule-based reader, with a guess you can correct on every field | Without an AI model, no offline reader understands free prose perfectly |
| Five languages at once | English first, then Hindi, Marathi, Telugu, Tamil | Each needs its own word lists, and voices must be checked on the phone |
| 12 separate screens | The same functions in 6 screens | Easier on a phone |
| Five status documents | PLAN, README, ASSET_LICENSES and TEST_RESULTS | Status is tracked here and build steps go in the README, so nothing is written twice |
| "Do not stop after the plan" | Plan, get approval, then stop at each milestone for a phone test | This is how you asked to work |

---

## 2. Main decision: the 3D engine

**Recommendation: three.js in a WebView, with a small Kotlin app around it, like videoEditor.**

| | three.js (recommended) | Godot (original prompt) |
|---|---|---|
| MP4 export | videoEditor's exporter can be adapted: H.264 + AAC, progress, cancel, final file check | Must be built: get frames out of Godot and into Android's encoder |
| Preview matches export | Same drawing code for both | Possible, but has to be built |
| Testing during development | In a browser on this computer, then on the phone | Mostly on the phone |
| Reuse from videoEditor | App shell, saving to gallery, storage, backup, audio mixing, APK builds | APK build steps only |
| 3D speed | Slower than native. **Must be measured on the phone** | Likely faster |
| Known limits | WebView memory; export needs the app open | One engine per app process; the official embedding guide opens with a warning |

What we give up: Compose, Room and GDScript. The app's screens are React instead, and projects are
saved as files, as in videoEditor. Kotlin still handles voices, gallery saving and file picking.

**If three.js fails the milestone 1 test, we switch before building more.** The story format,
story reader and assets (GLB) don't depend on the engine, so they carry over.

---

## 3. How it works

```text
Story text ──▶ Story reader ──▶ Story file (JSON) ◀── your edits
                                     │
                                     ▼
                      drawFrame(story, time)      one function draws any moment
                         │                 │
                         ▼                 ▼
                   Live preview      MP4 export ──▶ Gallery / Share
                                           ▲
Voices (Android) + music + effects ──▶ audio mix
```

Rules that keep it reliable:

1. **One story file holds everything.** The reader writes it, the editor changes it, and the
   renderer draws it.
2. **Any moment can be drawn on its own.** Animation, camera, rain and flicker are calculated from
   the time and a fixed seed, never from the previous frame. So preview and export match.
3. **Voices are made first.** Their real length sets the scene length, subtitles and mouth
   movement, so nothing drifts out of sync.
4. **Characters have a permanent ID.** Scenes refer to the ID, never to a copy, so Rahul looks the
   same everywhere.
5. **Frames are never collected in memory.** Each is drawn, encoded and released, and the encoded
   video goes to storage as it is made.

### Story file, simplified

```jsonc
{
  "title": "The Last Door", "genre": "horror", "language": "en", "format": "9:16", "seed": 42,
  "characters": [{ "id": "chr_rahul", "name": "Rahul", "model": "man_01",
                   "outfit": "casual_02", "voice": { "id": "…", "speed": 1, "pitch": 0.9 } }],
  "scenes": [{
    "id": "scn_2", "place": "dark_corridor", "light": "horror", "duration": 5.2,
    "actors": [{ "character": "chr_rahul", "at": "corridor_middle",
                 "actions": [{ "t": 0, "do": "stop" }, { "t": 1, "do": "look_at", "target": "door_1" }],
                 "expression": "scared" }],
    "camera": [{ "t": 0, "shot": "medium_close", "move": "dolly_in", "target": "chr_rahul" }],
    "lines":  [{ "t": 2.5, "character": "chr_rahul", "text": "Who is there?" }],
    "sounds": [{ "t": 0.3, "id": "strange_noise" }]
  }]
}
```

### Technology

| Part | Choice |
|---|---|
| Screens | Next.js static build, React, TypeScript, Tailwind, Zustand (as videoEditor) |
| 3D | three.js (MIT); `@pixiv/three-vrm` (MIT) if we use VRM characters |
| Export | WebCodecs H.264 + AAC and videoEditor's MP4 writer |
| Android | Kotlin WebView app with its own app ID, e.g. `com.reelstory` |
| Voices | Android's built-in text-to-speech, saved to audio files |
| Storage | The app's private storage, with autosave and backup |
| Builds | GitHub Actions makes the APK; install it from the Releases page |
| Tests | Vitest, a browser export test, and a phone checklist per milestone |

No server, Python, worker or Docker: unlike videoEditor, this app only runs on the phone.

---

## 4. Requirements

**M** is the milestone in section 5. "Later" means after the first release.

### Story and storyboard
| Requirement | M |
|---|---|
| Write or paste a story; `SCENE 1:` headings and plain paragraphs both work | 3 |
| Find characters, dialogue, narration, places, props, actions, emotions, camera, light, weather, music and sounds | 3 |
| Mark guesses the reader is unsure about, so you can fix them | 3 |
| Find character relationships ("his sister Meera") | 3, simple phrases only |
| 10 genres, each setting default light, camera, pace and music | 3 (horror/thriller), 6 (rest) |
| Edit, reorder, add and delete scenes; change their length | 4 |
| Timeline for actions, camera, lines, music, sounds, subtitles and effects | 4 |
| Undo/redo | 4 |

### Characters
| Requirement | M |
|---|---|
| Rigged characters who look the same in every scene | 2 |
| Walk, stand, stop, turn, look at, step back, talk | 2 |
| Run, sit, jump, fall, listen, wave, point, pick up, open a door, basic fighting | 6 |
| Hug and shake hands (two bodies must line up exactly) | 6, last |
| 8 expressions, blinking, mouth moving with the voice | 2 (scared, talking), 6 (rest) |
| Character Studio: face, hair, clothes, body, accessories, voice | 6, by choosing ready-made parts |

### Places, camera and effects
| Requirement | M |
|---|---|
| Dark corridor with a door that opens | 2 |
| Bedroom, living room, street, forest, haunted house | 6, first batch |
| Kitchen, office, school, hospital, gym, park, village, city | 6, second batch |
| Props: chair, table, door, window, phone, bag, book, vehicle, lamp, bed, bottle | 6 |
| Wide, medium, close-up, follow, zoom/dolly | 2 |
| Over-the-shoulder, low/high angle, pan, tilt, shake | 4 |
| Horror light, flicker, fade, title card | 2 |
| Day, night, sunset, moonlight, indoor, fog, rain, fire, smoke, dust | 6 |

### Sound and subtitles
| Requirement | M |
|---|---|
| Offline voices, with speed and pitch per character | 5 |
| Show only voices that are really on the phone; help to install missing ones | 5 |
| Use your own recording or audio file for any line | 5 |
| Music and sound effects, volume, fades, music quieter under speech | 5 |
| Automatic subtitles: text, size, colour, position, background, outline, timing | 5 |
| Hindi, Marathi, Telugu and Tamil: story reading, voices, subtitles | 7 |

### Export and projects
| Requirement | M |
|---|---|
| 1080×1920, 1920×1080 and 1080×1080 at 30 fps, H.264 + AAC | 1 (vertical), 4 (rest) |
| 60 fps, only if the phone test shows it is practical | 8 |
| 15, 30, 45 and 60 second targets | 4 |
| Progress, cancel, storage check, final file check, save and share | 1 (basic), 8 (complete) |
| Continue an export after an interruption, from the last finished scene | 8 |
| Create, rename, duplicate, delete, autosave, recover | 4 |
| Low / Balanced / High quality; lower it automatically when the phone struggles | 8 |

### Screens
Home and projects · Story · Storyboard · Scene editor (preview, timeline, audio) ·
Library (characters, places, sounds) · Export and settings

---

## 5. Milestones

Each one ends with an APK, a short phone test by you, and an entry in `TEST_RESULTS.md`.

### M0: Setup
Project, checks and APK build, following videoEditor.
**Done when** the APK from GitHub installs and opens on the iQOO Neo 6.

### M1: Prove 3D to MP4 (go / no-go)
One animated character in a simple corridor with a moving camera and sound, exported to MP4.

**Continue with three.js only if, on the iQOO Neo 6:**
- a 30-second 1080×1920, 30 fps export finishes in **5 minutes or less**
- three exports in a row finish without a crash
- the MP4 plays in the gallery and in WhatsApp, with picture and sound together
- the preview is smooth enough to judge the scene (**about 24 fps or more**, at reduced resolution)

The app shows these measurements itself, so you only read them out. If it misses, we first try
lighter models and 720p, then decide on a native engine.

### M2: "The Last Door", complete
The sample story as a finished video, from a story file written by hand: Rahul walks, hears the
noise, speaks, the door opens, the shadow appears, he steps back, the light goes out, title card.
Temporary recorded voice and sounds.
**Done when** you watch it and say the quality is good enough to build on.

### M3: Story reader
Paste the sample story and get the same storyboard without hand-writing it.
**Done when** the sample needs no corrections, and 10 other test stories open as usable
storyboards with unsure guesses marked.

### M4: Storyboard and editor
Projects, scene editing, timeline, all video shapes, undo, autosave.
**Done when** you can change every part of the sample story and export it again.

### M5: Voices, music and subtitles
**Done when** the sample story speaks, with subtitles on time, in airplane mode.

### M6: More characters, places, actions and genres
Added in batches, each tested in a real scene before it appears in the app.
**Done when** the lists in section 4 are complete, or an item is dropped with your agreement.

### M7: Hindi, Marathi, Telugu, Tamil
**Done when** a test story in each language is read, spoken and subtitled correctly. You or
another native speaker check it.

### M8: Speed, reliability and release
Heat, memory, interruptions, resume, quality levels, signed APK and install guide.
**Done when** five different 60-second exports in a row succeed.

---

## 6. Risks

| Risk | What we do |
|---|---|
| **3D export is too slow or hot in a WebView** | Measured in M1, before anything depends on it |
| **Finding free characters that look good, show emotion and share animations** | Test one full character in M1–M2 before collecting more. CC0 animation packs exist (Quaternius, KayKit); fitting them to our characters must be tested |
| **The reader misunderstands a free-form story** | Show what it understood, mark doubts, make fixes one tap. A small on-device AI model could be an optional download later |
| **An Indian language has no offline voice on the phone** | Checked on your phone in M5. Otherwise record or import your own audio. Meta's MMS voices cover more languages, but the Telugu and Marathi ones are licensed for non-commercial use only |
| **The export pauses when the app is in the background** | Keep the screen on, say so clearly, and resume from the last finished scene |
| **The APK becomes too large** | Starter content in the APK; more as packs downloaded once, then offline |
| **Asset licences** | Only assets that may be shipped in an app. Each is recorded in `ASSET_LICENSES.md` before it is added |

---

## 7. Working rules

- No fake buttons or placeholder screens. Unfinished features stay hidden.
- Nothing is called working until it is tested. "Works in the browser" and "works on the phone"
  are reported separately.
- videoEditor is only read and copied from, never changed.
- No paid services, and no internet needed once the content is installed.
- Each milestone report covers what changed, test results, known limits and the next step.

---

## 8. Checked so far

- `guru-1212/Reel-AI` is cloned and empty.
- videoEditor has WebCodecs export code for the phone, including a check of the finished file. It
  draws 2D, so using it for 3D is what M1 proves.
- This computer has Node 22, the Android SDK and `adb`, but no Java, Gradle, Godot or Blender on
  the PATH. APKs are built on GitHub, as for videoEditor. No phone is connected.

Not checked yet: 3D speed on the iQOO Neo 6, which offline voices it has, and how good the free
characters look.

## 9. Decisions needed

1. **Engine:** three.js (recommended) or Godot?
2. **Character look:** stylised/anime (recommended: the VRM format has standard expressions and
   mouth shapes), simple low-poly, or semi-realistic (most work, heaviest)?
3. **Use:** only for you, or will the app or its videos earn money? This limits which voices and
   assets we can use.
