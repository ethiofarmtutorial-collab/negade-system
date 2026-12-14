const $ = s => document.querySelector(s);
const form = $("#form");
const MONTHS = ["መስከረም","ጥቅምት","ኅዳር","ታኅሣሥ","ጥር","የካቲት","መጋቢት","ሚያዝያ","ግንቦት","ሰኔ","ሐምሌ","ነሐሴ","ጳጉሜን"];
const NAMES = {sale_cash:"ሽያጭ በካሽ",sale_credit:"ሽያጭ በብድር",buy_cash:"ግዢ በካሽ",buy_credit:"ግዢ በብድር",rent:"ኪራይ",salary:"ደሞዝ",other:"ሌላ ወጪ",sample:"ሳምፕል"};
const ethFmt = new Intl.DateTimeFormat("en-US-u-ca-ethiopic",{year:"numeric",month:"numeric",day:"numeric"});
function eth(iso) {
  const p = Object.fromEntries(ethFmt.formatToParts(new Date(iso + "T12:00:00")).map(x => [x.type, x.value]));
  return {d: +p.day, m: +p.month, y: parseInt(p.year || p.relatedYear)};
}
const label = {
  day: iso => { const e = eth(iso); return `${MONTHS[e.m-1]} ${e.d}, ${e.y}`; },
  month: iso => { const e = eth(iso); return `${MONTHS[e.m-1]} ${e.y}`; },
  year: iso => `${eth(iso).y} ዓ.ም`
};
const br = n => n.toLocaleString("en-US",{maximumFractionDigits:2}) + " ብር";
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const table = (head, rows) => rows.length
  ? `<tr>${head.map(h => `<th>${h}</th>`).join("")}</tr>` + rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")
  : "<tr><td>ገና መዝገብ የለም። ከላይ ይመዝግቡ።</td></tr>";
