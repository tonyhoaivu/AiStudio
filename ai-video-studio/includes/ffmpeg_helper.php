<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';

function detect_ffmpeg_binary(): ?string
{
    if (!function_exists('proc_open')) {
        return null;
    }

    $disabled = ini_get('disable_functions');
    if ($disabled) {
        $disabledList = array_map('trim', explode(',', strtolower($disabled)));
        if (in_array('proc_open', $disabledList, true)) {
            return null;
        }
    }

    $cfg = get_app_config();
    $candidates = [];
    if (!empty($cfg['ffmpeg_path'])) {
        $candidates[] = $cfg['ffmpeg_path'];
    }
    if (PHP_OS_FAMILY === 'Windows') {
        $candidates[] = 'C:\\ffmpeg\\bin\\ffmpeg.exe';
        $candidates[] = 'C:\\xampp\\ffmpeg\\bin\\ffmpeg.exe';
        $candidates[] = 'ffmpeg.exe';
    } else {
        $candidates[] = '/usr/bin/ffmpeg';
        $candidates[] = '/usr/local/bin/ffmpeg';
        $candidates[] = 'ffmpeg';
    }

    foreach ($candidates as $bin) {
        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];
        $cmd = escapeshellarg($bin) . ' -version';
        $proc = @proc_open($cmd, $descriptors, $pipes);
        if (is_resource($proc)) {
            fclose($pipes[0]);
            $stdout = stream_get_contents($pipes[1]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            $exitCode = proc_close($proc);
            if ($exitCode === 0 && stripos((string)$stdout, 'ffmpeg version') !== false) {
                return $bin;
            }
        }
    }

    return null;
}

function get_video_dimensions(string $aspectRatio): array
{
    return match ($aspectRatio) {
        '9:16' => [720, 1280],
        '1:1' => [720, 720],
        default => [1280, 720],
    };
}

function get_theme_hex_color(string $theme): string
{
    return match ($theme) {
        'emerald_studio' => '0x062C22',
        'amber_cinema' => '0x2A1808',
        'crimson_stage' => '0x2A0B14',
        default => '0x0B1324',
    };
}

function srt_to_clean_ass(string $srt, int $width, int $height, int $fontSize, int $posPercent): string
{
    $blocks = preg_split('/\n\s*\n/', str_replace("\r", '', trim($srt))) ?: [];
    $baseSize = max(20, (int)round($fontSize * ($width / 1080.0)));
    $bigSize = (int)round($baseSize * 1.24);
    $marginV = max(30, (int)round($height * ((100 - max(15, min(92, $posPercent))) / 100.0)));

    $header = "[Script Info]\nScriptType: v4.00+\nPlayResX: {$width}\nPlayResY: {$height}\n\n"
        . "[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
        . "Style: Default,DejaVu Sans,{$baseSize},&H00FFFFFF,&H000000FF,&H00060910,&H80000000,1,0,0,0,100,100,0,0,1,3,1,2,36,36,{$marginV},1\n\n"
        . "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";

    $fmtAssTime = static function (string $t): string {
        if (!preg_match('/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/', trim($t), $m)) {
            return '0:00:00.00';
        }
        $h = (int)$m[1];
        $cs = str_pad((string)floor(((int)$m[4]) / 10), 2, '0', STR_PAD_LEFT);
        return "{$h}:{$m[2]}:{$m[3]}.{$cs}";
    };

    $events = [];
    foreach ($blocks as $block) {
        $lines = array_values(array_filter(array_map('trim', explode("\n", $block)), static fn($l) => $l !== ''));
        $timeIdx = -1;
        foreach ($lines as $idx => $l) {
            if (str_contains($l, '-->')) {
                $timeIdx = $idx;
                break;
            }
        }
        if ($timeIdx === -1) {
            continue;
        }
        $parts = array_map('trim', explode('-->', $lines[$timeIdx]));
        if (count($parts) !== 2) {
            continue;
        }
        $rawText = implode(' ', array_slice($lines, $timeIdx + 1));
        $styled = preg_replace('/\s*\/\s*/', '\\N', $rawText) ?? $rawText;
        $styled = preg_replace_callback('/\*([^*]+)\*/', static function ($m) use ($bigSize, $baseSize): string {
            return "{\\fs{$bigSize}\\c&H0038D9FF&\\b1}" . $m[1] . "{\\fs{$baseSize}\\c&H00FFFFFF&}";
        }, $styled) ?? $styled;

        $events[] = 'Dialogue: 0,' . $fmtAssTime($parts[0]) . ',' . $fmtAssTime($parts[1]) . ',Default,,0,0,0,,' . $styled;
    }

    return $header . implode("\n", $events);
}

