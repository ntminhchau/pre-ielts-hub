/* ============================================================================
   PRE-IELTS CORNER — SHARED LESSON ENGINE (V1.0)
   Supports: ?id=<lesson-id> & ?open=listening|parta|vocab|quiz
   Themes: vocab | grammar | reading | listening | exercises
   ============================================================================ */

const DEFAULT_CLASSROOM_SYNC_URL = "https://script.google.com/macros/s/AKfycbw16hoYF8A2w7oNFAXJl1KX31TayK2aTCJLqE0IB1hL9qw2-9a0d8Ec0BF51pY3qFtWpg/exec";

let LESSON_DATA = null;
let LESSON_KEY = "demo-lesson";
let PUBLIC_HOMEWORK_URL = "";
let CLASSROOM_SYNC_URL = DEFAULT_CLASSROOM_SYNC_URL;

let SLIDES = [];
let UNIT_VOCAB_GROUPS = [];
let VOCAB_QUIZ_BANK = [];
let LOCAL_DICT = {};
let HW_SECTIONS = [];
let LISTENING_TRACKS = [];

let verifiedStudent = null;
let isSubmittedLocked = false;
let isTeacherPreview = false;
let pendingModalAction = null;
let teacherUnlocked = false;
let teacherPinValue = "";
let cachedTeacherRecords = [];

let currentSlideIdx = 0;
let prevMountedSlideIdx = null;
let presSlideDomCache = {};
let slideZoom = 1;
let lessonRenderedOnce = false;
let vocabListRenderedOnce = false;
let listeningLabRenderedOnce = false;

let curLLTrackIdx = 0;
let hwPinnedVocab = [];
const activeSlotMap = {};

/* ============================================================================
   UTILITIES
   ============================================================================ */
