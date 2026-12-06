// GegoVPN: davlat tanlash va tezlik testi oynalari (pastdan chiqadi).
import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_hooks/flutter_hooks.dart';
import 'package:hiddify/core/localization/locale_extensions.dart';
import 'package:hiddify/core/localization/locale_preferences.dart';
import 'package:hiddify/core/localization/translations.dart';
import 'package:hiddify/features/connection/notifier/connection_notifier.dart';
import 'package:hiddify/features/home/widget/gego_home_view.dart';
import 'package:hiddify/features/home/widget/gego_servers.dart';
import 'package:hiddify/features/proxy/active/active_proxy_notifier.dart';
import 'package:hiddify/features/proxy/model/proxy_entity.dart';
import 'package:hiddify/features/proxy/overview/proxies_overview_notifier.dart';
import 'package:hiddify/hiddifycore/generated/v2/hcore/hcore.pb.dart';
import 'package:hooks_riverpod/hooks_riverpod.dart';

Future<void> showGegoSheet(BuildContext context, Widget child) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  backgroundColor: Colors.transparent,
  barrierColor: Colors.black54,
  builder: (_) => child,
);

class _SheetFrame extends StatelessWidget {
  const _SheetFrame({required this.title, required this.child, this.action, this.icon = Icons.public_rounded, this.color = gegoBlue});
  final String title;
  final Widget child;
  final Widget? action;
  final IconData icon;
  final Color color;
  @override
  Widget build(BuildContext context) => Container(
    constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .86),
    decoration: const BoxDecoration(
      color: gegoSheet,
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      border: Border(top: BorderSide(color: gegoGlassLine)),
    ),
    child: SafeArea(
      top: false,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const SizedBox(height: 10),
          Container(width: 42, height: 5, decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(9))),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 12, 8),
            child: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(color: color.withValues(alpha: .15), borderRadius: BorderRadius.circular(12)),
                  child: Icon(icon, color: color, size: 20),
                ),
                const SizedBox(width: 12),
                Expanded(child: Text(title, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800))),
                if (action != null) action!,
              ],
            ),
          ),
          Flexible(child: child),
        ],
      ),
    ),
  );
}

class _NotConnected extends ConsumerWidget {
  const _NotConnected({required this.s});
  final GegoTexts s;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Padding(
    padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(Icons.cloud_off_rounded, color: gegoMut, size: 44),
        const SizedBox(height: 10),
        Text(s.connectFirst, textAlign: TextAlign.center, style: const TextStyle(color: gegoMut, fontSize: 14.5)),
        const SizedBox(height: 18),
        GegoGradientButton(
          text: s.connect,
          icon: Icons.power_settings_new_rounded,
          onTap: () async {
            Navigator.of(context).pop();
            await ref.read(connectionNotifierProvider.notifier).toggleConnection();
          },
        ),
      ],
    ),
  );
}

// ---------------------------------------------------------------- davlatlar

class GegoCountrySheet extends HookConsumerWidget {
  const GegoCountrySheet({super.key, required this.s});
  final GegoTexts s;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final group = ref.watch(proxiesOverviewNotifierProvider).valueOrNull;
    final testing = useState(false);
    // ochilganda pinglarni bir marta tekshiradi
    useEffect(() {
      if (group != null) {
        Future.microtask(() => ref.read(proxiesOverviewNotifierProvider.notifier).urlTest(group.tag).catchError((_) {}));
      }
      return null;
    }, [group?.tag]);

    Future<void> refresh() async {
      if (group == null || testing.value) return;
      testing.value = true;
      try {
        await ref.read(proxiesOverviewNotifierProvider.notifier).urlTest(group.tag);
      } catch (_) {}
      await Future<void>.delayed(const Duration(milliseconds: 1500));
      if (context.mounted) testing.value = false;
    }

