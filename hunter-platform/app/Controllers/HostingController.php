<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Auth;
use App\Core\DB;
use App\Core\Request;
use App\Services\Hosting\HostingService;

final class HostingController extends Controller
{
    private function listing(string $type): void
    {
        $plans = DB::all('SELECT * FROM hosting_plans WHERE is_active = 1 AND type = ? ORDER BY sort_order, price_monthly', [$type]);
        $this->render('public/hosting', ['plans' => $plans, 'type' => $type]);
    }

    public function shared(): void
    {
        $this->listing('shared');
    }

    public function vps(): void
    {
        $this->listing('vps');
    }

    public function vds(): void
    {
        $this->listing('vds');
    }

    public function orderForm(string $id): void
    {
        $plan = DB::row('SELECT * FROM hosting_plans WHERE id = ? AND is_active = 1', [(int) $id]);
        if (!$plan) {
            abort(404);
        }
        $this->render('user/hosting_order', ['plan' => $plan, 'user' => Auth::user()], 'layouts/app');
    }

    public function order(string $id): void
    {
        $user = Auth::user();
        [$accId, $err] = HostingService::order($user, (int) $id, Request::int('period', 1), Request::str('domain'), Request::str('os') ?: null, Request::str('coupon') ?: null);
        if ($err) {
            $this->fail($err);
        }
        flash('success', __('hosting.ordered'));
        redirect(url('/services/hosting/' . $accId));
    }
}
