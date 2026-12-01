<section class="section">
  <h1><?= e(t('type.' . $type)) ?></h1>
  <p class="lead"><?= e(t('type.' . $type . '_sub')) ?></p>
  <?php if (!$plans): ?>
    <div class="card center"><p class="muted"><?= e(t('plan.none')) ?></p></div>
  <?php else: ?>
    <div class="grid g3"><?php foreach ($plans as $plan) { echo \Hunter\Core\View::partial('partials/plan_card', ['plan' => $plan]); } ?></div>
  <?php endif; ?>
  <?php if (in_array($type, ['hosting', 'vps'], true)): ?>
  <div class="card mt2"><ul class="ready" style="list-style:none">
    <li><?= icon('check', 18) ?> <?= e(t('plan.inc1')) ?></li><li><?= icon('check', 18) ?> <?= e(t('plan.inc2')) ?></li><li><?= icon('check', 18) ?> <?= e(t('plan.inc3')) ?></li>
  </ul></div>
  <?php endif; ?>
</section>
