#!/bin/bash
# GegoVPN — bot qayerga ulanganini ko'rsatadi (token ko'rsatilmaydi). Germaniya serverida:
#   curl -sL https://raw.githubusercontent.com/abdulaziz0196/abdulaziz/claude/gegovpn-admin/gegovpn-php/server/whoami.sh | bash
cd /var/www/gegovpn || exit 1
php <<'PHP'
<?php
require 'inc/app.php';
$m = tg('getMe'); $w = tg('getWebhookInfo'); $b = tg('getChatMenuButton');
echo "Bot:            @", $m['result']['username'] ?? '?', "\n";
echo "Webhook:        ", $w['result']['url'] ?? '?', "\n";
echo "Oxirgi xato:    ", $w['result']['last_error_message'] ?? "yo'q", "\n";
echo "Kutayotgan:     ", $w['result']['pending_update_count'] ?? '?', "\n";
echo "Menyu tugmasi:  ", $b['result']['web_app']['url'] ?? ($b['result']['type'] ?? '?'), "\n";
echo "public_url:     ", public_url(), "\n";
echo "webhook_url:    ", (string)cfg('webhook_url'), "\n";
echo "Mijozlar:       ", core()->stats()['users'] ?? '?', "\n";
PHP
