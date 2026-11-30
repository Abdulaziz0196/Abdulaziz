<?php $cur = \Hunter\Core\I18n::lang(); ?>
<div class="lang" aria-label="Language">
<?php foreach (['uz' => 'UZ', 'ru' => 'RU', 'en' => 'EN'] as $code => $label): ?>
  <a href="<?= e(url('lang/' . $code)) ?>" class="<?= $cur === $code ? 'on' : '' ?>" hreflang="<?= $code ?>"><?= $label ?></a>
<?php endforeach; ?>
</div>
