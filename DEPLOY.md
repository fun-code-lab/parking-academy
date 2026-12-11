# Deploying Parking Academy

Parking Academy is a static website: there is no server code and no database.
Deploying it means building it and copying the `dist` folder to any web server.
[Node.js](https://nodejs.org/) 24 is needed only to build.

## Build

From the project folder:

```powershell
npm ci
```

```powershell
npm run build -- --base=./
```

The result is in `dist`. With `--base=./` all paths are relative, so the game
works at the root of a domain or in a subfolder.

Vite warns that one chunk is larger than 500 kB. That is the 3D driver view,
loaded only when first used; it is not an error.

## Try the build locally

```powershell
npm run preview
```

Open `http://localhost:4173`.

## Publish

Copy the contents of `dist` to your host.

| Host                              | What to do                                                     |
| --------------------------------- | -------------------------------------------------------------- |
| Nginx, Apache, IIS                | Copy the contents of `dist` into the public folder             |
| Netlify, Vercel, Cloudflare Pages | Connect the repository: command `npm run build`, output `dist` |
| GitHub Pages                      | Use the included workflow (below)                              |

Opening `dist/index.html` by double-clicking **does not work**: browsers block
JavaScript modules loaded from `file://`. A web server is required.

## GitHub Pages

The workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
publishes the game on every push to `main`. It can also be started by hand from
the repository's **Actions** tab. It runs lint, the unit tests and the build,
and publishes only if they all pass. The browser (end-to-end) tests run
separately in the CI workflow and do not block publishing.

### One-time setup

1. In the repository on GitHub, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Merge your changes into `main`.

The address is `https://<owner>.github.io/<repository>/`. The workflow run shows
the exact link.

### Cost and limits

- Free for public repositories. Private repositories need a paid GitHub plan.
- The published site is public.
- GitHub documents soft limits of about 1 GB per site and 100 GB of traffic a
  month, and does not intend Pages for commercial services. Check GitHub's
  current terms.

## Good to know

- The game makes no external requests, but it is not installable: the browser
  loads it from the server each time.
- Progress and settings are stored in each player's browser, tied to the site's
  address. Moving to another domain starts players from zero.
