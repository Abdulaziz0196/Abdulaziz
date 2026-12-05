#!/usr/bin/env bash
# Tashxis 8: ilova qaysi manzilga ulanadi + telefondan 443-portga paketlar keladimi (tcpdump)
cd /opt/marzban 2>/dev/null || { echo "/opt/marzban yo'q"; exit 1; }
ENVF=/opt/marzban/.env; API=http://127.0.0.1:8000
get() { grep -E "^$1=" "$ENVF" | head -1 | cut -d= -f2- | tr -d '"'; }
T=$(curl -s --max-time 8 -d "username=$(get SUDO_USERNAME)&password=$(get SUDO_PASSWORD)" $API/api/admin/token | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
[ -n "$T" ] || { echo "token yo'q"; exit 1; }
echo "=== 1) Foydalanuvchilarning obuna havolasidagi manzil (UUID yashirilgan)"
curl -s -H "Authorization: Bearer $T" "$API/api/users?limit=200" | python3 -c '
import sys,json,re,urllib.parse as u,urllib.request as r
d=json.load(sys.stdin)
for x in d.get("users",[])[-4:]:
    sub=x["subscription_url"]; sub=re.sub(r"^https?://[^/]+","http://127.0.0.1:8000",sub)
    try:
        b=r.urlopen(r.Request(sub,headers={"User-Agent":"curl"}),timeout=8).read().decode().strip()
        import base64
        t=b if "vless://" in b else base64.b64decode(b+"="*(-len(b)%4)).decode()
        for l in t.splitlines():
            if l.startswith("vless://"):
                p=u.urlsplit(l); q=dict(u.parse_qsl(p.query))
                print(x["username"],x["status"],"->",p.hostname+":"+str(p.port),"sni="+q.get("sni",""),"fp="+q.get("fp",""),"flow="+q.get("flow",""),"type="+q.get("type",""),"sec="+q.get("security",""))
    except Exception as e: print(x["username"],"xato",e)
'
echo
command -v tcpdump >/dev/null || { echo "tcpdump o'rnatilmoqda..."; apt-get install -y tcpdump >/dev/null 2>&1; }
echo "=============================================="
echo " ENDI TELEFONDA (Android): GegoVPN ulanishini"
echo " O'CHIRIB QAYTA YOQING, so'ng brauzerda google.com"
echo " ni 3-4 marta yangilang. 75 soniya kutaman..."
echo "=============================================="
timeout 75 tcpdump -nn -l -i any 'tcp dst port 443 and tcp[tcpflags] & tcp-syn != 0 and tcp[tcpflags] & tcp-ack == 0' 2>/dev/null \
  | grep -v ' 127\.0\.0\.1\.' | awk '{print $5}' | sed 's/\.[0-9]*$//' | sort | uniq -c | sort -rn | head -10 > /tmp/gego_syn.txt
echo
echo "--- 443-portga kelgan yangi ulanishlar (soni, kimdan):"
cat /tmp/gego_syn.txt
[ -s /tmp/gego_syn.txt ] || echo "  (HECH QANDAY — telefondan paket kelmadi)"
echo
echo "--- error.log:"
grep -iE "reality|invalid|accepted|reject" /var/lib/marzban/error.log 2>/dev/null | grep -v "127.0.0.1" | tail -8 | cut -c1-220
echo "=== TAYYOR"
