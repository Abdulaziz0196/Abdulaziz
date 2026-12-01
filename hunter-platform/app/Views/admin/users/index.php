<?php $pageTitle = __('admin.nav.users'); $st = \App\Core\Request::str('status'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.users')) ?></h1><p><?= (int) $p['total'] ?> <?= e(__('admin.records')) ?></p></div></div>
<form method="get" class="toolbar"><div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="<?= e(__('admin.search_users')) ?>"></div>
  <select name="status" class="input" style="width:auto" onchange="this.form.submit()"><option value=""><?= e(__('common.all')) ?></option><option value="active" <?= $st === 'active' ? 'selected' : '' ?>><?= e(__('status.active')) ?></option><option value="blocked" <?= $st === 'blocked' ? 'selected' : '' ?>><?= e(__('status.blocked')) ?></option></select>
  <button class="btn btn-outline"><?= e(__('common.search')) ?></button></form>
<div class="card card-pad-0">
  <?php if (!$p['items']): ?><?php $icon = 'users'; $title = __('admin.no_records'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?><?php else: ?>
  <div class="table-wrap"><table class="table table-cards">
    <thead><tr><th>#</th><th><?= e(__('fields.user')) ?></th><th><?= e(__('wallet.balance')) ?></th><th><?= e(__('admin.nav.orders')) ?></th><th><?= e(__('fields.status')) ?></th><th><?= e(__('admin.registered')) ?></th><th></th></tr></thead>
    <tbody><?php foreach ($p['items'] as $u): ?><tr>
      <td data-label="#"><?= (int) $u['id'] ?></td>
      <td class="td-main" data-label=""><a href="<?= e(admin_url('/users/' . $u['id'])) ?>" class="row" style="color:inherit;min-width:0"><span class="avatar" style="width:32px;height:32px;font-size:.85rem"><?= e(mb_strtoupper(mb_substr($u['name'], 0, 1))) ?></span><span class="truncate"><b><?= e($u['name']) ?></b><br><span class="tiny text-muted"><?= e($u['email']) ?></span></span></a></td>
      <td data-label="<?= e(__('wallet.balance')) ?>" class="bold nowrap"><?= money($u['balance']) ?></td>
      <td data-label="<?= e(__('admin.nav.orders')) ?>"><?= (int) $u['orders'] ?></td>
      <td data-label="<?= e(__('fields.status')) ?>"><?= status_badge($u['status']) ?></td>
      <td data-label="<?= e(__('admin.registered')) ?>" class="nowrap"><?= e(fmt_date($u['created_at'], false)) ?></td>
      <td data-label=""><a class="btn btn-outline btn-xs" href="<?= e(admin_url('/users/' . $u['id'])) ?>"><?= icon('eye', 'ic-sm') ?></a></td>
    </tr><?php endforeach; ?></tbody>
  </table></div><?php endif; ?>
</div>
<?= pagination($p) ?>
