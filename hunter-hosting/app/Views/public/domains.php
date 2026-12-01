<section class="section">
  <h1><?= e(t('nav.domains')) ?></h1>
  <p class="lead"><?= e(t('domain.lead')) ?></p>
  <form id="domain-search" class="search" action="<?= e(url('/domains')) ?>" method="get"
        data-available="<?= e(t('domain.available')) ?>" data-taken="<?= e(t('domain.taken')) ?>" data-unknown="<?= e(t('domain.unknown')) ?>"
        data-year="<?= e(t('domain.year')) ?>" data-currency="<?= e(t('currency')) ?>" data-register="<?= e(t('domain.register')) ?>">
    <input type="search" name="q" value="<?= e($q) ?>" placeholder="<?= e(t('home.domain_ph')) ?>" required maxlength="253" aria-label="<?= e(t('nav.domains')) ?>">
    <button class="btn"><?= icon('search', 20) ?><span><?= e(t('domain.search')) ?></span></button>
  </form>
  <div id="domain-result" class="mt" aria-live="polite">
  <?php if ($result): ?>
    <?php if (isset($result['error'])): ?>
      <div class="avail bad"><?= e($result['message']) ?></div>
    <?php else: $cls = $result['status'] === 'available' ? 'ok' : ($result['status'] === 'taken' ? 'bad' : 'unk'); ?>
      <div class="avail <?= $cls ?>"><div><b><?= e($result['domain']) ?></b>
        <div class="small"><?= e(t('domain.' . ($result['status'] === 'available' ? 'available' : ($result['status'] === 'taken' ? 'taken' : 'unknown')))) ?></div></div></div>
      <?php if ($result['status'] !== 'taken'): ?>
        <div class="grid g3 mt"><?php foreach ($result['prices'] as $y => $price): ?>
          <a class="card center" style="text-decoration:none;color:inherit" href="<?= e(url('/order/domain?domain=' . rawurlencode($result['domain']) . '&years=' . $y)) ?>">
            <b><?= $y ?> <?= e(t('domain.year')) ?></b><div style="font-size:1.3rem;font-weight:800"><?= e(money($price)) ?> <small class="muted"><?= e(t('currency')) ?></small></div>
            <span class="btn btn-sm mt"><?= e(t('domain.register')) ?></span></a>
        <?php endforeach; ?></div>
      <?php endif; ?>
    <?php endif; ?>
  <?php endif; ?>
  </div>
  <?php if ($tlds): ?>
  <h2 class="mt2"><?= e(t('domain.prices')) ?></h2>
  <div class="table-wrap"><table>
    <thead><tr><th>TLD</th><th>1 <?= e(t('domain.year')) ?></th><th>2 <?= e(t('domain.year')) ?></th><th>3 <?= e(t('domain.year')) ?></th><th><?= e(t('domain.renew')) ?></th></tr></thead>
    <tbody><?php foreach ($tlds as $d): ?>
      <tr><td><b>.<?= e($d['tld']) ?></b></td><td><?= e(money($d['price_1y'])) ?></td><td><?= e(money($d['price_2y'])) ?></td><td><?= e(money($d['price_3y'])) ?></td><td><?= e(money($d['renew_price'])) ?></td></tr>
    <?php endforeach; ?></tbody></table></div>
  <p class="muted small mt"><?= e(t('domain.note')) ?></p>
  <?php endif; ?>
</section>
