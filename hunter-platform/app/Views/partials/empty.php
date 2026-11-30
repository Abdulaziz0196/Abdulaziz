<?php /** Vars: $icon, $title, $text, $action (optional html) */ ?>
<div class="empty">
  <div class="icon-box"><?= icon($icon ?? 'info', 'ic-lg') ?></div>
  <h3><?= e($title ?? __('common.empty_title')) ?></h3>
  <?php if (!empty($text)): ?><p><?= e($text) ?></p><?php endif; ?>
  <?= $action ?? '' ?>
</div>
