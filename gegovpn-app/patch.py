#!/usr/bin/env python3
"""GegoVPN: Hiddify (GPL-3.0) manba kodini GegoVPN'ga moslaydi.
Foydalanish: python3 patch.py <hiddify-app papkasi>
Har bir o'zgarish tekshiriladi: topilmasa skript xato bilan to'xtaydi (jim o'tib ketmaydi)."""
import re, sys, pathlib
from PIL import Image

root = pathlib.Path(sys.argv[1]).resolve()
here = pathlib.Path(__file__).resolve().parent
APP_ID = "uz.gegovpn.app"
PURPLE = "0xFF7C3AED"

def edit(rel, fn):
    p = root / rel
    s = p.read_text(encoding="utf-8")
    n = fn(s)
    if n == s:
        sys.exit(f"PATCH XATO: {rel} o'zgarmadi (kutilgan matn topilmadi)")
    p.write_text(n, encoding="utf-8")
    print("ok", rel)

def sub1(old, new):
    def f(s):
        if old not in s:
            sys.exit(f"PATCH XATO: topilmadi: {old!r}")
        return s.replace(old, new)
    return f

# 1. Paket nomi va ilova nomi
edit("android/app/build.gradle", sub1('applicationId "app.hiddify.com"', f'applicationId "{APP_ID}"'))
edit("android/app/src/main/res/xml/shortcuts.xml", sub1('android:targetPackage="app.hiddify.com"', f'android:targetPackage="{APP_ID}"'))
edit("android/app/src/main/AndroidManifest.xml", sub1('android:label="Hiddify"', 'android:label="GegoVPN"'))
# 2. gegovpn:// deep-link (Mini App'dagi "Ilovada ochish" tugmasi): gegovpn://import/<obuna-havolasi>
edit("android/app/src/main/AndroidManifest.xml",
     sub1('<data android:scheme="hiddify" />', '<data android:scheme="hiddify" />\n                <data android:scheme="gegovpn" />'))
def link_parsers(s):
    s = s.replace("static const protocols = ['hiddify',", "static const protocols = ['hiddify', 'gegovpn',")
    return s.replace("case 'hiddify':", "case 'hiddify' || 'gegovpn':")
edit("lib/utils/link_parsers.dart", link_parsers)
# 3. Til: avval o'zbek (qurilma tili emas), keyin rus va ingliz tillarini sozlamalardan tanlash mumkin
edit("lib/core/localization/locale_preferences.dart",
     sub1("if (persisted == null) return AppLocaleUtils.findDeviceLocale();", "if (persisted == null) return AppLocale.uz;"))
# 4. Rang: binafsha, doim qorong'i, tizim (Material You) ranglari ishlatilmaydi
edit("lib/core/theme/app_theme.dart", lambda s: s.replace("0xFF293CA0", PURPLE).replace(
    "mode.trueBlack ? Colors.black : scheme.surface", "mode.trueBlack ? Colors.black : const Color(0xFF0B0714)"))
edit("lib/features/app/widget/app.dart", lambda s: s.replace("theme.lightTheme(lightColorScheme)", "theme.lightTheme(null)").replace(
    "theme.darkTheme(darkColorScheme)", "theme.darkTheme(null)"))
edit("lib/core/theme/theme_preferences.dart", sub1("return AppThemeMode.system;", "return AppThemeMode.dark;"))
edit("lib/core/theme/theme_extensions.dart", sub1("0xFF4a4d8b", PURPLE))
# 4b. Hiddify'ning o'z yangilanish tekshiruvi o'chiriladi (mijozga "Hiddify'ni yangilang" demasligi uchun)
edit("lib/features/app_update/notifier/app_update_notifier.dart",
     sub1('loggy.debug("checking for update");', 'if (DateTime.now().year > 0) return state = const AppUpdateState.disabled();\n    loggy.debug("checking for update");'))
