# App updates

Works the same way as videoEditor.

1. Code is pushed to `main` on GitHub.
2. GitHub Actions ([android.yml](../.github/workflows/android.yml)) checks it, builds a signed APK
   and puts it on the [Releases page](https://github.com/guru-1212/Reel-AI/releases) as version
   `1.0.<build number>`.
3. The app looks at that page when it opens, at most every 6 hours. If there is a newer version it
   shows a bar with **Update**.
4. Tapping **Update** downloads the APK in the phone's browser. Open it and Android installs it over
   the old version. Stories stay.

Android always asks before installing: an app from outside the Play Store can't update silently.

## One-time setup: three secrets

On GitHub, open **Reel-AI > Settings > Secrets and variables > Actions > New repository secret** and
add these, with the same values as in videoEditor:

| Name | Value |
|---|---|
| `KEYSTORE_BASE64` | The signing key file (`.p12`), as base64 text |
| `SIGNING_STORE_PASSWORD` | Its password |
| `SIGNING_KEY_ALIAS` | The key's name inside the file |

GitHub never shows a saved secret again, so the values can't be copied out of videoEditor's
settings. Take them from where the key file and password are kept.

To turn a key file into base64 text and copy it (PowerShell):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\signing.p12")) | Set-Clipboard
```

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
