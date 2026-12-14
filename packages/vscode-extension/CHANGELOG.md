# Changelog

All notable changes to SuperOffice Tools are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Changed

- CRMScript highlighting now follows the language's own keywords and colours built-in types, calls, numbers and operators.
- Signing in from a folder that was signed in to a tenant before goes straight to that tenant, without SuperOffice asking you to pick one.
- Signing in from a folder that was signed in before no longer asks you to pick the environment (sod or online).

### Fixed

- Signing in works in VS Code Insiders and other VS Code editions.
- Symbolic links in a workspace folder can no longer make Discard, Upload or Download read or write files outside the folder.
- The CRMScript editor reports assigning a value of the wrong type, such as text or an Integer to a Float variable, and no longer reports comparing two different classes as an error.
- The CRMScript editor no longer shows an error about `AppointmentPrivate` in the built-in library when you open a script.

## [0.4.0] - 2026-12-12

### Added

- Upload changed scripts to SuperOffice from the Changes tab, one at a time or all at once. If a script was changed in SuperOffice after you downloaded it, the upload stops and Show Diff lets you compare, merge and then Force Upload.

### Changed

- Local changes to downloaded scripts are listed in a new Changes tab in the SuperOffice explorer instead of in the Source Control panel. Click a script to see its changes; hover or right-click it to open the file or discard the changes. Once the explorer has been opened, the sidebar icon shows how many scripts changed.

## [0.3.0] - 2026-12-11

### Added

- The script details tab shows the script's source code, and the access key can be edited.

### Changed

- Downloading a script folder shows a progress bar with the script being downloaded, and can be cancelled.
- The WebAPI tester scrolls to the response when a request finishes.

### Removed

- The Returns HTML output option in the script details tab.

## [0.2.2] - 2026-12-11

### Added

- The extension's Marketplace page has a Changelog tab that lists what changed in each release.

## [0.2.1] - 2026-12-11

### Added

- Create a script from the Scripts tree, and edit a script's name, description, include ID and HTML output setting in its details tab.
- The Scripts tree shows SuperOffice's script folders under `#Scripts`, with the number of items in each folder.

### Fixed

- Downloading a CRMScript script no longer writes an empty file.

## [0.2.0] - 2026-12-10

### Added

- CRMScript language support: syntax highlighting, error checking and `#include` of other scripts.
- A WebAPI tester: the API tab lists the SuperOffice REST endpoints, and a request tab sends a request to your tenant and shows the response.
- Notifications that ask you to refresh or sign in have a **Refresh** or **Sign in** button.
- Problems that used to be ignored silently are logged in Output → SuperOffice.

### Changed

- The Scripts and Extra Tables views are now one Explorer view with tabs and a filter. Selecting a script or an extra table opens its details in an editor tab.

### Fixed

- When your SuperOffice session expires, you are signed out with one message instead of seeing failed requests.
- Signing in works when two sign-ins run at once, and ignores links that belong to another sign-in.
- The extension starts when no folder is open.
- Downloading a script refuses folder names that would write outside the workspace.
- A workspace cloned from someone else can no longer make **Discard Changes** read or write files outside the workspace.
