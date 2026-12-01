<?php
declare(strict_types=1);

/**
 * Cau hinh mac dinh chay ngay tren Windows XAMPP.
 * Khi dua len Shared Hosting, hay cap nhat db_name, db_user, db_pass theo cPanel.
 */

return [
    'app_name' => 'AI Video Studio',
    'app_env' => getenv('APP_ENV') ?: 'local',
    'app_url' => getenv('APP_URL') ?: 'http://localhost/ai-video-studio',

    'db_host' => getenv('DB_HOST') ?: '127.0.0.1',
    'db_port' => getenv('DB_PORT') ?: '3306',
    'db_name' => getenv('DB_NAME') ?: 'ai_video_studio',
    'db_user' => getenv('DB_USER') ?: 'root',
    'db_pass' => getenv('DB_PASS') ?: '',

    'ffmpeg_path' => getenv('FFMPEG_PATH') ?: '',
    'max_upload_bytes' => 40 * 1024 * 1024,
    'upload_dir' => dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads',
];
