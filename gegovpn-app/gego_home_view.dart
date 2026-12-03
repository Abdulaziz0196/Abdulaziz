// GegoVPN bosh ekranining ko'rinishi (faqat Flutter, holat tashqaridan beriladi).
import 'package:flutter/material.dart';

const _bg = Color(0xFF07040F);
const _purple = Color(0xFF7C3AED);
const _purple2 = Color(0xFFA855F7);
const _pink = Color(0xFFD946EF);
const _green = Color(0xFF10B981);
const _green2 = Color(0xFF34D399);
const _red = Color(0xFFEF4444);
const _mut = Color(0xFF9B8FB5);
const _glass = Color(0x0FFFFFFF);
const _glassLine = Color(0x1AFFFFFF);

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
  String get server => _p("Server", "Сервер", "Server");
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
}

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
    this.onLogoTap,
    this.elapsed = '',
    this.down = '',
    this.up = '',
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

  /// Logoni bosish (5 marta ketma-ket bosilsa yashirin konsol ochiladi).
  final VoidCallback? onLogoTap;

  /// Ulanganidan beri o'tgan vaqt (00:12:45), tezliklar ("1.2 MB/s").
  final String elapsed;
  final String down;
  final String up;

  @override
  Widget build(BuildContext context) {
    final accent = connected ? _green : (failed ? _red : _purple);
    return Scaffold(
      backgroundColor: _bg,
      body: Stack(
        children: [
          // fon: yuqoridan holatga mos rangli nur
          Positioned.fill(
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 500),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    Color.alphaBlend(accent.withValues(alpha: .32), _bg),
                    Color.alphaBlend(accent.withValues(alpha: .10), _bg),
                    _bg,
                  ],
                  stops: const [0, .45, .8],
                ),
              ),
            ),
          ),
          SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 480),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
                  child: Column(
                    children: [
                      _header(),
                      Expanded(child: _center()),
                      if (hasKey) ...[
                        _Tile(
                          leading: const Icon(Icons.public_rounded, color: Colors.white, size: 22),
                          title: s.server,
                          value: serverName,
                          onTap: onServer,
                        ),
                        const SizedBox(height: 10),
                        _Tile(
                          leading: const Icon(Icons.vpn_key_rounded, color: Colors.white, size: 20),
                          title: keyName,
                          value: s.change,
                          onTap: onKey,
                        ),
                      ] else
                        _noKeyCard(),
                      const SizedBox(height: 6),
                      TextButton.icon(
                        onPressed: onBuy,
                        icon: const Icon(Icons.send_rounded, size: 18, color: _purple2),
                        label: Text(
                          s.buy,
                          style: const TextStyle(color: _purple2, fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _header() {
    return Row(
      children: [
        GestureDetector(
          onTap: onLogoTap,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(11),
            child: Image.asset('assets/images/gego_logo.png', width: 38, height: 38),
          ),
        ),
        const SizedBox(width: 10),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ShaderMask(
              shaderCallback: (r) => const LinearGradient(colors: [Colors.white, Color(0xFFE9D5FF)]).createShader(r),
              child: const Text(
                'GegoVPN',
                style: TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w800, letterSpacing: .2),
              ),
            ),
            const SizedBox(height: 2),
            Row(
              children: [
                Container(
                  width: 7,
                  height: 7,
                  decoration: BoxDecoration(
                    color: connected ? _green2 : _mut,
                    shape: BoxShape.circle,
                    boxShadow: connected ? [const BoxShadow(color: _green2, blurRadius: 6)] : null,
                  ),
                ),
                const SizedBox(width: 6),
                Text(
                  connected ? s.safe : s.unsafe,
                  style: TextStyle(color: connected ? _green2 : _mut, fontSize: 12, fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ],
        ),
        const Spacer(),
        _GlassIcon(icon: Icons.tune_rounded, onTap: onSettings),
      ],
    );
  }

  Widget _center() {
    return Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        _PowerButton(connected: connected, busy: busy, failed: failed, onTap: onPower),
        const SizedBox(height: 26),
        Text(
          label,
          style: TextStyle(
            color: connected ? _green2 : (failed ? _red : Colors.white),
            fontSize: 24,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 6),
        if (connected && elapsed.isNotEmpty)
          Text(
            elapsed,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 15,
              fontWeight: FontWeight.w600,
              fontFeatures: [FontFeature.tabularFigures()],
              letterSpacing: 1,
            ),
          )
        else if (!connected && !busy && hasKey)
          Text(s.tap, style: const TextStyle(color: _mut, fontSize: 14)),
        if (connected) ...[
          const SizedBox(height: 18),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              _Speed(icon: Icons.south_rounded, label: s.down, value: down.isEmpty ? '0 B/s' : down, color: _green2),
              const SizedBox(width: 10),
              _Speed(icon: Icons.north_rounded, label: s.up, value: up.isEmpty ? '0 B/s' : up, color: _purple2),
            ],
          ),
        ],
      ],
    );
  }

  Widget _noKeyCard() {
    return _GlassBox(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.key_rounded, color: _purple2, size: 20),
              const SizedBox(width: 8),
              Text(
                s.noKey,
                style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(s.noKeyHint, style: const TextStyle(color: _mut, fontSize: 14, height: 1.35)),
          const SizedBox(height: 14),
          _GradientButton(text: s.paste, icon: Icons.content_paste_rounded, loading: adding, onTap: onKey),
        ],
      ),
    );
  }
}

