# Agent Terrarium v2: the widget home

v2 turns the home screen into a grid of widgets, with the pets living in a
strip along the bottom. It is built on the `v2` branch and goes to `main` only
when it is complete. Until then `main` stays the version people install.

The widget contract (sizes, data sources, your own widgets) is in
[WIDGETS.md](WIDGETS.md).

## The design

| iPad, landscape |
|---|
| ![iPad home](design/ipad.png) |

| Phone, page 1 | Phone, page 2 |
|---|---|
| ![Phone page 1](design/phone-1.png) | ![Phone page 2](design/phone-2.png) |

The Agents widget, by how many chats are open:

![Agents widget states](design/agents-states.png)

The HTML each picture was made from is in `design/`. The data in them is
demo data.

### What the design settles

- **Three sizes.** Small is one cell, medium two side by side, large two by
  two. Each widget picks the sizes it can draw.
- **iPad layout**, 6 columns by 3 rows: Usage large on the left; Clock and
  Weather small at the top in the middle; Calendar medium at the top right;
  Mac medium under Clock and Weather; Break and Battery small under Mac;
  Pull requests medium under Usage; Agents large on the right.
- **Phone layout**, 2 columns by 3 rows a page: (1) Clock, Weather, Usage;
  (2) Agents, Calendar; (3) Mac, Break, Battery, Pull requests.
- **The pets live only in the bottom 25%**, smaller than in v1: 64 px on a
  tablet, 44 px on a phone, helpers 26 and 18 px. Each has its name tag under
  it. The strip stays put when the phone's pages swipe.
- **One Agents widget** lists every chat as a row: its pet, its title, what it
  is doing and for how long. Needs you comes first, in amber; then working,
  done, idle. Past four rows the last one reads *+N more*. With no chats it
  lists the ones that finished last; with one chat that chat gets a bigger
  card. It is never empty.
- **Gauges use the open arc** of the v1 Mac gauges everywhere: Usage, Mac,
  Break, Battery.
- **Nothing repeats**: no chips, no title, no clock line above the grid.
- **Gone from v1**: the chat list page (the Agents widget replaces it), the
  7-day page and the streak, the clock page (the Clock widget replaces it),
  the usage bars.
- **Modular**: every widget can be turned on or off and moved, per device.
  Anyone can add a widget of their own without touching the code.

## Settings and edit mode

Layouts are kept on each device, like the v1 settings, one for wide screens
and one for narrow ones.

- **Edit mode**: hold a tile for half a second (holding a pet still pets it).
  The tiles wiggle. Drag a tile to move it; it snaps to free cells. Each tile
  gets a minus button to hide it and a size button that steps through its
  sizes. An *Add widget* button lists the hidden ones. *Done* saves.
