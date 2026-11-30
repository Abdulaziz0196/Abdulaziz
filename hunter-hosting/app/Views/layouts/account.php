<?php
use Hunter\Core\{Auth, I18n, Setting};
$site = Setting::get('site_name', 'Hunter Hosting');
$user = Auth::user();
$items = [
    ['/account', 'home', 'acc.dashboard', true], ['/account/services', 'server', 'acc.services', false], ['/account/domains', 'globe', 'acc.domains', false],
    ['/account/invoices', 'file', 'acc.invoices', false], ['/account/balance', 'wallet', 'acc.balance', false], ['/account/tickets', 'chat', 'acc.tickets', false], ['/account/profile', 'user', 'acc.profile', false],
];
$isOn = static fn($href, $exact) => $exact ? ($GLOBALS['hh_path'] ?? '') === $href : is_active_path($href);
?>
<!doctype html>
<html lang="<?= e(I18n::lang()) ?>" data-base="<?= e(base_path()) ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a0618">
<meta name="robots" content="noindex">
<title><?= $title ? e($title) . ' — ' : '' ?><?= e($site) ?></title>
<link rel="icon" href="<?= e(asset('img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="stylesheet" href="<?= e(asset('css/app.css')) ?>">
</head>
<body>
<header class="site-header"><div class="container nav">
  <a class="brand" href="<?= e(url('/')) ?>"><?= \Hunter\Core\View::partial('partials/logo', ['gid' => 1]) ?><span>Hunter<b>Hosting</b></span></a>
  <div class="nav-right">
    <?= \Hunter\Core\View::partial('partials/langswitch') ?>
    <?php if (Auth::isAdmin()): ?><a class="btn btn-sm btn-ghost" href="<?= e(url('/admin')) ?>"><?= e(t('nav.admin')) ?></a><?php endif; ?>
    <form method="post" action="<?= e(url('/logout')) ?>" class="inline-form"><?= csrf_field() ?><button class="btn btn-sm btn-ghost" title="<?= e(t('auth.logout')) ?>"><?= icon('logout', 18) ?></button></form>
  </div>
</div></header>
<div class="container shell">
  <aside class="side">
    <?php foreach ($items as [$href, $ic, $key, $exact]): ?><a href="<?= e(url($href)) ?>" class="<?= $isOn($href, $exact) ? 'on' : '' ?>"><?= icon($ic) ?><?= e(t($key)) ?></a><?php endforeach; ?>
    <div class="sep"><?= e(t('acc.order_new')) ?></div>
    <a href="<?= e(url('/hosting')) ?>"><?= icon('cloud') ?><?= e(t('nav.hosting')) ?></a>
    <a href="<?= e(url('/vps')) ?>"><?= icon('cpu') ?><?= e(t('nav.vps')) ?></a>
    <a href="<?= e(url('/domains')) ?>"><?= icon('globe') ?><?= e(t('nav.domains')) ?></a>
  </aside>
  <main class="shell-main">
    <?php if ($user && !$user['email_verified_at']): ?>
      <div class="flash flash-info"><span><?= e(t('auth.verify_banner')) ?></span>
        <form method="post" action="<?= e(url('/account/resend-verification')) ?>" class="inline-form"><?= csrf_field() ?><button class="btn btn-sm btn-ghost"><?= e(t('auth.verify_resend')) ?></button></form></div>
    <?php endif; ?>
    <?= \Hunter\Core\View::partial('partials/flash') ?>
    <?= $content ?>
  </main>
</div>
<nav class="tabbar" aria-label="Tabs">
  <a href="<?= e(url('/account')) ?>" class="<?= ($GLOBALS['hh_path'] ?? '') === '/account' ? 'on' : '' ?>"><?= icon('home', 22) ?><?= e(t('tab.home')) ?></a>
  <a href="<?= e(url('/account/services')) ?>" class="<?= is_active_path('/account/services') || is_active_path('/account/domains') ? 'on' : '' ?>"><?= icon('server', 22) ?><?= e(t('tab.services')) ?></a>
  <a href="<?= e(url('/account/invoices')) ?>" class="<?= is_active_path('/account/invoices') || is_active_path('/invoice') || is_active_path('/account/balance') ? 'on' : '' ?>"><?= icon('wallet', 22) ?><?= e(t('acc.invoices')) ?></a>
  <a href="<?= e(url('/account/tickets')) ?>" class="<?= is_active_path('/account/tickets') ? 'on' : '' ?>"><?= icon('chat', 22) ?><?= e(t('tab.support')) ?></a>
  <a href="<?= e(url('/account/profile')) ?>" class="<?= is_active_path('/account/profile') ? 'on' : '' ?>"><?= icon('user', 22) ?><?= e(t('acc.profile')) ?></a>
</nav>
<script src="<?= e(asset('js/app.js')) ?>" defer></script>
</body>
</html>