function norm(s) {
  return String(s || "").trim().toLowerCase().replace(/[’']/g, "'").replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").replace(/\.$/, "");
}
function esc(s) {
  return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
function renderGlossaryHtml(entries) {
  return (entries || []).map(([en, vi]) => `<b class="gl-en">${esc(en)}</b>: ${esc(vi)}`).join(" &nbsp;•&nbsp; ");
}
function setToast(msg, color = "#1565c0") {
  const el = document.getElementById("saveToastMsg");
  if (!el) return;
  el.style.color = color;
  el.textContent = msg;
}
function shuffleArr(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function shuffleNotAligned(arr) {
  const n = arr.length;
  if (n <= 1) return arr.slice();
  for (let attempt = 0; attempt < 60; attempt++) {
    const copy = shuffleArr(arr);
    let fixed = false;
    for (let i = 0; i < n; i++) { if (copy[i] === arr[i]) { fixed = true; break; } }
    if (!fixed) return copy;
  }
  return arr.slice(1).concat([arr[0]]);
}
function togglePillUsed(el) { el.classList.toggle("used"); }
function speakEnglish(text, audioUrl) {
  if (audioUrl) { try { new Audio(audioUrl).play(); return; } catch (_) {} }
  if (window.speechSynthesis && text) {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US"; u.rate = 0.95;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }
}

/* ============================================================================
   BOOT: LOAD LESSON JSON BY ?id=...
   ============================================================================ */
async function bootLesson() {
  const qs = new URLSearchParams(window.location.search);
  const lessonId = (qs.get("id") || "03-house-home-demo").replace(/[^a-zA-Z0-9_-]/g, "");
  const openParam = (qs.get("open") || "").toLowerCase().trim();

  try {
    const res = await fetch(`lessons/${lessonId}.json?t=${Date.now()}`);
    if (!res.ok) throw new Error(`Không tìm thấy file lessons/${lessonId}.json (HTTP ${res.status})`);
    LESSON_DATA = await res.json();
  } catch (err) {
    document.getElementById("bootErrorHost").innerHTML = `
      <div class="boot-error-card">
        <h3 style="margin:0 0 8px;">Không tải được dữ liệu bài học (<code>lessons/${esc(lessonId)}.json</code>)</h3>
        <p style="margin:0 0 8px;">Nếu bạn đang mở file <code>lesson.html</code> trực tiếp từ máy (<code>file://</code>), trình duyệt sẽ chặn lệnh tải file JSON vì lý do bảo mật.</p>
        <p style="margin:0;"><b>Cách test đúng:</b> upload cả thư mục <code>pre-ielts-hub</code> lên GitHub Pages (hoặc chạy bằng VS Code Live Server / <code>python -m http.server</code>) rồi mở <code>lesson.html?id=${esc(lessonId)}</code>.</p>
        <div style="margin-top:8px; font-size:12.5px; color:#546e7a;">Chi tiết: ${esc(err.message || err)}</div>
      </div>
    `;
    document.getElementById("hwModuleRoot").style.display = "none";
    return;
  }

  LESSON_KEY = LESSON_DATA.lessonKey || lessonId;
  PUBLIC_HOMEWORK_URL = LESSON_DATA.publicUrl || window.location.href.split("?")[0] + "?id=" + lessonId;
  CLASSROOM_SYNC_URL = LESSON_DATA.syncUrl || DEFAULT_CLASSROOM_SYNC_URL;

  const theme = (LESSON_DATA.theme || "vocab").toLowerCase();
  document.documentElement.setAttribute("data-theme", theme);
  document.title = LESSON_DATA.title || `Lesson — ${LESSON_KEY}`;
  document.getElementById("topBrandTitle").textContent = LESSON_DATA.brandTitle || LESSON_DATA.title || LESSON_KEY;
  document.getElementById("teacherModalTitle").textContent = `Chế độ giáo viên — ${LESSON_DATA.title || LESSON_KEY}`;
  document.getElementById("trackerKeyCode").textContent = LESSON_KEY;
  document.getElementById("cwTitleInp").value = LESSON_DATA.classroomTitle || LESSON_DATA.title || LESSON_KEY;
  document.getElementById("cwDescInp").value = LESSON_DATA.classroomDesc || "Các bạn vào link đính kèm, đăng nhập bằng đúng Gmail đã tham gia lớp Google Classroom để làm bài tập về nhà.";

  SLIDES = Array.isArray(LESSON_DATA.slides) ? LESSON_DATA.slides : [];
  UNIT_VOCAB_GROUPS = Array.isArray(LESSON_DATA.vocabGroups) ? LESSON_DATA.vocabGroups : [];
  VOCAB_QUIZ_BANK = Array.isArray(LESSON_DATA.quizBank) ? LESSON_DATA.quizBank : [];
  LOCAL_DICT = LESSON_DATA.localDict || {};
  HW_SECTIONS = Array.isArray(LESSON_DATA.homework) ? LESSON_DATA.homework : [];
  LISTENING_TRACKS = (LESSON_DATA.listeningLab && Array.isArray(LESSON_DATA.listeningLab.tracks)) ? LESSON_DATA.listeningLab.tracks : [];

  // Toggle optional top sections
  if (SLIDES.length) {
    document.getElementById("lessonAccordion").style.display = "block";
    document.getElementById("topPresentBtn").style.display = "inline-block";
    if (LESSON_DATA.partATitle) document.getElementById("partAHeadTitle").textContent = LESSON_DATA.partATitle;
    document.getElementById("presSlideSel").innerHTML = SLIDES.map((s, i) => `<option value="${i}">${i+1}. ${esc(s.title)}</option>`).join("");
  }
  if (UNIT_VOCAB_GROUPS.length) {
    document.getElementById("vocabListAccordion").style.display = "block";
    if (LESSON_DATA.vocabListTitle) document.getElementById("vlHeadTitle").textContent = LESSON_DATA.vocabListTitle;
  }
  if (VOCAB_QUIZ_BANK.length) {
    document.getElementById("topQuizBtn").style.display = "inline-block";
    const vlq = document.getElementById("vlQuizBtn");
    if (vlq) { vlq.style.display = "inline-block"; vlq.textContent = `🧠 Làm Quiz (${VOCAB_QUIZ_BANK.length} câu)`; }
  }
  if (LISTENING_TRACKS.length) {
    document.getElementById("listeningLabAccordion").style.display = "block";
    document.getElementById("topListenBtn").style.display = "inline-block";
    if (LESSON_DATA.listeningLab.title) document.getElementById("llHeadTitle").textContent = LESSON_DATA.listeningLab.title;
    if (LESSON_DATA.listeningLab.subtitle) document.getElementById("llHeadSub").textContent = LESSON_DATA.listeningLab.subtitle;
  }

  const hasHw = LESSON_DATA.hasHomework !== false && HW_SECTIONS.length > 0;
  if (!hasHw) {
    document.getElementById("hwModuleRoot").style.display = "none";
    document.getElementById("topStuBadge").style.display = "none";
    document.getElementById("saveStateBadge").style.display = "none";
    document.getElementById("topAssignBtn").style.display = "none";
    document.getElementById("topTrackerBtn").style.display = "none";
  } else {
    renderAllHomeworkSections();
    restoreLocalStudentState();
    initHwHighlighter(true);
    loadHwHighlights();
  }

  paintTimer();
  initAnnotListeners();
  loadHwVocab();

  // Auto-open section based on ?open=...
  if (openParam === "listening" && LISTENING_TRACKS.length) {
    jumpToListeningLab();
  } else if (openParam === "vocab" && UNIT_VOCAB_GROUPS.length) {
    if (!document.getElementById("vocabListAccBody").classList.contains("open")) toggleVocabListAccordion();
    document.getElementById("vocabListAccordion").scrollIntoView({ behavior: "smooth" });
  } else if (openParam === "parta" && SLIDES.length) {
    if (!document.getElementById("lessonAccBody").classList.contains("open")) toggleLessonAccordion();
    document.getElementById("lessonAccordion").scrollIntoView({ behavior: "smooth" });
  } else if (openParam === "quiz" && VOCAB_QUIZ_BANK.length) {
    openVocabQuiz();
  }
}

/* ============================================================================
   LISTENING LAB ENGINE (PORTED FROM lesson1.html + CLASS/HW LOCK)
   ============================================================================ */
function isHwTranscriptUnlocked() {
  if (isTeacherPreview) return true;
  if (LESSON_DATA && LESSON_DATA.listeningLab && LESSON_DATA.listeningLab.unlockAllTranscripts) return true;
  if (isSubmittedLocked) return true;
  try {
    const em = (verifiedStudent && verifiedStudent.email) || (document.getElementById("stuEmailInp") && document.getElementById("stuEmailInp").value.trim().toLowerCase()) || "";
    if (em && localStorage.getItem(`hw_submitted_${LESSON_KEY}_${em}`) === "1") return true;
    if (localStorage.getItem(`hw_submitted_any_${LESSON_KEY}`) === "1") return true;
  } catch (_) {}
  return false;
}

function isTrackUnlocked(track) {
  if (!track) return false;
  if ((track.scope || "class").toLowerCase() === "class") return true;
  return isHwTranscriptUnlocked();
}

function toggleListeningLabAccordion(forceOpen) {
  const body = document.getElementById("listeningLabAccBody");
  const btn = document.getElementById("llToggleBtn");
  const isOpen = (typeof forceOpen === "boolean")
    ? (body.classList.toggle("open", forceOpen), forceOpen)
    : body.classList.toggle("open");
  if (isOpen && (!listeningLabRenderedOnce || true)) {
    listeningLabRenderedOnce = true;
    renderListeningLab(curLLTrackIdx);
  }
  btn.textContent = isOpen ? "Thu gọn ▲" : "Bung ra xem ▾";
}

function jumpToListeningLab(trackIdOrIdx) {
  if (!LISTENING_TRACKS.length) return;
  if (typeof trackIdOrIdx === "string") {
    const found = LISTENING_TRACKS.findIndex(t => t.id === trackIdOrIdx);
    if (found >= 0) curLLTrackIdx = found;
  } else if (typeof trackIdOrIdx === "number" && trackIdOrIdx >= 0 && trackIdOrIdx < LISTENING_TRACKS.length) {
    curLLTrackIdx = trackIdOrIdx;
  }
  toggleListeningLabAccordion(true);
  document.getElementById("listeningLabAccordion").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderListeningLab(tIdx) {
  if (!LISTENING_TRACKS.length) return;
  curLLTrackIdx = Math.max(0, Math.min(LISTENING_TRACKS.length - 1, tIdx || 0));
  const tabBar = document.getElementById("llTabBar");
  const bodyEl = document.getElementById("llTrackBody");

  tabBar.innerHTML = LISTENING_TRACKS.map((t, i) => {
    const unlocked = isTrackUnlocked(t);
    const isHw = (t.scope || "class").toLowerCase() === "hw";
    const lockIcon = unlocked ? (isHw ? "🔓 " : "") : "🔒 ";
    return `<button class="ll-tab-btn ${!unlocked ? "locked" : ""} ${i === curLLTrackIdx ? "active" : ""}" type="button" onclick="renderListeningLab(${i})">${lockIcon}${esc(t.title)}</button>`;
  }).join("");

  const track = LISTENING_TRACKS[curLLTrackIdx];
  const unlocked = isTrackUnlocked(track);
  const isHw = (track.scope || "class").toLowerCase() === "hw";
  const scopeTag = `<span class="ll-scope-tag ${isHw ? "hw" : "class"}">${isHw ? (unlocked ? "Homework • Đã mở khóa" : "Homework • Đang khóa") : "Trên lớp • Mở tự do"}</span>`;

  const audioBarHtml = track.audio ? `
    <div class="ll-audio-bar">
      <div class="ll-audio-top">
        <span class="ll-audio-label">🔊 Audio: ${esc(track.title)}</span>
        ${scopeTag}
      </div>
      <audio controls preload="metadata" src="${esc(track.audio)}">Trình duyệt không hỗ trợ audio.</audio>
    </div>
  ` : `<div class="ll-audio-bar"><div class="ll-audio-top"><span class="ll-audio-label">🎧 ${esc(track.title)}</span>${scopeTag}</div></div>`;

  if (!unlocked) {
    bodyEl.innerHTML = `
      ${audioBarHtml}
      <div class="ll-lock-box">
        <div style="font-size:20px; margin-bottom:6px;">🔒</div>
        <div><b>Transcript của bài nghe về nhà đang tạm khóa</b> để bạn tự luyện nghe trước khi xem chữ.</div>
        <div style="margin-top:4px;">Làm và bấm <b>Nộp bài</b> ở phần Homework bên dưới — ngay sau khi nộp, tab này sẽ tự mở khóa luôn (và lưu nhớ trên trình duyệt để lần sau vào ôn lại không cần kéo xuống dưới).</div>
        <div style="margin-top:10px;">
          <button class="reveal-btn-sm amber" type="button" onclick="document.getElementById('hwModuleRoot').scrollIntoView({behavior:'smooth'})">↓ Xuống phần Homework</button>
        </div>
      </div>
    `;
    return;
  }

  const sents = track.sentences || [];
  const passageContent = track.isNumbered
    ? sents.map((s, i) => `<div class="ll-sent line-sent" id="ll-s-${i}" onclick="showLLSentence(${i})">${esc(s.en)}</div>`).join("")
    : sents.map((s, i) => `<span class="ll-sent" id="ll-s-${i}" onclick="showLLSentence(${i})">${esc(s.en)}</span>`).join(" ");

  bodyEl.innerHTML = `
    ${audioBarHtml}
    <div class="ll-grid-2">
      <div class="ll-passage-wrap">
        <span class="ll-passage-hint">👆 Bấm vào từng câu tiếng Anh bên dưới để xem nghĩa tiếng Việt &amp; cụm từ hay:</span>
        <div class="ll-passage ${track.isNumbered ? "numbered-list" : ""}" id="llPassageArea">${passageContent}</div>
      </div>
      <div class="ll-inspector" id="llInspectorArea">
        <div style="color:#64748b; font-size:14px; text-align:center; padding-top:38px; line-height:1.6;">
          👈 Chạm vào <b>bất kỳ câu tiếng Anh nào</b> bên trái để xem bản dịch tiếng Việt và cụm từ vựng cần học!
        </div>
      </div>
    </div>
  `;
}

function closeLLMobileCard() {
  const old = document.getElementById("llMobileInlineCard");
  if (old) old.remove();
  document.querySelectorAll(".ll-sent").forEach(el => el.classList.remove("active"));
}

function saveLLVocabItem(word, vi) {
  addWordToNotebook(word, "", vi, "listening-lab", "");
}

function showLLSentence(sIdx) {
  const track = LISTENING_TRACKS[curLLTrackIdx];
  if (!track || !track.sentences || !track.sentences[sIdx]) return;
  document.querySelectorAll(".ll-sent").forEach((el, i) => el.classList.toggle("active", i === sIdx));
  const item = track.sentences[sIdx];

  const vSection = (item.vocab && item.vocab.length)
    ? `<div class="ll-lbl">📚 Cụm từ &amp; Từ vựng cần nắm</div>` + item.vocab.map(v => {
        const parts = String(v).split(":");
        const head = parts.length > 1 ? parts[0].trim() : "";
        const tail = parts.length > 1 ? parts.slice(1).join(":").trim() : String(v);
        const safeW = esc(head || tail).replace(/'/g, "\\'");
        const safeVi = esc(tail).replace(/'/g, "\\'");
        return `<div class="ll-vocab-tag">
          <div class="ll-v-text">✨ ${head ? `<b>${esc(head)}:</b> ${esc(tail)}` : esc(tail)}</div>
          ${head ? `<button class="vl-mini-btn" type="button" onclick="saveLLVocabItem('${safeW}', '${safeVi}')" title="Lưu vào Sổ từ vựng">+ Sổ</button>` : ""}
        </div>`;
      }).join("")
    : "";

  const formattedVi = esc(item.vi || "")
    .replace(/\s*—\s*([A-Za-zÀ-ỹ0-9_ .-]{1,25}:)/g, '<br><span class="ll-speaker">$1</span>')
    .replace(/^((?:\d+\.\s*)?)([A-Za-zÀ-ỹ0-9_ .-]{1,25}:)/, '$1<span class="ll-speaker">$2</span>');

  const safeEn = esc(item.en || "").replace(/'/g, "\\'");
  const innerHtml = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
      <div class="ll-lbl" style="margin-bottom:0;">🇻🇳 Nghĩa tiếng Việt (Câu ${sIdx + 1}/${track.sentences.length})</div>
      <div style="display:inline-flex; gap:4px;">
        <button class="ll-mini-btn" type="button" onclick="speakEnglish('${safeEn}')" title="Nghe đọc câu này">🔊</button>
        <button class="ll-mini-btn" style="padding:2px 8px;" type="button" onclick="closeLLMobileCard()">✕</button>
      </div>
    </div>
    <div class="ll-vi-txt">${formattedVi}</div>
    ${vSection}
    <div class="ll-nav-row">
      <button class="ll-mini-btn" type="button" onclick="showLLSentence(${sIdx - 1})" ${sIdx === 0 ? "disabled" : ""}>⬅ Câu trước</button>
      <button class="ll-mini-btn" type="button" onclick="showLLSentence(${sIdx + 1})" ${sIdx === track.sentences.length - 1 ? "disabled" : ""}>Câu sau ➔</button>
    </div>
  `;

  document.getElementById("llInspectorArea").innerHTML = innerHtml;
  const old = document.getElementById("llMobileInlineCard");
  if (old) old.remove();
  const activeSent = document.getElementById(`ll-s-${sIdx}`);
  if (activeSent) {
    const mc = document.createElement("div");
    mc.id = "llMobileInlineCard";
    mc.className = "ll-mobile-card";
    mc.innerHTML = innerHtml;
    activeSent.insertAdjacentElement("afterend", mc);
  }
}

/* ============================================================================
   HOMEWORK RENDERER (SUPPORTS: select, text, matching, writing + optional audio)
   ============================================================================ */
function renderAllHomeworkSections() {
  const nav = document.getElementById("hwSecNav");
  const wrap = document.getElementById("hwCardsContainer");
  nav.innerHTML = HW_SECTIONS.map(sec =>
    `<a class="sec-pill ${sec.optional ? "opt-p" : ""}" href="#card-${esc(sec.id)}">${esc(sec.shortLabel || sec.id.toUpperCase())}${sec.optional ? " ★" : ""}</a>`
  ).join("");

  let htmlOut = "";
  let renderedOptBanner = false;
  let renderedReqBanner = false;

  const reqSections = HW_SECTIONS.filter(s => !s.optional);
  const optSections = HW_SECTIONS.filter(s => s.optional);
  const reqTotal = reqSections.reduce((sum, s) => sum + (s.items ? s.items.length : 0), 0);

  HW_SECTIONS.forEach(sec => {
    if (!sec.optional && !renderedReqBanner) {
      renderedReqBanner = true;
      htmlOut += `<div class="part-banner"><h2>Part B — Homework: Phần bắt buộc</h2><p>Gồm <b>${reqSections.length} bài</b> (${reqTotal} câu tính điểm quy đổi thang 10).</p></div>`;
    }
    if (sec.optional && !renderedOptBanner) {
      renderedOptBanner = true;
      htmlOut += `<div class="part-banner opt-banner"><h2>Phần tự chọn (Optional — Bonus)</h2><p>Gồm <b>${optSections.length} bài ★</b> (điểm đúng tự chọn được cộng thêm, tổng tối đa 10/10).</p></div>`;
    }

    const cardCls = sec.optional ? "ex-card opt-card" : "ex-card req-card";
    const badgeHtml = sec.optional ? `<span class="tag-opt">Tự chọn</span>` : `<span class="tag-req">Bắt buộc</span>`;
    const audioHtml = sec.audio ? `
      <div class="hw-audio-inline">
        <div style="font-size:12.5px; font-weight:800; color:#6a1b9a;">🔊 Audio: ${esc(sec.title)}</div>
        <audio controls preload="metadata" src="${esc(sec.audio)}"></audio>
      </div>
    ` : "";

    let bodyHtml = "";
    if (sec.type === "select") {
      const words = sec.words || [];
      const wbHtml = words.length
        ? `<div class="word-bank-bar"><strong style="color:var(--primary-dark);">Word Box:</strong>${words.map(w => `<button class="wb-pill" type="button" onclick="fillHwWord('${esc(sec.id)}', '${esc(w)}', ${sec.items.length})">${esc(w)}</button>`).join("")}</div>`
        : "";
      const optsHtml = `<option value="">-- Chọn từ --</option>` + words.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join("");
      bodyHtml = `${wbHtml}<div class="hw-q-unified">${sec.items.map((it, i) => `
        <div class="q-item" id="q-${esc(sec.id)}-${i}">
          <div class="q-line">
            <span class="q-badge">${i+1}</span>
            ${it.bold
              ? `<span>${esc(it.pre || "")}</span> <b style="color:var(--primary-dark);">${esc(it.bold)}</b> <span>${esc(it.post || "")}</span> <span>→</span> <select class="hw-sel" id="inp-${esc(sec.id)}-${i}" onfocus="activeSlotMap['${esc(sec.id)}']=${i}">${optsHtml}</select>`
              : `<span>${esc(it.pre || "")}</span> <select class="hw-sel" id="inp-${esc(sec.id)}-${i}" onfocus="activeSlotMap['${esc(sec.id)}']=${i}">${optsHtml}</select> <span>${esc(it.post || "")}</span>`}
          </div>
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`).join("")}</div>`;
    } else if (sec.type === "text" || sec.type === "listening_gap") {
      const listHtml = `<div class="${sec.passageHtml ? "" : "hw-q-unified"}">${sec.items.map((it, i) => `
        <div class="q-item" id="q-${esc(sec.id)}-${i}">
          <div class="q-line">
            <span class="q-badge">${i+1}</span>
            <span>${esc(it.pre || "")}</span>
            <input class="ans-inp ${sec.compactInput ? "sm" : "md"}" id="inp-${esc(sec.id)}-${i}" type="text" placeholder="" spellcheck="false" />
            <span>${esc(it.post || "")}</span>
          </div>
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`).join("")}</div>`;
      const glossHtml = (sec.glossary && sec.glossary.length)
        ? `<div class="glossary-strip" style="margin-top:10px;"><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(sec.glossary)}</div>` : "";
      if (sec.passageHtml) {
        bodyHtml = `<div class="split-reading hw-split" style="--left-pct:${sec.leftPct || 50}%;">
          <div class="split-left"><div class="passage-box">${sec.passageHtml}</div></div>
          <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${sec.leftPct || 50})"></div>
          <div class="split-right">${listHtml}${glossHtml}</div>
        </div>`;
      } else {
        bodyHtml = listHtml + glossHtml;
      }
    } else if (sec.type === "matching") {
      const opts = `<option value="">--</option>` + (sec.choices || ["A","B","C","D","E","F"]).map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
      const cardsHtml = `<div class="ads-grid">${(sec.cards || []).map(c => `<div class="ad-card"><h4>${esc(c.title)}</h4><div>${esc(c.body)}</div></div>`).join("")}</div>`;
      const qHtml = (sec.items || []).map((it, i) => `
        <div class="q-item" id="q-${esc(sec.id)}-${i}">
          <div class="q-line">
            <span class="q-badge">${i+1}</span>
            <span style="flex:1;">${esc(it.text)}</span>
            <select class="hw-sel" style="min-width:68px;" id="inp-${esc(sec.id)}-${i}">${opts}</select>
          </div>
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`).join("");
      const glossHtml = (sec.glossary && sec.glossary.length)
        ? `<div class="glossary-strip" style="margin-top:10px;"><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(sec.glossary)}</div>` : "";
      bodyHtml = `<div class="split-reading hw-split" style="--left-pct:54%;">
        <div class="split-left">${cardsHtml}</div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, 54)"></div>
        <div class="split-right">${qHtml}${glossHtml}</div>
      </div>`;
    } else if (sec.type === "writing") {
      bodyHtml = (sec.items || []).map((it, i) => `
        <div class="q-item" id="q-${esc(sec.id)}-${i}">
          <div style="font-weight:700;">${esc(it.prompt)}</div>
          <input class="ans-inp full" id="inp-${esc(sec.id)}-${i}" type="text" placeholder="Viết 1 câu hoàn chỉnh bằng tiếng Anh..." spellcheck="false" />
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`).join("");
    }

    const llJumpBtnHtml = sec.linkedTrackId
      ? `<div id="llJumpWrap-${esc(sec.id)}" style="display:none;"><button class="ll-jump-btn" type="button" onclick="jumpToListeningLab('${esc(sec.linkedTrackId)}')">🎧 Luyện lại với Transcript trong Listening Lab ↗</button></div>`
      : "";

    htmlOut += `
      <section class="${cardCls}" id="card-${esc(sec.id)}">
        <div class="ex-head">
          <h3 class="ex-title">${esc(sec.title)}</h3>
          ${badgeHtml}
        </div>
        ${sec.direction ? `<div class="ex-dir">${sec.direction}</div>` : ""}
        ${audioHtml}
        ${bodyHtml}
        ${llJumpBtnHtml}
        <div class="slide-vocab-footer hw-ex-vocab" id="hwVocabFooter-card-${esc(sec.id)}"></div>
      </section>
    `;
  });

  wrap.innerHTML = htmlOut;
}

function revealPostSubmitListeningLinks() {
  HW_SECTIONS.forEach(sec => {
    if (!sec.linkedTrackId) return;
    const el = document.getElementById(`llJumpWrap-${sec.id}`);
    if (el) el.style.display = "block";
  });
  if (LISTENING_TRACKS.length && document.getElementById("listeningLabAccBody").classList.contains("open")) {
    renderListeningLab(curLLTrackIdx);
  }
}

function fillHwWord(secKey, word, totalLen) {
  if (isSubmittedLocked && !isTeacherPreview) return;
  let idx = activeSlotMap[secKey];
  if (idx === null || idx === undefined) {
    idx = Array.from({ length: totalLen }, (_, i) => i).find(i => !document.getElementById(`inp-${secKey}-${i}`).value);
    if (idx === undefined) idx = 0;
  }
  const sel = document.getElementById(`inp-${secKey}-${idx}`);
  if (sel) {
    sel.value = word;
    sel.focus();
    activeSlotMap[secKey] = (idx + 1) % totalLen;
    if (!isTeacherPreview) saveLocalProgress();
  }
}

/* ============================================================================
   SPLIT-SCREEN RESIZER
   ============================================================================ */
let activeResize = null;
function startSplitResize(e, resizerEl) {
  e.preventDefault();
  const container = resizerEl.closest(".split-reading");
  if (!container) return;
  resizerEl.classList.add("dragging");
  activeResize = { container, resizerEl };
  try { resizerEl.setPointerCapture(e.pointerId); } catch (_) {}
  document.body.style.userSelect = "none";
}
function moveSplitResize(e) {
  if (!activeResize) return;
  const { container } = activeResize;
  const rect = container.getBoundingClientRect();
  if (!rect.width) return;
  const pct = ((e.clientX - rect.left) / rect.width) * 100;
  container.style.setProperty("--left-pct", Math.max(28, Math.min(76, pct)).toFixed(1) + "%");
}
function endSplitResize() {
  if (!activeResize) return;
  activeResize.resizerEl.classList.remove("dragging");
  document.body.style.userSelect = "";
  activeResize = null;
  if (typeof syncAnnotCanvasSize === "function") syncAnnotCanvasSize();
}
function resetSplitResize(resizerEl, defaultPct) {
  const c = resizerEl.closest(".split-reading");
  if (c) c.style.setProperty("--left-pct", (defaultPct || 50) + "%");
}
document.addEventListener("pointermove", moveSplitResize);
document.addEventListener("pointerup", endSplitResize);
document.addEventListener("pointercancel", endSplitResize);

/* ============================================================================
   PART A ACCORDION & PRESENTER
   ============================================================================ */
function toggleLessonAccordion() {
  const body = document.getElementById("lessonAccBody");
  const btn = document.getElementById("accToggleBtn");
  const isOpen = body.classList.toggle("open");
  if (isOpen && !lessonRenderedOnce) {
    lessonRenderedOnce = true;
    document.getElementById("lessonAccSlidesWrap").innerHTML = SLIDES.map(s =>
      `<div class="lesson-section-block"><div class="ls-head"><h3 class="ls-title">${esc(s.title)}</h3></div>${s.html || ""}</div>`
    ).join("");
  }
  btn.textContent = isOpen ? "Thu gọn ▲" : "Bung ra xem ▾";
}

function openPresenter(idx) {
  if (!SLIDES.length) return;
  currentSlideIdx = Math.max(0, Math.min(SLIDES.length - 1, idx || 0));
  document.getElementById("presenterOverlay").classList.add("open");
  document.body.style.overflow = "hidden";
  renderCurrentSlide();
}
function closePresenter() {
  document.getElementById("presenterOverlay").classList.remove("open");
  document.body.style.overflow = "";
}
function stepSlide(delta) { goToSlide(currentSlideIdx + delta); }
function goToSlide(idx) {
  if (idx < 0 || idx >= SLIDES.length) return;
  currentSlideIdx = idx;
  renderCurrentSlide();
}
function renderCurrentSlide() {
  const host = document.getElementById("presSlideContent");
  if (prevMountedSlideIdx !== null && host.firstElementChild) presSlideDomCache[prevMountedSlideIdx] = host.firstElementChild;
  host.innerHTML = "";
  if (!presSlideDomCache[currentSlideIdx]) {
    const s = SLIDES[currentSlideIdx];
    const wrap = document.createElement("div");
    wrap.className = "pres-slide-inner";
    wrap.innerHTML = `<div class="ls-head"><h3 class="ls-title">${esc(s.title)}</h3></div>${s.html || ""}`;
    presSlideDomCache[currentSlideIdx] = wrap;
  }
  host.appendChild(presSlideDomCache[currentSlideIdx]);
  prevMountedSlideIdx = currentSlideIdx;
  document.getElementById("presSlideSel").value = String(currentSlideIdx);
  document.getElementById("presPrevBtn").disabled = currentSlideIdx === 0;
  document.getElementById("presNextBtn").disabled = currentSlideIdx === SLIDES.length - 1;
  document.getElementById("presCounter").textContent = `${currentSlideIdx + 1} / ${SLIDES.length}`;
  document.getElementById("presProgFill").style.width = `${((currentSlideIdx + 1) / SLIDES.length) * 100}%`;
  document.getElementById("presStage").scrollTop = 0;
  renderAnnotNotes();
  renderSlideVocabFooter();
  requestAnimationFrame(() => syncAnnotCanvasSize());
}
function adjustZoom(delta) {
  slideZoom = Math.max(0.76, Math.min(1.36, +(slideZoom + delta).toFixed(2)));
  document.documentElement.style.setProperty("--slide-scale", String(slideZoom));
  requestAnimationFrame(() => syncAnnotCanvasSize());
}

/* Timer */
let timerBaseSec = 30, timerRemainSec = 30, timerInt = null;
function formatTimer(sec) { return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`; }
function paintTimer() {
  const d = document.getElementById("timerDisplay");
  if (!d) return;
  d.textContent = formatTimer(timerRemainSec);
  d.classList.toggle("done", timerRemainSec === 0);
}
function stopTimer() { if (timerInt) { clearInterval(timerInt); timerInt = null; } document.getElementById("timerToggleBtn").textContent = "▶"; }
function setTimerSec(sec) { stopTimer(); timerBaseSec = sec; timerRemainSec = sec; paintTimer(); }
function resetTimer() { stopTimer(); timerRemainSec = timerBaseSec; paintTimer(); }
function toggleTimer() {
  if (timerInt) { stopTimer(); return; }
  if (timerRemainSec === 0) timerRemainSec = timerBaseSec;
  document.getElementById("timerToggleBtn").textContent = "⏸";
  timerInt = setInterval(() => { if (timerRemainSec > 0) { timerRemainSec--; paintTimer(); } else stopTimer(); }, 1000);
}

/* ============================================================================
   ANNOTATION ENGINE (PEN, HIGHLIGHTER, RULER/LINE, TEXT NOTE, ERASER, UNDO)
   Normalized coordinates [0..1] locked to #presSlideCard across Zoom & Resize!
   ============================================================================ */
let annotTool = "cursor";
let annotColor = "#d32f2f";
let annotHlColor = "#fbc02d";
let annotSizeLvl = 2;
let annotDrawing = false;
let currentStroke = null;
let slideAnnotations = {}; // { [slideIdx]: { strokes: [], notes: [] } }
let annotClearArmed = false;
let annotClearTimer = null;
let annotResizeObs = null;

function getSlideAnnot(idx = currentSlideIdx) {
  if (!slideAnnotations[idx]) slideAnnotations[idx] = { strokes: [], notes: [], vocab: [], undoStack: [] };
  if (!slideAnnotations[idx].vocab) slideAnnotations[idx].vocab = [];
  return slideAnnotations[idx];
}

function toggleAnnotBar() {
  const bar = document.getElementById("annotToolbar");
  const btn = document.getElementById("annotToggleBtn");
  const open = bar.classList.toggle("open");
  btn.classList.toggle("annot-active", open);
  if (!open) setAnnotTool("cursor");
  syncAnnotCanvasSize();
}

function syncAnnotColorSwatches() {
  const activeHex = (annotTool === "highlighter") ? annotHlColor : annotColor;
  document.querySelectorAll("#annotToolbar .at-swatch").forEach(b => {
    b.classList.toggle("active", b.dataset.color === activeHex);
  });
}

function setAnnotTool(tool) {
  annotTool = tool;
  document.querySelectorAll("#annotToolbar .at-btn[data-tool]").forEach(b => {
    b.classList.toggle("active", b.dataset.tool === tool);
  });
  const canvas = document.getElementById("annotCanvas");
  canvas.classList.remove("drawing", "erasing", "placing-text");
  document.body.classList.remove("annot-hl-mode", "annot-erasing-mode", "annot-vocab-mode");
  if (tool === "pen" || tool === "line") {
    canvas.classList.add("drawing");
  } else if (tool === "highlighter") {
    document.body.classList.add("annot-hl-mode");
  } else if (tool === "text") {
    canvas.classList.add("placing-text");
  } else if (tool === "vocab") {
    document.body.classList.add("annot-vocab-mode");
  } else if (tool === "eraser") {
    canvas.classList.add("erasing");
    document.body.classList.add("annot-erasing-mode");
  }
  syncAnnotColorSwatches();
}

function hexToRgba(hex, alpha) {
  const h = (hex || "#fbc02d").replace("#", "");
  const r = parseInt(h.substring(0, 2), 16) || 251;
  const g = parseInt(h.substring(2, 4), 16) || 192;
  const b = parseInt(h.substring(4, 6), 16) || 45;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function unwrapMarkEl(mark) {
  if (!mark || !mark.parentNode) return;
  const parent = mark.parentNode;
  while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
  parent.removeChild(mark);
  parent.normalize();
}

function applyTextHighlightFromSelection() {
  if (annotTool !== "highlighter") return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const slideContent = document.getElementById("presSlideContent");
  const range = sel.getRangeAt(0);
  if (!slideContent || !slideContent.contains(range.commonAncestorContainer)) return;

  const bg = hexToRgba(annotHlColor, 0.48);
  const createdMarks = [];
  try {
    const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.trim().length > 0 && range.intersectsNode(node)) {
        textNodes.push(node);
      }
    }
    if (!textNodes.length && range.startContainer.nodeType === 3) {
      textNodes.push(range.startContainer);
    }
    textNodes.forEach(tn => {
      const startOff = (tn === range.startContainer) ? range.startOffset : 0;
      const endOff = (tn === range.endContainer) ? range.endOffset : tn.nodeValue.length;
      if (endOff <= startOff) return;
      const subRange = document.createRange();
      subRange.setStart(tn, startOff);
      subRange.setEnd(tn, endOff);
      const mark = document.createElement("mark");
      mark.className = "hl-text";
      mark.style.background = bg;
      try {
        subRange.surroundContents(mark);
        createdMarks.push(mark);
      } catch (_) {}
    });
  } catch (_) {}

  if (createdMarks.length) {
    getSlideAnnot(currentSlideIdx).undoStack.push({ type: "add_hl", marks: createdMarks });
  }
  sel.removeAllRanges();
}

function setAnnotColor(hex) {
  if (annotTool === "highlighter") annotHlColor = hex;
  else annotColor = hex;
  syncAnnotColorSwatches();
}

function setAnnotSize(lvl) {
  annotSizeLvl = lvl;
  document.querySelectorAll("#annotToolbar .at-size").forEach(b => {
    b.classList.toggle("active", Number(b.dataset.sz) === lvl);
  });
}

function getStrokePx(tool, lvl) {
  if (tool === "highlighter") return lvl === 1 ? 12 : (lvl === 2 ? 20 : 30);
  if (tool === "line") return lvl === 1 ? 2 : (lvl === 2 ? 3.5 : 6);
  return lvl === 1 ? 2 : (lvl === 2 ? 3.5 : 6);
}

function syncAnnotCanvasSize() {
  const card = document.getElementById("presSlideCard");
  const canvas = document.getElementById("annotCanvas");
  if (!card || !canvas) return;
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  if (!w || !h) return;
  const curAnn = getSlideAnnot(currentSlideIdx);
  curAnn.refW = w;
  curAnn.refH = h;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  redrawAnnotCanvas();
}

function drawStrokeOnCtx(ctx, st, w, h) {
  if (!st || !st.pts || !st.pts.length) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = st.color;
  ctx.globalAlpha = st.tool === "highlighter" ? 0.34 : 1;
  ctx.lineWidth = st.px * (w / 1000);
  if (ctx.lineWidth < 1.5) ctx.lineWidth = 1.5;

  ctx.beginPath();
  if (st.tool === "line" && st.pts.length >= 2) {
    ctx.moveTo(st.pts[0][0] * w, st.pts[0][1] * h);
    ctx.lineTo(st.pts[st.pts.length - 1][0] * w, st.pts[st.pts.length - 1][1] * h);
  } else {
    ctx.moveTo(st.pts[0][0] * w, st.pts[0][1] * h);
    for (let i = 1; i < st.pts.length; i++) {
      ctx.lineTo(st.pts[i][0] * w, st.pts[i][1] * h);
    }
    if (st.pts.length === 1) {
      ctx.lineTo(st.pts[0][0] * w + 0.5, st.pts[0][1] * h + 0.5);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function redrawAnnotCanvas() {
  const card = document.getElementById("presSlideCard");
  const canvas = document.getElementById("annotCanvas");
  if (!card || !canvas) return;
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const data = getSlideAnnot(currentSlideIdx);
  data.strokes.forEach(st => drawStrokeOnCtx(ctx, st, w, h));
  if (currentStroke) drawStrokeOnCtx(ctx, currentStroke, w, h);
}

function getNormPoint(e) {
  const canvas = document.getElementById("annotCanvas");
  const rect = canvas.getBoundingClientRect();
  return [
    Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
    Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
  ];
}

function eraseStrokeNear(nx, ny) {
  const card = document.getElementById("presSlideCard");
  const w = card.offsetWidth || 1000;
  const h = card.offsetHeight || 600;
  const px = nx * w, py = ny * h;
  const data = getSlideAnnot(currentSlideIdx);
  const threshold = 16;

  for (let i = data.strokes.length - 1; i >= 0; i--) {
    const st = data.strokes[i];
    const pts = st.pts;
    let hit = false;
    if (st.tool === "line" && pts.length >= 2) {
      const x1 = pts[0][0] * w, y1 = pts[0][1] * h;
      const x2 = pts[pts.length - 1][0] * w, y2 = pts[pts.length - 1][1] * h;
      const dx = x2 - x1, dy = y2 - y1;
      const lenSq = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
      const dist = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
      if (dist <= threshold + (st.px * 0.5)) hit = true;
    } else {
      for (let j = 0; j < pts.length; j++) {
        if (Math.hypot(px - pts[j][0] * w, py - pts[j][1] * h) <= threshold + (st.px * 0.45)) {
          hit = true; break;
        }
      }
    }
    if (hit) {
      const removed = data.strokes.splice(i, 1)[0];
      data.undoStack.push({ type: "erase_stroke", item: removed, index: i });
      redrawAnnotCanvas();
      break;
    }
  }
}

function renderAnnotNotes() {
  const layer = document.getElementById("annotNotesLayer");
  if (!layer) return;
  const data = getSlideAnnot(currentSlideIdx);
  layer.innerHTML = "";
  data.notes.forEach((n, idx) => {
    const box = document.createElement("div");
    box.className = "annot-note";
    box.style.left = (n.x * 100) + "%";
    box.style.top = (n.y * 100) + "%";

    if (!n.fontSize) n.fontSize = 14.5;
    const bar = document.createElement("div");
    bar.className = "annot-note-bar";
    bar.innerHTML = `<span>⋮ Ghi chú</span>`;
    const tools = document.createElement("span");
    tools.className = "annot-note-tools";

    const spkBtn = document.createElement("button");
    spkBtn.className = "annot-note-sz";
    spkBtn.type = "button";
    spkBtn.textContent = "🔊";
    spkBtn.title = "Đọc phát âm";
    spkBtn.onclick = () => {
      const rawTxt = (n.text || "").split(":")[0].replace(/\([^)]*\)/g, "").trim();
      if (rawTxt) speakEnglish(rawTxt);
    };

    const decBtn = document.createElement("button");
    decBtn.className = "annot-note-sz";
    decBtn.type = "button";
    decBtn.textContent = "A−";
    decBtn.title = "Thu nhỏ chữ";
    decBtn.onclick = () => {
      n.fontSize = Math.max(11, (n.fontSize || 14.5) - 2);
      ta.style.fontSize = n.fontSize + "px";
    };

    const incBtn = document.createElement("button");
    incBtn.className = "annot-note-sz";
    incBtn.type = "button";
    incBtn.textContent = "A+";
    incBtn.title = "Phóng to chữ";
    incBtn.onclick = () => {
      n.fontSize = Math.min(34, (n.fontSize || 14.5) + 2);
      ta.style.fontSize = n.fontSize + "px";
    };

    const delBtn = document.createElement("button");
    delBtn.className = "annot-note-del";
    delBtn.type = "button";
    delBtn.textContent = "×";
    delBtn.onclick = () => {
      const removed = data.notes.splice(idx, 1)[0];
      data.undoStack.push({ type: "del_note", item: removed, index: idx });
      renderAnnotNotes();
    };
    tools.appendChild(spkBtn);
    tools.appendChild(decBtn);
    tools.appendChild(incBtn);
    tools.appendChild(delBtn);
    bar.appendChild(tools);

    let dragStart = null;
    bar.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest("button")) return;
      ev.preventDefault();
      const card = document.getElementById("presSlideCard");
      const r = card.getBoundingClientRect();
      dragStart = { ox: ev.clientX, oy: ev.clientY, sx: n.x, sy: n.y, w: r.width, h: r.height };
      const onMv = (mv) => {
        if (!dragStart) return;
        n.x = Math.max(0.01, Math.min(0.86, dragStart.sx + (mv.clientX - dragStart.ox) / dragStart.w));
        n.y = Math.max(0.01, Math.min(0.88, dragStart.sy + (mv.clientY - dragStart.oy) / dragStart.h));
        box.style.left = (n.x * 100) + "%";
        box.style.top = (n.y * 100) + "%";
      };
      const onUp = () => {
        dragStart = null;
        document.removeEventListener("pointermove", onMv);
        document.removeEventListener("pointerup", onUp);
      };
      document.addEventListener("pointermove", onMv);
      document.addEventListener("pointerup", onUp);
    });

    const ta = document.createElement("textarea");
    ta.className = "annot-note-ta";
    ta.spellcheck = false;
    ta.placeholder = "Gõ ghi chú...";
    ta.value = n.text || "";
    ta.style.color = n.color || "#d32f2f";
    ta.style.fontSize = (n.fontSize || 14.5) + "px";
    ta.addEventListener("input", () => { n.text = ta.value; });

    box.appendChild(bar);
    box.appendChild(ta);
    layer.appendChild(box);
  });
}

function undoAnnot() {
  const data = getSlideAnnot(currentSlideIdx);
  if (!data.undoStack.length) {
    if (data.strokes.length) { data.strokes.pop(); redrawAnnotCanvas(); }
    return;
  }
  const act = data.undoStack.pop();
  if (act.type === "add_stroke") {
    data.strokes.pop();
    redrawAnnotCanvas();
  } else if (act.type === "erase_stroke") {
    data.strokes.splice(Math.min(act.index, data.strokes.length), 0, act.item);
    redrawAnnotCanvas();
  } else if (act.type === "add_note") {
    data.notes.pop();
    renderAnnotNotes();
  } else if (act.type === "del_note") {
    data.notes.splice(Math.min(act.index, data.notes.length), 0, act.item);
    renderAnnotNotes();
  } else if (act.type === "add_hl") {
    (act.marks || []).forEach(m => unwrapMarkEl(m));
  } else if (act.type === "clear_all") {
    data.strokes = act.strokes;
    data.notes = act.notes;
    redrawAnnotCanvas();
    renderAnnotNotes();
  }
}

function clearSlideAnnot() {
  const btn = document.getElementById("annotClearBtn");
  const data = getSlideAnnot(currentSlideIdx);
  if (!data.strokes.length && !data.notes.length) return;
  if (!annotClearArmed) {
    annotClearArmed = true;
    btn.classList.add("confirming");
    btn.textContent = "Bấm lại xóa";
    if (annotClearTimer) clearTimeout(annotClearTimer);
    annotClearTimer = setTimeout(() => {
      annotClearArmed = false;
      btn.classList.remove("confirming");
      btn.textContent = "🗑️ Xóa slide";
    }, 3000);
    return;
  }
  annotClearArmed = false;
  btn.classList.remove("confirming");
  btn.textContent = "🗑️ Xóa slide";
  data.undoStack.push({ type: "clear_all", strokes: [...data.strokes], notes: [...data.notes] });
  data.strokes = [];
  data.notes = [];
  document.querySelectorAll("#presSlideContent mark.hl-text").forEach(m => unwrapMarkEl(m));
  redrawAnnotCanvas();
  renderAnnotNotes();
}

function initAnnotListeners() {
  const canvas = document.getElementById("annotCanvas");
  const card = document.getElementById("presSlideCard");
  if (!canvas || !card) return;

  canvas.addEventListener("pointerdown", (e) => {
    if (annotTool === "cursor") return;
    e.preventDefault();
    const pt = getNormPoint(e);
    if (annotTool === "text") {
      const data = getSlideAnnot(currentSlideIdx);
      const note = { x: Math.min(0.78, pt[0]), y: Math.min(0.84, pt[1]), text: "", color: annotColor };
      data.notes.push(note);
      data.undoStack.push({ type: "add_note" });
      renderAnnotNotes();
      const tas = document.querySelectorAll("#annotNotesLayer .annot-note-ta");
      if (tas.length) tas[tas.length - 1].focus();
      setAnnotTool("cursor");
      return;
    }
    if (annotTool === "eraser") {
      annotDrawing = true;
      canvas.style.pointerEvents = "none";
      const under = document.elementFromPoint(e.clientX, e.clientY);
      canvas.style.pointerEvents = "";
      const markEl = under && under.closest ? under.closest("mark.hl-text") : null;
      if (markEl) {
        unwrapMarkEl(markEl);
      } else {
        eraseStrokeNear(pt[0], pt[1]);
      }
      return;
    }
    annotDrawing = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    currentStroke = {
      tool: annotTool,
      color: annotColor,
      px: getStrokePx(annotTool, annotSizeLvl),
      pts: [pt]
    };
    redrawAnnotCanvas();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!annotDrawing) return;
    e.preventDefault();
    const pt = getNormPoint(e);
    if (annotTool === "eraser") {
      eraseStrokeNear(pt[0], pt[1]);
      return;
    }
    if (!currentStroke) return;
    if (currentStroke.tool === "line") {
      currentStroke.pts = [currentStroke.pts[0], pt];
    } else {
      currentStroke.pts.push(pt);
    }
    redrawAnnotCanvas();
  });

  const finishDraw = () => {
    if (!annotDrawing) return;
    annotDrawing = false;
    if (currentStroke) {
      const data = getSlideAnnot(currentSlideIdx);
      data.strokes.push(currentStroke);
      data.undoStack.push({ type: "add_stroke" });
      currentStroke = null;
      redrawAnnotCanvas();
    }
  };
  canvas.addEventListener("pointerup", finishDraw);
  canvas.addEventListener("pointercancel", finishDraw);

  if (typeof ResizeObserver !== "undefined") {
    annotResizeObs = new ResizeObserver(() => syncAnnotCanvasSize());
    annotResizeObs.observe(card);
  }
  const slideContentEl = document.getElementById("presSlideContent");
  if (slideContentEl) {
    slideContentEl.addEventListener("mouseup", () => applyTextHighlightFromSelection());
  }
  window.addEventListener("resize", () => syncAnnotCanvasSize());
}

function renderSlideVocabFooter() {
  const box = document.getElementById("slideVocabFooter");
  if (!box) return;
  const items = getSlideAnnot(currentSlideIdx).vocab || [];
  box.classList.toggle("has-items", items.length > 0);
  if (!items.length) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="svf-title">📖 Từ vựng đã ghim trên slide:</div><div class="svf-list">${items.map((v, i) => `<span class="svf-chip"><b>${esc(v.word)}</b>: ${esc(v.vi)} <button class="svf-del" type="button" onclick="getSlideAnnot().vocab.splice(${i},1);renderSlideVocabFooter()">×</button></span>`).join("")}</div>`;
}
function exportLessonNotesPDF() { window.print(); }

/* ============================================================================
   VOCAB LIST ACCORDION + NOTEBOOK + INLINE DICT
   ============================================================================ */
function toggleVocabListAccordion() {
  const body = document.getElementById("vocabListAccBody");
  const btn = document.getElementById("vlToggleBtn");
  const open = body.classList.toggle("open");
  if (open && !vocabListRenderedOnce) { vocabListRenderedOnce = true; renderVocabListBody(); }
  btn.textContent = open ? "Thu gọn ▲" : "Bung ra xem ▾";
}
function renderVocabListBody() {
  const container = document.getElementById("vocabListContent");
  if (!container) return;
  const q = norm((document.getElementById("vlFilterInp") && document.getElementById("vlFilterInp").value) || "");
  container.innerHTML = UNIT_VOCAB_GROUPS.map(g => {
    const filtered = (g.items || []).filter(it => !q || norm(it.en).includes(q) || norm(it.vi).includes(q) || norm(it.note || "").includes(q));
    if (!filtered.length) return "";
    const isPassive = g.band === "passive";
    return `<div class="vl-sub-title ${isPassive ? "amber" : ""}">${esc(g.title)}</div>
      <div class="vl-tbl-wrap"><table class="vl-tbl ${isPassive ? "passive-tbl" : ""}">
        <thead><tr><th>Từ / Cụm</th><th style="width:70px;text-align:center;">Loại</th><th>Nghĩa tiếng Việt</th><th>Ghi chú</th><th style="width:92px;text-align:center;">Thao tác</th></tr></thead>
        <tbody>${filtered.map(it => {
          const sw = esc(it.en).replace(/'/g,"\\'"), sp = esc(it.pos||"").replace(/'/g,"\\'"), sv = esc(it.vi).replace(/'/g,"\\'");
          return `<tr><td class="vl-word-cell">${esc(it.en)}</td><td class="vl-pos-cell">${esc(it.pos||"")}</td><td>${esc(it.vi)}</td><td style="color:#475569;font-size:12.5px;">${esc(it.note||"")}</td>
            <td class="vl-act-cell"><button class="vl-mini-btn" type="button" onclick="speakEnglish('${sw}')">🔊</button><button class="vl-mini-btn" type="button" onclick="addWordToNotebook('${sw}','${sp}','${sv}','vocab-list','')">+ Sổ</button></td></tr>`;
        }).join("")}</tbody></table></div>`;
  }).join("") || `<div class="vnd-empty">Không tìm thấy từ khớp với "${esc(q)}".</div>`;
}

function getHwCardLabel(cid) {
  if (cid === "listening-lab") return "Listening";
  if (cid === "vocab-list") return "Vocab List";
  if (cid === "part-a") return "Part A";
  if (cid === "quiz") return "Quiz";
  if (cid === "search") return "Tra nhanh";
  const found = HW_SECTIONS.find(s => `card-${s.id}` === cid);
  return found ? (found.shortLabel || found.id.toUpperCase()) : "Chung";
}
function loadHwVocab() {
  try { const raw = localStorage.getItem(`hw_vocab_${LESSON_KEY}`); if (raw) hwPinnedVocab = JSON.parse(raw) || []; } catch (_) {}
  renderHwVocab();
}
function saveHwVocab() {
  try { localStorage.setItem(`hw_vocab_${LESSON_KEY}`, JSON.stringify(hwPinnedVocab)); } catch (_) {}
}
function addWordToNotebook(word, pos, vi, cardId, audio) {
  const cw = String(word || "").trim(), cv = String(vi || "").trim();
  if (!cw || !cv) return false;
  const cid = cardId || "general";
  const ex = hwPinnedVocab.find(v => norm(v.word) === norm(cw) && (v.cardId || "general") === cid);
  if (ex) { ex.vi = cv; if (pos) ex.pos = pos; } else hwPinnedVocab.push({ word: cw, pos: pos || "", vi: cv, audio: audio || "", cardId: cid });
  saveHwVocab(); renderHwVocab();
  const mt = document.getElementById("vnMiniToast");
  if (mt) { mt.textContent = `✓ Đã lưu "${cw}" (${getHwCardLabel(cid)})`; mt.classList.add("show"); setTimeout(() => mt.classList.remove("show"), 2400); }
  return true;
}
function removeHwVocab(i) { hwPinnedVocab.splice(i, 1); saveHwVocab(); renderHwVocab(); }
function clearHwVocab() { hwPinnedVocab = []; saveHwVocab(); renderHwVocab(); }
function renderHwVocab() {
  const total = hwPinnedVocab.length;
  const fabCnt = document.getElementById("vnFabCount"), headCnt = document.getElementById("vndHeadCount");
  if (fabCnt) fabCnt.textContent = String(total);
  if (headCnt) headCnt.textContent = String(total);
  const card = document.getElementById("hwVocabCard"), list = document.getElementById("hwVocabList"), cnt = document.getElementById("hwVocabCount");
  if (card && list) {
    card.classList.toggle("has-items", total > 0);
    if (cnt) cnt.textContent = String(total);
    list.innerHTML = hwPinnedVocab.map((v, i) => `<span class="svf-chip"><button class="svf-spk" type="button" onclick="speakEnglish('${esc(v.word).replace(/'/g,"\\'")}')">🔊</button><b>${esc(v.word)}</b>${v.pos ? ` <span class="svf-pos">(${esc(v.pos)})</span>` : ""}: ${esc(v.vi)} <span class="vnd-sec-tag">${esc(getHwCardLabel(v.cardId))}</span><button class="svf-del" type="button" onclick="removeHwVocab(${i})">×</button></span>`).join("");
  }
  const dl = document.getElementById("vndSavedList");
  if (dl) {
    dl.innerHTML = total ? hwPinnedVocab.map((v, i) => `<div class="vnd-item"><button class="svf-spk" type="button" onclick="speakEnglish('${esc(v.word).replace(/'/g,"\\'")}')">🔊</button><div class="vnd-item-body"><b>${esc(v.word)}</b>: ${esc(v.vi)} <span class="vnd-sec-tag">${esc(getHwCardLabel(v.cardId))}</span></div><button class="svf-del" type="button" onclick="removeHwVocab(${i})">×</button></div>`).join("") : `<div class="vnd-empty">Chưa có từ nào trong sổ.</div>`;
  }
}
function toggleVocabDrawer(forceOpen, focusSearch) {
  const dr = document.getElementById("vocabNotebookDrawer");
  const open = typeof forceOpen === "boolean" ? forceOpen : !dr.classList.contains("open");
  dr.classList.toggle("open", open);
  if (open && focusSearch) setTimeout(() => document.getElementById("vndSearchInp").focus(), 50);
}
async function lookupTranslateVi(text) {
  const hit = LOCAL_DICT[norm(text)];
  if (hit) return { pos: hit[0], vi: hit[1], src: "⚡ Có sẵn" };
  try {
    const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&dt=bd&q=${encodeURIComponent(text)}`);
    if (res.ok) {
      const d = await res.json();
      const vi = (d && Array.isArray(d[0])) ? d[0].map(x => x[0]).join("").trim() : "";
      const pos = (d && Array.isArray(d[1]) && d[1][0] && d[1][0][0]) ? d[1][0][0].slice(0,4) : "";
      if (vi) return { pos, vi, src: "🌐 Online" };
    }
  } catch (_) {}
  return { pos: "", vi: "", src: "✏️ Tự nhập" };
}
let drawerDictState = { word: "", pos: "", vi: "" };
async function runDrawerDictLookup() {
  const w = document.getElementById("vndSearchInp").value.trim();
  if (!w) return;
  document.getElementById("vndResultBox").classList.add("show");
  document.getElementById("vndResWord").textContent = w;
  document.getElementById("vndResSrc").textContent = "⏳ Đang tra...";
  const r = await lookupTranslateVi(w);
  drawerDictState = { word: w, pos: r.pos, vi: r.vi };
  document.getElementById("vndViInp").value = r.vi;
  document.getElementById("vndResSrc").textContent = r.src;
}
function speakDrawerWord() { if (drawerDictState.word) speakEnglish(drawerDictState.word); }
function saveDrawerWordToNotebook() {
  const vi = document.getElementById("vndViInp").value.trim();
  if (!drawerDictState.word || !vi) return;
  addWordToNotebook(drawerDictState.word, drawerDictState.pos, vi, "search", "");
  document.getElementById("vndSearchInp").value = "";
  document.getElementById("vndResultBox").classList.remove("show");
}

/* Inline Selection Dict (simplified & reliable) */
let dictCurrent = { word: "", pos: "", vi: "", cardId: "general" };
function openDictPopover() {
  document.getElementById("dictFabBtn").style.display = "none";
  const pop = document.getElementById("dictPopover");
  pop.style.left = "50%"; pop.style.top = "120px"; pop.style.transform = "translateX(-50%)";
  pop.style.display = "block";
  document.getElementById("dictPopWordInp").value = dictCurrent.word;
  document.getElementById("dictPopActions").innerHTML = `<button class="dict-act-btn primary" type="button" onclick="pinDictCurrent()">📌 Lưu vào Sổ từ vựng</button>`;
  relookupDictInput();
}
async function relookupDictInput() {
  const w = document.getElementById("dictPopWordInp").value.trim();
  if (!w) return;
  dictCurrent.word = w;
  document.getElementById("dictPopSrc").textContent = "⏳ Đang tra...";
  const r = await lookupTranslateVi(w);
  dictCurrent.pos = r.pos; dictCurrent.vi = r.vi;
  document.getElementById("dictPopViInp").value = r.vi;
  document.getElementById("dictPopSrc").textContent = r.src;
}
function pinDictCurrent() {
  const vi = document.getElementById("dictPopViInp").value.trim();
  if (!dictCurrent.word || !vi) return;
  addWordToNotebook(dictCurrent.word, dictCurrent.pos, vi, dictCurrent.cardId, "");
  closeDictPopover();
}
function confirmDictEnter() { pinDictCurrent(); }
function playDictAudio() { speakEnglish(document.getElementById("dictPopWordInp").value.trim() || dictCurrent.word); }
function closeDictPopover() { document.getElementById("dictPopover").style.display = "none"; }

/* ============================================================================
   VOCAB EXPORT (PDF & CSV/EXCEL FRIENDLY)
   ============================================================================ */
function exportVocabTablePDF(source) {
  const rows = source === "list"
    ? UNIT_VOCAB_GROUPS.flatMap(g => (g.items || []).map(it => ({ w: it.en, p: it.pos || "", vi: it.vi, sec: g.title })))
    : hwPinnedVocab.map(v => ({ w: v.word, p: v.pos || "", vi: v.vi, sec: getHwCardLabel(v.cardId) }));
  if (!rows.length) { setToast("⚠️ Chưa có từ vựng nào!", "#c5221f"); return; }
  const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Bang Tu Vung</title><style>body{font-family:Arial,sans-serif;padding:18px;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #cbd5e1;padding:7px;}th{background:#1565c0;color:#fff;}</style></head><body><h2>📖 Bảng từ vựng — ${esc(LESSON_DATA.title || LESSON_KEY)}</h2><table><thead><tr><th>#</th><th>Từ vựng</th><th>Loại</th><th>Nghĩa tiếng Việt</th><th>Phần</th></tr></thead><tbody>${rows.map((r,i)=>`<tr><td>${i+1}</td><td><b>${esc(r.w)}</b></td><td>${esc(r.p)}</td><td>${esc(r.vi)}</td><td>${esc(r.sec)}</td></tr>`).join("")}</tbody></table></body></html>`;
  const w = window.open("", "_blank");
  if (w && w.document) { w.document.write(html); w.document.close(); setTimeout(() => { try { w.print(); } catch (_) {} }, 250); }
}
function exportVocabTableExcel(source) {
  const rows = source === "list"
    ? UNIT_VOCAB_GROUPS.flatMap(g => (g.items || []).map(it => [it.en, it.pos || "", it.vi, g.title]))
    : hwPinnedVocab.map(v => [v.word, v.pos || "", v.vi, getHwCardLabel(v.cardId)]);
  if (!rows.length) { setToast("⚠️ Chưa có từ vựng nào!", "#c5221f"); return; }
  const csv = "\uFEFF" + [["STT","Word","POS","Vietnamese","Section"], ...rows.map((r,i)=>[i+1,...r])]
    .map(r => r.map(x => `"${String(x||"").replace(/"/g,'""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${LESSON_KEY}_vocab.csv`; a.click();
}

/* ============================================================================
   V13: HOMEWORK TEXT HIGHLIGHTER (QUICK MODE, FAB DOTS, ERASE, UNDO, PERSIST)
   ============================================================================ */
let hwHlColor = "#ffeb3b";
let hwHlQuickMode = false;
let hwHlEraseMode = false;
let hwLastSelRange = null;
let hwHlCounter = 0;
const hwHlUndoStack = [];
let hwHlClearArmed = false, hwHlClearTimer = null;

function hwHlRgba(hex, alpha) {
  const h = (hex || "#ffeb3b").replace("#", "");
  const r = parseInt(h.slice(0, 2), 16) || 255;
  const g = parseInt(h.slice(2, 4), 16) || 235;
  const b = parseInt(h.slice(4, 6), 16) || 59;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

let hwHlActiveKey = "";
function initHwHighlighter(skipLoad) {
  document.documentElement.style.setProperty("--hw-hl-sel", hwHlRgba(hwHlColor, 0.52));
  document.addEventListener("click", (e) => {
    if (!hwHlEraseMode) return;
    const mk = e.target && e.target.closest ? e.target.closest("mark.hw-hl") : null;
    if (!mk) return;
    e.preventDefault();
    e.stopPropagation();
    const hid = mk.dataset.hlId;
    if (hid) unwrapHwMarkGroup(hid);
    else unwrapMarkEl(mk);
    saveHwHighlights();
  }, true);
  if (!skipLoad) loadHwHighlights();
}

function setHwHlColor(hex) {
  hwHlColor = hex;
  document.documentElement.style.setProperty("--hw-hl-sel", hwHlRgba(hex, 0.52));
  document.querySelectorAll("#hwHlBar .hw-hl-swatch").forEach(b => {
    b.classList.toggle("active", b.dataset.hcolor === hex);
  });
}

function toggleHwHlQuickMode() {
  hwHlQuickMode = !hwHlQuickMode;
  if (hwHlQuickMode && hwHlEraseMode) toggleHwHlEraseMode();
  const btn = document.getElementById("hwHlQuickBtn");
  if (btn) btn.classList.toggle("active", hwHlQuickMode);
  document.body.classList.toggle("hw-hl-quick-mode", hwHlQuickMode);
  setToast(hwHlQuickMode ? "✨ Đã bật Bôi đen tô ngay (kéo chuột qua chữ là tô)." : "Đã tắt Bôi đen tô ngay.", "#92400e");
}

function toggleHwHlEraseMode() {
  hwHlEraseMode = !hwHlEraseMode;
  if (hwHlEraseMode && hwHlQuickMode) {
    hwHlQuickMode = false;
    const qbtn = document.getElementById("hwHlQuickBtn");
    if (qbtn) qbtn.classList.remove("active");
    document.body.classList.remove("hw-hl-quick-mode");
  }
  const btn = document.getElementById("hwHlEraseBtn");
  if (btn) btn.classList.toggle("erase-active", hwHlEraseMode);
  document.body.classList.toggle("hw-hl-erase-mode", hwHlEraseMode);
  setToast(hwHlEraseMode ? "🧹 Đang bật chế độ xóa: bấm vào chỗ đã tô để bỏ màu." : "Đã tắt chế độ xóa highlight.", "#1565c0");
}

const HW_HL_SKIP_SEL = "input, select, textarea, button, .hw-hl-bar, .word-bank-bar, .slide-vocab-footer, .exp-box, .dict-pop, .dict-fab, .sel-action-pill, .vn-drawer, .vn-fab, .top-bar, .annot-toolbar, .pres-topbar, .pres-footer";

function applyHwRangeHighlight(range, colorHex, skipSave) {
  if (!range || range.collapsed) return 0;
  const bg = hwHlRgba(colorHex || hwHlColor, 0.52);
  const root = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
  if (!root) return 0;

  const targets = [];
  if (root.nodeType === 1) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      const par = node.parentElement;
      if (!par || par.closest(HW_HL_SKIP_SEL)) continue;
      if (!range.intersectsNode(node)) continue;
      const sOff = (node === range.startContainer) ? range.startOffset : 0;
      const eOff = (node === range.endContainer) ? range.endOffset : node.nodeValue.length;
      if (sOff >= eOff || !node.nodeValue.slice(sOff, eOff).trim()) continue;
      targets.push({ node, sOff, eOff });
    }
  }
  if (!targets.length) return 0;

  const hid = `hwhl-${++hwHlCounter}`;
  const created = [];
  targets.forEach(({ node: tn, sOff, eOff }) => {
    if (tn.parentElement && tn.parentElement.classList.contains("hw-hl")) {
      tn.parentElement.style.backgroundColor = bg;
      tn.parentElement.dataset.hlColor = colorHex || hwHlColor;
      return;
    }
    try {
      if (eOff < tn.nodeValue.length) tn.splitText(eOff);
      const mid = sOff > 0 ? tn.splitText(sOff) : tn;
      const mark = document.createElement("mark");
      mark.className = "hw-hl";
      mark.dataset.hlId = hid;
      mark.dataset.hlColor = colorHex || hwHlColor;
      mark.style.backgroundColor = bg;
      mid.parentNode.insertBefore(mark, mid);
      mark.appendChild(mid);
      created.push(mark);
    } catch (_) {}
  });

  if (created.length) {
    hwHlUndoStack.push(hid);
    if (!skipSave) saveHwHighlights();
  }
  return created.length;
}

function applyHwHighlightFromFab(colorHex) {
  setHwHlColor(colorHex);
  const sel = window.getSelection();
  let range = (sel && sel.rangeCount > 0 && !sel.isCollapsed) ? sel.getRangeAt(0) : hwLastSelRange;
  if (range) applyHwRangeHighlight(range, colorHex);
  if (sel) sel.removeAllRanges();
  hwLastSelRange = null;
  hideDictFab();
}

function unwrapHwMarkGroup(hid) {
  document.querySelectorAll(`mark.hw-hl[data-hl-id="${hid}"]`).forEach(m => unwrapMarkEl(m));
}

function undoHwHighlight() {
  while (hwHlUndoStack.length) {
    const hid = hwHlUndoStack.pop();
    if (document.querySelector(`mark.hw-hl[data-hl-id="${hid}"]`)) {
      unwrapHwMarkGroup(hid);
      saveHwHighlights();
      return;
    }
  }
  setToast("Không còn nét highlight nào để hoàn tác.", "#546e7a");
}

function clearAllHwHighlights(btnEl) {
  const allMarks = document.querySelectorAll("mark.hw-hl");
  if (!allMarks.length) return;
  if (!hwHlClearArmed) {
    hwHlClearArmed = true;
    btnEl.classList.add("confirming");
    btnEl.textContent = "Bấm lại xóa";
    if (hwHlClearTimer) clearTimeout(hwHlClearTimer);
    hwHlClearTimer = setTimeout(() => {
      hwHlClearArmed = false;
      btnEl.classList.remove("confirming");
      btnEl.textContent = "Xóa hết HL";
    }, 3000);
    return;
  }
  hwHlClearArmed = false;
  btnEl.classList.remove("confirming");
  btnEl.textContent = "Xóa hết HL";
  const hids = new Set([...allMarks].map(m => m.dataset.hlId));
  hids.forEach(h => { if (h) unwrapHwMarkGroup(h); });
  hwHlUndoStack.length = 0;
  saveHwHighlights();
  setToast("✓ Đã xóa sạch highlight trong bài.", "#1565c0");
}

function hwHlStorageKey() {
  const em = (verifiedStudent && verifiedStudent.email) || (document.getElementById("stuEmailInp") && document.getElementById("stuEmailInp").value.trim().toLowerCase()) || "guest";
  return `hw_hl_${LESSON_KEY}_${em}`;
}

function getEligibleTextNodes(scopeEl) {
  const arr = [];
  const w = document.createTreeWalker(scopeEl, NodeFilter.SHOW_TEXT, null);
  let n;
  while ((n = w.nextNode())) {
    const par = n.parentElement;
    if (!par || par.closest(HW_HL_SKIP_SEL)) continue;
    arr.push(n);
  }
  return arr;
}

function saveHwHighlights() {
  if (isTeacherPreview) return;
  try {
    const items = [];
    HW_SECTIONS.map(s => `card-${s.id}`).forEach(cid => {
      const card = document.getElementById(cid);
      if (!card) return;
      const nodes = getEligibleTextNodes(card);
      let cursor = 0;
      const seen = new Set();
      nodes.forEach((tn, idx) => {
        const len = tn.nodeValue.length;
        const mk = tn.parentElement && tn.parentElement.closest ? tn.parentElement.closest("mark.hw-hl") : null;
        if (mk && mk.dataset.hlId && !seen.has(mk.dataset.hlId)) {
          seen.add(mk.dataset.hlId);
          const hid = mk.dataset.hlId;
          let end = cursor + len;
          let j = idx + 1;
          while (j < nodes.length) {
            const m2 = nodes[j].parentElement && nodes[j].parentElement.closest ? nodes[j].parentElement.closest("mark.hw-hl") : null;
            if (m2 && m2.dataset.hlId === hid) { end += nodes[j].nodeValue.length; j++; }
            else break;
          }
          items.push({ cid, s: cursor, e: end, c: mk.dataset.hlColor || "#ffeb3b" });
        }
        cursor += len;
      });
    });
    localStorage.setItem(hwHlStorageKey(), JSON.stringify(items));
  } catch (_) {}
}

function loadHwHighlights() {
  if (isTeacherPreview) return;
  try {
    const key = hwHlStorageKey();
    if (key === hwHlActiveKey) return;
    hwHlActiveKey = key;
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const items = JSON.parse(raw);
    if (!Array.isArray(items) || !items.length) return;
    // Unwrap any prior HW marks before restoring this account's highlights
    const oldHids = new Set([...document.querySelectorAll("#homeworkContentLock mark.hw-hl")].map(m => m.dataset.hlId).filter(Boolean));
    oldHids.forEach(h => unwrapHwMarkGroup(h));
    hwHlUndoStack.length = 0;

    items.forEach(it => {
      const card = document.getElementById(it.cid);
      if (!card) return;
      const nodes = getEligibleTextNodes(card);
      let cursor = 0, sNode = null, sOff = 0, eNode = null, eOff = 0;
      for (const tn of nodes) {
        const len = tn.nodeValue.length;
        if (!sNode && it.s >= cursor && it.s <= cursor + len) { sNode = tn; sOff = it.s - cursor; }
        if (sNode && it.e >= cursor && it.e <= cursor + len) { eNode = tn; eOff = it.e - cursor; break; }
        cursor += len;
      }
      if (sNode && eNode) {
        const r = document.createRange();
        r.setStart(sNode, sOff);
        r.setEnd(eNode, eOff);
        applyHwRangeHighlight(r, it.c || "#ffeb3b", true);
      }
    });
  } catch (_) {}
}

/* ============================================================================
   HOMEWORK AUTH, AUTO-SAVE, GRADING & CLASSROOM SYNC
   ============================================================================ */
function collectAnswersSnapshot() {
  const snap = {};
  HW_SECTIONS.forEach(sec => {
    snap[sec.id] = (sec.items || []).map((_, i) => {
      const el = document.getElementById(`inp-${sec.id}-${i}`);
      return el ? el.value : "";
    });
  });
  return snap;
}
function applyAnswersSnapshot(snap) {
  if (!snap || typeof snap !== "object") return;
  HW_SECTIONS.forEach(sec => {
    (snap[sec.id] || []).forEach((v, i) => {
      const el = document.getElementById(`inp-${sec.id}-${i}`);
      if (el) el.value = v || "";
    });
  });
}
function storageKeyForStudent() {
  const em = (verifiedStudent && verifiedStudent.email) || (document.getElementById("stuEmailInp") && document.getElementById("stuEmailInp").value.trim().toLowerCase()) || "guest";
  return `hw_prog_${LESSON_KEY}_${em}`;
}
function saveLocalProgress() {
  if (isTeacherPreview) return;
  try {
    localStorage.setItem(storageKeyForStudent(), JSON.stringify({
      savedAt: new Date().toISOString(),
      name: document.getElementById("stuNameInp").value.trim(),
      email: document.getElementById("stuEmailInp").value.trim().toLowerCase(),
      answers: collectAnswersSnapshot()
    }));
  } catch (_) {}
}
function restoreLocalStudentState() {
  try {
    const last = localStorage.getItem(`hw_last_email_${LESSON_KEY}`);
    if (last) {
      const raw = localStorage.getItem(`hw_prog_${LESSON_KEY}_${last}`);
      if (raw) {
        const p = JSON.parse(raw);
        if (p.email) document.getElementById("stuEmailInp").value = p.email;
        if (p.name) document.getElementById("stuNameInp").value = p.name;
        if (p.answers) applyAnswersSnapshot(p.answers);
      }
    }
  } catch (_) {}
  document.addEventListener("input", ev => {
    if (ev.target && ev.target.closest("#homeworkContentLock") && !isTeacherPreview) saveLocalProgress();
  });
  document.addEventListener("change", ev => {
    if (ev.target && ev.target.closest("#homeworkContentLock") && !isTeacherPreview) saveLocalProgress();
  });
}
async function saveProgressNow(showNotice) {
  if (isTeacherPreview || !verifiedStudent) { if (showNotice) setToast("⚠️ Đăng nhập Gmail lớp trước khi lưu!", "#c5221f"); return; }
  saveLocalProgress();
  try {
    await fetch(CLASSROOM_SYNC_URL, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "save_progress", email: verifiedStudent.email, name: verifiedStudent.name, lessonKey: LESSON_KEY, status: "in_progress", answers: collectAnswersSnapshot() })
    });
  } catch (_) {}
  setToast("✓ Đã lưu tiến độ", "#137333");
}
function setHomeworkLocked(locked) {
  document.getElementById("homeworkContentLock").classList.toggle("locked-zone", locked);
  document.getElementById("lockNotice").style.display = locked ? "block" : "none";
}
function lockHomeworkAfterSubmit() {
  isSubmittedLocked = true;
  document.getElementById("homeworkContentLock").classList.add("after-submit-locked");
  const btn = document.getElementById("btnSubmitHw");
  btn.disabled = true; btn.style.opacity = "0.65"; btn.textContent = "✓ Đã nộp bài (Đã khóa)";
  try {
    if (verifiedStudent && verifiedStudent.email) localStorage.setItem(`hw_submitted_${LESSON_KEY}_${verifiedStudent.email}`, "1");
    localStorage.setItem(`hw_submitted_any_${LESSON_KEY}`, "1");
  } catch (_) {}
  revealPostSubmitListeningLinks();
}
async function connectStudentAccount() {
  const email = document.getElementById("stuEmailInp").value.trim().toLowerCase();
  const statusEl = document.getElementById("authStatusLine");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    statusEl.style.color = "var(--red)"; statusEl.textContent = "Vui lòng nhập đúng Gmail đã đăng ký Google Classroom."; return;
  }
  statusEl.style.color = "var(--muted)"; statusEl.textContent = "Đang kiểm tra email trong lớp...";
  try {
    const res = await fetch(`${CLASSROOM_SYNC_URL}?action=verify_student&email=${encodeURIComponent(email)}`);
    const data = await res.json();
    if (!data.ok || !data.enrolled) {
      statusEl.style.color = "var(--red)"; statusEl.textContent = data.error || "Email không có trong danh sách lớp."; return;
    }
    verifiedStudent = { name: data.name || email.split("@")[0], email };
    document.getElementById("stuNameInp").value = verifiedStudent.name;
    document.getElementById("stuAutoNameBar").style.display = "block";
    document.getElementById("stuAutoNameBar").textContent = `Học viên: ${verifiedStudent.name}`;
    document.getElementById("authCard").classList.add("connected");
    document.getElementById("authStateTag").textContent = "✓ Đã xác thực lớp";
    document.getElementById("topStuBadge").textContent = email;
    setHomeworkLocked(false);
    try { localStorage.setItem(`hw_last_email_${LESSON_KEY}`, email); } catch (_) {}
    const pr = await fetch(`${CLASSROOM_SYNC_URL}?action=get_progress&email=${encodeURIComponent(email)}&lessonKey=${encodeURIComponent(LESSON_KEY)}&t=${Date.now()}`);
    const pd = await pr.json();
    if (pd.ok && pd.record && pd.record.answersJson) {
      applyAnswersSnapshot(JSON.parse(pd.record.answersJson));
      if (pd.record.status === "submitted") {
        lockHomeworkAfterSubmit();
        statusEl.style.color = "var(--green)";
        statusEl.textContent = `Đã nộp bài (${pd.record.score10 || 0}/10) — Transcript HW trong Listening Lab đã mở khóa.`;
      }
    }
  } catch (err) {
    statusEl.style.color = "var(--red)"; statusEl.textContent = "Lỗi kết nối: " + err;
  }
}

