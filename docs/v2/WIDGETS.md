# Widgets in Agent Terrarium v2

This is the contract every widget follows, built in or your own. The build plan
is in [PLAN.md](PLAN.md).

## Sizes and the grid

The home screen is a grid of square cells above the pets' strip.

| Size | Cells (columns x rows) | Example |
|---|---|---|
| `s` small | 1 x 1 | Clock, Weather, Break, Battery |
| `m` medium | 2 x 1 | Mac, Calendar, Pull requests |
| `l` large | 2 x 2 | Usage, Agents |

| Screen | Grid | Pages |
|---|---|---|
| wide (landscape tablet, width 900 px and up) | 6 columns x 3 rows | one |
| narrow (phone, upright tablet) | 2 columns x 3 rows | swipe between pages |

The pets' strip takes the bottom 25% of the screen on every layout and never
holds widgets.

## A built-in widget

Each built-in widget is one file, `web/js/widgets/<id>.js`, that registers
itself:

```js
Terrarium.widget({
  id: "battery",
  name: "Battery",
  sizes: ["s"],            // the sizes it can draw, first is the default
  on: true,                // shown on a new device
  needs: "battery",        // the key in the Mac's data it reads; hidden while absent
  render(el, data, size) { // el is the empty tile; draw into it
    ...
  },
});
```

- `render` is called on every update with `data[needs]` (or the whole data when
  `needs` is left out) and the tile's current size. It must be cheap: build
  the tile's elements once, then change only text and attributes.
- Text goes in with `textContent`, never `innerHTML`. Colours come from the
  palette below, never from the data.
- A widget whose data is missing is left out of the grid, so a Mac with no
  battery never shows an empty Battery tile. In edit mode it shows as
  *Not set up* with one line on how to set it up.

Its data comes from a source on the Mac: `sources/<id>.py`, a module with

```python
EVERY = 60          # seconds between reads
def read(config):   # returns a dict, or None when there is nothing to show
    ...
```

`agent_terrarium.py run` calls each source on its own schedule, in its own
thread, with a time limit, and puts the result under `widgets.<id>` in the
state the page gets. A source that fails logs one line to `log.txt` and its
widget hides; nothing else stops.

## Your own widget

You can add widgets without changing the code: a folder in
`~/.agent-terrarium/widgets/<id>/`, which is never part of the repository.

```
~/.agent-terrarium/widgets/standup/
├── widget.json
└── read.sh            # any program: shell, Python, anything
```

`widget.json`:

```json
{
  "id": "standup",
  "name": "Standup",
  "template": "list",
  "sizes": ["m", "l"],
  "every": 300,
  "command": ["./read.sh"]
}
```

- `command` runs from the widget's folder every `every` seconds (at least 30),
  with a 10 second time limit. It prints one JSON object on standard output,
  at most 16 KB, in the shape its template asks for below.
- Load it with `/usr/bin/python3 agent_terrarium.py add-widget <folder>`, which
  checks the file, copies the folder and runs the command once to show what
  the page would get. `remove-widget <id>` takes it away, `widgets` lists them.
- The page never runs code from a widget. It draws your data with one of four
  templates, so a widget works the same on Wi-Fi and through Cloudflare.
- A widget's command runs as you, with your files. Only add widgets you
  trust, as you would any script.
- What it prints is shown on the page, and goes through your Cloudflare
  account if you set that up. Keep secrets out of it.

### Templates

Every field is plain text unless it says otherwise. `tone` is one of `green`,
`amber`, `red`, `blue`, `purple`, `grey`; anything else is ignored.

**`stat`**: one big value.

```json
{ "value": "42", "unit": "%", "label": "Disk", "sub": "180 GB free", "tone": "green" }
```

**`gauge`**: an open arc, like the Mac gauges.

```json
{ "value": 72, "text": "72", "label": "Build", "sub": "3 of 4 steps", "tone": "blue" }
```

`value` is a number from 0 to 100.

**`list`**: rows, like the Calendar or Pull requests.

```json
{
  "label": "Standup",
  "items": [
    { "title": "Review Lea's PR", "sub": "before 11:00", "right": "today", "tone": "amber" }
  ],
  "footer": "From the team board"
}
```

At most 8 items; a small tile shows 2, medium 4, large 8.

**`text`**: a few lines.

```json
{ "label": "Quote", "title": "Ship small", "lines": ["Every day, one thing."] }
```

At most 6 lines.

Data that does not fit its template is dropped and logged, and the widget
shows *No data*.

## Palette

| Name | Colour | Used for |
|---|---|---|
| text | `#f1ece3` | main text |
| muted | `#a39d93` | labels, second lines |
| tile | `rgba(255,255,255,.07)`, border `rgba(255,255,255,.08)` | every tile |
| green | `#6cc070` | fine, done, session |
| amber | `#f0b44c` | needs you, warnings |
| red | `#e8736c` | failed, over the limit |
| blue | `#6fb6e8` | week, calm information |
| light blue | `#9fd8ff` | break, rain |
| purple | `#a58ae6` | other |
| grey | `#8a857c` | idle |

Corners: 24 px on tablets, 22 px on phones. Text uses the system font.
