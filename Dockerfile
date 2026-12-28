# Untuk deploy (Skalo): nginx menyajikan isi folder web/ di port 80.
FROM nginx:alpine
COPY web/ /usr/share/nginx/html/
