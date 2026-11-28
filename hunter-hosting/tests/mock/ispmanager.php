<?php
// Tiny fake ISPmanager API used by tests/run.php (never deployed). Answers every call with success,
// and returns an error for func=user.edit when name starts with "fail".
header('Content-Type: application/json');
$func = $_POST['func'] ?? ($_GET['func'] ?? '');
if ($func === 'user.edit' && str_starts_with((string) ($_POST['name'] ?? ''), 'fail')) {
    echo json_encode(['doc' => ['error' => ['msg' => ['$' => 'mock failure']]]]);
    exit;
}
if (($_POST['authinfo'] ?? '') !== 'root:secret123') {
    echo json_encode(['doc' => ['error' => ['msg' => ['$' => 'bad auth']]]]);
    exit;
}
file_put_contents(sys_get_temp_dir() . '/ispmock.log', $func . ' ' . json_encode($_POST) . "\n", FILE_APPEND);
echo json_encode(['doc' => ['ok' => ['$' => 'ok']]]);
