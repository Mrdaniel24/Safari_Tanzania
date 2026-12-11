FROM php:8.3-apache
RUN docker-php-ext-install pdo_mysql
COPY staging/httpd.conf /etc/apache2/conf-enabled/safari-staging.conf
WORKDIR /var/www/html
