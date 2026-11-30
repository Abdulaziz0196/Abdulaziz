<?php $u = auth_user(); ?>
<!doctype html>
<html lang="<?= e(locale()) ?>">
<head><?php include APP_PATH . '/Views/partials/head.php'; ?></head>
<body class="has-bottom-nav">
<header class="header">
  <div class="container">
    <?php $logoSub = $logoSub ?? 'Nakrutka • SMM • Hosting'; include APP_PATH . '/Views/partials/logo.php'; ?>
    <nav class="nav" aria-label="Main">
      <a href="<?= e(url('/nakrutka')) ?>" class="<?= is_active_path('/nakrutka') ? 'active' : '' ?>"><?= e(__('nav.nakrutka')) ?></a>
      <a href="<?= e(url('/smm')) ?>" class="<?= is_active_path('/smm') ? 'active' : '' ?>"><?= e(__('nav.smm')) ?></a>
      <a href="<?= e(url('/hosting')) ?>" class="<?= is_active_path('/hosting') ? 'active' : '' ?>"><?= e(__('nav.hosting')) ?></a>
      <a href="<?= e(url('/vps')) ?>" class="<?= is_active_path('/vps') || is_active_path('/vds') ? 'active' : '' ?>"><?= e(__('nav.vps')) ?></a>
      <a href="<?= e(url('/domains')) ?>" class="<?= is_active_path('/domains') ? 'active' : '' ?>"><?= e(__('nav.domains')) ?></a>
      <a href="<?= e(url('/pricing')) ?>" class="<?= is_active_path('/pricing') ? 'active' : '' ?>"><?= e(__('nav.pricing')) ?></a>
    </nav>
    <div class="header-actions">
      <?php include APP_PATH . '/Views/partials/lang.php'; ?>
      <?php if ($u): ?>
        <a href="<?= e(url('/dashboard')) ?>" class="btn btn-primary btn-sm hide-mobile"><?= icon('grid', 'ic-sm') ?> <?= e(__('nav.dashboard')) ?></a>
      <?php else: ?>
        <a href="<?= e(url('/login')) ?>" class="btn btn-ghost btn-sm hide-mobile"><?= e(__('nav.login')) ?></a>
        <a href="<?= e(url('/register')) ?>" class="btn btn-primary btn-sm hide-mobile"><?= e(__('nav.register')) ?></a>
      <?php endif; ?>
      <button class="menu-btn mobile-only" data-drawer-toggle aria-label="<?= e(__('nav.menu')) ?>"><?= icon('menu') ?></button>
    </div>
  </div>
</header>

<div class="drawer-backdrop"></div>
<aside class="drawer" aria-label="Menu">
  <div class="row-between">
    <?php include APP_PATH . '/Views/partials/logo.php'; ?>
    <button class="icon-btn" data-drawer-close aria-label="<?= e(__('common.close')) ?>"><?= icon('x') ?></button>
  </div>
  <nav class="drawer-nav">
    <a href="<?= e(url('/')) ?>" class="<?= is_active_path('/') ? 'active' : '' ?>"><?= icon('home') ?> <?= e(__('nav.home')) ?></a>
    <a href="<?= e(url('/nakrutka')) ?>"><?= icon('trending') ?> <?= e(__('nav.nakrutka')) ?></a>
    <a href="<?= e(url('/smm')) ?>"><?= icon('zap') ?> <?= e(__('nav.smm')) ?></a>
    <a href="<?= e(url('/hosting')) ?>"><?= icon('server') ?> <?= e(__('nav.hosting')) ?></a>
    <a href="<?= e(url('/vps')) ?>"><?= icon('cpu') ?> <?= e(__('nav.vps')) ?></a>
    <a href="<?= e(url('/vds')) ?>"><?= icon('monitor') ?> VDS</a>
    <a href="<?= e(url('/domains')) ?>"><?= icon('globe') ?> <?= e(__('nav.domains')) ?></a>
    <a href="<?= e(url('/pricing')) ?>"><?= icon('tag') ?> <?= e(__('nav.pricing')) ?></a>
    <div class="nav-title"><?= e(__('nav.company')) ?></div>
    <a href="<?= e(url('/about')) ?>"><?= icon('info') ?> <?= e(__('nav.about')) ?></a>
    <a href="<?= e(url('/faq')) ?>"><?= icon('help') ?> <?= e(__('nav.faq')) ?></a>
    <a href="<?= e(url('/contact')) ?>"><?= icon('mail') ?> <?= e(__('nav.contact')) ?></a>
  </nav>
  <div class="mt-3" style="margin-top:auto;padding-top:20px">
    <?php if ($u): ?>
      <a href="<?= e(url('/dashboard')) ?>" class="btn btn-primary btn-block"><?= icon('grid') ?> <?= e(__('nav.dashboard')) ?></a>
    <?php else: ?>
      <a href="<?= e(url('/register')) ?>" class="btn btn-primary btn-block"><?= e(__('nav.register')) ?></a>
      <a href="<?= e(url('/login')) ?>" class="btn btn-outline btn-block mt-1"><?= e(__('nav.login')) ?></a>
    <?php endif; ?>
  </div>
