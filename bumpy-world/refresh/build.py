#!/usr/bin/env python3
"""Updates ../data.json. See README.md.
build.py --transcript SESSION.jsonl [--us traffic,top10,features] [--out FILE] [--today YYYY-MM-DD]"""
import argparse, json, re, os, sys, datetime as dt
H = os.path.dirname(os.path.abspath(__file__)); F = os.path.join(H, '..', 'data.json')
p = argparse.ArgumentParser(); p.add_argument('--transcript', required=True); p.add_argument('--us'); p.add_argument('--today'); p.add_argument('--out', default=F); a = p.parse_args()
pull = sem = None; dash = {}
def take(s):
    global pull, sem
    if '<untrusted-document-' in s and '"values":{' in s:
        for l in s.split('\n'):
            try: x = json.loads(l)
            except Exception: continue
            if isinstance(x, dict) and isinstance(x.get('data'), dict) and 'values' in x['data'] and ('month' in x['data'] or 'quarter' in x['data']): dash[x['id']] = x['data']
    if 'BWSTART{' in s and 'BWEND' in s:
        try: m = re.search(r'BWSTART(\{.*\})BWEND', json.loads(s)['data']['stdout'], re.S); x = json.loads(m[1])
        except Exception: x = {}
        if 'gaC' in x: pull = x
    if 'Database;Date;Organic Keywords;Organic Traffic' in s:
        try: rows = [l.split(';') for l in json.loads(s)['data'].strip().split('\n')[1:]]
        except Exception: return
        if len(rows) > 50: sem = rows
def walk(o):
    if isinstance(o, str): take(o)
    elif isinstance(o, dict): [walk(x) for x in o.values()]
    elif isinstance(o, list): [walk(x) for x in o]
for l in open(a.transcript):
    if 'BWSTART' in l or 'Database;Date;' in l or 'untrusted-document' in l: walk(json.loads(l))
def stop(m): sys.exit('STOP, nothing written: ' + m)
if not pull: stop('no pull output found')
today = dt.date.fromisoformat(pull['on'])
if ((dt.date.fromisoformat(a.today) if a.today else dt.date.today()) - today).days > 1: stop('the pull is from ' + pull['on'])
d = json.load(open(F)); places = json.load(open(os.path.join(H, 'places.json'))); old = d['months']; MS = pull['months']; cur = MS[-1]
# months before the pull's window are kept as they are
keep = [m for m in old if m < MS[0]]; K = len(keep)
if MS[0] not in old: stop(f'the pull starts at {MS[0]}, which leaves a gap after {old[-1]}')
past = {'days': d['days'][:K], 'tot': {k: v[:K] for k, v in d['totals'].items()}, 'c': {(c['c'], s): c[s][:K] for c in d['countries'] for s in ('ga', 'gsc')}, 'm': {m['k']: m['v'][:K] for m in d['metrics']}}
at = lambda v, m: v[old.index(m)] if m in old else None
# checks
for i, m in enumerate(MS):
    t, c = pull['tot'][i][0], sum(v[i] for v in pull['gaC'].values())
    if not t or abs(c / t - 1) > .06: stop(f'GA4 countries sum to {c}, total is {t} ({m})')
    k, c = pull['gsc'][i][0], sum(v[i] for v in pull['gscC'].values())
    if not k or abs(c / k - 1) > .03: stop(f'Search Console countries sum to {c}, total is {k} ({m})')
    was = at(d['totals']['ga'], m)
    if was and m != cur and m != old[-1] and abs(t / was - 1) > .05: stop(f'GA4 history changed for {m}: {was} to {t}')
C = {c['c']: c for c in d['countries']}
for s, src in (('ga', 'gaC'), ('gsc', 'gscC')):
    for c in C.values(): c[s] = [0] * len(MS)
    for n, v in pull[src].items():
        k = places[s].get(n)
        if k in C: C[k][s] = v
        elif max(v) > 150: print('NOT ON MAP', s, n, v)
