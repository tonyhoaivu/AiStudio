<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

header('Content-Type: application/json; charset=utf-8');
$user = require_api_auth();

$input = json_decode(file_get_contents('php://input') ?: '{}', true);
if (!is_array($input) || !verify_csrf($input['csrf_token'] ?? null)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'CSRF token không hợp lệ.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$projectId = (int)($input['project_id'] ?? 0);
$pdo = get_db();

$stmt = $pdo->prepare('SELECT id, output_mp4_path FROM video_projects WHERE id = ? AND user_id = ? LIMIT 1');
$stmt->execute([$projectId, (int)$user['id']]);
$row = $stmt->fetch();

if (!$row) {
    http_response_code(404);
    echo json_encode(['ok' => false, 'error' => 'Không tìm thấy dự án hoặc bạn không có quyền xóa.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!empty($row['output_mp4_path'])) {
    $uploadRoot = realpath(get_app_config()['upload_dir']);
    $target = realpath(dirname(__DIR__) . DIRECTORY_SEPARATOR . ltrim((string)$row['output_mp4_path'], '/\\'));
    if ($uploadRoot && $target && str_starts_with($target, $uploadRoot . DIRECTORY_SEPARATOR) && is_file($target)) {
        @unlink($target);
    }
}

$del = $pdo->prepare('DELETE FROM video_projects WHERE id = ? AND user_id = ?');
$del->execute([$projectId, (int)$user['id']]);

echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
