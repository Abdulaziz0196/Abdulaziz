<?php
declare(strict_types=1);
namespace Hunter\Controllers;

use Hunter\Core\{Auth, Request, Session};

abstract class Controller
{
    protected function render(string $view, array $data = [], string $layout = 'public'): string
    {
        return view($view, $data, $layout);
    }

    protected function json(mixed $data, int $code = 200): string
    {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        return (string) json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    protected function user(): array
    {
        $u = Auth::user();
        if (!$u) {
            redirect('/login');
        }
        return $u;
    }

    /** Remember submitted values so forms can be re-filled after a validation error. */
    protected function back(Request $r, string $to, ?string $errorKey = null, array $replace = []): never
    {
        $old = $r->post;
        unset($old['password'], $old['password_confirm'], $old['current_password'], $old['_csrf']);
        Session::set('_old', $old);
        if ($errorKey) {
            flash('error', t($errorKey, $replace));
        }
        redirect($to);
    }

    protected function notFound(): string
    {
        http_response_code(404);
        return view('errors/error', ['code' => 404, 'title' => t('err.404')]);
    }

    /** Clear one-shot old input after render. */
    protected function renderWithOld(string $view, array $data, string $layout): string
    {
        $out = $this->render($view, $data, $layout);
        Session::forget('_old');
        return $out;
    }
}
