<?php
declare(strict_types=1);

namespace App\Core;

final class View
{
    private static array $shared = [];
    private static ?string $pageTitle = null;

    public static function share(string $k, mixed $v): void
    {
        self::$shared[$k] = $v;
    }

    public static function render(string $template, array $data = [], ?string $layout = null): string
    {
        $content = self::capture($template, $data);
        if ($layout === null) {
            return $content;
        }
        // Views may set $pageTitle; it is forwarded to the layout.
        return self::capture($layout, array_merge($data, ['content' => $content, 'pageTitle' => self::$pageTitle ?? ($data['pageTitle'] ?? null)]));
    }

    public static function capture(string $template, array $data = []): string
    {
        $file = APP_PATH . '/Views/' . $template . '.php';
        if (!is_file($file)) {
            throw new \RuntimeException('View not found: ' . $template);
        }
        extract(array_merge(self::$shared, $data), EXTR_SKIP);
        ob_start();
        try {
            include $file;
            if (isset($pageTitle) && is_string($pageTitle)) {
                self::$pageTitle = $pageTitle;
            }
        } catch (\Throwable $e) {
            ob_end_clean();
            throw $e;
        }
        return (string) ob_get_clean();
    }
}
