// GegoVPN bosh ekranining ko'rinishi (faqat Flutter, holat tashqaridan beriladi).
import 'dart:math' as math;

import 'package:flutter/material.dart';

const gegoBg = Color(0xFF07040F);
const gegoPurple = Color(0xFF7C3AED);
const gegoPurple2 = Color(0xFFA855F7);
const gegoPink = Color(0xFFD946EF);
const gegoGreen = Color(0xFF10B981);
const gegoGreen2 = Color(0xFF34D399);
const gegoRed = Color(0xFFEF4444);
const gegoAmber = Color(0xFFF59E0B);
const gegoBlue = Color(0xFF60A5FA);
const gegoMut = Color(0xFF9B8FB5);
const gegoGlass = Color(0x0FFFFFFF);
const gegoGlassLine = Color(0x1AFFFFFF);
const gegoSheet = Color(0xFF120B1E);

class GegoTexts {
  const GegoTexts(this.lang);
  final String lang; // uz | ru | en
  String _p(String uz, String ru, String en) => lang == 'ru' ? ru : (lang == 'uz' ? uz : en);
  String get off => _p("Ulanmagan", "Не подключено", "Disconnected");
  String get on => _p("Ulangan", "Подключено", "Connected");
  String get wait => _p("Ulanmoqda…", "Подключение…", "Connecting…");
  String get stop => _p("Uzilmoqda…", "Отключение…", "Disconnecting…");
  String get fail => _p("Ulanib bo'lmadi", "Не удалось подключиться", "Connection failed");
  String get tap => _p("Ulanish uchun bosing", "Нажмите, чтобы подключиться", "Tap to connect");
  String get safe => _p("Himoyalangan", "Защищено", "Protected");
  String get unsafe => _p("Himoyalanmagan", "Не защищено", "Not protected");
  String get down => _p("Yuklash", "Загрузка", "Download");
  String get up => _p("Yuborish", "Отдача", "Upload");
  String get ping => _p("Ping", "Пинг", "Ping");
  String get server => _p("Davlat", "Страна", "Location");
  String get auto => _p("Avtomatik (eng tezi)", "Авто (самый быстрый)", "Auto (fastest)");
  String get noKey => _p("Kalit qo'yilmagan", "Ключ не добавлен", "No key yet");
  String get noKeyHint => _p(
    "Telegram botdan kalitni nusxalang va shu yerga qo'ying.",
    "Скопируйте ключ в Telegram-боте и вставьте сюда.",
    "Copy your key in the Telegram bot and paste it here.",
  );
  String get paste => _p("Kalitni qo'yish", "Вставить ключ", "Paste key");
  String get change => _p("Kalitni almashtirish", "Сменить ключ", "Change key");
  String get buy => _p("Kalit olish (Telegram)", "Получить ключ (Telegram)", "Get a key (Telegram)");
  String get dlgTitle => _p("Kalitni kiriting", "Введите ключ", "Enter key");
  String get dlgHint => _p("vless://… yoki https://…", "vless://… или https://…", "vless://… or https://…");
  String get cancel => _p("Bekor", "Отмена", "Cancel");
  String get ok => _p("Qo'shish", "Добавить", "Add");
  String get console => _p("Konsol", "Консоль", "Console");
  String get run => _p("Bajarish", "Выполнить", "Run");
  String get unknown => _p("Noma'lum buyruq", "Неизвестная команда", "Unknown command");
  // yangi
  String get speedTest => _p("Tezlik testi", "Тест скорости", "Speed test");
  String get countries => _p("Davlatlar", "Страны", "Locations");
  String get key => _p("Kalit", "Ключ", "Key");
  String get bot => _p("Telegram", "Telegram", "Telegram");
  String get pickCountry => _p("Davlatni tanlang", "Выберите страну", "Choose a location");
  String get connectFirst => _p(
    "Davlatlar ro'yxati ulanganda ko'rinadi.",
    "Список стран появится после подключения.",
    "Locations appear once you are connected.",
  );
  String get connect => _p("Ulanish", "Подключиться", "Connect");
  String get fastest => _p("Eng tezini tanlash", "Выбрать самый быстрый", "Pick the fastest");
  String get fastestTag => _p("Eng tez", "Быстрый", "Fastest");
  String get refreshPing => _p("Pingni tekshirish", "Проверить пинг", "Test ping");
  String get start => _p("Boshlash", "Начать", "Start");
  String get again => _p("Qayta tekshirish", "Ещё раз", "Run again");
  String get testing => _p("Tekshirilmoqda…", "Проверка…", "Testing…");
  String get mbps => "Mbit/s";
  String get ms => _p("ms", "мс", "ms");
  String get yourIp => _p("IP manzil", "IP-адрес", "IP address");
  String get hidden => _p("IP yashirilgan", "IP скрыт", "IP hidden");
  String get speedHint => _p(
    "Tanlangan server orqali yuklash va yuborish tezligi o'lchanadi.",
    "Измеряется скорость загрузки и отдачи через выбранный сервер.",
    "Measures download and upload through the selected server.",
  );
  String get great => _p("A'lo! Video va o'yinlar uchun yetarli 🚀", "Отлично! Хватит для видео и игр 🚀", "Great! Enough for video and games 🚀");
  String get fine => _p("Yaxshi. Oddiy foydalanish uchun yetarli", "Хорошо. Хватит для обычного использования", "Good for everyday use");
  String get slow => _p("Sekin. Boshqa davlatni tanlab ko'ring", "Медленно. Попробуйте другую страну", "Slow. Try another location");
  String get session => _p("Ulanish vaqti", "Время подключения", "Session");
}

