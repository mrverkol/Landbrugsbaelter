// Loaded by the catalog after its existing basket elements.
(() => {
  const config = document.querySelector('meta[name="agritracks-checkout-api"]');
  if (!config?.content) return;
  const base = new URL(config.content);
  if (base.protocol !== 'https:') return;
  const basketPanel = document.getElementById('basket');
  const language = () => document.documentElement.lang === 'da' ? 'da' : 'en';
  const words = (da, en) => language() === 'da' ? da : en;
  let token = '';
  let account = null;
  let orderReference;
  let orderSignature;
  let busy = false;

  async function post(path, input) {
    const response = await fetch(new URL(path, base), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input), signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) throw new Error('Request failed');
    return response.json();
  }

  const dialog = document.createElement('dialog');
  dialog.style.maxWidth = 'min(94vw, 36rem)';
  dialog.style.maxHeight = '90vh';
  document.body.append(dialog);

  function add(tag, text, parent = dialog) {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  }

  function field(form, name, label, value = '', required = true) {
    const input = document.createElement('input');
    input.name = name;
    input.value = value ?? '';
    input.required = required;
    input.maxLength = 200;
    input.type = ['email', 'password'].includes(name) ? name : 'text';
    add('label', label, form).append(input);
    return input;
  }

  function reset(title) {
    dialog.replaceChildren();
    add('h2', title);
    const close = add('button', words('Luk', 'Close'));
    close.onclick = () => dialog.close();
    if (!dialog.open) dialog.showModal();
  }

  function send(form, label, handler) {
    const button = add('button', label, form);
    button.type = 'submit';
    const status = add('p', '', form);
    status.setAttribute('role', 'status');
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      button.disabled = true;
      status.textContent = '';
      try {
        await handler(Object.fromEntries(new FormData(form)), status);
      } catch {
        status.textContent = words('Kunne ikke gennemføre. Kontrollér oplysningerne, og prøv igen.', 'The request failed. Check your details and try again.');
      } finally {
        busy = false;
        button.disabled = false;
      }
    };
  }

  const labels = [
    ['company', 'Virksomhed', 'Company'], ['cvr', 'CVR- eller momsnummer', 'Company or VAT number'],
    ['contact', 'Kontaktperson', 'Contact person'], ['email', 'E-mail', 'Email'], ['phone', 'Telefon', 'Telephone'],
    ['address', 'Adresse', 'Address'], ['postal', 'Postnummer', 'Postal code'], ['city', 'By', 'City'], ['country', 'Leveringsland (landekode, fx DK)', 'Delivery country (country code, e.g. DK)']
  ];

  function login() {
    reset(words('Kontokunde', 'Account customer'));
    if (account) {
      add('p', account.company);
      const form = add('form', '');
      send(form, words('Log ud', 'Sign out'), async () => {
        await post('/api/account/logout', { token });
        token = '';
        account = null;
        dialog.close();
      });
      return;
    }
    const form = add('form', '');
    field(form, 'email', 'E-mail');
    field(form, 'password', words('Adgangskode', 'Password')).autocomplete = 'current-password';
    send(form, words('Log ind', 'Sign in'), async input => {
      const result = await post('/api/account/login', input);
      const session = await post('/api/account/session', { token: result.token });
      if (!session.customer) throw new Error('Account not found');
      token = result.token;
      account = { ...session.customer, cvr: session.customer.registration_no ?? session.customer.cvr ?? '' };
      login();
    });
  }

  function application() {
      reset(words('Ansøg om konto', 'Apply for an account'));
      const form = add('form', '');
      for (const [key, da, en] of labels.filter(([key]) => key !== 'country')) {
        const control = field(form, key, key === 'cvr' ? words('Dansk CVR-nummer', 'Danish company registration number') : words(da, en));
        if (key === 'cvr') { control.pattern = '[0-9]{8}'; control.inputMode = 'numeric'; }
      }
      const type = document.createElement('select');
      type.name = 'businessType';
      type.required = true;
      type.add(new Option(words('Vælg virksomhedstype', 'Select business type'), ''));
      type.add(new Option(words('Værksted', 'Workshop'), 'værksted'));
      type.add(new Option(words('Forhandler', 'Dealer'), 'forhandler'));
      add('label', words('Virksomhedstype', 'Business type'), form).append(type);
      send(form, words('Send ansøgning', 'Submit application'), async (input, status) => {
        await post('/api/account/application', input);
        status.textContent = words('Din ansøgning er modtaget.', 'Your application has been received.');
      });
  }

  async function checkout() {
    reset(words('Bestilling', 'Checkout'));
    const status = add('p', words('Henter ordresum …', 'Loading order total …'));
    const items = Array.from(basket, ([id, quantity]) => {
      const product = rows.find(row => String(row.tagex_id) === String(id));
      return { id: String(product?.preferred_source_id ?? id), quantity };
    });
    const input = { items, currency: document.getElementById('currency').value, token, language: language() };
    const form = add('form', '');
    for (const [key, da, en] of labels) {
      const control = field(form, key, words(da, en), account?.[key] ?? (key === 'country' && language() === 'da' ? 'DK' : ''), key !== 'cvr');
      if (account && ['company', 'email', 'cvr'].includes(key)) control.readOnly = true;
    }
    status.remove();
    send(form, words('Gennemse bestilling', 'Review order'), async (customer, message) => {
      const quote = await post('/api/quote', { ...input, country: customer.country, cvr: customer.cvr });
      if (quote.totalIncludingVat === null) {
        message.textContent = words('Ved levering i EU skal du angive landekoden (fx DE) og et gyldigt EU-momsnummer med landekode. Kontakt os, hvis nummeret ikke kan verificeres, eller leveringen er uden for EU.', 'For EU delivery, enter the country code (e.g. DE) and a valid EU VAT number with its country prefix. Contact us if verification fails or delivery is outside the EU.');
        return;
      }
      if (!dialog.open) return;
      reset(words('Gennemse din bestilling', 'Review your order'));
      const back = add('button', words('Ret oplysninger', 'Edit details'));
      back.onclick = () => { dialog.replaceChildren(); add('h2', words('Bestilling', 'Checkout')); dialog.append(form); };
      const details = add('p', Object.values(customer).filter(Boolean).join(' · '));
      details.className = 'ag-order-address';
      const money = cents => new Intl.NumberFormat(language(), { style: 'currency', currency: input.currency }).format(cents / 100);
      const table = add('table', '');
      const headings = table.createTHead().insertRow();
      for (const label of [words('Varenummer', 'Part number'), words('Antal', 'Quantity'), words('Stykpris', 'Unit price'), words('Beløb', 'Amount')]) add('th', label, headings);
      const body = table.createTBody();
      for (const line of quote.lines) {
        const row = body.insertRow();
        for (const value of [line.number, line.quantity, money(line.unitCents), money(line.lineCents)]) add('td', value, row);
      }
      const summary = add('dl', '');
      summary.className = 'ag-order-summary';
      for (const [label, cents] of [
        [words('Varer ekskl. moms', 'Items excluding VAT'), quote.subtotal],
        [words('Fragt ekskl. moms', 'Shipping excluding VAT'), quote.shipping],
        [words('Moms', 'VAT'), quote.vat],
        [words('I alt inkl. moms', 'Total including VAT'), quote.totalIncludingVat]
      ]) {
        add('dt', label, summary);
        add('dd', money(cents), summary);
      }
      add('p', words('Vi sender en faktura med betalingsoplysninger. Betaling sker via bankoverførsel.',
        'We will send an invoice with payment details. Payment is by bank transfer.'));
      const confirm = add('form', '');
      send(confirm, words('Afgiv bestilling', 'Place order'), async (_fields, message) => {
        const draft = { ...input, customer, expectedTotalIncludingVat: quote.totalIncludingVat };
      const signature = JSON.stringify(draft);
      if (signature !== orderSignature) {
        orderReference = crypto.randomUUID();
        orderSignature = signature;
      }
      const result = await post('/api/orders', { ...draft, id: orderReference });
      message.textContent = words('Ordre modtaget ', 'Order received ') + result.id;
      if (!result.confirmationSent) {
        message.textContent += words('. E-mailbekræftelsen afventer.', '. Email confirmation is pending.');
        return;
      }
      orderSignature = null;
      basket.clear();
      renderBasket();
      reset(words('Ordre modtaget', 'Order received'));
      add('p', result.id);
      add('p', result.paymentNotice);
      });
    });
  }

  const style = document.createElement('style');
  style.textContent = `
    .ag-checkout {border:0;border-radius:14px;padding:24px;width:100%;color:#102452;box-shadow:0 18px 65px #071c4933}
    .ag-checkout::backdrop{background:#071c4966}
    .ag-checkout input,.ag-checkout select{margin-bottom:10px}
    .ag-header-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px}
    header .ag-header-actions #basket-toggle{position:static;float:none}
    @media(max-width:650px){.ag-header-actions{width:100%;justify-content:flex-start}}
    .ag-checkout form button{margin-top:12px}
    .ag-checkout table{width:100%;border-collapse:collapse}
    .ag-checkout th,.ag-checkout td{padding:8px;border-bottom:1px solid #dce3ee;text-align:left}
    .ag-order-summary{display:grid;grid-template-columns:1fr auto;gap:8px;padding:14px;background:#eef3fa}
    .ag-order-summary dd{margin:0;text-align:right}
    .ag-order-summary dt:last-of-type,.ag-order-summary dd:last-of-type{font-weight:800;font-size:1.1em}
    .ag-order-address{padding:12px;background:#eef3fa}
    #product-view .purchase-row button.ag-added{background:#177245;color:white}
  `;
  document.head.append(style);
  dialog.classList.add('ag-checkout');
  document.addEventListener('click', event => {
    const button = event.target.closest('#product-view .purchase-row button');
    if (button) button.classList.add('ag-added');
  });

  function updateBasket() {
    if (!basket.size || basketPanel.querySelector('[data-order-checkout]')) return;
    const orderable = Array.from(basket.keys()).every(id => {
      const product = rows.find(row => String(row.tagex_id) === String(id));
      return product?.price_eur > 0 && product.availability === 'available';
    });
    if (!orderable) return;
    basketPanel.querySelector('a[href^="mailto:"]')?.remove();
    const heading = basketPanel.querySelector('h2');
    if (heading) heading.textContent = words('Indkøbskurv', 'Shopping basket');
    if (heading?.nextElementSibling?.tagName === 'P') heading.nextElementSibling.remove();
    const button = add('button', words('Gå til bestilling', 'Proceed to checkout'), basketPanel);
    button.dataset.orderCheckout = '';
    button.onclick = checkout;
  }

  const actions = add('div', '', document.querySelector('header'));
  actions.className = 'ag-header-actions';
  const accountButton = add('button', '', actions);
  const applicationButton = add('button', '', actions);
  accountButton.onclick = login;
  applicationButton.onclick = application;
  actions.append(document.getElementById('basket-toggle'));

  function updateHeaderLanguage() {
    accountButton.textContent = words('Kontokunde-login', 'Account login');
    applicationButton.textContent = words('Ansøg om kontokundeordning', 'Apply for a trade account');
  }
  new MutationObserver(updateHeaderLanguage).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  updateHeaderLanguage();
  new MutationObserver(updateBasket).observe(basketPanel, { childList: true });
  updateBasket();
})();
