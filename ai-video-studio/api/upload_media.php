<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

header('Content-Type: application/json; charset=utf-8');
$user = require_api_auth();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Phương thức không hợp lệ.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!verify_csrf($_POST['csrf_token'] ?? null)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'CSRF token không hợp lệ.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$requestedType = (string)($_POST['asset_type'] ?? 'image');
$assetType = in_array($requestedType, ['image', 'video', 'audio', 'voice'], true) ? $requestedType : 'image';

if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Vui lòng chọn tệp hợp lệ để tải lên.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$cfg = get_app_config();
$file = $_FILES['file'];
$limitBytes = $assetType === 'video' ? (40 * 1024 * 1024) : (15 * 1024 * 1024);
if ($file['size'] > $limitBytes) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Dung lượng tệp vượt quá giới hạn cho phép.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = strtolower((string)$finfo->file($file['tmp_name']));

$allowedImages = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
];
$allowedVideos = [
    'video/mp4' => 'mp4',
    'video/webm' => 'webm',
    'video/quicktime' => 'mov',
];
$allowedAudio = [
    'audio/mpeg' => 'mp3',
    'audio/mp3' => 'mp3',
    'audio/wav' => 'wav',
    'audio/x-wav' => 'wav',
    'audio/ogg' => 'ogg',
    'audio/mp4' => 'm4a',
    'audio/x-m4a' => 'm4a',
];

$map = match ($assetType) {
    'video' => $allowedVideos,
    'audio', 'voice' => $allowedAudio,
    default => $allowedImages,
};

if (!isset($map[$mime])) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Định dạng tệp không được hỗ trợ (' . $mime . ').'], JSON_UNESCAPED_UNICODE);
    exit;
}

$subDir = match ($assetType) {
    'video' => 'videos',
    'audio', 'voice' => 'audio',
    default => 'images',
};
$targetDir = $cfg['upload_dir'] . DIRECTORY_SEPARATOR . $subDir;
if (!is_dir($targetDir)) {
    mkdir($targetDir, 0755, true);
}

$safeName = $subDir . '_' . bin2hex(random_bytes(8)) . '.' . $map[$mime];
$destPath = $targetDir . DIRECTORY_SEPARATOR . $safeName;
if (!move_uploaded_file($file['tmp_name'], $destPath)) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Không thể lưu tệp vào máy chủ.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$relPath = 'uploads/' . $subDir . '/' . $safeName;
$pdo = get_db();
$stmt = $pdo->prepare('INSERT INTO media_assets (user_id, asset_type, original_name, file_path, mime_type, file_size) VALUES (?, ?, ?, ?, ?, ?)');
$stmt->execute([
    (int)$user['id'],
    $assetType,
    basename((string)$file['name']),
    $relPath,
    $mime,
    (int)$file['size'],
]);

echo json_encode([
    'ok' => true,
    'asset' => [
        'id' => (int)$pdo->lastInsertId(),
        'asset_type' => $assetType,
        'original_name' => basename((string)$file['name']),
        'file_path' => $relPath,
    ],
], JSON_UNESCAPED_UNICODE);
