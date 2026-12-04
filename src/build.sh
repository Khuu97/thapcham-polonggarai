set -e
mkdir -p dist/models
npx esbuild src/main.js --bundle --minify --format=iife --outfile=dist/app.js --log-level=warning
cp src/index.html dist/index.html
cp public/models/{thap,nen,cay,bo,mam,linhvat}.glb dist/models/