    final items = group?.items.where((e) => e.isVisible && !e.tag.contains('§hide§')).toList() ?? <OutboundInfo>[];
    bool okMs(int d) => d > 0 && d < 65000;
    // avtomatik guruh tepada, keyin pingi eng pastdan boshlab
    int rank(OutboundInfo o) => o.isGroup ? -1 : (okMs(o.urlTestDelay) ? o.urlTestDelay : 1 << 30);
    items.sort((a, b) => rank(a).compareTo(rank(b)));
    final fastestTag = items.where((o) => !o.isGroup && okMs(o.urlTestDelay)).map((o) => o.tag).firstOrNull;

    Future<void> pickFastest() async {
      if (group == null || testing.value) return;
      testing.value = true;
      final n = ref.read(proxiesOverviewNotifierProvider.notifier);
      try {
        await n.urlTest(group.tag);
      } catch (_) {}
      await Future<void>.delayed(const Duration(milliseconds: 2500));
      final g = ref.read(proxiesOverviewNotifierProvider).valueOrNull ?? group;
      OutboundInfo? best;
      for (final o in g.items) {
        if (o.isGroup || !o.isVisible) continue;
        if (okMs(o.urlTestDelay) && (best == null || o.urlTestDelay < best.urlTestDelay)) best = o;
      }
      if (best != null) await n.changeProxy(g.tag, best.tag);
      if (context.mounted) {
        testing.value = false;
        Navigator.of(context).pop();
      }
    }
    return _SheetFrame(
      title: s.pickCountry,
      action: group == null
          ? null
          : IconButton(
              tooltip: s.refreshPing,
              onPressed: refresh,
              icon: testing.value
                  ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Icon(Icons.refresh_rounded, color: Colors.white),
            ),
      child: group == null
          ? _NotConnected(s: s)
          : ListView.separated(
              shrinkWrap: true,
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
              itemCount: items.length + 1,
              separatorBuilder: (_, _) => const SizedBox(height: 8),
              itemBuilder: (context, i) {
                if (i == 0) {
                  return GegoGradientButton(
                    text: testing.value ? s.testing : s.fastest,
                    icon: Icons.bolt_rounded,
                    loading: testing.value,
                    onTap: pickFastest,
                    colors: const [gegoGreen, Color(0xFF0EA5E9)],
                  );
                }
                final o = items[i - 1];
                final selected = group.selected == o.tag;
                final (flag, name) = o.isGroup
                    ? ('⚡️', o.type.toLowerCase().contains('urltest') || o.name.toLowerCase().contains('auto') ? s.auto : o.name)
                    : gegoSplitFlag(o.tagDisplay.isNotEmpty ? o.tagDisplay : o.name, o.ipinfo.countryCode);
                final ms = o.urlTestDelay;
                return _CountryRow(
                  flag: flag,
                  name: name.isEmpty ? o.name : name,
                  sub: o.isGroup && o.groupSelectedTagDisplay.isNotEmpty ? o.groupSelectedTagDisplay : '',
                  ms: ms > 0 && ms < 65000 ? ms : 0,
                  failed: ms >= 65000,
                  selected: selected,
                  fastest: o.tag == fastestTag ? s.fastestTag : '',
                  ms_: s.ms,
                  onTap: () async {
                    await HapticFeedback.selectionClick();
                    await ref.read(proxiesOverviewNotifierProvider.notifier).changeProxy(group.tag, o.tag);
                    if (context.mounted) Navigator.of(context).pop();
                  },
                );
              },
            ),
    );
  }
}


/// Ulanmagan paytdagi davlatlar ro'yxati: haqiqiy ping (telefondan serverga) va "Tez orada" davlatlar.
class GegoServersSheet extends HookWidget {
  const GegoServersSheet({super.key, required this.s});
  final GegoTexts s;

