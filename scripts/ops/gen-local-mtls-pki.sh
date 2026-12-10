#!/usr/bin/env bash
# Gera PKI mTLS efêmera exclusiva para homologação local em loopback.
set -euo pipefail
umask 077
OUT_DIR="${1:?Uso: gen-local-mtls-pki.sh <dir>}"
mkdir -p "$OUT_DIR"

cat > "$OUT_DIR/san.cnf" <<'CNF'
[req]
distinguished_name = dn
prompt = no
[dn]
CN = 127.0.0.1
[v3_srv]
subjectAltName = IP:127.0.0.1,DNS:localhost
extendedKeyUsage = serverAuth
[v3_cli]
extendedKeyUsage = clientAuth
CNF

# CA local autorizada
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=CORE-ZERO-LOCAL-ADMIN-CA" \
  -keyout "$OUT_DIR/ca.key" -out "$OUT_DIR/ca.crt" 2>/dev/null

# Certificado servidor proxy 127.0.0.1
openssl req -newkey rsa:2048 -nodes -config "$OUT_DIR/san.cnf" \
  -keyout "$OUT_DIR/server.key" -out "$OUT_DIR/server.csr" 2>/dev/null
openssl x509 -req -in "$OUT_DIR/server.csr" -CA "$OUT_DIR/ca.crt" -CAkey "$OUT_DIR/ca.key" -CAcreateserial \
  -days 30 -extfile "$OUT_DIR/san.cnf" -extensions v3_srv -out "$OUT_DIR/server.crt" 2>/dev/null

# Cliente válido e cliente revogado
for name in ops-admin-local ops-admin-revoked; do
  openssl req -newkey rsa:2048 -nodes -subj "/CN=${name}/O=CORE-ZERO-LOCAL" \
    -keyout "$OUT_DIR/${name}.key" -out "$OUT_DIR/${name}.csr" 2>/dev/null
  openssl x509 -req -in "$OUT_DIR/${name}.csr" -CA "$OUT_DIR/ca.crt" -CAkey "$OUT_DIR/ca.key" -CAcreateserial \
    -days 30 -extfile "$OUT_DIR/san.cnf" -extensions v3_cli -out "$OUT_DIR/${name}.crt" 2>/dev/null
done

# CA não confiável + certificado externo para teste negativo
openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=ROGUE-EXTERNAL-CA" \
  -keyout "$OUT_DIR/rogue-ca.key" -out "$OUT_DIR/rogue-ca.crt" 2>/dev/null
openssl req -newkey rsa:2048 -nodes -subj "/CN=rogue-client" \
  -keyout "$OUT_DIR/rogue-client.key" -out "$OUT_DIR/rogue-client.csr" 2>/dev/null
openssl x509 -req -in "$OUT_DIR/rogue-client.csr" -CA "$OUT_DIR/rogue-ca.crt" -CAkey "$OUT_DIR/rogue-ca.key" -CAcreateserial \
  -days 30 -extfile "$OUT_DIR/san.cnf" -extensions v3_cli -out "$OUT_DIR/rogue-client.crt" 2>/dev/null

REV_SERIAL=$(openssl x509 -in "$OUT_DIR/ops-admin-revoked.crt" -noout -serial | cut -d= -f2 | tr '[:lower:]' '[:upper:]')
printf '["%s"]\n' "$REV_SERIAL" > "$OUT_DIR/revoked-serials.json"
rm -f "$OUT_DIR"/*.csr "$OUT_DIR"/*.srl "$OUT_DIR/san.cnf"
chmod 600 "$OUT_DIR"/*
echo "PKI_LOCAL_OK dir=$OUT_DIR revokedSerial=$REV_SERIAL"
