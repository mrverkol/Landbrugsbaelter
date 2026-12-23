// Loaded by the catalog after its existing basket elements.
(() => {
  const config = document.querySelector('meta[name="agritracks-checkout-api"]');
  if (!config?.content) return;
  const base = new URL(config.content);
  if (base.protocol !== 'https:') return;
  const basketPanel = document.getElementById('basket');
  const language = () => document.documentElement.lang === 'da' ? 'da' : 'en';
  const words = (da, en) => language() === 'da' ? da : en;
  const sessionKey = 'agritracks-account-session';
  let token = '';
  try { token = sessionStorage.getItem(sessionKey) || ''; } catch {}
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

// SCANDI customer panel v1. Keep this function identical across storefronts.
async function scandiPanel(host, en, request) {
  const t = (da,gb) => en ? gb : da;
  const locale = en ? 'en-GB' : 'da-DK';
  const root = host.shadowRoot || host.attachShadow({mode:'open'});
  const panel = document.createElement('section');
  root.replaceChildren(panel);
  function add(parent,tag,value='') {
    const node=document.createElement(tag);
    node.textContent=value;
    parent.append(node);
    return node;
  }
  add(panel,'style',`
    section{font:14px/1.45 system-ui;color:#172e47;text-align:left;background:white;padding:12px;overflow-wrap:anywhere}
    h3{margin:18px 0 7px;font-size:16px;color:#073d70}h3:first-of-type{margin-top:0}
    p{margin:4px 0}article{padding:9px 0;border-bottom:1px solid #d6e0e9}
    input,select,button{box-sizing:border-box;font:inherit;width:100%;padding:8px;border:1px solid #9aafbf;border-radius:4px;background:white;color:inherit}
    label{display:block;margin:6px 0}button{background:#06467d;color:white;font-weight:600;cursor:pointer;margin:6px 0}
    button:disabled{opacity:.6}small{display:block;color:#475c70;font-size:13px}a{color:#06467d}
    strong{display:block}aside{background:#fff1d2;padding:8px;margin:6px 0}
  `);
  const loading=add(panel,'p',t('Henter konto…','Loading account…'));
  let data;
  try { data=await request('overview'); }
  catch {
    loading.textContent=t('Kontoen kunne ikke hentes. Prøv igen eller log ind på ny.','Unable to load account. Retry or sign in again.');
    return;
  }
  loading.remove();
  const {shops,orders,profile,department}=data;
  add(panel,'h3',t('Mine webshops og rabatter','My shops and discounts'));
  for(const shop of shops) {
    const row=add(panel,'article');
    add(row,'strong',shop.name);
    add(row,'span',shop.discount>0 ? shop.discount.toLocaleString(locale)+' % '+t('rabat','discount') : t('Standardpris','Standard price'));
  }
  add(panel,'h3',t('Ordrehistorik','Order history'));
  for(const shop of shops.filter(s=>s.unavailable))
    add(panel,'aside',shop.name+t(' – ordrer kunne ikke hentes.',' – orders unavailable.'));
  const filter=add(panel,'select');
  filter.setAttribute('aria-label',t('Filtrér efter webshop','Filter by shop'));
  filter.add(new Option(t('Alle webshops','All shops'),''));
  for(const shop of shops) filter.add(new Option(shop.name,shop.id));
  const list=add(panel,'div');
  const more=add(panel,'button',t('Vis flere','Show more'));
  more.type='button';
  let limit=5;
  function show() {
    list.replaceChildren();
    const rows=orders.filter(o=>!filter.value||filter.value===o.shop);
    const missing=shops.some(s=>s.unavailable&&(!filter.value||s.id===filter.value));
    if(!rows.length&&!missing) add(list,'p',t('Ingen ordrer endnu.','No orders yet.'));
    for(const o of rows.slice(0,limit)) {
      const row=add(list,'article');
      add(row,'strong',shops.find(s=>s.id===o.shop).name);
      const money=value=>(value/100).toLocaleString(locale,{style:'currency',currency:o.currency});
      const amount=Number.isSafeInteger(o.total) ? money(o.total)+t(' inkl. moms',' incl. VAT')
        : Number.isSafeInteger(o.totalExcludingVat) ? money(o.totalExcludingVat)+t(' ekskl. moms',' excl. VAT')
        : t('Beløb ikke registreret','Amount not recorded');
      add(row,'p',new Date(o.date).toLocaleDateString(locale,{timeZone:'Europe/Copenhagen'})+' · '+amount);
      const status=new Map([['paid',t('Betalt','Paid')],['credit_pending',t('Kreditordre','Credit order')],['pending',t('Afventer betaling','Awaiting payment')],['awaiting_invoice',t('Afventer faktura','Awaiting invoice')],['shipped',t('Afsendt','Shipped')]]);
      add(row,'small',(status.get(o.status)||o.status)+' · #'+o.id.slice(0,8)).title=o.id;
      if(o.reference) add(row,'small',t('Reference ','Reference ')+o.reference);
    }
    more.hidden=limit>=rows.length;
  }
  filter.onchange=()=>{limit=5;show()};
  more.onclick=()=>{limit+=10;show()};
  show();
  add(panel,'h3',t('Kontaktoplysninger','Contact details'));
  add(panel,'strong',[profile.company,profile.registration_no].filter(Boolean).join(' · '));
  add(panel,'p',data.user||profile.email);
  if(department) {
    add(panel,'p',[department.name,department.address,department.postal,department.city].join(' '));
    add(panel,'small',t('Hovedkontoen administrerer oplysningerne.','Managed by the main account.'));
    return;
  }
  if(data.manage) add(panel,'a',t('Administrér afdelinger','Manage departments')).href='https://scandi-admin.onrender.com/min-konto/afdelinger';
  add(panel,'small',t('Ændringer gælder for alle dine webshops.','Changes apply to all your shops.'));
  const form=add(panel,'form');
  for(const [key,label] of [['contact',t('Kontaktperson','Contact')],['phone',t('Telefon','Phone')],['address',t('Adresse','Address')],['postal',t('Postnummer','Postal code')],['city',t('By','City')]]) {
    const input=add(add(form,'label',label),'input');
    input.name=key; input.value=profile[key]||''; input.required=true; input.maxLength=200;
  }
  const save=add(form,'button',t('Gem oplysninger','Save details'));
  const message=add(form,'p');
  message.setAttribute('role','status');
  form.onsubmit=async event=>{
    event.preventDefault();
    save.disabled=true;
    message.textContent='';
    try {
      await request('profile',Object.fromEntries(new FormData(form)));
      message.textContent=t('Oplysningerne er gemt.','Details saved.');
    } catch { message.textContent=t('Kunne ikke gemme. Kontrollér felterne og dit login.','Unable to save. Check the fields and your login.'); }
    finally {save.disabled=false}
  };
}

  function login() {
    reset(words('Kontokunde', 'Account customer'));
    add('a',words('Fælles login · Skift webshop','Shared login · Switch shop')).href='https://scandi-admin.onrender.com/faelles-login';
    if (account) {
      add('p', account.company+(account.department?' · '+account.department.name:''));
      if(account.department)add('p',account.ordering_user.email+' · '+account.department.address);
      const open=add('button',words('Min konto og ordrer','My account and orders'));
      const signedIn=token;
      open.onclick=()=>{
        const host=document.createElement('div');
        open.replaceWith(host);
        scandiPanel(host,language()==='en',async (action,profile)=>{
          const result=await post('/api/account/'+action,{token:signedIn,profile});
          if(profile && token===signedIn) account={...result.customer,cvr:result.customer.registration_no};
          return result;
        });
      };
      const form = add('form', '');
      send(form, words('Log ud', 'Sign out'), async () => {
        await post('/api/account/logout', { token });
        token = '';
        account = null;
        try { sessionStorage.removeItem(sessionKey); } catch {}
        updateHeaderLanguage();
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
      try { sessionStorage.setItem(sessionKey, token); } catch {}
      updateHeaderLanguage();
      login();
    });
    const passwordButton = add('button', words('Opret eller nulstil adgangskode', 'Set or reset password'));
    passwordButton.onclick = requestPassword;
  }

  function requestPassword() {
    reset(words('Opret eller nulstil adgangskode', 'Set or reset password'));
    const form = add('form', '');
    field(form, 'email', 'E-mail').autocomplete = 'email';
    send(form, words('Send link', 'Send link'), async (input, status) => {
      await post('/api/account/forgot-password', input);
      status.textContent = words('Hvis kontoen har adgang til AgriTracks, sender vi et link på e-mail.',
        'If the account has access to AgriTracks, we will email a link.');
    });
  }

  function choosePassword(resetToken) {
    reset(words('Vælg adgangskode', 'Set your password'));
    const form = add('form', '');
    const password = field(form, 'password', words('Adgangskode (mindst 16 tegn)', 'Password (at least 16 characters)'));
    password.minLength = 16;
    password.autocomplete = 'new-password';
    send(form, words('Gem adgangskode', 'Save password'), async input => {
      await post('/api/account/reset-password', { token: resetToken, password: input.password });
      token = '';
      account = null;
      try { sessionStorage.removeItem(sessionKey); } catch {}
      updateHeaderLanguage();
      login();
      add('p', words('Adgangskoden er gemt. Log ind med din nye adgangskode.',
        'Your password has been saved. Sign in with your new password.'));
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
      const optional = !account && ['company','cvr'].includes(key);
      const control = field(form, key, words(da, en)+(optional?words(' (valgfrit for danske privatkunder)',' (optional for Danish private buyers)'):''), (account?.[key] || (['contact','phone'].includes(key)?account?.ordering_user?.[key]:null)) ?? (key === 'country' && language() === 'da' ? 'DK' : ''), !optional && key !== 'cvr');
      if (account && (account.department || ['company', 'email', 'cvr'].includes(key))) control.readOnly = true;
    }
    const reference=field(form,'customerReference',words('Deres reference / Indkøbsordrenummer','Your reference / Purchase order number'),'',!!account?.customer_reference_required);
    reference.maxLength=120;
    const deliveryLabels = [
      ['company', 'Firma eller modtager', 'Company or recipient', true],
      ['contact', 'Kontaktperson', 'Contact person', false],
      ['phone', 'Telefon', 'Phone', false],
      ['address', 'Leveringsadresse', 'Delivery street address', true],
      ['postal', 'Postnummer', 'Postal code', true],
      ['city', 'By', 'City', true],
      ['country', 'Leveringsland (landekode, fx DK)', 'Delivery country (country code, e.g. DK)', true]
    ];
    const shippingToggleLabel = document.createElement('label');
    shippingToggleLabel.className = 'ag-alternate-delivery-toggle';
    const shippingToggle = document.createElement('input');
    shippingToggle.type = 'checkbox';
    shippingToggleLabel.append(shippingToggle, document.createTextNode(' ' +
      words('Levering til anden adresse', 'Deliver to another address')));
    form.append(shippingToggleLabel);
    const shippingGroup = document.createElement('fieldset');
    shippingGroup.className = 'ag-delivery-fields';
    const legend = document.createElement('legend');
    legend.textContent = words('Anden leveringsadresse', 'Alternative delivery address');
    shippingGroup.append(legend);
    const deliveryControls = deliveryLabels.map(([key, da, en, required]) =>
      [key, field(shippingGroup, 'shipping' + key, words(da, en), '', required)]);
    if(account?.department){
      const d=account.department;
      const defaults={...d,company:d.recipient,contact:account.ordering_user.contact,phone:account.ordering_user.phone};
      for(const [key,control] of deliveryControls)control.value=defaults[key]||'';
      shippingToggle.checked=true;shippingToggle.disabled=true;
      legend.textContent=words('Levering til afdeling','Department delivery')+' · '+d.name;
    }
    form.append(shippingGroup);
    const updateShippingFields = () => {
      shippingGroup.hidden = !shippingToggle.checked;
      for (const [, control] of deliveryControls) control.disabled = !shippingToggle.checked;
    };
    shippingToggle.addEventListener('change', updateShippingFields);
    updateShippingFields();
    status.remove();
    send(form, words('Gennemse bestilling', 'Review order'), async (values, message) => {
      const customer = Object.fromEntries(labels.map(([key]) => [key, values[key] ?? '']));
      const customerReference=String(values.customerReference||'').trim();
      const shippingAddress = shippingToggle.checked
        ? Object.fromEntries(deliveryControls.map(([key]) => [key, values['shipping' + key] ?? '']))
        : null;
      const danish = value => /^(DK|DNK|Danmark|Denmark)$/i.test(value.trim());
      if ((!danish(customer.country) || !danish(shippingAddress?.country ?? customer.country)) &&
          (!customer.company.trim() || !customer.cvr.trim())) {
        message.textContent = words('Udlandsordrer kræver firma og momsnummer.', 'International orders require a company and VAT number.');
        return;
      }
      if(customer.cvr.trim() && !customer.company.trim()){
        message.textContent=words('Angiv firma ved køb med CVR.', 'Enter a company when providing a VAT number.');
        return;
      }
      const quote = await post('/api/quote', { ...input, country: customer.country, cvr: customer.cvr, shippingAddress });
      if (quote.totalIncludingVat === null) {
        message.textContent = words('Ved levering i EU skal du angive landekoden (fx DE) og et gyldigt EU-momsnummer med landekode. Kontakt os, hvis nummeret ikke kan verificeres, eller leveringen er uden for EU.', 'For EU delivery, enter the country code (e.g. DE) and a valid EU VAT number with its country prefix. Contact us if verification fails or delivery is outside the EU.');
        return;
      }
      if (!dialog.open) return;
      reset(words('Gennemse din bestilling', 'Review your order'));
      const back = add('button', words('Ret oplysninger', 'Edit details'));
      back.onclick = () => { dialog.replaceChildren(); add('h2', words('Bestilling', 'Checkout')); dialog.append(form); };
      const editShipping = add('button', shippingAddress
        ? words('Ret leveringsadresse', 'Edit delivery address')
        : words('Tilføj anden leveringsadresse', 'Add another delivery address'));
      editShipping.onclick = () => {
        dialog.replaceChildren();
        add('h2', words('Bestilling', 'Checkout'));
        dialog.append(form);
        shippingToggle.checked = true;
        updateShippingFields();
        deliveryControls[0][1].focus();
      };
      const details = add('div', '');
      details.className = 'ag-order-address';
      add('strong', words('Faktureringsadresse', 'Billing address'), details);
      add('p', Object.values(customer).filter(Boolean).join(' · '), details);
      if(customerReference)add('p',words('Deres reference: ','Your reference: ')+customerReference,details);
      add('strong', words('Leveringsadresse', 'Delivery address'), details);
      add('p', shippingAddress
        ? Object.values(shippingAddress).filter(Boolean).join(' · ')
        : [customer.company, customer.contact, customer.phone, customer.address,
           customer.postal, customer.city, customer.country].filter(Boolean).join(' · '), details);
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
        const draft = { ...input, customer, shippingAddress, customerReference, ...(account?.department?{departmentId:account.department.id}:{}), expectedTotalIncludingVat: quote.totalIncludingVat };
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
    .ag-alternate-delivery-toggle{display:flex;align-items:center;gap:10px;padding:12px;margin:10px 0;border:1px solid #c5d1e1;border-radius:7px;font-weight:700}
    .ag-alternate-delivery-toggle input{width:auto;margin:0}
    .ag-delivery-fields{border:1px solid #c5d1e1;border-radius:7px;padding:12px;margin:0 0 14px}
    .ag-delivery-fields[hidden]{display:none}
    .ag-delivery-fields legend{font-weight:700;padding:0 6px}
    .ag-order-address p{margin:6px 0 12px;line-height:1.5}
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

  const brandLogo = document.querySelector('header img.brand-logo');
  const danishLogo = { src: brandLogo.getAttribute('src'), alt: brandLogo.alt };
  const englishLogo = { src: 'data:image/jpeg;base64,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', alt: 'SCANDI Trade ApS – Agritrack Specialist' };

  function updateHeaderLanguage() {
    const logo = language() === 'da' ? danishLogo : englishLogo;
    if (brandLogo.getAttribute('src') !== logo.src) brandLogo.src = logo.src;
    brandLogo.alt = logo.alt;
    accountButton.textContent = account
      ? words('Kontokunde: ', 'Account: ') + account.company
      : words('Kontokunde-login', 'Account login');
    applicationButton.textContent = words('Ansøg om kontokundeordning', 'Apply for a trade account');
  }
  new MutationObserver(updateHeaderLanguage).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  updateHeaderLanguage();
  async function sharedLogin(hash) {
    const key='agritracks-sso-verifier';
    const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    history.replaceState(history.state,'',location.pathname+location.search);
    if(hash==='#scandi-start') {
      const verifier=hex(crypto.getRandomValues(new Uint8Array(32)));
      sessionStorage.setItem(key,verifier);
      const challenge=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
      location.replace('https://scandi-admin.onrender.com/faelles-login?shop=agritracks&challenge='+challenge);
      return;
    }
    const verifier=sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if(!verifier) throw Error();
    const result=await post('/api/account/exchange',{code:hash.slice('#scandi-code='.length),verifier});
    if(!/^[a-f0-9]{64}$/.test(result.token)) throw Error();
    sessionStorage.setItem(sessionKey,result.token);
    location.reload();
  }
  if(location.origin==='https://agritracks.eu' && /^#scandi-(start|code=[a-f0-9]{64})$/.test(location.hash)) {
    sharedLogin(location.hash).catch(()=>{
      reset(words('Fælles login','Shared login'));
      add('a',words('Login mislykkedes. Prøv igen','Login failed. Try again')).href='https://scandi-admin.onrender.com/faelles-login';
    });
  } else if (token) {
    const savedToken = token;
    post('/api/account/session', { token: savedToken }).then(session => {
      if (token !== savedToken) return;
      if (!session.customer) throw new Error('Account session expired');
      account = { ...session.customer, cvr: session.customer.registration_no ?? session.customer.cvr ?? '' };
      updateHeaderLanguage();
    }).catch(() => {
      if (token !== savedToken) return;
      token = '';
      account = null;
      try { sessionStorage.removeItem(sessionKey); } catch {}
      updateHeaderLanguage();
    });
  }
  const resetToken = /^#reset-password=([a-f0-9]{64})$/.exec(location.hash)?.[1];
  if (resetToken) {
    history.replaceState(history.state, '', location.pathname + location.search);
    choosePassword(resetToken);
  }
  new MutationObserver(updateBasket).observe(basketPanel, { childList: true });
  updateBasket();
})();