  @override
  Widget build(BuildContext context) {
    final servers = useState<List<GegoServer>>(gegoFallbackServers);
    final pings = useState<Map<String, int>>({});
    final testing = useState(false);

    Future<void> run() async {
      testing.value = true;
      final l = await gegoLoadServers();
      if (!context.mounted) return;
      servers.value = l;
      pings.value = {};
      for (final x in l.where((x) => x.live && x.host.isNotEmpty)) {
        final p = await gegoTcpPing(x.host, x.port);
        if (!context.mounted) return;
        pings.value = {...pings.value, x.name: p};
      }
      if (context.mounted) testing.value = false;
    }

    useEffect(() {
      Future.microtask(run);
      return null;
    }, const []);

    final live = servers.value.where((x) => x.live).toList()
      ..sort((a, b) {
        int r(GegoServer x) => (pings.value[x.name] ?? 0) > 0 ? pings.value[x.name]! : 1 << 30;
        return r(a).compareTo(r(b));
      });
    final soon = servers.value.where((x) => !x.live).toList();
    return _SheetFrame(
      title: s.pickCountry,
      action: IconButton(
        tooltip: s.refreshPing,
        onPressed: testing.value ? null : run,
        icon: testing.value
            ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
            : const Icon(Icons.refresh_rounded, color: Colors.white),
      ),
      child: ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
        children: [
          Padding(
            padding: const EdgeInsets.only(bottom: 10, left: 4),
            child: Text(s.serversHint, style: const TextStyle(color: gegoMut, fontSize: 12.5)),
          ),
          for (final x in live) ...[
            _CountryRow(
              flag: x.flag,
              name: x.name,
              sub: '',
              ms: pings.value[x.name] ?? 0,
              failed: pings.value.containsKey(x.name) && (pings.value[x.name] ?? 0) == 0,
              selected: false,
              fastest: '',
              ms_: s.ms,
              onTap: () => Navigator.of(context).pop(),
            ),
            const SizedBox(height: 8),
          ],
          for (final x in soon) ...[
            Opacity(
              opacity: .55,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                decoration: BoxDecoration(color: gegoGlass, borderRadius: BorderRadius.circular(18), border: Border.all(color: gegoGlassLine)),
                child: Row(
                  children: [
                    Text(x.flag, style: const TextStyle(fontSize: 28)),
                    const SizedBox(width: 12),
                    Expanded(child: Text(x.name, style: const TextStyle(color: Colors.white, fontSize: 15.5, fontWeight: FontWeight.w700))),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                      decoration: BoxDecoration(color: gegoPurple.withValues(alpha: .25), borderRadius: BorderRadius.circular(9)),
                      child: Text(s.soon, style: const TextStyle(color: Colors.white, fontSize: 11.5, fontWeight: FontWeight.w700)),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],
        ],
      ),
    );
  }
}

class _CountryRow extends StatelessWidget {
  const _CountryRow({
    required this.flag,
    required this.name,
    required this.sub,
    required this.ms,
    required this.failed,
    required this.selected,
    required this.fastest,
    required this.ms_,
    required this.onTap,
  });
  final String fastest;
  final String flag;
  final String name;
  final String sub;
  final int ms;
  final bool failed;
  final bool selected;
  final String ms_;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: selected ? gegoPurple.withValues(alpha: .18) : gegoGlass,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(18),
      side: BorderSide(color: selected ? gegoPurple2 : gegoGlassLine, width: selected ? 1.5 : 1),
    ),
    child: InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(
          children: [
            Text(flag, style: const TextStyle(fontSize: 28)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Flexible(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 15.5, fontWeight: FontWeight.w700))),
                      if (fastest.isNotEmpty) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                          decoration: BoxDecoration(color: gegoGreen.withValues(alpha: .2), borderRadius: BorderRadius.circular(8)),
                          child: Text('⚡ $fastest', style: const TextStyle(color: gegoGreen2, fontSize: 11, fontWeight: FontWeight.w700)),
                        ),
                      ],
                    ],
                  ),
                  if (sub.isNotEmpty) Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: gegoMut, fontSize: 12)),
                ],
              ),
            ),
            if (ms > 0) ...[
              Text('$ms $ms_', style: TextStyle(color: gegoPingColor(ms), fontWeight: FontWeight.w700, fontSize: 13)),
              const SizedBox(width: 8),
              GegoSignal(ms: ms),
            ] else if (failed)
              const Icon(Icons.signal_cellular_connected_no_internet_0_bar_rounded, color: gegoRed, size: 20),
            const SizedBox(width: 10),
            AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              width: 24,
              height: 24,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: selected ? gegoPurple2 : Colors.transparent,
                border: Border.all(color: selected ? gegoPurple2 : Colors.white30, width: 2),
              ),
              child: selected ? const Icon(Icons.check_rounded, size: 16, color: Colors.white) : null,
            ),
          ],
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------- tezlik testi

