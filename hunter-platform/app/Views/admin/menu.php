<?php include APP_PATH . '/Views/admin/_nav.php'; ?>
<div class="page-head"><div><h1><?= e(__('nav.menu')) ?></h1></div></div>
<?php foreach ($adminNav as $group => $items): $vis = array_filter($items, static fn ($i) => can($i[3])); if (!$vis) continue; ?>
  <div class="nav-title" style="padding-left:2px"><?= e(__($group)) ?></div>
  <div class="grid-auto mb-2" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr))">
    <?php foreach ($vis as $i): ?>
      <a href="<?= e(admin_url($i[0])) ?>" class="card card-link" style="padding:14px">
        <div class="row-between"><span class="icon-box sm"><?= icon($i[1]) ?></span><?php if (!empty($i[4])): ?><span class="nav-badge"><?= (int) $i[4] ?></span><?php endif; ?></div>
        <div class="bold small mt-1"><?= e(__($i[2])) ?></div>
      </a>
    <?php endforeach; ?>
  </div>
<?php endforeach; ?>
