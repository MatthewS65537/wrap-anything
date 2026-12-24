# Wrap Anything

Make a Wrapped-style recap of anything. Type in your own stats, pick a style, and get an animated 3D slide deck you can tap through, plus a rendered video and PNG slides to download. Slides and videos are rendered in the browser. Wraps are saved as you make them, to your own server or to the browser.

![Modern style](docs/modern.jpg)
![Classic style](docs/classic.jpg)

## What it does

- **A quick start.** The first visit opens a start screen with five examples, an empty wrap, and a way to open a saved file or a saved wrap. *New* brings it back.
- **Editor.** A cover (title, subtitle, who it's for, period), up to twelve stats, a closing line, and an optional note of up to 160 characters under it. The closing slide stays up longer when there is a note to read. Drag a stat by its handle to reorder it, or focus the handle and press up or down. Removing a stat can be undone. Each stat is one of four types:
  - **Number**: counts up from zero. Prefixes and suffixes like `$`, `k` or commas are kept.
  - **Percentage**: 0 to 100.
  - **Top list**: up to five ranked items.
  - **Word**: a word or short phrase.
- **My wraps.** Every wrap is saved by itself as you make it, and each new one, example, import and duplicate is separate. Open, rename, duplicate or delete them from *My wraps*; deleting can be undone. An example or empty wrap is saved once you change something. See [Saved wraps](#saved-wraps).
- **A 3D object for every stat.** Objects are chosen automatically so neighbouring slides differ, or you can pick one per stat:

  | | Modern | Classic |
  |---|---|---|
  | Number | Blocks, Marbles, Rings, Spiral | Coins, Abacus (set to the number), Hourglass, Armillary |
  | Percentage | Ring, Tube, Tiles (one per percent) | Dial, Decanter, Peg board (one per percent) |
  | Top list | Bars, Podium, Bubbles | Books, Candles, Chessmen |
  | Word | Pill, Letter block, Speech bubble | Wax seal, Quill, Open book |

- **Two styles.**
  - **Modern** takes after Packwise: Apple-system dark, Inter, glossy rounded blocks in the system palette with soft studio light.
  - **Classic** is a mahogany-and-parchment study: Cormorant Garamond and EB Garamond, brass coins and instruments, Roman numerals and ledger leaders.
- **Colour themes.** Pick one from the colour button next to the style switch.
  - **Modern**: Original (the Packwise blue), Christmas, New Year's Eve, Valentine's Day, Lunar New Year, Halloween and Autumn. Each recolours the studio and the 3D objects, sets their finish (gloss, satin or polished metal, with gold ribbons where it fits), and adds a drifting atmosphere: snow, gold and silver confetti, hearts, paper lanterns, embers or falling leaves.
  - **Custom (Modern)**: choose a main colour, a second colour and a background from curated swatches, any colour, or a hex code. The slide palette is derived from the two colours, and text and accent numbers adjust automatically to stay readable, including on light backgrounds.
  - **Classic**: Original, Christmas (green-lacquered wood, crimson wax and leather), New Year's Eve (ebony and silver), Valentine's Day (rosewood) and Lunar New Year (cinnabar lacquer and gold).
  - The theme is saved with the wrap: in the library, in downloaded JSON (`theme` and `custom`), and in share links.
- **Three formats**: Story 9:16 (1080 × 1920), Square 1:1 (1080 × 1080) and Wide 16:9 (1920 × 1080).
- **Live preview** with a scrubber. Editing a stat plays its slide in and holds on it.
- **Phones** get their own layout: the slide stays in view on top, with Edit, Look and Share below.
- **Full-screen deck**: tap or click the right side for the next slide and the left to go back, hold to pause, swipe, or use the arrow keys and space.
- **Video export**: renders frame by frame at 30 or 60 fps and encodes H.264 MP4 with WebCodecs. It falls back to VP9 WebM, then to real-time MediaRecorder on browsers without WebCodecs.
- **Slides export**: every slide as a full-resolution PNG, in one zip or one at a time. On phones that support it, videos and slides can go through the share sheet instead.
- **Share links**: *Copy link* packs the whole wrap into the URL fragment (deflated and base64url-encoded). The fragment never reaches a server, and nothing is stored. Links open a view-only player: anyone with one can watch the wrap and download it as a video or PNGs, rendered in their own browser, but can't edit it.
- **Import and export**: JSON (the same shape as *Download JSON*) or CSV.

### CSV format

A header row with `label` and `value` columns. `unit`, `caption`, `kind` (`number`, `percent`, `list` or `word`), `items` and `object` (an object id from `src/objects.ts`, such as `marbles`) are optional. Items look like `Name=12|Other=9`, and a row with items becomes a top list.

```csv
label,value,unit,caption,kind,items
Minutes listened,"48,213",min,That is 33 full days of music.,,
Songs you finished,87,%,You rarely skip.,percent,
Top artists,,,,list,Fred again..=1204|Bonobo=981|Jamie xx=760
Your listening mood,Nocturnal,,Your peak hour was 1 AM.,word,
```

## Saved wraps

Each change is written to the browser first, then to the library on the server, if there is one. The status in the top bar says where the open wrap is saved: *Saved*, *Saved in this browser only* when the server can't be reached, or *Not saved* with a way to save a file.

- **With `deploy/serve.py` and a data folder**, wraps are shared by every device that opens the studio, and survive cleared browser data. There are no accounts: anyone who can open the studio can open, change and delete every wrap in it, so keep it on a private network.
- **As plain static files**, or without a data folder, wraps are kept in the browser's local storage alone. Clearing the site's data deletes them.

**The same wrap on two devices.** A device with no unsaved changes picks up edits made elsewhere when you return to it, and every 20 seconds while it is open. If both changed the wrap, the version saved first keeps its place and the other is kept beside it as a new wrap, "(second version)". Edits beat deletes: a wrap deleted on one device and edited on another comes back.

**Where the data is.** One JSON file per wrap in `<data folder>/wraps/`. Files are replaced whole, so a crash leaves the old version or the new one. Deleted wraps stay in their files, marked `deleted`, for at least 30 days. To get one back by hand, remove the `deleted` field and add 1 to `rev`. The server takes at most 1,000 wraps of up to 64 KB each.

**Who can write.** Only the studio's own page: other websites are refused by origin, and the API answers only on `localhost` and `.ts.net` names. If you serve it under another name, add `--allow-host wraps.example.com`.

The public viewer has no library and never calls the API.

## How it works

One renderer (`src/render/Renderer.ts`) draws every frame into a single 2D canvas in three layers: a painted background, the 3D object from an offscreen Three.js canvas, then the type. The live preview, the full-screen deck, the PNG export and the video encoder all call the same `renderSlide(index, time)`, and every animation is a pure function of time. What you scrub is exactly what gets encoded, and export doesn't depend on how fast the machine is. The camera frames each object from its real outline, so it fills whatever space the slide's text leaves.

Frames are drawn only while something moves. With reduced motion turned on, slides fade in already at rest.

- `src/library.ts`: saved wraps, in the browser and synced with the server.
- `src/model.ts`: the wrap data model, examples, value parsing, CSV and JSON import, share-link encoding.
- `src/render/timeline.ts`: slide list, durations, easing, per-format layouts.
- `src/objects.ts`: the catalogue of 3D objects and the rules that assign them.
- `src/render/scenes/`: the 3D scenes for each style, built from primitives with procedural textures. There are no model or texture downloads.
- `src/render/shared.ts`: the one renderer the preview, the full-screen deck and the thumbnails share.
- `src/theme.ts`: colour presets, custom-colour palette and contrast maths.
- `src/render/ambient.ts`: the seasonal atmosphere layer, rendered in its own scene so it drifts across slide changes.
- `src/render/paint.ts`: backgrounds, paper and wood textures, and the typography for both styles.
- `src/export.ts`: WebCodecs + mp4-muxer / webm-muxer video, the MediaRecorder fallback, PNG zip.
- `src/ui/`: React editor, preview stage, full-screen player, export sheet, *My wraps*.
- `deploy/serve.py`: the static server and the library API. `deploy/test_serve.py` tests it.

## Run it

```sh
npm install
npm run dev            # studio at http://localhost:5173
npm run build          # studio, static files in dist/
npm run build:viewer   # view-only player for share links, static files in dist-viewer/
npm test               # library API tests (needs Python 3)
python3 deploy/serve.py --data ~/wrap-data   # serve dist/ on 127.0.0.1:8097 with a wrap library
```

Both builds are plain static sites, and the studio also works without `serve.py`. `VITE_SHARE_BASE` sets the URL that *Copy link* points at, for example the public address where `dist-viewer/` is hosted. Without it, links point back at the studio, which can also play them. Video export needs a secure context (HTTPS or localhost) for WebCodecs.

## Deployment on Matthew's box

- **Studio (tailnet only).** It lives in `/home/WrapAnything` on `ms65537-box`. `deploy/serve.py` is a standard-library server on `127.0.0.1:8097`, run by `deploy/wrap-anything.service` (installed in `/etc/systemd/system/` and enabled at boot). Tailscale Serve publishes it at `https://ms65537-box.tail779d6c.ts.net:8447/`, tailnet only. It's also a web shortcut in vpsOS.
- **Wrap library.** It's in `/var/lib/wrap-anything/wraps/`, which systemd creates for the service (`StateDirectory=`). It is outside the checkout and the build, so redeploys never touch it. Back it up and restore it with:

  ```sh
  sudo tar -czf wraps-$(date +%F).tgz -C /var/lib/wrap-anything wraps
  sudo tar -xzf wraps-2026-12-24.tgz -C /var/lib/wrap-anything   # no restart needed
  ```

  A browser that already holds a newer version of a restored wrap sends it back.
- **Share viewer (public).** `dist-viewer/` is published as the `wrap` site of the public-sites stack (VPS-Monitor `pubsites/`) on `public-host-box` (subvps-3). Its files live in `/root/srv/public/site/wrap/` in that box, and it's served at `https://public-host-box.tail779d6c.ts.net/wrap/` through Funnel, with no password. It's switched on and off, along with the kill switch, from the pubsites dashboard like any other public site. Only the player and its downloads are public: it has no editor and no library, makes no network requests, and only reads the wrap carried in the link.
- **Redeploy** after pushing to `main` with `deploy/redeploy.sh`. It pulls, builds both targets with the public share base, restarts the studio and replaces the viewer's files. It never touches Serve, Funnel, the wrap library or the site's on/off switch. It doesn't install the systemd unit either: when `deploy/wrap-anything.service` changes, run `sudo install -m 644 deploy/wrap-anything.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl restart wrap-anything`.

## License

MIT
