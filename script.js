const CONFIG = {
  companyName: "Aditi Housing",
  whatsappNumber: "919043213291",   // owner WhatsApp: country code + number, no + or spaces
  ownerEmailEndpoint: ""            // optional: Formspree (or similar) URL to email the owner automatically
};

const $ = id => document.getElementById(id);
const form = $("f"), done = $("done"), submitBtn = $("submit"), dateEl = $("date"), cabMore = $("cabmore");
const REQUIRED = ["name", "phone", "project", "ptype", "date", "time"];
let waUrl = "";

(function setMinDate() {
  const t = new Date();
  t.setMinutes(t.getMinutes() - t.getTimezoneOffset());
  dateEl.min = t.toISOString().slice(0, 10);
})();

const val = id => ($(id)?.value ?? "").trim();
const cabYes = () => $("cab-yes").checked;
const requiredIds = () => (cabYes() ? [...REQUIRED, "pickup"] : REQUIRED);

function isValidField(id) {
  if (id === "phone") return /^(\d{10}|91\d{10})$/.test(val(id).replace(/\D/g, ""));
  if (id === "date") return !!val(id) && val(id) >= dateEl.min;
  return !!val(id);
}

function progress() {
  const ids = requiredIds();
  const ok = ids.filter(isValidField).length;
  const pct = Math.round((ok / ids.length) * 100);
  const left = ids.length - ok;
  $("bbFill").style.transform = `scaleX(${pct / 100})`;
  $("bbPct").textContent = pct + "%";
  $("bbMsg").textContent = pct === 100 ? "All set. Ready to submit" : `${left} required field${left > 1 ? "s" : ""} left`;
  $("bb").classList.toggle("complete", pct === 100);
  $("s1").classList.toggle("on", ["name", "phone"].every(isValidField));
  $("s2").classList.toggle("on", ["project", "ptype"].every(isValidField));
  $("s3").classList.toggle("on", ["date", "time"].every(isValidField));
  document.querySelectorAll("[data-f]").forEach(f => {
    const el = f.querySelector("input,select,textarea");
    f.classList.toggle("filled", !!el && !!el.value);
  });
}

function setErr(id, bad) {
  $(id).closest(".field").classList.toggle("bad", bad);
  return !bad;
}

function validate() {
  let ok = true, first = null;
  requiredIds().forEach(id => {
    const good = isValidField(id);
    setErr(id, !good);
    if (!good) { ok = false; first = first || $(id); }
  });
  if (first) first.focus();
  return ok;
}

function buildPairs() {
  return [
    ["Name", val("name")], ["WhatsApp", val("phone")], ["Email", val("email")],
    ["Interested project", val("project")], ["Property type", val("ptype")],
    ["Budget", val("budget")], ["Purpose", val("purpose")],
    ["Visit date", val("date")], ["Visit time", val("time")],
    ["Preferred location", val("location")], ["Members", val("members")],
    ["Cab needed", cabYes() ? "Yes" : "No"],
    ["Pickup address", cabYes() ? val("pickup") : ""],
    ["Pickup time", cabYes() ? val("ptime") : ""],
    ["Requirements", val("notes")]
  ].filter(([, v]) => v);
}

function waMessage(pairs) {
  return [`*Site Visit Enquiry* - ${CONFIG.companyName}`, "", ...pairs.map(([k, v]) => `*${k}:* ${v}`)].join("\n");
}

