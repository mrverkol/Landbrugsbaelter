const mail = '<a href="mailto:mail@scanditrade.dk">mail@scanditrade.dk</a>';
const phone = '<a href="tel:+4575299111">+45 75 29 91 11</a>';
const address = country => `SCANDI Trade ApS<br>Skodsbolvej 1A, Aadum<br>6880 Tarm, ${country}`;
const supplier = country => `${address(country)}<br>CVR/VAT DK33150970<br>${phone}<br>${mail}`;
const warrantyFiles = [
  ['tagex-friction-drive.pdf', 'TAGEX – Friction Drive'],
  ['tagex-positive-drive.pdf', 'TAGEX – Positive Drive'],
  ['trackman-agricultural-track.pdf', 'Trackman – Agricultural Track Limited Warranty']
];
const downloads = label => `<ul>${warrantyFiles.map(([file, name]) =>
  `<li><a href="/garanti/${file}" download>${label} ${name} (PDF)</a></li>`
).join('')}</ul>`;

const content = {
  da: {
    contact: ['kontakt', 'Kontakt', 'Kontakt SCANDI Trade ApS for hjælp til at finde det rigtige gummibælte.',
      `<p>${supplier('Danmark')}</p><p>Oplys gerne maskinmærke, model, serienummer og bæltemål eller varenummer.</p>`],
    about: ['om-os', 'Om os', 'AgriTracks drives af SCANDI Trade ApS i Tarm.',
      `<p>Vi sælger gummibælter til traktorer og mejetærskere. Vi hjælper med at identificere den rigtige reservedel, også hvis du ikke finder den i webshoppen. Vi har adgang til reservedelskataloger og leverer fra europæiske centrallagre.</p><p>Ring på ${phone} eller skriv til ${mail}.</p>`],
    delivery: ['levering-og-retur', 'Levering og retur', 'Se forventet leveringstid, fragtpriser og oplysninger om retur.',
      `<h2>Levering</h2><p>Forventet leveringstid er 1–5 hverdage, afhængigt af varen og lagerstatus. Levering til udlandet kan tage længere tid, blandt andet ved toldbehandling.</p><p>Fragt ekskl. moms koster 2.250 DKK / 300 EUR for ét bælte og 3.750 DKK / 500 EUR for to eller flere. Fragt og gældende moms vises inden bestilling. Kontakt os om leveringsadresser uden for EU.</p>
      <h2>Retur</h2><p>For erhvervskunder kræver retur af korrekt leverede varer forudgående aftale. Privatkunder har som udgangspunkt 14 dages fortrydelsesret fra modtagelsen. Giv besked på ${mail} inden fristen og returnér varen senest 14 dage efter din meddelelse.</p><p>${address('Danmark')}</p>`],
    privacy: ['privatliv', 'Privatliv', 'SCANDI Trade ApS er dataansvarlig for personoplysninger knyttet til AgriTracks.',
      `<h2>Oplysninger vi behandler</h2><p>Vi behandler kontakt-, konto-, leverings- og ordreoplysninger for at besvare henvendelser, administrere konti, gennemføre køb og leverancer samt håndtere kundeservice og bogføring. Vi bruger oplysningerne til at indgå og opfylde aftaler og til at opfylde vores retlige forpligtelser, eksempelvis ved bogføring.</p>
      <h2>Modtagere og opbevaring</h2><p>Oplysninger kan deles med transportører og de tjenester, der driver webshoppen, kunde- og ordresystemet og udsender ordrebekræftelser. Vi opbevarer oplysninger, så længe de er nødvendige til formålet eller kræves efter lovgivningen.</p>
      <h2>Dine rettigheder</h2><p>Kontakt os på ${mail} om indsigt, rettelse, sletning, begrænsning, indsigelse og dataportabilitet, hvor det er relevant. Du kan klage til <a href="https://www.datatilsynet.dk/">Datatilsynet</a>.</p><p>${supplier('Danmark')}</p>`],
    cookies: ['cookies', 'Cookies', 'Sådan bruger AgriTracks lokal lagring i din browser.',
      `<p>Webshoppen gemmer dine valgte sprog- og valutaindstillinger lokalt i browseren. Ved login gemmes en sessionsnøgle til kontokundeadgangen i browserens sessionslager. Den fjernes ved udlogning og gemmes normalt kun, mens fanen er åben.</p><p>Sprog og valuta gemmes lokalt, indtil du ændrer indstillingerne eller sletter webstedsdata. Du kan fjerne dem i browserens indstillinger. Ved automatisk sprogvalg bruger webshoppen dit land, som GeoJS anslår ud fra din IP-adresse.</p>`],
    terms: ['handelsbetingelser', 'Handelsbetingelser', 'Handelsbetingelser for køb på AgriTracks.',
      `<h2>Sælger</h2><p>${supplier('Danmark')}</p><h2>Priser og betaling</h2><p>Varepriser vises i DKK eller EUR ekskl. moms. Samlet pris med fragt og gældende moms vises inden bestilling. Vi sender en faktura med betalingsoplysninger. Betaling sker via bankoverførsel.</p>
      <h2>Levering, retur og reklamation</h2><p>Se <a href="/da/levering-og-retur/">Levering og retur</a> for leveringstid, fragt og returvilkår. Kontakt os på ${mail}, hvis der er en fejl ved varen. Forbrugere har som udgangspunkt to års reklamationsret efter købeloven. Leverandørernes vilkår findes under <a href="/da/garantibestemmelser/">Garantibestemmelser</a>.</p><p>Kontrollér maskinmodel, serienummer og bæltemål ved bestilling.</p>`],
    warranty: ['garantibestemmelser', 'Garantibestemmelser', 'Hent garantibestemmelserne for dit gummibælte. Dokumenterne er på engelsk.',
      downloads('Download')]
  },
  en: {
    contact: ['contact', 'Contact', 'Contact SCANDI Trade ApS for help finding the right rubber track.',
      `<p>${supplier('Denmark')}</p><p>Please include the machine make, model, serial number and track dimensions or part number.</p>`],
    about: ['about', 'About us', 'AgriTracks is operated by SCANDI Trade ApS in Tarm, Denmark.',
      `<p>We supply rubber tracks for tractors and combine harvesters. We can help identify the right replacement part, including parts you cannot find in the shop. We have access to parts catalogues and ship from European distribution centres.</p><p>Call ${phone} or email ${mail}.</p>`],
    delivery: ['delivery-and-returns', 'Delivery and returns', 'See estimated delivery times, shipping charges and return information.',
      `<h2>Delivery</h2><p>Estimated delivery takes 1–5 working days, depending on the product and stock. International orders may take longer, including time for customs clearance.</p><p>Shipping excluding VAT costs DKK 2,250 / EUR 300 for one track or DKK 3,750 / EUR 500 for two or more. Shipping and applicable VAT are shown before ordering. Contact us about delivery addresses outside the EU.</p>
      <h2>Returns</h2><p>Business customers must agree returns of correctly supplied goods with us in advance. Consumers generally have 14 days from delivery to withdraw. Notify us at ${mail} within that period and return the goods within 14 days of giving notice.</p><p>${address('Denmark')}</p>`],
    privacy: ['privacy', 'Privacy', 'SCANDI Trade ApS is the controller for personal data relating to AgriTracks.',
      `<h2>Information we process</h2><p>We use contact, account, delivery and order information to respond to enquiries, manage accounts, fulfil orders and deliveries, provide customer support and keep accounting records. We process this information to enter into and perform contracts and to meet legal obligations, including accounting requirements.</p>
      <h2>Recipients and retention</h2><p>Information may be shared with carriers and service providers that operate the shop and customer and order systems or send order confirmations. We retain information for as long as necessary for its purpose or as required by law.</p>
      <h2>Your rights</h2><p>Email ${mail} about access, rectification, erasure, restriction, objection or data portability where applicable. You can lodge a complaint with the <a href="https://www.datatilsynet.dk/english">Danish Data Protection Agency</a>.</p><p>${supplier('Denmark')}</p>`],
    cookies: ['cookies', 'Cookies', 'How AgriTracks uses local storage in your browser.',
      `<p>The shop stores your selected language and currency locally in the browser. When you sign in to a customer account, the browser stores a session token in session storage. It is removed when you sign out and normally lasts only while the tab is open.</p><p>Language and currency preferences stay in your browser until you change them or clear site data. You can remove this data in your browser settings. For automatic language selection, the shop uses the country GeoJS estimates from your IP address.</p>`],
    terms: ['terms-of-sale', 'Terms of sale', 'Terms of sale for orders placed with AgriTracks.',
      `<h2>Seller</h2><p>${supplier('Denmark')}</p><h2>Prices and payment</h2><p>Product prices are shown in DKK or EUR excluding VAT. The total including shipping and applicable VAT is shown before ordering. We send an invoice with payment instructions. Payment is by bank transfer.</p>
      <h2>Delivery, returns and complaints</h2><p>See <a href="/en/delivery-and-returns/">Delivery and returns</a> for delivery estimates, charges and return terms. Contact ${mail} if there is a defect. Consumers generally have a two-year right to complain under Danish sale of goods law. Supplier terms are available under <a href="/en/warranty/">Warranty terms</a>.</p><p>Please check the machine model, serial number and track dimensions before ordering.</p>`],
    warranty: ['warranty', 'Warranty terms', 'Download the supplier warranty terms for your rubber track.',
      downloads('Download')]
  }
};

export const informationPages = language => Object.entries(content[language]).map(
  ([key, [, title, description, body]]) => [`shop-info:${key}`, { title, description, body, kind: 'information' }]
);

export const informationSlug = (language, key) => content[language][key.slice('shop-info:'.length)][0];

export function informationNav(language, className = 'shop-information') {
  const heading = language === 'da' ? 'Webshopinformation' : 'Shop information';
  const links = Object.values(content[language]).map(([slug, title]) => `<a href="/${language}/${slug}/">${title}</a>`);
  return `<nav class="${className}" lang="${language}" aria-label="${heading}">${links.join('')}</nav>`;
}
