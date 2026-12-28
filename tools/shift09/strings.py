"""O'yindagi matnlarni yig'adi; tarjimasi yo'qlarini chiqaradi."""
import re,html,sys
B='docs/shift09/'; K=[]
def add(s):
    if s not in K and re.search(r"[a-zA-Z']{3}",s): K.append(s)
h=open(B+'index.html').read(); h=h[h.index('<body>'):]
h=re.sub(r'<noscript>.*?</noscript>|<svg.*?</svg>|<script.*?</script>','',h,flags=re.S)
for t in re.findall(r'>([^<>]+)<',h): add(html.unescape(t.strip()))
for t in re.findall(r'aria-label="([^"]+)"',h): add(t)
for f in ['text.js','puzzles.js','duel.js','arena.js','ads.js','net.js','game.js']:
    s=re.sub(r'(?m)(^|\s)//.*$','',open(B+f).read())
    for t in re.findall(r"\bm(?:sg)?`([^`]*)`",s):
        n=[-1]
        # ichki ${...} ni {i} ga almashtirish
        o='';i=0
        while i<len(t):
            if t[i:i+2]=='${':
                d=1;i+=2
                while d: d+= {'{':1,'}':-1}.get(t[i],0); i+=1
                n[0]+=1;o+='{%d}'%n[0]
            else: o+=t[i];i+=1
        add(o)
    s=re.sub(r"\$\{[^{}`]*\}",'',s); s=re.sub(r"`[^`]*`",'``',s)
    for a,b in re.findall(r"""'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)\"""",s):
        t=(a or b).replace("\\'","'")
        if f!='game.js' or ' ' in t or re.match(r'^[A-Z][a-z]',t) or t in('qizil','sariq','oq','siz','xost'): add(t)
bad=re.compile(r"^(M\d|0 |\d+px|#|\.|/|three|2d|use strict)|px |shift09|[<>=;]|^[a-z]+([A-Z][a-z]*)+$|^(Key|Arrow|Shift|Idle|Escape|SHIFT|Bearer)")
K=[k for k in K if not bad.search(k)]
if len(sys.argv)>1: print('\n'.join(K))
else:
    d=set(re.findall(r'(?m)^(.+?)¦',open(B+'i18n.js').read())); print('\n'.join(k for k in K if k not in d))
