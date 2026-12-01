<div class="page-head"><h1><?= e(t($res['title'])) ?></h1><?php if (\Hunter\Core\Auth::isFullAdmin()): ?><a class="btn btn-sm" href="<?= e(url('/admin/' . $res['name'] . '/new')) ?>"><?= icon('plus', 16) ?> <?= e(t('common.add')) ?></a><?php endif; ?></div>
<div class="table-wrap"><table><thead><tr><?php foreach ($res['list'] as $c): ?><th><?= e(t('f.' . $c)) ?></th><?php endforeach; ?><th></th></tr></thead><tbody>
<?php foreach ($rows as $row): ?><tr>
  <?php foreach ($res['list'] as $c): $def = $res['fields'][$c] ?? ['type' => 'text']; $v = $row[$c] ?? ''; ?>
    <td><?php if (($def['type'] ?? '') === 'bool' || $c === 'is_active'): ?><?= $v ? '<span class="badge badge-ok">' . e(t('common.on')) . '</span>' : '<span class="badge badge-mute">' . e(t('common.off')) . '</span>' ?>
    <?php elseif (($def['type'] ?? '') === 'decimal' || in_array($c, ['price_month', 'value'], true)): ?><?= e(money($v)) ?>
    <?php elseif (($def['type'] ?? '') === 'select' && isset($def['options'][$v])): ?><?= e(str_contains($def['options'][$v], '.') ? t($def['options'][$v]) : $def['options'][$v]) ?>
    <?php else: ?><?= $c === 'name' || $c === 'tld' || $c === 'code' ? '<b>' . e($v) . '</b>' : e($v) ?><?php endif; ?></td>
  <?php endforeach; ?>
  <td class="right"><a class="btn btn-sm btn-ghost" href="<?= e(url('/admin/' . $res['name'] . '/' . $row['id'] . '/edit')) ?>"><?= e(t('common.edit')) ?></a></td></tr>
<?php endforeach; ?>
<?php if (!$rows): ?><tr><td colspan="<?= count($res['list']) + 1 ?>" class="muted center"><?= e(t('common.empty')) ?></td></tr><?php endif; ?>
</tbody></table></div>
<?= \Hunter\Core\View::partial('partials/pager', ['page' => $page, 'pages' => $pages]) ?>
