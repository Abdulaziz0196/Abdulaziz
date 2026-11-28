<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Auth;
use App\Core\DB;
use App\Core\RateLimiter;
use App\Core\Request;
use App\Services\Domain\DomainService;

final class DomainController extends Controller
{
    public function index(): void
    {
        $tlds = DB::all('SELECT * FROM domain_tlds WHERE is_active = 1 ORDER BY sort_order');
        $this->render('public/domains', ['tlds' => $tlds, 'q' => Request::str('q')]);
    }

    public function check(): void
    {
        if (!RateLimiter::hit('whois:' . Request::ip(), 30, 300)) {
            json(['ok' => false, 'error' => __('errors.429')], 429);
        }
        $q = mb_substr(Request::str('q'), 0, 80);
        $results = DomainService::search($q);
        if (!$results) {
            json(['ok' => false, 'error' => __('domain.invalid')], 422);
        }
        foreach ($results as &$r) {
            $r['price_fmt'] = money($r['price']);
            $r['renew_fmt'] = money($r['renew']);
            $r['status_text'] = __('domain.status_' . $r['status']);
        }
        json(['ok' => true, 'results' => $results]);
    }

    public function order(): void
    {
        $data = $this->validate(['domain' => 'required|max:190', 'years' => 'required|integer|min:1|max:10', 'action' => 'required|in:register,transfer']);
        [$id, $err] = DomainService::order(Auth::user(), $data['domain'], (int) $data['years'], $data['action'], Request::str('epp') ?: null, Request::str('coupon') ?: null);
        if ($err) {
            $this->fail($err);
        }
        flash('success', __('domain.ordered'));
        redirect(url('/services/domains/' . $id));
    }
}
