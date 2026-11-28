<section class="hero">
  <div>
    <h1><?= e(t('home.title1')) ?><br><span class="grad-text"><?= e(t('home.title2')) ?></span></h1>
    <p class="sub"><?= e(t('home.sub')) ?></p>
    <ul>
      <li><?= icon('check', 18) ?><?= e(t('home.pt1')) ?></li>
      <li><?= icon('check', 18) ?><?= e(t('home.pt2')) ?></li>
      <li><?= icon('check', 18) ?><?= e(t('home.pt3')) ?></li>
    </ul>
    <form class="search" action="<?= e(url('/domains')) ?>" method="get">
      <input type="search" name="q" placeholder="<?= e(t('home.domain_ph')) ?>" aria-label="<?= e(t('nav.domains')) ?>" required maxlength="253">
      <button class="btn" aria-label="<?= e(t('domain.search')) ?>"><?= icon('search', 20) ?></button>
    </form>
    <div class="tagline mt2">
      <span><?= icon('bolt', 18) ?><?= e(t('tag.fast')) ?></span><span><?= icon('shield', 18) ?><?= e(t('tag.secure')) ?></span>
      <span><?= icon('headset', 18) ?><?= e(t('tag.support')) ?></span><span><?= icon('globe', 18) ?><?= e(t('tag.global')) ?></span>
    </div>
  </div>
  <div class="hero-art" aria-hidden="true">
    <svg viewBox="0 0 420 340" width="100%"><defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#c084fc"/></linearGradient></defs>
      <g fill="none" stroke="url(#hg)" stroke-width="2"><rect x="120" y="50" width="180" height="250" rx="16" fill="#120a2e"/><rect x="140" y="75" width="140" height="42" rx="8"/><rect x="140" y="130" width="140" height="42" rx="8"/><rect x="140" y="185" width="140" height="42" rx="8"/><rect x="140" y="240" width="140" height="42" rx="8"/></g>
      <g fill="#a855f7"><circle cx="158" cy="96" r="5"/><circle cx="158" cy="151" r="5"/><circle cx="158" cy="206" r="5"/><circle cx="158" cy="261" r="5"/></g>
      <g fill="#c4a1ff" opacity=".8"><rect x="180" y="92" width="70" height="6" rx="3"/><rect x="180" y="147" width="50" height="6" rx="3"/><rect x="180" y="202" width="80" height="6" rx="3"/><rect x="180" y="257" width="60" height="6" rx="3"/></g>
      <path d="M60 210a40 40 0 0 1 8-79 56 56 0 0 1 108-12 44 44 0 0 1 40 91z" transform="translate(190 -80) scale(.8)" fill="url(#hg)" opacity=".95"/></svg>
  </div>
</section>

<section class="section">
  <h2><?= e(t('home.services')) ?></h2>
  <div class="grid g6">
    <?php foreach ([['/hosting', 'cloud', 'nav.hosting'], ['/vps', 'cpu', 'nav.vps'], ['/domains', 'globe', 'nav.domains'], ['/dedicated', 'server', 'nav.dedicated'], ['/ssl', 'lock', 'nav.ssl'], ['/email', 'mail', 'nav.email']] as [$h, $i, $k]): ?>
      <a class="svc-tile" href="<?= e(url($h)) ?>"><?= icon($i, 30) ?><?= e(t($k)) ?></a>
    <?php endforeach; ?>
  </div>
</section>

<?php if ($plans): ?>
<section class="section">
  <h2><?= e(t('home.plans')) ?></h2>
  <p class="lead"><?= e(t('home.plans_sub')) ?></p>
  <div class="grid g3"><?php foreach ($plans as $plan) { echo \Hunter\Core\View::partial('partials/plan_card', ['plan' => $plan]); } ?></div>
  <p class="center mt"><a class="btn btn-ghost" href="<?= e(url('/hosting')) ?>"><?= e(t('home.all_plans')) ?></a></p>
</section>
<?php endif; ?>

<section class="section">
  <h2><?= e(t('home.why')) ?></h2>
  <div class="grid g4">
    <?php foreach ([['bolt', 'why1'], ['shield', 'why2'], ['headset', 'why3'], ['globe', 'why4']] as [$i, $k]): ?>
      <div class="card"><div class="stat-ic"><?= icon($i, 22) ?></div><h3><?= e(t('home.' . $k . '_t')) ?></h3><p class="muted small"><?= e(t('home.' . $k . '_d')) ?></p></div>
    <?php endforeach; ?>
  </div>
</section>

<section class="section">
  <h2><?= e(t('home.how')) ?></h2>
  <div class="steps">
    <?php foreach (range(1, 8) as $n): ?><div class="step"><span class="n"><?= $n ?></span><span><?= e(t('step.' . $n)) ?></span></div><?php endforeach; ?>
  </div>
</section>

<section class="section"><div class="cta">
  <h2><?= e(t('home.cta')) ?></h2>
  <p><?= e(t('home.cta_sub')) ?></p>
  <a class="btn" href="<?= e(url('/hosting')) ?>"><?= e(t('home.cta_btn')) ?></a>
</div></section>
