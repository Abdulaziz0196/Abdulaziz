<?php $pageTitle = __('admin.nav.payments'); $st = \App\Core\Request::str('status'); $gw = \App\Core\Request::str('gateway'); ?>
<div class="page-head"><div><h1><?= e(__('admin.nav.payments')) ?></h1><p><?= (int) $p['total'] ?> <?= e(__('admin.records')) ?></p></div></div>
<form method="get" class="toolbar">
  <div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e(\App\Core\Request::str('q')) ?>" placeholder="ID / UUID / email / TX"></div>
  <select name="gateway" class="input" style="width:auto" onchange="this.form.submit()"><option value=""><?= e(__('wallet.method')) ?>: <?= e(__('common.all')) ?></option><?php foreach (['click', 'payme', 'uzcard', 'usdt'] as $g): ?><option value="<?= $g ?>" <?= $gw === $g ? 'selected' : '' ?>><?= strtoupper($g) ?></option><?php endforeach; ?></select>
  <select name="status" class="input" style="width:auto" onchange="this.form.submit()"><option value=""><?= e(__('fields.status')) ?>: <?= e(__('common.all')) ?></option><?php foreach (['pending', 'processing', 'paid', 'failed', 'canceled', 'expired'] as $s): ?><option value="<?= $s ?>" <?= $st === $s ? 'selected' : '' ?>><?= e(__('status.' . $s)) ?></option><?php endforeach; ?></select>
  <button class="btn btn-outline"><?= e(__('common.search')) ?></button>
</form>
<div class="card card-pad-0">
  <?php if (!$p['items']): ?><?php $icon = 'card'; $title = __('wallet.no_payments'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?><?php else: ?>
  <div class="table-wrap"><table class="table table-cards">
    <thead><tr><th>#</th><th><?= e(__("fields.amount")) ?> / <?= e(__("fields.user")) ?></th><th><?= e(__('wallet.method')) ?></th><th><?= e(__('fields.status')) ?></th><th><?= e(__('fields.date')) ?></th><th></th></tr></thead>
    <tbody><?php foreach ($p['items'] as $x): ?><tr>
      <td data-label="#"><?= (int) $x['id'] ?></td>
      <td class="td-main" data-label=""><a style="color:inherit" href="<?= e(admin_url('/payments/' . $x['id'])) ?>"><?= money($x['amount']) ?></a> <span class="tiny text-muted truncate"><?= e($x['email']) ?></span></td>
      
      <td data-label="<?= e(__('wallet.method')) ?>"><span class="badge badge-primary badge-plain"><?= e(strtoupper($x['gateway'])) ?></span></td>
      <td data-label="<?= e(__('fields.status')) ?>"><?= status_badge($x['status']) ?><?= $x['status'] === 'processing' && in_array($x['gateway'], ['uzcard', 'usdt'], true) ? ' <span class="nav-badge">!</span>' : '' ?></td>
      <td data-label="<?= e(__('fields.date')) ?>" class="nowrap"><?= e(fmt_date($x['created_at'])) ?></td>
      <td data-label=""><a class="btn btn-outline btn-xs" href="<?= e(admin_url('/payments/' . $x['id'])) ?>"><?= icon('eye', 'ic-sm') ?></a></td>
    </tr><?php endforeach; ?></tbody>
  </table></div><?php endif; ?>
</div>
<?= pagination($p) ?>
