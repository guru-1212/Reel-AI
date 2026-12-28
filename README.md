# ReelStory AI

Write a short story and get a 3D animated reel with people, places, camera, music and subtitles.
Everything runs on the phone: no server, no account, no paid service.

**Download for Android:** [ReelStory.apk](https://github.com/guru-1212/Reel-AI/releases/latest/download/ReelStory.apk) (always the newest version), or see [all versions](https://github.com/guru-1212/Reel-AI/releases).

- How to write a script, with a prompt for other AIs: [docs/SCRIPT_GUIDE.md](docs/SCRIPT_GUIDE.md)
- What works and what doesn't yet: [STATUS.md](STATUS.md)
- Plan: [docs/PLAN.md](docs/PLAN.md)
- Updates and signing: [docs/UPDATES.md](docs/UPDATES.md)
- Licences of the 3D models, animations and fonts: [ASSET_LICENSES.md](ASSET_LICENSES.md)

## For developers

Needs Node 20 or newer.

| Command | What it does |
|---|---|
| `npm install` | Install the packages |
| `npm run dev` | Run the app at http://localhost:3000 |
| `npm run test:all` | Types, lint and unit tests |
| `npm run build:mobile` | The static build that goes into the APK |
| `npm run e2e` | Taps through the phone build in Edge or Chrome and exports a video |
| `node scripts/shots.mjs <folder>` | Draws a story to a sheet of pictures |

| Folder | What is in it |
|---|---|
| `src/lib/story` | The story format, the text reader and editing |
| `src/lib/engine` | People, places, camera, light: `Stage.draw(time)` draws any moment |
| `src/lib/audio` | Music, sound effects and mixing |
| `src/lib/local` | Storage on the device and the MP4 export |
| `src/components` | The screens |
| `android` | The Android app around the web build |
| `tools` | How the people, animations and places were made |
