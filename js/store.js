const KEY = 'ns-optical-v3';
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA');
export const today = () => day(0);
export const uid = () => Math.random().toString(36).slice(2, 8);

function sample() {
  const customers = ['Creeper', 'Enderman', 'Steve', 'Alex', 'Skeleton', 'Zombie'].map(
    (name, i) => ({
      id: 'c' + (i + 1),
      name,
      phone: `0900 000 000${i + 1}`,
      address: 'Sample address',
    }),
  );
  const frames = [
    ['Classic Round', '#1f2937', 1200, 8],
    ['Slim Metal', '#c49a52', 1500, 2],
    ['Bold Square', '#7c2d12', 1800, 6],
    ['Clear Aviator', '#93c5fd', 2200, 1],
  ].map(([name, color, price, stock], i) => ({
    id: 'f' + (i + 1),
    name,
    color,
    price,
    stock,
    min: 3,
  }));
  // customer, frame, stage, days since ordered, days until due, total, paid
  const orders = [
    [1, 1, 'claimed', 150, -143, 2300, 2300],
    [2, 3, 'claimed', 118, -110, 4800, 4800],
    [3, 2, 'claimed', 85, -78, 2800, 2800],
    [4, 4, 'claimed', 55, -48, 5200, 5200],
    [5, 1, 'claimed', 30, -23, 2500, 2500],
    [6, 3, 'ready for pickup', 8, -1, 3100, 1500],
    [1, 2, 'in lab', 9, -2, 2600, 1000],
    [2, 4, 'in lab', 3, 4, 5000, 2000],
    [3, 1, 'ordered', 0, 7, 2300, 500],
  ].map(([c, f, stage, made, due, total, amount], i) => ({
    id: 'NS-' + String(i + 1).padStart(3, '0'),
    customer: 'c' + c,
    frame: 'f' + f,
    lens: 'l1',
    coatings: ['a1'],
    discount: 0,
    total,
    payments: [{ date: day(-made), amount }],
    date: day(-made),
    due: day(due),
    stage,
  }));
  return {
    customers,
    frames,
    orders,
    lenses: [
      { id: 'l1', name: 'Single vision', price: 800 },
      { id: 'l2', name: 'Progressive', price: 2500 },
    ],
    coatings: [
      { id: 'a0', name: 'None', price: 0 },
      { id: 'a1', name: 'Anti-reflective', price: 300 },
      { id: 'a2', name: 'Blue light filter', price: 500 },
    ],
    prescriptions: [
      {
        id: 'r1',
        customer: 'c2',
        date: day(-3),
        odSph: '-1.50',
        odCyl: '-0.50',
        odAxis: '90',
        odAdd: '0',
        osSph: '-1.75',
        osCyl: '-0.25',
        osAxis: '85',
        osAdd: '0',
        pd: 63,
        doctor: 'Sample Optometrist',
        license: 'SAMPLE',
      },
    ],
    log: [],
  };
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || sample();
  } catch {
    return sample();
  }
}
export let db = load();
const history = [];
const save = () => localStorage.setItem(KEY, JSON.stringify(db));

export function commit(label, change) {
  history.push(JSON.stringify(db));
  if (history.length > 50) history.shift();
  change(db);
  db.log.unshift({ time: new Date().toLocaleString(), label });
  db.log.length = Math.min(db.log.length, 100);
  save();
}
export function undo() {
  if (!history.length) return alert('Nothing to undo.');
  db = JSON.parse(history.pop());
  save();
}
export const reset = () =>
  commit('Reset to sample data', () => {
    db = sample();
  });
export const restore = (data) => {
  if (
    !['customers', 'frames', 'lenses', 'coatings', 'prescriptions', 'orders', 'log'].every((k) =>
      Array.isArray(data[k]),
    )
  )
    throw new Error('Not a backup file');
  commit('Restored a backup', () => {
    db = data;
  });
};

export const find = (list, id) =>
  db[list].find((x) => x.id === id) || { name: '(removed)', price: 0 };
export const paid = (o) => o.payments.reduce((s, p) => s + p.amount, 0);
export const balance = (o) => o.total - paid(o);
export const isLate = (o) => o.due < today() && !['ready for pickup', 'claimed'].includes(o.stage);