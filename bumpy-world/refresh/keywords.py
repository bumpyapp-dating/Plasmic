# Runs in the Composio remote workbench (it needs run_composio_tool). Read-only and free.
# Prints the keyword lists that build_keywords.py needs between KWSTART and KWEND.
import json, io, re, contextlib, datetime as dt
def gq(dims, w, n=25000, f=None):
    a = {"site_url": "sc-domain:bumpy.app", "start_date": str(w[0]), "end_date": str(w[1]), "dimensions": dims, "row_limit": n}
    with contextlib.redirect_stdout(io.StringIO()):
        r, e = run_composio_tool("GOOGLE_SEARCH_CONSOLE_SEARCH_ANALYTICS_QUERY", a)
    if e or not (r or {}).get("data"): raise RuntimeError(str(e)[:300])
    return r["data"].get("rows") or []
day = dt.timedelta(days=1); today = dt.datetime.now(dt.timezone.utc).date()
end = dt.date.fromisoformat(max(x["keys"][0] for x in gq(["date"], [today - 12 * day, today])))
now, was = [end - 27 * day, end], [end - 55 * day, end - 28 * day]
# Searches about dating or meeting people abroad, in Bumpy's main languages.
TOPIC = re.compile(r"\bdat(e|es|ing)\b|datin|relationship|foreign|international|overseas|marriage|soulmate|\bmeet\b|namor|relacionament|conocer|citas|pareja|extranjer|kencan|jodoh|luar negeri|\bbule\b|знаком|иностран|rencontre|étranger|incontri|stranier|kennenlern|partnersuche|tanışma|yabancı|تعارف|زواج|外国|マッチング|出会|randk|hẹn hò|ต่างชาติ|외국", re.I)
# Bumpy's own name, with its usual misspellings and spellings in other scripts.
NAME = re.compile(r"\bb+[uaeiyo]+[mn]+[bpo]+[a-z]*\b|\bbunpy|\bbumy|\bbumoy|\bpum[bp]y|\bblumpy|бамп|булким", re.I)
# Other companies, and words that are not a keyword by themselves. Never shown on the page.
SKIP = re.compile(r"republic|fdating|bondy|\bbpm|\bbbp|bemydate|cupid|bubbles|tinder|bumble|hinge|badoo|boo\b|tantan|chatmate|define the|login$|^international$|sex|hookup|escort|girls|women|18\+", re.I)
Q = {x["keys"][0]: x for x in gq(["query"], now)}; P = {x["keys"][0]: x for x in gq(["query"], was)}
name = [k for k in Q if NAME.search(k)]; topic = [k for k in Q if TOPIC.search(k) and not NAME.search(k) and not SKIP.search(k)]
by = lambda ks, f, n: sorted(ks, key=f, reverse=True)[:n]
pick = set(by(name, lambda k: Q[k]["clicks"], 12)) | set(by(topic, lambda k: Q[k]["impressions"], 110)) | set(by(topic, lambda k: Q[k]["clicks"], 40))
pages, places = {}, {}
for x in gq(["query", "page"], now):
    k, u = x["keys"]
    if k in pick: u = u.split("#")[0]; pages.setdefault(k, {}); pages[k][u] = pages[k].get(u, 0) + x["impressions"]
for x in gq(["query", "country"], now):
    k, c = x["keys"]
    if k in pick: places.setdefault(k, []).append([c, x["impressions"], x["clicks"], round(x["position"], 1)])
row = lambda k: {"q": k, "own": bool(NAME.search(k)), "c": Q[k]["clicks"], "i": Q[k]["impressions"], "p": round(Q[k]["position"], 1), "was": [P[k]["clicks"], P[k]["impressions"], round(P[k]["position"], 1)] if k in P else None,
    "u": max(pages[k], key=pages[k].get) if k in pages else None, "at": sorted(places.get(k, []), key=lambda r: -r[1])[:5]}
band = lambda p: 0 if p < 3.5 else 1 if p < 10.5 else 2 if p < 20.5 else 3
tot = [[0, 0, 0] for _ in range(4)]
for k in topic: t = tot[band(Q[k]["position"])]; t[0] += 1; t[1] += Q[k]["clicks"]; t[2] += Q[k]["impressions"]
o = {"on": str(today), "w": [str(x) for x in now], "all": len(Q), "bands": tot, "k": [row(k) for k in sorted(pick, key=lambda k: -Q[k]["impressions"])]}
print("KWSTART" + json.dumps(o, separators=(",", ":"), ensure_ascii=False) + "KWEND")
