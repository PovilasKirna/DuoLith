#!/bin/sh
# Prints a new certificate for the setting Authentication__KeyCertificate, on one line. It's a secret: copy it straight
# into the settings of the host. Every deployment with a database of its own gets its own.
set -eu
umask 077
folder=$(mktemp -d)
trap 'rm -r "$folder"' EXIT

# Git Bash on Windows would take the name below for a path, and change it.
export MSYS2_ARG_CONV_EXCL=/CN=

# Nobody checks how long it's valid. It only encrypts, and is replaced when it leaks.
openssl req -x509 -newkey rsa:3072 -nodes -days 36500 -subj /CN=gandrius-cookie-keys \
  -keyout "$folder/key.pem" -out "$folder/certificate.pem" 2> "$folder/log" || { cat "$folder/log" >&2; exit 1; }
# The openssl of a Mac would otherwise use a cipher that .NET on Linux can't read.
openssl pkcs12 -export -certpbe AES-256-CBC -keypbe AES-256-CBC -macalg sha256 -passout pass: \
  -inkey "$folder/key.pem" -in "$folder/certificate.pem" -out "$folder/both.p12"
openssl base64 -A -in "$folder/both.p12"
echo
