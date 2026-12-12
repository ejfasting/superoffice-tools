# SuperOffice Tools (VS Code Extension)

SuperOffice Tools adds a dedicated SuperOffice view container to VS Code and provides commands for authenticating and working with Scripts and Extra Tables in SuperOffice.

> [!NOTE] Works towards SOD and is under development, suggestions welcome!

## Getting started

1. Open the SuperOffice container in the Activity bar and click login.
   Sign-in opens SuperOffice in your browser and returns to the editor you started it from: VS Code, VS Code Insiders, VSCodium, Cursor, Windsurf, Positron, a desktop remote (SSH, WSL, containers) or vscode.dev. Other browser-based editors, such as GitHub Codespaces in the browser or a self-hosted code-server, are not supported yet.
2. After authenticating, the Explorer shows your scripts and extra tables. Select an item to open its details in an editor tab.

## VS Code contributions

This extension contributes the following functionality via the VS Code API.

### Activity Bar container and views

The extension adds a SuperOffice container to the Activity Bar with these views:

- Explorer (ejfasting.view.explorer), a webview built with React
  - Visible when authenticated: superoffice.isAuthenticated
  - Scripts tab: the script folder tree. Selecting a script opens its details in an editor tab; hover a script or folder to download it.
  - Extra Tables tab: every extra table with its field count. Selecting a table opens its fields (name, type, description) in an editor tab.
  - API tab: the SuperOffice REST WebAPI endpoints, grouped by resource, with their HTTP method and path. Selecting an endpoint opens a request tab (see below). The filter matches every word against the method, path, summary and group, for example `get contact`.
  - The filter box filters the current tab. The Refresh button in the view title fetches the data again.

#### Request tabs (WebAPI tester)

A request tab tests one endpoint against the tenant you are signed in to, with your access token:

- Fill in path, query and header parameters. Names, types, descriptions and required flags come from SuperOffice's Swagger definitions. Optional headers such as `SO-Language` are under Headers.
- Endpoints that take a JSON body start with a skeleton built from the schema. Reset restores it and Format pretty-prints it.
- Send (or Ctrl+Enter) sends the request. Requests that may change data (anything but GET) ask for confirmation first, since the tenant may be production.
- The response shows the status, time and size, the body as a collapsible JSON tree or raw text, and the headers. Copy copies the body, and Open in editor opens all of it in an editor tab. Bodies over 1 MB are cut in the tab, so open them in an editor.
- Errors (4xx/5xx, network, expired session) are shown in the tab. A 401 or an expired session signs you out, as for every other request, and request tabs close when you sign out or switch tenant.

The endpoint definitions are bundled with the extension, from the `@ejfasting/webapi-spec` package. They are refreshed from docs.superoffice.com when the extension is packaged or published.

#### Welcome and login experience (when not authenticated)

When you are not authenticated, the an empty View shows a welcome message and a Login link that runs:

- Login -> command:ejfasting.authenticate

### Commands

You can run these from the Command Palette:

- Authenticate with SuperOffice (ejfasting.authenticate)
- SuperOffice: Refresh (ejfasting.explorer.refresh), when signed in

These run from the Explorer and its context menus, so they are hidden from the Command Palette:

- View Script Details (ejfasting.script.viewDetails)
- Download Script (ejfasting.script.download)
- Download Script Folder (ejfasting.script.downloadFolder)
- View Extra Table (ejfasting.extraTable.viewDetails)
- SuperOffice: Open WebAPI Endpoint (ejfasting.api.openEndpoint)
- Show Changes (ejfasting.changes.showChanges)
- Open File (ejfasting.changes.openFile)
- Discard Changes (ejfasting.changes.discard)
- Upload to SuperOffice (ejfasting.changes.upload)
- Upload All Changes to SuperOffice (ejfasting.changes.uploadAll)
- Force Upload to SuperOffice (ejfasting.changes.forceUpload), in the title bar of a conflict diff

### Context menus

In the Explorer's Scripts tab, right-clicking an item shows:

- For script items: Download Script
- For folder items: Download Script Folder (includes subfolders)

### Changes tab

The Explorer's Changes tab lists the downloaded scripts whose local file differs from what was last downloaded from the SuperOffice tenant. Once the Explorer has been opened, the SuperOffice icon in the activity bar shows how many there are. Like the rest of the Explorer, the tab is shown while you are signed in.

- Click a script to open a diff between the downloaded version and the local file (Show Changes).
- Hover a script, or right-click it, for Open File, Discard Changes (restores the downloaded version) and Upload to SuperOffice.
- Upload All, above the list, uploads every changed script after one confirmation, and ends with a summary of what was uploaded and what was skipped.
- The filter at the top of the Explorer also filters this list.

#### Uploading

Upload sends the local file's code to the script it was downloaded from, after asking. It names the tenant, since that may be production.

- Save the file first: Upload sends what is on disk.
- A script is only uploaded to the tenant it was downloaded from. Sign in to that tenant to upload it.
- Scripts downloaded with an older version of the extension do not record where they came from. Download them again to upload them; this replaces the local file, so keep a copy of your edits.
- If the script was changed in SuperOffice after you downloaded it, nothing is uploaded. Show Diff opens the code in SuperOffice now next to your local file, where you can merge by hand. Force Upload, in the diff's title bar, then overwrites SuperOffice with your local version. If the script changes in SuperOffice again while the diff is open, Force Upload refreshes the diff and uploads nothing.
- TypeScript is checked by SuperOffice. If it has an error, the message shows the line (Go to Line), and the script stays in the Changes tab.
- After an upload, the code SuperOffice saved becomes the new downloaded version, and the script leaves the Changes tab.

## Troubleshooting

- If the SuperOffice views are not visible, ensure you have authenticated successfully.
- If you remain in the Empty View, re-run Authenticate with SuperOffice from the Command Palette.

## Feedback and contributions

Please file issues or contribute PRs in the repository:
https://github.com/ejfasting/superoffice-tools
