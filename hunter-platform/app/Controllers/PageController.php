<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Auth;
use App\Core\DB;
use App\Core\RateLimiter;
use App\Core\Request;
use App\Core\Session;

final class PageController extends Controller
{
    public function pricing(): void
    {
        $services = DB::all('SELECT s.*, c.platform, c.name category_name FROM services s JOIN categories c ON c.id = s.category_id WHERE s.is_active = 1 AND c.is_active = 1 ORDER BY c.sort_order, s.rate_per_1000 LIMIT 40');
        $plans = DB::all('SELECT * FROM hosting_plans WHERE is_active = 1 ORDER BY FIELD(type, \'shared\', \'vps\', \'vds\'), sort_order');
        $tlds = DB::all('SELECT * FROM domain_tlds WHERE is_active = 1 ORDER BY sort_order');
        $this->render('public/pricing', compact('services', 'plans', 'tlds'));
    }

    public function about(): void
    {
        $this->render('public/about');
    }

    public function faq(): void
    {
        $this->render('public/faq');
    }

    public function privacy(): void
    {
        $this->render('public/legal', ['doc' => 'privacy']);
    }

    public function terms(): void
    {
        $this->render('public/legal', ['doc' => 'terms']);
    }

    public function contact(): void
    {
        $this->render('public/contact');
    }

    public function contactSend(): void
    {
        if (!RateLimiter::hit('contact:' . Request::ip(), 5, 3600)) {
            $this->fail(__('errors.429'));
        }
        // Honeypot
        if (Request::str('website') !== '') {
            redirect(url('/contact'));
        }
        $d = $this->validate(['name' => 'required|max:120', 'email' => 'required|email', 'subject' => 'max:190', 'message' => 'required|min:10|max:5000']);
        DB::insert('contact_messages', $d + ['ip' => Request::ip()]);
        flash('success', __('contact.sent'));
        redirect(url('/contact'));
    }

    public function lang(string $code): void
    {
        if (in_array($code, config('app.locales'), true)) {
            Session::put('lang', $code);
            setcookie('hunter_lang', $code, ['expires' => time() + 31536000, 'path' => '/', 'samesite' => 'Lax', 'secure' => Request::isHttps(), 'httponly' => true]);
            if (Auth::check()) {
                DB::update('users', ['lang' => $code], 'id = :id', ['id' => Auth::id()]);
            }
        }
        back();
    }
}
