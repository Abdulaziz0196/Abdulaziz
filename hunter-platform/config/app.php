<?php
// Values come from the .env file (never commit .env). See .env.example.
return [
    'name'     => env('APP_NAME', 'Hunter'),
    'env'      => env('APP_ENV', 'production'),
    'debug'    => env('APP_DEBUG', false),
    'url'      => rtrim((string) env('APP_URL', ''), '/'),
    'key'      => env('APP_KEY', ''),
    'timezone' => env('APP_TIMEZONE', 'Asia/Tashkent'),
    'locales'  => ['uz', 'ru', 'en'],
    'admin_path' => trim((string) env('ADMIN_PATH', 'admin'), '/'),
    'cron_token' => env('CRON_TOKEN', ''),
    'session_lifetime' => (int) env('SESSION_LIFETIME', 120), // minutes of inactivity
    'force_https' => env('FORCE_HTTPS', false),
];
