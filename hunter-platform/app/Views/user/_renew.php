<?php /** Vars: $subId, $autoRenew, $subStatus, $periods (months => price|null) */ ?>
<div class="card">
  <h3><?= e(__('services.renewal')) ?></h3>
  <?php if (in_array($subStatus, ['active', 'expired', 'suspended'], true)): ?>
  <form method="post" action="<?= e(url('/services/renew/' . $subId)) ?>" data-confirm="<?= e(__('services.renew_confirm')) ?>">
    <?= csrf_field() ?>
    <div class="field"><label for="months"><?= e(__('services.period')) ?></label>
      <select id="months" name="months" class="input"><?php foreach ($periods as $m => $price): if ($price === null) continue; ?><option value="<?= (int) $m ?>"><?= (int) $m ?> <?= e(__('hosting.months')) ?> — <?= money($price) ?></option><?php endforeach; ?></select></div>
    <button class="btn btn-primary btn-block"><?= icon('refresh') ?> <?= e(__('services.renew')) ?></button>
  </form>
  <?php else: ?><p class="text-muted small"><?= e(__('services.renew_unavailable')) ?></p><?php endif; ?>
  <form method="post" action="<?= e(url('/services/auto-renew/' . $subId)) ?>" class="mt-2">
    <?= csrf_field() ?>
    <button class="btn btn-ghost btn-block" style="justify-content:space-between"><span><?= icon('refresh', 'ic-sm') ?> <?= e(__('services.auto_renew')) ?></span><span class="badge <?= $autoRenew ? 'badge-success' : 'badge-muted' ?>"><?= e($autoRenew ? __('common.on') : __('common.off')) ?></span></button>
  </form>
  <p class="tiny text-muted mb-0"><?= e(__('services.auto_renew_hint')) ?></p>
</div>
