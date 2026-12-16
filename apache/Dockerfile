FROM httpd:2.4-alpine

RUN sed -i \
    -e 's/^#LoadModule proxy_module /LoadModule proxy_module /' \
    -e 's/^#LoadModule proxy_http_module /LoadModule proxy_http_module /' \
    /usr/local/apache2/conf/httpd.conf

RUN rm -f /usr/local/apache2/htdocs/index.html

COPY software/ /usr/local/apache2/htdocs/
COPY apache/hortifruti.conf /usr/local/apache2/conf/extra/hortifruti.conf

RUN printf '\nInclude conf/extra/hortifruti.conf\n' >> /usr/local/apache2/conf/httpd.conf
