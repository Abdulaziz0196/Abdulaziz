<div class="page-head"><h1><?= e($inv['number']) ?></h1><?= status_badge($inv['status']) ?></div>
<div class="grid g2">
  <div class="card"><dl class="kv"><dt><?= e(t('f.customer')) ?></dt><dd><a href="<?= e(url('/admin/users/' . $inv['user_id'])) ?>"><?= e($inv['user_name']) ?></a> <span class="muted"><?= e($inv['email']) ?></span></dd>
    <dt><?= e(t('f.description')) ?></dt><dd><?= e($inv['description']) ?></dd><dt><?= e(t('f.type')) ?></dt><dd><?= e($inv['kind']) ?></dd>
    <?php foreach ($items as $it): ?><dt><?= e($it['kind']) ?></dt><dd><?= e(($it['plan_name'] ?? '') . ' ' . $it['domain']) ?> — <?= e(money($it['price'])) ?></dd><?php endforeach; ?>
    <dt><?= e(t('order.discount')) ?></dt><dd><?= e(money($inv['discount'])) ?></dd><dt><b><?= e(t('order.total')) ?></b></dt><dd><b><?= e(money($inv['total'])) ?></b></dd>
    <dt><?= e(t('f.created')) ?></dt><dd><?= e(fmt_date($inv['created_at'], true)) ?></dd><?php if ($inv['paid_at']): ?><dt><?= e(t('invoice.paid_at')) ?></dt><dd><?= e(fmt_date($inv['paid_at'], true)) ?> (<?= e($inv['payment_method']) ?>)</dd><?php endif; ?></dl></div>
  <div class="card"><h3><?= e(t('admin.payments')) ?></h3>
    <?php foreach ($payments as $p): ?><div class="alert-row"><span><?= e(t('pay.m.' . $p['method'])) ?> · <?= e(money($p['amount'])) ?><br><span class="muted small"><?= e($p['reference'] ?: $p['provider_txn']) ?></span></span><?= status_badge($p['status']) ?></div><?php endforeach; ?>
    <?php if (!$payments): ?><p class="muted"><?= e(t('common.empty')) ?></p><?php endif; ?>
    <?php if ($inv['status'] === 'unpaid' && \Hunter\Core\Auth::isFullAdmin()): ?>
    <form method="post" action="<?= e(url('/admin/invoices/' . $inv['id'])) ?>" class="mt" data-confirm="<?= e(t('common.confirm')) ?>"><?= csrf_field() ?><input type="hidden" name="do" value="paid">
      <div class="field"><input type="text" name="note" placeholder="<?= e(t('f.note')) ?>" maxlength="190"></div><button class="btn btn-ok"><?= e(t('admin.mark_paid')) ?></button></form>
    <form method="post" action="<?= e(url('/admin/invoices/' . $inv['id'])) ?>" class="mt" data-confirm="<?= e(t('common.confirm')) ?>"><?= csrf_field() ?><input type="hidden" name="do" value="cancel"><button class="btn btn-danger"><?= e(t('admin.cancel_invoice')) ?></button></form>
    <?php endif; ?></div>
</div>
