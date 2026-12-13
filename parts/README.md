# Mejetærskerdele.dk · teknisk status 13. december 2026

Isoleret katalog på grenen mejetaerskerdele/katalog fra Landbrugsbaelter a13f651. Ingen ændring af main, AgriTracks, betaling, DNS, kundedata eller Render. Samme kildearkiv giver genbrug af scripts/import_tagex.py, logo og forsidefoto. Udgiv kun godkendte byggeartefakter for egen kanal. Råfiler, rapport, priser og kontooplysninger må aldrig placeres i offentlig rod.

## Afstemning

TAGEX https://landmaschinenshop.tagex.de/sitemap.xml henviser til artikler og kategorier. XML er et indeks uden lager og handelsvilkår. Der er 226 kategoriadresser inkl. seks numeriske. 74 mærke-/øvrige indgange for de fire nye grupper blev læst på 248 listesider. 5.156 forskellige artikel-ID'er, hvoraf 209 har numeriske detaljelinks uden kategori. 133 matches med AgriTracks-kilder fra catalog.json (177 rækker inkl. varianter). Også 45461, 45462, 45468 og 45469 er John Deere-bælter ifølge varekort. Undersøg dem separat før evt. tilføjelse til AgriTracks.

5.016 unikke listevarer og tre yderligere varer fra detaljesider (39277 SDF, 44961 og 44962 Dronningborg) giver 5.019 forskellige bestillingsnumre. Remme 2.935, kæder 1.939, kædehjul 86, transportbånd 59. 4.430 markeret tilgængelige, 586 kontakt, tre uden listestatus. Ingen antal bekræftet. 5.003 billedhenvisninger uden fuld billedkontrol. 82 vægte, 28 varer med modeldata fra stikprøver. Mærke alene er aldrig dokumentation for model. Reference fra varetitel er til sammenligning. Leverandør-ID, SKU og reference er adskilt.

## Drift og kontrol

Installer requests, beautifulsoup4 og playwright. Fra parts køres python sync.py RAW OUT 0. Brug en ny privat RAW og OUT pr. kørsel. Udpak den arkiverede ZIP i RAW for reproduktion uden nyt opslag. Sidste argument angiver maksimalt antal ekstra detaljekald. Genstart med samme RAW for fortsættelse. Valgfri argumenter efter budget er en JSON-fil med rettelser pr. ID og den tidligere ids.json. Manglende ID'er kræver kontrol, aldrig automatisk sletning. Kør python test_catalog.py RAW og CHROMIUM_PATH=/sti/til/chromium python test_preview.py OUT/Mejetaerskerdele.html. På snapshot bestod to identiske byg, konfliktfri SKU-kontrol, manuelle rettelser, udgået-ID-markering, prisberegning med syntetiske vilkår, afvisning uden godkendelse, 56 afskærmede SEO-udkast og Chromium 390/1366 px med eksterne billeder blokeret.

## Beslutninger og resterende arbejde

Ingen dokumenteret officiel handelsintegration fundet i åbent katalog. Bed TAGEX om produktfeed med ændringsdato, maskintabel, OEM, vægt, emballagemål, prisgrundlag, kundeaftale, beholdning, levering, udgåede numre og brugsret til billeder/tegninger. Afklar belastning og automatiseringsvilkår. To daglige listekørsler er teknisk mulige, men 5.019 enkeltopslag med to sekunders pause tager mindst 2 t 47 min pr. runde. Foretræk ændringsfeed, cache og godkendt versionsskift. Ingen tidsplan aktiveret.

Design, kurv og valg af sprog/valuta er lokal preview. Testbilleder hentes direkte fra TAGEX. Handelsvilkår, informationssider, produktspecifikke tekster, indeksering og Merchant-feed mangler. Kun isoleret beregning i trade.py. Godkend prisgrundlag, faktorer, fragt og Winfinans-mapping før handel. Genbrug Scandi Admin via særskilt shopnøgle og servertilslutning med egne vilkår og ingen implicit kredit. Hold agritracks-orders og agritracks-checkout på deres nuværende gren urørt. Planlæg separat ordrekilde med idempotente overførsler, Stripe-webhook, kreditkontrol, momsvalidering, Winfinans og afsendermærket mail. Mangler integrationstest samt endelig domæne- og lanceringsgodkendelse.
