<?php
declare(strict_types=1);
namespace Hunter\Controllers;

use Hunter\Core\{DB, I18n, RateLimit, Request, Setting};
use Hunter\Services\{DomainService, Pricing};

final class PublicController extends Controller
{
    public function home(Request $r): string
    {
        $plans = DB::all("SELECT * FROM plans WHERE type = 'hosting' AND is_active = 1 ORDER BY sort_order, id LIMIT 3");
        return $this->render('public/home', ['plans' => $plans, 'title' => null]);
    }

    public function products(Request $r): string
    {
        $type = (string) ($r->params['type'] ?? 'hosting');
        if (!in_array($type, ['hosting', 'vps', 'dedicated', 'ssl', 'email'], true)) {
            return $this->notFound();
        }
        $plans = DB::all('SELECT * FROM plans WHERE type = ? AND is_active = 1 ORDER BY sort_order, id', [$type]);
        return $this->render('public/products', ['plans' => $plans, 'type' => $type, 'title' => t('type.' . $type)]);
    }

    public function domains(Request $r): string
    {
        $tlds = DB::all('SELECT * FROM tlds WHERE is_active = 1 ORDER BY sort_order, tld');
        $q = $r->str('q');
        $result = null;
        if ($q !== '') {
            $result = $this->lookup($r, $q);
        }
        return $this->render('public/domains', ['tlds' => $tlds, 'q' => $q, 'result' => $result, 'title' => t('nav.domains')]);
    }

    /** JSON endpoint used by the live domain search. */
    public function domainCheck(Request $r): string
    {
        $out = $this->lookup($r, $r->str('q'));
        return $this->json($out, isset($out['error']) && $out['error'] === 'rate' ? 429 : 200);
    }

    private function lookup(Request $r, string $q): array
    {
        if (!RateLimit::hit('domaincheck:' . $r->ip(), 30, 60)) {
            return ['error' => 'rate', 'message' => t('err.rate')];
        }
        if (!str_contains($q, '.')) {
            $q .= '.' . (DB::val('SELECT tld FROM tlds WHERE is_active = 1 ORDER BY sort_order, id LIMIT 1') ?: 'uz');
        }
        $d = DomainService::normalize($q);
        if (!$d) {
            return ['error' => 'invalid', 'message' => t('domain.invalid')];
        }
        [, $tldName] = DomainService::split($d);
        $tld = Pricing::tld($tldName);
        if (!$tld) {
            return ['error' => 'tld', 'domain' => $d, 'message' => t('domain.tld_unsupported')];
        }
        $status = DomainService::availability($d);
        return [
            'domain' => $d, 'status' => $status,
            'prices' => [1 => (float) $tld['price_1y'], 2 => (float) $tld['price_2y'], 3 => (float) $tld['price_3y']],
        ];
    }

    public function page(Request $r): string
    {
        $slug = $r->params['slug'] ?? '';
        if (!in_array($slug, ['terms', 'privacy', 'contact', 'about'], true)) {
            return $this->notFound();
        }
        return $this->render('public/page_' . $slug, ['title' => t('page.' . $slug)]);
    }

    public function lang(Request $r): string
    {
        I18n::set((string) ($r->params['code'] ?? ''));
        $back = $_SERVER['HTTP_REFERER'] ?? '';
        $host = parse_url($back, PHP_URL_HOST);
        if ($back !== '' && ($host === ($_SERVER['HTTP_HOST'] ?? '') || ($host === null && str_starts_with($back, '/') && !str_starts_with($back, '//')))) {
            redirect($back);
        }
        redirect('/');
    }
}
