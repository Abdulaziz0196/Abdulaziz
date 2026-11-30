<?php /** Shared <head> contents. Vars: $title (optional) */ ?>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#05060d">
<meta name="csrf-token" content="<?= e(csrf_token()) ?>">
<meta name="description" content="<?= e(tr(setting('site_tagline'))) ?>">
<title><?= e(isset($pageTitle) && $pageTitle !== "" ? $pageTitle . ' — ' . site_name() : site_name() . ' — ' . tr(setting('site_tagline'))) ?></title>
<link rel="icon" href="<?= e(asset('img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="<?= e(asset('css/app.css')) ?>">
