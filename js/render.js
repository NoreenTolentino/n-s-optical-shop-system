import { db, find, paid, balance, isLate, today } from './store.js';

export const STAGES = ['ordered', 'in lab', 'ready for pickup', 'claimed'];

export const $ = (id) => document.getElementById(id);
export const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
export const peso = (amount) => '₱' + Number(amount).toLocaleString();

export function settings() {
  return {
    name: "N's Optical Shop",
    examiner: '',
    license: '',
    address: '',
    lead: 7,
    ...db.settings,
  };
}

const sumOf = (list, getValue) => list.reduce((sum, item) => sum + getValue(item), 0);
const nameOf = (list, id) => esc(find(list, id).name);
const matches = (searchId, text) => text.toLowerCase().includes($(searchId).value.toLowerCase());
const fill = (id, items, empty = '') => {
  $(id).innerHTML = items.join('') || empty;
};

const button = (action, label, id) =>
  `<button type="button" class="btn small" data-act="${action}" data-id="${id}">${label}</button>`;
const avatar = (name) => `<span class="avatar">${esc(name[0])}</span>`;
const listItem = (label, value) => `<li><span>${label}</span><b>${value}</b></li>`;
const tableRow = (cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;

function orderItems(order) {
  const coatings = order.coatings.map((id) => nameOf('coatings', id));
  return [nameOf('frames', order.frame), nameOf('lenses', order.lens), ...coatings].join(', ');
}

function lastSixMonths() {
  return [...Array(6)].map((_, index) => {
    const month = new Date();
    month.setDate(1);
    month.setMonth(month.getMonth() - 5 + index);
    const key = month.toLocaleDateString('en-CA').slice(0, 7);
    const orders = db.orders.filter((order) => order.date.startsWith(key));
    return {
      label: month.toLocaleString('en', { month: 'short' }),
      total: sumOf(orders, (order) => order.total),
      count: orders.length,
    };
  });
}

function renderDashboard() {
  const months = lastSixMonths();
  const thisMonth = months[5];
  const tallest = Math.max(1, ...months.map((month) => month.total));
  const ready = db.orders.filter((order) => order.stage === 'ready for pickup');
  const open = db.orders.filter((order) => order.stage !== 'claimed');
  const lowStock = db.frames.filter((frame) => frame.stock <= frame.min);

  $('pageDate').textContent = new Date().toLocaleDateString('en', { dateStyle: 'full' });
  $('kSales').textContent = peso(thisMonth.total);
  $('kSalesNote').textContent = `${thisMonth.count} orders`;
  $('kOpen').textContent = open.length;
  $('kOpenNote').textContent = `${ready.length} ready for pickup`;
  $('kBalance').textContent = peso(sumOf(db.orders, balance));
  $('kLate').textContent = db.orders.filter(isLate).length;

  fill(
    'bars',
    months.map((month) => {
      const height = (month.total / tallest) * 130;
      return `<div><small>${peso(month.total)}</small><i style="height:${height}px"></i>${month.label}</div>`;
    }),
  );
  fill(
    'readyList',
    ready.map((order) => listItem(nameOf('customers', order.customer), order.id)),
    '<li>Nothing waiting.</li>',
  );
  fill(
    'lowList',
    lowStock.map((frame) => listItem(esc(frame.name), `${frame.stock} left`)),
    '<li>Stock is fine.</li>',
  );
  fill(
    'activity',
    db.log
      .slice(0, 6)
      .map((entry) => listItem(esc(entry.label), `<small>${esc(entry.time)}</small>`)),
    '<li>No activity yet.</li>',
  );
}

function orderCard(order, stageIndex) {
  const dueClass = isLate(order) ? 'late' : '';
  const dueNote = isLate(order) ? ' (late)' : '';
  const nextStage = STAGES[stageIndex + 1];
  const actions = [
    nextStage ? button('advance', `Move to ${nextStage}`, order.id) : '',
    balance(order) > 0 ? button('pay', 'Payment', order.id) : '',
    button('editOrder', 'Edit', order.id),
    button('stub', 'Stub', order.id),
  ];

  return `
    <article class="card">
      <small>${order.id}</small>
      <h3 class="person">${avatar(find('customers', order.customer).name)}${nameOf('customers', order.customer)}</h3>
      <p>${orderItems(order)}</p>
      <p class="${dueClass}">Due ${order.due}${dueNote}</p>
      <p>${peso(order.total)}, balance ${peso(balance(order))}</p>
      ${actions.join('')}
    </article>`;
}

function renderBoard() {
  const visible = db.orders.filter((order) =>
    matches('orderSearch', `${order.id} ${find('customers', order.customer).name}`),
  );
  fill(
    'board',
    STAGES.map((stage, index) => {
      const cards = visible.filter((order) => order.stage === stage);
      return `<section><h2>${stage}</h2>${cards.map((order) => orderCard(order, index)).join('')}</section>`;
    }),
  );
}

function customerRow(customer) {
  const orders = db.orders.filter((order) => order.customer === customer.id);
  const exams = db.prescriptions.filter((rx) => rx.customer === customer.id);
  const lastExam =
    exams
      .map((rx) => rx.date)
      .sort()
      .pop() || '-';

  return tableRow([
    `<div class="person">${avatar(customer.name)}<div><b>${esc(customer.name)}</b><br><small>${esc(customer.phone)}</small></div></div>`,
    esc(customer.age || '-'),
    lastExam,
    orders.length,
    peso(sumOf(orders, balance)),
    button('view', 'View', customer.id),
  ]);
}

function frameRow(frame) {
  const isLow = frame.stock <= frame.min;
  return tableRow([
    `<i class="swatch" style="background:${esc(frame.color)}"></i> ${esc(frame.name)}`,
    esc(frame.sku || '-'),
    esc(frame.size || '-'),
    peso(frame.price),
    frame.stock,
    isLow ? '<span class="late">Low stock</span>' : 'In stock',
    button('editFrame', 'Edit', frame.id),
  ]);
}

function lensRows() {
  return [
    ['lenses', 'Lens'],
    ['coatings', 'Coating'],
  ].flatMap(([list, type]) =>
    db[list].map((item) =>
      tableRow([
        esc(item.name),
        type,
        peso(item.price),
        button('editLens', 'Edit', `${list}:${item.id}`),
      ]),
    ),
  );
}

export function render() {
  renderDashboard();
  renderBoard();
  const customers = db.customers.filter((c) => matches('customerSearch', `${c.name} ${c.phone}`));
  fill('customerRows', customers.map(customerRow));
  fill('frameRows', db.frames.map(frameRow));
  fill('lensRows', lensRows());
}

export function customerPanel(id) {
  const customer = find('customers', id);
  const prescriptions = db.prescriptions.filter((rx) => rx.customer === id);
  const orders = db.orders.filter((order) => order.customer === id);

  const rxItems = prescriptions.map((rx) =>
    listItem(rx.date, button('editRx', 'Edit', rx.id) + button('printRx', 'Print', rx.id)),
  );
  const orderItemsList = orders.map((order) =>
    listItem(`${order.id}, ${order.stage}`, peso(order.total)),
  );

  return `
    <h2>${esc(customer.name)}</h2>
    <p>${esc(customer.phone)}<br>${esc(customer.address)}</p>
    ${button('editCustomer', 'Edit', id)}${button('newRx', 'New prescription', id)}
    <h3>Prescriptions</h3>
    <ul class="list">${rxItems.join('')}</ul>
    <h3>Orders</h3>
    <ul class="list">${orderItemsList.join('')}</ul>
    <form method="dialog"><button class="btn">Close</button></form>`;
}

const letterhead = () => `<h1>${esc(settings().name)}</h1><p>${esc(settings().address)}</p>`;

export function rxSheet(rx) {
  const eyeRows = ['od', 'os'].map((eye) =>
    tableRow([
      eye.toUpperCase(),
      ...['Sph', 'Cyl', 'Axis', 'Add'].map((key) => esc(rx[eye + key])),
    ]),
  );

  return `
    ${letterhead()}
    <h2>Eye prescription</h2>
    <p>Patient: ${nameOf('customers', rx.customer)}<br>Date: ${rx.date}</p>
    <table>
      <tr><th>Eye</th><th>Sphere</th><th>Cylinder</th><th>Axis</th><th>Add</th></tr>
      ${eyeRows.join('')}
    </table>
    <p>PD: ${esc(rx.pd)} mm<br>${esc(rx.notes)}</p>
    <div class="sign">${esc(rx.doctor)}, Optometrist<br>License no. ${esc(rx.license)}</div>`;
}

export function claimStub(order) {
  const summary = `
    <p><b>${order.id}</b>, ${nameOf('customers', order.customer)}<br>
    Promised: ${order.due}<br>Balance: ${peso(balance(order))}</p>`;

  return `
    ${letterhead()}
    ${summary}
    <p>${orderItems(order)}<br>Total ${peso(order.total)}, paid ${peso(paid(order))}</p>
    <div class="tear"><h2>Claim slip</h2>${summary}<p>Printed ${today()}</p></div>`;
}