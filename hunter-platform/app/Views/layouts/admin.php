<?php
$a = current_admin();
include APP_PATH . '/Views/admin/_nav.php';
?>
<!doctype html>
<html lang="<?= e(locale()) ?>">
<head><?php include APP_PATH . '/Views/partials/head.php'; ?><meta name="robots" content="noindex,nofollow"></head>
<body class="has-bottom-nav admin">
<div class="app-shell">
  <aside class="sidebar">
    <?php $href = admin_url('/'); include APP_PATH . '/Views/partials/logo.php'; ?>
    <span class="badge badge-primary badge-plain" style="align-self:flex-start;margin:-6px 8px 10px">ADMIN</span>
    <nav class="side-nav">
      <?php foreach ($adminNav as $group => $items): $vis = array_filter($items, static fn ($i) => can($i[3])); if (!$vis) continue; ?>
        <div class="nav-title"><?= e(__($group)) ?></div>
        <?php foreach ($vis as $i): ?>
          <a href="<?= e(admin_url($i[0])) ?>" class="<?= $isActiveAdmin($i[0]) ? 'active' : '' ?>"><?= icon($i[1]) ?> <?= e(__($i[2])) ?><?php if (!empty($i[4])): ?><span class="nav-badge"><?= (int) $i[4] ?></span><?php endif; ?></a>
        <?php endforeach; ?>
      <?php endforeach; ?>
    </nav>
  </aside>
  <div class="app-main">
    <header class="topbar">
      <div class="row" style="min-width:0">
        <span class="mobile-only"><?php $href = admin_url('/'); include APP_PATH . '/Views/partials/logo.php'; ?></span>
        <span class="page-title desktop-only truncate"><?= e($pageTitle ?? "") ?></span>
      </div>
      <div class="row" style="gap:8px">
        <a href="<?= e(url('/')) ?>" class="icon-btn" target="_blank" rel="noopener" aria-label="<?= e(__('nav.website')) ?>"><?= icon('home') ?></a>
        <?php include APP_PATH . '/Views/partials/lang.php'; ?>
        <?php if ($a): ?>
        <div class="lang-switch">
          <button type="button" class="avatar" style="width:38px;height:38px;border:0;cursor:pointer" data-dropdown="admin-menu" aria-label="Account"><?= e(mb_strtoupper(mb_substr($a['name'], 0, 1))) ?></button>
          <div class="dropdown" id="admin-menu">
            <div style="padding:8px 12px"><div class="bold small"><?= e($a['name']) ?></div><div class="tiny text-muted"><?= e($a['role_name']) ?></div></div>
            <a href="<?= e(admin_url('/profile')) ?>"><?= icon('user', 'ic-sm') ?> <?= e(__('nav.profile')) ?></a>
            <form method="post" action="<?= e(admin_url('/logout')) ?>"><?= csrf_field() ?><button><?= icon('logout', 'ic-sm') ?> <?= e(__('nav.logout')) ?></button></form>
          </div>
        </div>
        <?php endif; ?>
      </div>
    </header>
    <main class="page"><?= $content ?></main>
  </div>
</div>
<nav class="bottom-nav" aria-label="Admin mobile">
  <a href="<?= e(admin_url('/')) ?>" class="<?= $isActiveAdmin('/') ? 'active' : '' ?>"><?= icon('grid') ?><span><?= e(__('admin.nav.dashboard')) ?></span></a>
  <a href="<?= e(admin_url('/orders')) ?>" class="<?= $isActiveAdmin('/orders') ? 'active' : '' ?>"><?= icon('list') ?><span><?= e(__('admin.nav.orders')) ?></span></a>
  <a href="<?= e(admin_url('/users')) ?>" class="<?= $isActiveAdmin('/users') ? 'active' : '' ?>"><?= icon('users') ?><span><?= e(__('admin.nav.users')) ?></span></a>
  <a href="<?= e(admin_url('/payments')) ?>" class="<?= $isActiveAdmin('/payments') ? 'active' : '' ?>"><?= icon('card') ?><span><?= e(__('admin.nav.payments')) ?></span></a>
  <a href="<?= e(admin_url('/menu')) ?>" class="<?= $isActiveAdmin('/menu') ? 'active' : '' ?>"><?= icon('menu') ?><span><?= e(__('nav.menu')) ?></span></a>
</nav>
<?php include APP_PATH . '/Views/partials/scripts.php'; ?>
</body>
</html>