def consts(s):
    s = s.replace('appName = "Hiddify"', 'appName = "GegoVPN"')
    s = s.replace('githubUrl = "https://github.com/hiddify/hiddify-next"', 'githubUrl = "https://github.com/Abdulaziz0196/Abdulaziz/tree/main/gegovpn-app"')
    return s.replace('licenseUrl = "https://github.com/hiddify/hiddify-next?tab=License-1-ov-file#readme"', 'licenseUrl = "https://www.gnu.org/licenses/gpl-3.0.html"')
edit("lib/core/model/constants.dart", consts)
# 5. Matnlardagi "Hiddify" -> "GegoVPN" (mualliflik qatori qoladi: GPL talabi)
for lang in sorted(x.name.split(".")[0] for x in (root / "assets/translations").glob("*.i18n.json")):
    def tr(s):
        out = []
        for line in s.split("\n"):
            m = re.match(r'^(\s*"[^"]*"\s*:\s*)(.*)$', line)   # faqat qiymat qismi; kalit nomlari tegilmaydi
            if not m or "Made with" in line or "❤" in line:
                out.append(line)
            else:
                out.append(m.group(1) + m.group(2).replace("Hiddify", "GegoVPN"))
        return "\n".join(out)
    edit(f"assets/translations/{lang}.i18n.json", tr)
# 6. Ikonka: moslashuvchan (adaptive) ikonka + eski ikonkalar
logo = Image.open(here / "logo.png").convert("RGBA")
res = root / "android/app/src/main/res"
for d, size in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    for name in ("ic_launcher.webp", "ic_launcher_round.webp"):
        f = res / f"mipmap-{d}" / name
        if f.exists():
            logo.resize((size, size), Image.LANCZOS).save(f, "WEBP", quality=95)
