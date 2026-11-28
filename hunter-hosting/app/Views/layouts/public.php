<?php
use Hunter\Core\{Auth, I18n, Setting};
$site = Setting::get('site_name', 'Hunter Hosting');
$user = Auth::user();
$nav = [['/hosting', 'nav.hosting'], ['/vps', 'nav.vps'], ['/domains', 'nav.domains'], ['/dedicated', 'nav.dedicated'], ['/ssl', 'nav.ssl'], ['/email', 'nav.email']];
?>
<!doctype html>
<html lang="<?= e(I18n::lang()) ?>" data-base="<?= e(base_path()) ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a0618">
<title><?= $title ? e($title) . ' — ' : '' ?><?= e($site) ?></title>
<meta name="description" content="<?= e(t('meta.description')) ?>">
<link rel="icon" href="<?= e(asset('img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="stylesheet" href="<?= e(asset('css/app.css')) ?>">
</head>
<body>
<header class="site-header">
  <div class="container nav">
    <a class="brand" href="<?= e(url('/')) ?>"><?= \Hunter\Core\View::partial('partials/logo', ['gid' => 1]) ?><span>Hunter<b>Hosting</b></span></a>
    <nav class="menu" aria-label="Main">
      <?php foreach ($nav as [$href, $key]): ?><a href="<?= e(url($href)) ?>" class="<?= is_active_path($href) ? 'active' : '' ?>"><?= e(t($key)) ?></a><?php endforeach; ?>
    </nav>
    <div class="nav-right">
      <?= \Hunter\Core\View::partial('partials/langswitch') ?>
      <?php if ($user): ?>
        <a class="btn btn-sm" href="<?= e(url(Auth::isAdmin() ? '/admin' : '/account')) ?>"><?= e(t(Auth::isAdmin() ? 'nav.admin' : 'nav.account')) ?></a>
      <?php else: ?>
        <a class="btn btn-sm btn-ghost" href="<?= e(url('/login')) ?>"><?= e(t('auth.login')) ?></a>
      <?php endif; ?>
      <button class="burger" type="button" aria-label="Menu" aria-expanded="false"><?= icon('menu') ?></button>
    </div>
  </div>
  <div class="mobile-menu">
    <?php foreach ($nav as [$href, $key]): ?><a href="<?= e(url($href)) ?>"><?= e(t($key)) ?></a><?php endforeach; ?>
    <a href="<?= e(url('/page/contact')) ?>"><?= e(t('page.contact')) ?></a>
    <?php if (!$user): ?><a href="<?= e(url('/register')) ?>"><?= e(t('auth.register')) ?></a><?php endif; ?>
  </div>
</header>
<main class="container">
  <?= \Hunter\Core\View::partial('partials/flash') ?>
  <?= $content ?>
</main>
<footer class="site-footer">
  <div class="container foot-grid">
    <div><a class="brand" href="<?= e(url('/')) ?>"><?= \Hunter\Core\View::partial('partials/logo', ['gid' => 2]) ?><span>Hunter<b>Hosting</b></span></a>
      <p class="mt"><?= e(t('footer.tagline')) ?></p></div>
    <div><h4><?= e(t('footer.services')) ?></h4><a href="<?= e(url('/hosting')) ?>"><?= e(t('nav.hosting')) ?></a><a href="<?= e(url('/vps')) ?>"><?= e(t('nav.vps')) ?></a><a href="<?= e(url('/domains')) ?>"><?= e(t('nav.domains')) ?></a><a href="<?= e(url('/ssl')) ?>"><?= e(t('nav.ssl')) ?></a></div>
    <div><h4><?= e(t('footer.company')) ?></h4><a href="<?= e(url('/page/about')) ?>"><?= e(t('page.about')) ?></a><a href="<?= e(url('/page/contact')) ?>"><?= e(t('page.contact')) ?></a><a href="<?= e(url('/page/terms')) ?>"><?= e(t('page.terms')) ?></a><a href="<?= e(url('/page/privacy')) ?>"><?= e(t('page.privacy')) ?></a></div>
    <div><h4><?= e(t('footer.support')) ?></h4>
      <?php if ($p = Setting::get('support_phone')): ?><a href="tel:<?= e(preg_replace('/[^\d+]/', '', $p)) ?>"><?= e($p) ?></a><?php endif; ?>
      <?php if ($m = Setting::get('support_email')): ?><a href="mailto:<?= e($m) ?>"><?= e($m) ?></a><?php endif; ?>
      <a href="<?= e(url('/account/tickets/new')) ?>"><?= e(t('ticket.new')) ?></a></div>
  </div>
  <div class="container center small mt">© <?= date('Y') ?> <?= e($site) ?></div>
</footer>
<nav class="tabbar" aria-label="Tabs">
  <a href="<?= e(url('/')) ?>" class="<?= is_active_path('/') ? 'on' : '' ?>"><?= icon('home', 22) ?><?= e(t('tab.home')) ?></a>
  <a href="<?= e(url('/hosting')) ?>" class="<?= is_active_path('/hosting') || is_active_path('/vps') || is_active_path('/domains') || is_active_path('/order') ? 'on' : '' ?>"><?= icon('cart', 22) ?><?= e(t('tab.services')) ?></a>
  <a href="<?= e(url($user ? '/account' : '/login')) ?>" class="<?= is_active_path('/account') || is_active_path('/login') ? 'on' : '' ?>"><?= icon('user', 22) ?><?= e(t('tab.account')) ?></a>
  <a href="<?= e(url('/account/tickets')) ?>" class="<?= is_active_path('/account/tickets') ? 'on' : '' ?>"><?= icon('chat', 22) ?><?= e(t('tab.support')) ?></a>
</nav>
<script src="<?= e(asset('js/app.js')) ?>" defer></script>
</body>
</html>
