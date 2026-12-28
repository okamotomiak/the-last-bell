#!/bin/bash
# Once on a new machine: the game's packages, a browser for filming, and Pillow for the contact sheets.
set -e; cd "$(dirname "$0")/../.."; npm ci
npm i --no-save --no-package-lock playwright@1.61.1
if [ "$(uname)" = Linux ]; then npx playwright install --with-deps chromium; else npx playwright install chromium; fi
/usr/bin/python3 -c 'import PIL' 2>/dev/null || /usr/bin/python3 -m pip install --user pillow || /usr/bin/python3 -m pip install --user --break-system-packages pillow