- **Settings page** (v1's *Looks and sound*, renamed): a *Widgets* section
  with a switch for each widget, the order they are placed in, and *Reset
  layout*. The v1 options (character, style, sound, hats, weather in the pets'
  world, knock, tools, helpers) stay.
- **Placement rule**: widgets are placed in the saved order, each at its saved
  cell if it is free, otherwise at the first free cell, left to right and top
  to bottom (on the phone: page by page). A hidden widget leaves its cells
  empty; the others do not jump to fill them.

## Decisions

- **The page stays one file when served.** The Worker imports `index.html`
  as one string and `install` copies one page, so v2 writes the page as
  several files under `web/` and `tools/build_page.py` (standard library only)
  joins them into `index.html`, which stays committed. A test fails when
  `index.html` is older than its sources.
- **No packages, as in v1**: Python 3.9 from macOS, plain JavaScript, no
  frameworks, no build tools beyond the script above.
- **No code from outside runs in the page.** Built-in widgets are part of the
  page; your own widgets send data only, drawn by four fixed templates.
- **All text is set with `textContent`.** Chat titles, event titles and pull
  request titles are text from elsewhere.
- **The page makes no requests of its own** besides the Mac or the Worker:
  system font instead of a web font, no images from outside.
- **New data that leaves the Mac is off until you turn it on.** Calendar
  events and pull request titles are new kinds of data on the page (and in
  your Cloudflare account, if you use it). Each needs its own setup command.
- **Burn-in care**: the grid drifts a few pixels every minute as v1 does, dims
  after 10 quiet minutes and more at night; every 8 minutes the layout swaps
  left and right (a mirror, so your arrangement is kept). The swap can be
  turned off.

## Data the page needs

What exists in v1 is kept. New:

| Key | From | Every | Notes |
|---|---|---|---|
| `weather.today` | Open-Meteo, the same call with more fields | 30 min | high, low, sunset, first hour of rain in the next 12 with its chance, wind |
| `agents.recent` | the hooks already seen | live | the last 3 chats that ended in the past 12 hours: title, when, how long it ran |
| `agents.counts` | the hooks | live | open chats by mood, so *+N more* is right even past the chats sent |
| `widgets.battery` | `pmset -g batt` | 60 s | percent, charging, time to full or empty; absent on a Mac without a battery |
| `widgets.calendar` | an iCal address you give (`set-calendar <url>`) | 15 min | today's events, tomorrow's first, and countdowns |
| `widgets.prs` | `gh` on the Mac (`set-github on`) | 5 min | your open pull requests and their checks |
| `widgets.<id>` | your own widgets | as set | see WIDGETS.md |

The Break widget needs no new data: it uses what the knock already uses.

## Tasks

Each task is one branch off `v2` (`v2-NN-short-name`), merged into `v2` when
its *Done when* holds. Tasks in the same phase touch different files and can
be built at the same time. Every task keeps the rules in *Decisions* above.

Tests: `/usr/bin/python3 -m unittest discover tests` for Python, and
`node --test tests/` for the page's pure functions (Node's own test runner,
no packages). `tools/demo_server.py` serves the page with fixed demo data, so
a change can be checked in a browser, or by a headless screenshot, without
Claude Code running.

### Phase 0: groundwork (one after the other)

**V01. Split the page and the script.** Move `index.html`'s CSS and script
into `web/` (`web/shell.html`, `web/css/*.css`, `web/js/*.js`), and write
`tools/build_page.py` that joins them back into `index.html`. The built page
must be the same page as before, byte for byte apart from whitespace. Move the
weather loop and the Mac loop out of `agent_terrarium.py` into `sources/` with
the `read(config)` and `EVERY` shape from WIDGETS.md, with a small runner in
`agent_terrarium.py`; `install` copies `sources/` too. Add
`tools/demo_server.py` and the first tests, including the freshness check.
*Done when*: v1 looks and works as before on Wi-Fi and through the Worker;
the tests pass.

**V02. Widget core.** `web/js/core.js` (the `Terrarium.widget` registry and
render loop), `web/js/grid.js` (the grid for wide and narrow screens, the
placement rule, default layouts from *What the design settles*, saving per
device), `web/css/widgets.css` (tiles, sizes, palette). The shell gets two
empty containers, `#widgets` and `#strip`, so later tasks need not edit it.
Draw placeholder tiles with each widget's name. *Done when*: the default
layouts match the design pictures on a 1180 x 820 and a 390 x 844 screen;
placement has unit tests (saved cell free, taken, off the grid, hidden
widget, more widgets than cells).

**V03. Pets in the strip.** Pets walk, rest, wave and knock only inside
`#strip`, at the sizes in the design, each with its name tag; helpers and
props scale with them. Remove v1's usage panel and top line. *Done when*:
pets never leave the strip on any screen size from 360 px wide to 1366 px,
in every mood, and petting, knocking and the weather in their world still
work.

### Phase 1: the widgets (at the same time, after V02)

Each widget is its own `web/js/widgets/<id>.js`, and its own `sources/<id>.py`
when it needs new data. Each one draws every size it lists, matches the
design for its default size, and has a test for its source when it has one.

