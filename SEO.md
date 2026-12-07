# Søgesynlighed for AgriTracks

Agritracks.eu udgiver statiske katalog-, produkt- og guidesider på dansk og engelsk via den eksisterende GitHub Pages-udgivelse fra main. Den almindelige webshop på / håndterer stadig søgning, kurv, login og bestilling. En statisk vare viser et link direkte til den samme vare i webshoppen via katalog-ID. Ukendte sidestier giver 404.

## Katalog og udgivelse

`scripts/build-seo.mjs` bruger kataloget i den publicerede `index.html` samt dens eksisterende gruppering, priskurs og maskintilknytning. Der er 177 kildeposter og 87 salgsvaregrupper. Kataloget, checkout og Scandi Admin kræver ingen ny datakilde eller konfiguration. Grimme og Claas Xerion bruger de eksisterende referencer. Krone-referencen har ingen bekræftet varetilknytning og genererer derfor ingen kompatibilitetslandingssider.

Efter en ændring af det aktive katalog, fitment, kurs eller skabelon:

1. Kør `node scripts/build-seo.mjs .` med Node.js 22. Fjern eventuelle udgåede genererede filer, som `--check` rapporterer. Ved varige URL-ændringer skal udgåede produkt-URL'er have en konkret efterfølger, hvor den findes. Bevar URL-nøgler ved almindelig ajourføring.
2. Kør `node scripts/build-seo.mjs . --check`, `python3 scripts/check-seo.py` og `npm test`.
3. Medtag de genererede `da/`, `en/`, `sitemap.xml`, `robots.txt` og den genererede `seo-assets/storefront.css` i samme pull request som kilden. Katalog og søgeresultater udgives samlet ved merge til main. Kontrollér statuskoder og sitemap på domænet efter Pages-udgivelsen.
4. Ved tilbagerulning bruges revert af den relevante udgivelsescommit.

URL'er tager udgangspunkt i sprog og en produktnøgle med producent, varenummer og katalog-ID. Sprogversionerne er selvkanoniske og knyttet sammen via gensidig hreflang. Kategorier afspejler dokumenterede maskintilknytninger, bælteproducenter og mål. Netpriser i EUR og DKK vises i samme HTML. Strukturerede tilbud har en EUR-prisspecifikation ekskl. moms og bruger ingen Schema.org-lagerstatus for leverandøroplysninger.

## Katalogsidernes design og mål

Katalog, produktsider, guider og informationssider bruger webshoppens CSS, sproglogo, forsidebanner og informationslinks. Webshoppens CSS forbliver indlejret i `index.html` til offlinebrug. Generatoren udgiver en kopi til de statiske sider, og `seo-assets/catalog.css` definerer de katalogspecifikke komponenter.

Generatoren genbruger webshoppens dimensionsformat og beregner hele tommer fra det viste millimetermål med 25,4 mm pr. tomme. Dimensions-URL'er bruger fortsat de oprindelige millimeternøgler. `scripts/check-seo.py` kontrollerer målene i statisk HTML og metadata samt at de lokale sideaktiver findes.

## Søgetjenester

