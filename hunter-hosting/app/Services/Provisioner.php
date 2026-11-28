<?php
declare(strict_types=1);
namespace Hunter\Services;

use Hunter\Core\{DB, Crypto, Mailer, Setting, Audit};
use Hunter\Integrations\{AwaitingCredentials, ManualFulfillment, IntegrationException, DriverFactory};
use Hunter\Integrations\Registrars\RegistrarFactory;

/** Task queue that talks to hosting panels, hypervisors and registrars. */
final class Provisioner
{
    public static function enqueue(string $kind, string $refType, int $refId, array $payload = []): int
    {
        return DB::insert('tasks', [
            'kind' => $kind, 'ref_type' => $refType, 'ref_id' => $refId, 'payload' => $payload ? json_encode($payload) : null,
            'status' => 'pending', 'created_at' => now(),
        ]);
    }

    /** Processes pending tasks. VPS tasks can take long, so web requests skip them ($includeVps=false); cron runs everything. */
    public static function runPending(int $limit = 10, bool $includeVps = true): int
    {
        $sql = "SELECT t.id FROM tasks t WHERE (t.status = 'pending' OR (t.status = 'failed' AND t.attempts < 5) OR t.status = 'awaiting_credentials') ORDER BY t.id LIMIT " . (int) $limit;
        $n = 0;
        foreach (DB::all($sql) as $row) {
            $task = DB::one('SELECT * FROM tasks WHERE id = ?', [$row['id']]);
            if (!$includeVps && self::isVps($task)) {
                continue;
            }
            self::run((int) $row['id']);
            $n++;
        }
        return $n;
    }

    private static function isVps(array $task): bool
    {
        if ($task['ref_type'] !== 'service') {
            return false;
        }
        $t = DB::val('SELECT p.type FROM services s JOIN plans p ON p.id = s.plan_id WHERE s.id = ?', [$task['ref_id']]);
        return $t === 'vps';
    }

    /** @return array{status:string,message:string} */
    public static function run(int $taskId): array
    {
        $task = DB::one('SELECT * FROM tasks WHERE id = ?', [$taskId]);
        if (!$task || $task['status'] === 'done') {
            return ['status' => 'done', 'message' => 'Nothing to do'];
        }
        DB::exec('UPDATE tasks SET attempts = attempts + 1, updated_at = ? WHERE id = ?', [now(), $taskId]);
        $payload = json_decode((string) $task['payload'], true) ?: [];
        try {
            $msg = match ($task['kind']) {
                'create_service' => self::createService((int) $task['ref_id']),
                'suspend_service' => self::serviceAction((int) $task['ref_id'], 'suspend'),
                'unsuspend_service' => self::serviceAction((int) $task['ref_id'], 'unsuspend'),
                'terminate_service' => self::serviceAction((int) $task['ref_id'], 'terminate'),
                'power' => self::power((int) $task['ref_id'], (string) ($payload['action'] ?? '')),
                'register_domain' => self::registerDomain((int) $task['ref_id']),
                'renew_domain' => self::renewDomain((int) $task['ref_id'], (int) ($payload['years'] ?? 1)),
                'set_nameservers' => self::setNs((int) $task['ref_id'], (array) ($payload['ns'] ?? [])),
                'vps_reinstall' => throw new ManualFulfillment('OS reinstall requested: ' . ($payload['os'] ?? '')),
                default => throw new IntegrationException('Unknown task kind ' . $task['kind']),
            };
            DB::update('tasks', ['status' => 'done', 'last_error' => null, 'updated_at' => now()], 'id = ?', [$taskId]);
            return ['status' => 'done', 'message' => (string) $msg];
        } catch (AwaitingCredentials $e) {
            return self::finish($taskId, 'awaiting_credentials', $e->getMessage());
        } catch (ManualFulfillment $e) {
            return self::finish($taskId, 'manual', $e->getMessage());
        } catch (\Throwable $e) {
            error_log('Task ' . $taskId . ' failed: ' . $e->getMessage());
            return self::finish($taskId, 'failed', $e->getMessage());
        }
    }

    private static function finish(int $id, string $status, string $msg): array
    {
        DB::update('tasks', ['status' => $status, 'last_error' => substr($msg, 0, 1000), 'updated_at' => now()], 'id = ?', [$id]);
        return ['status' => $status, 'message' => $msg];
    }

