# console-modern

A replacement web console for SCTGDesk: Vue 3, Vite, Tailwind CSS 4, light and dark
theme (follows the system, switchable), German UI.

It covers what the built-in console does — devices, users, groups, personal and
shared address books with tags and access rules — plus device search, online state
from the client heartbeat, and "add to address book" straight from the device list.

## Staying close to upstream

This folder only adds files. Nothing upstream is modified, so merging upstream is
conflict-free:

```sh
git remote add upstream https://github.com/sctg-development/sctgdesk-server.git   # once
git fetch upstream
git merge upstream/tcpserver-master-build
```

The API client is **not copied**. `@api` points at upstream's generated client in
`../console/src/api`, so regenerated endpoints and models arrive with the merge.
`npm run build` type-checks this project strictly and ignores the known type errors
inside the generated client (see `scripts/typecheck.mjs`).

Known quirk handled here: the generated `AbTagRenameRequest` names its field `_new`,
the server expects `new`.

## Develop

```sh
npm install
SCTGDESK_URL=http://<server>:21114 npm run dev   # proxies /api to a running server
```

## Deploy

`npm run build` produces static files in `dist/`. Serve them with any web server and
proxy `/api/` to hbbs on port 21114, with an SPA fallback to `index.html`:

```nginx
location /api/ { proxy_pass http://127.0.0.1:21114; }
location / { try_files $uri /index.html; }
```

To serve it under a sub-path (for example to replace the embedded console at `/ui/`),
build with `CONSOLE_BASE=/ui/ npm run build`.

The console talks to admin endpoints. Keep it off the public internet and expose only
the client paths there.
