set -e
mkdir -p dist/models
npx esbuild src/main.js --bundle --minify --format=iife --outfile=dist/app.js --log-level=warning
VER=$(md5sum dist/app.js | cut -c1-8)
sed "s#src=\"app.js\"#src=\"app.js?v=$VER\"#" src/index.html > dist/index.html
rm -f dist/models/thap.glb
rm -rf dist/models; mkdir -p dist/models; cp public/models/{cay,bo,mam,linhvat}.glb dist/models/
mkdir -p dist/models/parts && cp public/models/parts/*.glb dist/models/parts/