function render_project_with_ffmpeg(array $options): array
{
    $ffmpeg = detect_ffmpeg_binary();
    if (!$ffmpeg) {
        return [
            'ok' => false,
            'ffmpeg_available' => false,
            'error' => 'Máy chủ hiện tại không có FFmpeg hoặc hàm proc_open bị tắt. Hãy dùng chế độ Ghi trên trình duyệt hoặc cài FFmpeg theo hướng dẫn.',
        ];
    }

    $uploadRoot = realpath(get_app_config()['upload_dir']);
    if ($uploadRoot === false) {
        return ['ok' => false, 'ffmpeg_available' => true, 'error' => 'Không tìm thấy thư mục uploads.'];
    }

    $renderDir = $uploadRoot . DIRECTORY_SEPARATOR . 'renders';
    if (!is_dir($renderDir)) {
        mkdir($renderDir, 0755, true);
    }

    $jobId = bin2hex(random_bytes(8));
    $outputFile = $renderDir . DIRECTORY_SEPARATOR . 'video_' . $jobId . '.mp4';
    $tempFiles = [];

    [$width, $height] = get_video_dimensions($options['aspect_ratio'] ?? '16:9');
    $duration = max(3, min(60, (int)($options['duration_seconds'] ?? 10)));
    $mode = $options['mode'] ?? 'text_template';
    $motion = $options['motion_style'] ?? 'slide_up';
    $colorFilter = $options['color_filter'] ?? 'none';

    $inputs = [];
    $filterParts = [];
    $videoStream = '[basev]';
    $nextInputIdx = 0;

    $rawClips = !empty($options['clips']) && is_array($options['clips'])
        ? $options['clips']
        : array_map(static fn($p) => ['path' => $p, 'type' => 'image'], (array)($options['image_paths'] ?? []));

    if ($mode === 'image_slideshow' && !empty($rawClips)) {
        $validClips = [];
        foreach ($rawClips as $clip) {
            $rel = is_array($clip) ? (string)($clip['path'] ?? '') : (string)$clip;
            $type = (is_array($clip) && ($clip['type'] ?? '') === 'video') ? 'video' : 'image';
            $resolved = realpath(dirname(__DIR__) . DIRECTORY_SEPARATOR . ltrim($rel, '/\\'));
            if ($resolved && str_starts_with($resolved, $uploadRoot . DIRECTORY_SEPARATOR) && is_file($resolved)) {
                $validClips[] = ['resolved' => $resolved, 'type' => $type];
            }
        }
        if (count($validClips) === 0) {
            return ['ok' => false, 'ffmpeg_available' => true, 'error' => 'Vui lòng tải lên ít nhất 1 video hoặc hình ảnh hợp lệ để dựng video.'];
        }

        $perClip = max(1.5, round($duration / count($validClips), 2));
        $concatLabels = [];
        foreach ($validClips as $idx => $vc) {
            $iIdx = $nextInputIdx++;
            if ($vc['type'] === 'video') {
                $inputs[] = '-stream_loop -1 -t ' . $perClip . ' -i ' . escapeshellarg($vc['resolved']);
            } else {
                $inputs[] = '-loop 1 -t ' . $perClip . ' -i ' . escapeshellarg($vc['resolved']);
            }
            $lbl = "[clip{$idx}]";
            $filterParts[] = "[{$iIdx}:v]scale={$width}:{$height}:force_original_aspect_ratio=decrease,pad={$width}:{$height}:(ow-iw)/2:(oh-ih)/2:color=#0B0F17,setsar=1,fps=30,format=yuv420p{$lbl}";
            $concatLabels[] = $lbl;
        }
        if (count($concatLabels) === 1) {
            $filterParts[] = "{$concatLabels[0]}copy[basev]";
        } else {
            $filterParts[] = implode('', $concatLabels) . 'concat=n=' . count($concatLabels) . ':v=1:a=0[basev]';
        }
    } else {
        $bgHex = get_theme_hex_color($options['template_theme'] ?? 'cobalt_night');
        $inputs[] = '-f lavfi -i ' . escapeshellarg("color=c={$bgHex}:s={$width}x{$height}:d={$duration}:r=30");
        $nextInputIdx++;
        $filterParts[] = '[0:v]format=yuv420p[basev]';
    }

    if ($colorFilter === 'warm_cinema') {
        $filterParts[] = "{$videoStream}eq=contrast=1.08:saturation=1.18,colorbalance=rs=0.06:bs=-0.05[colv]";
        $videoStream = '[colv]';
    } elseif ($colorFilter === 'high_contrast') {
        $filterParts[] = "{$videoStream}eq=contrast=1.22:brightness=-0.02:saturation=1.12[colv]";
        $videoStream = '[colv]';
    } elseif ($colorFilter === 'cool_tone') {
        $filterParts[] = "{$videoStream}eq=contrast=1.05:saturation=0.92,colorbalance=rs=-0.04:bs=0.08[colv]";
        $videoStream = '[colv]';
    }

    $headline = trim((string)($options['headline_text'] ?? ''));
    if ($headline !== '') {
        $headlineFile = $renderDir . DIRECTORY_SEPARATOR . 'title_' . $jobId . '.txt';
        file_put_contents($headlineFile, $headline);
        $tempFiles[] = $headlineFile;

        $escapedFile = str_replace(['\\', ':'], ['/', '\\:'], $headlineFile);
        $yExpr = match ($motion) {
            'slide_up' => "h*0.36+max(0,(1-t/1.1))*55",
            'pulse' => "h*0.36+sin(t*3)*10",
            default => "h*0.36",
        };
        $alphaExpr = $motion === 'fade' ? ":alpha='min(1,t/1.1)'" : '';
        $filterParts[] = "{$videoStream}drawtext=textfile='{$escapedFile}':fontcolor=white:fontsize=" . (int)round($width * 0.044) . ":x=(w-text_w)/2:y='{$yExpr}'{$alphaExpr}[txtv]";
        $videoStream = '[txtv]';
    }

    $srtContent = trim((string)($options['subtitles_srt'] ?? ''));
    if ($srtContent !== '') {
        $assFile = $renderDir . DIRECTORY_SEPARATOR . 'subs_' . $jobId . '.ass';
        $assText = srt_to_clean_ass(
            $srtContent,
            $width,
            $height,
            (int)($options['subtitle_font_size'] ?? 44),
            (int)($options['subtitle_pos_percent'] ?? 80)
        );
        file_put_contents($assFile, $assText);
        $tempFiles[] = $assFile;
        $escapedAss = str_replace(['\\', ':'], ['/', '\\:'], $assFile);
        $filterParts[] = "{$videoStream}ass='{$escapedAss}'[subv]";
        $videoStream = '[subv]';
    }

    $audioLabels = [];
    if (!empty($options['audio_path'])) {
        $resolvedAudio = realpath(dirname(__DIR__) . DIRECTORY_SEPARATOR . ltrim((string)$options['audio_path'], '/\\'));
        if ($resolvedAudio && str_starts_with($resolvedAudio, $uploadRoot . DIRECTORY_SEPARATOR) && is_file($resolvedAudio)) {
            $aIdx = $nextInputIdx++;
            $inputs[] = '-stream_loop -1 -i ' . escapeshellarg($resolvedAudio);
            $vol = max(0.0, min(1.0, (float)($options['music_volume'] ?? 0.5)));
            $filterParts[] = "[{$aIdx}:a]volume=" . number_format($vol, 2, '.', '') . '[a1]';
            $audioLabels[] = '[a1]';
        }
    }
    if (!empty($options['voice_path'])) {
        $resolvedVoice = realpath(dirname(__DIR__) . DIRECTORY_SEPARATOR . ltrim((string)$options['voice_path'], '/\\'));
        if ($resolvedVoice && str_starts_with($resolvedVoice, $uploadRoot . DIRECTORY_SEPARATOR) && is_file($resolvedVoice)) {
            $vIdx = $nextInputIdx++;
            $inputs[] = '-i ' . escapeshellarg($resolvedVoice);
            $vVol = max(0.0, min(1.5, (float)($options['voice_volume'] ?? 0.95)));
            $filterParts[] = "[{$vIdx}:a]volume=" . number_format($vVol, 2, '.', '') . '[a2]';
            $audioLabels[] = '[a2]';
        }
    }

    $finalAudioMap = '';
    if (count($audioLabels) === 1) {
        $finalAudioMap = $audioLabels[0];
    } elseif (count($audioLabels) === 2) {
        $filterParts[] = "{$audioLabels[0]}{$audioLabels[1]}amix=inputs=2:duration=longest:dropout_transition=2[amixed]";
        $finalAudioMap = '[amixed]';
    }

    $filterComplex = implode(';', $filterParts);
    $cmdParts = [
        escapeshellarg($ffmpeg),
        '-y',
        implode(' ', $inputs),
        '-filter_complex',
        escapeshellarg($filterComplex),
        '-map',
        escapeshellarg($videoStream),
    ];

    if ($finalAudioMap !== '') {
        $cmdParts[] = '-map ' . escapeshellarg($finalAudioMap);
        $cmdParts[] = '-c:a aac -b:a 128k';
    }

    $cmdParts[] = '-c:v libx264 -preset veryfast -pix_fmt yuv420p';
    $cmdParts[] = '-t ' . $duration;
    $cmdParts[] = '-movflags +faststart';
    $cmdParts[] = escapeshellarg($outputFile);

    $fullCmd = implode(' ', $cmdParts);
    $descriptors = [
        0 => ['pipe', 'r'],
        1 => ['pipe', 'w'],
        2 => ['pipe', 'w'],
    ];

    $proc = @proc_open($fullCmd, $descriptors, $pipes);
    $stderr = '';
    $exitCode = 1;
    if (is_resource($proc)) {
        fclose($pipes[0]);
        fclose($pipes[1]);
        $stderr = (string)stream_get_contents($pipes[2]);
        fclose($pipes[2]);
        $exitCode = proc_close($proc);
    }

    foreach ($tempFiles as $tmp) {
        if (is_file($tmp)) {
            @unlink($tmp);
        }
    }

    if ($exitCode !== 0 || !is_file($outputFile)) {
        return [
            'ok' => false,
            'ffmpeg_available' => true,
            'error' => 'FFmpeg không thể xuất MP4. Chi tiết kỹ thuật: ' . substr($stderr, -300),
        ];
    }

    return [
        'ok' => true,
        'ffmpeg_available' => true,
        'output_rel_path' => 'uploads/renders/' . basename($outputFile),
        'file_size' => filesize($outputFile),
    ];
}
