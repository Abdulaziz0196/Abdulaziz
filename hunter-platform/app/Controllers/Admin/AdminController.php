<?php
declare(strict_types=1);

namespace App\Controllers\Admin;

use App\Controllers\Controller;

abstract class AdminController extends Controller
{
    protected string $layout = 'layouts/admin';

    protected function go(string $path): never
    {
        redirect(admin_url($path));
    }
}
