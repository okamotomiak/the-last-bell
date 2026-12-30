# The Mac app

The game in a window of its own, from the files in `mac/`. It is an [Electron](https://www.electronjs.org) app that holds no game: it fetches the newest one when it opens.

## Install

1. Open the [Mac app release](https://github.com/okamotomiak/the-last-bell/releases/tag/mac-app), signed in to GitHub. Take the zip that ends in `apple`, or `intel` for a Mac from before late 2020.
2. Open the zip and move **The Last Bell** to Applications.
3. Open it. macOS says it cannot check the app, since it carries no paid Apple signature. Choose **Done**, then **System Settings → Privacy & Security → Open Anyway**. This is once only.
4. The app uses the GitHub login of `gh` or `git` on that Mac if there is one. Otherwise it asks for a key: choose **Make a key on GitHub**, give it **Only select repositories → the-last-bell** with **Contents: Read-only**, and paste it. macOS keeps it encrypted. It is only ever sent to GitHub.

The first start fetches about 415 MB. Saves are in `The Last Bell Saves` in your home folder, the same ones `npm run dev` uses. Saves kept inside a browser, from the built game, do not come along.

## Updates

A push to `main` that touches the game starts `.github/workflows/mac-app.yml`. It builds the game, packs it (`mac/packs.mjs`) and adds what is new to the release `mac-app` (`mac/publish.mjs`). It does not run the tests. A few minutes later the app finds it:

- When it opens, it fetches what changed and then starts. **Play now, update later** skips the wait. Without a network it plays what it has.
- While open it looks every 15 minutes, fetches quietly and changes nothing until it is opened again. **The Last Bell → Restart to Update** does that at once.

A pack holds up to 24 MB of files that change together and is named after its contents. A change to the code costs about 12 MB. An update is used only when all of it has arrived. The release keeps the last three builds.

GitHub includes a monthly allowance of build minutes for a private repository. If it runs out, updates wait until the next month.

## Change the app itself

Anything in `mac/` that runs inside the app, or `src/app/saves/route.dev.ts`, reaches players only with a new version in `mac/package.json`. The workflow then makes new zips on a Mac, opens one to see that it works, and adds them. The app cannot replace itself: it shows **Get the New App…** in its menu.

```bash
cd mac && npm install && npm start   # opens the app with the published game
npm run package                      # makes both zips in mac/dist, on a Mac
python3 icon.py                      # draws the icon again
```

`BELL_DATA`, `BELL_SAVES`, `BELL_LOGIN` and `BELL_API` point it at other folders, a login and a stand-in for GitHub. `tests/mac-app.test.ts` covers packing, fetching and answering files.
