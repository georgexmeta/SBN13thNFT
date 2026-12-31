#!/bin/sh
# Rebuild media/walletconnect.js, the phone wallet (WalletConnect) library the cabin page loads. Needs Node. Only run this to change the version.
set -e
cd "$(dirname "$0")/../.." && root=$(pwd) && t=$(mktemp -d) && cd "$t"
npm init -y >/dev/null && npm i --no-audit --no-fund @walletconnect/ethereum-provider@2.26.2 esbuild@0.25.12
echo "export { EthereumProvider } from '@walletconnect/ethereum-provider';" > entry.js
npx esbuild entry.js --bundle --format=esm --minify --target=es2020 --define:process.env.NODE_ENV='"production"' --define:global=globalThis --outfile="$root/site/world/media/walletconnect.js"
cp "$root/site/world/media/walletconnect.js" "$root/docs/media/walletconnect.js"
rm -rf "$t"
