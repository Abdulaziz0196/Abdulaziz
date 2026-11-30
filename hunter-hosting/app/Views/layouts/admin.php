<?php
use Hunter\Core\{Auth, I18n, Setting};
$full = Auth::isFullAdmin();
$menu = [
    ['/admin', 'chart', 'admin.dashboard', true, false], ['/admin/users', 'users', 'admin.users', false, false], ['/admin/invoices', 'file', 'admin.invoices', false, false],
    ['/admin/payments', 'wallet', 'admin.payments', false, false], ['/admin/services', 'server', 'admin.services', false, false], ['/admin/domains', 'globe', 'admin.domains', false, false],
    ['/admin/tasks', 'list', 'admin.tasks', false, false], ['/admin/tickets', 'chat', 'admin.tickets', false, false],
    ['/admin/plans', 'tag', 'admin.plans', false, false], ['/admin/tlds', 'globe', 'admin.tlds', false, false], ['/admin/promos', 'tag', 'admin.promos', false, false],
    ['/admin/nodes', 'cpu', 'admin.nodes', false, true], ['/admin/settings', 'settings', 'admin.settings', false, true], ['/admin/logs', 'log', 'admin.logs', false, true],
];
?>
<!doctype html>
<html lang="<?= e(I18n::lang()) ?>" data-base="<?= e(base_path()) ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title><?= $title ? e($title) . ' — ' : '' ?>Admin — <?= e(Setting::get('site_name', 'Hunter Hosting')) ?></title>
<link rel="icon" href="<?= e(asset('img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="stylesheet" href="<?= e(asset('css/app.css')) ?>">
</head>
<body>
<header class="site-header"><div class="container nav">
  <a class="brand" href="<?= e(url('/admin')) ?>"><?= \Hunter\Core\View::partial('partials/logo', ['gid' => 1]) ?><span>Hunter<b>Admin</b></span></a>
  <div class="nav-right">
    <?= \Hunter\Core\View::partial('partials/langswitch') ?>
    <a class="btn btn-sm btn-ghost" href="<?= e(url('/')) ?>" title="<?= e(t('admin.view_site')) ?>"><?= icon('external', 18) ?></a>
    <form method="post" action="<?= e(url('/logout')) ?>" class="inline-form"><?= csrf_field() ?><button class="btn btn-sm btn-ghost" title="<?= e(t('auth.logout')) ?>"><?= icon('logout', 18) ?></button></form>
    <button class="burger" type="button" aria-label="Menu" aria-expanded="false"><?= icon('menu') ?></button>
  </div>
</div>
<div class="mobile-menu">
  <?php foreach ($menu as [$href, $ic, $key, $exact, $fullOnly]): if ($fullOnly && !$full) continue; ?>
    <a href="<?= e(url($href)) ?>"><?= icon($ic, 18) ?><?= e(t($key)) ?></a>
  <?php endforeach; ?>
</div></header>
<div class="container shell">
  <aside class="side">
    <?php foreach ($menu as [$href, $ic, $key, $exact, $fullOnly]): if ($fullOnly && !$full) continue; ?>
      <a href="<?= e(url($href)) ?>" class="<?= ($exact ? ($GLOBALS['hh_path'] ?? '') === $href : is_active_path($href)) ? 'on' : '' ?>"><?= icon($ic) ?><?= e(t($key)) ?></a>
    <?php endforeach; ?>
  </aside>
  <main class="shell-main">
    <?= \Hunter\Core\View::partial('partials/flash') ?>
    <?= $content ?>
  </main>
</div>
<script src="<?= e(asset('js/app.js')) ?>" defer></script>
</body>
</html>
