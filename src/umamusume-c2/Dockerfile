FROM rust:1.83-slim-bookworm AS build
WORKDIR /src
COPY src/main.rs main.rs
RUN rustc -O -C target-feature=+crt-static -o /c2_server main.rs

FROM alpine:3.25
COPY --from=build /c2_server /c2_server
EXPOSE 8080
ENTRYPOINT ["/c2_server"]
