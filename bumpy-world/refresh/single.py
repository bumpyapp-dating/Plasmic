#!/usr/bin/env python3
"""Packs the page into one HTML file that works offline. single.py OUT.html [open-sans-latin.woff2]"""
import re, sys, os, base64
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); rd = lambda f: open(os.path.join(H, f), encoding='utf-8').read()
b64 = lambda b: base64.b64encode(b).decode(); js = lambda s: re.sub(r'<(?=/script|!--)', r'\\x3c', s, flags=re.I)
s = rd('index.html'); css = rd('style.css'); app = rd('app.js')
if len(sys.argv) > 2: css = "@font-face{font-family:'Open Sans';font-weight:300 800;font-display:swap;src:url(data:font/woff2;base64," + b64(open(sys.argv[2], 'rb').read()) + ") format('woff2')}\n" + css
load = "fetch(u).then(r => { if (!r.ok) throw r.status; return r.json(); })"
def sub(a, b, t):
    assert t.count(a) == 1, a
    return t.replace(a, b)
app = sub(load, "JSON.parse(document.getElementById(u).textContent)", app)
app = sub('It is refreshed once a week.', 'This file is a copy from that day, so its numbers stay the same.', app)
if len(sys.argv) > 2: s = re.sub(r'<link rel="stylesheet" href="https://fonts[^>]*>\n', '', s)
s = sub('<link rel="stylesheet" href="style.css">', '<style>\n' + css + '</style>', s)
s = sub('logo-white.svg', 'data:image/svg+xml;base64,' + b64(rd('logo-white.svg').encode()), s)
data = ''.join(f'<script type="application/json" id="{f}">{rd(f).replace("<", chr(92) + "u003c")}</script>\n' for f in ('data.json', 'vendor/countries-110m.json'))
for f in ('vendor/d3-array.min.js', 'vendor/d3-geo.min.js', 'vendor/topojson-client.min.js', 'tour.js', 'app.js'):
    s = sub(f'<script src="{f}"></script>', (data if f == 'app.js' else '') + '<script>' + js(app if f == 'app.js' else rd(f)) + '</script>', s)
s = s.replace('</body>', '<!--\n' + rd('vendor/LICENSES.txt').replace('--', '- -') + '\n-->\n</body>')
open(sys.argv[1], 'w', encoding='utf-8').write(s); print(len(s.encode()) // 1024, 'KB')
