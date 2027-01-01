# SocialStudio

A local-first creative workspace for content planning, design, feed previews, video editing, and campaign planning. This portable source export is based on the published version 12 and includes the installable PWA.

## Run it locally

All application files are at the repository root. No build or package installation is required.

```sh
python -m http.server 8000
```

Open http://localhost:8000 in a browser. Do not open index.html directly from the file manager: service workers and some media APIs need an HTTP or HTTPS origin. Stop the server with Ctrl+C.

## Deploy

Use any static HTTPS host. Upload the entire repository content (excluding .git). For GitHub Pages, configure Pages to deploy from the main branch and / (root), if Pages is available to your repository. The manifest, app icons and service worker are relative to the deployment's directory, including GitHub Pages project subpaths. No paid server or API key is configured.

## Features and limitations

- Workspace, drafts, calendar, feed previews, marketing planning, reel editor, and image layout editor.
- Optional browser-local AI assistant and image-model generation. Large model downloads, compatible browsers/hardware, and network access may be required. The full model inference was not verified in the original preview. Template features are distinct from AI features.
- Image generation is intended for landscapes, objects, interiors, food, plants, animals and abstract art; model output is locally reviewed.
- Instagram and LinkedIn integration is not active. This application does not log in to social networks or publish posts.
- Workspace data is stored locally in the visitor's browser; moving to a different website origin does not automatically migrate that data. There is no cross-device sync or user-account backend. Download/export any important content first.
- The PWA can be installed through compatible browsers. Offline app shell support is included; full offline behavior and native-device installation need further testing. There are no native App Store or Google Play builds.

## Source

This export includes the app's original source, design assets and web app icons. It deliberately excludes the previous hosting project's private configuration, credentials, git metadata and visitor data. No open-source license is assigned by this export; the repository owner can choose one. Third-party model/runtime dependencies keep their respective license terms.
