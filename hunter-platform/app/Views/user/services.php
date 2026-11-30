<?php
$pageTitle = __('nav.my_services');
$shared = array_filter($hosting, static fn ($a) => $a['type'] === 'shared');
$vps = array_filter($hosting, static fn ($a) => $a['type'] !== 'shared');
?>
<div class="page-head"><div><h1><?= e(__('nav.my_services')) ?></h1><p><?= e(__('services.subtitle')) ?></p></div></div>
<div class="tabs mb-2" style="max-width:480px">
  <a href="<?= e(url('/services', ['tab' => 'hosting'])) ?>" class="<?= $tab === 'hosting' ? 'active' : '' ?>"><?= e(__('nav.hosting_short')) ?> (<?= count($shared) ?>)</a>
  <a href="<?= e(url('/services', ['tab' => 'vps'])) ?>" class="<?= $tab === 'vps' ? 'active' : '' ?>">VPS / VDS (<?= count($vps) ?>)</a>
  <a href="<?= e(url('/services', ['tab' => 'domains'])) ?>" class="<?= $tab === 'domains' ? 'active' : '' ?>"><?= e(__('nav.domains')) ?> (<?= count($domains) ?>)</a>
</div>
<div class="card">
<?php if ($tab === 'domains'): ?>
  <?php if (!$domains): ?>
    <?php $icon = 'globe'; $title = __('services.no_domains'); $text = __('services.no_domains_text'); $action = '<a class="btn btn-primary" href="' . e(url('/domains')) . '">' . e(__('domain.search')) . '</a>'; include APP_PATH . '/Views/partials/empty.php'; ?>
  <?php else: ?><div class="divider-list"><?php foreach ($domains as $d): ?>
    <a class="list-item" style="color:inherit" href="<?= e(url('/services/domains/' . $d['id'])) ?>"><span class="icon-box sm"><?= icon('globe') ?></span><div class="grow"><div class="title truncate"><?= e($d['name']) ?></div><div class="sub"><?= e(__('services.expires')) ?>: <?= e(fmt_date($d['expires_at'], false)) ?></div></div><?= status_badge($d['status']) ?></a>
  <?php endforeach; ?></div><?php endif; ?>
<?php else: $list = $tab === 'vps' ? $vps : $shared; ?>
  <?php if (!$list): ?>
    <?php $icon = $tab === 'vps' ? 'cpu' : 'server'; $title = __('services.no_hosting'); $text = __('services.no_hosting_text'); $action = '<a class="btn btn-primary" href="' . e(url($tab === 'vps' ? '/vps' : '/hosting')) . '">' . e(__('home.view_plans')) . '</a>'; include APP_PATH . '/Views/partials/empty.php'; ?>
  <?php else: ?><div class="divider-list"><?php foreach ($list as $a): ?>
    <a class="list-item" style="color:inherit" href="<?= e(url('/services/hosting/' . $a['id'])) ?>"><span class="icon-box sm"><?= icon($a['type'] === 'shared' ? 'server' : 'cpu') ?></span><div class="grow"><div class="title truncate"><?= e(tr($a['plan_name'])) ?> <?= $a['domain'] ? '· ' . e($a['domain']) : '' ?></div><div class="sub"><?= e(strtoupper($a['type'])) ?> · <?= e(__('services.expires')) ?>: <?= e(fmt_date($a['expires_at'], false)) ?></div></div><?= status_badge($a['status']) ?></a>
  <?php endforeach; ?></div><?php endif; ?>
<?php endif; ?>
</div>
