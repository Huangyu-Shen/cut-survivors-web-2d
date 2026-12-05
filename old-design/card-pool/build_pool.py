#!/usr/bin/env python3
"""Merge batch-*.yaml into cards.json + index.html + coverage.md.
Coverage = how many reference entries (docs/builds_references/build_master) are
absorbed by at least one card. Run: python3 build_pool.py"""
import glob, json, os, re, sys, yaml
HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, '../../docs/builds_references/build_master/build_master.json')
PFX = {'N': 'Noobs Want To Live', 'VS': 'Vampire Survivors', 'B': 'Brotato', 'R': '雨中冒险2', 'F': '冒牌英雄'}
GAMEZH = {'Noobs Want To Live': '通神榜', 'Vampire Survivors': '吸血鬼幸存者', 'Brotato': '土豆兄弟', '雨中冒险2': '雨中冒险2', '冒牌英雄': '冒牌英雄'}
FAC = {'cult': '修仙派', 'wmagic': '西方魔法派', 'fantasy': '西方奇幻派', 'modern': '现代派', 'scifi': '科幻科技派', 'general': '通用'}
ref = json.load(open(REF, encoding='utf-8'))
idx = {}
for i, e in enumerate(ref): idx.setdefault((e['game'], e['name']), []).append(i)
cards, seen, errs = [], set(), []
for f in sorted(glob.glob(os.path.join(HERE, 'batch-*.yaml'))):
    for c in yaml.safe_load(open(f, encoding='utf-8')):
        if c['id'] in seen: errs.append('dup id ' + c['id'])
        seen.add(c['id']); c['batch'] = os.path.basename(f)
        used = []
        for part in str(c.get('refs', '')).split(';'):
            part = part.strip()
            if not part: continue
            p, names = part.split(':', 1)
            for n in names.split(','):
                n = n.strip()
                hit = idx.get((PFX[p.strip()], n))
                if not hit: errs.append(f"{c['id']}: unknown ref {p}:{n}")
                else: used += hit
        c['_refidx'] = sorted(set(used)); c['refcount'] = len(c['_refidx'])
        for k in ('home', 'type', 'name', 'core', 'lv', 'boss', 'look', 'tags', 'tier'):
            if k not in c: errs.append(f"{c['id']}: missing {k}")
        cards.append(c)
if errs: print('\n'.join(errs)); sys.exit('fix the cards')
absorbed = {i for c in cards for i in c['_refidx']}
# a VS evolved / union / gift entry counts as absorbed (as the card's high-level form) when its base weapon is absorbed
for i, e in enumerate(ref):
    if 'kv' in e and e['category'] in ('进化武器', '联合武器', '赠礼武器', '变形(Morph)'):
        for k, v in e['kv']['rel']:
            if k in ('from', 'basewep') and any(i2 in absorbed for nm in re.split(r',\s*(?:and\s+)?|\s+and\s+', v) for i2 in idx.get(('Vampire Survivors', nm.strip()), [])):
                absorbed.add(i)
# coverage report
L = ['# 覆盖率（自动生成）', '', f'卡牌 {len(cards)} 张，已吸收参考条目 {len(absorbed)} / {len(ref)}。', '',
     '| 游戏 | 已吸收 | 总数 | 未吸收 |', '|---|---|---|---|']
for g, zh in GAMEZH.items():
    tot = [i for i, e in enumerate(ref) if e['game'] == g]; ab = [i for i in tot if i in absorbed]
    L.append(f'| {zh} | {len(ab)} | {len(tot)} | {len(tot) - len(ab)} |')
