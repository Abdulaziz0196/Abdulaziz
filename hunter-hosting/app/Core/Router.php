<?php
declare(strict_types=1);
namespace Hunter\Core;

final class Router
{
    private array $routes = [];

    /** @param array{auth?:bool,admin?:bool,guest?:bool,csrf?:bool,fullAdmin?:bool} $opts */
    public function add(string $method, string $pattern, array $handler, array $opts = []): void
    {
        $regex = preg_replace_callback('/\{(\w+)(?::([^}]+))?\}/', static fn($m) => '(?P<' . $m[1] . '>' . ($m[2] ?? '[^/]+') . ')', $pattern);
        $this->routes[] = [$method, '#^' . $regex . '$#u', $handler, $opts];
    }

    public function get(string $p, array $h, array $o = []): void { $this->add('GET', $p, $h, $o); }
    public function post(string $p, array $h, array $o = []): void { $this->add('POST', $p, $h, $o); }

    public function dispatch(Request $req): string
    {
        $allowed = [];
        foreach ($this->routes as [$method, $regex, $handler, $opts]) {
            if (!preg_match($regex, $req->path, $m)) {
                continue;
            }
            if ($method !== $req->method && !($method === 'GET' && $req->method === 'HEAD')) {
                $allowed[] = $method;
                continue;
            }
            $req->params = array_filter($m, 'is_string', ARRAY_FILTER_USE_KEY);
            return $this->run($req, $handler, $opts);
        }
        if ($allowed) {
            http_response_code(405);
            header('Allow: ' . implode(', ', array_unique($allowed)));
            return view('errors/error', ['code' => 405, 'title' => t('err.405')]);
        }
        http_response_code(404);
        return view('errors/error', ['code' => 404, 'title' => t('err.404')]);
    }

    private function run(Request $req, array $handler, array $opts): string
    {
        $GLOBALS['hh_path'] = $req->path;

        if (!empty($opts['guest']) && Auth::check()) {
            redirect(Auth::isAdmin() ? '/admin' : '/account');
        }
        if (!empty($opts['auth']) || !empty($opts['admin']) || !empty($opts['fullAdmin'])) {
            if (!Auth::check()) {
                if ($req->method === 'GET') {
                    Session::set('intended', $req->path);
                }
                redirect('/login');
            }
            if ((!empty($opts['admin']) && !Auth::isAdmin()) || (!empty($opts['fullAdmin']) && !Auth::isFullAdmin())) {
                http_response_code(403);
                return view('errors/error', ['code' => 403, 'title' => t('err.403')]);
            }
        }
        if ($req->method === 'POST' && ($opts['csrf'] ?? true)) {
            if (!Csrf::verify($req->post['_csrf'] ?? null)) {
                http_response_code(419);
                return view('errors/error', ['code' => 419, 'title' => t('err.419')]);
            }
        }
        [$class, $method] = $handler;
        $out = (new $class())->$method($req);
        return is_string($out) ? $out : '';
    }
}
