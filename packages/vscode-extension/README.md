# SuperOffice Tools (VS Code Extension)

SuperOffice Tools adds a dedicated SuperOffice view container to VS Code and provides commands for authenticating and working with Scripts and Extra Tables in SuperOffice.

> [!NOTE] Works towards SOD and is under development, suggestions welcome!

## Getting started

1. Open the SuperOffice container in the Activity bar and click login.
2. After authenticating, the Explorer shows your scripts and extra tables. Select an item to open its details in an editor tab.

## VS Code contributions

This extension contributes the following functionality via the VS Code API.

### Activity Bar container and views

The extension adds a SuperOffice container to the Activity Bar with these views:

- Explorer (ejfasting.view.explorer), a webview built with React
  - Visible when authenticated: superoffice.isAuthenticated
  - Scripts tab: the script folder tree. Selecting a script opens its details in an editor tab; hover a script or folder to download it.
  - Extra Tables tab: every extra table with its field count. Selecting a table opens its fields (name, type, description) in an editor tab.
  - The filter box filters the current tab. The Refresh button in the view title fetches the data again.

#### Welcome and login experience (when not authenticated)

When you are not authenticated, the an empty View shows a welcome message and a Login link that runs:

- Login -> command:ejfasting.authenticate

### Commands

You can run these from the Command Palette:

- Authenticate with SuperOffice (ejfasting.authenticate)
- SuperOffice: Refresh (ejfasting.explorer.refresh)

These run from the Explorer and its context menus, so they are hidden from the Command Palette:

- View Script Details (ejfasting.script.viewDetails)
- Download Script (ejfasting.script.download)
- Download Script Folder (ejfasting.script.downloadFolder)
- View Extra Table (ejfasting.extraTable.viewDetails)

### Context menus

In the Explorer's Scripts tab, right-clicking an item shows:

- For script items: View Script Details, Download Script
- For folder items: Download Script Folder (includes subfolders)

### Source Control (SCM) integration

The extension registers the superoffice SCM provider which VS Code will use to show inline/context actions for its resources:

- Discard Changes (ejfasting.scm.discardChanges)
- Open File (ejfasting.scm.openFile)

These appear in the Source Control view.

It compares the local file to what was last downloaded from the SuperOffice tenant and creates diffs.

## Troubleshooting

- If the SuperOffice views are not visible, ensure you have authenticated successfully.
- If you remain in the Empty View, re-run Authenticate with SuperOffice from the Command Palette.

## Feedback and contributions

Please file issues or contribute PRs in the repository:
https://github.com/ejfasting/superoffice-tools