fg = Image.new("RGBA", (432, 432), (0, 0, 0, 0))
inner = logo.resize((288, 288), Image.LANCZOS)   # 66% xavfsiz zona
fg.paste(inner, (72, 72), inner)
(res / "drawable-nodpi").mkdir(exist_ok=True)
fg.save(res / "drawable-nodpi/gego_launcher_fg.png")
(res / "values/gego_colors.xml").write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="gego_bg">#0B0714</color></resources>\n')
adaptive = ('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '    <background android:drawable="@color/gego_bg"/>\n    <foreground android:drawable="@drawable/gego_launcher_fg"/>\n</adaptive-icon>\n')
for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
    (res / "mipmap-anydpi-v26" / name).write_text(adaptive)
print("ok ikonkalar")
# 7. Oddiy bosh ekran (logo, ulash tugmasi, server, "Kalitni qo'yish"); kirish (intro) sahifasi o'tkazib yuboriladi
(root / "lib/features/home/widget/home_page.dart").write_text((here / "gego_home_page.dart").read_text(encoding="utf-8"), encoding="utf-8")
(root / "lib/features/home/widget/gego_home_view.dart").write_text((here / "gego_home_view.dart").read_text(encoding="utf-8"), encoding="utf-8")
(root / "lib/features/home/widget/gego_strings.dart").write_text((here / "gego_strings.dart").read_text(encoding="utf-8"), encoding="utf-8")
(root / "lib/features/home/widget/gego_sheets.dart").write_text((here / "gego_sheets.dart").read_text(encoding="utf-8"), encoding="utf-8")
(root / "lib/features/home/widget/gego_servers.dart").write_text((here / "gego_servers.dart").read_text(encoding="utf-8"), encoding="utf-8")
logo.resize((256, 256), Image.LANCZOS).save(root / "assets/images/gego_logo.png")
edit("pubspec.yaml", sub1("    - assets/images/logo.svg\n", "    - assets/images/logo.svg\n    - assets/images/gego_logo.png\n"))
edit("lib/core/preferences/general_preferences.dart", sub1('"intro_completed",\n    false,', '"intro_completed",\n    true,'))
# 8. Ochilish ekrani: animatsiyasiz, qorong'i fonda GegoVPN logosi
for f in ("values/colors.xml", "values-night/colors.xml"):
    edit(f"android/app/src/main/res/{f}", lambda s: re.sub(r'(<color name="splash_background">)#[0-9A-Fa-f]{6}', r'\g<1>#0B0714', s))
logo.resize((324, 324), Image.LANCZOS).save(res / "drawable-xxxhdpi/splash.png")
(res / "drawable/android12splash.xml").write_text('<?xml version="1.0" encoding="utf-8"?>\n'
    '<inset xmlns:android="http://schemas.android.com/apk/res/android" android:drawable="@drawable/gego_launcher_fg" android:inset="0dp"/>\n')
print("ok bosh ekran va splash")
# 9. Bildirishnoma panelidagi tugma (Quick Settings) va bildirishnoma belgisi: GegoVPN qalqoni
(res / "drawable/gego_stat.xml").write_text("""<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:fillColor="#FFFFFFFF" android:fillType="evenOdd" android:pathData="M12,2 L4,5 V11 C4,16.5 7.5,20.7 12,22 C16.5,20.7 20,16.5 20,11 V5 Z M12,6.8 A2.3,2.3 0 0 0 9.7,9.1 V11 H9 A1,1 0 0 0 8,12 V15.5 A1,1 0 0 0 9,16.5 H15 A1,1 0 0 0 16,15.5 V12 A1,1 0 0 0 15,11 H14.3 V9.1 A2.3,2.3 0 0 0 12,6.8 Z M12,8.3 A0.8,0.8 0 0 1 12.8,9.1 V11 H11.2 V9.1 A0.8,0.8 0 0 1 12,8.3 Z"/>
</vector>
""")
edit("android/app/src/main/AndroidManifest.xml", sub1('android:icon="@drawable/ic_stat_logo"', 'android:icon="@drawable/gego_stat"\n            android:label="GegoVPN"'))
edit("android/app/src/main/kotlin/com/hiddify/hiddify/bg/ServiceNotification.kt", sub1("R.drawable.ic_stat_logo", "R.drawable.gego_stat"))
# birinchi ochilganda (Android 13+) tugmani panelga qo'shishni taklif qiladi
edit("android/app/src/main/kotlin/com/hiddify/hiddify/MainActivity.kt", sub1("        enableEdgeToEdge()\n    }", """        enableEdgeToEdge()
        if (Build.VERSION.SDK_INT >= 33) {
            val prefs = getSharedPreferences("gego", MODE_PRIVATE)
            if (!prefs.getBoolean("tile_asked", false)) {
                prefs.edit().putBoolean("tile_asked", true).apply()
                runCatching {
                    getSystemService(android.app.StatusBarManager::class.java).requestAddTileService(
                        android.content.ComponentName(this, com.hiddify.hiddify.bg.TileService::class.java),
                        "GegoVPN",
                        android.graphics.drawable.Icon.createWithResource(this, R.drawable.gego_stat),
                        { it.run() },
                        { _ -> },
                    )
                }
            }
        }
    }"""))
# 10. Ping: yengil tekshiruv manzili (Cloudflare) va tez-tez qayta o'lchash -> eng tez server tanlanadi
edit("lib/features/settings/data/config_option_repository.dart", sub1(
    '"http://captive.apple.com/hotspot-detect.html",\n    possibleValues', '"http://cp.cloudflare.com",\n    possibleValues'))
edit("lib/features/settings/data/config_option_repository.dart", sub1(
    '"url-test-interval",\n    const Duration(minutes: 10),', '"url-test-interval",\n    const Duration(minutes: 3),'))
# 11. Yuklash 0 Mbit/s muammosi: TUN MTU 9000 -> 1400 (Cloudflare/operator orqali katta paketlar o'tmasligi mumkin)
edit("lib/features/settings/data/config_option_repository.dart", sub1(
    'PreferencesNotifier.create<int, int>("mtu", 9000)', 'PreferencesNotifier.create<int, int>("mtu", 1400)'))
print("ok tugma va ping")
print("GegoVPN moslash tugadi")
