---
name: check-in-vscode
description: Check a change to the SuperOffice Tools extension in a real VS Code with a real SuperOffice sign-in, by starting VS Code Insiders as an Extension Development Host beside the maintainer's own VS Code and driving it over the DevTools protocol. Use for a PR's manual checks, or when asked to confirm that a change works in VS Code rather than only in tests.
---

# Check a change in VS Code Insiders

Unit tests (`vp test`) never load the extension in VS Code. This skill runs the extension from
your checkout in **VS Code Insiders**, signs in to a real SuperOffice tenant, and drives the
window from the shell with `cdp.mjs`. The maintainer works in VS Code Stable, which stays open:
sign-in returns to the edition that started it, so the two do not interfere.

## Rules

- Run it before opening a PR (see "Manual checks in VS Code" in `AGENTS.md`), or when the
  maintainer asks. Say which checks you will run.
- Checks that only read (sign-in, listing, opening a script, diffs) need no further approval.
  Anything that writes to the tenant (upload, save, delete, create) needs the maintainer's yes
  first, naming what will change.
- Never type credentials. Sign-in normally completes from the maintainer's browser session. If
  SuperOffice asks for a user name, password or code, stop and ask the maintainer to finish it
  in the browser.
- One Insiders instance at a time. If `pgrep -af '^/usr/share/code-insiders/code-insiders'`
  shows one, ask before starting another or closing it: it may be the maintainer's or another
  session's.
- Report what you checked and what you saw (notification texts, `state` output), and tick only
  those boxes in the PR.

## What this machine already has

- VS Code Insiders at `/usr/bin/code-insiders`. Its `vscode-insiders://` link handler is
  registered with the desktop, which only the installed package does (not a portable download).
- `"window.dialogStyle": "custom"` in `~/.config/Code - Insiders/User/settings.json`, so VS Code's
  modal dialogs are drawn in the page and `cdp.mjs click` can press their buttons. It is
  application-wide, so it does not work from a profile's settings.
- `test-workspace/.superoffice/.suo` in the main checkout names the tenant and environment
  (`Cust31038` on `sod`), so sign-in skips both pickers. The file is git-ignored: a new worktree
  does not have it, so open the main checkout's `test-workspace`, or copy `.suo` into yours.

## Start the window

From the root of the checkout or worktree you are checking:

```bash
vp run vscode:bundle
```

```bash
SKILL_DIR="$PWD/.claude/skills/check-in-vscode"; export XDG_OPEN_LOG="$SCRATCH/xdg-open.log"; (PATH="$SKILL_DIR/bin:$PATH" setsid code-insiders --profile superoffice-tools-test --remote-debugging-port=9334 --extensionDevelopmentPath="$PWD/packages/vscode-extension" /home/ejfasting/git/ejfasting/superoffice-tools/test-workspace > "$SCRATCH/insiders.log" 2>&1 &)
```

Set `SCRATCH` to your scratchpad directory first (it holds the logs). Wait about 15 seconds, then
`curl -s localhost:9334/json` lists a page titled `[Extension Development Host] …`.

- Insiders' default user-data folder is required: the desktop hands `vscode-insiders://` links
  to the instance on it, so a separate `--user-data-dir` never receives the sign-in.
  `--profile` keeps the test's settings and extensions apart instead.
- `setsid` and the subshell keep the window running after the shell command ends.
- The `xdg-open` wrapper in `bin/` logs every link VS Code opens, such as the authorize URL.

## Drive it

```bash
node .claude/skills/check-in-vscode/cdp.mjs state
```

`cdp.mjs` connects to the window on port 9334. Its actions are listed at the top of the file:
`state`, `command <title>`, `click <name>`, `key <key>`, `type <text>`, `eval <expression>`,
`shot <file.png>`. Read a screenshot with the Read tool to see the window.

- `click` finds an element by its exact `aria-label` or text, and presses it with real mouse
  events. Prefer it to coordinates and CSS classes, which change between VS Code releases.
- Webviews (the Explorer, details and request tabs) are separate targets. Pick one with
  `CDP_TARGET=<part of its vscode-webview:// URL>`; `curl -s localhost:9334/json` lists them.
- Quick picks close when focus leaves the window. Run the steps for one quick pick in quick
  succession.

## Sign in

Secret storage is shared by every profile of the installation, so the window may start signed
in from an earlier run, and **Authenticate with SuperOffice** then does nothing visible. Sign
out first:

```bash
node .claude/skills/check-in-vscode/cdp.mjs click Accounts
node .claude/skills/check-in-vscode/cdp.mjs click "Cust31038 (ejfasting)"
node .claude/skills/check-in-vscode/cdp.mjs click "Sign Out"
node .claude/skills/check-in-vscode/cdp.mjs state
node .claude/skills/check-in-vscode/cdp.mjs click "Sign Out"
```

The account's name is in the Accounts menu (`state` does not show menus; use `eval` or a
screenshot). The second **Sign Out** is the confirmation dialog. Then:

```bash
node .claude/skills/check-in-vscode/cdp.mjs command "Authenticate with SuperOffice"
node .claude/skills/check-in-vscode/cdp.mjs click Allow
```

**Allow** answers VS Code's question whether the extension may sign in; it only comes after a
sign-out. Wait about 10 seconds. Sign-in worked when `state` lists the notification
`Signed in to Cust31038.` The authorize URL in `$XDG_OPEN_LOG` shows what was sent: the
`state` is a nonce, a dot and the callback link in base64url
(`vscode-insiders://ejfasting.superoffice-tools/?windowId%3D1`).

## Close it

Find the main process and stop it by PID:

```bash
pgrep -af '^/usr/share/code-insiders/code-insiders --profile'
```

```bash
kill <pid>
```

Do not use `pkill -f` with a pattern: it also matches the shell running the command and kills
it.
