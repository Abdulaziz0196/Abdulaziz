<?php /** Vars: $gateways (enabled gateway codes) */
$chips = ['click' => ['click', 'CLICK'], 'payme' => ['payme', 'Payme'], 'uzcard' => ['uzcard', 'UZCARD'], 'usdt' => ['usdt', 'USDT']]; ?>
<div class="pay-logos-row">
  <?php foreach ($gateways as $g): if (!isset($chips[$g])) continue; ?><a href="<?= e(url('/wallet')) ?>" class="pay-chip <?= $chips[$g][0] ?>"><?= e($chips[$g][1]) ?></a><?php endforeach; ?>
  <a href="<?= e(url('/wallet')) ?>" class="pay-chip add" aria-label="<?= e(__('wallet.top_up')) ?>"><?= icon('plus') ?></a>
</div>
