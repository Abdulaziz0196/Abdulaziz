<?php
$pageTitle = tr($a['plan_name']);
$periods = [];
foreach (\App\Services\Hosting\HostingService::PERIODS as $m => $col) {
    $periods[$m] = $a[$col] !== null && (float) $a[$col] > 0 ? (float) $a[$col] : null;
}
$subId = $a['sub_id']; $autoRenew = $a['auto_renew']; $subStatus = $a['sub_status'];
?>
<div class="breadcrumb"><a href="<?= e(url('/services')) ?>"><?= e(__('nav.my_services')) ?></a> / #<?= (int) $a['id'] ?></div>
<div class="page-head"><div><h1><?= e(tr($a['plan_name'])) ?></h1><p><?= e(strtoupper($a['type'])) ?><?= $a['domain'] ? ' · ' . e($a['domain']) : '' ?></p></div><?= status_badge($a['status']) ?></div>
<div class="layout-2">
  <div class="stack">
    <?php if ($a['status'] === 'pending'): ?><div class="alert alert-info"><span class="spinner"></span><div><?= e(__('services.provisioning_note')) ?></div></div><?php endif; ?>
    <?php if ($a['status'] === 'suspended'): ?><div class="alert alert-danger"><?= icon('alert') ?><div><?= e(__('services.suspended_note')) ?></div></div><?php endif; ?>
    <div class="card">
      <h3><?= e(__('services.details')) ?></h3>
      <dl class="kv two">
        <?php if ($a['domain']): ?><div><dt><?= e(__('fields.domain')) ?></dt><dd><?= e($a['domain']) ?></dd></div><?php endif; ?>
        <?php if ($a['username']): ?><div><dt><?= e(__('fields.username')) ?></dt><dd class="mono"><?= e($a['username']) ?></dd></div><?php endif; ?>
        <?php if ($a['ip_address']): ?><div><dt>IP</dt><dd class="mono"><?= e($a['ip_address']) ?></dd></div><?php endif; ?>
        <?php if ($a['os']): ?><div><dt><?= e(__('fields.os')) ?></dt><dd><?= e($a['os']) ?></dd></div><?php endif; ?>
        <?php if ($a['hostname']): ?><div><dt><?= e(__('fields.server')) ?></dt><dd><?= e($a['hostname']) ?></dd></div><?php endif; ?>
        <?php if ($a['nameserver1']): ?><div><dt>NS</dt><dd class="mono tiny"><?= e($a['nameserver1']) ?><br><?= e($a['nameserver2']) ?></dd></div><?php endif; ?>
        <div><dt><?= e(__('services.started')) ?></dt><dd><?= e(fmt_date($a['starts_at'], false)) ?></dd></div>
        <div><dt><?= e(__('services.expires')) ?></dt><dd><?= e(fmt_date($a['expires_at'], false)) ?></dd></div>
      </dl>
      <?php if ($a['control_panel_url'] && $a['status'] === 'active'): ?><a href="<?= e($a['control_panel_url']) ?>" target="_blank" rel="noopener" class="btn btn-primary mt-2"><?= icon('monitor') ?> <?= e(__('services.open_panel')) ?></a><?php endif; ?>
    </div>
    <div class="card">
      <h3><?= e(__('hosting.resources')) ?></h3>
      <div class="grid-2">
        <div class="stat"><span class="label"><?= icon('disk', 'ic-sm') ?> <?= e(__('fields.disk_gb')) ?></span><span class="value"><?= (int) $a['disk_gb'] ?> GB</span></div>
        <div class="stat"><span class="label"><?= icon('activity', 'ic-sm') ?> <?= e(__('hosting.bandwidth')) ?></span><span class="value"><?= (int) $a['bandwidth_gb'] ? (int) $a['bandwidth_gb'] . ' GB' : '∞' ?></span></div>
        <?php if ($a['ram_mb']): ?><div class="stat"><span class="label"><?= icon('layers', 'ic-sm') ?> RAM</span><span class="value"><?= round($a['ram_mb'] / 1024, 1) ?> GB</span></div><?php endif; ?>
        <?php if ($a['cpu_cores']): ?><div class="stat"><span class="label"><?= icon('cpu', 'ic-sm') ?> CPU</span><span class="value"><?= (int) $a['cpu_cores'] ?></span></div><?php endif; ?>
        <?php if ($a['php_versions']): ?><div class="stat"><span class="label">PHP</span><span class="value" style="font-size:1rem"><?= e($a['php_versions']) ?></span></div><?php endif; ?>
        <?php if ($a['plan_type'] === 'shared'): ?><div class="stat"><span class="label"><?= icon('lock', 'ic-sm') ?> SSL</span><span class="value" style="font-size:1rem"><?= e($a['ssl_included'] ? __('hosting.ssl_free') : '—') ?></span></div><?php endif; ?>
      </div>
    </div>
  </div>
  <div class="stack">
    <?php include APP_PATH . '/Views/user/_renew.php'; ?>
    <a href="<?= e(url('/tickets/new')) ?>" class="btn btn-outline btn-block"><?= icon('message') ?> <?= e(__('orders.support')) ?></a>
  </div>
</div>
