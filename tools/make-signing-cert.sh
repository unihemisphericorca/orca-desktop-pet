#!/bin/bash
# Makes a certificate called "Orca Pet Local" that only your Mac trusts, so macOS remembers the permissions
# you give the pet (microphone, screen) across rebuilds. It goes into your login keychain; nothing is uploaded.
set -e
NAME="Orca Pet Local"
if security find-certificate -c "$NAME" >/dev/null 2>&1; then echo "Already there: $NAME"; exit 0; fi
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
cat > "$D/c.cnf" <<CNF
[req]
distinguished_name=dn
x509_extensions=ext
prompt=no
[dn]
CN=$NAME
[ext]
keyUsage=critical,digitalSignature
extendedKeyUsage=critical,codeSigning
basicConstraints=critical,CA:false
CNF
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -config "$D/c.cnf" -keyout "$D/k.pem" -out "$D/c.pem" 2>/dev/null
openssl pkcs12 -export -inkey "$D/k.pem" -in "$D/c.pem" -out "$D/c.p12" -passout pass:orca 2>/dev/null
KC="$HOME/Library/Keychains/login.keychain-db"
security import "$D/c.p12" -k "$KC" -P orca -T /usr/bin/codesign >/dev/null
security add-trusted-cert -p codeSign -k "$KC" "$D/c.pem"      # macOS will ask for your password to trust it
echo "Done. Check:"; security find-identity -p codesigning
