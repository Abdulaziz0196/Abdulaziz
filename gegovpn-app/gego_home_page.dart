// GegoVPN: oddiy bosh ekran. Logo, katta ulash tugmasi, server, "Kalitni qo'yish".
// patch.py bu faylni lib/features/home/widget/home_page.dart o'rniga qo'yadi.
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_hooks/flutter_hooks.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:hiddify/core/localization/locale_extensions.dart';
import 'package:hiddify/core/localization/locale_preferences.dart';
import 'package:hiddify/core/localization/translations.dart';
import 'package:hiddify/core/router/dialog/dialog_notifier.dart';
import 'package:hiddify/features/connection/model/connection_status.dart';
import 'package:hiddify/features/home/widget/gego_home_view.dart';
import 'package:hiddify/features/home/widget/gego_sheets.dart';
import 'package:hiddify/features/home/widget/gego_servers.dart';
import 'package:hiddify/features/connection/notifier/connection_notifier.dart';
import 'package:hiddify/features/profile/data/profile_data_providers.dart';
import 'package:hiddify/features/profile/notifier/active_profile_notifier.dart';
import 'package:hiddify/features/profile/model/profile_entity.dart';
import 'package:hiddify/features/profile/notifier/profile_notifier.dart';
import 'package:hiddify/features/proxy/active/active_proxy_notifier.dart';
import 'package:hiddify/features/proxy/model/proxy_entity.dart';
import 'package:hiddify/features/stats/notifier/stats_notifier.dart';
import 'package:hiddify/utils/uri_utils.dart';
import 'package:hooks_riverpod/hooks_riverpod.dart';

const _card = gegoSheet;
const _mut = Color(0xFF9B8FB5);
const _botUrl = 'https://t.me/gegovpnapp';

/// Faqat sinov uchun (yashirin konsol yoki kalit o'rniga yozish). Haqiqiy mijoz kaliti emas.
/// admin1 — Psiphon (davlatlar bo'yicha) + Cloudflare WARP, Hiddify'ning o'z formatida.
const _testProfile = '''
//profile-title: GegoVPN TEST
//profile-update-interval: 0
psiphon://auto/#⚡️ Psiphon (avtomatik)
psiphon://auto/?region=DE#🇩🇪 Germaniya
psiphon://auto/?region=NL#🇳🇱 Niderlandiya
psiphon://auto/?region=FI#🇫🇮 Finlandiya
psiphon://auto/?region=GB#🇬🇧 Angliya
psiphon://auto/?region=FR#🇫🇷 Fransiya
psiphon://auto/?region=US#🇺🇸 AQSH
psiphon://auto/?region=CA#🇨🇦 Kanada
psiphon://auto/?region=SG#🇸🇬 Singapur
psiphon://auto/?region=JP#🇯🇵 Yaponiya
warp://B1@auto#🌐 WARP+ -> warp://B2@auto?ifpm=m4#WARP
warp://auto#🌐 WARP
''';

/// admin2 — Hiddify jamoasi yuritadigan bepul obuna (WARP va Psiphon, o'zi yangilanadi).
const _hiddifyFree = 'https://raw.githubusercontent.com/hiddify/hiddify-app/refs/heads/main/test.configs/warp';

/// admin3 — ochiq internetdan yig'ilgan bepul serverlar (ishlashi kafolatlanmaydi).
/// Begona serverlar bo'lgani uchun ustidan WARP himoya qatlami qo'yiladi.
const _publicFree = 'https://raw.githubusercontent.com/4n0nymou3/multi-proxy-config-fetcher/refs/heads/main/configs/proxy_configs.txt';

