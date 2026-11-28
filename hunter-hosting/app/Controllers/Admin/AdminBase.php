<?php
declare(strict_types=1);
namespace Hunter\Controllers\Admin;

use Hunter\Controllers\Controller;
use Hunter\Core\{DB, Request};

abstract class AdminBase extends Controller
{
    protected function admin(string $view, array $data = []): string
    {
        return $this->render('admin/' . $view, $data, 'admin');
    }

    /** @return array{rows:array,total:int,page:int,pages:int} */
    protected function paginate(string $sql, array $params, Request $r, int $per = 25): array
    {
        $total = (int) DB::val("SELECT COUNT(*) FROM ({$sql}) x", $params);
        $pages = max(1, (int) ceil($total / $per));
        $page = max(1, min($pages, $r->int('page', 1)));
        $rows = DB::all($sql . ' LIMIT ' . $per . ' OFFSET ' . (($page - 1) * $per), $params);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'pages' => $pages];
    }
}