enum _Phase { idle, ping, down, up, done }

class GegoSpeedSheet extends HookConsumerWidget {
  const GegoSpeedSheet({super.key, required this.s});
  final GegoTexts s;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final running = ref.watch(serviceRunningProvider);
    final active = ref.watch(activeProxyNotifierProvider).valueOrNull;
    final phase = useState(_Phase.idle);
    final pingMs = useState(0);
    final downBps = useState(0);
    final upBps = useState(0);
    final alive = useRef(true);
    useEffect(() => () => alive.value = false, const []);

    // Yadro natijani oqim orqali yuboradi: test tugaguncha (testing=false) kutamiz.
    Future<int> waitFor(bool Function(OutboundInfo a) testingOf, int Function(OutboundInfo a) valueOf) async {
      final until = DateTime.now().add(const Duration(seconds: 60));
      await Future<void>.delayed(const Duration(milliseconds: 600));
      while (alive.value && DateTime.now().isBefore(until)) {
        final a = ref.read(activeProxyNotifierProvider).valueOrNull;
        if (a != null && !testingOf(a)) return valueOf(a);
        await Future<void>.delayed(const Duration(milliseconds: 400));
      }
      final a = ref.read(activeProxyNotifierProvider).valueOrNull;
      return a == null ? 0 : valueOf(a);
    }

    Future<void> runTest() async {
      if (phase.value != _Phase.idle && phase.value != _Phase.done) return;
      await HapticFeedback.mediumImpact();
      final n = ref.read(activeProxyNotifierProvider.notifier);
      pingMs.value = 0;
      downBps.value = 0;
      upBps.value = 0;
      try {
        phase.value = _Phase.ping;
        await n.urlTest(null);
        await Future<void>.delayed(const Duration(milliseconds: 1500));
        final d = ref.read(activeProxyNotifierProvider).valueOrNull?.urlTestDelay ?? 0;
        pingMs.value = d > 0 && d < 65000 ? d : 0;
        if (!alive.value) return;
        phase.value = _Phase.down;
        await n.downloadTest();
        downBps.value = math.max(0, await waitFor((a) => a.downloadTesting, (a) => a.downloadSpeed.toInt()));
        if (!alive.value) return;
        phase.value = _Phase.up;
        await n.uploadTest();
        upBps.value = math.max(0, await waitFor((a) => a.uploadTesting, (a) => a.uploadSpeed.toInt()));
      } catch (_) {}
      if (alive.value) {
        phase.value = _Phase.done;
        await HapticFeedback.heavyImpact();
      }
    }

    double mbps(int bps) => bps * 8 / 1e6;
    final live = switch (phase.value) {
      _Phase.down => active != null && active.downloadSpeed.toInt() > 0 ? mbps(active.downloadSpeed.toInt()) : null,
      _Phase.up => active != null && active.uploadSpeed.toInt() > 0 ? mbps(active.uploadSpeed.toInt()) : null,
      _Phase.done => mbps(downBps.value),
      _ => 0.0,
    };
    final busy = phase.value == _Phase.ping || phase.value == _Phase.down || phase.value == _Phase.up;
    final gaugeLabel = switch (phase.value) {
      _Phase.ping => s.ping,
      _Phase.down => s.down,
      _Phase.up => s.up,
      _Phase.done => s.down,
      _Phase.idle => s.mbps,
    };
    final verdict = phase.value != _Phase.done
        ? ''
        : mbps(downBps.value) >= 20
        ? s.great
        : mbps(downBps.value) >= 4
        ? s.fine
        : s.slow;
    final (flag, name) = active == null ? ('🌐', '') : gegoSplitFlag(active.tagDisplay.isNotEmpty ? active.tagDisplay : active.name, active.ipinfo.countryCode);

