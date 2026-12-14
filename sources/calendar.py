"""Your calendar, from a secret iCal address you give with `set-calendar`.
Nothing is asked until it is set. Only the Mac fetches the address; the page
never sees it, only whether it is connected, when it was last read, and the
error if there was one. Read with the standard library only: events, all-day
events, time zones, and repeating events (RRULE) with EXDATE."""

import calendar as pycal
import os
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
except ImportError:  # Python older than 3.9: zones other than UTC fall back to local time
    ZoneInfo = None

EVERY = 15 * 60        # seconds between reads
WHEN_EMPTY = 60        # no address set: look again after this long, in case it is
WHEN_FAILED = 5 * 60   # a failed read: try again after this long

DAYS_AHEAD = 30        # how far Coming up looks
TODAY_MAX = 8          # list sizes kept for the page
TOMORROW_MAX = 4
COMING_MAX = 8
TITLE_MAX = 80
FILE_MAX = 5 * 1024 * 1024
LOOP_MAX = 20000       # periods walked for one repeating event

# What the page may show about the connection. Never the address.
STATUS = {"read": None, "error": None}

WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]


class CalendarError(Exception):
    """A failure whose text is safe to show: it never holds the address."""


# ---------- reading the text ----------

def unfold(text):
    """The lines of an iCal file, with folded lines (a CRLF and a space) joined."""
    lines = []
    for raw in text.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        if raw[:1] in (" ", "\t") and lines:
            lines[-1] += raw[1:]
        elif raw:
            lines.append(raw)
    return lines


def split_line(line):
    """'DTSTART;TZID=Europe/Rome:20261211T160000' -> ('DTSTART', {'TZID': ...}, value)."""
    in_quote, cut = False, -1
    for i, ch in enumerate(line):
        if ch == '"':
            in_quote = not in_quote
        elif ch == ":" and not in_quote:
            cut = i
            break
    if cut < 0:
        return None
    head, value = line[:cut], line[cut + 1:]
    parts, buf, in_quote = [], "", False
    for ch in head:
        if ch == '"':
            in_quote = not in_quote
        if ch == ";" and not in_quote:
            parts.append(buf)
            buf = ""
        else:
            buf += ch
    parts.append(buf)
    params = {}
    for p in parts[1:]:
        k, _, v = p.partition("=")
        params[k.upper()] = v.strip('"')
    return parts[0].upper(), params, value


def unescape(text):
    out, i = [], 0
    while i < len(text):
        c = text[i]
        if c == "\\" and i + 1 < len(text):
            n = text[i + 1]
            out.append("\n" if n in "nN" else n)
            i += 2
        else:
            out.append(c)
            i += 1
    return "".join(out)


def clean_title(text):
    text = "".join(c if c.isprintable() else " " for c in unescape(text))
    text = " ".join(text.split())
    if len(text) > TITLE_MAX:
        text = text[:TITLE_MAX - 1].rstrip() + "…"
    return text or "(untitled)"


def parse_events(text):
    """Every VEVENT as a dict of its properties: name -> list of (params, value)."""
    events, cur = [], None
    for line in unfold(text):
        up = line.upper()
        if up == "BEGIN:VEVENT":
            cur = {}
        elif up == "END:VEVENT":
            if cur is not None:
                events.append(cur)
            cur = None
        elif cur is not None:
            got = split_line(line)
            if got:
                cur.setdefault(got[0], []).append((got[1], got[2]))
    return events


# ---------- times ----------

def local_zone():
    """The Mac's own zone, with its daylight saving rules when it can be found."""
    names = [os.environ.get("TZ", "")]
    try:
        names.append(os.readlink("/etc/localtime").split("zoneinfo/")[-1])
    except OSError:
        pass
    for name in names:
        if name and ZoneInfo:
            try:
                return ZoneInfo(name.lstrip(":"))
            except Exception:
                pass
    return datetime.now().astimezone().tzinfo


def zone_named(name, fallback):
    if name and ZoneInfo:
        try:
            return ZoneInfo(name)
        except Exception:
            pass
    return fallback