    /** Admin confirms a manual task was done by hand: finish the related record too. */
    public static function completeManually(int $taskId): void
    {
        $task = DB::one('SELECT * FROM tasks WHERE id = ?', [$taskId]);
        if (!$task) {
            return;
        }
        if ($task['kind'] === 'create_service') {
            DB::exec("UPDATE services SET status='active', activated_at = COALESCE(activated_at, ?) WHERE id = ? AND status IN ('pending','awaiting_setup')", [now(), $task['ref_id']]);
        } elseif ($task['kind'] === 'register_domain') {
            $d = DB::one('SELECT * FROM domains WHERE id = ?', [$task['ref_id']]);
            if ($d && $d['status'] === 'pending') {
                DB::update('domains', ['status' => 'active', 'registered_at' => now(), 'expires_at' => date('Y-m-d H:i:s', strtotime('+' . (int) $d['years'] . ' years'))], 'id = ?', [$d['id']]);
            }
        }
        DB::update('tasks', ['status' => 'done', 'updated_at' => now()], 'id = ?', [$taskId]);
        Audit::log('task.manual_done', 'task', $taskId);
    }

    public static function pickNode(array $plan): ?array
    {
        if ($plan['node_id']) {
            return DB::one('SELECT * FROM server_nodes WHERE id = ? AND is_active = 1', [$plan['node_id']]);
        }
        $types = DriverFactory::typesFor($plan['type']);
        $in = implode(',', array_fill(0, count($types), '?'));
        foreach (DB::all("SELECT * FROM server_nodes WHERE is_active = 1 AND type IN ({$in}) ORDER BY id", $types) as $n) {
            if ((int) $n['max_accounts'] === 0 || (int) DB::val("SELECT COUNT(*) FROM services WHERE node_id = ? AND status IN ('active','suspended')", [$n['id']]) < (int) $n['max_accounts']) {
                return $n;
            }
        }
        return null;
    }

    private static function createService(int $id): string
    {
        $svc = DB::one('SELECT * FROM services WHERE id = ?', [$id]);
        if (!$svc) {
            throw new IntegrationException('Service not found');
        }
        if ($svc['status'] === 'active') {
            return 'Already active';
        }
        $plan = DB::one('SELECT * FROM plans WHERE id = ?', [$svc['plan_id']]);
        $user = DB::one('SELECT * FROM users WHERE id = ?', [$svc['user_id']]);
        if (in_array($plan['type'], ['dedicated', 'ssl', 'email'], true)) {
            DB::update('services', ['status' => 'awaiting_setup'], 'id = ?', [$id]);
            throw new ManualFulfillment($plan['name'] . ' (' . $plan['type'] . ') must be set up by an administrator.');
        }
        $node = self::pickNode($plan);
        if (!$node) {
            DB::update('services', ['status' => 'awaiting_setup'], 'id = ?', [$id]);
            throw new AwaitingCredentials('No active server node for "' . $plan['type'] . '" plans. Add a server node in Admin → Servers.');
        }
        $driver = DriverFactory::make($node);
        if (!$driver->configured()) {
            DB::update('services', ['status' => 'awaiting_setup', 'node_id' => $node['id']], 'id = ?', [$id]);
            throw new AwaitingCredentials('Server node "' . $node['name'] . '" has no API credentials yet.');
        }
        try {
            $res = $driver->create($svc, $plan, $user);
        } catch (AwaitingCredentials|ManualFulfillment $e) {
            DB::update('services', ['status' => 'awaiting_setup', 'node_id' => $node['id']], 'id = ?', [$id]);
            throw $e;
        }
        DB::update('services', [
            'status' => 'active', 'node_id' => $node['id'], 'remote_user' => $res['remote_user'], 'remote_pass_enc' => Crypto::encrypt($res['remote_pass']),
            'remote_id' => $res['remote_id'], 'ip' => $res['ip'] ?: null, 'panel_url' => $res['panel_url'] ?: null, 'activated_at' => now(),
        ], 'id = ?', [$id]);
        Audit::log('service.provisioned', 'service', $id, [], (int) $svc['user_id']);
        Mailer::toUser($user, 'mail.service.subject', 'service_ready', [
            'service' => $svc, 'plan' => $plan, 'login' => $res['remote_user'], 'password' => $res['remote_pass'], 'panel_url' => $res['panel_url'], 'ip' => $res['ip'],
        ]);
        return 'Provisioned on ' . $node['name'];
    }

