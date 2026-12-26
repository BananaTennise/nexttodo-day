# Developing

[简体中文](DEVELOPMENT.md)

This repository is the code of "Day", a [NextTodo](https://github.com/JunieXD/NextTodo) plugin written with TypeScript and Vite.

`README.md` and `README.en.md` are for users: they go into the plugin's package and show in NextTodo's install dialog and the plugin's details, in the interface's language, under the screenshots in `plugin.json` (`screenshots`). This file is for developers and isn't packed. The components and theme variables are in [Rules](https://juniexd.github.io/NextTodo/en/guide/plugins#rules) on the website, and `npm run check -- --strict` checks them.

## Getting started

You need Node.js 22.12 or later.

1. On GitHub, click "Use this template" to make your own repository, and clone it.
2. Edit `plugin.json`: the name, description, author, categories, permissions and pages. VS Code suggests and checks its fields. In `LICENSE`, replace `[year]` and `[your name]` with the year and your name, or releasing fails; if the plugin includes code, images or data by others, say in this file where they come from and their licenses.
3. `npm install`, then `npm run build`, which makes `dist/plugin.zip`.
4. In NextTodo, pick it in Settings → Plugins → Add plugin → Install from file to see it.
5. To see your changes as you write: `npm run dev`, then turn on Developer mode in Settings → Plugins on the web or in the desktop app; it reloads a few seconds after you change the code. After changing `plugin.json`, build and install from the file again; on a phone, do that after every change.

The pages are `index.html` and `src/`: the timeline page is `index.html`, `src/main.ts` and `src/style.css`; the dialog that edits an existing event is `edit.html`, `src/edit.ts` and `src/edit.css`; the routine dialog is `routine.html`, `src/routine.ts` and `src/routine.css`; all are opened with `nt.ui.dialog` from the page. Adding an event does not use a dialog: holding an empty spot on the timeline for 0.25 seconds shows a translucent selection, a hint and the exact start and end times on both sides, dragging changes the duration, and releasing slides up an "Add event" sheet inside the timeline page; confirming creates the task with one `nt.apply`. Existing event blocks have drag handles on their top and bottom edges: hold the top edge for 0.25 seconds before dragging to change the start time, or hold the bottom edge for 0.25 seconds before dragging to change the end time; holding an edge shows the exact times in the left gutter; holding the middle for 0.25 seconds before dragging moves the whole block. A short tap without moving still opens the edit dialog. The displayed height of one hour is `hourHeight` (the default `HOUR` is 64px): while two fingers pinch on the timeline, it scales with their distance between 64 and 192px, anchored on the minute under the fingers so that minute stays under them; only the layout is rebuilt and repainted and no task data is written. The scale stays after release, and shrinking back to 64px restores the default display. On opening today, the page scrolls to the current time only once: the preferred position is 35% down the viewport; when the page has less scroll distance left, it stops at the real end of the document instead of adding bottom padding (the timeline always keeps only its fixed 24px bottom margin). If the current time is inside folded routine hours, it aims at the start of the next visible span, or at the end of the timeline at night. The routine lives in `nt.storage` under the `routine` key (`src/settings.ts`) as `{ "wake": "07:00", "sleep": "23:00", "fold": false }`; when folded, a routine period with no tasks is left out entirely; if there are tasks in the morning routine hours, only the part before the earliest start is folded, and if there are tasks in the evening routine hours, only the part after the latest end is folded; a note below the time grid names the folded ranges. Build the interface with the components NextTodo puts into the page (`<nt-button>`, `<nt-row>`, `<nt-time>` and others) and the theme variables starting with `--nt-`: it then follows NextTodo's theme, light or dark and text size.

## Releasing

The repository needs to be public for others to install from GitHub.

1. Change `version` in `plugin.json` and commit; keep `package-lock.json` and commit it too, as releasing installs from it.
2. Tag and push; the tag's message is what's new: `git tag -a v1.0.1 -m "Fixed …"`, `git push origin v1.0.1`.
3. GitHub Actions checks it and makes a Release with `plugin.zip`. Anyone can then install it by pasting the repository's address in Add plugin, and it updates itself daily.
4. To be on the community list, before tagging update to the newest check tool with `npm i -D @nexttodo/plugin@latest` (the list checks with the newest, and its rules grow), publish once `npm run check -- --strict` has nothing to say, then open a PR to [nexttodo-plugins](https://github.com/JunieXD/nexttodo-plugins).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Builds again whenever a file changes, for NextTodo's developer mode at `http://127.0.0.1:5174` |
| `npm run build` | Checks the types and makes `dist/plugin.zip` |
| `npm run check` | Checks the package; with `-- --strict` it also fails on what goes against the rules for plugins, as the community list checks |
