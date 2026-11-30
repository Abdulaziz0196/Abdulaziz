<?php $pageTitle = __('admin.nav.domains'); $st = \App\Core\Request::str('status'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.domains')) ?></h1><p><?= (int) $p['total'] ?> <?= e(__('admin.records')) ?></p></div><a class="btn btn-outline btn-sm" href="<?= e(admin_url('/tlds')) ?>"><?= icon('tag', 'ic-sm') ?> <?= e(__('admin.nav.tlds')) ?></a></div>
<form method="get" class="toolbar"><div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="domain / email"></div>
  <select name="status" class="input" style="width:auto" onchange="this.form.submit()"><option value=""><?= e(__('common.all')) ?></option><?php foreach (['pending', 'transferring', 'active', 'expired', 'canceled', 'failed'] as $s): ?><option value="<?= $s ?>" <?= $st === $s ? 'selected' : '' ?>><?= e(__('status.' . $s)) ?></option><?php endforeach; ?></select>
  <button class="btn btn-outline"><?= e(__('common.search')) ?></button></form>
<div class="card card-pad-0">
  <?php if (!$p['items']): ?><?php $icon = 'globe'; $title = __('admin.no_records'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?><?php else: ?>
  <div class="table-wrap"><table class="table table-cards">
    <thead><tr><th><?= e(__('fields.domain')) ?></th><th><?= e(__('fields.user')) ?></th><th><?= e(__('fields.type')) ?></th><th><?= e(__('services.expires')) ?></th><th><?= e(__('fields.status')) ?></th></tr></thead>
    <tbody><?php foreach ($p['items'] as $d): ?><tr>
      <td class="td-main" data-label=""><a style="color:inherit" href="<?= e(admin_url('/domains/' . $d['id'])) ?>"><?= e($d['name']) ?></a></td>
      <td data-label="<?= e(__('fields.user')) ?>" class="truncate" style="max-width:180px"><?= e($d['email']) ?></td>
      <td data-label="<?= e(__('fields.type')) ?>"><?= e(__('domain.action_' . $d['action'])) ?></td>
      <td data-label="<?= e(__('services.expires')) ?>"><?= e(fmt_date($d['expires_at'], false)) ?></td>
      <td data-label="<?= e(__('fields.status')) ?>"><?= status_badge($d['status']) ?></td>
    </tr><?php endforeach; ?></tbody>
  </table></div><?php endif; ?>
</div>
<?= pagination($p) ?>
