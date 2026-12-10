# Sajal Sajjad · The Codeartist's Daydream

A playful, surreal, scroll-driven 3D portfolio. Plain HTML/CSS/JS with Three.js loaded from a CDN, so there's **no build step**.

```
index.html        all content, as semantic HTML (readable without WebGL)
css/style.css     palette, type, layout, calm mode, source mode
js/main.js        loader, scroll mapping, hover wiring, calm toggle, easter egg
js/world.js       the 3D world (lazy-loaded; every object is procedural)
favicon.svg
CREDITS.md
```

## Run it locally

ES modules need a local server (opening the file directly won't work):

```bash
cd sajal-portfolio
python3 -m http.server 8000      # or: npx serve .
```

Then open http://localhost:8000. You need an internet connection, because Three.js and the fonts come from jsDelivr.

## Deploy for free

**GitHub Pages**
1. Create a repo (for example `codeartist-ss.github.io` for a root site, or any name for a project site).
2. Push the contents of this folder to the `main` branch.
3. In the repo, go to Settings → Pages → Source: "Deploy from a branch" → `main` / `(root)` → Save.
4. The site goes live at `https://codeartist-ss.github.io/` (or `/<repo-name>/`). All paths are relative, so both URL forms work. The empty `.nojekyll` file stops GitHub from processing the files.

**Vercel**
1. Import the repo at vercel.com/new.
2. Framework preset: **Other**. Leave the build command empty and set the output directory to `.` (the root).
3. Click Deploy.

## Optional: make it fully self-contained

To avoid relying on the CDN, download `three.module.min.js` (three@0.170.0) into `vendor/` and change the import map in `index.html` to `"three": "./vendor/three.module.min.js"`. The fonts can also be self-hosted the same way, using the Fontsource packages.

## How it works

- **Scroll → camera.** Every element with `data-stop` is a camera stop. `main.js` turns the scroll position into a float index between stops, and `world.js` eases the camera along it. Stop positions live in `STOP_POS` at the top of `world.js`.
- **Performance.** Clay-like matcap materials are generated on a canvas, so there are no lights or textures to download. Repeated things (clouds, drips, pixels, path beads, skill blocks, rain) use instancing. The pixel ratio is capped at 1.75 on desktop and 1.5 on phones, only nearby rooms are drawn and animated, rendering stops while the tab is hidden, and the 3D module loads only after the page content is up.
- **Mobile.** Objects sit above the panels and the scene uses fewer instances. Exhibits wake up automatically when scrolled into view, instead of on hover.
- **Accessibility.** All content is semantic HTML. The canvas is decorative (`aria-hidden`). `prefers-reduced-motion` turns on **Calm mode** (still scenes that crossfade, with no flying, bobbing or cursor effects), and a toggle in the top bar lets anyone switch it. There's also a skip link, visible focus styles and AA-contrast text. Without WebGL or JavaScript, the page falls back to a flat pastel version.
- **Easter egg.** Type `codeartist` anywhere, or tap the `// codeartist` handle in the hero 5 times. The world switches to "source mode": everything turns into wireframe and the panels show code-style headings. Do it again to repaint.

## Adding pictures

1. Put the image files in the `assets/` folder (JPG or WebP, ideally under 300 KB each).
2. **Portrait:** in `index.html`, replace the whole `<figure class="placeholder placeholder--photo">…</figure>` with
   `<img class="photo" src="assets/sajal.jpg" alt="Portrait of Sajal Sajjad" width="320" height="400">`
3. **Project screenshots:** replace each `<figure class="placeholder placeholder--shot">…</figure>` with
   `<img class="shot" src="assets/centrella.jpg" alt="Centrella admin dashboard" loading="lazy" width="1200" height="675">`
   (change the file name and alt text for each project).
4. File names are case-sensitive on GitHub Pages, so `Sajal.JPG` and `sajal.jpg` are different files.

## Placeholders to fill in

1. **Tagline:** the hero uses "FinTech student who codes, designs, researches and leads." Two alternatives are in an HTML comment above it.
2. **Social preview image:** `og:image` in `<head>`. Add `assets/og-image.png` (1200×630).
3. **Site URL:** `og:url` in `<head>`. Set it to the deployed address.

The portrait, all six project screenshots and the three artworks are in `assets/`.
