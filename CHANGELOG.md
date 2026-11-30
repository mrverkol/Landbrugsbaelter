# Ændringslog for Landbrugsbælter

## 2026-12-01

- Gendannet det engelske SCANDI Trade-logo til katalogsidernes top fra webshoppens originale logo.

## 2026-11-30

- Tilpasset alle danske og engelske søgesider til webshoppens design. Kataloglinks følger butikkens sprog og vises i sidefoden. Dimensioner har hele tommer efter hvert millimetermål. Sitemap og permanente URL’er er bevaret.

- Tilføjet Kontakt, Om os, Levering og retur, Privatliv, Cookies, Handelsbetingelser og Garantibestemmelser i dansk og engelsk udgave. Garantisiderne linker til de tre originale PDF-filer fra TAGEX og Trackman.
- Synkroniseret TAGEX-priskorrektioner for Trexell 9400268 (8429 EUR) og 9400278 (7465 EUR) fra kataloget til det indlejrede katalog og de fire lokaliserede SEO-varesider. Alle 13 matchende poster er afstemt; øvrige katalogfelter er uændrede.

## 2026-11-29

- Tilføjet valgfri anden leveringsadresse i ordreformularen og ordregennemgangen. Faktureringsadresse og leveringsadresse vises separat, valideres og gemmes i ordren samt vises i dansk/engelsk ordrebekræftelse. Eksisterende adresse bruges som leveringsadresse, når intet alternativ er angivet. Uændret fragtmodel og øvrige kontokundevilkår. Browserkontrol med simuleret ordre og backend-test uden rigtige ordrer tilføjet.

- Udgivet den afprøvede kurv, bankoverførsel og kontokundeadgang via Scandi Admin på Agritracks. Katalogdata er afstemt mod den hidtidige offentlige version. Render rapporterede klar database og forbindelse til Scandi Admin før udgivelsen.

- Indført særskilt SCANDI Trade Agritrack Specialist-logo på den engelske side og bevaret det eksisterende Bæltespecialisten-logo på dansk. Begge skifter med den eksisterende sprogindstilling. Nyt logo er optimeret til en lille WebP-fil, mens katalog, bannere og checkout er uændrede. Ændret i revision `db88908`.

## 2026-11-28

- Afstemt tre historiske TAGEX-arkiver mod en ny import. Versionsstyret 177 katalogrækker med alle 133 leverandør-ID'er og 44 tekniske katalogvarianter.
- Bevaret forskellige vægtvarianter, kildehenvisninger og de særskilte tekniske felter. Importen følger leverandørens pagination, prøver igen ved midlertidige HTTP-fejl og bevarer varer uden pris.
- Færdiggjort det danske og engelske katalogflow med lokaliseret forside, maskin- og nummersøgning, bredde og længde i mm og tommer, stabile produktlinks og en vedvarende forespørgselskurv med lokaliserede e-mailkladder.
- Tilføjet browserkontroller i GitHub Actions og gjort previewet uafhængigt af ældre Actions-artefakter. Se [status og katalogafstemning](STATUS.md).

## 2026-11-29 · SEO og AI-søgning

- Genererer indekserbare danske og engelske katalogsider fra den publicerede webshops 177 katalogrækker og 87 produktgrupper.
- Tilføjer sitemap, crawlregler, produktmetadata, brødkrummer, lokaliserede landingssider og direkte varelinks tilbage til webshoppen.
- Se [SEO-dokumentationen](SEO.md) for build, kontrol, måling og genbrug.