L += ['', '## 按类别', '', '| 游戏 | 类别 | 已吸收 / 总数 |', '|---|---|---|']
from collections import OrderedDict
cat = OrderedDict()
for i, e in enumerate(ref): cat.setdefault((e['game'], e['category']), [0, 0]); cat[(e['game'], e['category'])][1] += 1; cat[(e['game'], e['category'])][0] += i in absorbed
for (g, c), (a, t) in cat.items(): L.append(f'| {GAMEZH[g]} | {c} | {a} / {t} |')
open(os.path.join(HERE, 'coverage.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
for c in cards: c.pop('_refidx')
json.dump(cards, open(os.path.join(HERE, 'cards.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
page = '''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>卡牌库</title><style>
:root{--bg:#fafaf8;--p:#fff;--ink:#1d1d1b;--mute:#76746c;--line:#e4e2da;--ac:#3b5bdb}@media(prefers-color-scheme:dark){:root{--bg:#17171a;--p:#202024;--ink:#ecebe6;--mute:#9a988f;--line:#34343a;--ac:#7c93f5}}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 -apple-system,"PingFang SC",sans-serif}header,.wrap{max-width:1500px;margin:auto;padding:14px 16px}h1{margin:0;font-size:20px}.sub{color:var(--mute);font-size:13px}
.bar{position:sticky;top:0;background:var(--bg);border-bottom:1px solid var(--line);padding:8px 16px;z-index:5}.bar>div{max-width:1500px;margin:auto;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
input{padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--p);color:var(--ink);min-width:220px}.chip{border:1px solid var(--line);background:var(--p);color:var(--ink);border-radius:999px;padding:2px 10px;cursor:pointer;font:inherit;font-size:12.5px}.chip[aria-pressed=true]{background:var(--ac);color:#fff;border-color:var(--ac)}
.lbl{color:var(--mute);font-size:12px;min-width:40px}table{border-collapse:collapse;width:100%;min-width:1100px;background:var(--p);border:1px solid var(--line)}th,td{padding:7px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{color:var(--mute);font-size:12.5px;}td.n{font-weight:600;min-width:120px}.m{color:var(--mute);font-size:12.5px}.fl{color:#a05a00}
</style></head><body><header><h1>Cut Survivor 卡牌库</h1><div class="sub" id="sub"></div></header>
<div class="bar"><div><input id="q" placeholder="搜索名称 / 机制 / BOSS 版…"><span class="lbl">流派</span><span id="fa"></span><span class="lbl">类型</span><span id="ty"></span><span class="lbl">强度</span><span id="ti"></span><span class="lbl">标签</span><span id="tg"></span><span class="m" id="ct"></span></div></div>
<div class="wrap" style="overflow-x:auto"><table><thead><tr><th>名称 / 皮肤</th><th>流派</th><th>类型</th><th>保留的核心</th><th>玩家端 1→5 级</th><th>BOSS 版（被剪后）</th><th>几何外观</th><th>标签</th><th>档</th><th>来源数</th></tr></thead><tbody id="b"></tbody></table></div>
<script>const D=/*DATA*/[],FAC=/*FAC*/{},S={q:'',fa:new Set(),ty:new Set(),ti:new Set(),tg:new Set()};const $=i=>document.getElementById(i),esc=s=>String(s||'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const TYPE={weapon:'武器',passive:'被动',summon:'召唤',economy:'经济'};
function chips(id,key,set,get){const m=new Map();D.forEach(c=>get(c).forEach(v=>m.set(v,(m.get(v)||0)+1)));$(id).innerHTML='';[...m].sort().forEach(([v,n])=>{const b=document.createElement('button');b.className='chip';b.setAttribute('aria-pressed',set.has(v));b.textContent=(key==='fa'?FAC[v]:key==='ty'?TYPE[v]:v)+' '+n;b.onclick=()=>{set.has(v)?set.delete(v):set.add(v);r()};$(id).appendChild(b)})}
function ok(c){if(S.fa.size&&!S.fa.has(c.home)&&!Object.keys(c.skins||{}).some(k=>S.fa.has(k)))return 0;if(S.ty.size&&!S.ty.has(c.type))return 0;if(S.ti.size&&!S.ti.has(c.tier))return 0;if(S.tg.size&&!c.tags.some(t=>S.tg.has(t)))return 0;
if(S.q){const t=JSON.stringify(c).toLowerCase();if(!S.q.split(/\\s+/).every(w=>t.includes(w)))return 0}return 1}
function r(){chips('fa','fa',S.fa,c=>[c.home,...Object.keys(c.skins||{})].filter((v,i,a)=>a.indexOf(v)===i));chips('ty','ty',S.ty,c=>[c.type]);chips('ti','ti',S.ti,c=>[c.tier]);chips('tg','tg',S.tg,c=>c.tags);
const rows=D.filter(ok);$('ct').textContent=rows.length+' / '+D.length+' 张';
$('b').innerHTML=rows.map(c=>'<tr><td class="n">'+esc(c.name)+'<div class="m">'+esc(c.en||'')+'</div><div class="m">'+Object.entries(c.skins||{}).map(([k,v])=>FAC[k]+'：'+esc(v)).join('<br>')+'</div></td><td>'+FAC[c.home]+'</td><td>'+TYPE[c.type]+'</td><td>'+esc(c.core)+(c.flag?'<div class="fl">待确认：'+esc(c.flag)+'</div>':'')+'</td><td>'+esc(c.lv)+'</td><td>'+esc(c.boss)+'</td><td class="m">'+esc(c.look)+'</td><td class="m">'+c.tags.join('、')+'</td><td>'+c.tier+'</td><td>'+c.refcount+'</td></tr>').join('')}
$('q').oninput=e=>{S.q=e.target.value.trim().toLowerCase();r()};$('sub').textContent='机制相同的参考条目已融合成一张卡，名字差异作为“皮肤”。覆盖率见 coverage.md。';r()</script></body></html>'''
page = page.replace('/*DATA*/[]', json.dumps(cards, ensure_ascii=False).replace('</', '<\\/')).replace('/*FAC*/{}', json.dumps(FAC, ensure_ascii=False))
open(os.path.join(HERE, 'index.html'), 'w', encoding='utf-8').write(page)
print(len(cards), 'cards;', len(absorbed), '/', len(ref), 'reference entries absorbed')
