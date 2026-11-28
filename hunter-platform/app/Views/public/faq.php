<?php $pageTitle = __('nav.faq'); ?>
<section class="section" style="padding-top:32px"><div class="container" style="max-width:820px">
  <div class="section-head"><div class="eyebrow"><?= icon('help', 'ic-sm') ?> FAQ</div><h1><?= e(__('faq.title')) ?></h1></div>
  <?php for ($i = 1; $i <= 10; $i++): ?>
    <details class="faq-item"<?= $i === 1 ? ' open' : '' ?>><summary><?= e(__('faq.q' . $i)) ?> <?= icon('chevron-down') ?></summary><div class="body"><?= e(__('faq.a' . $i)) ?></div></details>
  <?php endfor; ?>
  <div class="card mt-3 text-center"><p class="mb-1"><?= e(__('faq.more')) ?></p><a class="btn btn-primary" href="<?= e(url('/contact')) ?>"><?= icon('message') ?> <?= e(__('nav.contact')) ?></a></div>
</div></section>