/// Ism boshidagi bayroq emojisini ajratadi; bo'lmasa davlat kodidan (DE -> 🇩🇪) yasaydi.
(String flag, String name) gegoSplitFlag(String raw, [String countryCode = '']) {
  final s = raw.trim();
  final runes = s.runes.toList();
  bool ri(int r) => r >= 0x1F1E6 && r <= 0x1F1FF;
  if (runes.length >= 2 && ri(runes[0]) && ri(runes[1])) {
    return (String.fromCharCodes(runes.sublist(0, 2)), String.fromCharCodes(runes.sublist(2)).trim());
  }
  final cc = countryCode.trim().toUpperCase();
  if (cc.length == 2 && RegExp(r'^[A-Z]{2}$').hasMatch(cc)) {
    return (String.fromCharCodes(cc.codeUnits.map((c) => 0x1F1E6 + c - 65)), s);
  }
  return ('🌐', s);
}

Color gegoPingColor(int ms) => ms <= 0
    ? gegoMut
    : ms < 100
    ? gegoGreen2
    : ms < 250
    ? gegoAmber
    : gegoRed;

class GegoHomeView extends StatelessWidget {
  const GegoHomeView({
    super.key,
    required this.s,
    required this.label,
    required this.connected,
    required this.busy,
    required this.failed,
    required this.hasKey,
    required this.keyName,
    required this.serverName,
    required this.adding,
    required this.onPower,
    required this.onServer,
    required this.onKey,
    required this.onBuy,
    required this.onSettings,
    this.onSpeed,
    this.onLogoTap,
    this.elapsed = '',
    this.down = '',
    this.up = '',
    this.ping = 0,
    this.ip = '',
    this.countryCode = '',
  });
  final GegoTexts s;
  final String label;
  final bool connected;
  final bool busy;
  final bool failed;
  final bool hasKey;
  final bool adding;
  final String keyName;
  final String serverName;
  final VoidCallback? onPower;
  final VoidCallback? onServer;
  final VoidCallback onKey;
  final VoidCallback onBuy;
  final VoidCallback onSettings;
  final VoidCallback? onSpeed;

  /// Logoni bosish (5 marta ketma-ket bosilsa yashirin konsol ochiladi).
  final VoidCallback? onLogoTap;

  /// Ulanganidan beri o'tgan vaqt (00:12:45), tezliklar ("1.2 MB/s"), ping (ms), IP.
  final String elapsed;
  final String down;
  final String up;
  final int ping;
  final String ip;
  final String countryCode;

