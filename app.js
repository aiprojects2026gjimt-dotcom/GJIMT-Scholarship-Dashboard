"use strict";

// ==========================================
// GJIMT SCHOLARSHIP PORTAL
// ==========================================
// SCRIPT_URL = your deployed Google Apps Script web app (Code.gs in Apps_Script_Original).
// All data (registrations, DMC files, admin data) lives in Google Sheets / Google Drive.
// Nothing is saved in this browser.

const SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbwh0Mm3eAhiUY3cyqdb1OFNhGODfBbt10IQWYk7IzZxp1Vl7LIm_iUjo1tBehwNBJb17A/exec";

const MAX_DMC_BYTES = 5 * 1024 * 1024;
const DMC_TYPES = ["application/pdf", "image/jpeg", "image/png"];

let adminToken = null;
let studentToken = null;
let allStudents = [];
let cachedStudents = [];
let currentCardDataUrl = "";
let currentCardName = "GJIMT_Reward_Card.jpg";

// ==========================================
// COMMON FUNCTIONS
// ==========================================

async function postToScript(payload) {
  const response = await fetch(SCRIPT_URL, {
    method: "POST",
    body: new URLSearchParams(payload),
    redirect: "follow"
  });
  if (!response.ok) throw new Error("Server returned HTTP " + response.status);
  const result = await response.json();
  if (result.success !== true && result.ok !== true) {
    throw new Error(result.message || result.error || "Request failed.");
  }
  return result;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("Could not read the DMC file."));
    reader.readAsDataURL(file);
  });
}

async function unlockStudentRegistration(event) {
  event.preventDefault();
  const input = document.getElementById("studentAccessPassword");
  const button = event.currentTarget.querySelector("button[type=submit]");
  const msg = document.getElementById("studentAccessMessage");
  button.disabled = true; msg.textContent = "Verifying access...";
  try {
    const result = await postToScript({action: "studentLogin", password: input.value});
    if (!result.token) throw new Error("Registration access is not configured.");
    studentToken = result.token; msg.textContent = "";
    showView("studentView");
  } catch (error) { msg.textContent = error.message; }
  finally { input.value = ""; button.disabled = false; }
}

function showView(id) {
  if (id === "welcomeView") studentToken = null;
  if (id === "studentView" && !studentToken) id = "studentAccessView";
  document.querySelectorAll(".view").forEach(view => {
    view.classList.remove("active");
  });

  const selected = document.getElementById(id);

  if (selected) {
    selected.classList.add("active");
  }

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

function setText(id, value) {
  const element = document.getElementById(id);

  if (element) {
    element.textContent = value;
  }
}

function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]
  );
}

// ==========================================
// SCHOLARSHIP CALCULATION
// ==========================================

function scholarshipFor(percentage) {
  if (percentage >= 95) return 100;
  if (percentage >= 90) return 50;
  if (percentage >= 80) return 30;
  if (percentage >= 70) return 20;

  return 0;
}

function updateScholarshipPreview() {
  const input = document.getElementById("marksObtained");

  if (!input) return;

  const raw = input.value;

  const marks = raw === "" ? 0 : Number(raw);

  const percentage =
    Math.max(0, Math.min(500, marks)) / 500 * 100;

  const scholarship = scholarshipFor(percentage);

  setText(
    "percentageValue",
    percentage.toFixed(2) + "%"
  );

  setText(
    "scholarshipValue",
    raw === ""
      ? "—"
      : scholarship
        ? scholarship + "%"
        : "Not eligible"
  );

  setText(
    "scholarshipHint",
    raw === ""
      ? "Enter marks to check your slab"
      : scholarship
        ? "Provisional merit slab"
        : "Minimum eligibility is 70%"
  );
}

// ==========================================
// SPECIAL CASE SCHOLARSHIP (CLASS 9 / 10)
// ==========================================

