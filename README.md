# Landbrugsbaelter
Webshop for gummibælter til landbrugsmaskiner

## Projekthåndbog

Se [lokale arbejdsinstruktioner](AGENTS.md) og [SCANDI Trades fælles håndbog](https://github.com/mrverkol/Scandi-Admin/blob/main/AGENTS.md).

## Lokal webshop og kontroller

Vis kataloget med `python3 -m http.server 8000 --bind 127.0.0.1` fra repositoryet, og åbn [den lokale webshop](http://127.0.0.1:8000). Den læser det versionsstyrede `catalog.json`. Dele af produktbilledmaterialet leveres af TAGEX.

Byg den selvstændige visning med `python3 scripts/build_preview.py catalog.json preview/index.html`. GitHub-workflowet **Build webshop preview** bruger samme katalog, medmindre du angiver et import-run-ID. I så fald køres normalisering og berigelse med den aktuelle kode på run'ets rådata.

Kør `npm ci`, `npx playwright install chromium` og `npm test` til browsertest. Hvis Chromium allerede er installeret, kan den vælges med miljøvariablen `CHROMIUM_PATH`. Testserveren vælger en midlertidig lokal port.

Ved ny import køres workflowet **TAGEX import test**. Sammenlign leverandør-ID'er, teknisk rapport, billeder og priser med det versionsstyrede snapshot. Opdatér katalog og manifest sammen efter gennemgang. Se [status](STATUS.md) og [ændringslog](CHANGELOG.md).