  @override
  Widget build(BuildContext context) {
    final accent = connected ? gegoGreen : (failed ? gegoRed : gegoPurple);
    final (flag, country) = gegoSplitFlag(serverName, countryCode);
    return Scaffold(
      backgroundColor: gegoBg,
      body: Stack(
        children: [
          Positioned.fill(
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 600),
              decoration: BoxDecoration(
                gradient: RadialGradient(
                  center: const Alignment(0, -.55),
                  radius: 1.1,
                  colors: [Color.alphaBlend(accent.withValues(alpha: .30), gegoBg), gegoBg],
                  stops: const [0, .75],
                ),
              ),
            ),
          ),
          SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 480),
                child: LayoutBuilder(
                  builder: (context, box) => SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(minHeight: box.maxHeight - 24),
                      child: Column(
                        children: [
                          _header(),
                          const SizedBox(height: 14),
                          _statusPill(accent),
                          const SizedBox(height: 22),
                          _PowerButton(
                            connected: connected,
                            busy: busy,
                            failed: failed,
                            onTap: onPower,
                          ),
                          const SizedBox(height: 18),
                          AnimatedSwitcher(
                            duration: const Duration(milliseconds: 300),
                            child: Text(
                              connected && elapsed.isNotEmpty ? elapsed : (busy ? label : (failed ? s.fail : s.tap)),
                              key: ValueKey(connected && elapsed.isNotEmpty ? 't' : label),
                              style: TextStyle(
                                color: Colors.white,
                                fontSize: connected && elapsed.isNotEmpty ? 30 : 17,
                                fontWeight: FontWeight.w700,
                                letterSpacing: connected ? 1.5 : 0,
                                fontFeatures: const [FontFeature.tabularFigures()],
                              ),
                            ),
                          ),
                          if (connected && elapsed.isNotEmpty)
                            Text(s.session, style: const TextStyle(color: gegoMut, fontSize: 12.5)),
                          const SizedBox(height: 20),
                          Row(
                            children: [
                              Expanded(child: _Stat(icon: Icons.south_rounded, color: gegoGreen2, label: s.down, value: connected && down.isNotEmpty ? down : '—')),
                              const SizedBox(width: 8),
                              Expanded(child: _Stat(icon: Icons.north_rounded, color: gegoBlue, label: s.up, value: connected && up.isNotEmpty ? up : '—')),
                              const SizedBox(width: 8),
                              Expanded(
                                child: _Stat(
                                  icon: Icons.network_ping_rounded,
                                  color: gegoPingColor(ping),
                                  label: s.ping,
                                  value: connected && ping > 0 ? '$ping ${s.ms}' : '—',
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          if (hasKey)
                            _CountryCard(
                              s: s,
                              flag: flag,
                              name: country.isEmpty ? s.auto : country,
                              sub: connected ? (ip.isNotEmpty ? '${s.yourIp}: $ip' : s.hidden) : s.pickCountry,
                              ping: connected ? ping : 0,
                              onTap: onServer,
                            )
                          else
                            _noKeyCard(),
                          const SizedBox(height: 12),
                          Row(
                            children: [
                              Expanded(child: _Action(icon: Icons.speed_rounded, color: gegoGreen2, label: s.speedTest, onTap: onSpeed)),
                              const SizedBox(width: 8),
                              Expanded(child: _Action(icon: Icons.public_rounded, color: gegoBlue, label: s.countries, onTap: onServer)),
                              const SizedBox(width: 8),
                              Expanded(child: _Action(icon: Icons.vpn_key_rounded, color: gegoAmber, label: s.key, onTap: onKey)),
                              const SizedBox(width: 8),
                              Expanded(child: _Action(icon: Icons.send_rounded, color: gegoPink, label: s.bot, onTap: onBuy)),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _header() => Row(
    children: [
      GestureDetector(
        onTap: onLogoTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            boxShadow: [BoxShadow(color: gegoPurple.withValues(alpha: .5), blurRadius: 18)],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: Image.asset('assets/images/gego_logo.png', width: 44, height: 44),
          ),
        ),
      ),
      const SizedBox(width: 12),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('GegoVPN', style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800, letterSpacing: -.3)),
            Text(
              hasKey && keyName.isNotEmpty ? keyName : 'Fast · Secure · Unlimited',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: gegoMut, fontSize: 12.5),
            ),
          ],
        ),
      ),
      _RoundIcon(icon: Icons.tune_rounded, onTap: onSettings),
    ],
  );

  Widget _statusPill(Color accent) => AnimatedContainer(
    duration: const Duration(milliseconds: 400),
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
    decoration: BoxDecoration(
      color: accent.withValues(alpha: .12),
      borderRadius: BorderRadius.circular(99),
      border: Border.all(color: accent.withValues(alpha: .35)),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(connected ? Icons.verified_user_rounded : Icons.shield_outlined, size: 16, color: connected ? gegoGreen2 : (failed ? gegoRed : gegoMut)),
        const SizedBox(width: 7),
        Text(
          busy ? label : (connected ? s.safe : (failed ? s.fail : s.unsafe)),
          style: TextStyle(color: connected ? const Color(0xFFA7F3D0) : Colors.white, fontWeight: FontWeight.w600, fontSize: 13.5),
        ),
      ],
    ),
  );

  Widget _noKeyCard() => Container(
    padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(
      gradient: LinearGradient(colors: [gegoPurple.withValues(alpha: .22), gegoPink.withValues(alpha: .12)]),
      borderRadius: BorderRadius.circular(22),
      border: Border.all(color: gegoGlassLine),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Icon(Icons.vpn_key_rounded, color: gegoAmber, size: 20),
            const SizedBox(width: 8),
            Text(s.noKey, style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700)),
          ],
        ),
        const SizedBox(height: 6),
        Text(s.noKeyHint, style: const TextStyle(color: gegoMut, fontSize: 13.5, height: 1.35)),
        const SizedBox(height: 14),
        GegoGradientButton(text: s.paste, icon: Icons.content_paste_rounded, onTap: onKey, loading: adding),
      ],
    ),
  );
}

