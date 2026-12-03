// GegoVPN bosh ekranining ko'rinishi (faqat Flutter, holat tashqaridan beriladi).
import 'package:flutter/material.dart';

const _bg = Color(0xFF0B0714);
const _card = Color(0xFF171024);
const _line = Color(0xFF2A1F3D);
const _purple = Color(0xFF7C3AED);
const _purple2 = Color(0xFFA855F7);
const _green = Color(0xFF22C55E);
const _mut = Color(0xFF9B8FB5);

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
  });
  final GegoTexts s;
  final String label;
  final bool connected, busy, failed, hasKey, adding;
  final String keyName, serverName;
  final VoidCallback? onPower, onServer;
  final VoidCallback onKey, onBuy, onSettings;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _bg,
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
              child: Column(
                children: [
                  Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: Image.asset('assets/images/gego_logo.png', width: 36, height: 36),
                      ),
                      const SizedBox(width: 10),
                      const Text(
                        'GegoVPN',
                        style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800),
                      ),
                      const Spacer(),
                      IconButton(
                        onPressed: onSettings,
                        icon: const Icon(Icons.settings_outlined, color: _mut),
                      ),
                    ],
                  ),
                  Expanded(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        _PowerButton(connected: connected, busy: busy, failed: failed, onTap: onPower),
                        const SizedBox(height: 22),
                        Text(
                          label,
                          style: TextStyle(
                            color: connected ? _green : (failed ? Colors.redAccent : Colors.white),
                            fontSize: 22,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 6),
                        if (!connected && !busy && hasKey)
                          Text(s.tap, style: const TextStyle(color: _mut, fontSize: 14)),
                      ],
                    ),
                  ),
                  if (hasKey) ...[
                    _Tile(icon: Icons.public_rounded, title: s.server, value: serverName, onTap: onServer),
                    const SizedBox(height: 10),
                    _Tile(icon: Icons.vpn_key_rounded, title: keyName, value: s.change, onTap: onKey),
                  ] else
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: _card,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: _line),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            s.noKey,
                            style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700),
                          ),
                          const SizedBox(height: 6),
                          Text(s.noKeyHint, style: const TextStyle(color: _mut, fontSize: 14, height: 1.35)),
                          const SizedBox(height: 14),
                          _BigButton(text: s.paste, icon: Icons.content_paste_rounded, loading: adding, onTap: onKey),
                        ],
                      ),
                    ),
                  const SizedBox(height: 10),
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
        ? const [Color(0xFF16A34A), _green]
        : failed
        ? const [Color(0xFFB91C1C), Color(0xFFEF4444)]
        : const [_purple, _purple2];
    return Semantics(
      button: true,
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 250),
          width: 190,
          height: 190,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
            boxShadow: [BoxShadow(color: colors.last.withValues(alpha: .45), blurRadius: 48, spreadRadius: 4)],
          ),
          child: Center(
            child: busy
                ? const SizedBox(
                    width: 64,
                    height: 64,
                    child: CircularProgressIndicator(color: Colors.white, strokeWidth: 5),
                  )
                : const Icon(Icons.power_settings_new_rounded, size: 84, color: Colors.white),
          ),
        ),
      ),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.icon, required this.title, required this.value, this.onTap});
  final IconData icon;
  final String title;
  final String value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: _card,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: _line),
          ),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: _purple.withValues(alpha: .18),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(icon, color: _purple2, size: 22),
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
                      style: const TextStyle(color: Colors.white, fontSize: 15.5, fontWeight: FontWeight.w600),
                    ),
                  ],
                ),
              ),
              if (onTap != null) const Icon(Icons.chevron_right_rounded, color: _mut),
            ],
          ),
        ),
      ),
    );
  }
}

class _BigButton extends StatelessWidget {
  const _BigButton({required this.text, required this.icon, required this.onTap, this.loading = false});
  final String text;
  final IconData icon;
  final VoidCallback onTap;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      height: 52,
      child: FilledButton.icon(
        style: FilledButton.styleFrom(
          backgroundColor: _purple,
          foregroundColor: Colors.white,
          disabledBackgroundColor: _purple.withValues(alpha: .5),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
        onPressed: loading ? null : onTap,
        icon: loading
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
              )
            : Icon(icon),
        label: Text(text, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
      ),
    );
  }
}
