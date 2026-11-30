<?php
declare(strict_types=1);

namespace App\Core;

final class Router
{
    private array $routes = [];
    private array $groupMiddleware = [];
    private string $prefix = '';

    public function get(string $path, array|\Closure $handler, array $mw = []): void
    {
        $this->add('GET', $path, $handler, $mw);
    }

    public function post(string $path, array|\Closure $handler, array $mw = []): void
    {
        $this->add('POST', $path, $handler, $mw);
    }

    public function any(string $path, array|\Closure $handler, array $mw = []): void
    {
        $this->add('GET', $path, $handler, $mw);
        $this->add('POST', $path, $handler, $mw);
    }

    public function group(string $prefix, array $mw, \Closure $fn): void
    {
        [$p, $m] = [$this->prefix, $this->groupMiddleware];
        $this->prefix .= '/' . trim($prefix, '/');
        $this->groupMiddleware = array_merge($this->groupMiddleware, $mw);
        $fn($this);
        [$this->prefix, $this->groupMiddleware] = [$p, $m];
    }

    private function add(string $method, string $path, array|\Closure $handler, array $mw): void
    {
        $full = '/' . trim((string) preg_replace('#/+#', '/', $this->prefix . '/' . trim($path, '/')), '/');
        $regex = '#^' . preg_replace('#\{([a-z_]+)\}#', '(?P<$1>[^/]+)', $full) . '$#';
        $this->routes[] = [$method, $regex, $handler, array_merge($this->groupMiddleware, $mw)];
    }

    public function dispatch(string $method, string $path): void
    {
        $allowed = false;
        foreach ($this->routes as [$m, $regex, $handler, $mw]) {
            if (!preg_match($regex, $path, $match)) {
                continue;
            }
            $allowed = true;
            if ($m !== $method) {
                continue;
            }
            $params = array_filter($match, 'is_string', ARRAY_FILTER_USE_KEY);
            // CSRF on every POST unless route opts out (payment webhooks).
            if ($method === 'POST' && !in_array('nocsrf', $mw, true)) {
                Csrf::verifyOrFail();
            }
            foreach ($mw as $name) {
                Middleware::run($name);
            }
            if ($handler instanceof \Closure) {
                $handler(...array_values($params));
                return;
            }
            [$class, $action] = $handler;
            (new $class())->$action(...array_values($params));
            return;
        }
        if ($allowed) {
            http_response_code(405);
        }
        abort(404);
    }
}
