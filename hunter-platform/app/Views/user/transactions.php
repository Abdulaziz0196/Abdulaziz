<?php $pageTitle = __('nav.transactions'); $types = ['' => __('common.all'), 'deposit' => __('tx.deposit'), 'order' => __('tx.order'), 'refund' => __('tx.refund'), 'hosting' => __('tx.hosting'), 'vps' => __('tx.vps'), 'domain' => __('tx.domain'), 'renewal' => __('tx.renewal'), 'adjustment' => __('tx.adjustment')]; ?>
<div class="page-head"><div><h1><?= e(__('nav.transactions')) ?></h1><p><?= e(__('tx.subtitle')) ?></p></div></div>
<div class="chips mb-2"><?php foreach ($types as $k => $n): ?><a class="chip <?= $type === $k ? 'active' : '' ?>" href="<?= e(url('/transactions', $k ? ['type' => $k] : [])) ?>"><?= e($n) ?></a><?php endforeach; ?></div>
<div class="card card-pad-0">
<?php if (!$p['items']): ?>
  <?php $icon = 'receipt'; $title = __('tx.empty'); $text = ''; include APP_PATH . '/Views/partials/empty.php'; ?>
<?php else: ?>
  <div class="table-wrap"><table class="table table-cards">
    <thead><tr><th><?= e(__('fields.date')) ?></th><th><?= e(__('fields.description')) ?></th><th><?= e(__('fields.type')) ?></th><th class="text-right"><?= e(__('fields.amount')) ?></th><th class="text-right"><?= e(__('wallet.balance')) ?></th><th></th></tr></thead>
    <tbody><?php foreach ($p['items'] as $t): ?>
      <tr>
        <td data-label="<?= e(__('fields.date')) ?>" class="nowrap"><?= e(fmt_date($t['created_at'])) ?></td>
        <td class="td-main" data-label=""><span class="break"><?= e($t['description']) ?></span></td>
        <td data-label="<?= e(__('fields.type')) ?>"><span class="badge badge-muted badge-plain"><?= e(__('tx.' . $t['type'])) ?></span></td>
        <td data-label="<?= e(__('fields.amount')) ?>" class="text-right bold <?= (float) $t['amount'] >= 0 ? 'text-success' : '' ?>"><?= (float) $t['amount'] >= 0 ? '+' : '' ?><?= money($t['amount']) ?></td>
        <td data-label="<?= e(__('wallet.balance')) ?>" class="text-right text-muted"><?= money($t['balance_after']) ?></td>
        <td data-label=""><a class="btn btn-ghost btn-xs" href="<?= e(url('/receipts/' . $t['uuid'])) ?>" target="_blank" aria-label="<?= e(__('wallet.receipt_view')) ?>"><?= icon('receipt', 'ic-sm') ?></a></td>
      </tr>
    <?php endforeach; ?></tbody>
  </table></div>
<?php endif; ?>
</div>
<?= pagination($p) ?>
