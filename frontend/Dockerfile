FROM nginx:1.28-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html admin.html styles.css admin.css tokens.css /usr/share/nginx/html/
COPY js/ /usr/share/nginx/html/js/
COPY --from=reglas /core.js /usr/share/nginx/html/js/core.js
COPY assets/ /usr/share/nginx/html/assets/
