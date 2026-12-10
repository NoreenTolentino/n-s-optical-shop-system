import { db, find, paid, balance, isLate, today } from './store.js';
export const STAGES = ['ordered', 'in lab', 'ready for pickup', 'claimed'];
export const $ = (id) => document.getElementById(id);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const peso = (n) => '₱' + Number(n).toLocaleString();
export const settings = () => ({
  name: "N's Optical Shop",
  examiner: '',
  license: '',
  address: '',
  lead: 7,
  ...db.settings,
});
const btn = (act, text, id) =>
  `<button type="button" class="btn small" data-act="${act}" data-id="${id}">${text}</button>`;
const name = (list, id) => esc(find(list, id).name);
const items = (o) =>
  [
    name('frames', o.frame),
    name('lenses', o.lens),
    ...o.coatings.map((c) => name('coatings', c)),
  ].join(', ');
const rows = (id, list, empty) => {
  $(id).innerHTML = list.join('') || empty;
};
const li = (a, b) => `<li><span>${a}</span><b>${b}</b></li>`;
const tr = (cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0);
const match = (input, text) => text.toLowerCase().includes($(input).value.toLowerCase());

export function render() {
  const open = db.orders.filter((o) => o.stage !== 'claimed');
  const months = [...Array(6)].map((_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 5 + i);
    const list = db.orders.filter((o) =>
      o.date.startsWith(d.toLocaleDateString('en-CA').slice(0, 7)),
    );
    return {
      label: d.toLocaleString('en', { month: 'short' }),
      total: sum(list, (o) => o.total),
      count: list.length,
    };
  });
  const max = Math.max(1, ...months.map((m) => m.total));
  const ready = db.orders.filter((o) => o.stage === 'ready for pickup');
  $('pageDate').textContent = new Date().toLocaleDateString('en', { dateStyle: 'full' });
  $('kSales').textContent = peso(months[5].total);
  $('kSalesNote').textContent = `${months[5].count} orders`;
  $('kOpen').textContent = open.length;
  $('kOpenNote').textContent = `${ready.length} ready for pickup`;
  $('kBalance').textContent = peso(sum(db.orders, balance));
  $('kLate').textContent = db.orders.filter(isLate).length;
  rows(
    'bars',
    months.map(
      (m) =>
        `<div><small>${peso(m.total)}</small><i style="height:${(m.total / max) * 130}px"></i>${m.label}</div>`,
    ),
    '',
  );
  rows(
    'readyList',
    ready.map((o) => li(name('customers', o.customer), o.id)),
    '<li>Nothing waiting.</li>',
  );
  rows(
    'lowList',
    db.frames.filter((f) => f.stock <= f.min).map((f) => li(esc(f.name), `${f.stock} left`)),
    '<li>Stock is fine.</li>',
  );
  rows(
    'activity',
    db.log.slice(0, 6).map((l) => li(esc(l.label), `<small>${esc(l.time)}</small>`)),
    '<li>No activity yet.</li>',
  );
  const found = db.orders.filter((o) =>
    match('orderSearch', `${o.id} ${find('customers', o.customer).name}`),
  );
  rows(
    'board',
    STAGES.map(
      (s, i) =>
        `<section><h2>${s}</h2>${found
          .filter((o) => o.stage === s)
          .map(
            (o) =>
              `<article class="card"><small>${o.id}</small><h3>${name('customers', o.customer)}</h3><p>${items(o)}</p><p class="${isLate(o) ? 'late' : ''}">Due ${o.due}${isLate(o) ? ' (late)' : ''}</p><p>${peso(o.total)}, balance ${peso(balance(o))}</p>${i < 3 ? btn('advance', 'Move to ' + STAGES[i + 1], o.id) : ''}${balance(o) > 0 ? btn('pay', 'Payment', o.id) : ''}${btn('editOrder', 'Edit', o.id)}${btn('stub', 'Stub', o.id)}</article>`,
          )
          .join('')}</section>`,
    ),
    '',
  );
  rows(
    'customerRows',
    db.customers
      .filter((c) => match('customerSearch', `${c.name} ${c.phone}`))
      .map((c) => {
        const orders = db.orders.filter((o) => o.customer === c.id);
        const exam = db.prescriptions
          .filter((r) => r.customer === c.id)
          .map((r) => r.date)
          .sort()
          .pop();
        return tr([
          `<b>${esc(c.name)}</b><br><small>${esc(c.phone)}</small>`,
          esc(c.age || '-'),
          exam || '-',
          orders.length,
          peso(sum(orders, balance)),
          btn('view', 'View', c.id),
        ]);
      }),
    '',
  );
  rows(
    'frameRows',
    db.frames.map((f) =>
      tr([
        `<i class="swatch" style="background:${esc(f.color)}"></i> ${esc(f.name)}`,
        esc(f.sku || '-'),
        esc(f.size || '-'),
        peso(f.price),
        f.stock,
        f.stock <= f.min ? '<span class="late">Low stock</span>' : 'In stock',
        btn('editFrame', 'Edit', f.id),
      ]),
    ),
    '',
  );
  rows(
    'lensRows',
    ['lenses', 'coatings'].flatMap((l) =>
      db[l].map((x) =>
        tr([
          esc(x.name),
          l === 'lenses' ? 'Lens' : 'Coating',
          peso(x.price),
          btn('editLens', 'Edit', `${l}:${x.id}`),
        ]),
      ),
    ),
    '',
  );
}

export function customerPanel(id) {
  const c = find('customers', id);
  return `<h2>${esc(c.name)}</h2><p>${esc(c.phone)}<br>${esc(c.address)}</p>${btn('editCustomer', 'Edit', id)}${btn('newRx', 'New prescription', id)}
  <h3>Prescriptions</h3><ul class="list">${db.prescriptions
    .filter((r) => r.customer === id)
    .map((r) => li(r.date, btn('editRx', 'Edit', r.id) + btn('printRx', 'Print', r.id)))
    .join('')}</ul>
  <h3>Orders</h3><ul class="list">${db.orders
    .filter((o) => o.customer === id)
    .map((o) => li(`${o.id}, ${o.stage}`, peso(o.total)))
    .join('')}</ul>
  <form method="dialog"><button class="btn">Close</button></form>`;
}

const head = () => `<h1>${esc(settings().name)}</h1><p>${esc(settings().address)}</p>`;
export const rxSheet = (r) =>
  `${head()}<h2>Eye prescription</h2><p>Patient: ${name('customers', r.customer)}<br>Date: ${r.date}</p><table><tr><th>Eye</th><th>Sphere</th><th>Cylinder</th><th>Axis</th><th>Add</th></tr>${['od', 'os'].map((e) => tr([e.toUpperCase(), ...['Sph', 'Cyl', 'Axis', 'Add'].map((k) => esc(r[e + k]))])).join('')}</table><p>PD: ${esc(r.pd)} mm<br>${esc(r.notes)}</p><div class="sign">${esc(r.doctor)}, Optometrist<br>License no. ${esc(r.license)}</div>`;
export const claimStub = (o) => {
  const info = `<p><b>${o.id}</b>, ${name('customers', o.customer)}<br>Promised: ${o.due}<br>Balance: ${peso(balance(o))}</p>`;
  return `${head()}${info}<p>${items(o)}<br>Total ${peso(o.total)}, paid ${peso(paid(o))}</p><div class="tear"><h2>Claim slip</h2>${info}<p>Printed ${today()}</p></div>`;
};