    private static function serviceAction(int $id, string $action): string
    {
        $svc = DB::one('SELECT * FROM services WHERE id = ?', [$id]);
        if (!$svc || !$svc['node_id'] || !$svc['remote_user']) {
            return 'Not provisioned remotely; nothing to do';
        }
        $node = DB::one('SELECT * FROM server_nodes WHERE id = ?', [$svc['node_id']]);
        $driver = DriverFactory::make($node);
        $driver->$action($svc);
        return ucfirst($action) . ' done';
    }

    private static function power(int $id, string $action): string
    {
        $svc = DB::one('SELECT * FROM services WHERE id = ?', [$id]);
        $node = $svc && $svc['node_id'] ? DB::one('SELECT * FROM server_nodes WHERE id = ?', [$svc['node_id']]) : null;
        if (!$node) {
            throw new ManualFulfillment('Power action "' . $action . '" requested; VPS has no server node.');
        }
        DriverFactory::make($node)->power($svc, $action);
        return 'Power ' . $action . ' done';
    }

    public static function registrarFor(string $domain): \Hunter\Integrations\Registrars\RegistrarDriver
    {
        [, $tldName] = DomainService::split($domain);
        $name = (string) DB::val('SELECT registrar FROM tlds WHERE tld = ?', [$tldName]);
        return RegistrarFactory::make($name ?: 'manual');
    }

    public static function contactFor(array $user): array
    {
        $parts = preg_split('/\s+/', trim($user['name']), 2) ?: [$user['name']];
        $phone = preg_replace('/\D/', '', (string) $user['phone']);
        return [
            'first' => $parts[0], 'last' => $parts[1] ?? $parts[0], 'email' => $user['email'],
            'phone' => $phone !== '' ? '+' . substr($phone, 0, 3) . '.' . substr($phone, 3) : '+998.000000000',
            'address' => Setting::get('registrant_address', 'Tashkent'), 'city' => Setting::get('registrant_city', 'Tashkent'),
            'state' => Setting::get('registrant_state', 'Tashkent'), 'zip' => Setting::get('registrant_zip', '100000'),
            'country' => Setting::get('registrant_country', 'UZ'),
        ];
    }

    private static function defaultNs(): array
    {
        $ns = array_values(array_filter([Setting::get('ns1'), Setting::get('ns2')]));
        return $ns;
    }

    private static function registerDomain(int $id): string
    {
        $d = DB::one('SELECT * FROM domains WHERE id = ?', [$id]);
        if (!$d || $d['status'] === 'active') {
            return 'Already registered';
        }
        $user = DB::one('SELECT * FROM users WHERE id = ?', [$d['user_id']]);
        $registrar = self::registrarFor($d['name']);
        $ns = self::defaultNs();
        $registrar->register($d['name'], (int) $d['years'], self::contactFor($user), $ns);
        DB::update('domains', [
            'status' => 'active', 'registrar' => $registrar->name(), 'registered_at' => now(), 'nameservers' => json_encode($ns),
            'expires_at' => date('Y-m-d H:i:s', strtotime('+' . (int) $d['years'] . ' years')),
        ], 'id = ?', [$id]);
        return 'Registered via ' . $registrar->name();
    }

    private static function renewDomain(int $id, int $years): string
    {
        $d = DB::one('SELECT * FROM domains WHERE id = ?', [$id]);
        if (!$d) {
            throw new IntegrationException('Domain not found');
        }
        self::registrarFor($d['name'])->renew($d['name'], $years);
        return 'Renewed';
    }

    private static function setNs(int $id, array $ns): string
    {
        $d = DB::one('SELECT * FROM domains WHERE id = ?', [$id]);
        if (!$d) {
            throw new IntegrationException('Domain not found');
        }
        self::registrarFor($d['name'])->setNameservers($d['name'], $ns);
        return 'Nameservers updated';
    }
}
