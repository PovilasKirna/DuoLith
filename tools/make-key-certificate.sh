#!/bin/sh
# Prints a new certificate for the setting Authentication__KeyCertificate, on one line. It's a secret: copy it straight
# into the settings of the host. Every deployment with a database of its own gets its own.
set -eu
umask 077
folder=$(mktemp -d)
trap 'rm -r "$folder"' EXIT

# Nobody checks how long it's valid. It only encrypts, and is replaced when it leaks.
openssl req -x509 -newkey rsa:3072 -nodes -days 36500 -subj /CN=gandrius-cookie-keys \
  -keyout "$folder/key.pem" -out "$folder/certificate.pem" 2> /dev/null
openssl pkcs12 -export -inkey "$folder/key.pem" -in "$folder/certificate.pem" -passout pass: | openssl base64 -A
echo
