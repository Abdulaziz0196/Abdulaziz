// GegoVPN: davlatlar ro'yxati (ulanmasdan ham ko'rinadi) va haqiqiy ping (serverga TCP ulanish vaqti).
// Ro'yxat saytdagi servers.json dan olinadi; olinmasa ilovadagi zaxira ro'yxat ishlatiladi.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

const gegoServersUrl = 'https://abdulaziz0196.github.io/Abdulaziz/gegovpn/servers.json';

class GegoServer {
  const GegoServer({required this.flag, required this.name, this.host = '', this.port = 443, this.live = false});
  final String flag;
  final String name;
  final String host;
  final int port;
  final bool live;
}

const gegoFallbackServers = <GegoServer>[
  GegoServer(flag: '🇩🇪', name: 'Germaniya', host: '62.144.33.89', port: 443, live: true),
  GegoServer(flag: '🇷🇺', name: 'Rossiya (Moskva)'),
  GegoServer(flag: '🇫🇮', name: 'Finlandiya'),
  GegoServer(flag: '🇳🇱', name: 'Niderlandiya'),
  GegoServer(flag: '🇹🇷', name: 'Turkiya'),
  GegoServer(flag: '🇰🇿', name: "Qozog'iston"),
  GegoServer(flag: '🇺🇸', name: 'AQSH'),
];

Future<List<GegoServer>> gegoLoadServers() async {
  final c = HttpClient()..connectionTimeout = const Duration(seconds: 5);
  try {
    final req = await c.getUrl(Uri.parse(gegoServersUrl)).timeout(const Duration(seconds: 6));
    final res = await req.close().timeout(const Duration(seconds: 6));
    if (res.statusCode != 200) return gegoFallbackServers;
    final j = jsonDecode(await res.transform(utf8.decoder).join()) as Map<String, dynamic>;
    final list = <GegoServer>[
      for (final x in (j['servers'] as List))
        GegoServer(
          flag: '${x['flag'] ?? '🌐'}',
          name: '${x['name'] ?? ''}',
          host: '${x['host'] ?? ''}',
          port: (x['port'] as num?)?.toInt() ?? 443,
          live: x['live'] == true,
        ),
    ];
    return list.isEmpty ? gegoFallbackServers : list;
  } catch (_) {
    return gegoFallbackServers;
  } finally {
    c.close(force: true);
  }
}

/// Serverga TCP ulanish vaqti (ms). 2 marta o'lchab, kichigini oladi. Ulanmasa 0.
Future<int> gegoTcpPing(String host, int port) async {
  var best = 0;
  for (var i = 0; i < 2; i++) {
    final sw = Stopwatch()..start();
    try {
      final s = await Socket.connect(host, port, timeout: const Duration(seconds: 3));
      sw.stop();
      s.destroy();
      final ms = sw.elapsedMilliseconds < 1 ? 1 : sw.elapsedMilliseconds;
      if (best == 0 || ms < best) best = ms;
    } catch (_) {}
  }
  return best;
}
