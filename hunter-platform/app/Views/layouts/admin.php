<?php
$a = current_admin();
include APP_PATH . '/Views/admin/_nav.php';
?>
<!doctype html>
<html lang="<?= e(locale()) ?>">
<head><?php include APP_PATH . '/Views/partials/head.php'; ?><meta name="robots" content="noindex,nofollow"></head>
<body class="admin">
<div class="app-shell">
  <aside class="sidebar">
    <?php $href = admin_url('/'); $logoSub = 'Admin'; include APP_PATH . '/Views/partials/logo.php'; ?>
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
        <span class="mobile-only"><?php $href = admin_url('/'); $logoSub = 'Admin'; include APP_PATH . '/Views/partials/logo.php'; ?></span>
        <span class="page-title desktop-only truncate"><?= e($pageTitle ?? "") ?></span>
      </div>
      <div class="row" style="gap:8px">
        <a href="<?= e(url('/')) ?>" class="icon-btn hide-mobile" target="_blank" rel="noopener" aria-label="<?= e(__('nav.website')) ?>"><?= icon('home') ?></a>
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
        <button class="menu-btn mobile-only" data-drawer-toggle aria-label="<?= e(__('nav.menu')) ?>"><?= icon('menu') ?></button>
      </div>
    </header>
    <main class="page"><?= $content ?></main>
  </div>
</div>
<div class="drawer-backdrop"></div>
<aside class="drawer left admin" aria-label="Admin menu">
  <div class="row-between"><?php $href = admin_url('/'); $logoSub = 'Admin'; include APP_PATH . '/Views/partials/logo.php'; ?><button class="icon-btn" data-drawer-close aria-label="<?= e(__('common.close')) ?>"><?= icon('x') ?></button></div>
  <nav class="side-nav mt-1">
    <?php foreach ($adminNav as $group => $items): $vis = array_filter($items, static fn ($i) => can($i[3])); if (!$vis) continue; ?>
      <div class="nav-title"><?= e(__($group)) ?></div>
      <?php foreach ($vis as $i): ?>
        <a href="<?= e(admin_url($i[0])) ?>" class="<?= $isActiveAdmin($i[0]) ? 'active' : '' ?>"><?= icon($i[1]) ?> <?= e(__($i[2])) ?><?php if (!empty($i[4])): ?><span class="nav-badge"><?= (int) $i[4] ?></span><?php endif; ?></a>
      <?php endforeach; ?>
    <?php endforeach; ?>
    <a href="<?= e(url('/')) ?>" target="_blank" rel="noopener"><?= icon('home') ?> <?= e(__('nav.website')) ?></a>
  </nav>
  <form method="post" action="<?= e(admin_url('/logout')) ?>" class="mt-2"><?= csrf_field() ?><button class="btn btn-outline btn-block"><?= icon('logout') ?> <?= e(__('nav.logout')) ?></button></form>
</aside>
<?php include APP_PATH . '/Views/partials/scripts.php'; ?>
</body>
</html>
