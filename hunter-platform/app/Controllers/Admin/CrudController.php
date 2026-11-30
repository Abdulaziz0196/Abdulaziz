<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Core\ActivityLog;
use App\Core\AdminAuth;
use App\Core\Crypto;
use App\Core\DB;
use App\Core\Request;
use App\Core\Validator;

/** Generic list/create/edit/delete for resources declared in Resources::all(). */
final class CrudController extends AdminController
{
    public function __call(string $method, array $args): void
    {
        [$action, $name] = explode('_', $method, 2) + [null, null];
        $res = Resources::get((string) $name);
        if (!$res || !in_array($action, ['index', 'create', 'store', 'edit', 'update', 'destroy', 'toggle'], true)) {
            abort(404);
        }
        AdminAuth::requirePermission($res['perm']);
        $res['name'] = $name;
        $this->$action($res, ...$args);
    }

    private function index(array $res): void
    {
        $where = ['1=1'];
        $params = [];
        if (($q = Request::str('q')) !== '') {
            $or = [];
            foreach ($res['search'] ?? [] as $col) {
                $or[] = "`$col` LIKE ?";
                $params[] = '%' . $q . '%';
            }
            if (ctype_digit($q)) {
                $or[] = 'id = ?';
                $params[] = (int) $q;
            }
            if ($or) {
                $where[] = '(' . implode(' OR ', $or) . ')';
            }
        }
        foreach ($res['filters'] ?? [] as $f) {
            $v = Request::str($f);
            if ($v !== '') {
                $where[] = "`$f` = ?";
                $params[] = $v;
            }
        }
        $p = DB::paginate('SELECT * FROM `' . $res['table'] . '` WHERE ' . implode(' AND ', $where) . ' ORDER BY ' . $res['order'], $params, 25);
        $this->render('admin/crud/index', ['res' => $res, 'p' => $p]);
    }

    private function create(array $res): void
    {
        $row = [];
        foreach ($res['fields'] as $k => $f) {
            $row[$k] = $f['default'] ?? null;
        }
        $this->render('admin/crud/form', ['res' => $res, 'row' => $row, 'isNew' => true]);
    }

    private function edit(array $res, string $id): void
    {
        $row = DB::row('SELECT * FROM `' . $res['table'] . '` WHERE id = ?', [(int) $id]);
        if (!$row) {
            abort(404);
        }
        $this->render('admin/crud/form', ['res' => $res, 'row' => $row, 'isNew' => false]);
    }

    /** Build validated DB data from POST. */
    private function collect(array $res, bool $isNew, ?array $existing = null): array
    {
        $rules = [];
        $data = [];
        $input = $_POST;
        foreach ($res['fields'] as $k => $f) {
            $type = $f['type'];
            if (in_array($type, ['lang', 'lang_textarea'], true)) {
                $vals = [];
                foreach (config('app.locales') as $l) {
                    $vals[$l] = trim((string) ($input[$k . '_' . $l] ?? ''));
                }
                if (str_contains($f['rules'] ?? '', 'required') && implode('', $vals) === '') {
                    $this->fail(__('validation.required', ['field' => __('fields.' . $k)]));
                }
                $data[$k] = json_encode($vals, JSON_UNESCAPED_UNICODE);
                continue;
            }
            if ($type === 'checkbox') {
                $data[$k] = isset($input[$k]) ? 1 : 0;
                continue;
            }
            if ($type === 'perms') {
                $perms = array_values(array_intersect((array) ($input[$k] ?? []), array_merge(['*'], Resources::PERMISSIONS)));
                $data[$k] = json_encode($perms);
                continue;
            }
            if ($type === 'secret') {
                $v = (string) ($input[$k] ?? '');
                if ($v !== '') {
                    $data[$k] = Crypto::encrypt($v);
                } elseif (isset($input[$k . '_clear'])) {
                    $data[$k] = null;
                }
                continue;
            }
            if ($type === 'password') {
                $v = (string) ($input[$k] ?? '');
                if ($v === '' && $isNew) {
                    $this->fail(__('validation.required', ['field' => __('fields.password')]));
                }
                if ($v !== '') {
                    $pv = Validator::make(['password' => $v], ['password' => 'password']);
                    if ($pv->fails()) {
                        $this->fail((string) $pv->first());
                    }
                    $data[$k] = password_hash($v, PASSWORD_DEFAULT);
                }
                continue;
            }
            $v = is_string($input[$k] ?? null) ? trim($input[$k]) : '';
            if (($f['transform'] ?? '') === 'upper') {
                $v = strtoupper($v);
            } elseif (($f['transform'] ?? '') === 'lower') {
                $v = mb_strtolower($v);
            }
            if ($type === 'select' && $v !== '') {
                $opts = $f['options'] instanceof \Closure ? ($f['options'])() : $f['options'];
                if (!array_key_exists($v, $opts)) {
                    $this->fail(__('validation.in', ['field' => __('fields.' . $k)]));
                }
            }
            if ($type === 'datetime' && $v !== '') {
                $ts = strtotime($v);
                $v = $ts ? date('Y-m-d H:i:s', $ts) : '';
            }
            $rules[$k] = $f['rules'] ?? '';
            $data[$k] = $v === '' && !empty($f['nullable']) ? null : ($v === '' && $type === 'number' ? ($f['default'] ?? 0) : $v);
        }
        $v = Validator::make($data, array_filter($rules));
        if ($v->fails()) {
            with_input($v->errors);
            flash('error', (string) $v->first());
            back();
        }
        return $data;
    }

