import { db, commit, undo, reset, restore, find, paid, balance, uid, today } from './store.js';
import {
  $,
  esc,
  peso,
  settings,
  render,
  customerPanel,
  rxSheet,
  claimStub,
  STAGES,
} from './render.js';

const rxKeys = ['od', 'os'].flatMap((e) => ['Sph', 'Cyl', 'Axis', 'Add'].map((k) => e + k));
let timer, viewing, entity;

function refresh(message) {
  render();
  if ($('drawer').open) $('drawerBody').innerHTML = customerPanel(viewing);
  if (!message) return;
  $('toastMessage').textContent = message;
  $('toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => {
    $('toast').hidden = true;
  }, 5000);
}
const save = (message, change) => {
  commit(message, change);
  refresh(message);
};
const fail = (id, text) => {
  $(id).textContent = text;
  $(id).hidden = false;
};
const options = (list, selected) =>
  list
    .map(
      (x) =>
        `<option value="${x.id}" ${x.id === selected ? 'selected' : ''}>${esc(x.name)}</option>`,
    )
    .join('');
const print = (html) => {
  $('printArea').innerHTML = html;
  window.print();
};

const picked = () => [...document.querySelectorAll('#oCoatings :checked')].map((i) => i.value);
function orderTotal() {
  const old = db.orders.find((o) => o.id === $('oId').value);
  const discount = Number($('oDiscount').value);
  const same =
    old &&
    old.frame === $('oFrame').value &&
    old.lens === $('oLens').value &&
    old.discount === discount &&
    String(old.coatings) === String(picked());
  if (same) return old.total;
  return (
    find('frames', $('oFrame').value).price +
    find('lenses', $('oLens').value).price +
    picked().reduce((s, id) => s + find('coatings', id).price, 0) -
    discount
  );
}
const summary = () => {
  $('oSummary').innerHTML = `<li><span>Total</span><b>${peso(orderTotal())}</b></li>`;
};
const rxOptions = (selected) => {
  $('oRx').innerHTML =
    '<option value="">None</option>' +
    options(
      db.prescriptions
        .filter((r) => r.customer === $('oCustomer').value)
        .map((r) => ({ id: r.id, name: r.date })),
      selected,
    );
};

function openOrder(id) {
  const o = db.orders.find((x) => x.id === id);
  $('orderForm').reset();
  $('oId').value = o?.id || '';
  $('orderTitle').textContent = o ? `Edit ${o.id}` : 'New order';
  $('oCustomer').innerHTML = options(db.customers, o?.customer);
  rxOptions(o?.rx);
  $('oFrame').innerHTML = options(
    db.frames.filter((f) => f.stock > 0 || f.id === o?.frame),
    o?.frame,
  );
  $('oLens').innerHTML = options(db.lenses, o?.lens);
  $('oCoatings').innerHTML = db.coatings
    .filter((c) => c.price > 0)
    .map(
      (c) =>
        `<label><input type="checkbox" value="${c.id}" ${o?.coatings.includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`,
    )
    .join('');
  $('oDiscount').value = o?.discount || 0;
  $('oNotes').value = o?.notes || '';
  const due = new Date(Date.now() + settings().lead * 864e5).toLocaleDateString('en-CA');
  $('oPromised').value = o?.due || due;
  $('downField').hidden = !!o;
  $('oDelete').hidden = !o;
  $('oError').hidden = true;
  summary();
  $('orderDialog').showModal();
}

$('orderForm').onsubmit = (e) => {
  e.preventDefault();
  const id = $('oId').value;
  const old = db.orders.find((o) => o.id === id);
  const total = orderTotal();
  const down = old ? 0 : Number($('oDown').value);
  if (total < 0 || down > total || (old && total < paid(old)))
    return fail('oError', 'The total cannot be lower than the discount or payments.');
  const data = {
    customer: $('oCustomer').value,
    rx: $('oRx').value,
    frame: $('oFrame').value,
    lens: $('oLens').value,
    coatings: picked(),
    discount: Number($('oDiscount').value),
    due: $('oPromised').value,
    notes: $('oNotes').value,
    total,
  };
  const next =
    id ||
    'NS-' +
      String(Math.max(0, ...db.orders.map((o) => Number(o.id.slice(3)))) + 1).padStart(3, '0');
  $('orderDialog').close();
  save(`Saved order ${next}`, (d) => {
    const stock = (fid, n) => {
      const f = d.frames.find((x) => x.id === fid);
      if (f) f.stock += n;
    };
    if (old?.frame !== data.frame) {
      if (old) stock(old.frame, 1);
      stock(data.frame, -1);
    }
    if (old)
      Object.assign(
        d.orders.find((o) => o.id === id),
        data,
      );
    else
      d.orders.push({
        id: next,
        ...data,
        date: today(),
        stage: STAGES[0],
        payments: [{ date: today(), amount: down }],
      });
  });
};