</aside>

<main id="main"><?= $content ?></main>

<footer class="footer">
  <div class="container">
    <div class="footer-grid">
      <div class="brand">
        <?php include APP_PATH . '/Views/partials/logo.php'; ?>
        <p class="text-muted small mt-2" style="max-width:320px"><?= e(tr(setting('site_tagline'))) ?></p>
        <div class="pay-logos"><span>CLICK</span><span>PAYME</span><span>UZCARD</span><span>HUMO</span><span>USDT</span></div>
      </div>
      <div>
        <h4><?= e(__('nav.services')) ?></h4>
        <ul>
          <li><a href="<?= e(url('/nakrutka')) ?>"><?= e(__('nav.nakrutka')) ?></a></li>
          <li><a href="<?= e(url('/smm')) ?>"><?= e(__('nav.smm')) ?></a></li>
          <li><a href="<?= e(url('/hosting')) ?>"><?= e(__('nav.hosting')) ?></a></li>
          <li><a href="<?= e(url('/vps')) ?>">VPS / VDS</a></li>
          <li><a href="<?= e(url('/domains')) ?>"><?= e(__('nav.domains')) ?></a></li>
        </ul>
      </div>
      <div>
        <h4><?= e(__('nav.company')) ?></h4>
        <ul>
          <li><a href="<?= e(url('/about')) ?>"><?= e(__('nav.about')) ?></a></li>
          <li><a href="<?= e(url('/pricing')) ?>"><?= e(__('nav.pricing')) ?></a></li>
          <li><a href="<?= e(url('/faq')) ?>"><?= e(__('nav.faq')) ?></a></li>
          <li><a href="<?= e(url('/contact')) ?>"><?= e(__('nav.contact')) ?></a></li>
        </ul>
      </div>
      <div>
        <h4><?= e(__('nav.legal')) ?></h4>
        <ul>
          <li><a href="<?= e(url('/terms')) ?>"><?= e(__('nav.terms')) ?></a></li>
          <li><a href="<?= e(url('/privacy')) ?>"><?= e(__('nav.privacy')) ?></a></li>
          <li><a href="mailto:<?= e(setting('support_email')) ?>"><?= e(setting('support_email')) ?></a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© <?= date('Y') ?> <?= e(site_name()) ?>. <?= e(__('footer.rights')) ?></span>
      <span><?= e(tr(setting('address'))) ?></span>
    </div>
  </div>
</footer>

<nav class="bottom-nav nav-4" aria-label="Mobile">
  <a href="<?= e(url('/')) ?>" class="<?= is_active_path('/') ? 'active' : '' ?>"><?= icon('home') ?><span><?= e(__('nav.home')) ?></span></a>
  <a href="<?= e(url($u ? '/orders' : '/smm')) ?>" class="<?= is_active_path('/orders') || is_active_path('/smm') || is_active_path('/nakrutka') ? 'active' : '' ?>"><?= icon('cart') ?><span><?= e(__('nav.orders')) ?></span></a>
  <a href="<?= e(url($u ? '/dashboard' : '/login')) ?>" class="<?= is_active_path('/login') || is_active_path('/register') ? 'active' : '' ?>"><?= icon('user') ?><span><?= e(__('nav.kabinet')) ?></span></a>
  <a href="<?= e(url($u ? '/tickets' : '/contact')) ?>" class="<?= is_active_path('/contact') || is_active_path('/faq') ? 'active' : '' ?>"><?= icon('message') ?><span><?= e(__('nav.support_long')) ?></span></a>
</nav>
<?php include APP_PATH . '/Views/partials/scripts.php'; ?>
</body>
</html>
