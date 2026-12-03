FROM golang:1.26-alpine AS builder
WORKDIR /src
RUN apk add --no-cache git ca-certificates
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/core-zero ./cmd/core-zero

FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata && adduser -D -H corezero
USER corezero
COPY --from=builder /out/core-zero /usr/local/bin/core-zero
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/core-zero"]
