# Security pass (V18)

What was checked before v2 ships, and what holds it in place.

## Content Security Policy

The Mac's server, the demo server and the Worker send the page with:

```
default-src 'none'; script-src 'sha256-<the page's script>'; style-src 'unsafe-inline';
img-src 'self' data:; connect-src 'self'; manifest-src 'self'; base-uri 'none';
form-action 'none'; frame-ancestors 'none'
```

- Only the page's own inline script runs, by its hash. An injected `<script>`,
  an `onerror=` attribute, `eval` and outside scripts are all refused.
- Styles are inline only: no outside stylesheets or fonts.
- Images come only from the page itself and `data:` addresses.
- Connections go only to the page's own origin. The Worker also names its own
  `wss://` host, for browsers whose `'self'` does not cover WebSockets.
- The page can't be framed, so its taps can't be hijacked by another site.

The hash is worked out from the page as it is served, so a rebuilt page needs
no change here. `page_csp()` in `agent_terrarium.py` and `pageCsp()` in
`worker/csp.mjs` give the same policy. `tests/test_security.py` and
`tests/csp.test.js` hold them to the same text.

Every answer also carries `X-Content-Type-Options: nosniff` and
`Referrer-Policy: no-referrer`. The page's key is in its address, and this
keeps it from being sent anywhere as a referrer.

## Outside text reaches the page as text

- Widgets, templates, the settings page and the chat list set `textContent`.
  None of them builds markup from data.
- The one place outside data becomes markup is a character's drawing. It goes
  through `cleanArt()` first, which rebuilds it from a short list of SVG
  shapes and attributes. Each attribute value is checked against a pattern,
  and nothing else survives: no `<script>`, `<a>`, `style`, `href` or event
  attributes. The policy above blocks any script that got through anyway.

## Your own widgets

- `widget.json` names a command as a list of arguments. It is run without a
  shell, from its own folder, with a 10 second limit and 16 KB of output. On
  timeout its whole process group is stopped.
- The output is checked against its template: known fields only, text as
  strings, numbers finite, tones from a fixed list. Anything else is logged,
  and the widget shows *No data*.
- The page draws the result with `textContent`, and tones as a `data-` value
  from the same list, so a widget can't add markup, styles or links.

## The settings channel

- Every setting from the page goes through one function, `apply_setting()`.
  It accepts a fixed list of keys and checks each value's type, size and
  range.
- No setting names a file, a folder or a command. Characters and own widgets
  are added only from the Mac's command line.
- A calendar address must start `http://`, `https://` or `webcal://`.
  `file:` addresses and paths are refused. The address is never sent back to
  the page or written to the log.
- On the Mac, `/settings` needs the page key and a same-origin request. On
  the Worker it needs the Access login and a same-origin request. Settings
  queued in the Worker are checked again by `apply_setting()` on the Mac.

## What leaves the Mac

- **To your own Worker:** the same state the page shows, now including own
  widgets' output, disk space, and the playing song if *Now playing* is on.
- **To Open-Meteo:** the place you set, for weather. Since v2 it is also used
  for air quality and pollen. These are the same coordinates sent to the same
  service, so nothing new is shared.
- **Now playing** is off until `set-nowplaying on`.
- **Disk** and **own widgets** run on the Mac only.
- **Place search** sends the typed name to Open-Meteo's geocoding service,
  through the Mac or the Worker, never straight from the page.

## Known limits

- The Mac fetches the calendar address you give it, and that can be an address
  on your own network. Only events parsed from an iCalendar file reach the
  page, and only someone who already has the page's key or your Access login
  can set the address.
- `style-src 'unsafe-inline'` remains, because the page and the pets' drawings
  use inline styles. It allows no outside styles or fonts.
