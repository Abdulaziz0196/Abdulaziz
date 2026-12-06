#!/usr/bin/env bash
# Port sinovi: serverda bir nechta port ochadi va /ports sahifasi telefondan qaysi biri o'tishini ko'rsatadi (30 daqiqa)
set -e
PORTS="8080 8880 8443 2053 2083 2087 2096 4443 993 995 465 2052 2082 2095"
mkdir -p /var/www/gego
IP=$(curl -s --max-time 6 https://api.ipify.org || echo 62.144.33.89)
cat > /var/www/gego/ports.html <<HTML
<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<body style="font:18px sans-serif;background:#111;color:#eee;padding:16px"><h3>Port sinovi</h3><div id=o>tekshirilmoqda...</div>
<script>
const IP="$IP", P=[$(echo $PORTS | sed 's/ /,/g'),80];
const o=document.getElementById('o'); o.innerHTML='';
P.forEach(async p=>{
  const r=document.createElement('div'); r.textContent=p+' ... kutilmoqda'; o.appendChild(r);
  const c=new AbortController(); const t=setTimeout(()=>c.abort(),7000);
  try{ await fetch('http://'+IP+':'+p+'/ok?'+Math.random(),{mode:'no-cors',signal:c.signal,cache:'no-store'}); r.innerHTML='<b style=color:#4f4>'+p+' OCHIQ ✓</b>'; }
  catch(e){ r.innerHTML='<span style=color:#f66>'+p+' to‘silgan ✗</span>'; }
  clearTimeout(t);
});
</script></body>
HTML
cat > /opt/gego_ports.py <<PY
import socket, threading, sys
BODY=b"ok"; RESP=b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\nok"
def serve(port):
    try:
        s=socket.socket(); s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1); s.bind(("0.0.0.0",port)); s.listen(50)
    except Exception as e:
        print("skip",port,e); return
    while True:
        c,_=s.accept()
        try: c.settimeout(3); c.recv(2048); c.sendall(RESP)
        except Exception: pass
        finally: c.close()
for p in [$(echo $PORTS | sed 's/ /,/g')]: threading.Thread(target=serve,args=(p,),daemon=True).start()
threading.Event().wait()
PY
command -v ufw >/dev/null && for p in $PORTS; do ufw allow $p/tcp >/dev/null 2>&1 || true; done
systemctl stop gego-ports 2>/dev/null || true
systemd-run --unit gego-ports -p RuntimeMaxSec=1800 python3 /opt/gego_ports.py >/dev/null
# nginx: /ports sahifasi
CONF=/etc/nginx/conf.d/gego.conf
if ! grep -q "location = /ports" $CONF; then
  python3 - <<'PY'
p="/etc/nginx/conf.d/gego.conf"; s=open(p).read()
s=s.replace("location / {","location = /ports { alias /var/www/gego/ports.html; default_type text/html; }\n    location / {",1)
open(p,"w").write(s)
PY
fi
nginx -t && systemctl reload nginx
echo; echo "TAYYOR. Android telefonda (VPN o'chiq) brauzerda oching:"
echo "   http://$IP/ports"
echo "Sahifa har bir portni tekshirib, qaysi biri OCHIQ ekanini ko'rsatadi (30 daqiqa ishlaydi)."
