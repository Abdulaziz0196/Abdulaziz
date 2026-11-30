<?php $u = \Hunter\Core\Auth::user(); ?>
<div class="page-head"><h1><?= e(t('acc.balance')) ?></h1></div>
<div class="grid g2">
  <div class="card glow"><div class="stat"><span><?= e(t('acc.balance')) ?></span><b><?= e(money($u['balance'])) ?> <small class="muted"><?= e(t('currency')) ?></small></b></div></div>
  <div class="card"><h3><?= icon('plus') ?> <?= e(t('balance.topup')) ?></h3>
    <form method="post" action="<?= e(url('/account/balance')) ?>"><?= csrf_field() ?>
      <div class="field"><label for="amount"><?= e(t('f.amount')) ?> (<?= e(t('currency')) ?>)</label><input id="amount" type="number" name="amount" min="10000" max="50000000" step="1000" value="<?= old('amount', '100000') ?>" required inputmode="numeric"><div class="help"><?= e(t('balance.range_hint')) ?></div></div>
      <button class="btn btn-block"><?= e(t('order.continue')) ?> →</button></form></div>
</div>
<?php if ($topups): ?><h2 class="mt2"><?= e(t('balance.history')) ?></h2>
<div class="table-wrap"><table><tbody><?php foreach ($topups as $i): ?><tr><td><?= e($i['number']) ?></td><td><?= e(money($i['total'])) ?></td><td><?= status_badge($i['status']) ?></td><td><?= e(fmt_date($i['created_at'])) ?></td><td><a href="<?= e(url('/invoice/' . $i['number'])) ?>"><?= e(t('common.view')) ?></a></td></tr><?php endforeach; ?></tbody></table></div><?php endif; ?>
