# Runs in the Composio remote workbench (it needs run_composio_tool). Read-only and free.
# Prints everything build.py needs between BWSTART and BWEND.
import json, io, contextlib, datetime as dt, calendar
P, SITE = "properties/178188053", "sc-domain:bumpy.app"
def call(slug, a):
    with contextlib.redirect_stdout(io.StringIO()):
        r, e = run_composio_tool(slug, a)
    if e or not (r or {}).get("data"): raise RuntimeError(f"{slug}: {str(e)[:300]}")
    return r["data"].get("rows") or []
def eq(f, v): return {"filter": {"fieldName": f, "stringFilter": {"value": v}}}
# The property also holds the iOS and Android apps, so platform=web is essential.
WEB = [eq("sessionDefaultChannelGroup", "Organic Search"), eq("platform", "web")]
# Use "country", never "countryId": countryId silently drops about a fifth of sessions.
def ga(dims, mets, w, extra=[]):
    rows = call("GOOGLE_ANALYTICS_RUN_REPORT", {"property": P, "dateRanges": [{"startDate": w[0], "endDate": w[1]}], "dimensions": [{"name": d} for d in dims], "metrics": [{"name": m} for m in mets], "limit": 400, "dimensionFilter": {"andGroup": {"expressions": WEB + extra}}})
    return [[v["value"] for v in x.get("dimensionValues", [])] + [v["value"] for v in x["metricValues"]] for x in rows]
def gsc(dims, w): return call("GOOGLE_SEARCH_CONSOLE_SEARCH_ANALYTICS_QUERY", {"site_url": SITE, "start_date": w[0], "end_date": w[1], "dimensions": dims, "row_limit": 1000})
D = dt.date; day = dt.timedelta(days=1); today = dt.datetime.now(dt.timezone.utc).date(); ga_end = today - day
gsc_end = D.fromisoformat(max(x["keys"][0] for x in gsc(["date"], [str(today - 12 * day), str(today)])))
# The last column is the current month from the 15th on. Before that it is the month that just ended.
cur = today.replace(day=1) if today.day >= 15 else (today.replace(day=1) - day).replace(day=1)
running = cur.month == today.month
months = [cur]
while len(months) < 7: months.insert(0, (months[0] - day).replace(day=1))
def win(m, end):
    if m == cur and running: return [str(end - 27 * day), str(end)]
    return [str(m), str(m.replace(day=calendar.monthrange(m.year, m.month)[1]))]
o = {"on": str(today), "running": running, "months": [str(m)[:7] for m in months], "w": {"ga": [], "gsc": []}, "tot": [], "su": [], "gsc": [], "gaC": {}, "gscC": {}}
for i, m in enumerate(months):
    a, b = win(m, ga_end), win(m, gsc_end); o["w"]["ga"].append(a); o["w"]["gsc"].append(b)
    o["tot"].append([float(x) for x in ga([], ["sessions", "engagedSessions", "userEngagementDuration", "eventCount"], a)[0]])
    o["su"].append([float(x) for x in ga([], ["eventCount", "sessions"], a, [eq("eventName", "sign_up")])[0]])
    t = gsc([], b)[0]; o["gsc"].append([t["clicks"], t["impressions"]])
    for r in ga(["country"], ["sessions"], a): o["gaC"].setdefault(r[0], [0] * 7)[i] = int(r[1])
    for r in gsc(["country"], b): o["gscC"].setdefault(r["keys"][0], [0] * 7)[i] = r["clicks"]
print("BWSTART" + json.dumps(o, separators=(",", ":")) + "BWEND")
