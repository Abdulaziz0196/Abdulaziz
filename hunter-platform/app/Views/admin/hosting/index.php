<?php $pageTitle = __('admin.nav.hosting_accounts'); $st = \App\Core\Request::str('status'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.hosting_accounts')) ?></h1><p><?= (int) $p['total'] ?> <?= e(__('admin.records')) ?></p></div></div>
<div class="grid-3 mb-2" style="grid-template-columns:repeat(3,minmax(0,1fr))">
  <div class="card stat" style="padding:14px"><span class="label"><?= e(__('admin.active_servers')) ?></span><span class="value"><?= (int) $summary['servers'] ?></span></div>
  <div class="card stat" style="padding:14px"><span class="label"><?= e(__('admin.total_domains')) ?></span><span class="value"><?= number_format($summary['domains']) ?></span></div>
  <div class="card stat" style="padding:14px"><span class="label"><?= e(__('admin.hosting_clients')) ?></span><span class="value"><?= number_format($summary['clients']) ?></span></div>
</div>
<?php if ($servers && can('servers')): ?>
<div class="card mb-2">
  <div class="card-head"><h3><?= e(__('admin.server_status')) ?></h3><a class="small" href="<?= e(admin_url('/servers')) ?>"><?= e(__('common.view_all')) ?> →</a></div>
  <div class="divider-list"><?php foreach ($servers as $sv): $max = (int) $sv['max_accounts']; $pct = $max > 0 ? min(100, (int) round($sv['used'] / $max * 100)) : 0; ?>
    <div class="list-item"><span class="icon-box sm"><?= icon('server') ?></span><div class="grow"><div class="title small truncate"><?= e($sv['name']) ?> <span class="tiny text-muted"><?= e($sv['hostname']) ?></span></div><div class="row mt-1" style="gap:8px"><span class="usage <?= $pct >= 90 ? 'full' : ($pct >= 70 ? 'warn' : '') ?>" style="flex:1"><span style="width:<?= $max > 0 ? $pct : 4 ?>%"></span></span><span class="tiny"><?= (int) $sv['used'] ?><?= $max ? ' / ' . $max : '' ?> <?= e(__('admin.accounts')) ?></span></div></div><?= $sv['is_active'] ? '<span class="online">' . e(__('admin.online')) . '</span>' : '<span class="badge badge-muted">' . e(__('common.off')) . '</span>' ?></div>
  <?php endforeach; ?></div>
</div>
<?php endif; ?>
<form method="get" class="toolbar"><div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="domain / username / email"></div>
  <select name="type" class="input" style="width:auto" onchange="this.form.submit()"><option value=""><?= e(__('fields.type')) ?>: <?= e(__('common.all')) ?></option><?php foreach (['shared', 'vps', 'vds'] as $t): ?><option value="<?= $t ?>" <?= \App\Core\Request::str('type') === $t ? 'selected' : '' ?>><?= strtoupper($t) ?></option><?php endforeach; ?></select>
  <select name="status" class="input" style="width:auto" onchange="this.form.submit()"><option value=""><?= e(__('fields.status')) ?>: <?= e(__('common.all')) ?></option><?php foreach (['pending', 'active', 'suspended', 'terminated', 'failed'] as $s): ?><option value="<?= $s ?>" <?= $st === $s ? 'selected' : '' ?>><?= e(__('status.' . $s)) ?></option><?php endforeach; ?></select>
  <button class="btn btn-outline"><?= e(__('common.search')) ?></button></form>
<div class="card card-pad-0">
  <?php if (!$p['items']): ?><?php $icon = 'server'; $title = __('admin.no_records'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?><?php else: ?>
  <div class="table-wrap"><table class="table table-cards">
    <thead><tr><th>#</th><th><?= e(__('fields.plan')) ?></th><th><?= e(__('fields.user')) ?></th><th><?= e(__('fields.type')) ?></th><th><?= e(__('services.expires')) ?></th><th><?= e(__('fields.status')) ?></th></tr></thead>
    <tbody><?php foreach ($p['items'] as $a): ?><tr>
      <td data-label="#"><a href="<?= e(admin_url('/hosting-accounts/' . $a['id'])) ?>">#<?= (int) $a['id'] ?></a></td>
      <td class="td-main" data-label=""><a style="color:inherit" href="<?= e(admin_url('/hosting-accounts/' . $a['id'])) ?>"><?= e(tr($a['plan_name'])) ?> <?= $a['domain'] ? '· ' . e($a['domain']) : '' ?></a></td>
      <td data-label="<?= e(__('fields.user')) ?>" class="truncate" style="max-width:180px"><?= e($a['email']) ?></td>
      <td data-label="<?= e(__('fields.type')) ?>"><?= e(strtoupper($a['type'])) ?></td>
      <td data-label="<?= e(__('services.expires')) ?>"><?= e(fmt_date($a['expires_at'], false)) ?></td>
      <td data-label="<?= e(__('fields.status')) ?>"><?= status_badge($a['status']) ?></td>
    </tr><?php endforeach; ?></tbody>
  </table></div><?php endif; ?>
</div>
<?= pagination($p) ?>
