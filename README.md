# NSFWDL Video Downloader (userscript)

Download adult videos as **MP4** without leaving the page. Open the panel,
pick a real quality with its file size, watch the live progress, and the
file goes straight to your browser's downloads. Powered by
[NSFWDL](https://nsfwdl.com/), the free downloader with no pop-ups.

Prefer an app? [NSFWDL for Android](https://nsfwdl.com/apps#android) and
[NSFWDL for Windows (beta)](https://nsfwdl.com/apps#windows).

## Screenshots

| Quality picker | Live progress | Bulk select |
|---|---|---|
| ![Quality picker panel](screenshots/panel-qualities.png) | ![Live progress panel](screenshots/panel-progress.png) | ![Bulk select mode](screenshots/bulk-select.png) |

## Install

See the [official NSFWDL userscript guide](https://nsfwdl.com/userscript) for
browser compatibility, installation instructions and the supported-site list.

1. Install [Tampermonkey](https://www.tampermonkey.net/) or
   [Violentmonkey](https://violentmonkey.github.io/). On Android, use them
   in Firefox (or Tampermonkey in Microsoft Edge). On iPhone and iPad, use
   Safari with the free Userscripts app or Stay.
2. Install the script from [Sleazy Fork](https://sleazyfork.org/en/scripts/597630)
   or a mirror:
   - [GitHub raw](https://raw.githubusercontent.com/samrtulethtb/nsfwdl-download-button/main/nsfwdl-download-button.user.js)
   - [GitLab raw](https://gitlab.com/smartulet-group/nsfwdl-download-button/-/raw/main/nsfwdl-download-button.user.js)

## What you get

- **In-page downloads.** A small Download button sits in the corner of a
  video page. Choose a quality and the MP4 is saved without opening a tab.
- **Real formats only.** Every quality comes from the actual video, with
  NSFWDL's file size (exact or estimated, marked with ~). Nothing invented.
- **Live progress and resume.** Waiting, preparing (with a real percentage when
  the size is known), downloading, paused (with how far it got and when the
  prepared file stays ready for browser Resume), saved, or unconfirmed with a
  save link. A short notice also warns 30 minutes before the daily network
  refresh while a download is running or paused. You can close the panel while
  it runs: the button shows the progress.
- **Cross-page download resume.** Waiting and confirmed downloads are briefly
  remembered while you browse to another page on the same site, so the dock
  restarts the queue and keeps tracking preparation. Wait for a download to
  finish starting before leaving: an interrupted start may be lost.
- **Buttons on the player and on thumbnails** (desktop). Point at the video
  you're watching and press ⬇ Download right on the player; hover a video on
  a listing, search or profile page and press ⬇ NSFWDL without opening it.
- **RedGifs feeds too:** scroll the home feed, a niche, a profile or the
  clips under a video, and the button takes the clip on screen (the page
  link doesn't change there, so the script reads which clip is playing).
- **xHamster mirrors too:** the button also appears on video pages of
  xHamster's mirror domains (xhspot.com, xhaccess.com and the like).
- **Preferred quality.** Set Best, 1080p, 720p, 480p or Smallest in ⚙
  Settings, and one click on Download starts it straight away.
- **Supporter size limits.** The script checks the active pass limit before
  one-click selection. If preparation finds a larger file than estimated, it
  offers a fitting quality as a separate, explicit download action.
- **Several downloads at once**, each with its own progress row. Start as
  many as you like: three run at a time (four with Supporter) and the rest wait their turn in the
  panel, then start on their own.
- **Select videos (bulk download, desktop).** On a listing, search or
  profile page, press ☑ Select videos, click the thumbnails you want (or
  Select all on this page) and download them in one go, in the quality you
  choose. Videos you saved before are skipped. Free: 5 per batch, one at a
  time; Supporter: up to 100 per batch, 3 at a time. When a site is busy on
  NSFWDL the batch slows down by itself, so single downloads always go first.
  Your browser may ask once to allow several downloads from the site.
- **Already downloaded?** Videos you saved get a green outline on their
  thumbnails, "✓ Downloaded" on the button, and "✓ Again" on the hover
  button. The list stays in your userscript manager; turn it off or clear it
  in ⚙ Settings.
- **Works in a background tab.** The tab title shows the progress
  ("⬇ 45% · …"), and a notification tells you when a file is saved, or when
  it is ready and needs one tap.
- **Shortcut:** Alt+Shift+D opens the downloader on a video page.
- **Minimize** to a small round button, left or right corner; both are
  remembered.
- Falls back to opening the video in NSFWDL in a new tab when your
  userscript manager doesn't provide `GM_xmlhttpRequest`.

## Supported sites (22)

Each link opens that site's downloader on nsfwdl.com, which works without
the script too.

- [PornHub](https://nsfwdl.com/pornhub-downloader) (videos, Shorties, clips and GIFs)
- [xHamster](https://nsfwdl.com/xhamster-downloader) (videos and Shorts, and its mirror domains)
- [XVideos](https://nsfwdl.com/xvideos-downloader)
- [XNXX](https://nsfwdl.com/xnxx-downloader)
- [RedGifs](https://nsfwdl.com/redgifs-downloader)
- [Eporner](https://nsfwdl.com/eporner-downloader)
- [SpankBang](https://nsfwdl.com/spankbang-downloader)
- [Erome](https://nsfwdl.com/erome-downloader)
- [YouJizz](https://nsfwdl.com/youjizz-downloader)
- [PornTop](https://nsfwdl.com/porntop-downloader)
- [RedTube](https://nsfwdl.com/redtube-downloader)
- [YouPorn](https://nsfwdl.com/youporn-downloader)
- [TNAFlix](https://nsfwdl.com/tnaflix-downloader)
- [Porntrex](https://nsfwdl.com/porntrex-downloader)
- [NoodleMagazine](https://nsfwdl.com/noodlemagazine-downloader)
- [The TXXX network](https://nsfwdl.com/txxx-downloader) (TXXX, Upornia, VJAV, HClips, HDZog, HotMovs, InPorn,
  VoyeurHit, VXXX, AbXXX and more)
- [Nuvid](https://nsfwdl.com/nuvid-downloader)
- [Rule34Video](https://nsfwdl.com/rule34video-downloader)
- [NSFW.xxx](https://nsfwdl.com/nsfwxxx-downloader)
- [ThisVid](https://nsfwdl.com/thisvid-downloader)
- [NSFW247](https://nsfwdl.com/nsfw247-downloader)
- [PlayVids](https://nsfwdl.com/playvids-downloader)

Any other link: the [universal downloader](https://nsfwdl.com/universal-nsfw-downloader). Full
list: [supported sites](https://nsfwdl.com/supported-sites).

## Free and Supporter

Downloads are free within the [current daily and regional limits](https://nsfwdl.com/terms#supporter-passes).
Higher qualities, larger files and more downloads per day may require a paid
[NSFWDL Supporter key](https://nsfwdl.com/supporter#passes); the panel
shows locked qualities with a 🔒 and explains the limit. This is
declared as `@antifeature payment`. Have a key? Activate it once on
[nsfwdl.com/supporter](https://nsfwdl.com/supporter) in the same browser
(⚙ Settings → Supporter key opens that page). When the script connects,
qualities covered by your pass unlock on the video sites.

When available, the limit panels show current Standard and Plus pass prices
and fair-use terms from NSFWDL. Purchase links open the NSFWDL pass page,
where you can compare file limits, choose an available payment method and
follow the claim and activation steps. Ko-fi Plus purchases are new passes.
Userscript 2.15+ usually links once a pass is active on nsfwdl.com if storage
is supported and linking is enabled. If it does not, use Settings →
Supporter key → Enter your key on nsfwdl.com.

## Privacy and permissions

- `@grant GM_xmlhttpRequest` (+ `GM.xmlHttpRequest`) with
  `@connect nsfwdl.com` and `@connect dl.nsfwdl.com` only: requests go to
  NSFWDL. Your browser fetches the files from
  `dl.nsfwdl.com`, which may send it on to `dl2.nsfwdl.com`. Optional purchase
  links open the NSFWDL pass page in a new tab. The script contains no third-party ads or trackers.
- **Requests during use.** Browsing video pages without active or waiting
  downloads or a stored pass sends nothing until you open the panel. Opening the panel sends
  the video's public page link to nsfwdl.com to list its formats and checks
  current limits and pass offers; choosing a format starts the job and follows
  its status. When an active download is already in progress and you move to another page on the same site, resuming it
  automatically polls `/api/download/<id>/status` on nsfwdl.com without
  another click, and starts any waiting jobs when a slot is free. The
  `/userscript` marker (`/userscript/bulk` for queued videos) and installed
  script version (when available), together with the separate random browser
  ID for Free limits, are disclosed as `@antifeature tracking`.
  NSFWDL uses the marker and version to measure script usage, even if people
  only ask for formats, and estimates daily users using a keyed daily code
  based on IP address, device type and browser family.
- Supporter key (optional): it is entered on nsfwdl.com only, because a video
  site's own scripts could read a key typed into the panel. That is why the
  script also runs on `https://nsfwdl.com/supporter`: it adds no button there,
  and once the page shows an active pass, with supported storage and linking
  enabled, it asks nsfwdl.com for a session of its own (`POST /api/supporter/link`). It never reads the key. The session
  token stays in your userscript manager and goes only to nsfwdl.com, in an
  `X-NSFWDL-Supporter` header. "Remove from this browser" ends the session.
- If your manager does send nsfwdl.com cookies and you activated a key on nsfwdl.com in that browser, the script
  asks for that session from the panel too:
  only while it has none, at most every 20 seconds when you open the panel
  or come back to the tab. Returning to a tab can also refresh a stored pass
  even when the panel is closed. "Remove from this browser" also turns linking off
  until you press "Enter your key on nsfwdl.com" in Settings.
- Free downloads per day count per browser, not per IP address, so people
  sharing a VPN or mobile-network address don't use up each other's. For
  that the script makes one random value, keeps it in your userscript
  manager and sends it only to nsfwdl.com, in an `X-NSFWDL-Client` header.
  The random value is separate from the daily usage estimate.
- Apart from that random value, the script stores only its settings, whether you minimized the button, how
  many files it saved (for one rating reminder), active in-progress downloads
  and waiting downloads briefly (`activeJobs`: source video URL, title,
  chosen format or bulk preset, download ID, file link and progress when
  available so navigating on the same site can resume them, plus
  completed IDs briefly in `finishedActiveJobs`; finished and expired entries
  are removed when done or on the next visit to a supported site) and,
  unless you turn it off, the IDs of the videos you saved (to mark them),
  with `GM_getValue`/`GM_setValue` (or `GM.getValue`/`GM.setValue`). Stored job details are used only to
  restart waiting jobs and poll confirmed downloads on nsfwdl.com.
- `@grant GM_notification` shows a notification when a download finishes
  while the tab is in the background. Nothing else.
- The interface is built from text nodes only (no `innerHTML`), inside a Shadow DOM.
- Links use `noopener`, `noreferrer` and `referrerPolicy="no-referrer"`.

The script doesn't bypass logins, private videos or paywalls. Download only
videos you are allowed to save.

## Changelog

### 2.15.1

- Pass offers open NSFWDL’s checkout and claim page with the reason for the visit.
- Locked formats show exact, estimated or unknown sizes and flag when Plus is required or may be needed.
- A single link to Supporter options is shown when a Free job is waiting for an active slot or reaches its retry limit. Automatic retries continue as before.
- Clarified optional pass linking and first-party usage measurement.

### 2.15.0

- Two files that are ready at the same moment are now both saved. Before, the
  second one could cancel the first in the browser.
- Leaving the page while a queued video's qualities are still being read no
  longer loses that video.
- Waiting downloads are never started twice when two tabs pick them up.
- Selecting videos stays fast on long, endless listings.
- Supporter keys are entered on nsfwdl.com, not on video sites, and the script
  connects by itself there. A session you already have keeps working.
- Limit panels link directly to the current Ko-fi Standard ($3 / 15 days,
  $10 / 60 days) and Plus ($9 / 30 days, $15 / 60 days) passes, with fair-use
  terms and a link to claim and activate your key on nsfwdl.com.
- The page you are on can no longer press the script's download buttons.
- Settings, Supporter session and downloads are now kept in Greasemonkey and
  in Userscripts for Safari.

### 2.14.1

- One-click downloads work even when qualities are already loaded or loading.
- Failed file links keep the video page open and show a retry option.
- TNAFlix search pages are no longer mistaken for video pages.
- Waiting downloads resume on the next page, including bulk queues; large
  queues retain all active downloads.
- The script declares the download statistics fields in its tracking disclosure.

## Development (in the NSFWDL repository)

```sh
node --test tests/frontend/userscript.test.mjs      # logic and header limits
NODE_PATH=/path/to/node_modules CHROME_BIN=/usr/bin/google-chrome \
  node tools/userscript/browser.test.cjs             # mocked browser checks
```

The browser suite answers every page and NSFWDL API call in-process; it
never contacts an adult site or NSFWDL. The site list is generated from
NSFWDL's source registry (`app/sources/registry.py`), and
`tests/test_seo_master.py::test_userscript_covers_exactly_the_registry_sources_and_routes`
fails when they drift apart. Bump `@version` on every change, then run
`tools/userscript/publish.sh`. It copies the script, README, listing text
and browser test to the public repository and pushes it to GitHub (which
Sleazy Fork syncs from) and GitLab.

## License

MIT
