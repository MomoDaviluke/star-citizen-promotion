FROM alpine:3.23
RUN apk upgrade --no-cache && apk add --no-cache mariadb-client mariadb-connector-c postgresql16-client \
    openssl curl rclone gzip tzdata nodejs && \
    addgroup -g 10001 archive && adduser -D -u 10001 -G archive archive && \
    mkdir /backups && chown 10001:10001 /backups
ENV TZ=Asia/Shanghai HOME=/tmp
COPY server/src/database/schema.ts /server/src/database/schema.ts
COPY server/migrations/*.js /server/migrations/
COPY --chmod=755 backup/*.sh backup/check-schema.mjs /backup/
USER 10001:10001
ENTRYPOINT ["/backup/scheduler.sh"]