    return _SheetFrame(
      title: s.speedTest,
      icon: Icons.speed_rounded,
      color: gegoGreen2,
      child: !running
          ? _NotConnected(s: s)
          : SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
              child: Column(
                children: [
                  if (name.isNotEmpty)
                    Text('$flag  $name', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: gegoMut, fontSize: 14)),
                  const SizedBox(height: 8),
                  _Gauge(value: live, busy: busy, label: gaugeLabel, unit: s.mbps),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(child: _Result(icon: Icons.network_ping_rounded, color: gegoPingColor(pingMs.value), label: s.ping, value: pingMs.value > 0 ? '${pingMs.value}' : '—', unit: s.ms, active: phase.value == _Phase.ping)),
                      const SizedBox(width: 8),
                      Expanded(child: _Result(icon: Icons.south_rounded, color: gegoGreen2, label: s.down, value: downBps.value > 0 ? _fmt(mbps(downBps.value)) : '—', unit: s.mbps, active: phase.value == _Phase.down)),
                      const SizedBox(width: 8),
                      Expanded(child: _Result(icon: Icons.north_rounded, color: gegoBlue, label: s.up, value: upBps.value > 0 ? _fmt(mbps(upBps.value)) : '—', unit: s.mbps, active: phase.value == _Phase.up)),
                    ],
                  ),
                  const SizedBox(height: 14),
                  if (verdict.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(verdict, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w600)),
                    )
                  else if (phase.value == _Phase.idle)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(s.speedHint, textAlign: TextAlign.center, style: const TextStyle(color: gegoMut, fontSize: 13.5)),
                    ),
                  GegoGradientButton(
                    text: busy ? s.testing : (phase.value == _Phase.done ? s.again : s.start),
                    icon: phase.value == _Phase.done ? Icons.refresh_rounded : Icons.play_arrow_rounded,
                    loading: busy,
                    onTap: runTest,
                    colors: const [gegoGreen, Color(0xFF0EA5E9)],
                  ),
                ],
              ),
            ),
    );
  }

  static String _fmt(double v) => v < 10 ? v.toStringAsFixed(1) : v.round().toString();
}

