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
    ['address', 'Adresse', 'Address'], ['postal', 'Postnummer', 'Postal code'], ['city', 'By', 'City'], ['country', 'Leveringsland', 'Delivery country']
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
    const apply = add('button', words('Ansøg om konto', 'Apply for an account'));
    apply.onclick = () => {
      reset(words('Ansøg om konto', 'Apply for an account'));
      const form = add('form', '');
      for (const [key, da, en] of labels) field(form, key, words(da, en));
      send(form, words('Send ansøgning', 'Submit application'), async (input, status) => {
        await post('/api/account/application', input);
        status.textContent = words('Din ansøgning er modtaget.', 'Your application has been received.');
      });
    };
  }

  async function checkout() {
    reset(words('Bestilling', 'Checkout'));
    const status = add('p', words('Henter ordresum …', 'Loading order total …'));
    const items = Array.from(basket, ([id, quantity]) => {
      const product = rows.find(row => String(row.tagex_id) === String(id));
      return { id: String(product?.preferred_source_id ?? id), quantity };
    });
    const input = { items, currency: document.getElementById('currency').value, token, language: language() };
    let quote;
    try {
      quote = await post('/api/quote', input);
    } catch {
      status.textContent = words('Ordresummen kunne ikke hentes. Kontakt SCANDI Trade for et tilbud.', 'The order total could not be loaded. Contact SCANDI Trade for a quotation.');
      return;
    }
    const money = cents => new Intl.NumberFormat(language(), { style: 'currency', currency: input.currency }).format(cents / 100);
    status.textContent = words('Fragt ekskl. moms ', 'Shipping excluding VAT ') + money(quote.shipping);
    add('p', words('I alt ekskl. moms ', 'Total excluding VAT ') + money(quote.totalExcludingVat));
    add('p', words('Vi sender en faktura med betalingsoplysninger. Betaling sker via bankoverførsel.',
      'We will send an invoice with payment details. Payment is by bank transfer.'));
    const form = add('form', '');
    for (const [key, da, en] of labels) {
      const control = field(form, key, words(da, en), account?.[key], key !== 'cvr');
      if (account && ['company', 'email', 'cvr'].includes(key)) control.readOnly = true;
    }
    send(form, words('Afgiv bestilling', 'Place order'), async (customer, message) => {
      const draft = { ...input, customer };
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
  }

  function updateBasket() {
    if (!basket.size || basketPanel.querySelector('[data-order-checkout]')) return;
    const button = add('button', words('Gå til bestilling', 'Proceed to checkout'), basketPanel);
    button.dataset.orderCheckout = '';
    button.onclick = checkout;
  }

  const accountButton = add('button', words('Kontokunde', 'Account customer'), document.querySelector('header'));
  accountButton.onclick = login;
  new MutationObserver(updateBasket).observe(basketPanel, { childList: true });
  updateBasket();
})();