function handleSpecialCase() {
  const required = document.getElementById("scholarshipRequired")?.value || "";
  const classGroup = document.getElementById("specialClassGroup");
  const marksGroup = document.getElementById("specialMarksGroup");
  const result = document.getElementById("specialResult");
  const classSelect = document.getElementById("specialClass");
  const marksInput = document.getElementById("specialMarks");
  if (!classGroup || !marksGroup || !result || !classSelect || !marksInput) return;

  if (required === "Yes") {
    classGroup.classList.remove("special-hidden");
    classSelect.required = true;
    if (classSelect.value) {
      marksGroup.classList.remove("special-hidden");
      marksInput.required = true;
    } else {
      marksGroup.classList.add("special-hidden");
      result.classList.add("special-hidden");
      marksInput.required = false;
    }
    calculateSpecialScholarship();
  } else {
    classGroup.classList.add("special-hidden");
    marksGroup.classList.add("special-hidden");
    result.classList.add("special-hidden");
    classSelect.required = false;
    marksInput.required = false;
    classSelect.value = "";
    marksInput.value = "";
    marksInput.setCustomValidity("");
    document.getElementById("specialPercentageValue").value = "";
    document.getElementById("specialScholarshipAmount").value = "";
    setText("specialPercentage", "0.00%");
    setText("specialScholarship", "Not Applicable");
  }
}

function calculateSpecialScholarship() {
  const required = document.getElementById("scholarshipRequired")?.value || "";
  const selectedClass = document.getElementById("specialClass")?.value || "";
  const marksInput = document.getElementById("specialMarks");
  if (!marksInput) return;
  const result = document.getElementById("specialResult");
  const amount = document.getElementById("specialScholarshipAmount");
  const percentageValue = document.getElementById("specialPercentageValue");
  if (required !== "Yes" || !selectedClass) return;
  if (marksInput.value === "") {
    result.classList.add("special-hidden");
    percentageValue.value = "";
    amount.value = "";
    return;
  }
  const marks = Number(marksInput.value);
  if (!Number.isInteger(marks) || marks < 0 || marks > 800) {
    marksInput.setCustomValidity("Enter marks between 0 and 800.");
    result.classList.remove("special-hidden");
    setText("specialPercentage", "—");
    setText("specialScholarship", "—");
    percentageValue.value = "";
    amount.value = "";
    return;
  }
  marksInput.setCustomValidity("");
  const percentage = marks / 800 * 100;
  const scholarship = scholarshipFor(percentage);
  result.classList.remove("special-hidden");
  setText("specialPercentage", percentage.toFixed(2) + "%");
  setText("specialScholarship", scholarship ? scholarship + "%" : "Not eligible");
  percentageValue.value = percentage.toFixed(2);
  amount.value = String(scholarship);
}

// ==========================================
// REWARD CARD (drawn on canvas over the tier image)
// ==========================================

const CARD_TIERS = {
  100: { key: "platinum", color: "#4a0b14" },
  50:  { key: "gold",     color: "#0f2652" },
  30:  { key: "silver",   color: "#0f2652" },
  20:  { key: "bronze",   color: "#0f2652" }
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Card image could not be loaded."));
    img.src = src;
  });
}

async function buildRewardCard(scholarship, name, school, rewardId) {
  const tier = CARD_TIERS[scholarship];
  if (!tier || !window.CARD_IMAGES || !window.CARD_IMAGES[tier.key]) return "";
  try { await document.fonts.load("700 30px Rajdhani"); } catch (e) { /* fallback font */ }

  const img = await loadImage(window.CARD_IMAGES[tier.key]);
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);

  const sx = canvas.width / 1600;
  const x = 610 * sx;
  const maxWidth = 620 * sx;
  const rows = [[name, 595], [school, 640], [rewardId, 685]];

  ctx.fillStyle = tier.color;
  ctx.textBaseline = "middle";
  rows.forEach(([text, y]) => {
    let size = 32 * sx;
    const minSize = 17 * sx;
    const set = () => { ctx.font = "700 " + size + "px Rajdhani, 'Arial Narrow', Arial, sans-serif"; };
    set();
    while (ctx.measureText(text).width > maxWidth && size > minSize) { size -= 1; set(); }
    let out = text;
    while (ctx.measureText(out).width > maxWidth && out.length > 3) out = out.slice(0, -1);
    if (out !== text) out = out.trimEnd() + "…";
    ctx.fillText(out, x, y * sx);
  });

  return canvas.toDataURL("image/jpeg", 0.88);
}

