# Runtime image only. CI runs `ng build` first; this image just serves the static files.
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/scholarsprout-web/browser/ /usr/share/nginx/html/
EXPOSE 8080