M = {m['k']: m for m in d['metrics']}
for m in d['metrics']: m['v'] = [at(m['v'], x) for x in MS]
T, S = pull['tot'], pull['su']
M['org_sessions']['v'] = [int(t[0]) for t in T]; M['org_engaged']['v'] = [int(t[1]) for t in T]; M['eng_rate']['v'] = [round(t[1] / t[0] * 100, 2) for t in T]
M['eng_time']['v'] = [round(t[2] / t[0]) for t in T]; M['events_per_session']['v'] = [round(t[3] / t[0], 2) for t in T]; M['event_count']['v'] = [int(t[3]) for t in T]
M['signups']['v'] = [int(s[0]) for s in S]; M['signup_rate']['v'] = [round(s[1] / t[0] * 100, 2) for s, t in zip(S, T)]
live = {'est_traffic', 'kw_top10', 'snippets', 'org_sessions', 'org_engaged', 'eng_rate', 'eng_time', 'events_per_session', 'event_count', 'signups', 'signup_rate'}
if not any('month' in x for x in dash.values()) or not any('quarter' in x for x in dash.values()): stop('dashboard months and goals were not read')
for key, x in dash.items():
    for k, v in x['values'].items():
        if k not in M: continue
        if 'quarter' in x:
            if isinstance((v or {}).get('t'), (int, float)): M[k]['g'][key] = v['t']
        elif key in MS and isinstance(v, (int, float)) and (k not in live or M[k]['v'][MS.index(key)] is None): M[k]['v'][MS.index(key)] = v
d['updated'] = max(x['updatedAt'] for k, x in dash.items() if k in MS)
if pull['running']:
    if not sem or not a.us: stop('Semrush data is needed while the month is running')
    dates = {r[1] for r in sem}; sd = dt.datetime.strptime(max(dates), '%Y%m%d').date()
    if (today - sd).days > 10: stop(f'Semrush data is old: {sd}')
    for k, v in zip(('est_traffic', 'kw_top10', 'snippets'), a.us.split(',')): M[k]['v'][-1] = int(v)
    for c in C.values(): c['v'].pop(cur, None)
    for db, _, kw, tr, *x in sem:
        mob = db.startswith('mobile-'); k = db.replace('mobile-', '')
        if k in C:
            r = C[k]['v'].setdefault(cur, [0, 0, 0]); r[1 if mob else 0] = int(tr)
            if not mob: r[2] = int(kw)
    d['coverage'][cur] = 'all'; d['live']['sem'] = f'{sd.day} {sd:%B}'
for c in C.values(): c['v'] = {m: r for m, r in c['v'].items() if m in MS or m in keep}
if M['est_traffic_ww']['v'][-1] is None: stop('no worldwide Semrush figure for ' + cur + '')
d['totals'] = {'ga': M['org_sessions']['v'], 'gsc': [x[0] for x in pull['gsc']], 'imp': [x[1] for x in pull['gsc']]}
f = lambda w: ' to '.join(f'{x.day} {x:%B}' for x in map(dt.date.fromisoformat, w))
W = pull['w']; d['live'].update(on=pull['on'], partial=pull['running'], ga=f(W['ga'][-1]), gsc=f(W['gsc'][-1]))
d['days'] = [(dt.date.fromisoformat(w[1]) - dt.date.fromisoformat(w[0])).days + 1 for w in W['ga']]
d['months'] = MS; d['taken'] = pull['on']
for c in C.values():
    for s in ('ga', 'gsc'): c[s] = past['c'][c['c'], s] + c[s]
for m in d['metrics']: m['v'] = past['m'][m['k']] + m['v']
d['totals'] = {k: past['tot'][k] + v for k, v in d['totals'].items()}; d['days'] = past['days'] + d['days']; d['months'] = keep + MS
if {len(x) for x in [*d['totals'].values(), d['days'], *(m['v'] for m in d['metrics']), *(c[s] for c in C.values() for s in ('ga', 'gsc'))]} != {len(d['months'])}: stop('the months do not line up')
json.dump(d, open(a.out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('months', len(keep), 'kept +', MS, d['live'])
print('empty in last column:', [k for k in M if M[k]['v'][-1] is None])
for s in ('ga', 'gsc'):
    r = sorted(C.values(), key=lambda c: -c[s][-1])[:12]; print(s, 'top', [(c['n'], c[s][-3:]) for c in r])
    g = sorted(C.values(), key=lambda c: c[s][-1] / d['days'][-1] - c[s][-2] / d['days'][-2]); print(s, 'biggest falls a day', [(c['n'], c[s][-3:]) for c in g[:5]], 'rises', [(c['n'], c[s][-3:]) for c in g[:-6:-1]])
print('sem vs ga', [(c['n'], [sum(c['v'].get(m, [0, 0])[:2]) for m in MS[-2:]], c['ga'][-2:]) for c in sorted(C.values(), key=lambda c: -abs(sum(c['v'].get(MS[-1], [0, 0])[:2]) - sum(c['v'].get(MS[-2], [0, 0])[:2])))[:6]])
print('totals', d['totals'], 'days', d['days'])
