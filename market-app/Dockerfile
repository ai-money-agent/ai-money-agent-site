FROM php:8.3-apache
RUN apt-get update && apt-get install -y --no-install-recommends libsqlite3-dev && docker-php-ext-install pdo_sqlite && rm -rf /var/lib/apt/lists/*
RUN a2enmod headers setenvif && printf '%s\n' 'SetEnvIf X-Forwarded-Proto "^https$" HTTPS=on' 'SetEnv LG_MARKET_CONFIG /var/lib/lg-market/config.php' 'ServerTokens Prod' 'ServerSignature Off' > /etc/apache2/conf-available/lg-market.conf && a2enconf lg-market
WORKDIR /var/www/html
COPY market-app/index.php market-app/db.php /var/www/html/market-app/
COPY market-app/test-db.php /tmp/lg-tests/test-db.php
COPY market-app/db.php /tmp/lg-tests/db.php
RUN php -l /var/www/html/market-app/index.php && php -l /var/www/html/market-app/db.php && php /tmp/lg-tests/test-db.php && rm -rf /tmp/lg-tests
COPY market-app/render-config.php /var/lib/lg-market/config.php
RUN chown -R www-data:www-data /var/lib/lg-market && chmod 700 /var/lib/lg-market && chmod 600 /var/lib/lg-market/config.php
COPY grade6_math_cover.jpg grade7_math_cover.jpg teacher-desk-cover.jpg a_realistic_high_quality_cozy_indoor_photo_style.png file_00000000e32082108ff8574e3a1cc7f8.png /var/www/html/
RUN printf '%s\n' '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Local Growth Market demo</title><body><h1>Local Growth Market — نسخة تجريبية</h1><p>لا تستخدم بيانات حقيقية. التخزين مؤقت والبيع معطل.</p><p><a href="/market-app/?view=admin">لوحة الإدارة</a> · <a href="/market-app/">معاينة الكتالوج</a></p></body></html>' > /var/www/html/index.html
EXPOSE 80
