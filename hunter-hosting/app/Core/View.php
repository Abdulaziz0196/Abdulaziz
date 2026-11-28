<?php
declare(strict_types=1);
namespace Hunter\Core;

final class View
{
    public static function partial(string $name, array $data = []): string
    {
        $file = HH_ROOT . '/app/Views/' . $name . '.php';
        if (!is_file($file)) {
            throw new \RuntimeException("View not found: {$name}");
        }
        extract($data, EXTR_SKIP);
        ob_start();
        try {
            require $file;
        } catch (\Throwable $e) {
            ob_end_clean();
            throw $e;
        }
        return (string) ob_get_clean();
    }

    public static function render(string $name, array $data = [], string $layout = 'public'): string
    {
        $content = self::partial($name, $data);
        if ($layout === '') {
            return $content;
        }
        $title = $data['title'] ?? null;
        return self::partial('layouts/' . $layout, $data + ['content' => $content, 'title' => $title]);
    }
}
