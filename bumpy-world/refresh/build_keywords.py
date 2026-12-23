#!/usr/bin/env python3
"""Updates the "kw" part of ../data.json. See README.md.
build_keywords.py --transcript SESSION.jsonl [--out FILE] [--today YYYY-MM-DD]"""
import argparse, json, re, os, sys, datetime as dt
H = os.path.dirname(os.path.abspath(__file__)); F = os.path.join(H, '..', 'data.json')
p = argparse.ArgumentParser(); p.add_argument('--transcript', required=True); p.add_argument('--out', default=F); p.add_argument('--today'); a = p.parse_args()
kw = sem = None; semon = ''
def take(s, when):
    global kw, sem, semon
    if 'KWSTART{' in s and 'KWEND' in s:
        try: x = json.loads(re.search(r'KWSTART(\{.*\})KWEND', json.loads(s)['data']['stdout'], re.S)[1])
        except Exception: x = {}
        if 'bands' in x: kw = x
    if 'Keyword;Position;Search Volume;Keyword Difficulty;Url' in s:
        try: r = [l.split(';') for l in json.loads(s)['data'].strip().split('\n')[1:]]
        except Exception: return
        if len(r) > 10: sem, semon = r, when
def walk(o, when):
    if isinstance(o, str): take(o, when)
    elif isinstance(o, dict): [walk(x, when) for x in o.values()]
    elif isinstance(o, list): [walk(x, when) for x in o]
for l in open(a.transcript):
    if 'KWSTART' in l or 'Keyword;Position;' in l: x = json.loads(l); walk(x, (x.get('timestamp') or '')[:10])
def stop(m): sys.exit('STOP, nothing written: ' + m)
today = dt.date.fromisoformat(a.today) if a.today else dt.date.today()
if not kw: stop('no keyword pull found')
if (today - dt.date.fromisoformat(kw['on'])).days > 1: stop('the keyword pull is from ' + kw['on'])
if len(kw['k']) < 60: stop('too few keywords')
# Other companies' names, typos and odd phrases that should not be on the page. Add to it when needed.
SKIP = re.compile(r'bumb(le|per)|\bboom|bubble|bamboo|bondy|\bbpm|\bf dating|^internation |^dating$|^datingapp$|purple|starting with|soulmate meets|verified online|polynesian|filipino|بمبى|^bumpy app dating$', re.I)
LANG = [('Indonesian', r'aplikasi|jodoh|luar negeri|bule'), ('Portuguese', r'aplicativo|relacionamento|namoro|\bapp de namoro'), ('Spanish', r'conocer|citas|pareja|extranjer'), ('French', r'rencontre|étranger'), ('German', r'internationale|plattform|kennenlern'), ('Vietnamese', r'hẹn hò'), ('Russian', r'знаком'), ('Japanese', r'マッチング|出会')]
lang = lambda q: next((n for n, r in LANG if re.search(r, q, re.I)), None)
places = json.load(open(os.path.join(H, 'places.json')))['gsc']; d = json.load(open(F))
def path(u): return (re.sub(r'^https://(www\.)?bumpy\.app', '', u).rstrip('/') or '/') if u else None
us = {}
for q, pos, vol, kd, u in sem or []:
    if q not in us or int(pos) < us[q]['pos']: us[q] = {'pos': int(pos), 'vol': int(vol), 'kd': round(float(kd)), 'u': path(u)}
