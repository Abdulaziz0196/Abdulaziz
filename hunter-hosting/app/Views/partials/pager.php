<?php if (($pages ?? 1) > 1):
  $qs = $_GET; unset($qs['page']); $base = '?' . ($qs ? http_build_query($qs) . '&' : '');
  $from = max(1, $page - 2); $to = min($pages, $page + 2); ?>
<nav class="pager" aria-label="Pages">
  <?php if ($page > 1): ?><a href="<?= e($base . 'page=' . ($page - 1)) ?>">‹</a><?php endif; ?>
  <?php for ($i = $from; $i <= $to; $i++): ?><?= $i === $page ? '<span class="cur">' . $i . '</span>' : '<a href="' . e($base . 'page=' . $i) . '">' . $i . '</a>' ?><?php endfor; ?>
  <?php if ($page < $pages): ?><a href="<?= e($base . 'page=' . ($page + 1)) ?>">›</a><?php endif; ?>
</nav><?php endif; ?>
