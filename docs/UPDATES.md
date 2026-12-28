# App updates

Works the same way as videoEditor.

1. Code is pushed to `main` on GitHub.
2. GitHub Actions ([android.yml](../.github/workflows/android.yml)) checks it, builds a signed APK
   and puts it on the [Releases page](https://github.com/guru-1212/Reel-AI/releases) as version
   `1.0.<build number>`. This link always downloads the newest one:
   https://github.com/guru-1212/Reel-AI/releases/latest/download/ReelStory.apk
3. The app looks at that page when it opens, at most every 6 hours. If there is a newer version it
   shows a bar with **Update**.
4. Tapping **Update** downloads the APK in the phone's browser. Open it and Android installs it over
   the old version. Stories stay.

Android always asks before installing: an app from outside the Play Store can't update silently.

## One-time setup: three secrets

ReelStory has its own signing key, separate from videoEditor's. The key and its password are kept in a
private folder outside this project, with one text file for each secret.

On GitHub, open **Reel-AI > Settings > Secrets and variables > Actions > New repository secret** and
add these. The value is the whole content of the file:

| Name | File |
|---|---|
| `KEYSTORE_BASE64` | `KEYSTORE_BASE64.txt`: the signing key (`signing.p12`) as text |
| `SIGNING_STORE_PASSWORD` | `SIGNING_STORE_PASSWORD.txt` |
| `SIGNING_KEY_ALIAS` | `SIGNING_KEY_ALIAS.txt` |

GitHub never shows a saved secret again, so keep a backup of the folder somewhere safe and private.

- **Never lose or change the key.** Android refuses an update signed with a different key, and
  the app would have to be uninstalled first, which deletes its stories.
- **Never put the key or password in the project.** The repository is public.
- **Without the secrets** the build still runs, but makes a debug APK that is kept on the run's page
  in the Actions tab and is not released.

Nothing else needs setting. `GITHUB_TOKEN`, used to publish the release, is provided by GitHub, and
the version number comes from the build number.

## Good to know

- The repository must stay public: the app reads the releases list without signing in.
- A push that changes only `.md` files or `docs/` doesn't make a new version.
- On a computer the version is `dev`, and the app never looks for updates.
