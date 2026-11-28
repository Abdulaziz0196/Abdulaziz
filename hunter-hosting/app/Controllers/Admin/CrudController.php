<?php
declare(strict_types=1);
namespace Hunter\Controllers\Admin;

use Hunter\Core\{Audit, Auth, Crypto, DB, Request};
use Hunter\Integrations\DriverFactory;

final class CrudController extends AdminBase
{
    private function res(Request $r): array
    {
        $res = Resources::get((string) ($r->params['res'] ?? ''));
        if (!$res || (!empty($res['fullOnly']) && !Auth::isFullAdmin())) {
            http_response_code(404);
            echo $this->notFound();
            exit;
        }
        $res['name'] = $r->params['res'];
        return $res;
    }

    public function index(Request $r): string
    {
        $res = $this->res($r);
        $p = $this->paginate('SELECT * FROM `' . $res['table'] . '` ORDER BY ' . $res['order'], [], $r);
        return $this->admin('crud_list', ['res' => $res] + $p + ['title' => t($res['title'])]);
    }

    public function form(Request $r): string
    {
        $res = $this->res($r);
        $id = (int) ($r->params['id'] ?? 0);
        $row = $id ? DB::one('SELECT * FROM `' . $res['table'] . '` WHERE id = ?', [$id]) : null;
        if ($id && !$row) {
            return $this->notFound();
        }
        $row ??= $res['defaults'];
        if ($row && !empty($_SESSION['_old'])) {
            $row = array_merge($row, $_SESSION['_old']);
        }
        $nodes = DB::all('SELECT id, name, type FROM server_nodes ORDER BY name');
        return $this->renderWithOld('admin/crud_form', ['res' => $res, 'row' => $row, 'id' => $id, 'nodes' => $nodes, 'title' => t($res['title'])], 'admin');
    }

    public function save(Request $r): string
    {
        $res = $this->res($r);
        $id = (int) ($r->params['id'] ?? 0);
        $existing = $id ? DB::one('SELECT * FROM `' . $res['table'] . '` WHERE id = ?', [$id]) : null;
        $back = '/admin/' . $res['name'] . ($id ? "/{$id}/edit" : '/new');
        $data = [];
        foreach ($res['fields'] as $f => $def) {
            $v = $r->post[$f] ?? null;
            $col = $def['column'] ?? $f;
            switch ($def['type']) {
                case 'bool':
                    $data[$col] = empty($v) ? 0 : 1;
                    break;
                case 'int':
                    $data[$col] = (int) $v;
                    break;
                case 'decimal':
                    $data[$col] = round((float) str_replace([' ', ','], ['', '.'], (string) $v), 2);
                    if ($data[$col] < 0 && $f !== 'x') {
                        $this->back($r, $back, 'admin.invalid_field', ['f' => t('f.' . $f)]);
                    }
                    break;
                case 'node':
                    $data[$col] = (int) $v > 0 ? (int) $v : null;
                    break;
                case 'datetime':
                    $s = trim((string) $v);
                    $data[$col] = $s === '' ? null : date('Y-m-d H:i:s', (int) strtotime($s));
                    break;
                case 'secret':
                    $s = (string) $v;
                    if ($s === '') {
                        continue 2; // keep stored value
                    }
                    $data[$col] = $s === '-' ? null : Crypto::encrypt($s);
                    break;
                case 'select':
                    $s = trim((string) $v);
                    if (!isset($def['options'][$s])) {
                        $this->back($r, $back, 'admin.invalid_field', ['f' => t('f.' . $f)]);
                    }
                    $data[$col] = $s;
                    break;
                default:
                    $s = trim((string) $v);
                    if (!empty($def['upper'])) {
                        $s = strtoupper($s);
                    }
                    if (!empty($def['required']) && $s === '' || (!empty($def['pattern']) && $s !== '' && !preg_match($def['pattern'], $s)) || mb_strlen($s) > ($def['max'] ?? 65000)) {
                        $this->back($r, $back, 'admin.invalid_field', ['f' => t('f.' . $f)]);
                    }
                    if ($f === 'tld') {
                        $s = ltrim(strtolower($s), '.');
                    }
                    $data[$col] = $s;
            }
        }
        if ($res['name'] === 'nodes' && !empty($data['extra']) && json_decode($data['extra']) === null) {
            $this->back($r, $back, 'admin.invalid_field', ['f' => t('f.extra')]);
        }
        try {
            if ($existing) {
                DB::update($res['table'], $data, 'id = ?', [$id]);
            } else {
                $data += $res['name'] === 'plans' || $res['name'] === 'nodes' ? ['created_at' => now()] : [];
                $id = DB::insert($res['table'], $data);
            }
        } catch (\PDOException $e) {
            if (($e->errorInfo[1] ?? 0) === 1062) {
                $this->back($r, $back, 'admin.duplicate');
            }
            throw $e;
        }
        Audit::log('admin.' . $res['name'] . '.save', $res['name'], $id);
        flash('success', t('common.saved'));
        redirect('/admin/' . $res['name']);
    }

    public function delete(Request $r): string
    {
        $res = $this->res($r);
        $id = (int) $r->params['id'];
        try {
            DB::exec('DELETE FROM `' . $res['table'] . '` WHERE id = ?', [$id]);
            Audit::log('admin.' . $res['name'] . '.delete', $res['name'], $id);
            flash('success', t('common.deleted'));
        } catch (\PDOException) {
            flash('error', t('admin.cannot_delete'));
        }
        redirect('/admin/' . $res['name']);
    }

    public function testNode(Request $r): string
    {
        $node = DB::one('SELECT * FROM server_nodes WHERE id = ?', [(int) $r->params['id']]);
        if (!$node) {
            return $this->notFound();
        }
        $driver = DriverFactory::make($node);
        if (!$driver->configured()) {
            flash('info', t('admin.node_awaiting'));
        } else {
            $res = $driver->test();
            flash($res['ok'] ? 'success' : 'error', ($res['ok'] ? '✔ ' : '✖ ') . $res['message']);
        }
        redirect('/admin/nodes/' . $node['id'] . '/edit');
    }
}
