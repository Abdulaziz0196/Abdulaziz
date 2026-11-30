<?php
// Mock SMM "API v2" provider for tests: php -S 127.0.0.1:8081 tests/mock_provider.php
header('Content-Type: application/json');
$k = $_POST['key'] ?? '';
if ($k !== 'test-key') { echo json_encode(['error' => 'Incorrect API key']); exit; }
$state = __DIR__ . '/../storage/cache/mock_provider.json';
$db = is_file($state) ? json_decode(file_get_contents($state), true) : ['next' => 1000, 'orders' => []];
switch ($_POST['action'] ?? '') {
    case 'balance': echo json_encode(['balance' => '123.45', 'currency' => 'USD']); break;
    case 'services': echo json_encode([['service' => 1, 'name' => 'Mock IG Followers', 'category' => 'Instagram', 'rate' => '0.90', 'min' => '10', 'max' => '5000', 'refill' => true, 'cancel' => false], ['service' => 2, 'name' => 'Mock TikTok Views', 'category' => 'TikTok', 'rate' => '0.01', 'min' => '100', 'max' => '100000', 'refill' => false, 'cancel' => true]]); break;
    case 'add':
        if ((int) $_POST['quantity'] === 777) { echo json_encode(['error' => 'Not enough funds on balance']); break; }
        if ((int) $_POST['quantity'] === 888) { http_response_code(502); echo 'Bad gateway'; break; }
        $id = $db['next']++; $db['orders'][$id] = ['status' => 'In progress', 'remains' => $_POST['quantity'], 'start_count' => '50', 'charge' => '0.5'];
        echo json_encode(['order' => $id]); break;
    case 'status':
        $out = [];
        foreach (explode(',', $_POST['orders'] ?? '') as $id) {
            $o = $db['orders'][$id] ?? null;
            if (!$o) { $out[$id] = ['error' => 'Incorrect order ID']; continue; }
            // Advance: first even ids complete, odd ids partial
            $o = ((int) $id % 2 === 0) ? ['status' => 'Completed', 'remains' => '0', 'start_count' => '50', 'charge' => '0.5'] : ['status' => 'Partial', 'remains' => '50', 'start_count' => '50', 'charge' => '0.25'];
            $out[$id] = $o;
        }
        echo json_encode($out); break;
    default: echo json_encode(['error' => 'Incorrect request']);
}
file_put_contents($state, json_encode($db));
