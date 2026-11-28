<?php
$u = auth_user();
$unread = $u ? \App\Services\Notifier::unreadCount((int) $u['id']) : 0;
$openTickets = $u ? (int) \App\Core\DB::value("SELECT COUNT(*) FROM support_tickets WHERE user_id = ? AND status = 'answered'", [$u['id']]) : 0;
$nav = [
    ['/dashboard', 'grid', __('nav.dashboard')],
    ['/order', 'plus', __('nav.new_order')],
    ['/orders', 'list', __('nav.orders')],
    ['/favorites', 'heart', __('nav.favorites')],
    ['/wallet', 'wallet', __('nav.wallet')],
    ['/transactions', 'receipt', __('nav.transactions')],
    ['/services', 'server', __('nav.my_services')],
    ['/tickets', 'message', __('nav.tickets'), $openTickets],
    ['/notifications', 'bell', __('nav.notifications'), $unread],
    ['/profile', 'user', __('nav.profile')],
];
?>
<!doctype html>
<html lang="<?= e(locale()) ?>">
<head><?php include APP_PATH . '/Views/partials/head.php'; ?></head>
<body class="has-bottom-nav">
<div class="app-shell">
  <aside class="sidebar">
    <?php $href = url('/'); include APP_PATH . '/Views/partials/logo.php'; ?>
    <div class="card balance-card" style="padding:14px;margin-bottom:14px">
      <div class="label small"><?= e(__('wallet.balance')) ?></div>
      <div class="bold" style="font-size:1.3rem"><?= money($u['balance']) ?></div>
      <a href="<?= e(url('/wallet')) ?>" class="btn btn-light btn-sm mt-1"><?= icon('plus', 'ic-sm') ?> <?= e(__('wallet.top_up')) ?></a>
    </div>
    <nav class="side-nav">
      <?php foreach ($nav as $n): ?>
        <a href="<?= e(url($n[0])) ?>" class="<?= is_active_path($n[0]) && !($n[0] === '/order' && is_active_path('/orders')) ? 'active' : '' ?>"><?= icon($n[1]) ?> <?= e($n[2]) ?><?php if (!empty($n[3])): ?><span class="nav-badge"><?= (int) $n[3] ?></span><?php endif; ?></a>
      <?php endforeach; ?>
      <div class="nav-title"><?= e(__('nav.shop')) ?></div>
      <a href="<?= e(url('/smm')) ?>"><?= icon('zap') ?> <?= e(__('nav.smm')) ?></a>
      <a href="<?= e(url('/hosting')) ?>"><?= icon('server') ?> <?= e(__('nav.hosting')) ?></a>
      <a href="<?= e(url('/vps')) ?>"><?= icon('cpu') ?> VPS / VDS</a>
      <a href="<?= e(url('/domains')) ?>"><?= icon('globe') ?> <?= e(__('nav.domains')) ?></a>
    </nav>
    <form method="post" action="<?= e(url('/logout')) ?>" class="mt-2" style="margin-top:auto;padding-top:16px">
      <?= csrf_field() ?>
      <button class="btn btn-ghost btn-block" style="justify-content:flex-start"><?= icon('logout') ?> <?= e(__('nav.logout')) ?></button>
    </form>
  </aside>

  <div class="app-main">
    <header class="topbar">
      <div class="row" style="min-width:0">
        <span class="mobile-only"><?php $href = url('/dashboard'); include APP_PATH . '/Views/partials/logo.php'; ?></span>
        <span class="page-title desktop-only truncate"><?= e($pageTitle ?? "") ?></span>
      </div>
      <div class="row" style="gap:8px">
        <a href="<?= e(url('/wallet')) ?>" class="balance-pill"><?= icon('wallet') ?> <?= money($u['balance']) ?></a>
        <a href="<?= e(url('/notifications')) ?>" class="icon-btn" aria-label="<?= e(__('nav.notifications')) ?>"><?= icon('bell') ?><?php if ($unread): ?><span class="dot"></span><?php endif; ?></a>
        <span class="hide-mobile"><?php include APP_PATH . '/Views/partials/lang.php'; ?></span>
        <button class="icon-btn mobile-only" data-drawer-toggle aria-label="<?= e(__('nav.menu')) ?>"><?= icon('menu') ?></button>
      </div>
    </header>
    <main class="page"><?= $content ?></main>
  </div>
</div>

<div class="drawer-backdrop"></div>
<aside class="drawer" aria-label="Menu">
  <div class="row-between">
    <div class="row" style="min-width:0"><div class="avatar"><?= e(mb_strtoupper(mb_substr($u['name'], 0, 1))) ?></div><div class="truncate"><div class="bold truncate"><?= e($u['name']) ?></div><div class="tiny text-muted truncate"><?= e($u['email']) ?></div></div></div>
    <button class="icon-btn" data-drawer-close aria-label="<?= e(__('common.close')) ?>"><?= icon('x') ?></button>
  </div>
  <nav class="drawer-nav">
    <?php foreach ($nav as $n): ?>
      <a href="<?= e(url($n[0])) ?>" class="<?= is_active_path($n[0]) && !($n[0] === '/order' && is_active_path('/orders')) ? 'active' : '' ?>"><?= icon($n[1]) ?> <?= e($n[2]) ?><?php if (!empty($n[3])): ?><span class="nav-badge"><?= (int) $n[3] ?></span><?php endif; ?></a>
    <?php endforeach; ?>
    <div class="nav-title"><?= e(__('nav.shop')) ?></div>
    <a href="<?= e(url('/hosting')) ?>"><?= icon('server') ?> <?= e(__('nav.hosting')) ?></a>
    <a href="<?= e(url('/vps')) ?>"><?= icon('cpu') ?> VPS / VDS</a>
    <a href="<?= e(url('/domains')) ?>"><?= icon('globe') ?> <?= e(__('nav.domains')) ?></a>
    <a href="<?= e(url('/')) ?>"><?= icon('home') ?> <?= e(__('nav.website')) ?></a>
  </nav>
  <div class="row mt-2"><?php include APP_PATH . '/Views/partials/lang.php'; ?></div>
  <form method="post" action="<?= e(url('/logout')) ?>" class="mt-2"><?= csrf_field() ?><button class="btn btn-outline btn-block"><?= icon('logout') ?> <?= e(__('nav.logout')) ?></button></form>
</aside>

<nav class="bottom-nav" aria-label="Mobile">
  <a href="<?= e(url('/dashboard')) ?>" class="<?= is_active_path('/dashboard') ? 'active' : '' ?>"><?= icon('home') ?><span><?= e(__('nav.home')) ?></span></a>
  <a href="<?= e(url('/orders')) ?>" class="<?= is_active_path('/orders') ? 'active' : '' ?>"><?= icon('list') ?><span><?= e(__('nav.orders')) ?></span></a>
  <a href="<?= e(url('/order')) ?>" aria-label="<?= e(__('nav.new_order')) ?>"><span class="fab"><?= icon('plus') ?></span></a>
  <a href="<?= e(url('/wallet')) ?>" class="<?= is_active_path('/wallet') || is_active_path('/transactions') ? 'active' : '' ?>"><?= icon('wallet') ?><span><?= e(__('nav.wallet')) ?></span></a>
  <a href="<?= e(url('/services')) ?>" class="<?= is_active_path('/services') ? 'active' : '' ?>"><?= icon('server') ?><span><?= e(__('nav.services_short')) ?></span></a>
</nav>
<?php include APP_PATH . '/Views/partials/scripts.php'; ?>
</body>
</html>
