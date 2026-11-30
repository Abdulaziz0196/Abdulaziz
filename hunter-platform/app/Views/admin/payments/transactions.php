<?php $pageTitle = __('admin.nav.transactions'); $type = \App\Core\Request::str('type'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.transactions')) ?></h1><p><?= (int) $p['total'] ?> <?= e(__('admin.records')) ?></p></div></div>
<form method="get" class="toolbar"><div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="UUID / email / user ID"></div>
  <select name="type" class="input" style="width:auto" onchange="this.form.submit()"><option value=""><?= e(__('common.all')) ?></option><?php foreach (['deposit', 'order', 'refund', 'hosting', 'vps', 'domain', 'renewal', 'adjustment', 'bonus'] as $t): ?><option value="<?= $t ?>" <?= $type === $t ? 'selected' : '' ?>><?= e(__('tx.' . $t)) ?></option><?php endforeach; ?></select>
  <button class="btn btn-outline"><?= e(__('common.search')) ?></button></form>
<div class="card card-pad-0"><div class="table-wrap"><table class="table table-cards">
  <thead><tr><th><?= e(__('fields.date')) ?></th><th><?= e(__('fields.description')) ?></th><th><?= e(__('fields.user')) ?></th><th><?= e(__('fields.type')) ?></th><th class="text-right"><?= e(__('fields.amount')) ?></th><th class="text-right"><?= e(__('receipt.balance_after')) ?></th></tr></thead>
  <tbody><?php foreach ($p['items'] as $t): ?><tr>
    <td data-label="<?= e(__('fields.date')) ?>" class="nowrap"><?= e(fmt_date($t['created_at'])) ?></td>
    <td class="td-main" data-label=""><span class="break"><?= e($t['description']) ?></span><?= $t['admin_id'] ? ' <span class="badge badge-warning badge-plain">admin #' . (int) $t['admin_id'] . '</span>' : '' ?></td>
    <td data-label="<?= e(__('fields.user')) ?>"><a href="<?= e(admin_url('/users/' . $t['user_id'])) ?>" class="truncate"><?= e($t['email']) ?></a></td>
    <td data-label="<?= e(__('fields.type')) ?>"><span class="badge badge-muted badge-plain"><?= e(__('tx.' . $t['type'])) ?></span></td>
    <td data-label="<?= e(__('fields.amount')) ?>" class="text-right bold <?= (float) $t['amount'] >= 0 ? 'text-success' : '' ?>"><?= money($t['amount']) ?></td>
    <td data-label="<?= e(__('receipt.balance_after')) ?>" class="text-right text-muted"><?= money($t['balance_after']) ?></td>
  </tr><?php endforeach; ?></tbody>
</table></div><?php if (!$p['items']): ?><?php $icon = 'receipt'; $title = __('tx.empty'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?><?php endif; ?></div>
<?= pagination($p) ?>