- Den offentlige sitemap er https://agritracks.eu/sitemap.xml. Registrér den på den verificerede domæneegenskab i Google Search Console og Bing Webmaster Tools. Inspicér først en sprogside, en maskinside og en vare.
- Robots-filen tillader crawl af offentlige sider, herunder Googlebot, Bingbot og OAI-SearchBot. Den tidligere 404 på robots-filen medførte ingen eksplicitte begrænsninger. Denne udgivelse tilføjer ingen særregel for træningscrawlere. Google Search bruger almindelig SEO til AI-funktionerne, og Google beskriver ingen anvendelse af llms.txt til dette formål.
- Ved aktivering af IndexNow publiceres en domænenøgle som tekstfil på samme værtsnavn. Indsend derefter nye, ændrede eller udgåede adresser til IndexNow. Registrering i Bing Webmaster Tools kan bruges til at følge indsendelser.
- Merchant Center kræver for relevante EU-markeder en feedpris inkl. moms, der matcher landingssiden. Webshoppen viser netpriser og beregner moms ved bestilling. Aktivér først feed efter afklaring af målmarked, forretningsvilkår og synlig bruttopris. SEO-siderne forudsætter intet annonceringsbudget.
- Der er ikke fundet en GA-tag på den tidligere forside. Tilføj først samme målings-ID på begge sprog efter verifikation af ejerskab og eksisterende samtykkeopsætning. Brug Search Console og Bing til land, side, søgeord, visninger og klik. Registrér en basislinje inden indsendelse. Følg indeksering og spørgsmål om konkrete modeller, varenumre og dimensioner de næste 4–8 uger, og registrér AI-henvisningstrafik og citerede URL'er, hvor de kan måles.
- Et redaktionelt link fra en relevant landbrugs- eller undervognsside på scanditrade.dk kan føre til den tilsvarende AgriTracks-kategori. Ændringer på det andet domæne hører til en særskilt godkendelse.

## Genbrug

Brug samme mønster i Bolte og Bøsninger, Dæk og Bælter og EX-bolt. Hver shops adapter leverer stabile produkt-ID'er, variantpris, dokumenterede relationer og egne URL'er. Tilpas katalogadapter, oversættelser, identitetsregler, domæne og publicering. Genbrug genereringen af HTML, canonical, hreflang, sitemap, metadata, JSON-LD og tests af de publicerede links. Flyt fælles funktioner til en delt komponent, når mindst to shops har verificeret den samme grænseflade.

- [Google Search Central om AI-funktioner](https://developers.google.com/search/docs/appearance/ai-features)
- [Bing Webmaster Guidelines](https://www.bing.com/webmasters/help/webmaster-guidelines-30fba23a)
- [OpenAI om søge- og træningscrawlere](https://developers.openai.com/api/docs/bots)
- [IndexNow-dokumentation](https://www.indexnow.org/en_gb/documentation)
- [Merchant Center om moms](https://support.google.com/merchants/answer/7052209)

## Dansk og engelsk kontrol af svar og synlighed

Brug faste spørgsmål og gem dato, sprog, land, søgetjeneste, svar og kilde-URL. Kontrollér både om AgriTracks citeres, og om svaret gengiver varenummer, mål og vilkår korrekt.

| Emne | Dansk | Engelsk |
| --- | --- | --- |
| Maskine | Hvilke gummibælter passer til John Deere 8RT? | Which rubber tracks fit John Deere 8RT? |
| Mål | Hvordan omregner jeg 635 millimeter til tommer? | How wide is a 635 mm agricultural track in inches? |
| Varenummer | Hvor finder jeg TAGEX 9400268? | Where can I find TAGEX 9400268? |
| Fragt | Hvad koster fragt af to landbrugsbælter fra AgriTracks? | What does shipping two agricultural tracks from AgriTracks cost? |
| Garanti | Hvor finder jeg TAGEX’ og Trackmans garantibestemmelser? | Where can I find the TAGEX and Trackman warranty terms? |

Brug tilsvarende dato- og landefiltre ved sammenligning af indeksering, klik og visninger i Search Console og Bing Webmaster Tools. Supplér med Bing AI Performance, hvor ejendommen har adgang. Brug eksisterende godkendt analytics til henvisninger og konverteringer, hvor data findes. AI-svar kan variere, og henvisninger kan mangle synlig kilde.

Ved produktændringer genbruger tabellerne de eksisterende katalogrelationer. Publicér kataloggeneratorens output sammen med ændringen. Brug Googles Rich Results Test til et udvalg af produktsider og Schema Markup Validator til side- og virksomhedsrelationer. Særskilte feeds, IndexNow og llms.txt kræver et dokumenteret formål og en vedligeholdelsesproces. Den eksisterende crawlerpolitik bruges fortsat.