function openPay(id, claim) {
  const due = balance(find('orders', id));
  $('pOrder').value = id;
  $('pClaim').value = claim ? '1' : '';
  $('payInfo').textContent =
    `${id} has a balance of ${peso(due)}.${claim ? ' Collect it in full to release.' : ''}`;
  $('pAmount').value = due;
  $('pError').hidden = true;
  $('payDialog').showModal();
}
$('payForm').onsubmit = (e) => {
  e.preventDefault();
  const id = $('pOrder').value,
    claim = $('pClaim').value;
  const amount = Number($('pAmount').value),
    due = balance(find('orders', id));
  if (amount > due || (claim && amount < due))
    return fail('pError', `Enter ${claim ? 'exactly' : 'up to'} ${peso(due)}.`);
  $('payDialog').close();
  save(`Payment on ${id}`, (d) => {
    const o = d.orders.find((x) => x.id === id);
    o.payments.push({ date: today(), amount });
    if (claim) o.stage = 'claimed';
  });
};

function openRx(customer, r) {
  $('rxForm').reset();
  $('rId').value = r?.id || '';
  $('rCustomer').value = customer;
  $('rDate').value = r?.date || today();
  $('rExaminer').value = r?.doctor || settings().examiner;
  rxKeys.forEach((k) => {
    $(k).value = r?.[k] ?? 0;
  });
  $('rPd').value = r?.pd ?? 62;
  $('rNotes').value = r?.notes || '';
  $('rxDialog').showModal();
}
$('rxForm').onsubmit = (e) => {
  e.preventDefault();
  const id = $('rId').value;
  const data = {
    customer: $('rCustomer').value,
    date: $('rDate').value,
    doctor: $('rExaminer').value,
    license: settings().license,
    pd: $('rPd').value,
    notes: $('rNotes').value,
    ...Object.fromEntries(rxKeys.map((k) => [k, $(k).value])),
  };
  $('rxDialog').close();
  save('Saved prescription', (d) => {
    if (id)
      Object.assign(
        d.prescriptions.find((r) => r.id === id),
        data,
      );
    else d.prescriptions.push({ id: uid(), ...data });
  });
};

const fields = {
  customers: [
    ['name', 'Name'],
    ['phone', 'Phone'],
    ['age', 'Age', 'number'],
    ['address', 'Address'],
  ],
  frames: [
    ['name', 'Name'],
    ['sku', 'SKU'],
    ['size', 'Size'],
    ['color', 'Color', 'color'],
    ['price', 'Price', 'number'],
    ['stock', 'In stock', 'number'],
    ['min', 'Low stock at', 'number'],
  ],
  lenses: [
    ['name', 'Name'],
    ['price', 'Price', 'number'],
  ],
};
function openEntity(list, id) {
  const old = db[list].find((x) => x.id === id);
  entity = { list, id: old?.id };
  const kind = { customers: 'customer', frames: 'frame', lenses: 'lens', coatings: 'coating' }[
    list
  ];
  $('entityTitle').textContent = `${old ? 'Edit' : 'Add'} ${kind}`;
  $('entityFields').innerHTML =
    (fields[list] || fields.lenses)
      .map(
        ([k, label, type = 'text']) =>
          `<label>${label}<input name="${k}" type="${type}" min="0" value="${esc(old?.[k] ?? (type === 'color' ? '#222222' : ''))}" ${k === 'name' || k === 'price' || k === 'stock' ? 'required' : ''}></label>`,
      )
      .join('') +
    (!old && list === 'lenses'
      ? '<label>Type<select name="type"><option value="lenses">Lens</option><option value="coatings">Coating</option></select></label>'
      : '');
  $('entityDialog').showModal();
}
$('entityForm').onsubmit = (e) => {
  e.preventDefault();
  const { type, ...data } = Object.fromEntries(new FormData(e.target));
  ['price', 'stock', 'min'].forEach((k) => {
    if (k in data) data[k] = Number(data[k]);
  });
  const list = type || entity.list;
  $('entityDialog').close();
  save(`Saved ${data.name}`, (d) => {
    const item = d[list].find((x) => x.id === entity.id);
    if (item) Object.assign(item, data);
    else d[list].push({ id: uid(), ...data });
  });
};