const money = n => `<span class="${n < 0 ? "neg" : ""}">${br(n)}</span>`;
const today = () => new Date(Date.now() - new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
let data = {records:[], stock:[]}, period = "day";

function sum(list) {
  const t = {sales:0, credit:0, cogs:0, buyCash:0, buyCredit:0, expense:0, sample:0};
  for (const r of list) {
    if (r.kind.startsWith("sale")) { t.sales += r.total; t.cogs += r.cost; if (r.kind === "sale_credit") t.credit += r.total; }
    else if (r.kind === "buy_cash") t.buyCash += r.total;
    else if (r.kind === "buy_credit") t.buyCredit += r.total;
    else if (r.kind === "sample") t.sample += r.cost;
    else t.expense += r.total;
  }
  t.gross = t.sales - t.cogs;
  t.net = t.gross - t.expense - t.sample;
  return t;
}
function group(list, key) {
  const m = new Map();
  for (const r of list) { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return [...m];
}
function advice(t) {
  const a = [];
  if (!data.records.length) return ["ምክር ለማግኘት ግዢ፣ ሽያጭና ወጪ ይመዝግቡ።"];
  if (t.net < 0) a.push("ኪሳራ አለ፦ ወጪዎን ይቀንሱ፣ የመሸጫ ዋጋዎን ያስተካክሉ፣ ቶሎ የሚሸጡ እቃዎች ላይ ያተኩሩ።");
  if (t.expense > t.gross) a.push("ወጪዎ ከሽያጭ ትርፍ በልጧል፦ የኪራይና የደሞዝ ወጪን ይገምግሙ።");
  if (t.sales && t.credit / t.sales > 0.3) a.push("ከሽያጭዎ ከ30% በላይ በብድር ነው፦ የብድር ገደብ ያስቀምጡ፣ ገንዘቡን በወቅቱ ይሰብስቡ።");
  if (t.sales && t.sample > t.sales * 0.05) a.push("የሳምፕል ወጪ ከሽያጭ 5% በልጧል፦ ሳምፕል የወሰዱትን ደውለው ይከታተሉ።");
  for (const [item, list] of group(data.records.filter(r => r.kind.startsWith("sale")), r => r.item))
    if (sum(list).gross < 0) a.push(`«${esc(item)}» ከተገዛበት ዋጋ በታች እየተሸጠ ነው፦ ዋጋውን ያስተካክሉ።`);
  for (const s of data.stock)
    if (s.qty > 0 && (Date.now() - new Date(s.last_sale || s.since)) / 864e5 > 30)
      a.push(`«${esc(s.item)}» ከ30 ቀን በላይ ሽያጭ የለውም፦ ቅናሽ ያድርጉ፤ ተጨማሪ አይግዙ።`);
  return a.length ? a : ["ንግድዎ በጥሩ ሁኔታ ላይ ነው። መዝገብዎን በየቀኑ ይቀጥሉ።"];
}
function render() {
  const t = sum(data.records);
  $("#result").className = t.net < 0 ? "loss" : "";
  $("#result").innerHTML = `${t.net < 0 ? "ጠቅላላ ኪሳራ" : "ጠቅላላ የተጣራ ትርፍ"}<strong>${br(Math.abs(t.net))}</strong>
    ሽያጭ ${br(t.sales)} (በብድር ${br(t.credit)})<br>ግዢ በካሽ ${br(t.buyCash)}፣ በብድር ${br(t.buyCredit)}<br>ወጪ ${br(t.expense)}፣ ሳምፕል ${br(t.sample)}`;
  $("#advice").innerHTML = advice(t).map(x => `<li>${x}</li>`).join("");
  const newest = [...data.records].reverse();
  let periods = group(newest, r => label[period](r.date));
  if (period === "day") periods = periods.slice(0, 7);
  $("#summary").innerHTML = table(["ጊዜ","ሽያጭ","የእቃ ትርፍ","ወጪ + ሳምፕል","የተጣራ ትርፍ / ኪሳራ"],
    periods.map(([k, l]) => { const s = sum(l); return [k, br(s.sales), money(s.gross), br(s.expense + s.sample), money(s.net)]; }));
  const shown = new Set(periods.map(p => p[0]));
  const sales = newest.filter(r => r.kind.startsWith("sale") && shown.has(label[period](r.date)));
  $("#byItem").innerHTML = table(["ጊዜ","እቃ","ብዛት","ሽያጭ","ትርፍ"],
    group(sales, r => JSON.stringify([label[period](r.date), r.item])).map(([k, l]) => {
      const [when, item] = JSON.parse(k), s = sum(l);
      return [when, esc(item), l.reduce((n, r) => n + r.qty, 0), br(s.sales), money(s.gross)];
    }));
  $("#stock").innerHTML = table(["እቃ","ብዛት","በብር (የግዢ ዋጋ)"], data.stock.filter(s => s.qty > 0).map(s => [esc(s.item), s.qty, br(s.value)]));
  $("#records").innerHTML = table(["ቀን","አይነት","እቃ","ብዛት","ብር","ስም / ስልክ",""], newest.map(r =>
    [label.day(r.date), NAMES[r.kind], esc(r.item), r.qty, br(r.kind === "sample" ? r.cost : r.total),
     esc(`${r.name} ${r.phone}`), `<button data-id="${r.id}">ሰርዝ</button>`]));
  $("#items").innerHTML = data.stock.map(s => `<option value="${esc(s.item)}">`).join("");
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.p === period));
}
function fields() {
  const k = form.kind.value, expense = ["rent","salary","other"].includes(k);
  document.querySelectorAll(".goods").forEach(e => e.hidden = expense);
  $(".money").hidden = k === "sample";
  document.querySelectorAll(".who").forEach(e => e.hidden = !(k === "sample" || k.endsWith("credit")));
  $("#priceLabel").textContent = expense ? "የወጪው መጠን (ብር)" : "የአንዱ ዋጋ (ብር)";
}
async function call(url, options) {
  try {
    const res = await fetch(url, options), body = await res.json();
    if (!res.ok) throw new Error(body.error);
    return body;
  } catch (e) { alert(e.message); }
}
async function load() { const d = await call("/api/data"); if (d) { data = d; render(); } }
form.onsubmit = async e => {
  e.preventDefault();
  const ok = await call("/api/records", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(Object.fromEntries(new FormData(form)))});
  if (!ok) return;
  const {value} = form.kind; form.reset(); form.kind.value = value; form.date.value = today();
  $("#msg").textContent = "ተመዝግቧል ✓";
  load();
};
form.kind.onchange = fields;
$("#tabs").onclick = e => { if (e.target.dataset.p) { period = e.target.dataset.p; render(); } };
$("#records").onclick = async e => {
  const id = e.target.dataset.id;
  if (id && confirm("ይህ መዝገብ ይሰረዝ?")) { await call("/api/records/" + id, {method:"DELETE"}); load(); }
};
form.date.value = today();
$("#today").textContent = "ዛሬ፦ " + label.day(today());
fields(); load();