/// Katta ulash tugmasi: ulanayotganda aylanuvchi halqa, ulanganda yashil nafas oluvchi nur.
class _PowerButton extends StatefulWidget {
  const _PowerButton({required this.connected, required this.busy, required this.failed, this.onTap});
  final bool connected;
  final bool busy;
  final bool failed;
  final VoidCallback? onTap;

  @override
  State<_PowerButton> createState() => _PowerButtonState();
}

class _PowerButtonState extends State<_PowerButton> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 2400))..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final w = widget;
    final colors = w.connected
        ? const [gegoGreen, Color(0xFF059669)]
        : w.failed
        ? const [gegoRed, Color(0xFFB91C1C)]
        : const [gegoPurple, gegoPink];
    return SizedBox(
      width: 230,
      height: 230,
      child: AnimatedBuilder(
        animation: _c,
        builder: (context, _) {
          final t = _c.value;
          final breathe = .5 + .5 * math.sin(t * 2 * math.pi);
          return Stack(
            alignment: Alignment.center,
            children: [
              // tashqi to'lqinlar
              for (final k in [0.0, .5])
                if (w.connected || w.busy)
                  Opacity(
                    opacity: (1 - ((t + k) % 1)) * .35,
                    child: Container(
                      width: 160 + 70 * ((t + k) % 1),
                      height: 160 + 70 * ((t + k) % 1),
                      decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: colors[0], width: 2)),
                    ),
                  ),
              // aylanuvchi halqa (ulanmoqda)
              if (w.busy)
                Transform.rotate(
                  angle: t * 2 * math.pi * 2,
                  child: CustomPaint(size: const Size(196, 196), painter: _ArcPainter(colors[1])),
                ),
              // asosiy tugma
              Container(
                width: 168,
                height: 168,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: colors),
                  boxShadow: [
                    BoxShadow(
                      color: colors[0].withValues(alpha: w.connected ? .35 + .25 * breathe : .45),
                      blurRadius: w.connected ? 40 + 20 * breathe : 40,
                      spreadRadius: 2,
                    ),
                  ],
                  border: Border.all(color: Colors.white.withValues(alpha: .18), width: 1.5),
                ),
                child: Material(
                  color: Colors.transparent,
                  shape: const CircleBorder(),
                  child: InkWell(
                    customBorder: const CircleBorder(),
                    onTap: w.onTap,
                    child: Center(
                      child: Container(
                        width: 120,
                        height: 120,
                        decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.black.withValues(alpha: .14)),
                        child: Icon(Icons.power_settings_new_rounded, color: Colors.white, size: 64),
                      ),
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _ArcPainter extends CustomPainter {
  _ArcPainter(this.color);
  final Color color;
  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round
      ..shader = SweepGradient(colors: [color.withValues(alpha: 0), Colors.white]).createShader(rect);
    canvas.drawArc(rect.deflate(2), 0, math.pi * 1.4, false, p);
  }

  @override
  bool shouldRepaint(_ArcPainter old) => old.color != color;
}

class _Stat extends StatelessWidget {
  const _Stat({required this.icon, required this.color, required this.label, required this.value});
  final IconData icon;
  final Color color;
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
    decoration: BoxDecoration(color: gegoGlass, borderRadius: BorderRadius.circular(18), border: Border.all(color: gegoGlassLine)),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Icon(icon, size: 15, color: color),
            const SizedBox(width: 5),
            Flexible(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: gegoMut, fontSize: 11.5))),
          ],
        ),
        const SizedBox(height: 6),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(value, style: const TextStyle(color: Colors.white, fontSize: 15.5, fontWeight: FontWeight.w700)),
        ),
      ],
    ),
  );
}

