# Landbrugsbælter · status 28. november 2026

Den fælles håndbog og forretningskravene ligger i [Scandi Admin](https://github.com/mrverkol/Scandi-Admin/blob/main/AGENTS.md). Denne status beskriver kataloggrundlaget og kontrollerne for Landbrugsbælter.

## Katalogafstemning

| Kilde og revision | Leverandørposter | Katalogrækker | Grupper i browseren |
| --- | ---: | ---: | ---: |
| [Tidlig import](https://github.com/mrverkol/Landbrugsbaelter/actions/runs/45483157401) på `06f3e94` | 133 | 133 | |
| [Import før katalogvarianter](https://github.com/mrverkol/Landbrugsbaelter/actions/runs/45484933629) på `6eca0f0` med visning `037deae` | 133 | 133 | 45 |
| [Import med katalogvarianter](https://github.com/mrverkol/Landbrugsbaelter/actions/runs/45629915292) på `ba9c497` med visning `94f39a9` | 133 | 177 | 87 |
| Ny TAGEX-aflæsning og opdateret webshop | 133 | 177 | 89 |

De tre historiske importer og den nye TAGEX-aflæsning har samme 133 leverandør-ID'er. Alle 177 række-ID'er fra den seneste historiske import er i det nye snapshot. Producentnumre, dimensioner, leverandørvægt, modelreferencer og tekniske specifikationer matcher. I den nye aflæsning ændrede 13 rækker EUR-pris, og fem rækker skiftede tilgængelighedsstatus.

De 133 leverandørposter fordeler sig på 43 producent/varenummer-par og 45 visningsgrupper. For Trackman 527870 og TAGEX 30F9108 er der dokumenteret forskellige leverandørvægte ved samme bredde og varenummer. De er igen separate varianter som i den historiske visning med 45 grupper. De 44 katalogrækker uden leverandørpost har tekniske oplysninger, men ingen pris eller bekræftet lagerstatus. Sammenlægning bevarer alle referencer og vælger laveste positive pris for varer i samme dokumenterede gruppe.

Det tidligere rapporterede tal **86** har ingen identificeret revision eller datakilde. Den nærmeste reproducerede visning viser 87 grupper fra 177 rækker. Kilde-ID-sammenligningen dokumenterer fuld dækning i den opdaterede version. Kilde og optællinger er registreret i [katalogmanifestet](data/catalog-source.json).

Alle 113 tekniske kilderækker bevares i versionsstyring. 175 af de 177 katalogrækker har et teknisk match. Leverandør-ID'erne 45139 og 45140 (Trackman 616470, 610 mm) vises fortsat med leverandørens oplysninger. Tekniske katalogmatch for de to afventer dokumentation. De 133 leverandørposter har validerede billedhenvisninger. De syv unikke billed-URL'er svarede med HTTP 200 og JPEG ved kontrollen. Katalogvarianter kan vise et markeret seriebillede ved match på serie, producent og bredde. Øvrige varianter vises uden foto, indtil en relevant kilde er tilgængelig.

## Webshop og kontrol

- Historikken bekræfter, at `94f39a9` fjernede maskinfritekst bevidst. Mærke- og modelvælgere, tidligere kompatibilitetsregler og sammenligning er bevaret. Dokumenterede leverandørmodeller supplerer de tekniske katalogvalg.
- Søgning håndterer mærke, model, originalnummer, producentnummer og mm/tommer. Bredde afgrænser længdevalgene. Pitch, trædeknasternes deling og antal led vises som separate kildefelter.
- Dansk og engelsk omfatter forside, logoets ledsagetekst, produktvisning, tekniske noter, kurv og e-mail. Den engelske udgave genbruger motivet fra den eksisterende forside og viser engelsk tekst som HTML.
- Produktvisninger har delbare links med leverandør- eller katalog-ID. Sprog- og valutaskift bevarer den åbne vare. Forespørgselskurven fastholder antal ved genindlæsning og opretter en lokal e-mailkladde. DKK omregnes med 7,50, og priser vises ekskl. moms.
- Fire automatiske Chromium-tests dækker maskin- og nummersøgning, dobbelte enheder, produktdetaljer, billeder, sprog, valuta, e-mail og kurv. De kontrollerer også, at previewet kan indlæse det versionsstyrede katalog uden katalogkald, at alle 177 ID'er vises gennem 89 grupper, og at vægtafvigelser og laveste pris håndteres.

Endelige handelsvilkår, faktisk modtagelse af kundehenvendelser og samlet slutgodkendelse afventer produktion eller ejerens aftalte sluttest. Forespørgslen åbner kundens e-mailprogram. Webshoppen har ingen betalingsfunktion i denne leverance.

## Afstemning af TAGEX-maskinmodeller · 29. november 2026

- Grundlag er importmanifestet fra 28. november, katalogrevision `5688225` og den senest udgivne visning på `08c2c6c`. Webshopvisningen indlæser et indlejret katalog med egne udgivne priser. Kildetilføjelserne er indarbejdet i begge katalogkopier, så de hidtidige priser i hver kopi bevares.
- [TAGEX-kategorien](https://landmaschinenshop.tagex.de/gummilaufbaender/) viste 137 unikke varekort på seks sider. Alle 133 oprindelige leverandør-ID'er havde samme normaliserede modellister. Fire yderligere Shopware-varekort med stien `/detail/index/sArticle/…` dokumenterer John Deere-tilknytninger for `25P6710` (45461), `30P6710` (45462) og `25F9108` (45468, 45469). De forbindes via producent, bæltekode og bredde, og deres URL'er og numre er gemt under `tagex_fitment_cards`. Der oprettes ingen nye produkt- eller prisrækker.
- De 177 katalogrækker, inklusive alle 44 tekniske katalogvarianter, bevares. Den aktuelle visningskode grupperer til 87 før og efter ændringen. Tallet 89 ovenfor gælder den tidligere visning og er bevaret i importmanifestet.
- Maskinvalg kombinerer dokumenterede TAGEX-tilknytninger med eksisterende brochure- og Trackman-valg. TAGEX-visningen angiver leverandøroplysninger særskilt. CNH og AGCO er ikke valgmuligheder alene. Grimme-kortene angiver kun mærket. Modelserier som `LEXION 5500-5300` står som i kilden.

### Krone BiG X

Ti modeller fra Krones officielle modeloversigt er registreret som maskinreference. De oplyste mål, inklusive bælteenhedens længde, gummibæltets omkreds og breddetilvalg, er særskilt mærket som brugeroplysninger. Krone kan vælges i maskinsøgningen. Ingen varetilknytning er oprettet, da der ikke er dokumenteret et erstatningsbælte til det konkrete undervognssystem. [Referenceoplysninger](data/krone-big-x-reference.json)

### Grimme

Maskinvalg omfatter VARITRON 200, 220, 270 og 470 Terra Trac, TECTRON 410 og 415 samt MAXTRON 620. De oplyste bredder, undervognsmål og bæltedata er registreret som brugeroplysninger. TAGEX dokumenterer fortsat tre salgsgrupper på mærkeniveau. Eksempelvis angiver de eksisterende tekniske katalogposter for 35F6800 6.800 mm, 200 mm deling og 34 led, mens den oplyste 890 mm variant har 152,4 mm deling og 44 led. Nærliggende længder og bredder er derfor alene et grundlag for at afklare et eventuelt match med et originalnummer. [Referenceoplysninger](data/grimme-machine-reference.json)

Brugerafklaringen angiver 264″ omkreds for alle syv Grimme-modeller, 35″ nominel bredde for 890 mm og 30″ som en oplyst bredde for TECTRON og MAXTRON. Modelopslag viser mulige katalogmatch for Trackman 616190 og 616220, hvis den oplyste bredde og omkreds passer. 900 mm behandles som en nærtliggende bredde ved opslag efter 890 mm; før bestilling skal den konkrete bredde og undervogn bekræftes. Koderne er understøttet af TAGEX's Grimme-referencer, men konkret modelkompatibilitet er ubekræftet. Eksisterende 30″-bælter til Case IH, New Holland og John Deere bruges ikke som match på mål alene.

Den komplette Grimme-tabel fra AgriTracks erstatter de foreløbige målbaserede opslag. Tabellen indeholder 24 modeltilknytninger fordelt på syv modeller og seks eksisterende bæltekoder. Tabellen er en særskilt kilde fra TAGEX og Trackman. De tidligere oplyste maskinmål og de særskilte katalogmål bevares, også hvor de afviger.

### Claas Xerion

De generiske Claas-modelvalg TERRATRAC og Traktor / XERION er erstattet af fem konkrete Xerion-modeller fra AgriTracks med 11 modeltilknytninger. TAGEX-opslag som LEXION 480 TERRA-TRAC og katalogets oprindelige teknikdata bevares. [Modeltilknytninger](data/claas-xerion-reference.json)

## Klar til gennemgang før publicering

Udgivelseskandidaten bygger på seneste `main` (`08c2c6c`) og de samlede katalogrettelser i PR #4. Kontrollen af både `catalog.json` og webshoppens indlejrede katalog viste alle 177 oprindelige rækker med samme priser, produktbilleder og tekniske felter. Checkout-scriptet, Scandi Admin-konfigurationen, designet og logoaktiverne er bevaret.

Fire Chromium-tests bestod på webshoppens faktiske indgang over HTTP. De dækker maskin- og nummersøgning, dimensionsvalg, produktvisning, DKK/EUR, dansk og engelsk logo og forside, kurv og adgang til checkout. Katalogkontrollen omfatter alle leverandør-ID'er og modelrettelser for Grimme, Claas Xerion og Krone. Testen af checkout stopper ved kurvens bestillingsknap og sender ingen ordrer.

GitHub Pages udgiver fra `main`. Ejerens slutgodkendelse skal foreligge før sammenfletning af PR #4.
