<section class="section"><h1><?= e(t('page.privacy')) ?></h1><div class="card"><p class="muted small"><?= e(t('legal.draft')) ?></p>
<?php foreach (range(1, 5) as $i): ?><h3><?= e(t('privacy.h' . $i)) ?></h3><p><?= e(t('privacy.p' . $i)) ?></p><?php endforeach; ?></div></section>