class _CountryCard extends StatelessWidget {
  const _CountryCard({required this.s, required this.flag, required this.name, required this.sub, required this.ping, this.onTap});
  final GegoTexts s;
  final String flag;
  final String name;
  final String sub;
  final int ping;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: gegoGlass,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22), side: const BorderSide(color: gegoGlassLine)),
    child: InkWell(
      borderRadius: BorderRadius.circular(22),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: Colors.white.withValues(alpha: .07), borderRadius: BorderRadius.circular(15)),
              child: Text(flag, style: const TextStyle(fontSize: 28)),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(s.server, style: const TextStyle(color: gegoMut, fontSize: 12)),
                  Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 16.5, fontWeight: FontWeight.w700)),
                  Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: gegoMut, fontSize: 12)),
                ],
              ),
            ),
            if (ping > 0) ...[GegoSignal(ms: ping), const SizedBox(width: 8)],
            const Icon(Icons.chevron_right_rounded, color: Colors.white70),
          ],
        ),
      ),
    ),
  );
}

/// 4 ta ustunli signal belgisi (ping bo'yicha).
class GegoSignal extends StatelessWidget {
  const GegoSignal({super.key, required this.ms});
  final int ms;
  @override
  Widget build(BuildContext context) {
    final bars = ms <= 0 ? 0 : (ms < 60 ? 4 : ms < 120 ? 3 : ms < 250 ? 2 : 1);
    final c = gegoPingColor(ms);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        for (var i = 0; i < 4; i++)
          Container(
            width: 4,
            height: 6.0 + i * 4,
            margin: const EdgeInsets.only(left: 2),
            decoration: BoxDecoration(color: i < bars ? c : Colors.white24, borderRadius: BorderRadius.circular(2)),
          ),
      ],
    );
  }
}

class _Action extends StatelessWidget {
  const _Action({required this.icon, required this.color, required this.label, this.onTap});
  final IconData icon;
  final Color color;
  final String label;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: gegoGlass,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: const BorderSide(color: gegoGlassLine)),
    child: InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
        child: Column(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(color: color.withValues(alpha: .15), borderRadius: BorderRadius.circular(13)),
              child: Icon(icon, color: color, size: 21),
            ),
            const SizedBox(height: 7),
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w600)),
          ],
        ),
      ),
    ),
  );
}

class _RoundIcon extends StatelessWidget {
  const _RoundIcon({required this.icon, required this.onTap});
  final IconData icon;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: gegoGlass,
    shape: const CircleBorder(side: BorderSide(color: gegoGlassLine)),
    child: InkWell(
      customBorder: const CircleBorder(),
      onTap: onTap,
      child: Padding(padding: const EdgeInsets.all(11), child: Icon(icon, color: Colors.white, size: 21)),
    ),
  );
}

class GegoGradientButton extends StatelessWidget {
  const GegoGradientButton({super.key, required this.text, required this.icon, required this.onTap, this.loading = false, this.colors = const [gegoPurple, gegoPink]});
  final String text;
  final IconData icon;
  final VoidCallback? onTap;
  final bool loading;
  final List<Color> colors;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 54,
      decoration: BoxDecoration(
        gradient: LinearGradient(colors: colors),
        borderRadius: BorderRadius.circular(16),
        boxShadow: [BoxShadow(color: colors[0].withValues(alpha: .45), blurRadius: 22, offset: const Offset(0, 8))],
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: loading ? null : onTap,
          child: Center(
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (loading)
                  const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                else
                  Icon(icon, color: Colors.white),
                const SizedBox(width: 10),
                Text(text, style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
