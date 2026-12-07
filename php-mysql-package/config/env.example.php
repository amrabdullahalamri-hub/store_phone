<?php
/**
 * Environment Configuration Template for PHP/MySQL Deployment.
 * Copy to env.php (outside public web root or protected via .htaccess)
 * and fill with your real database credentials. Never commit env.php.
 */

return [
    'APP_ENV' => getenv('APP_ENV') ?: 'development', // 'development' or 'production'
    'DB_HOST' => getenv('DB_HOST') ?: '127.0.0.1',
    'DB_PORT' => getenv('DB_PORT') ?: '3306',
    'DB_NAME' => getenv('DB_NAME') ?: 'al_badr_store',
    'DB_USER' => getenv('DB_USER') ?: 'YOUR_MYSQL_USER',
    'DB_PASS' => getenv('DB_PASS') ?: 'YOUR_MYSQL_PASSWORD',
    'UPLOAD_DIR' => __DIR__ . '/../storage/uploads',
];
