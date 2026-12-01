<?php
declare(strict_types=1);
namespace Hunter\Core;

final class Request
{
    public string $method;
    public string $path;
    public array $query = [];
    public array $post;
    public array $params = [];

    public function __construct(?string $method = null, ?string $uri = null, ?array $post = null)
    {
        $this->method = strtoupper($method ?? ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        $uri ??= $_SERVER['REQUEST_URI'] ?? '/';
        $path = parse_url($uri, PHP_URL_PATH) ?: '/';
        $path = rawurldecode($path);
        $base = base_path();
        if ($base !== '' && str_starts_with($path, $base)) {
            $path = substr($path, strlen($base)) ?: '/';
        }
        $this->path = '/' . trim($path, '/');
        $q = [];
        parse_str((string) parse_url($uri, PHP_URL_QUERY), $q);
        $this->query = $q;
        $this->post = $post ?? $_POST;
    }

    public function input(string $key, mixed $default = null): mixed
    {
        return $this->post[$key] ?? $this->query[$key] ?? $default;
    }

    public function str(string $key, string $default = ''): string
    {
        $v = $this->input($key, $default);
        return is_scalar($v) ? trim((string) $v) : $default;
    }

    public function int(string $key, int $default = 0): int
    {
        return (int) $this->str($key, (string) $default);
    }

    public function isPost(): bool
    {
        return $this->method === 'POST';
    }

    public function ip(): string
    {
        $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
        if (Config::get('trust_proxy', false)) {
            $h = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? ($_SERVER['HTTP_X_FORWARDED_FOR'] ?? '');
            $h = trim(explode(',', (string) $h)[0]);
            if (filter_var($h, FILTER_VALIDATE_IP)) {
                $ip = $h;
            }
        }
        return substr((string) $ip, 0, 45);
    }

    public function body(): string
    {
        return (string) file_get_contents('php://input');
    }
}
