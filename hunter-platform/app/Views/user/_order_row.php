<a href="<?= e(url('/orders/' . $o['id'])) ?>" class="list-item" style="color:inherit">
  <span class="icon-box sm <?= e($o['platform']) ?>"><?= platform_icon($o['platform']) ?></span>
  <div class="grow"><div class="title truncate"><?= e(tr($o['service_name'])) ?></div><div class="sub truncate">#<?= (int) $o['id'] ?> · <?= number_format((int) $o['quantity']) ?> · <?= e(fmt_date($o['created_at'])) ?></div></div>
  <div class="text-right"><div class="bold small nowrap"><?= money($o['charge']) ?></div><?= status_badge($o['status']) ?></div>
</a>
