<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Validator;

abstract class Controller
{
    protected string $layout = 'layouts/public';

    protected function render(string $view, array $data = [], ?string $layout = null): void
    {
        view($view, $data, $layout ?? $this->layout);
    }

    /** Validate POST data; on failure flash errors + old input and go back. */
    protected function validate(array $rules, ?array $data = null, array $labels = []): array
    {
        $data ??= $_POST;
        $v = Validator::make($data, $rules, $labels);
        if ($v->fails()) {
            with_input($v->errors);
            flash('error', (string) $v->first());
            back();
        }
        $out = [];
        foreach (array_keys($rules) as $k) {
            $out[$k] = is_string($data[$k] ?? null) ? trim($data[$k]) : ($data[$k] ?? null);
        }
        return $out;
    }

    protected function fail(string $message): never
    {
        with_input();
        flash('error', $message);
        back();
    }
}
