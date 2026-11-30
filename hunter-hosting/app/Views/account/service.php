<?php
$isVps = $svc['plan_type'] === 'vps';
$active = $svc['status'] === 'active';
$revealed = \Hunter\Core\Session::get('reveal_' . $svc['id']);
\Hunter\Core\Session::forget('reveal_' . $svc['id']);
$diskLimit = (int) $svc['disk_gb'] * 1024;
$pct = $diskLimit > 0 ? min(100, round($svc['usage_disk_mb'] / $diskLimit * 100)) : 0;
$act = static function (string $do, string $label, string $cls = 'btn-ghost', array $extra = [], string $confirm = '') use ($svc): string {
    $h = '<form method="post" action="' . e(url('/account/services/' . $svc['id'])) . '" class="inline-form"' . ($confirm ? ' data-confirm="' . e($confirm) . '"' : '') . '>' . csrf_field() . '<input type="hidden" name="do" value="' . e($do) . '">';
    foreach ($extra as $k => $v) { $h .= '<input type="hidden" name="' . e($k) . '" value="' . e($v) . '">'; }
    return $h . '<button class="btn btn-sm ' . $cls . '">' . $label . '</button></form> ';
};
?>
<div class="page-head"><h1><?= e($svc['plan_name']) ?> <span class="muted" style="font-size:1rem"><?= e($svc['domain']) ?></span></h1><?= status_badge($svc['status']) ?></div>

<?php if (in_array($svc['status'], ['pending', 'awaiting_setup'], true)): ?>
  <div class="flash flash-info"><?= e(t('svc.being_prepared')) ?></div>
<?php endif; ?>
<?php if ($revealed): ?><div class="flash flash-success"><?= e(t('svc.password_shown')) ?> <span class="mono"><?= e($revealed) ?></span></div><?php endif; ?>

<div class="grid g2">
  <div class="card"><h3><?= icon('server') ?> <?= e(t('svc.details')) ?></h3>
    <dl class="kv">
      <dt><?= e(t('f.status')) ?></dt><dd><?= status_badge($svc['status']) ?></dd>
      <?php if ($svc['ip']): ?><dt>IP</dt><dd><span class="mono"><?= e($svc['ip']) ?></span></dd><?php endif; ?>
      <?php if ($svc['remote_user']): ?><dt><?= e(t('svc.login')) ?></dt><dd><span class="mono"><?= e($svc['remote_user']) ?></span></dd>
        <dt><?= e(t('f.password')) ?></dt><dd><?php if ($active): ?><?= $act('reveal', e(t('svc.show_password'))) ?><?php else: ?>—<?php endif; ?></dd><?php endif; ?>
      <?php if (!empty($cfg['os'])): ?><dt>OS</dt><dd><?= e($os[$cfg['os']] ?? $cfg['os']) ?></dd><?php endif; ?>
      <?php if ($node && ($node['ns1'] || $node['ns2'])): ?><dt>NS</dt><dd><span class="mono"><?= e($node['ns1']) ?></span> <span class="mono"><?= e($node['ns2']) ?></span></dd><?php endif; ?>
      <dt><?= e(t('svc.price')) ?></dt><dd><?= e(money($svc['price'])) ?> <?= e(t('currency')) ?> / <?= (int) $svc['billing_months'] ?> <?= e(t('order.month')) ?></dd>
      <dt><?= e(t('svc.due')) ?></dt><dd><?= e(fmt_date($svc['next_due_at'])) ?></dd>
      <dt><?= e(t('svc.autorenew')) ?></dt><dd><?= $act('autorenew', e(t($svc['auto_renew'] ? 'common.on' : 'common.off'))) ?></dd>
    </dl>
    <div class="mt"><?= $act('renew', e(t('svc.renew')), '') ?></div>
  </div>

  <?php if ($active && $svc['panel_url']): ?>
  <div class="card"><h3><?= icon('settings') ?> <?= e(t('svc.panel')) ?></h3>
    <a class="btn btn-block" href="<?= e($svc['panel_url']) ?>" target="_blank" rel="noopener noreferrer"><?= e(t('svc.open_panel')) ?> <?= icon('external', 16) ?></a>
    <p class="muted small mt"><?= e(t('svc.panel_hint')) ?></p>
    <div class="mt"><?= $act('password', e(t('svc.change_password')), 'btn-ghost', [], t('svc.confirm_password')) ?>
    <?php if ($svc['plan_type'] === 'hosting'): ?><?= $act('sync', e(t('svc.sync'))) ?><?php endif; ?></div>
    <?php if ($svc['plan_type'] === 'hosting'): ?>
      <div class="mt"><div class="small muted"><?= e(t('svc.disk')) ?>: <?= e(number_format($svc['usage_disk_mb'] / 1024, 2)) ?> / <?= (int) $svc['disk_gb'] ?> GB <?= $svc['usage_synced_at'] ? '· ' . e(fmt_date($svc['usage_synced_at'], true)) : '' ?></div><div class="meter mt"><i style="width:<?= (int) $pct ?>%"></i></div></div>
    <?php endif; ?>
  </div>
  <?php endif; ?>

  <?php if ($active && $isVps): ?>
  <div class="card"><h3><?= icon('power') ?> <?= e(t('svc.power')) ?></h3>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <?= $act('power', icon('power', 16) . ' ' . e(t('svc.start')), 'btn-ok', ['action' => 'start']) ?>
      <?= $act('power', icon('refresh', 16) . ' ' . e(t('svc.reboot')), 'btn-ghost', ['action' => 'reboot'], t('svc.confirm_reboot')) ?>
      <?= $act('power', icon('x', 16) . ' ' . e(t('svc.stop')), 'btn-danger', ['action' => 'stop'], t('svc.confirm_stop')) ?>
    </div>
    <form method="post" action="<?= e(url('/account/services/' . $svc['id'])) ?>" class="mt" data-confirm="<?= e(t('svc.confirm_reinstall')) ?>"><?= csrf_field() ?><input type="hidden" name="do" value="reinstall">
      <label for="os"><?= e(t('svc.reinstall')) ?></label>
      <div style="display:flex;gap:8px"><select id="os" name="os"><?php foreach ($os as $k => $label): ?><option value="<?= e($k) ?>"><?= e($label) ?></option><?php endforeach; ?></select><button class="btn btn-danger"><?= e(t('svc.reinstall_btn')) ?></button></div></form>
  </div>
  <?php endif; ?>
</div>

<?php if ($tasks): ?>
<div class="card mt2"><h3><?= icon('list') ?> <?= e(t('svc.activity')) ?></h3>
  <?php foreach ($tasks as $tk): ?><div class="alert-row"><span><?= e(t('task.' . $tk['kind'])) ?> <span class="muted small"><?= e(fmt_date($tk['created_at'], true)) ?></span></span><?= status_badge($tk['status']) ?></div><?php endforeach; ?>
</div>
<?php endif; ?>

<?php if (in_array($svc['status'], ['active', 'suspended'], true)): ?>
<div class="mt2"><?= $act('cancel', e(t('svc.cancel')), 'btn-ghost', [], t('svc.confirm_cancel')) ?></div>
<?php endif; ?>