function makePDF(pairs) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setFillColor(27, 107, 70);
  doc.rect(0, 0, 210, 36, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold"); doc.setFontSize(20);
  doc.text(CONFIG.companyName, 14, 17);
  doc.setFont("helvetica", "normal"); doc.setFontSize(11);
  doc.text("Site Visit Enquiry", 14, 26);
  doc.text(new Date().toLocaleString("en-IN"), 196, 26, { align: "right" });

  let y = 48;
  pairs.forEach(([k, raw], i) => {
    const lines = doc.splitTextToSize(String(raw).replace(/₹/g, "Rs. "), 112);
    const h = Math.max(lines.length * 6, 8) + 4;
    if (y + h > 275) { doc.addPage(); y = 25; }
    if (i % 2 === 0) { doc.setFillColor(243, 246, 244); doc.rect(14, y - 6, 182, h, "F"); }
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(107, 122, 114);
    doc.text(k, 18, y);
    doc.setFont("helvetica", "normal"); doc.setTextColor(23, 32, 27);
    doc.text(lines, 80, y);
    y += h;
  });

  doc.setDrawColor(201, 162, 74);
  doc.line(14, 284, 196, 284);
  doc.setFontSize(9); doc.setTextColor(107, 122, 114);
  doc.text("Building Trust, Creating Tomorrow", 14, 291);
  return doc;
}

async function sendOwnerEmail(pairs) {
  if (!CONFIG.ownerEmailEndpoint) return "skipped";
  try {
    const fd = new FormData();
    fd.append("_subject", `New site visit enquiry: ${val("name")}`);
    pairs.forEach(([k, v]) => fd.append(k, v));
    const r = await fetch(CONFIG.ownerEmailEndpoint, { method: "POST", body: fd, headers: { Accept: "application/json" } });
    return r.ok ? "sent" : "failed";
  } catch (err) {
    console.error(err);
    return "failed";
  }
}

const safeName = s => s.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "visitor";

function renderStatus(rows) {
  const ul = $("status");
  ul.innerHTML = "";
  rows.forEach(([text, state], i) => {
    const li = document.createElement("li");
    li.className = state;
    li.style.animationDelay = `${0.15 + i * 0.12}s`;
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.textContent = state === "ok" ? "✓" : state === "skip" ? "–" : "!";
    const label = document.createElement("span");
    label.textContent = text;
    li.append(dot, label);
    ul.appendChild(li);
  });
}

function showDone(rows) {
  form.hidden = true;
  renderStatus(rows);
  done.classList.add("show");
  done.scrollIntoView({ behavior: "smooth", block: "center" });
}

form.addEventListener("input", e => {
  const f = e.target.closest(".field");
  if (f && f.classList.contains("bad") && isValidField(e.target.id)) f.classList.remove("bad");
  progress();
});
form.addEventListener("change", progress);

document.querySelectorAll('input[name="cab"]').forEach(r => r.addEventListener("change", () => {
  cabMore.classList.toggle("open", cabYes());
  progress();
}));

form.addEventListener("submit", async e => {
  e.preventDefault();
  if (!validate()) return;
  submitBtn.classList.add("loading");

  const pairs = buildPairs();
  waUrl = `https://wa.me/${CONFIG.whatsappNumber}?text=${encodeURIComponent(waMessage(pairs))}`;
  const waWin = window.open(waUrl, "_blank"); // opened straight from the click so browsers allow it

  let pdfOk = true;
  try {
    makePDF(pairs).save(`Site-Visit-${safeName(val("name"))}-${val("date")}.pdf`);
  } catch (err) {
    console.error(err);
    pdfOk = false;
  }

  const emailState = await sendOwnerEmail(pairs);
  submitBtn.classList.remove("loading");

  showDone([
    [pdfOk ? "PDF copy downloaded to your device" : "PDF could not be created", pdfOk ? "ok" : "fail"],
    [emailState === "sent" ? "Enquiry emailed to the owner"
      : emailState === "skipped" ? "Owner email is not set up yet"
      : "Owner email could not be sent", emailState === "sent" ? "ok" : emailState === "skipped" ? "skip" : "fail"],
    [waWin ? "WhatsApp message opened. Press send to notify the owner"
      : "WhatsApp was blocked. Use the button below", waWin ? "ok" : "fail"]
  ]);
});

$("waAgain").addEventListener("click", () => window.open(waUrl, "_blank"));

$("again").addEventListener("click", () => {
  form.reset();
  form.hidden = false;
  done.classList.remove("show");
  cabMore.classList.remove("open");
  document.querySelectorAll(".field.bad").forEach(f => f.classList.remove("bad"));
  progress();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

progress();
