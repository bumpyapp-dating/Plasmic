# Run once, on 24 December 2026, in the Composio remote workbench. Reads the months before the weekly pull's window.
# Already merged into data.json, so there is no need to run it again. Print a few months at a time, as long output is cut.
# Before May 2026 GA4 attaches a country to only 78% to 95% of visits, whatever the query. Monthly totals are complete.
# GA4 has website data from January 2025. Search Console keeps 16 months, so its first full month is September 2025.
import json, calendar
from concurrent.futures import ThreadPoolExecutor
P, SITE = "properties/178188053", "sc-domain:bumpy.app"
def call(slug, a):
    r, e = run_composio_tool(slug, a)
    if e or not (r or {}).get("data"): raise RuntimeError(f"{slug}: {str(e)[:300]}")
    return r["data"].get("rows") or []
def eq(f, v): return {"filter": {"fieldName": f, "stringFilter": {"value": v}}}
WEB = [eq("sessionDefaultChannelGroup", "Organic Search"), eq("platform", "web")]
def ga(dims, mets, w, extra=[]):
    rows = call("GOOGLE_ANALYTICS_RUN_REPORT", {"property": P, "dateRanges": [{"startDate": w[0], "endDate": w[1]}], "dimensions": [{"name": d} for d in dims], "metrics": [{"name": m} for m in mets], "limit": 400, "dimensionFilter": {"andGroup": {"expressions": WEB + extra}}})
    return [[v["value"] for v in x.get("dimensionValues", [])] + [v["value"] for v in x["metricValues"]] for x in rows]
def gsc(dims, w): return call("GOOGLE_SEARCH_CONSOLE_SEARCH_ANALYTICS_QUERY", {"site_url": SITE, "start_date": w[0], "end_date": w[1], "dimensions": dims, "row_limit": 1000})
MS = [f"2025-{m:02d}" for m in range(1, 13)] + [f"2026-{m:02d}" for m in range(1, 6)]
def month(m):
    y, k = map(int, m.split("-")); w = [f"{m}-01", f"{m}-{calendar.monthrange(y, k)[1]}"]
    o = {"tot": [float(x) for x in ga([], ["sessions", "engagedSessions", "userEngagementDuration", "eventCount"], w)[0]], "su": [float(x) for x in ga([], ["eventCount", "sessions"], w, [eq("eventName", "sign_up")])[0]], "gaC": {r[0]: int(r[1]) for r in ga(["country"], ["sessions"], w)}, "gsc": None, "gscC": {}}
    if m >= "2025-09":
        t = gsc([], w)[0]; o["gsc"] = [t["clicks"], t["impressions"]]; o["gscC"] = {r["keys"][0]: r["clicks"] for r in gsc(["country"], w) if r["clicks"]}
    return o
with ThreadPoolExecutor(4) as ex: R = dict(zip(MS, ex.map(month, MS)))
print("BFSTART" + json.dumps(R, separators=(",", ":")) + "BFEND")
