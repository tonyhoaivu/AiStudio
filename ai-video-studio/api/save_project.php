<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/includes/auth.php';

header('Content-Type: application/json; charset=utf-8');
$user = require_api_auth();

$input = json_decode(file_get_contents('php://input') ?: '{}', true);
if (!is_array($input) || !verify_csrf($input['csrf_token'] ?? null)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Yêu cầu không hợp lệ hoặc thiếu CSRF token.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$projectId = (int)($input['id'] ?? 0);
$title = trim((string)($input['title'] ?? 'Dự án mới'));
$mode = ($input['mode'] ?? '') === 'text_template' ? 'text_template' : 'image_slideshow';
$aspectRatio = in_array($input['aspect_ratio'] ?? '', ['16:9', '9:16', '1:1'], true) ? $input['aspect_ratio'] : '16:9';
$duration = max(3, min(60, (int)($input['duration_seconds'] ?? 10)));
$theme = trim((string)($input['template_theme'] ?? 'cobalt_night'));
$colorFilter = in_array($input['color_filter'] ?? '', ['none', 'warm_cinema', 'high_contrast', 'cool_tone'], true)
    ? $input['color_filter']
    : 'none';
$headline = trim((string)($input['headline_text'] ?? ''));
$bodyText = trim((string)($input['body_text'] ?? ''));
$motion = in_array($input['motion_style'] ?? '', ['none', 'fade', 'slide_up', 'pulse'], true) ? $input['motion_style'] : 'slide_up';
$timelineJson = json_encode($input['timeline'] ?? [], JSON_UNESCAPED_UNICODE);
$subtitlesSrt = (string)($input['subtitles_srt'] ?? '');
$audioPath = trim((string)($input['audio_path'] ?? ''));
$voicePath = trim((string)($input['voice_path'] ?? ''));

$pdo = get_db();

// Tuong thich ca DB cu (chua migrate cot moi) lan DB moi
$hasExtendedCols = true;
try {
    $pdo->query('SELECT color_filter, voice_path FROM video_projects LIMIT 0');
} catch (Throwable) {
    $hasExtendedCols = false;
}

if ($projectId > 0) {
    $check = $pdo->prepare('SELECT id FROM video_projects WHERE id = ? AND user_id = ? LIMIT 1');
    $check->execute([$projectId, (int)$user['id']]);
    if (!$check->fetch()) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Không tìm thấy dự án hoặc bạn không có quyền chỉnh sửa.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($hasExtendedCols) {
        $upd = $pdo->prepare(
            'UPDATE video_projects
             SET title = ?, mode = ?, aspect_ratio = ?, duration_seconds = ?, template_theme = ?, color_filter = ?, headline_text = ?, body_text = ?, motion_style = ?, timeline_json = ?, subtitles_srt = ?, audio_path = ?, voice_path = ?, is_demo = 0
             WHERE id = ? AND user_id = ?'
        );
        $upd->execute([$title, $mode, $aspectRatio, $duration, $theme, $colorFilter, $headline, $bodyText, $motion, $timelineJson, $subtitlesSrt, $audioPath, $voicePath, $projectId, (int)$user['id']]);
    } else {
        $upd = $pdo->prepare(
            'UPDATE video_projects
             SET title = ?, mode = ?, aspect_ratio = ?, duration_seconds = ?, template_theme = ?, headline_text = ?, body_text = ?, motion_style = ?, timeline_json = ?, subtitles_srt = ?, audio_path = ?, is_demo = 0
             WHERE id = ? AND user_id = ?'
        );
        $upd->execute([$title, $mode, $aspectRatio, $duration, $theme, $headline, $bodyText, $motion, $timelineJson, $subtitlesSrt, $audioPath, $projectId, (int)$user['id']]);
    }
    echo json_encode(['ok' => true, 'project_id' => $projectId], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($hasExtendedCols) {
    $ins = $pdo->prepare(
        'INSERT INTO video_projects
        (user_id, title, mode, aspect_ratio, duration_seconds, template_theme, color_filter, headline_text, body_text, motion_style, timeline_json, subtitles_srt, audio_path, voice_path, render_engine, status, is_demo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, "demo_only", "draft", 0)'
    );
    $ins->execute([(int)$user['id'], $title, $mode, $aspectRatio, $duration, $theme, $colorFilter, $headline, $bodyText, $motion, $timelineJson, $subtitlesSrt, $audioPath, $voicePath]);
} else {
    $ins = $pdo->prepare(
        'INSERT INTO video_projects
        (user_id, title, mode, aspect_ratio, duration_seconds, template_theme, headline_text, body_text, motion_style, timeline_json, subtitles_srt, audio_path, render_engine, status, is_demo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, "demo_only", "draft", 0)'
    );
    $ins->execute([(int)$user['id'], $title, $mode, $aspectRatio, $duration, $theme, $headline, $bodyText, $motion, $timelineJson, $subtitlesSrt, $audioPath]);
}

echo json_encode(['ok' => true, 'project_id' => (int)$pdo->lastInsertId()], JSON_UNESCAPED_UNICODE);