    private function store(array $res): void
    {
        $data = $this->collect($res, true);
        try {
            $id = DB::insert($res['table'], $data);
        } catch (\PDOException $e) {
            $this->dbError($e);
        }
        ActivityLog::log('admin.' . $res['name'] . '.created', $res['name'], $id);
        flash('success', __('admin.saved'));
        $this->go('/' . $res['name']);
    }

    private function update(array $res, string $id): void
    {
        $row = DB::row('SELECT * FROM `' . $res['table'] . '` WHERE id = ?', [(int) $id]);
        if (!$row) {
            abort(404);
        }
        $data = $this->collect($res, false, $row);
        if ($res['name'] === 'admins' && (int) $id === AdminAuth::id() && (empty($data['is_active']) || (int) $data['role_id'] !== (int) $row['role_id'])) {
            $this->fail(__('admin.cannot_demote_self'));
        }
        try {
            DB::update($res['table'], $data, 'id = :id', ['id' => (int) $id]);
        } catch (\PDOException $e) {
            $this->dbError($e);
        }
        ActivityLog::log('admin.' . $res['name'] . '.updated', $res['name'], (int) $id, array_diff_key($data, array_flip(['api_key', 'api_token', 'password_hash'])));
        flash('success', __('admin.saved'));
        $this->go('/' . $res['name']);
    }

    private function destroy(array $res, string $id): void
    {
        if ($res['name'] === 'admins' && (int) $id === AdminAuth::id()) {
            $this->fail(__('admin.cannot_delete_self'));
        }
        if ($res['name'] === 'roles' && DB::value('SELECT slug FROM roles WHERE id = ?', [(int) $id]) === 'super-admin') {
            $this->fail(__('admin.cannot_delete_super'));
        }
        try {
            DB::delete($res['table'], 'id = ?', [(int) $id]);
        } catch (\PDOException $e) {
            $this->fail(__('admin.delete_in_use'));
        }
        ActivityLog::log('admin.' . $res['name'] . '.deleted', $res['name'], (int) $id);
        flash('success', __('admin.deleted'));
        $this->go('/' . $res['name']);
    }

    /** Flip is_active from the list (switch). */
    private function toggle(array $res, string $id): void
    {
        if (!isset($res['fields']['is_active']) || ($res['name'] === 'admins' && (int) $id === AdminAuth::id())) {
            abort(400);
        }
        DB::query('UPDATE `' . $res['table'] . '` SET is_active = 1 - is_active WHERE id = ?', [(int) $id]);
        ActivityLog::log('admin.' . $res['name'] . '.toggled', $res['name'], (int) $id);
        if (Request::wantsJson()) {
            json(['ok' => true]);
        }
        flash('success', __('admin.saved'));
        back();
    }

    private function dbError(\PDOException $e): never
    {
        if ($e->getCode() === '23000') {
            $this->fail(__('admin.duplicate'));
        }
        throw $e;
    }
}
