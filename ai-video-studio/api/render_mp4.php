<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';
require_once dirname(__DIR__) . '/includes/ffmpeg_helper.php';

header('Content-Type: application/json; charset=utf-8');
$user = require_api_auth();

$input = json_decode(file_get_contents('php://input') ?: '{}', true);
if (!is_array($input) || !verify_csrf($input['csrf_token'] ?? null)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Thiếu CSRF token hợp lệ.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$projectId = (int)($input['project_id'] ?? 0);
$pdo = get_db();

$stmt = $pdo->prepare('SELECT * FROM video_projects WHERE id = ? AND user_id = ? LIMIT 1');
$stmt->execute([$projectId, (int)$user['id']]);
$project = $stmt->fetch();

if (!$project) {
    http_response_code(404);
    echo json_encode(['ok' => false, 'error' => 'Vui lòng lưu dự án trước khi xuất MP4.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$timeline = json_decode((string)$project['timeline_json'], true) ?: [];
$imagePaths = is_array($timeline['images'] ?? null) ? $timeline['images'] : [];
$clips = is_array($timeline['clips'] ?? null) ? $timeline['clips'] : [];

$result = render_project_with_ffmpeg([
    'mode' => $project['mode'],
    'aspect_ratio' => $project['aspect_ratio'],
    'duration_seconds' => (int)$project['duration_seconds'],
    'template_theme' => $project['template_theme'],
    'color_filter' => $project['color_filter'] ?? ($timeline['color_filter'] ?? 'none'),
    'headline_text' => $project['headline_text'],
    'motion_style' => $project['motion_style'],
    'subtitles_srt' => $project['subtitles_srt'],
    'subtitle_font_size' => (int)($timeline['subtitle_font_size'] ?? 44),
    'subtitle_pos_percent' => (int)($timeline['subtitle_pos_percent'] ?? 80),
    'audio_path' => $project['audio_path'],
    'music_volume' => (float)($timeline['music_volume'] ?? 0.5),
    'voice_path' => $project['voice_path'] ?? ($timeline['voice_path'] ?? ''),
    'voice_volume' => (float)($timeline['voice_volume'] ?? 0.95),
    'image_paths' => $imagePaths,
    'clips' => $clips,
]);

if (!$result['ok']) {
    $updFail = $pdo->prepare('UPDATE video_projects SET status = "failed" WHERE id = ? AND user_id = ?');
    $updFail->execute([$projectId, (int)$user['id']]);
    http_response_code($result['ffmpeg_available'] ? 500 : 422);
    echo json_encode($result, JSON_UNESCAPED_UNICODE);
    exit;
}

$updOk = $pdo->prepare('UPDATE video_projects SET output_mp4_path = ?, render_engine = "ffmpeg_mp4", status = "rendered" WHERE id = ? AND user_id = ?');
$updOk->execute([$result['output_rel_path'], $projectId, (int)$user['id']]);

echo json_encode([
    'ok' => true,
    'project_id' => $projectId,
    'download_url' => 'api/download.php?project_id=' . $projectId,
    'output_rel_path' => $result['output_rel_path'],
    'file_size' => $result['file_size'],
], JSON_UNESCAPED_UNICODE);
