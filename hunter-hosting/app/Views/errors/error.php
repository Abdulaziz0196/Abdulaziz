<div class="center" style="padding:60px 0">
  <div class="grad-text" style="font-size:5rem;font-weight:900"><?= (int) ($code ?? 500) ?></div>
  <h1><?= e($title ?? '') ?></h1>
  <p class="muted"><?= e(t('err.back_hint')) ?></p>
  <a class="btn" href="<?= e(url('/')) ?>"><?= e(t('nav.home')) ?></a>
</div>