def parse_value(value, params, local):
    """An iCal date or date-time -> (date, None) for a whole day,
    or (naive datetime, tzinfo) for a time: the wall clock and its zone."""
    value = value.strip()
    try:
        if params.get("VALUE", "").upper() == "DATE" or len(value) == 8:
            return datetime.strptime(value[:8], "%Y%m%d").date(), None
        if value.endswith(("Z", "z")):
            return datetime.strptime(value[:-1], "%Y%m%dT%H%M%S"), timezone.utc
        naive = datetime.strptime(value, "%Y%m%dT%H%M%S")
    except ValueError:
        return None
    return naive, zone_named(params.get("TZID"), local)


def parse_duration(text):
    """'PT1H30M', 'P1D', 'P2W' -> timedelta, or None."""
    text = text.strip().upper()
    sign = -1 if text.startswith("-") else 1
    text = text.lstrip("+-")
    if not text.startswith("P"):
        return None
    total, num, in_time = timedelta(), "", False
    for ch in text[1:]:
        if ch == "T":
            in_time = True
        elif ch.isdigit():
            num += ch
        elif num:
            n = int(num)
            num = ""
            unit = {"W": timedelta(weeks=n), "D": timedelta(days=n)}.get(ch) if not in_time else \
                {"H": timedelta(hours=n), "M": timedelta(minutes=n), "S": timedelta(seconds=n)}.get(ch)
            if unit is None:
                return None
            total += unit
        else:
            return None
    return sign * total


def first(event, name):
    got = event.get(name)
    return got[0] if got else None


# ---------- repeating events ----------

def parse_rrule(text):
    rule = {}
    for part in text.split(";"):
        k, _, v = part.partition("=")
        rule[k.strip().upper()] = v.strip().upper()
    return rule


def parse_byday(text):
    """'MO,WE' or '1MO,-1FR' -> [(ordinal or 0, weekday 0..6)]."""
    out = []
    for item in text.split(","):
        item = item.strip()
        if len(item) < 2 or item[-2:] not in WEEKDAYS:
            continue
        n = item[:-2]
        try:
            out.append((int(n) if n else 0, WEEKDAYS.index(item[-2:])))
        except ValueError:
            continue
    return out


def month_days(year, month, rule, base):
    """The days of one month a MONTHLY rule picks."""
    last = pycal.monthrange(year, month)[1]
    days = set()
    byday = parse_byday(rule.get("BYDAY", ""))
    if byday:
        for n, wd in byday:
            hits = [d for d in range(1, last + 1) if date(year, month, d).weekday() == wd]
            if n == 0:
                days.update(hits)
            elif 0 < n <= len(hits):
                days.add(hits[n - 1])
            elif n < 0 and -n <= len(hits):
                days.add(hits[n])
        return sorted(days)
    mdays = rule.get("BYMONTHDAY")
    for x in (mdays.split(",") if mdays else [str(base.day)]):
        try:
            n = int(x)
        except ValueError:
            continue
        n = last + 1 + n if n < 0 else n
        if 1 <= n <= last:
            days.add(n)
    return sorted(days)


def candidates(rule, freq, period, base, wkst):
    """The dates one period of a rule picks, in order. `period` is a date: the
    day, the start of the week, the first of the month or of the year."""
    byday = parse_byday(rule.get("BYDAY", ""))
    if freq == "DAILY":
        if byday and period.weekday() not in {wd for _, wd in byday}:
            return []
        return [period]
    if freq == "WEEKLY":
        wds = sorted({wd for _, wd in byday}) or [base.weekday()]
        return sorted(period + timedelta(days=(wd - wkst) % 7) for wd in wds)
    if freq == "MONTHLY":
        return [date(period.year, period.month, d) for d in month_days(period.year, period.month, rule, base)]
    if freq == "YEARLY":
        months = [int(m) for m in rule["BYMONTH"].split(",") if m.isdigit()] if rule.get("BYMONTH") else [base.month]
        out = []
        for m in sorted(months):
            if 1 <= m <= 12:
                out += [date(period.year, m, d) for d in month_days(period.year, m, rule, base)]
        return out
    return []


