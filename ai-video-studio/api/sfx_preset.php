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

$input = json_decode(file_get_contents('php://input') ?: '{}', true);
if (!is_array($input) || !verify_csrf($input['csrf_token'] ?? null)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'CSRF token không hợp lệ.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$preset = (string)($input['preset'] ?? 'ambient_lofi');
$labelMap = [
    'ambient_lofi' => 'Nhạc nền Lo-fi êm dịu.wav',
    'upbeat_tech' => 'Nhạc nền Nhịp nhanh Tech.wav',
    'chime_sfx' => 'SFX Chuông nổi bật.wav',
    'whoosh_sfx' => 'SFX Chuyển cảnh Whoosh.wav',
];
$originalName = $labelMap[$preset] ?? $labelMap['ambient_lofi'];

$sampleRate = 22050;
$durationSec = ($preset === 'chime_sfx' || $preset === 'whoosh_sfx') ? 2.5 : 8.0;
$numSamples = (int)floor($sampleRate * $durationSec);
$pcmData = '';

for ($i = 0; $i < $numSamples; $i++) {
    $t = $i / $sampleRate;
    $sample = 0.0;
    if ($preset === 'chime_sfx') {
        $env = exp(-$t * 2.2);
        $sample = (sin(2 * M_PI * 587.33 * $t) + 0.6 * sin(2 * M_PI * 880 * $t)) * $env * 0.35;
    } elseif ($preset === 'whoosh_sfx') {
        $env = sin(M_PI * min(1.0, $t / 2.2));
        $freq = 160 + $t * 220;
        $sample = (sin(2 * M_PI * $freq * $t) * 0.25 + (mt_rand(-1000, 1000) / 1000.0) * 0.14) * $env;
    } elseif ($preset === 'upbeat_tech') {
        $beat = $t - floor($t * 2.0) / 2.0;
        $kick = exp(-$beat * 18.0) * sin(2 * M_PI * 95 * $beat) * 0.35;
        $arp = sin(2 * M_PI * (330 + (floor($t * 4.0) % 4) * 55) * $t) * 0.14;
        $sample = $kick + $arp;
    } else {
        $chordNotes = [261.63, 329.63, 392.0, 493.88];
        $sum = 0.0;
        foreach ($chordNotes as $freq) {
            $sum += sin(2 * M_PI * $freq * $t);
        }
        $env = 0.7 + 0.3 * sin(2 * M_PI * 0.25 * $t);
        $sample = ($sum / 4.0) * 0.22 * $env;
    }
    $val = (int)round(max(-1.0, min(1.0, $sample)) * 32767);
    $pcmData .= pack('v', $val & 0xFFFF);
}

$dataSize = strlen($pcmData);
$header = 'RIFF'
    . pack('V', 36 + $dataSize)
    . 'WAVEfmt '
    . pack('V', 16)
    . pack('v', 1)
    . pack('v', 1)
    . pack('V', $sampleRate)
    . pack('V', $sampleRate * 2)
    . pack('v', 2)
    . pack('v', 16)
    . 'data'
    . pack('V', $dataSize);

$cfg = get_app_config();
$audioDir = $cfg['upload_dir'] . DIRECTORY_SEPARATOR . 'audio';
if (!is_dir($audioDir)) {
    mkdir($audioDir, 0755, true);
}

$fileName = 'audio_' . bin2hex(random_bytes(8)) . '.wav';
file_put_contents($audioDir . DIRECTORY_SEPARATOR . $fileName, $header . $pcmData);

$relPath = 'uploads/audio/' . $fileName;
$pdo = get_db();
$stmt = $pdo->prepare('INSERT INTO media_assets (user_id, asset_type, original_name, file_path, mime_type, file_size) VALUES (?, "audio", ?, ?, "audio/wav", ?)');
$stmt->execute([(int)$user['id'], $originalName, $relPath, strlen($header . $pcmData)]);

echo json_encode([
    'ok' => true,
    'asset' => [
        'id' => (int)$pdo->lastInsertId(),
        'asset_type' => 'audio',
        'original_name' => $originalName,
        'file_path' => $relPath,
    ],
], JSON_UNESCAPED_UNICODE);