class _PowerButton extends StatelessWidget {
  const _PowerButton({required this.connected, required this.busy, required this.failed, required this.onTap});
  final bool connected;
  final bool busy;
  final bool failed;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = connected
        ? const [Color(0xFF059669), _green2]
        : failed
        ? const [Color(0xFFB91C1C), _red]
        : const [_purple, _pink];
    final ring = colors.last;
    Widget halo(double size, double a) => Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: ring.withValues(alpha: a * .35),
        border: Border.all(color: ring.withValues(alpha: a), width: 1.2),
      ),
    );
    return Semantics(
      button: true,
      child: GestureDetector(
        onTap: onTap,
        child: SizedBox(
          width: 260,
          height: 260,
          child: Stack(
            alignment: Alignment.center,
            children: [
              halo(260, .10),
              halo(220, .18),
              AnimatedContainer(
                duration: const Duration(milliseconds: 300),
                width: 172,
                height: 172,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                  boxShadow: [BoxShadow(color: ring.withValues(alpha: .55), blurRadius: 50, spreadRadius: 2)],
                  border: Border.all(color: Colors.white.withValues(alpha: .22), width: 2),
                ),
                child: Center(
                  child: busy
                      ? const SizedBox(
                          width: 58,
                          height: 58,
                          child: CircularProgressIndicator(color: Colors.white, strokeWidth: 5),
                        )
                      : const Icon(Icons.power_settings_new_rounded, size: 76, color: Colors.white),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _GlassBox extends StatelessWidget {
  const _GlassBox({required this.child, this.padding = EdgeInsets.zero});
  final Widget child;
  final EdgeInsets padding;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: padding,
    decoration: BoxDecoration(
      color: _glass,
      borderRadius: BorderRadius.circular(22),
      border: Border.all(color: _glassLine),
    ),
    child: child,
  );
}

class _GlassIcon extends StatelessWidget {
  const _GlassIcon({required this.icon, required this.onTap});
  final IconData icon;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: _glass,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: const BorderSide(color: _glassLine),
    ),
    child: InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: SizedBox(width: 44, height: 44, child: Icon(icon, color: Colors.white, size: 22)),
    ),
  );
}

class _Speed extends StatelessWidget {
  const _Speed({required this.icon, required this.label, required this.value, required this.color});
  final IconData icon;
  final String label;
  final String value;
  final Color color;
  @override
  Widget build(BuildContext context) => Container(
    width: 140,
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
    decoration: BoxDecoration(
      color: _glass,
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: _glassLine),
    ),
    child: Row(
      children: [
        Container(
          width: 30,
          height: 30,
          decoration: BoxDecoration(color: color.withValues(alpha: .16), borderRadius: BorderRadius.circular(10)),
          child: Icon(icon, color: color, size: 17),
        ),
        const SizedBox(width: 9),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: const TextStyle(color: _mut, fontSize: 11)),
              Text(
                value,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: Colors.white, fontSize: 13.5, fontWeight: FontWeight.w700),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _Tile extends StatelessWidget {
  const _Tile({required this.leading, required this.title, required this.value, this.onTap});
  final Widget leading;
  final String title;
  final String value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: _glass,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: const BorderSide(color: _glassLine),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [_purple, _pink],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(13),
                ),
                child: Center(child: leading),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: _mut, fontSize: 12.5),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      value,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: Colors.white, fontSize: 15.5, fontWeight: FontWeight.w700),
                    ),
                  ],
                ),
              ),
              if (onTap != null)
                Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(color: _glass, borderRadius: BorderRadius.circular(10)),
                  child: const Icon(Icons.chevron_right_rounded, color: Colors.white, size: 20),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _GradientButton extends StatelessWidget {
  const _GradientButton({required this.text, required this.icon, required this.onTap, this.loading = false});
  final String text;
  final IconData icon;
  final VoidCallback onTap;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 54,
      decoration: BoxDecoration(
        gradient: const LinearGradient(colors: [_purple, _pink]),
        borderRadius: BorderRadius.circular(16),
        boxShadow: [BoxShadow(color: _purple.withValues(alpha: .45), blurRadius: 22, offset: const Offset(0, 8))],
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
                  const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  )
                else
                  Icon(icon, color: Colors.white),
                const SizedBox(width: 10),
                Text(
                  text,
                  style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