function showFeedback(qId, expId, ok, ansText, expText) {
  const qEl = document.getElementById(qId), expEl = document.getElementById(expId);
  if (qEl) { qEl.classList.remove("is-ok", "is-err"); qEl.classList.add(ok ? "is-ok" : "is-err"); }
  if (!expEl) return;
  expEl.className = `exp-box show ${ok ? "ok" : "err"}`;
  expEl.innerHTML = ok
    ? `<span class="ans-tag">✓ Đúng (${esc(ansText)})</span> — ${esc(expText || "")}`
    : `<span style="color:var(--red);font-weight:800;">✗ Sai</span> — Đáp án: <span class="ans-tag">${esc(ansText)}</span>. ${esc(expText || "")}`;
}

async function submitHomework(isTeacherReview = false) {
  const previewOnly = isTeacherPreview && !isTeacherReview;
  if (!previewOnly && !verifiedStudent) { await connectStudentAccount(); if (!verifiedStudent) return; }

  let reqCorrect = 0, reqTotal = 0, bonusCorrect = 0;
  HW_SECTIONS.forEach(sec => {
    (sec.items || []).forEach((it, i) => {
      const el = document.getElementById(`inp-${sec.id}-${i}`);
      if (!el) return;
      el.classList.remove("ok", "err");
      let ok = false;
      if (sec.type === "writing") {
        const wc = norm(el.value).split(/\s+/).filter(Boolean).length;
        ok = wc >= (it.minWords || 5);
        el.classList.add(ok ? "ok" : "err");
        showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, ok, it.sample || "Câu hoàn chỉnh", it.exp || "");
      } else {
        const keys = Array.isArray(it.ans) ? it.ans : [it.ans];
        ok = keys.map(norm).includes(norm(el.value));
        el.classList.add(ok ? "ok" : "err");
        showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, ok, it.display || keys[0], it.exp || "");
      }
      if (!sec.optional) { reqTotal++; if (ok) reqCorrect++; }
      else if (ok) bonusCorrect++;
    });
  });

  const score10 = reqTotal ? Math.min(10, +(((reqCorrect + bonusCorrect) / reqTotal) * 10).toFixed(1)) : 10;
  const sumEl = document.getElementById("scoreSummary");
  sumEl.classList.add("show");
  sumEl.innerHTML = `<div><b>Bắt buộc:</b> ${reqCorrect} / ${reqTotal} câu &nbsp;|&nbsp; <b>Tự chọn đạt:</b> ${bonusCorrect} mục &nbsp;|&nbsp; <b>Điểm quy đổi:</b> <span style="font-size:18px;font-weight:800;color:var(--primary-dark);">${score10} / 10</span></div>
    <div id="classroomSyncMsg" style="margin-top:5px;font-size:13.2px;color:var(--muted);">${previewOnly ? "Chế độ GV xem trước — không gửi lên Sheet." : "Đang đồng bộ điểm & mở khóa Transcript HW..."}</div>`;

  if (previewOnly) { revealPostSubmitListeningLinks(); return; }
  saveLocalProgress();
  lockHomeworkAfterSubmit();

  if (CLASSROOM_SYNC_URL && !isTeacherReview) {
    try {
      const cwParam = new URLSearchParams(window.location.search).get("cw") || "";
      const res = await fetch(CLASSROOM_SYNC_URL, {
        method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "sync_grade", email: verifiedStudent.email, name: verifiedStudent.name, lessonKey: LESSON_KEY, courseWorkId: cwParam, requiredScore: `${reqCorrect}/${reqTotal}`, score10, maxScore: 10, answers: collectAnswersSnapshot() })
      });
      const data = await res.json();
      document.getElementById("classroomSyncMsg").textContent = data.classroomSynced
        ? `✓ Đã đồng bộ điểm (${data.syncedGrade}/${data.maxPoints}) lên Google Classroom & mở khóa Transcript HW.`
        : `✓ Đã lưu bài (${score10}/10) & mở khóa Transcript HW. Classroom: ${data.error || "chưa liên kết"}`;
    } catch (_) {
      document.getElementById("classroomSyncMsg").textContent = "Đã lưu bài & mở khóa Transcript HW trên trình duyệt.";
    }
  }
}

