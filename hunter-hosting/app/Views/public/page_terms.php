<section class="section"><h1><?= e(t('page.terms')) ?></h1><div class="card"><p class="muted small"><?= e(t('legal.draft')) ?></p>
<?php foreach (range(1, 6) as $i): ?><h3><?= e(t('terms.h' . $i)) ?></h3><p><?= e(t('terms.p' . $i)) ?></p><?php endforeach; ?></div></section>