const sFields = {
  sName: 'name',
  sExaminer: 'examiner',
  sLicense: 'license',
  sAddress: 'address',
  sLead: 'lead',
};
$('openSettings').onclick = () => {
  Object.entries(sFields).forEach(([id, k]) => {
    $(id).value = settings()[k];
  });
  $('settingsDialog').showModal();
};
$('settingsForm').onsubmit = (e) => {
  e.preventDefault();
  $('settingsDialog').close();
  save('Saved settings', (d) => {
    d.settings = Object.fromEntries(Object.entries(sFields).map(([id, k]) => [k, $(id).value]));
  });
};
$('backupBtn').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
  a.download = `ns-optical-${today()}.json`;
  a.click();
};
$('restoreInput').onchange = async (e) => {
  try {
    restore(JSON.parse(await e.target.files[0].text()));
    $('settingsDialog').close();
    refresh('Backup restored');
  } catch {
    alert('That file is not a valid backup.');
  }
  e.target.value = '';
};
$('resetBtn').onclick = () => {
  if (confirm('Replace all data with sample data?')) {
    reset();
    $('settingsDialog').close();
    refresh('Sample data restored');
  }
};
$('toastUndo').onclick = () => {
  undo();
  $('toast').hidden = true;
  refresh();
};
$('newOrder').onclick = () => openOrder();
$('oDelete').onclick = () => {
  const id = $('oId').value;
  $('orderDialog').close();
  save(`Deleted ${id}`, (d) => {
    const o = d.orders.find((x) => x.id === id);
    const f = d.frames.find((x) => x.id === o.frame);
    if (f && o.stage !== 'claimed') f.stock++;
    d.orders = d.orders.filter((x) => x !== o);
  });
};
$('orderForm').oninput = summary;
$('oCustomer').onchange = () => rxOptions();
$('orderSearch').oninput = $('customerSearch').oninput = render;

const actions = {
  view: (id) => {
    viewing = id;
    $('drawerBody').innerHTML = customerPanel(id);
    $('drawer').showModal();
  },
  advance: (id) => {
    const o = find('orders', id);
    const stage = STAGES[STAGES.indexOf(o.stage) + 1];
    if (stage === 'claimed' && balance(o) > 0) return openPay(id, true);
    save(`${id} is now ${stage}`, (d) => {
      d.orders.find((x) => x.id === id).stage = stage;
    });
  },
  pay: (id) => openPay(id),
  editOrder: openOrder,
  stub: (id) => print(claimStub(find('orders', id))),
  editCustomer: (id) => openEntity('customers', id),
  editFrame: (id) => openEntity('frames', id),
  editLens: (key) => openEntity(...key.split(':')),
  newRx: (id) => openRx(id),
  editRx: (id) => {
    const r = find('prescriptions', id);
    openRx(r.customer, r);
  },
  printRx: (id) => print(rxSheet(find('prescriptions', id))),
};
document.addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  const { act, id, nav, add } = t.dataset;
  if (act) actions[act](id);
  if (add) openEntity(add);
  if ('close' in t.dataset) t.closest('dialog').close();
  if (nav) {
    document.body.dataset.view = nav;
    $('pageTitle').textContent = t.textContent;
    document.querySelectorAll('[data-nav]').forEach((b) => b.classList.toggle('active', b === t));
  }
});
render();

function setSession(loggedIn) {
  try {
    sessionStorage.setItem('optical-in', loggedIn ? '1' : '');
  } catch {}
  $('login').hidden = loggedIn;
  $('app').hidden = !loggedIn;
}
$('loginForm').onsubmit = (e) => {
  e.preventDefault();
  const valid = $('lUser').value === 'admin' && $('lPass').value === 'admin123';
  $('lError').hidden = valid;
  if (valid) setSession(true);
};
$('logout').onclick = () => setSession(false);
setSession(sessionStorage.getItem('optical-in') === '1');