class HomePage extends HookConsumerWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final loc = ref.watch(localePreferencesProvider);
    final s = GegoTexts(loc.flutterLocale.languageCode);
    final status = ref.watch(connectionNotifierProvider);
    final profile = ref.watch(activeProfileProvider).valueOrNull;
    final adding = ref.watch(addProfileNotifierProvider).isLoading;

    // ulanmasdan ham: birinchi ishlaydigan serverning haqiqiy pingi (telefondan serverga)
    final idle = useState<GegoServer?>(null);
    final idlePing = useState<int?>(null);
    useEffect(() {
      var dead = false;
      () async {
        final l = await gegoLoadServers();
        final x = l.where((e) => e.live && e.host.isNotEmpty).firstOrNull;
        if (dead || x == null) return;
        idle.value = x;
        final p = await gegoTcpPing(x.host, x.port);
        if (!dead) idlePing.value = p;
      }();
      return () => dead = true;
    }, const []);

    final st = status.valueOrNull;
    final failed = status is AsyncError || (st is Disconnected && st.connectionFailure != null);
    final connected = st is Connected || st is NoAvailableProxies || st is HotReloading;
    final busy = st is Connecting || st is Waiting || st is Disconnecting;
    final label = switch (st) {
      _ when failed => s.fail,
      Connected() || HotReloading() => s.on,
      NoAvailableProxies() => s.on,
      Connecting() || Waiting() => s.wait,
      Disconnecting() => s.stop,
      _ => s.off,
    };

    // ulanganidan beri o'tgan vaqt: har soniyada yangilanadi, faqat ulangan paytda
    final since = useRef<DateTime?>(null);
    final tick = useState(0);
    if (connected) {
      since.value ??= DateTime.now();
    } else if (!busy) {
      since.value = null;
    }
    useEffect(() {
      if (!connected) return null;
      final t = Timer.periodic(const Duration(seconds: 1), (_) => tick.value++);
      return t.cancel;
    }, [connected]);
    final elapsed = since.value == null ? '' : _hms(DateTime.now().difference(since.value!));
    final (down, up) = connected
        ? ref.watch(
            statsNotifierProvider.select((v) {
              final x = v.valueOrNull;
              return x == null ? ('', '') : (_speed(x.downlink.toInt()), _speed(x.uplink.toInt()));
            }),
          )
        : ('', '');

    // logoni 3 soniya ichida 5 marta bosish -> yashirin konsol
    final taps = useRef(<DateTime>[]);
    void onLogoTap() {
      final now = DateTime.now();
      taps.value = [...taps.value.where((t) => now.difference(t) < const Duration(seconds: 3)), now];
      if (taps.value.length >= 5) {
        taps.value = [];
        _console(context, ref, s);
      }
    }

    String serverName = s.auto;
    var ping = 0;
    var ip = '';
    var cc = '';
    if (st != null && st.isRunning) {
      final active = ref.watch(activeProxyNotifierProvider).valueOrNull;
      if (active != null) {
        final n = active.tagDisplay.isNotEmpty ? active.tagDisplay : active.name;
        if (n.isNotEmpty) serverName = n;
        final d = active.urlTestDelay;
        if (d > 0 && d < 65000) ping = d;
        if (active.hasIp) ip = active.ipinfo.ip;
        cc = active.ipinfo.countryCode;
      }
    }

    return GegoHomeView(
      s: s,
      label: label,
      connected: connected,
      busy: busy,
      failed: failed,
      hasKey: profile != null,
      keyName: profile?.name ?? '',
      serverName: serverName,
      adding: adding,
      onPower: busy && st is Disconnecting ? null : () => _toggle(context, ref, s, st),
      onServer: () => showGegoSheet(context, connected ? GegoCountrySheet(s: s) : GegoServersSheet(s: s)),
      idleFlag: idle.value?.flag ?? '',
      idleName: idle.value?.name ?? '',
      idlePing: idlePing.value,
      onSpeed: () => showGegoSheet(context, GegoSpeedSheet(s: s)),
      langFlag: gegoFlag(loc.flagCountryCode),
      onLang: () => showGegoSheet(context, GegoLangSheet(s: s)),
      ping: ping,
      ip: ip,
      countryCode: cc,
      onKey: () => _addKey(context, ref, s, ask: profile != null),
      onBuy: () => UriUtils.tryLaunch(Uri.parse(_botUrl)),
      onSettings: () => context.goNamed('settings'),
      onLogoTap: onLogoTap,
      elapsed: elapsed,
      down: down,
      up: up,
    );
  }

  static String _hms(Duration d) {
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(d.inHours)}:${two(d.inMinutes % 60)}:${two(d.inSeconds % 60)}';
  }

  static String _speed(num bps) {
    if (bps < 1024) return '${bps.toInt()} B/s';
    if (bps < 1024 * 1024) return '${(bps / 1024).toStringAsFixed(0)} KB/s';
    return '${(bps / 1024 / 1024).toStringAsFixed(1)} MB/s';
  }

  Future<void> _toggle(BuildContext context, WidgetRef ref, GegoTexts s, ConnectionStatus? st) async {
    final notifier = ref.read(connectionNotifierProvider.notifier);
    if (st == null || st is Disconnected) {
      if (ref.read(activeProfileProvider).valueOrNull == null) {
        await _addKey(context, ref, s);
        return;
      }
      if (!await ref.read(dialogNotifierProvider.notifier).showExperimentalFeatureNotice()) return;
    }
    await HapticFeedback.lightImpact();
    await notifier.toggleConnection();
  }

  /// Avval buferdagi matnni oladi; u kalitga o'xshamasa (yoki [ask] bo'lsa), yozish oynasini ochadi.
  /// Yangi kalit muvaffaqiyatli qo'shilgach, eski kalitlar o'chiriladi (bitta joyda faqat bitta kalit).
  Future<void> _addKey(BuildContext context, WidgetRef ref, GegoTexts s, {bool ask = false}) async {
    final clip = (await Clipboard.getData(Clipboard.kTextPlain))?.text?.trim() ?? '';
    String? input = (!ask && _looksLikeKey(clip)) ? clip : null;
    if (input == null) {
      if (!context.mounted) return;
      input = await _askKey(context, s, clip);
    }
    if (input == null || input.trim().isEmpty) return;
    input = input.trim();
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (input == _clearCmd) {
      await _clearProfiles(ref, all: true);
      messenger?.showSnackBar(SnackBar(content: Text(s.cleared)));
      return;
    }
    // Sinov: ulanish (ayniqsa buzilgan) obunani yuklashga xalaqit bermasligi uchun avval uziladi
    await ref.read(connectionNotifierProvider.notifier).abortConnection();
    final low = input.toLowerCase();
    if (low == 'admin1' || low == 'admin2' || low == 'admin3') return _addTest(ref, low);
    await ref.read(addProfileNotifierProvider.notifier).addClipboard(input);
    if (ref.read(addProfileNotifierProvider).hasError) return;
    await _clearProfiles(ref, all: false);
  }

  static const _clearCmd = '__gego_clear__';

  /// Profillarni o'chiradi. [all] false bo'lsa faqat faol bo'lmaganlari (ya'ni eskilari) o'chadi.
  static Future<void> _clearProfiles(WidgetRef ref, {required bool all}) async {
    try {
      await ref.read(connectionNotifierProvider.notifier).abortConnection();
      final repo = ref.read(profileRepositoryProvider).requireValue;
      final list = await repo.watchAll().first.then((e) => e.getOrElse((_) => <ProfileEntity>[]));
      final victims = all ? list : list.where((p) => !p.active).toList();
      // faol profil oxirida o'chiriladi (boshqasi faol bo'lib qolmasligi uchun)
      final ordered = [...victims.where((p) => !p.active), ...victims.where((p) => p.active)];
      for (final p in ordered) {
        await repo.deleteById(p.id, p.active).run();
      }
    } catch (_) {}
  }

  /// Yashirin konsol: `admin1` - bepul test serverlar (WARP + Psiphon davlatlari).
  Future<void> _console(BuildContext context, WidgetRef ref, GegoTexts s) async {
    await HapticFeedback.mediumImpact();
    if (!context.mounted) return;
    final c = TextEditingController();
    const mono = TextStyle(color: Color(0xFF34D399), fontFamily: 'monospace', fontSize: 15);
    final cmd = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: const Color(0xFF05030A),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: Color(0x3334D399)),
        ),
        title: Row(
          children: [
            const Icon(Icons.terminal_rounded, color: Color(0xFF34D399)),
            const SizedBox(width: 8),
            Text(s.console, style: const TextStyle(color: Colors.white)),
          ],
        ),
        content: TextField(
          controller: c,
          autofocus: true,
          autocorrect: false,
          enableSuggestions: false,
          style: mono,
          cursorColor: const Color(0xFF34D399),
          onSubmitted: (v) => Navigator.pop(ctx, v),
          decoration: const InputDecoration(
            prefixText: '> ',
            prefixStyle: mono,
            hintText: 'admin1 · admin2 · admin3 · clear',
            hintStyle: TextStyle(color: Color(0x5534D399), fontFamily: 'monospace'),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(s.cancel)),
          FilledButton(onPressed: () => Navigator.pop(ctx, c.text), child: Text(s.run)),
        ],
      ),
    );
    final v = cmd?.trim().toLowerCase() ?? '';
    if (v.isEmpty || !context.mounted) return;
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (v == 'clear' || v == 'tozala') {
      await _clearProfiles(ref, all: true);
      messenger?.showSnackBar(SnackBar(content: Text(s.cleared)));
    } else if (v == 'admin1' || v == 'admin2' || v == 'admin3') {
      await _addTest(ref, v);
      messenger?.showSnackBar(SnackBar(content: Text('✅ $v')));
    } else {
      messenger?.showSnackBar(SnackBar(content: Text('${s.unknown}: $v')));
    }
  }

  static Future<void> _addTest(WidgetRef ref, String cmd) {
    final n = ref.read(addProfileNotifierProvider.notifier);
    return switch (cmd) {
      'admin2' => n.addManual(url: _hiddifyFree, userOverride: const UserOverride(name: 'Bepul: WARP & Psiphon', updateInterval: 12)),
      'admin3' => n.addManual(
        url: _publicFree,
        userOverride: const UserOverride(name: 'Bepul: ochiq serverlar', updateInterval: 12, extraSecurity: 'warp'),
      ),
      _ => n.addClipboard(_testProfile),
    };
  }

  static bool _looksLikeKey(String v) =>
      v.isNotEmpty && (v.contains('://') || RegExp(r'^admin[123]$').hasMatch(v.toLowerCase())) && !v.contains(' ');

  Future<String?> _askKey(BuildContext context, GegoTexts s, String initial) {
    final c = TextEditingController(text: initial.length < 4000 ? initial : '');
    return showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: _card,
        title: Text(s.dlgTitle, style: const TextStyle(color: Colors.white)),
        content: TextField(
          controller: c,
          autofocus: true,
          maxLines: 3,
          minLines: 1,
          style: const TextStyle(color: Colors.white),
          decoration: InputDecoration(
            hintText: s.dlgHint,
            hintStyle: const TextStyle(color: _mut),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, _clearCmd), child: Text(s.clearKeys, style: const TextStyle(color: Color(0xFFF87171)))),
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(s.cancel)),
          FilledButton(onPressed: () => Navigator.pop(ctx, c.text), child: Text(s.ok)),
        ],
      ),
    );
  }
}
