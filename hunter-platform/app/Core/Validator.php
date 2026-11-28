<?php
declare(strict_types=1);

namespace App\Core;

/**
 * Rule syntax: ['email' => 'required|email|max:190', 'qty' => 'required|integer|min:1']
 * min/max apply to string length for strings and to the value for numeric/integer rules.
 */
final class Validator
{
    public array $errors = [];

    public function __construct(private array $data, private array $rules, private array $labels = [])
    {
    }

    public static function make(array $data, array $rules, array $labels = []): self
    {
        $v = new self($data, $rules, $labels);
        $v->run();
        return $v;
    }

    public function fails(): bool
    {
        return $this->errors !== [];
    }

    public function first(): ?string
    {
        foreach ($this->errors as $e) {
            return $e;
        }
        return null;
    }

    private function run(): void
    {
        foreach ($this->rules as $field => $ruleStr) {
            $rules = is_array($ruleStr) ? $ruleStr : explode('|', $ruleStr);
            $value = $this->data[$field] ?? null;
            if (is_string($value)) {
                $value = trim($value);
            }
            $label = $this->labels[$field] ?? __('fields.' . $field);
            $numeric = in_array('numeric', $rules, true) || in_array('integer', $rules, true);
            $empty = $value === null || $value === '' || $value === [];
            if ($empty && !in_array('required', $rules, true)) {
                continue;
            }
            foreach ($rules as $rule) {
                [$name, $param] = array_pad(explode(':', $rule, 2), 2, null);
                $err = $this->check($name, $param, $value, $numeric, $field);
                if ($err !== null) {
                    $this->errors[$field] = __('validation.' . $name, ['field' => $label, 'param' => (string) $param]);
                    break;
                }
            }
        }
    }

    private function check(string $name, ?string $param, mixed $value, bool $numeric, string $field): ?bool
    {
        $str = is_scalar($value) ? (string) $value : '';
        $ok = match ($name) {
            'required' => !($value === null || $value === '' || $value === []),
            'email' => filter_var($str, FILTER_VALIDATE_EMAIL) !== false && mb_strlen($str) <= 190,
            'url' => filter_var($str, FILTER_VALIDATE_URL) !== false && preg_match('#^https?://#i', $str) === 1,
            'numeric' => is_numeric(str_replace(',', '.', $str)),
            'integer' => filter_var($str, FILTER_VALIDATE_INT) !== false,
            'min' => $numeric ? (float) $str >= (float) $param : mb_strlen($str) >= (int) $param,
            'max' => $numeric ? (float) $str <= (float) $param : mb_strlen($str) <= (int) $param,
            'in' => in_array($str, explode(',', (string) $param), true),
            'confirmed' => isset($this->data[$field . '_confirmation']) && $str === (string) $this->data[$field . '_confirmation'],
            'phone' => preg_match('/^\+?[0-9 ()\-]{7,20}$/', $str) === 1,
            'domain' => preg_match('/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i', $str) === 1,
            'slug' => preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $str) === 1,
            'alpha_dash' => preg_match('/^[a-zA-Z0-9_\-]+$/', $str) === 1,
            'date' => strtotime($str) !== false,
            'password' => mb_strlen($str) >= 8 && preg_match('/[A-Za-z]/', $str) && preg_match('/[0-9]/', $str),
            default => true,
        };
        return $ok ? null : false;
    }
}
