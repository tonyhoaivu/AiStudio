<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

$user = require_auth();
$projectId = isset($_GET['project_id']) ? (int)$_GET['project_id'] : 0;

$pdo = get_db();
$stmt = $pdo->prepare('SELECT title, output_mp4_path FROM video_projects WHERE id = ? AND user_id = ? LIMIT 1');
$stmt->execute([$projectId, (int)$user['id']]);
$project = $stmt->fetch();

if (!$project || empty($project['output_mp4_path'])) {
    http_response_code(404);
    exit('Không tìm thấy tệp video MP4.');
}

$uploadRoot = realpath(get_app_config()['upload_dir']);
$filePath = realpath(dirname(__DIR__) . DIRECTORY_SEPARATOR . ltrim((string)$project['output_mp4_path'], '/\\'));

if (!$uploadRoot || !$filePath || !str_starts_with($filePath, $uploadRoot . DIRECTORY_SEPARATOR) || !is_file($filePath)) {
    http_response_code(404);
    exit('Tệp video không tồn tại trên máy chủ.');
}

$downloadName = preg_replace('/[^a-zA-Z0-9_-]+/', '-', strtolower($project['title'])) ?: 'ai-video-studio';
header('Content-Type: video/mp4');
header('Content-Disposition: attachment; filename="' . $downloadName . '.mp4"');
header('Content-Length: ' . filesize($filePath));
readfile($filePath);
exit;