function resetHomework() {
  if (isSubmittedLocked && !isTeacherPreview) { setToast("Bài đã nộp nên đã khóa.", "#8d4e00"); return; }
  document.querySelectorAll("#homeworkContentLock input.ans-inp, #homeworkContentLock select.hw-sel").forEach(el => { el.value = ""; el.classList.remove("ok", "err"); });
  document.querySelectorAll("#homeworkContentLock .exp-box").forEach(el => { el.className = "exp-box"; el.innerHTML = ""; });
  document.getElementById("scoreSummary").classList.remove("show");
}
function exportSubmittedPDF() { window.print(); }

/* Teacher Modal + Preview */
function requestTeacherHomeworkPreview() {
  if (teacherUnlocked) activateTeacherHomeworkPreview();
  else { pendingModalAction = "preview_hw"; openTeacherModal("assign"); }
}
function activateTeacherHomeworkPreview() {
  isTeacherPreview = true; isSubmittedLocked = false;
  closeTeacherModal(); setHomeworkLocked(false);
  document.getElementById("teacherPreviewBanner").classList.add("show");
  document.getElementById("btnSubmitHw").textContent = "📤 Thử chấm (không lưu)";
  revealPostSubmitListeningLinks();
}
function exitTeacherHomeworkPreview() {
  isTeacherPreview = false;
  document.getElementById("teacherPreviewBanner").classList.remove("show");
  document.getElementById("btnSubmitHw").textContent = "📤 Nộp bài";
  if (!verifiedStudent) setHomeworkLocked(true);
  if (LISTENING_TRACKS.length && document.getElementById("listeningLabAccBody").classList.contains("open")) renderListeningLab(curLLTrackIdx);
}
function togglePreviewAnswerKeys(show) {
  HW_SECTIONS.forEach(sec => (sec.items || []).forEach((it, i) => {
    const el = document.getElementById(`inp-${sec.id}-${i}`);
    if (!el) return;
    if (show) {
      el.value = sec.type === "writing" ? (it.sample || "") : (Array.isArray(it.ans) ? it.ans[0] : (it.ans || ""));
      el.classList.add("ok");
      showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, true, it.display || el.value, it.exp || "");
    } else {
      el.value = ""; el.classList.remove("ok", "err");
      const ex = document.getElementById(`exp-${sec.id}-${i}`); if (ex) { ex.className = "exp-box"; ex.innerHTML = ""; }
    }
  }));
}
function openQuickStudentReview() { setToast("Dùng mục DS bài làm trong chế độ GV để mở bài học sinh.", "#1565c0"); }
function openTeacherModal(tab) {
  document.getElementById("teacherModal").classList.add("show");
  if (teacherUnlocked) switchTeacherModalTab(tab || "assign");
}
function closeTeacherModal() { document.getElementById("teacherModal").classList.remove("show"); }
async function unlockTeacher() {
  const pin = document.getElementById("teacherPinInp").value.trim();
  if (!pin) return;
  try {
    const res = await fetch(`${CLASSROOM_SYNC_URL}?action=get_teacher_log&pin=${encodeURIComponent(pin)}&t=${Date.now()}`);
    const d = await res.json();
    if (!d.ok) { document.getElementById("teacherPinMsg").textContent = d.error || "Sai PIN."; return; }
    cachedTeacherRecords = d.records || [];
    teacherUnlocked = true; teacherPinValue = pin;
    document.getElementById("teacherPinGate").style.display = "none";
    document.getElementById("teacherUnlockedBody").style.display = "block";
    if (pendingModalAction === "preview_hw") { pendingModalAction = null; activateTeacherHomeworkPreview(); }
    else switchTeacherModalTab("assign");
  } catch (e) { document.getElementById("teacherPinMsg").textContent = "Lỗi kết nối: " + e; }
}
function switchTeacherModalTab(tab) {
  ["assign","tracker","grade"].forEach(t => document.getElementById(`tmPane-${t}`).style.display = t === tab ? "block" : "none");
  if (tab === "tracker" || tab === "grade") loadTeacherTracker();
}
function addExtraLinkRow() {
  const row = document.createElement("div"); row.className = "extra-link-row";
  row.innerHTML = `<input class="m-inp el-title" type="text" placeholder="Tên link phụ" /><input class="m-inp el-url" type="url" placeholder="https://..." /><button class="btn-reset" style="padding:5px 9px;" type="button" onclick="this.parentNode.remove()">×</button>`;
  document.getElementById("extraLinksList").appendChild(row);
}
async function assignToClassroom(stateMode) {
  const box = document.getElementById("assignResultBox"); box.textContent = "Đang gửi lên Google Classroom...";
  try {
    const res = await fetch(CLASSROOM_SYNC_URL, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "assign", state: stateMode, lessonKey: LESSON_KEY,
        title: document.getElementById("cwTitleInp").value.trim(),
        maxPoints: Number(document.getElementById("cwPointsInp").value || 10),
        dueDate: document.getElementById("cwDueInp").value,
        dueTime: document.getElementById("cwTimeInp").value || "18:00",
        description: document.getElementById("cwDescInp").value,
        homeworkUrl: PUBLIC_HOMEWORK_URL
      })
    });
    const d = await res.json();
    box.innerHTML = d.ok ? `<span style="color:var(--green);font-weight:700;">✓ Đã tạo (${esc(d.state)})</span> — ID: <code>${esc(d.courseWorkId)}</code>` : `<span style="color:var(--red);">${esc(d.error || "Lỗi")}</span>`;
  } catch (e) { box.textContent = "Lỗi: " + e; }
}
async function loadTeacherTracker() {
  const res = await fetch(`${CLASSROOM_SYNC_URL}?action=get_teacher_log&pin=${encodeURIComponent(teacherPinValue)}&t=${Date.now()}`);
  const d = await res.json();
  if (d.ok) { cachedTeacherRecords = d.records || []; renderTeacherTrackerTable(); populateGradeStudentSelect(); }
}
function renderTeacherTrackerTable() {
  const flt = document.getElementById("trackerLessonFilter").value;
  const recs = flt === "THIS" ? cachedTeacherRecords.filter(r => r.lessonKey === LESSON_KEY) : cachedTeacherRecords;
  document.getElementById("trackerTableWrap").innerHTML = recs.length
    ? `<table class="log-tbl"><thead><tr><th>Học sinh</th><th>Gmail</th><th>Trạng thái</th><th>BB</th><th>Điểm</th></tr></thead><tbody>${recs.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td>${r.status === "submitted" ? "Đã nộp" : "Dang dở"}</td><td>${esc(r.requiredScore||"-")}</td><td>${esc(r.totalScore10!==""?r.totalScore10:"-")}</td></tr>`).join("")}</tbody></table>`
    : `<div style="margin-top:8px;color:var(--muted);">Chưa có dữ liệu.</div>`;
}
function populateGradeStudentSelect() {
  const list = cachedTeacherRecords.filter(r => r.lessonKey === LESSON_KEY);
  document.getElementById("gradeStudentSel").innerHTML = list.map((r, i) => `<option value="${i}">${esc(r.name)} (${esc(r.email)}) — ${esc(r.totalScore10||"-")}/10</option>`).join("");
  onSelectStudentForGrading();
}
function onSelectStudentForGrading() {
  const list = cachedTeacherRecords.filter(r => r.lessonKey === LESSON_KEY);
  const rec = list[Number(document.getElementById("gradeStudentSel").value)];
  document.getElementById("studentAnswersPreview").textContent = rec ? `Trạng thái: ${rec.status} | Điểm: ${rec.totalScore10}/10` : "Chưa có bài.";
  if (rec) { document.getElementById("finalScore10Inp").value = Number(rec.totalScore10 || 0); document.getElementById("teacherFeedbackTa").value = rec.feedback || ""; }
}
async function saveGradeAndSendFeedback() {
  const list = cachedTeacherRecords.filter(r => r.lessonKey === LESSON_KEY);
  const rec = list[Number(document.getElementById("gradeStudentSel").value)];
  if (!rec) return;
  const res = await fetch(CLASSROOM_SYNC_URL, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "teacher_grade_and_notify", pin: teacherPinValue, email: rec.email, name: rec.name, lessonKey: LESSON_KEY, score10: Number(document.getElementById("finalScore10Inp").value || 0), feedback: document.getElementById("teacherFeedbackTa").value.trim() })
  });
  const d = await res.json();
  document.getElementById("gradeFeedbackStatus").textContent = d.ok ? "✓ Đã lưu & gửi feedback." : (d.error || "Lỗi");
}

/* ============================================================================
   QUIZ OVERLAY + LEADERBOARD
   ============================================================================ */
let qzQuestions = [], qzIdx = 0, qzScore = 0, qzPoints = 0, qzUseTimer = true, qzTimerInt = null, qzTimeLeft = 20, qzAnswered = false;
function openVocabQuiz() {
  if (!VOCAB_QUIZ_BANK.length) return;
  document.getElementById("vocabQuizOverlay").classList.add("open");
  document.body.style.overflow = "hidden";
  renderQuizSetup();
}
function closeVocabQuiz() {
  if (qzTimerInt) { clearInterval(qzTimerInt); qzTimerInt = null; }
  document.getElementById("vocabQuizOverlay").classList.remove("open");
  document.body.style.overflow = "";
}
function renderQuizSetup() {
  document.getElementById("quizShellApp").innerHTML = `
    <div class="qz-top"><div class="qz-brand">🧠 Quiz — ${esc(LESSON_DATA.title || LESSON_KEY)}</div><button class="qz-close-btn" type="button" onclick="closeVocabQuiz()">✕ Đóng</button></div>
    <p style="font-size:14px;color:var(--muted);">Ngân hàng <b>${VOCAB_QUIZ_BANK.length} câu</b> (trộn ngẫu nhiên câu hỏi &amp; đáp án).</p>
    <div class="qz-opt-row"><div class="qz-opt-lbl">Giới hạn thời gian:</div>
      <div class="qz-chip-group">
        <button class="qz-chip ${qzUseTimer ? "active" : ""}" type="button" onclick="qzUseTimer=true;renderQuizSetup()">⏱ 20s / câu</button>
        <button class="qz-chip ${!qzUseTimer ? "active" : ""}" type="button" onclick="qzUseTimer=false;renderQuizSetup()">∞ Tự do</button>
      </div>
    </div>
    <button class="qz-start-btn" type="button" onclick="startVocabQuiz()">🚀 Bắt đầu làm bài</button>
  `;
}
function startVocabQuiz() {
  qzQuestions = shuffleArr(VOCAB_QUIZ_BANK).map(it => ({ ...it, opts: shuffleArr(it.opts.map((t, i) => ({ t, ok: i === it.a }))) }));
  qzIdx = 0; qzScore = 0; qzPoints = 0;
  renderQuizQ();
}
function renderQuizQ() {
  if (qzTimerInt) clearInterval(qzTimerInt);
  qzAnswered = false; qzTimeLeft = 20;
  const q = qzQuestions[qzIdx];
  document.getElementById("quizShellApp").innerHTML = `
    <div class="qz-top"><div class="qz-brand">🧠 Câu ${qzIdx+1}/${qzQuestions.length}</div><button class="qz-close-btn" type="button" onclick="closeVocabQuiz()">✕ Đóng</button></div>
    <div class="qz-status-bar"><span class="qz-score-pill">⭐ ${qzPoints}đ • ${qzScore} đúng</span>${qzUseTimer ? `<span class="qz-timer-pill" id="qzTP">⏱ 20s</span>` : ""}</div>
    <div class="qz-question">${esc(q.q)}</div>
    <div class="qz-grid">${q.opts.map((o,i)=>`<button class="qz-opt c${i%4}" id="qo-${i}" type="button" onclick="pickQuizQ(${i})">${esc(o.t)}</button>`).join("")}</div>
    <div class="qz-fb" id="qzFb"></div>
    <button class="qz-next-btn" id="qzNx" type="button" onclick="nextQuizQ()">${qzIdx < qzQuestions.length - 1 ? "Câu tiếp theo ➔" : "Xem kết quả"}</button>
  `;
  if (qzUseTimer) {
    qzTimerInt = setInterval(() => {
      qzTimeLeft--;
      const tp = document.getElementById("qzTP"); if (tp) tp.textContent = `⏱ ${Math.max(0, qzTimeLeft)}s`;
      if (qzTimeLeft <= 0) { clearInterval(qzTimerInt); pickQuizQ(-1); }
    }, 1000);
  }
}
function pickQuizQ(idx) {
  if (qzAnswered) return;
  qzAnswered = true; if (qzTimerInt) clearInterval(qzTimerInt);
  const q = qzQuestions[qzIdx];
  let right = false;
  q.opts.forEach((o, i) => {
    const b = document.getElementById(`qo-${i}`);
    if (!b) return;
    b.disabled = true;
    if (o.ok) { b.classList.add("correct"); if (i === idx) right = true; }
    else if (i === idx) b.classList.add("wrong");
  });
  if (right) { qzScore++; qzPoints += 100 + (qzUseTimer ? Math.round((Math.max(0, qzTimeLeft) / 20) * 50) : 0); }
  const fb = document.getElementById("qzFb");
  fb.className = `qz-fb show ${right ? "ok" : "no"}`;
  fb.innerHTML = `${right ? "<b>✅ Chính xác!</b>" : "<b>❌ Chưa đúng!</b>"} ${esc(q.exp || "")}`;
  document.getElementById("qzNx").style.display = "block";
}
function nextQuizQ() {
  qzIdx++;
  if (qzIdx < qzQuestions.length) renderQuizQ();
  else {
    document.getElementById("quizShellApp").innerHTML = `
      <div class="qz-top"><div class="qz-brand">🏆 Hoàn thành</div><button class="qz-close-btn" type="button" onclick="closeVocabQuiz()">✕ Đóng</button></div>
      <div style="text-align:center;padding:14px 0;"><div class="qz-res-big">${qzPoints} điểm • ${qzScore}/${qzQuestions.length} đúng</div>
      <button class="qz-start-btn" type="button" onclick="startVocabQuiz()">🔁 Chơi lại</button></div>`;
  }
}

window.addEventListener("DOMContentLoaded", bootLesson);