top = kw['bands'][0]; rate = top[1] / top[2]   # how often people click when Bumpy is in the top 3
def todo(q, l, u, pos):
    if l: return f'Improve the {l} page: use these words in its title and first lines, and add a short guide in {l}.'
    if re.search('describe yourself|profile', q): return 'Add ready-to-use profile examples to the profile tips article.'
    if 'legit' in q: return 'Show verification, safety and real reviews near the top of the page that ranks.'
    if 'free' in q: return 'Say near the top of the page what people can do for free.'
    if 'foreign' in q: return 'Point this search to a page about meeting foreigners' + (', instead of relying on the home page.' if u == '/' else ', and link to it from the guide.')
    if q.startswith('best'): return 'Refresh the best international dating apps guide and link to it from more articles.'
    if re.fullmatch(r'(free )?dating (apps?|sites?|websites?)( free)?', q): return 'A very broad search with strong competition. Start with the countries where Bumpy is already close.'
    if re.search(r'site|web', q): return 'Make it clear that Bumpy also works in a browser. People here want a website, not only an app.'
    return 'Use these words in a heading on the page that ranks, and link to it from related articles.'
def item(x):
    q, l = x['q'], lang(x['q']); at = [[places[c], i, n] for c, i, n, _ in x['at'] if c in places]
    if sum(i for _, i, _ in at) < .4 * x['i']: at = []
    o = {'q': q, 'c': x['c'], 'i': x['i'], 'p': x['p'], 'u': path(x['u']), 'at': at[:4]}
    if x['was'] and x['was'][1] >= 30: o['was'] = [x['was'][0], x['was'][2]]
    if l: o['l'] = l
    if q in us: o['us'] = [us[q]['vol'], us[q]['kd']]
    return o
K = [x for x in kw['k'] if not SKIP.search(x['q'])]; own = sorted([x for x in K if x['own']], key=lambda x: -x['c']); gen = [x for x in K if not x['own']]
rank = sorted([x for x in gen if x['p'] < 10.5 and x['c'] >= 4], key=lambda x: -x['c'])
def opp(x, g): o = item(x); o['g'] = g; o['more'] = max(0, round(x['i'] * (rate - x['c'] / x['i']))); o['do'] = todo(x['q'], o.get('l'), o['u'], x['p']); return o
near = [opp(x, 'near') for x in gen if 3.5 <= x['p'] < 10.5 and x['i'] >= 150 and not lang(x['q'])]
two = [opp(x, 'two') for x in gen if 10.5 <= x['p'] < 30.5 and x['i'] >= 70 and not lang(x['q'])]
loc = [opp(x, 'lang') for x in gen if x['p'] >= 3.5 and x['i'] >= 80 and lang(x['q']) and x['at']]
seen = {x['q'] for x in kw['k']}
usa = [{'q': q, 'g': 'usa', 'p': v['pos'], 'u': v['u'], 'us': [v['vol'], v['kd']], 'at': [], 'do': todo(q, None, v['u'], v['pos'])} for q, v in us.items() if q not in seen and 'bumpy' not in q and not SKIP.search(q) and v['pos'] >= 4 and v['vol'] >= 90]
more = lambda x: -x['more']
opps = sorted(near, key=more)[:14] + sorted(two, key=more)[:7] + sorted(loc, key=more)[:8] + sorted(usa, key=lambda x: -x['us'][0])[:8]
f = lambda s: (lambda x: f'{x.day} {x:%B}')(dt.date.fromisoformat(s))
d['kw'] = {'w': ' to '.join(map(f, kw['w'])), 'us': f(semon) if semon else None, 'all': kw['all'], 'bands': kw['bands'], 'rate': round(rate * 100, 1), 'own': [item(x) for x in own[:8]], 'rank': [item(x) for x in rank[:45]], 'opps': opps}
json.dump(d, open(a.out, 'w'), ensure_ascii=False, separators=(',', ':'))
print({k: v for k, v in d['kw'].items() if k not in ('own', 'rank', 'opps')})
print('READ THESE, they will be public. Add anything unsuitable to SKIP.')
for n in ('own', 'rank'): print(n, [(x['q'], x['c'], x['p']) for x in d['kw'][n]])
for x in opps: print(x['g'], x['q'], x['p'], 'seen', x.get('i'), 'more', x.get('more'), 'usa', x.get('us'), x['u'], '|', x['do'][:60])
