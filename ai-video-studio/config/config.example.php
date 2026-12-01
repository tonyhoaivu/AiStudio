<?php
declare(strict_types=1);

/**
 * Mau cau hinh moi truong cho AI Video Studio.
 * Sao chep thanh config.php va dien thong so database cua XAMPP hoac Shared Hosting.
 * KHONG dua file config.php chua mat khau that len Git cong khai.
 */

return [
    'app_name' => 'AI Video Studio',
    'app_env' => getenv('APP_ENV') ?: 'local',
    'app_url' => getenv('APP_URL') ?: 'http://localhost/ai-video-studio',

    // Cau hinh MySQL (Mac dinh XAMPP Windows: host=127.0.0.1, user=root, pass='')
    'db_host' => getenv('DB_HOST') ?: '127.0.0.1',
    'db_port' => getenv('DB_PORT') ?: '3306',
    'db_name' => getenv('DB_NAME') ?: 'ai_video_studio',
    'db_user' => getenv('DB_USER') ?: 'root',
    'db_pass' => getenv('DB_PASS') ?: '',

    // Duong dan FFmpeg (De trong de he thong tu do tim trong PATH hoac C:\ffmpeg\bin\ffmpeg.exe)
    'ffmpeg_path' => getenv('FFMPEG_PATH') ?: '',

    // Gioi han tai len (15 MB cho nhac/anh)
    'max_upload_bytes' => 15 * 1024 * 1024,
    'upload_dir' => dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads',
];
