<?php /** Vars: $href, $logoSub (subtitle under the name) */ ?>
<a href="<?= e($href ?? url('/')) ?>" class="logo" aria-label="<?= e(site_name()) ?>">
  <?php $crownClass = 'crown'; include APP_PATH . '/Views/partials/crown.php'; ?>
  <span class="logo-text"><b><?= e(site_name()) ?></b><?php if (!empty($logoSub)): ?><small><?= e($logoSub) ?></small><?php endif; ?></span>
</a>