class _Result extends StatelessWidget {
  const _Result({required this.icon, required this.color, required this.label, required this.value, required this.unit, required this.active});
  final IconData icon;
  final Color color;
  final String label;
  final String value;
  final String unit;
  final bool active;
  @override
  Widget build(BuildContext context) => AnimatedContainer(
    duration: const Duration(milliseconds: 250),
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: active ? color.withValues(alpha: .12) : gegoGlass,
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: active ? color.withValues(alpha: .6) : gegoGlassLine),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(children: [Icon(icon, size: 15, color: color), const SizedBox(width: 5), Flexible(child: Text(label, overflow: TextOverflow.ellipsis, style: const TextStyle(color: gegoMut, fontSize: 11.5)))]),
        const SizedBox(height: 6),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: AlignmentDirectional.centerStart,
          child: Text.rich(
            TextSpan(
              children: [
                TextSpan(text: value, style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800)),
                if (value != '—') TextSpan(text: ' $unit', style: const TextStyle(color: gegoMut, fontSize: 11)),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

/// Spidometr: 0–200 Mbit/s (kvadrat ildiz shkalasi — past tezliklar ham ko'rinadi).
/// [value] null bo'lsa — o'lchanmoqda (strelka tebranib turadi).
class _Gauge extends StatefulWidget {
  const _Gauge({required this.value, required this.busy, required this.label, required this.unit});
  final double? value;
  final bool busy;
  final String label;
  final String unit;
  @override
  State<_Gauge> createState() => _GaugeState();
}

class _GaugeState extends State<_Gauge> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  static double _frac(double v) => math.sqrt(v.clamp(0, 200) / 200);

  @override
  Widget build(BuildContext context) {
    final target = widget.value == null ? null : _frac(widget.value!);
    return SizedBox(
      width: 260,
      height: 190,
      child: TweenAnimationBuilder<double>(
        tween: Tween(end: target ?? .0),
        duration: const Duration(milliseconds: 900),
        curve: Curves.easeOutCubic,
        builder: (context, f, _) => AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final wobble = target == null && widget.busy ? .18 + .14 * math.sin(_c.value * 2 * math.pi) : f;
            final shown = target == null ? '…' : (widget.value! < 10 ? widget.value!.toStringAsFixed(1) : widget.value!.round().toString());
            return CustomPaint(
              painter: _GaugePainter(wobble, widget.busy),
              child: Padding(
                padding: const EdgeInsets.only(top: 78),
                child: Column(
                  children: [
                    Text(widget.busy && target == null ? '' : shown, style: const TextStyle(color: Colors.white, fontSize: 44, fontWeight: FontWeight.w800, letterSpacing: -1)),
                    Text(widget.busy ? widget.label : widget.unit, style: const TextStyle(color: gegoMut, fontSize: 13)),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _GaugePainter extends CustomPainter {
  _GaugePainter(this.f, this.busy);
  final double f;
  final bool busy;
  static const _start = math.pi * .8;
  static const _sweep = math.pi * 1.4;

  @override
  void paint(Canvas canvas, Size size) {
    final c = Offset(size.width / 2, size.height * .62);
    final r = size.width * .42;
    final rect = Rect.fromCircle(center: c, radius: r);
    final bg = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 14
      ..strokeCap = StrokeCap.round
      ..color = Colors.white.withValues(alpha: .08);
    canvas.drawArc(rect, _start, _sweep, false, bg);
    final fg = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 14
      ..strokeCap = StrokeCap.round
      ..shader = const SweepGradient(
        startAngle: _start,
        endAngle: _start + _sweep,
        colors: [gegoPurple, gegoPink, gegoGreen2],
        tileMode: TileMode.clamp,
      ).createShader(rect);
    if (f > 0.002) canvas.drawArc(rect, _start, _sweep * f.clamp(0, 1), false, fg);
    // shkala belgilari
    final tick = Paint()
      ..color = Colors.white24
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round;
    for (var i = 0; i <= 10; i++) {
      final a = _start + _sweep * i / 10;
      final p1 = c + Offset(math.cos(a), math.sin(a)) * (r - 20);
      final p2 = c + Offset(math.cos(a), math.sin(a)) * (r - (i % 5 == 0 ? 30 : 25));
      canvas.drawLine(p1, p2, tick);
    }
    // strelka
    final a = _start + _sweep * f.clamp(0, 1);
    final needle = Paint()
      ..color = Colors.white
      ..strokeWidth = 3.5
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(c + Offset(math.cos(a), math.sin(a)) * (r - 36), c + Offset(math.cos(a), math.sin(a)) * (r - 4), needle);
  }

  @override
  bool shouldRepaint(_GaugePainter old) => old.f != f || old.busy != busy;
}


/// Davlat kodidan (masalan "uz") bayroq emojisi.
String gegoFlag(String cc) {
  final c = cc.toUpperCase();
  if (c.length != 2) return '🌐';
  return String.fromCharCodes(c.codeUnits.map((u) => 0x1F1E6 + u - 0x41));
}

/// Til tanlash oynasi: bayroq + o'z tilidagi nomi.
class GegoLangSheet extends HookConsumerWidget {
  const GegoLangSheet({super.key, required this.s});
  final GegoTexts s;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cur = ref.watch(localePreferencesProvider);
    final all = [...AppLocale.values];
    all.sort((a, b) {
      if (a == AppLocale.uz) return -1;
      if (b == AppLocale.uz) return 1;
      if (a == AppLocale.ru) return -1;
      if (b == AppLocale.ru) return 1;
      return a.localeName.compareTo(b.localeName);
    });
    return SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
          child: Align(
            alignment: AlignmentDirectional.centerStart,
            child: Text(s.language, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Colors.white)),
          ),
        ),
        Flexible(
          child: ListView(shrinkWrap: true, children: [
            for (final l in all)
              ListTile(
                leading: Text(gegoFlag(l.flagCountryCode), style: const TextStyle(fontSize: 26)),
                title: Text(l.localeName, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                trailing: l == cur ? const Icon(Icons.check_circle_rounded, color: Color(0xFF8B5CF6)) : null,
                onTap: () {
                  ref.read(localePreferencesProvider.notifier).changeLocale(l);
                  Navigator.of(context).pop();
                },
              ),
          ]),
        ),
      ]),
    );
  }
}
