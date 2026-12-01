<div class="lang-switch">
  <button type="button" data-dropdown="lang-menu" aria-haspopup="true" aria-expanded="false" aria-label="<?= e(__('common.language')) ?>"><?= icon('globe', 'ic-sm') ?> <?= e(locale()) ?></button>
  <div class="dropdown" id="lang-menu">
    <?php foreach (\App\Core\Lang::NAMES as $code => $name): ?>
      <a href="<?= e(url('/lang/' . $code)) ?>" class="<?= locale() === $code ? 'active' : '' ?>" hreflang="<?= e($code) ?>"><span class="badge badge-primary badge-plain"><?= e(strtoupper($code)) ?></span> <?= e($name) ?></a>
    <?php endforeach; ?>
  </div>
</div>
