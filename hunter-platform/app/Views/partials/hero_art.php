<?php /** Decorative hero illustration. $art: smm | hosting */ $art = $art ?? 'smm'; $u = 'ha' . random_int(1000, 99999); ?>
<div class="hero-art hero-art-<?= e($art) ?>" aria-hidden="true">
<?php if ($art === 'smm'): ?>
<svg viewBox="0 0 300 300">
  <defs>
    <radialGradient id="<?= $u ?>g" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="#9333ea" stop-opacity=".55"/><stop offset="1" stop-color="#9333ea" stop-opacity="0"/></radialGradient>
    <linearGradient id="<?= $u ?>p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1650"/><stop offset="1" stop-color="#0d0720"/></linearGradient>
    <linearGradient id="<?= $u ?>r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a855f7" stop-opacity="0"/><stop offset=".5" stop-color="#c084fc"/><stop offset="1" stop-color="#a855f7" stop-opacity="0"/></linearGradient>
    <linearGradient id="<?= $u ?>ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".3" stop-color="#fa7e1e"/><stop offset=".6" stop-color="#d62976"/><stop offset="1" stop-color="#4f5bd5"/></linearGradient>
    <linearGradient id="<?= $u ?>gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#d97706"/></linearGradient>
  </defs>
  <circle cx="150" cy="165" r="140" fill="url(#<?= $u ?>g)"/>
  <ellipse cx="150" cy="245" rx="120" ry="26" fill="none" stroke="url(#<?= $u ?>r)" stroke-width="3"/>
  <ellipse cx="150" cy="245" rx="92" ry="18" fill="none" stroke="#a855f7" stroke-opacity=".35" stroke-width="2"/>
  <g transform="rotate(-10 150 150)">
    <rect x="95" y="62" width="110" height="182" rx="22" fill="url(#<?= $u ?>p)" stroke="#a855f7" stroke-width="2.5"/>
    <rect x="132" y="70" width="36" height="7" rx="3.5" fill="#0a0614"/>
  </g>
  <g class="float-a"><path d="M118 58 112 24l20 15 18-26 18 26 20-15-6 34z" fill="url(#<?= $u ?>gold)"/><rect x="118" y="56" width="64" height="9" rx="4" fill="url(#<?= $u ?>gold)"/><circle cx="150" cy="13" r="5" fill="#fef3c7"/></g>
  <g class="float-b"><rect x="58" y="92" width="76" height="76" rx="20" fill="url(#<?= $u ?>ig)"/><rect x="76" y="110" width="40" height="40" rx="12" fill="none" stroke="#fff" stroke-width="5"/><circle cx="96" cy="130" r="9" fill="none" stroke="#fff" stroke-width="5"/><circle cx="108" cy="117" r="3" fill="#fff"/></g>
  <g class="float-a"><rect x="168" y="98" width="72" height="72" rx="20" fill="#0b0b10" stroke="#3b3b46" stroke-width="2"/><path d="M210 114v28a10 10 0 1 1-8-10" fill="none" stroke="#25f4ee" stroke-width="6" stroke-linecap="round" transform="translate(-2 2)"/><path d="M210 114v28a10 10 0 1 1-8-10M210 114c2 8 8 12 15 12" fill="none" stroke="#fe2c55" stroke-width="6" stroke-linecap="round" transform="translate(1 -1)"/><path d="M210 114v28a10 10 0 1 1-8-10M210 114c2 8 8 12 15 12" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g>
  <g class="float-c"><rect x="70" y="178" width="72" height="72" rx="20" fill="#229ed9"/><path d="M84 214l42-17-8 38-11-9-6 7-2-11z" fill="#fff"/><path d="M99 222l20-17" stroke="#229ed9" stroke-width="3"/></g>
  <g class="float-b"><rect x="168" y="182" width="70" height="56" rx="17" fill="#ff0033"/><path d="M196 198v24l20-12z" fill="#fff"/></g>
  <circle cx="250" cy="70" r="3" fill="#e9d5ff"/><circle cx="40" cy="70" r="2" fill="#e9d5ff"/><circle cx="262" cy="160" r="2" fill="#c084fc"/>
</svg>
<?php else: ?>
<svg viewBox="0 0 300 300">
  <defs>
    <radialGradient id="<?= $u ?>g" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="#7c3aed" stop-opacity=".6"/><stop offset="1" stop-color="#7c3aed" stop-opacity="0"/></radialGradient>
    <linearGradient id="<?= $u ?>t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#4c1d95"/></linearGradient>
    <linearGradient id="<?= $u ?>f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e1065"/><stop offset="1" stop-color="#170a35"/></linearGradient>
    <linearGradient id="<?= $u ?>c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#2563eb"/></linearGradient>
    <linearGradient id="<?= $u ?>gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#d97706"/></linearGradient>
  </defs>
  <circle cx="150" cy="175" r="135" fill="url(#<?= $u ?>g)"/>
  <ellipse cx="150" cy="262" rx="118" ry="24" fill="#2e1065" stroke="#a855f7" stroke-width="2"/>
  <ellipse cx="150" cy="255" rx="100" ry="18" fill="#1e0b45" stroke="#c084fc" stroke-opacity=".6"/>
  <?php foreach ([[0, 196], [1, 150], [2, 104]] as [$i, $y]): ?>
  <g class="<?= $i === 1 ? 'float-a' : '' ?>">
    <path d="M70 <?= $y ?> 150 <?= $y - 28 ?> 230 <?= $y ?> 150 <?= $y + 28 ?>z" fill="url(#<?= $u ?>t)"/>
    <path d="M70 <?= $y ?> 150 <?= $y + 28 ?> 150 <?= $y + 66 ?> 70 <?= $y + 38 ?>z" fill="url(#<?= $u ?>f)" stroke="#8b5cf6" stroke-opacity=".6"/>
    <path d="M230 <?= $y ?> 150 <?= $y + 28 ?> 150 <?= $y + 66 ?> 230 <?= $y + 38 ?>z" fill="#1d0c42" stroke="#8b5cf6" stroke-opacity=".6"/>
    <?php for ($k = 0; $k < 3; $k++): ?><path d="M82 <?= $y + 12 + $k * 9 ?> 140 <?= $y + 32 + $k * 9 ?>" stroke="#60a5fa" stroke-width="3" stroke-linecap="round" opacity=".9"/><?php endfor; ?>
    <circle cx="214" cy="<?= $y + 18 ?>" r="3" fill="#22d3ee"/><circle cx="204" cy="<?= $y + 23 ?>" r="3" fill="#a855f7"/>
  </g>
  <?php endforeach; ?>
  <g class="float-b"><path d="M196 92a22 22 0 0 1 42-9 18 18 0 0 1 22 18 16 16 0 0 1-12 28h-48a20 20 0 0 1-4-37z" fill="url(#<?= $u ?>c)"/></g>
  <g class="float-a"><path d="M126 56 121 30l15 11 14-20 14 20 15-11-5 26z" fill="url(#<?= $u ?>gold)"/><rect x="126" y="54" width="48" height="8" rx="4" fill="url(#<?= $u ?>gold)"/></g>
</svg>
<?php endif; ?>
</div>