def next_period(freq, period, interval):
    if freq == "DAILY":
        return period + timedelta(days=interval)
    if freq == "WEEKLY":
        return period + timedelta(weeks=interval)
    if freq == "MONTHLY":
        m = period.month - 1 + interval
        return date(period.year + m // 12, m % 12 + 1, 1)
    return date(period.year + interval, 1, 1)


def occurrences(base, rule, until, limit):
    """Wall-clock starts (naive datetimes) of a repeating event, from `base` up to
    `limit`, honouring COUNT and `until` (a naive wall-clock cutoff, or a date).
    Supported: FREQ (daily, weekly, monthly, yearly), INTERVAL, COUNT, UNTIL, BYDAY
    (with ordinals when monthly), BYMONTHDAY, BYMONTH (yearly), WKST."""
    freq = rule.get("FREQ")
    if freq not in ("DAILY", "WEEKLY", "MONTHLY", "YEARLY"):
        yield base
        return
    try:
        interval = max(1, int(rule.get("INTERVAL", "1")))
        count = int(rule["COUNT"]) if rule.get("COUNT") else None
    except ValueError:
        yield base
        return
    wkst = WEEKDAYS.index(rule["WKST"]) if rule.get("WKST") in WEEKDAYS else 0
    start = base.date()
    if freq == "DAILY":
        period = start
    elif freq == "WEEKLY":
        period = start - timedelta(days=(start.weekday() - wkst) % 7)
    elif freq == "MONTHLY":
        period = start.replace(day=1)
    else:
        period = start.replace(month=1, day=1)
    n = 0
    for _ in range(LOOP_MAX):
        if period > limit.date():
            return
        for d in candidates(rule, freq, period, start, wkst):
            when = datetime.combine(d, base.time())
            if when < base:
                continue
            if until is not None and (when.date() > until if isinstance(until, date) and not isinstance(until, datetime)
                                      else when > until):
                return
            n += 1
            if count is not None and n > count:
                return
            if when > limit:
                return
            yield when
        period = next_period(freq, period, interval)


def at(naive, tz):
    return naive.replace(tzinfo=tz)


def expand(events, win_start, win_end, local):
    """Every occurrence that starts between win_start and win_end (aware, local) as
    dicts: start/end are dates for whole-day events, aware local datetimes otherwise."""
    # a changed single occurrence of a repeating event replaces the original one
    moved = set()
    for ev in events:
        rid, uid = first(ev, "RECURRENCE-ID"), first(ev, "UID")
        if rid and uid:
            got = parse_value(rid[1], rid[0], local)
            if got:
                moved.add((uid[1], key_of(got)))

    out = []
    for ev in events:
        status = first(ev, "STATUS")
        if status and status[1].strip().upper() == "CANCELLED":
            continue
        ds = first(ev, "DTSTART")
        got = parse_value(ds[1], ds[0], local) if ds else None
        if not got:
            continue
        title = clean_title(first(ev, "SUMMARY")[1]) if first(ev, "SUMMARY") else "(untitled)"
        value, tz = got
        all_day = tz is None

        # how long it lasts
        length = None
        de, du = first(ev, "DTEND"), first(ev, "DURATION")
        if de:
            end = parse_value(de[1], de[0], local)
            if end and (end[1] is None) == all_day:
                if all_day:
                    length = end[0] - value
                else:
                    length = at(end[0], end[1]) - at(value, tz)
        elif du:
            length = parse_duration(du[1])
        if length is None or length < timedelta(0):
            length = timedelta(days=1) if all_day else timedelta(0)
        if all_day and length < timedelta(days=1):
            length = timedelta(days=1)

        # the starts, as wall-clock times in the event's own zone
        base = datetime.combine(value, datetime.min.time()) if all_day else value
        zone = tz or local
        rule = first(ev, "RRULE")
        uid = first(ev, "UID")
        if rule and not first(ev, "RECURRENCE-ID"):
            rule = parse_rrule(rule[1])
            limit = win_end.astimezone(zone).replace(tzinfo=None) + timedelta(days=1)
            until = None
            if rule.get("UNTIL"):
                u = parse_value(rule["UNTIL"], {}, local)
                if u:
                    if u[1] is None:
                        until = u[0]
                    elif u[1] is timezone.utc:
                        until = at(u[0], u[1]).astimezone(zone).replace(tzinfo=None)
                    else:
                        until = u[0]
            starts = occurrences(base, rule, until, limit)
        else:
            rule = None
            starts = [base]

        skip = set()
        for params, val in ev.get("EXDATE", []):
            for piece in val.split(","):
                g = parse_value(piece, params, local)
                if g:
                    skip.add(key_of(g, all_day, zone))

        for naive in starts:
            k = key_of((naive.date() if all_day else naive, tz), all_day, zone)
            if k in skip or (uid and (uid[1], k) in moved):
                continue
            if all_day:
                s = naive.date()
                e = s + length
                if e <= win_start.date() or s > win_end.date():
                    continue
                out.append({"start": s, "end": e, "all_day": True, "title": title})
            else:
                s = at(naive, zone).astimezone(local)
                e = s + length
                if e < win_start or s >= win_end:
                    continue
                out.append({"start": s, "end": e, "all_day": False, "title": title})
    return out


def key_of(got, all_day=None, zone=None):
    """A comparable key for a parsed value: the date, or the instant in UTC."""
    value, tz = got
    if tz is None and isinstance(value, date) and not isinstance(value, datetime):
        return value
    if tz is None:
        tz = zone
    return value.replace(tzinfo=tz).astimezone(timezone.utc)


# ---------- what the page gets ----------

def starts_with_word(title, words):
    low = title.lower()
    return any(low.startswith(w.lower()) for w in words if w)


def day_start(d, local):
    return datetime.combine(d, datetime.min.time()).replace(tzinfo=local)


def parse(text, now=None, local=None, words=()):
    """The calendar dict from one iCal file. `now` is an aware local datetime."""
    local = local or local_zone()
    now = now or datetime.now(local)
    now = now.astimezone(local)
    today = now.date()
    tomorrow = today + timedelta(days=1)
    win_start = day_start(today, local)
    win_end = day_start(today + timedelta(days=DAYS_AHEAD + 1), local)
    occs = expand(parse_events(text), win_start, win_end, local)

    def order(o):
        s = o["start"]
        return (0, datetime.combine(s, datetime.min.time())) if o["all_day"] else (1, s.replace(tzinfo=None))

    def starts_on(o, d):
        return o["start"] == d if o["all_day"] else o["start"].date() == d

    def shown(o):
        if o["all_day"]:
            return {"time": None, "title": o["title"], "all_day": True}
        return {"time": o["start"].strftime("%H:%M"), "title": o["title"], "all_day": False,
                "ends": int((o["end"] if o["end"] > o["start"] else o["start"]).timestamp())}

    today_list = []
    for o in sorted(occs, key=order):
        if o["all_day"]:
            if o["start"] <= today < o["end"]:
                today_list.append(shown(o))
        elif o["start"].date() == today and (o["end"] > now or o["start"] >= now):
            today_list.append(shown(o))

    coming_occs = [o for o in sorted(occs, key=order)
                   if o["all_day"] and tomorrow <= o["start"] <= today + timedelta(days=DAYS_AHEAD)
                   and (not words or starts_with_word(o["title"], words))]
    coming = [{"days": (o["start"] - today).days, "title": o["title"], "date": o["start"].isoformat()}
              for o in coming_occs]
    tomorrow_list = [shown(o) for o in sorted(occs, key=order)
                     if starts_on(o, tomorrow) and not any(o is c for c in coming_occs)]
    return {"t": now.timestamp(), "date": today.isoformat(),
            "today": today_list[:TODAY_MAX], "tomorrow": tomorrow_list[:TOMORROW_MAX],
            "coming": coming[:COMING_MAX]}


# ---------- the fetch ----------

def fetch(url):
    """The iCal text at the address. Errors carry no part of the address."""
    if url.lower().startswith("webcal://"):
        url = "https://" + url[9:]
    if not url.lower().startswith(("https://", "http://")):
        raise CalendarError("the calendar address is not a web link")
    req = urllib.request.Request(url, headers={"User-Agent": "agent-terrarium"})
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            data = res.read(FILE_MAX + 1)
    except urllib.error.HTTPError as e:
        raise CalendarError("the calendar answered %d" % e.code) from None
    except Exception:
        raise CalendarError("could not reach the calendar") from None
    if len(data) > FILE_MAX:
        raise CalendarError("the calendar file is too big")
    text = data.decode("utf-8", "replace")
    if "BEGIN:VCALENDAR" not in text.upper():
        raise CalendarError("that address is not an iCal calendar")
    return text


def read(config):
    cal = config.get("calendar")
    url = cal.get("url") if isinstance(cal, dict) else None
    if not url:
        STATUS["read"] = STATUS["error"] = None
        return None
    words = config.get("calendar_countdown") or []
    try:
        result = parse(fetch(url), words=words)
    except CalendarError as e:
        STATUS["error"] = str(e)
        raise
    except Exception:
        STATUS["error"] = "could not read the calendar"
        raise CalendarError("could not read the calendar") from None
    STATUS["read"], STATUS["error"] = time.time(), None
    return result