**V04. Usage** (`l`, `m`). The two open arcs with the pace marks, the legend
with reset times, and the forecast line from v1's limit forecast, shown only
when the limit would come before the reset. Medium: one arc and the legend.

**V05. Clock and Break** (`s`). Clock: time, weekday, date. Break: the arc
fills up to the next knock, with minutes left and the time of the stretch;
when the knock is off the widget says so.

**V06. Weather** (`s`, `m`). The new `weather.today` fields in
`sources/weather.py`; the small tile as designed, the medium one adds the
next hours. Keep the Open-Meteo credit on the Settings page.

**V07. Mac** (`m`, `s`). The v1 gauges (CPU, GPU, Memory, Heat, swap note)
moved into a tile; the per-gauge switches stay in Settings. Small: CPU and
Memory only.

**V08. Agents** (`l`, `m`). `agents.recent` and `agents.counts` in the Mac's
view; the rows, the order, the one-chat card, the empty state and *+N more*,
as in the states picture. Medium shows 3 rows. Tapping a row makes that pet
wave; tapping a pet makes its row glow.

**V09. Calendar** (`m`, `l`). `sources/calendar.py`: fetch the iCal address
from `set-calendar <url>` (kept in `~/.agent-terrarium/config.json`, never
logged), and read it with the standard library: events, all-day events, time
zones (`zoneinfo`), repeating events (`RRULE` with `FREQ`, `INTERVAL`,
`COUNT`, `UNTIL`, `BYDAY`, and `EXDATE`). Today's events, then tomorrow's
first, then *Coming up*: all-day events in the next 30 days, or only those
whose title starts with a word from `set-calendar-countdown <words>`. Tests
with small `.ics` files, repeating events included.

**V10. Battery** (`s`). `sources/battery.py` reads `pmset -g batt`: percent,
charging or not, time to full or empty. Absent on a Mac without a battery.

**V11. Pull requests** (`m`, `l`). `sources/prs.py`, off until
`set-github on`: your open pull requests through `gh` (`gh search prs
--author=@me --state=open`), with each one's checks: passing, running,
failed. Hidden when `gh` is missing or signed out, with the reason in edit
mode.

### Phase 2: making it yours (at the same time, after V02)

**V12. Edit mode and the Settings page.** Everything in *Settings and edit
mode* above, in `web/js/edit.js` and the Settings page. Touch and mouse both.
*Done when*: a layout made in edit mode survives a reload; hiding, adding,
resizing and *Reset layout* work on both screen kinds.

**V13. Your own widgets.** Load `~/.agent-terrarium/widgets/*/widget.json`,
run the commands as WIDGETS.md says (schedule, time limit, size limit, checks
for each template), send the result to the page, and draw it with the four
templates in `web/js/templates.js`. Add `add-widget`, `remove-widget` and
`widgets`. Ship one example in `examples/widgets/disk/` (free disk space, a
`stat`). *Done when*: the example works end to end; bad output (not JSON, too
big, wrong shape, too slow) is logged and shows *No data*; tests cover each
case.

**V14. Phone pages.** The narrow layout's pages, swipe between them with page
dots, the strip fixed below. Edit mode can drag a tile to the next page.

**V15. Burn-in and night.** Drift, dimming and the left-right swap from
*Decisions*, with the swap's switch in Settings.

### Phase 3: finishing (after all of the above)

**V16. Security pass.** Add a Content Security Policy to the Mac's server
and the Worker (no outside scripts, styles, fonts or connections). Check
that every piece of outside text reaches the page through `textContent`,
that own widgets cannot add markup, styles or links, and that no new data
leaves the Mac unless its setup command was run. Reviewed by the maintainer.

**V17. Clean up and document.** Remove v1's chat list, 7-day and clock pages
and their code. New README sections and screenshots for v2; a *Make your own
widget* section pointing to WIDGETS.md.

**V18. Ship.** Merge `v2` into `main`, install, deploy both Workers, and
check it on an iPad and a phone, on Wi-Fi and through Cloudflare.