function downloadRewardCard() {
  if (!currentCardDataUrl) return;
  const link = document.createElement("a");
  link.href = currentCardDataUrl;
  link.download = currentCardName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

// ==========================================
// STUDENT REGISTRATION
// ==========================================

async function submitStudentForm(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const msg = document.getElementById("formMessage");
  const btn = document.getElementById("submitBtn");

  if (!studentToken) { showView("studentAccessView"); return; }
  if (!form.reportValidity()) return;

  const data = Object.fromEntries(new FormData(form).entries());
  delete data.dmcFile; // sent separately as base64

  const mainMarks = document.getElementById("marksObtained");
  const expectedMarks = document.getElementById("expectedClass12Marks");
  data.marksObtained = mainMarks ? mainMarks.value : "";
  data.expectedClass12Marks = expectedMarks ? expectedMarks.value : "";

  data.scholarshipRequired = document.getElementById("scholarshipRequired")?.value || "";
  data.specialClass = document.getElementById("specialClass")?.value || "";
  data.specialMarks = document.getElementById("specialMarks")?.value || "";
  data.specialPercentage = document.getElementById("specialPercentageValue")?.value || "";
  data.specialScholarshipAmount = document.getElementById("specialScholarshipAmount")?.value || "";
  data.consent = form.elements.consent.checked ? "true" : "false";

  const marks = Number(data.marksObtained);

  if (!/^[6-9]\d{9}$/.test(data.studentMobile) || !/^[6-9]\d{9}$/.test(data.fatherMobile)) {
    msg.textContent = "Enter valid 10-digit Indian mobile numbers.";
    return;
  }
  if (!/^\d{6}$/.test(data.pinCode)) {
    msg.textContent = "Enter a valid 6-digit PIN code.";
    return;
  }
  if (data.marksObtained === "" || !Number.isInteger(marks) || marks < 0 || marks > 500) {
    msg.textContent = "Marks must be between 0 and 500.";
    return;
  }
  if (data.scholarshipRequired === "Yes") {
    const specialMarks = Number(data.specialMarks);
    if (!["8", "9", "10"].includes(data.specialClass)) {
      msg.textContent = "Please select Class 8, 9 or 10 for the Special Case Scholarship.";
      return;
    }
    if (data.specialMarks === "" || !Number.isInteger(specialMarks) || specialMarks < 0 || specialMarks > 800) {
      msg.textContent = "Special Case marks must be between 0 and 800.";
      return;
    }
  }

  // DMC validation
  const dmcInput = document.getElementById("dmcFile");
  const dmc = dmcInput && dmcInput.files ? dmcInput.files[0] : null;
  if (!dmc) {
    msg.textContent = "Please upload your Class 10 / 11 DMC.";
    return;
  }
  if (!DMC_TYPES.includes(dmc.type)) {
    msg.textContent = "DMC must be a PDF, JPG or PNG file.";
    return;
  }
  if (dmc.size > MAX_DMC_BYTES) {
    msg.textContent = "DMC file is too large. Maximum size is 5 MB.";
    return;
  }

  if (!form.elements.consent.checked) {
    msg.textContent = "Please accept the consent declaration.";
    return;
  }

  const percentage = marks / 500 * 100;
  const scholarship = scholarshipFor(percentage);

  data.parentMobile = data.fatherMobile;
  data.class12BoardRollNumber = data.boardRollNumber || "";
  data.calculatedPercentage = percentage.toFixed(2);
  data.percentage = percentage.toFixed(2);
  data.estimatedScholarship = String(scholarship);
  data.scholarship = String(scholarship);
  data.fullAddress = data.currentAddress || data.permanentAddress || "";

  btn.disabled = true;
  btn.textContent = "Uploading DMC & saving...";
  msg.textContent = "";

  try {
    data.action = "register";
    data.studentToken = studentToken;
    data.dmcName = dmc.name;
    data.dmcMime = dmc.type;
    data.dmcBase64 = await readFileAsBase64(dmc);

    const result = await postToScript(data);

    const voucherNo = result.registrationId || result.voucherNo || result.voucher || "";
    if (!voucherNo) {
      throw new Error("Registration response did not include a Reward ID. Check the Google Sheet before trying again.");
    }

    setText("successName", data.candidateName);
    setText("successVoucher", voucherNo);
    setText("successClass", data.selectedClass);
    setText("successPercentage", percentage.toFixed(2) + "%");

    const img = document.getElementById("rewardCardImg");
    const loading = document.getElementById("rewardCardLoading");
    const notEligible = document.getElementById("notEligibleNote");
    const dlBtn = document.getElementById("downloadCardBtn");
    const emailStatus = document.getElementById("emailStatus");
    img.style.display = "none";
    notEligible.style.display = "none";
    loading.style.display = "block";
    emailStatus.textContent = "";
    currentCardDataUrl = "";

    showView("successView");

    if (!scholarship) {
      loading.style.display = "none";
      notEligible.style.display = "block";
      dlBtn.style.display = "none";
    } else {
      dlBtn.style.display = "";
      currentCardDataUrl = await buildRewardCard(scholarship, data.candidateName, data.schoolName, voucherNo);
      currentCardName = "GJIMT_Reward_Card_" + voucherNo.replace(/[^A-Za-z0-9]+/g, "_") + ".jpg";
      loading.style.display = "none";
      img.src = currentCardDataUrl;
      img.style.display = "block";

      // Email the card + all details (server uses the email saved in the sheet).
      emailStatus.textContent = "Sending reward card to your email...";
      try {
        await postToScript({
          action: "emailCard",
          studentToken: data.studentToken,
          voucherNo: voucherNo,
          cardBase64: currentCardDataUrl.split(",")[1]
        });
        emailStatus.textContent = "✓ Reward card sent to " + data.email;
      } catch (mailErr) {
        console.error("Email error:", mailErr);
        emailStatus.textContent = "Email could not be sent right now. Please download your card above.";
      }
    }

    studentToken = null;
    form.reset();
    updateScholarshipPreview();
    handleSpecialCase();
    msg.textContent = "";

  } catch (error) {
    if (error.message.includes("Registration access expired")) {
      studentToken = null; showView("studentAccessView");
      setText("studentAccessMessage", "Session expired. Enter the password again; your form details are retained.");
    }
    console.error("Registration error:", error);
    msg.textContent =
      "Registration could not be confirmed. Please check Google Sheets before retrying. " + error.message;
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Submit Registration <span>→</span>';
  }
}

// ==========================================
// ADMIN LOGIN (verified by Google Apps Script)
// ==========================================

async function submitAdminLogin(event) {
  event.preventDefault();
  const username = document.getElementById("adminUsername").value;
  const password = document.getElementById("adminPassword").value;
  const msg = document.getElementById("loginMessage");
  const submit = event.currentTarget.querySelector("button[type=submit]");

  msg.textContent = "Checking...";
  submit.disabled = true;
  try {
    const result = await postToScript({ action: "adminLogin", username: username, password: password });
    adminToken = result.token;
    msg.textContent = "";
    showView("adminView");
    await refreshAdminData();
  } catch (error) {
    adminToken = null;
    msg.textContent = error.message || "Login failed.";
  } finally {
    submit.disabled = false;
  }
}

// ==========================================
// ADMIN DATA (always fetched from Google Sheet)
// ==========================================

async function refreshAdminData() {
  if (!adminToken) return;
  setText("studentCount", "Loading from Google Sheet...");
  try {
    const result = await postToScript({ action: "adminList", token: adminToken });
    allStudents = Array.isArray(result.students) ? result.students : [];
    loadDashboard();
    loadStudents();
  } catch (error) {
    showAdminError(error);
    setText("studentCount", "Could not load data");
  }
}

function loadDashboard() {
  const rows = allStudents;
  const stats = {
    total: rows.length, eligible: 0, notEligible: 0,
    scholarship100: 0, scholarship50: 0, scholarship30: 0, scholarship20: 0,
    class9: 0, class10: 0, class11: 0
  };

  rows.forEach(row => {
    const scholarship = Number(row.scholarship) || 0;
    if (scholarship > 0) stats.eligible++; else stats.notEligible++;
    if (scholarship === 100) stats.scholarship100++;
    if (scholarship === 50) stats.scholarship50++;
    if (scholarship === 30) stats.scholarship30++;
    if (scholarship === 20) stats.scholarship20++;
    if (String(row.selectedClass) === "9") stats.class9++;
    if (String(row.selectedClass) === "10") stats.class10++;
    if (String(row.selectedClass) === "11") stats.class11++;
  });

  const ids = {
    total: "statTotal", eligible: "statEligible", notEligible: "statNot",
    scholarship100: "stat100", scholarship50: "stat50", scholarship30: "stat30", scholarship20: "stat20",
    class9: "class9", class10: "class10", class11: "class11"
  };
  Object.keys(ids).forEach(key => setText(ids[key], stats[key]));
  setText("eligibleTotal", stats.eligible);
}

function loadStudents() {
  if (!adminToken) return;

  const search = document.getElementById("searchStudents").value.toLowerCase();
  const selectedClass = document.getElementById("filterClass").value;
  const selectedSlab = document.getElementById("filterSlab").value;

  cachedStudents = allStudents.filter(row => {
    const searchable = [row.candidateName, row.fatherName, row.schoolName,
      row.studentMobile, row.voucherNo, row.email].join(" ").toLowerCase();
    return (!search || searchable.includes(search)) &&
      (selectedClass === "all" || String(row.selectedClass) === selectedClass) &&
      (selectedSlab === "all" || String(row.scholarship) === selectedSlab);
  });

  const tbody = document.getElementById("studentTableBody");

  if (!cachedStudents.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty-cell">No matching student registrations found.</td></tr>';
    setText("studentCount", "0 registrations shown");
    return;
  }

  tbody.innerHTML = cachedStudents.map(row => {
    const scholarship = Number(row.scholarship) || 0;
    const dmcCell = /^https:\/\//.test(row.dmcLink || "")
      ? '<a href="' + esc(row.dmcLink) + '" target="_blank" rel="noopener">View</a>'
      : "—";
    return `
      <tr>
        <td>${esc(row.candidateName)}<br><small>${esc(row.schoolName)}</small></td>
        <td>Class ${esc(row.selectedClass)}</td>
        <td>${Number(row.marksObtained)} / 500</td>
        <td>${(Number(row.percentage) || 0).toFixed(2)}%</td>
        <td><span class="slab-pill ${scholarship ? "" : "none"}">${scholarship ? scholarship + "%" : "Not eligible"}</span></td>
        <td>${esc(row.studentMobile)}</td>
        <td>${esc(row.voucherNo)}</td>
        <td>${esc(row.timestamp)}</td>
        <td>${dmcCell}</td>
      </tr>
    `;
  }).join("");

  setText("studentCount", cachedStudents.length + " registration(s) shown");
}

// ==========================================
// CSV EXPORT (from data fetched out of Google Sheet)
// ==========================================

function exportCsv() {
  if (!adminToken) { alert("Please log in first."); return; }
  if (!cachedStudents.length) { alert("No records to export."); return; }

  const columns = [
    "candidateName", "fatherName", "motherName", "studentMobile", "fatherMobile", "email",
    "currentAddress", "pinCode", "state", "schoolName", "schoolAddress", "boardRollNumber",
    "selectedClass", "marksObtained", "percentage", "scholarship", "stream", "subjectName",
    "expectedClass12Marks", "scholarshipRequired", "specialClass", "specialMarks",
    "specialPercentage", "specialScholarshipAmount", "voucherNo", "timestamp", "status", "dmcLink"
  ];

  const csvEscape = value => {
    let text = String(value ?? "");
    if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };

  const lines = [
    columns.map(csvEscape).join(","),
    ...cachedStudents.map(row => columns.map(key => csvEscape(row[key])).join(","))
  ];

  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "GJIMT_Scholarship_Registrations.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ==========================================
// LOGOUT
// ==========================================

function logoutAdmin() {
  adminToken = null;
  allStudents = [];
  cachedStudents = [];
  document.getElementById("adminLoginForm").reset();
  setText("loginMessage", "");
  showView("welcomeView");
}

// ==========================================
// ERROR HANDLING
// ==========================================

function showAdminError(error) {
  console.error(error);
  alert(error?.message || "Could not load admin data.");
}

// ==========================================
// INITIALIZATION
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
  updateScholarshipPreview();
  handleSpecialCase();
});
