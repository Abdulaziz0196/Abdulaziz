<?php /** Crown brand mark. Vars: $crownId (unique gradient id), $crownClass */ $cid = $crownId ?? 'cg' . random_int(100, 999999); ?>
<svg class="<?= e($crownClass ?? 'crown') ?>" viewBox="0 0 64 52" aria-hidden="true">
  <defs><linearGradient id="<?= $cid ?>" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c084fc"/><stop offset=".55" stop-color="#9333ea"/><stop offset="1" stop-color="#6d28d9"/></linearGradient></defs>
  <path d="M6 44 2 14l15 12L32 4l15 22 15-12-4 30z" fill="url(#<?= $cid ?>)"/>
  <rect x="6" y="44" width="52" height="7" rx="3" fill="url(#<?= $cid ?>)"/>
  <circle cx="2.8" cy="12" r="3.6" fill="#c084fc"/><circle cx="32" cy="4" r="4" fill="#d8b4fe"/><circle cx="61.2" cy="12" r="3.6" fill="#c084fc"/>
  <path d="M32 22l4 8-4 6-4-6z" fill="#f5f3ff" opacity=".85"/>
</svg>
