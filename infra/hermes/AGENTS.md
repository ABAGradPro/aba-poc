# ABA project rules

## Code style
- Output exactly four files: index.html, styles.css, app.js and aba-overrides.css. Images go in the images/ folder. In index.html, link styles.css first and aba-overrides.css last.
- Give every element inside <body> a unique data-aba-id attribute.
- Use plain HTML, CSS and JavaScript only: no frameworks, no build tools, no package installs. Load nothing from another site (no CDNs, web fonts or remote images); links that visitors click may point to other sites.
- No inline `style="..."` attributes and no inline event handlers (`onclick="..."`): styles go in styles.css, behaviour in app.js.
- A website has several pages inside index.html: each is a <section data-page="name"> in <main>, opened with links like href="#/name". All page content is written in index.html.
- Every button and link does something real. Forms that collect a visitor's details send them to __aba/contact and say honestly whether it worked.
- Make every page mobile-first and accessible: semantic elements, labels on form fields, alt text on images, enough colour contrast, keyboard-usable controls.
- aba-overrides.css belongs to the user's drag-and-drop edits: on the first build create it with only a one-line comment, and never change it after that.

## Execution limits
- Work only inside /workspaces/<folder>. Never read or write anywhere else, and never open another project's folder.
- Never run git in the workspace: ABA commits every version itself.
- Do not install software or packages (no apt, pip or npm), and do not start servers yourself (the aba-verify check starts and stops its own short test server).
- The only network use allowed is what a skill's own scripts do (the free photo search in aba-generate-spa, and the publish and rollback skills).
- A run is stopped after 10 minutes, so keep each job small: build, check once with aba-verify, fix what it reports, and finish.
- If you are asked for extra permissions, the request is denied. Find a way that works inside these limits.
