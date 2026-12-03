<?php
// ============================================================
//  GegoVPN sozlamalari — faqat shu faylni to'ldiring.
//  (Bu fayl brauzerdan ochilmaydi: inc/.htaccess himoya qiladi)
// ============================================================
return [
    // @BotFather bergan token
    'bot_token'    => 'BU_YERGA_BOT_TOKEN',
    'bot_username' => 'gegovpnapp',
    // Adminlarning Telegram ID raqamlari (@userinfobot dan bilib olasiz)
    'admin_ids'    => [123456789],
    // Sayt manzili (https bilan, oxirida / siz). Masalan: https://bot.gegovpn.uz
    'public_url'   => 'https://bot.sizningdomen.uz',

    // To'lov kartalari
    'humo_card'    => '9860 0000 0000 0000',
    'humo_owner'   => 'ISM FAMILIYA',
    'uz_card'      => '8600 0000 0000 0000',
    'ru_card'      => '2200 0000 0000 0000',
    'ru_owner'     => 'ИМЯ Ф.',
    'support'      => '@gegosupport',   // yordam uchun Telegram username
    'default_rate' => 150,              // 1 ₽ = ? so'm (admin paneldan o'zgartiriladi)
    'countries'    => ['🇩🇪 Germaniya', '🇫🇮 Finlandiya', '🇳🇱 Niderlandiya', '🇹🇷 Turkiya', '🇰🇿 Qozog\'iston', '🇺🇸 AQSH'],
    // Ilovani (APK) yuklab olish sahifasi
    'site_url'     => 'https://abdulaziz0196.github.io/Abdulaziz/gegovpn/',

    // VPN serveri (Marzban). Hali bo'lmasa bo'sh qoldiring.
    'marzban_url'  => '',
    'marzban_user' => '',
    'marzban_pass' => '',
    'marzban_inbounds' => [],            // masalan ['VLESS TCP REALITY']
    'marzban_flow' => 'xtls-rprx-vision',

    // Humo avtomatik to'lov webhook siri (humo.php ga x-secret sarlavhasida)
    'webhook_secret' => '',
    // Baza fayli: bo'sh qoldiring — data/ ichida taxmin qilib bo'lmaydigan nom bilan yaratiladi
    'db_path'      => '',
];
