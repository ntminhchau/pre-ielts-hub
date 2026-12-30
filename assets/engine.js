/* ============================================================================
   PRE-IELTS CORNER — COMPLETE SHARED LESSON ENGINE (V2.0)
   100% feature parity with Lesson8_v14.html + Listening Lab + JSON-driven loader
   ============================================================================ */
const DEFAULT_CLASSROOM_SYNC_URL = "https://script.google.com/macros/s/AKfycbw16hoYF8A2w7oNFAXJl1KX31TayK2aTCJLqE0IB1hL9qw2-9a0d8Ec0BF51pY3qFtWpg/exec";

let LESSON_DATA = null;
let LESSON_KEY = "08-travel-holidays";
let PUBLIC_HOMEWORK_URL = "";
let CLASSROOM_SYNC_URL = DEFAULT_CLASSROOM_SYNC_URL;
let ENGINE_CSS_TEXT = "";

let SVGS = {};
let SLIDES = [];
let UNIT_VOCAB_GROUPS = [];
let VOCAB_QUIZ_BANK = [];
let LOCAL_DICT = {};
let HW_SECTIONS = [];
let LISTENING_TRACKS = [];

let listeningLabRenderedOnce = false;
let curLLTrackIdx = 0;

/* ============================================================================
   STRUCTURED PART A SLIDE RENDERER (SUPPORTS ALL LESSON 8 + FUTURE SLIDE TYPES)
   ============================================================================ */
function toggleTot(btn) {
  const card = btn.closest(".tot-card");
  if (!card) return;
  card.querySelectorAll(".tot-choice").forEach(b => b.classList.remove("selected"));
  btn.classList.add("selected");
}

function toggleSlideTranscript(btn, boxId) {
  const el = document.getElementById(boxId);
  if (!el) return;
  const shown = el.style.display !== "block";
  el.style.display = shown ? "block" : "none";
  btn.textContent = shown ? "🙈 Ẩn Transcript" : "📄 Hiện Transcript";
}

function renderSlideMediaHtml(s) {
  if (!s) return "";
  if (Array.isArray(s.images) && s.images.length) {
    const colCls = s.imageCols === 2 ? "cols-2" : (s.imageCols === 3 ? "cols-3" : "");
    return `<div class="slide-img-grid ${colCls}">${s.images.map(im => {
      const obj = typeof im === "string" ? { url: im } : (im || {});
      const vis = obj.url
        ? `<img src="${esc(obj.url)}" alt="${esc(obj.caption || "")}" onclick="openImgLightboxFromEl(this)" />`
        : (obj.svg ? `<div onclick="openImgLightboxFromEl(this)" style="cursor:zoom-in;">${SVGS[obj.svg] || obj.svg}</div>` : "");
      return `<div class="slide-img-card">${vis}${obj.caption ? `<div class="slide-img-cap">${esc(obj.caption)}</div>` : ""}</div>`;
    }).join("")}</div>`;
  }
  if (s.imageUrl || s.imageSvg) {
    const maxHStyle = s.imageMaxH ? ` style="max-height:${Number(s.imageMaxH)}px;"` : "";
    const vis = s.imageUrl
      ? `<img src="${esc(s.imageUrl)}" alt="${esc(s.title || "")}"${maxHStyle} onclick="openImgLightboxFromEl(this)" />`
      : `<div onclick="openImgLightboxFromEl(this)" style="cursor:zoom-in;">${SVGS[s.imageSvg] || s.imageSvg}</div>`;
    return `<div class="slide-media-wrap"><div class="diagram-frame">${vis}<div class="diagram-cap">🔍 ${esc(s.imageCaption || "Bấm vào hình để phóng to")}</div></div></div>`;
  }
  return "";
}

function buildFlowchartGridHtml(stages, repFn) {
  const list = stages || [];
  const hasAnyLeft = list.some(st => Boolean(st.branchLeft));
  const hasAnyRight = list.some(st => Boolean(st.side));
  const layoutCls = (hasAnyLeft && hasAnyRight) ? "fc-layout-3col"
    : (!hasAnyLeft && hasAnyRight) ? "fc-layout-right"
    : (hasAnyLeft && !hasAnyRight) ? "fc-layout-left" : "fc-layout-center";

  const makeArrowRow = () => {
    if (hasAnyLeft && hasAnyRight) return `<div class="fc-row"><div></div><div class="fc-arrow">↓</div><div></div></div>`;
    if (!hasAnyLeft && hasAnyRight) return `<div class="fc-row"><div class="fc-arrow">↓</div><div></div></div>`;
    if (hasAnyLeft && !hasAnyRight) return `<div class="fc-row"><div></div><div class="fc-arrow">↓</div></div>`;
    return `<div class="fc-row"><div class="fc-arrow">↓</div></div>`;
  };

  const rowsHtml = list.map((st, idx) => {
    const mainBox = `<div class="fc-box">${st.title ? `<div class="fc-box-title">${esc(st.title)}</div>` : ""}<div>${repFn(st.text)}</div></div>`;
    const leftCell = hasAnyLeft ? (st.branchLeft ? `<div class="fc-branch-left">${repFn(st.branchLeft)}</div>` : `<div></div>`) : "";
    const rightCell = hasAnyRight ? (st.side ? `<div class="fc-side">${repFn(st.side)}</div>` : `<div></div>`) : "";
    return `${idx > 0 ? makeArrowRow() : ""}<div class="fc-row">${leftCell}${mainBox}${rightCell}</div>`;
  }).join("");

  return `<div class="fc-wrap ${layoutCls}">${rowsHtml}</div>`;
}

function renderStructuredSlide(s, ctx) {
  const prefix = ctx || "p";
  const type = s.type || "html";

  if (type === "this_or_that") {
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        ${s.badge ? `<span class="reveal-btn-sm">${esc(s.badge)}</span>` : ""}
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      <div class="tot-grid">
        ${(s.pairs || []).map(p => `
          <div class="tot-card">
            <h4>${esc(p.title)}</h4>
            <button class="tot-choice" type="button" onclick="toggleTot(this)">${esc(p.a)}</button>
            <div class="tot-vs">vs.</div>
            <button class="tot-choice" type="button" onclick="toggleTot(this)">${esc(p.b)}</button>
          </div>
        `).join("")}
      </div>
    `;
  }

  if (type === "vocab_illus") {
    const items = s.items || [];
    const wbId = `${prefix}_wb`;
    const gridId = `${prefix}_grid`;
    const gridCls = s.gridCols === 4 ? "illus-grid-4" : "illus-grid-3";
    const splitCls = s.layoutClass ? `vocab-split ${s.layoutClass}` : "vocab-split";
    const getFullEn = (it) => it.verb ? `${it.verb} ${it.rest}` : (it.en || "");
    const getPillHtml = (it) => it.verb ? `<span class="wb-v">${esc(it.verb)}</span> ${esc(it.rest)}` : esc(it.en || "");
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="reveal-btn-sm" type="button" onclick="revealAllIllus('${gridId}', true)">${esc(s.revealLabel || "Hiện tất cả")}</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllIllus('${gridId}', false)">Ẩn lại</button>
        </div>
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      <div class="${splitCls}">
        <aside class="vocab-wb-col" id="${wbId}">
          <div class="vocab-wb-head">
            <div class="vocab-wb-title">${esc(s.wbTitle || `Word Box (${items.length})`)}</div>
            <button class="wb-shuffle-btn" type="button" onclick="shuffleWbBox('${wbId}')" title="Trộn ngẫu nhiên thứ tự từ">🔀 Trộn</button>
          </div>
          ${shuffleNotAligned(items).map((it, idx) => `<button class="wb-pill" type="button" draggable="true" data-word="${esc(getFullEn(it))}" id="${prefix}_pill_${idx}" ondragstart="onWbDragStart(event, this)" ondragend="onWbDragEnd(this)" onclick="togglePillUsed(this)">${getPillHtml(it)}</button>`).join("")}
          ${s.wbTipHtml ? `<div class="tip-strip" style="margin-top:4px; padding:6px 8px; font-size:0.78em; line-height:1.35;">${s.wbTipHtml}</div>` : ""}
        </aside>
        <div class="vocab-img-col">
          <div class="${gridCls}" id="${gridId}">
            ${items.map((it, i) => `
              <div class="illus-card" data-en="${esc(getFullEn(it))}" data-vi="${esc(it.vi || "")}" data-num="${i+1}" onclick="toggleIllusCard(this)" ondragover="onDropZoneOver(event, this)" ondragleave="onDropZoneLeave(this)" ondrop="onDropZoneDrop(event, this)">
                ${(it.svg || (it.img && SVGS[it.img]) || (it.imgUrl ? `<img src="${esc(it.imgUrl)}" alt="" style="width:100%;max-height:140px;object-fit:contain;border-radius:7px;" />` : ""))}
                <div class="illus-cap"><b>${i+1}.</b> <i>kéo thả / bấm</i></div>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  if (type === "blank_list") {
    const scopeId = `${prefix}_bl`;
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px;">
          <button class="reveal-btn-sm" type="button" onclick="revealAllBlanks('${scopeId}', true)">Hiện tất cả</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllBlanks('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      <div class="pres-q-list" id="${scopeId}">
        ${(s.items || []).map((it, i) => `
          <div class="pres-q-item">
            <b>${i+1}.</b> ${esc(it.pre || "")}
            <span class="reveal-blank" data-ans="${esc(it.ans || "")}" onclick="toggleRevealBlank(this)">bấm xem</span>${esc(it.post || "")}
          </div>
        `).join("")}
      </div>
    `;
  }

  if (type === "two_col_ref") {
    return `
      <div class="ls-head"><h3 class="ls-title">${esc(s.title)}</h3></div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      <div class="two-col-ref">
        ${(s.columns || []).map(col => `
          <div class="ref-card">
            <div class="ref-card-h">${esc(col.header)}</div>
            <div class="ref-card-b">${(col.rowsHtml || []).map(r => `<div class="ref-row">${r}</div>`).join("")}</div>
          </div>
        `).join("")}
      </div>
    `;
  }

  if (type === "drag_forum") {
    const scopeId = `${prefix}_forum`;
    const answers = s.answers || [];
    const makeBlank = (n) => `<span class="reveal-blank compact" data-ans="${esc(answers[n-1] || "")}" onclick="toggleRevealBlank(this)" ondragover="onDropZoneOver(event, this)" ondragleave="onDropZoneLeave(this)" ondrop="onDropZoneDrop(event, this)">(${n})</span>`;
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px;">
          <button class="reveal-btn-sm" type="button" onclick="revealAllBlanks('${scopeId}', true)">${esc(s.revealLabel || "Hiện tất cả")}</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllBlanks('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      ${s.direction ? `<p class="ls-dir" style="margin-bottom:8px;">${s.direction}</p>` : ""}
      <div class="ex2-split">
        <aside class="ex2-wb-col">
          <div class="vocab-wb-title">${esc(s.wbTitle || "Word Box")}</div>
          <div class="ex2-wb-grid">
            ${(s.words || []).map((w, idx) => `<button class="wb-pill" type="button" draggable="true" data-word="${esc(w)}" id="${prefix}_fw_pill_${idx}" ondragstart="onWbDragStart(event, this)" ondragend="onWbDragEnd(this)" onclick="togglePillUsed(this)">${esc(w)}</button>`).join("")}
          </div>
        </aside>
        <div class="forum-unified" id="${scopeId}">
          ${(s.rows || []).map(row => {
            const htmlTxt = esc(row.text || "").replace(/\{\{(\d+)\}\}/g, (_, num) => makeBlank(Number(num)));
            return `<div class="fu-row ${esc(row.cls || "")}"><span class="fu-tag ${esc(row.tagCls || "")}">${esc(row.tag || "")}</span>${htmlTxt}</div>`;
          }).join("")}
        </div>
      </div>
    `;
  }

  if (type === "speaking") {
    const scopeId = `${prefix}_spk`;
    const hasBlanks = (s.promptsHtml || []).some(p => String(p || "").includes("reveal-blank"));
    const headActions = hasBlanks
      ? `<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          ${s.badge ? `<span class="reveal-btn-sm" style="cursor:default;">${esc(s.badge)}</span>` : ""}
          <button class="reveal-btn-sm" type="button" onclick="revealAllBlanks('${scopeId}', true)">Hiện đáp án</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllBlanks('${scopeId}', false)">Ẩn lại</button>
        </div>`
      : (s.badge ? `<span class="reveal-btn-sm">${esc(s.badge)}</span>` : "");
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        ${headActions}
      </div>
      ${s.tipHtml ? `<div class="tip-strip" style="margin-top:0; margin-bottom:10px;">${s.tipHtml}</div>` : ""}
      ${renderSlideMediaHtml(s)}
      <div class="pres-q-list" id="${scopeId}">${(s.promptsHtml || []).map(p => `<div class="pres-q-item">${p}</div>`).join("")}</div>
      ${(s.framesHtml && s.framesHtml.length) ? `<div class="speaking-frames"><h4>${esc(s.frameTitle || "Speaking Frame")}</h4>${s.framesHtml.map(f => `<div>${f}</div>`).join("")}</div>` : ""}
    `;
  }

  if (type === "paraphrase_match") {
    const pairs = s.pairs || [];
    pdRegistry[prefix] = pairs;
    const bOrder = s.bOrder || pairs.map(p => p.bKey);
    const bSorted = bOrder.map(k => pairs.find(p => p.bKey === k)).filter(Boolean);
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px;">
          <button class="reveal-btn-sm" type="button" onclick="solveAllPD('${prefix}')">Hiện đáp án</button>
          <button class="reveal-btn-sm amber" type="button" onclick="resetPD('${prefix}')">Chơi lại</button>
        </div>
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      <div class="pd-grid" id="${prefix}_pdGrid">
        <div class="pd-col">
          ${pairs.map(p => `<button class="pd-item col-a" style="user-select:text;" type="button" data-side="A" data-key="${esc(p.bKey)}" data-id="${p.id}" onclick="clickPD(this, '${prefix}')">${esc(p.a)}</button>`).join("")}
        </div>
        <div class="pd-col">
          ${bSorted.map(p => `<button class="pd-item col-b" style="user-select:text;" type="button" data-side="B" data-key="${esc(p.bKey)}" data-id="${p.id}" onclick="clickPD(this, '${prefix}')">${esc(p.b)}</button>`).join("")}
        </div>
      </div>
      <div id="${prefix}_pdAns" style="font-size:0.9em; color:var(--green); font-weight:700; min-height:20px;"></div>
      ${(s.extraWords && s.extraWords.length) ? `<div class="word-bank-bar" style="margin-top:6px; margin-bottom:0;"><strong style="color:var(--primary-dark);">${esc(s.extraLabel || "Từ đọc hiểu thêm:")}</strong>${s.extraWords.map(w => `<span class="wb-pill">${esc(w)}</span>`).join("")}</div>` : ""}
    `;
  }

  if (type === "reading_sentences") {
    const scopeId = `${prefix}_rs`;
    const pct = s.leftPct || 54;
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          <span class="resize-hint">Kéo thanh dọc giữa để chỉnh khung</span>
          <button class="reveal-btn-sm" type="button" onclick="revealAllReading('${scopeId}', true)">Hiện tất cả + dẫn chứng</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllReading('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      <p class="ls-dir">Complete the sentences with <b>${esc(s.limit || "")}</b>. Bấm <i>bấm xem</i> ở từng câu để hiện đáp án &amp; tự tô vàng bằng chứng bên trái!</p>
      <div class="split-reading" id="${scopeId}" style="--left-pct:${pct}%;">
        <div class="split-left"><div class="passage-box">${s.passageHtml || ""}</div></div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})" title="Kéo trái/phải để đổi kích thước khung • Nhấp đúp để đặt lại"></div>
        <div class="split-right">
          <div class="pres-q-unified">
            ${(s.questions || []).map(q => `
              <div class="pres-q-row">
                <div>${esc(q.text).replace("___________", `<span class="reveal-blank" data-ans="${esc(q.ans)}" data-ev="${esc(q.ev || "")}" onclick="revealReadingOne(this, '${scopeId}')">bấm xem</span>`)}</div>
                ${q.note ? `<div class="para-note" data-evnote="${esc(q.ev || "")}">💡 Paraphrase: ${esc(q.note)}</div>` : ""}
              </div>
            `).join("")}
          </div>
          ${(s.glossary && s.glossary.length) ? `<div class="glossary-strip" style="margin-top:10px;"><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(s.glossary)}</div>` : ""}
        </div>
      </div>
    `;
  }

  if (type === "reading_table") {
    const scopeId = `${prefix}_rt`;
    const pct = s.leftPct || 52;
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          <span class="resize-hint">Kéo thanh dọc giữa để chỉnh khung</span>
          <button class="reveal-btn-sm" type="button" onclick="revealAllReading('${scopeId}', true)">Hiện tất cả + dẫn chứng</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllReading('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      <p class="ls-dir">Choose <b>${esc(s.limit || "")}</b> from the passage. Bấm từng ô mờ để hiện đáp án &amp; tô vàng bằng chứng.</p>
      <div class="split-reading" id="${scopeId}" style="--left-pct:${pct}%;">
        <div class="split-left"><div class="passage-box">${s.passageHtml || ""}</div></div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})" title="Kéo trái/phải để đổi kích thước khung • Nhấp đúp để đặt lại"></div>
        <div class="split-right">
          <table class="clean-tbl">
            <thead><tr><th style="width:27%;">Category</th><th>Details</th></tr></thead>
            <tbody>
              ${(s.rows || []).map(r => `
                <tr>
                  <td><b>${esc(r.cat)}</b></td>
                  <td>
                    ${esc(r.pre || "")} <span class="reveal-blank" data-ans="${esc(r.ans)}" data-ev="${esc(r.ev || "")}" onclick="revealReadingOne(this, '${scopeId}')">bấm xem</span> ${esc(r.post || "")}
                    ${r.second ? `<span class="reveal-blank" data-ans="${esc(r.second.ans)}" data-ev="${esc(r.second.ev || "")}" onclick="revealReadingOne(this, '${scopeId}')">bấm xem</span>` : ""}
                    ${r.note ? `<div class="para-note" data-evnote="${esc(r.ev || "")}">💡 ${esc(r.note)}</div>` : ""}
                    ${(r.second && r.second.note) ? `<div class="para-note" data-evnote="${esc(r.second.ev || "")}">💡 ${esc(r.second.note)}</div>` : ""}
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
          ${(s.glossary && s.glossary.length) ? `<div class="glossary-strip" style="margin-top:10px;"><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(s.glossary)}</div>` : ""}
        </div>
      </div>
    `;
  }

  if (type === "listening_slide") {
    const scopeId = `${prefix}_ls`;
    const trId = `${prefix}_trbox`;
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${s.transcriptHtml ? `<button class="reveal-btn-sm" type="button" onclick="toggleSlideTranscript(this, '${trId}')">📄 Hiện Transcript</button>` : ""}
          ${(s.items && s.items.length) ? `<button class="reveal-btn-sm" type="button" onclick="revealAllBlanks('${scopeId}', true)">Hiện đáp án</button><button class="reveal-btn-sm amber" type="button" onclick="revealAllBlanks('${scopeId}', false)">Ẩn lại</button>` : ""}
        </div>
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      ${s.audio ? `<div class="hw-audio-inline sticky-audio" style="position:sticky; top:6px; z-index:25;">${renderAudioTag(s.audio)}</div>` : ""}
      ${renderSlideMediaHtml(s)}
      ${(s.items && s.items.length) ? `<div class="pres-q-list" id="${scopeId}">${s.items.map((it, i) => `<div class="pres-q-item"><b>${i+1}.</b> ${esc(it.pre || "")} <span class="reveal-blank" data-ans="${esc(it.ans || "")}" onclick="toggleRevealBlank(this)">bấm xem</span> ${esc(it.post || "")}</div>`).join("")}</div>` : ""}
      ${s.transcriptHtml ? `<div id="${trId}" class="passage-box" style="display:none; margin-top:10px;">${s.transcriptHtml}</div>` : ""}
    `;
  }

  if (type === "grammar_table") {
    return `
      <div class="ls-head"><h3 class="ls-title">${esc(s.title)}</h3></div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      ${s.formulaHtml ? `<div class="gram-formula">${s.formulaHtml}</div>` : ""}
      ${renderSlideMediaHtml(s)}
      ${(s.tables || []).map(tb => `
        ${tb.caption ? `<div style="font-weight:800; color:var(--primary-dark); margin:8px 0 5px;">${esc(tb.caption)}</div>` : ""}
        <div style="overflow-x:auto; margin-bottom:10px;">
          <table class="clean-tbl">
            <thead><tr>${(tb.headers || []).map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>
            <tbody>${(tb.rows || []).map(r => `<tr>${r.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
          </table>
        </div>
      `).join("")}
      ${s.tipHtml ? `<div class="tip-strip">${s.tipHtml}</div>` : ""}
    `;
  }

  if (type === "inline_choice_slide") {
    const scopeId = `${prefix}_ics`;
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px;">
          <button class="reveal-btn-sm" type="button" onclick="revealAllInlineSlide('${scopeId}', true)">Hiện tất cả</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllInlineSlide('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      <div class="pres-q-list" id="${scopeId}">
        ${(s.items || []).map((it, i) => `
          <div class="pres-q-item">
            <b>${i+1}.</b> ${it.pre || ""}
            <span class="ic-group">${(it.opts || []).map(o => `<button class="ic-opt" type="button" data-ok="${norm(o) === norm(it.ans) ? "1" : "0"}" onclick="clickInlineSlideOpt(this)">${esc(o)}</button>`).join("")}</span>
            ${it.post || ""}
          </div>
        `).join("")}
      </div>
    `;
  }

  if (type === "short_answer_slide") {
    const scopeId = `${prefix}_sas`;
    const pct = s.leftPct || 54;
    const qsHtml = `<div class="pres-q-unified">${(s.questions || []).map((q, i) => `
      <div class="pres-q-row">
        <div><b>${i+1}.</b> ${esc(q.q || q.text || "")}</div>
        <div style="margin-top:4px;">→ <span class="reveal-blank" data-ans="${esc(q.ans)}" data-ev="${esc(q.ev || "")}" onclick="revealReadingOne(this, '${scopeId}')">bấm xem</span></div>
        ${q.note ? `<div class="para-note" data-evnote="${esc(q.ev || "")}">💡 ${esc(q.note)}</div>` : ""}
      </div>`).join("")}</div>`;
    const glossHtml = (s.glossary && s.glossary.length) ? `<div class="glossary-strip" style="margin-top:10px;"><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(s.glossary)}</div>` : "";
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          <button class="reveal-btn-sm" type="button" onclick="revealAllReading('${scopeId}', true)">Hiện tất cả + dẫn chứng</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllReading('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      ${s.limit ? `<p class="ls-dir">Answer with <b>${esc(s.limit)}</b>. Bấm <i>bấm xem</i> để mở đáp án &amp; tô vàng dẫn chứng.</p>` : ""}
      ${s.passageHtml ? `<div class="split-reading" id="${scopeId}" style="--left-pct:${pct}%;">
        <div class="split-left"><div class="passage-box">${s.passageHtml}</div></div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})"></div>
        <div class="split-right">${qsHtml}${glossHtml}</div>
      </div>` : `<div id="${scopeId}">${qsHtml}${glossHtml}</div>`}
    `;
  }

  if (type === "cloze_slide") {
    const scopeId = `${prefix}_cls`;
    const trId = `${prefix}_cls_tr`;
    const pct = s.leftPct || 52;
    const ansMap = {};
    (s.items || []).forEach((it, idx) => { ansMap[it.num || (idx + 1)] = it; });
    const blocksHtml = (s.blocks || []).map(b => {
      const rendered = String(b || "").replace(/\{\{(\d+)\}\}/g, (_, nStr) => {
        const it = ansMap[Number(nStr)] || {};
        if (Array.isArray(it.opts) && it.opts.length) {
          return `<span class="ic-group" style="margin:0 2px;">${it.opts.map(o => `<button class="ic-opt" type="button" data-ok="${norm(o) === norm(it.ans) ? "1" : "0"}" onclick="clickInlineSlideOpt(this)">${esc(o)}</button>`).join("")}</span>`;
        }
        return `<span class="reveal-blank compact" data-ans="${esc(it.ans || "")}" data-ev="${esc(it.ev || "")}" onclick="revealReadingOne(this, '${scopeId}')">(${nStr})</span>`;
      });
      return /^\s*<(table|div|ul|ol|h[1-6])/i.test(rendered) ? rendered : `<p class="cloze-block">${rendered}</p>`;
    }).join("");
    const glossHtml = (s.glossary && s.glossary.length) ? `<div class="glossary-strip" style="margin-top:10px;"><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(s.glossary)}</div>` : "";
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${s.transcriptHtml ? `<button class="reveal-btn-sm" type="button" onclick="toggleSlideTranscript(this, '${trId}')">📄 Hiện Transcript</button>` : ""}
          <button class="reveal-btn-sm" type="button" onclick="revealAllReading('${scopeId}', true)">Hiện tất cả</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllReading('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      ${s.audio ? `<div class="hw-audio-inline sticky-audio" style="position:sticky; top:6px; z-index:25;">${renderAudioTag(s.audio)}</div>` : ""}
      ${s.passageHtml ? `<div class="split-reading" id="${scopeId}" style="--left-pct:${pct}%;">
        <div class="split-left"><div class="passage-box">${s.passageHtml}</div></div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})"></div>
        <div class="split-right"><div class="cloze-body">${blocksHtml}</div>${glossHtml}</div>
      </div>` : `<div id="${scopeId}"><div class="cloze-body">${blocksHtml}</div>${glossHtml}</div>`}
      ${s.transcriptHtml ? `<div id="${trId}" class="passage-box" style="display:none; margin-top:10px;">${s.transcriptHtml}</div>` : ""}
    `;
  }

  if (type === "tfng_slide") {
    const scopeId = `${prefix}_tfng`;
    const pct = s.leftPct || 54;
    const tblHtml = `<table class="clean-tbl"><thead><tr><th>Statement</th><th style="width:125px;text-align:center;">Đáp án</th></tr></thead><tbody>
      ${(s.items || []).map((it, i) => `<tr>
        <td><b>${i+1}.</b> ${esc(it.text || "")}${it.note ? `<div class="para-note" data-evnote="${esc(it.ev || "")}">💡 ${esc(it.note)}</div>` : ""}</td>
        <td style="text-align:center;"><span class="reveal-blank" data-ans="${esc(it.ans || "")}" data-ev="${esc(it.ev || "")}" onclick="revealReadingOne(this, '${scopeId}')">bấm xem</span></td>
      </tr>`).join("")}
    </tbody></table>`;
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px;">
          <button class="reveal-btn-sm" type="button" onclick="revealAllReading('${scopeId}', true)">Hiện tất cả</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllReading('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      ${s.audio ? `<div class="hw-audio-inline sticky-audio" style="position:sticky; top:6px; z-index:25;">${renderAudioTag(s.audio)}</div>` : ""}
      ${s.passageHtml ? `<div class="split-reading" id="${scopeId}" style="--left-pct:${pct}%;">
        <div class="split-left"><div class="passage-box">${s.passageHtml}</div></div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})"></div>
        <div class="split-right">${tblHtml}${(s.glossary && s.glossary.length) ? `<div class="glossary-strip" style="margin-top:10px;"><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(s.glossary)}</div>` : ""}</div>
      </div>` : `<div id="${scopeId}">${tblHtml}${(s.glossary && s.glossary.length) ? `<div class="glossary-strip" style="margin-top:10px;"><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(s.glossary)}</div>` : ""}</div>`}
    `;
  }

  if (type === "diagram_map_slide") {
    const scopeId = `${prefix}_dm`;
    const trId = `${prefix}_dm_tr`;
    const pct = s.leftPct || 52;
    const imgHtml = renderDiagramImageBox(s);
    const listHtml = `<div class="pres-q-unified">${(s.items || []).map((it, i) => `
      <div class="pres-q-row">
        <b>${esc(it.label || (i + 1) + ".")}</b> ${esc(it.pre || "")}
        <span class="reveal-blank" data-ans="${esc(it.ans || "")}" data-ev="${esc(it.ev || "")}" onclick="revealReadingOne(this, '${scopeId}')">bấm xem</span>
        ${esc(it.post || "")}
        ${it.note ? `<div class="para-note" data-evnote="${esc(it.ev || "")}">💡 ${esc(it.note)}</div>` : ""}
      </div>`).join("")}</div>`;
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${s.transcriptHtml ? `<button class="reveal-btn-sm" type="button" onclick="toggleSlideTranscript(this, '${trId}')">📄 Hiện Transcript</button>` : ""}
          <button class="reveal-btn-sm" type="button" onclick="revealAllReading('${scopeId}', true)">Hiện tất cả</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllReading('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      ${s.audio ? `<div class="hw-audio-inline sticky-audio" style="position:sticky; top:6px; z-index:25;">${renderAudioTag(s.audio)}</div>` : ""}
      <div class="split-reading" id="${scopeId}" style="--left-pct:${pct}%;">
        <div class="split-left">${s.passageHtml ? `<div class="passage-box">${s.passageHtml}</div>` : imgHtml}</div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})"></div>
        <div class="split-right">${s.passageHtml ? imgHtml : ""}${listHtml}</div>
      </div>
      ${s.transcriptHtml ? `<div id="${trId}" class="passage-box" style="display:none; margin-top:10px;">${s.transcriptHtml}</div>` : ""}
    `;
  }

  if (type === "flowchart_slide") {
    const scopeId = `${prefix}_fcs`;
    const pct = s.leftPct || 50;
    const ansMap = {};
    (s.items || []).forEach((it, idx) => { ansMap[it.num || (idx + 1)] = it; });
    const rep = (txt) => esc(txt || "").replace(/\{\{(\d+)\}\}/g, (_, nStr) => {
      const it = ansMap[Number(nStr)] || {};
      return `<span class="reveal-blank compact" data-ans="${esc(it.ans || "")}" data-ev="${esc(it.ev || "")}" onclick="revealReadingOne(this, '${scopeId}')">(${it.label || nStr})</span>`;
    });
    const fcHtml = buildFlowchartGridHtml(s.stages, rep);
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        <div style="display:flex; gap:6px;">
          <button class="reveal-btn-sm" type="button" onclick="revealAllReading('${scopeId}', true)">Hiện tất cả</button>
          <button class="reveal-btn-sm amber" type="button" onclick="revealAllReading('${scopeId}', false)">Ẩn lại</button>
        </div>
      </div>
      ${s.passageHtml ? `<div class="split-reading" id="${scopeId}" style="--left-pct:${pct}%;">
        <div class="split-left"><div class="passage-box">${s.passageHtml}</div></div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})"></div>
        <div class="split-right">${fcHtml}</div>
      </div>` : `<div id="${scopeId}">${fcHtml}</div>`}
    `;
  }

  if (type === "image_slide") {
    return `
      <div class="ls-head">
        <h3 class="ls-title">${esc(s.title)}</h3>
        ${s.badge ? `<span class="reveal-btn-sm">${esc(s.badge)}</span>` : ""}
      </div>
      ${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}
      ${renderSlideMediaHtml(s)}
      ${(s.promptsHtml && s.promptsHtml.length) ? `<div class="pres-q-list">${s.promptsHtml.map(p => `<div class="pres-q-item">${p}</div>`).join("")}</div>` : ""}
      ${s.tipHtml ? `<div class="tip-strip">${s.tipHtml}</div>` : ""}
    `;
  }

  const mediaHtml = renderSlideMediaHtml(s);
  return `<div class="ls-head"><h3 class="ls-title">${esc(s.title)}</h3></div>${s.direction ? `<p class="ls-dir">${s.direction}</p>` : ""}${s.imagePos === "bottom" ? (s.html || "") + mediaHtml : mediaHtml + (s.html || "")}`;
}

function buildSlidesMetaFromData(rawSlides) {
  return (rawSlides || []).map((s, idx) => ({
    id: s.id || `s${idx}`,
    title: s.navTitle || s.title || `Slide ${idx + 1}`,
    render: (ctx) => renderStructuredSlide(s, ctx)
  }));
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
  if (isOpen) {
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

  const llAudioBtn = LISTENING_TRACKS.some(t => t.audio)
    ? `<button type="button" class="ll-preload-btn" id="llAudioPreloadBtn" onclick="preloadAllListeningLabAudios(true)">${getLlAudioBtnLabel()}</button>`
    : "";
  tabBar.innerHTML = LISTENING_TRACKS.map((t, i) => {
    const unlocked = isTrackUnlocked(t);
    const isHw = (t.scope || "class").toLowerCase() === "hw";
    const lockIcon = unlocked ? (isHw ? "🔓 " : "") : "🔒 ";
    return `<button class="ll-tab-btn ${!unlocked ? "locked" : ""} ${i === curLLTrackIdx ? "active" : ""}" type="button" onclick="renderListeningLab(${i})">${lockIcon}${esc(t.title)}</button>`;
  }).join("") + llAudioBtn;
  updateAllAudioPreloadButtons();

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
      ${renderAudioTag(track.audio, "", "Trình duyệt không hỗ trợ audio.")}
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
  const fmtSpeaker = (txt) => esc(txt || "").replace(/^([A-Za-zÀ-ỹ0-9_ .-]{1,25}:)/, '<b class="ll-speaker">$1</b>');
  const passageContent = track.isNumbered
    ? sents.map((s, i) => `<div class="ll-sent line-sent" id="ll-s-${i}" onclick="showLLSentence(${i})">${fmtSpeaker(s.en)}</div>`).join("")
    : sents.map((s, i) => `<span class="ll-sent" id="ll-s-${i}" onclick="showLLSentence(${i})">${fmtSpeaker(s.en)}</span>`).join(" ");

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
   UTILITIES
   ============================================================================ */
function norm(s) {
  return String(s || "").trim().toLowerCase().replace(/[’']/g, "'").replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").replace(/\.$/, "");
}
function esc(s) {
  return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
function renderGlossaryHtml(entries) {
  return entries.map(([en, vi]) => `<b class="gl-en">${esc(en)}</b>: ${esc(vi)}`).join(" &nbsp;•&nbsp; ");
}
function setToast(msg, color = "#1565c0") {
  const el = document.getElementById("saveToastMsg");
  if (!el) return;
  el.style.color = color;
  el.textContent = msg;
}
function togglePillUsed(el) {
  el.classList.toggle("used");
}
function shuffleNotAligned(arr) {
  const n = arr.length;
  if (n <= 1) return arr.slice();
  for (let attempt = 0; attempt < 60; attempt++) {
    const copy = arr.slice();
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    let hasFixed = false;
    for (let i = 0; i < n; i++) {
      if (copy[i] === arr[i]) { hasFixed = true; break; }
    }
    if (!hasFixed) return copy;
  }
  return arr.slice(1).concat([arr[0]]);
}
function shuffleWbBox(colId) {
  const col = document.getElementById(colId);
  if (!col) return;
  const pills = Array.from(col.querySelectorAll(":scope > .wb-pill"));
  if (pills.length <= 1) return;
  const shuffled = shuffleNotAligned(pills);
  const tip = col.querySelector(":scope > .tip-strip");
  shuffled.forEach(p => {
    if (tip) col.insertBefore(p, tip);
    else col.appendChild(p);
  });
}
let currentDraggedPill = null;
function onWbDragStart(e, el) {
  currentDraggedPill = el;
  el.classList.add("dragging");
  try {
    e.dataTransfer.setData("text/plain", el.dataset.word || el.textContent.trim());
    e.dataTransfer.effectAllowed = "move";
  } catch (_) {}
}
function onWbDragEnd(el) {
  el.classList.remove("dragging");
  currentDraggedPill = null;
}
function onDropZoneOver(e, target) {
  e.preventDefault();
  target.classList.add("drop-over");
}
function onDropZoneLeave(target) {
  target.classList.remove("drop-over");
}
function onDropZoneDrop(e, target) {
  e.preventDefault();
  target.classList.remove("drop-over");
  let word = "";
  try { word = e.dataTransfer.getData("text/plain"); } catch (_) {}
  if (!word && currentDraggedPill) word = currentDraggedPill.dataset.word || currentDraggedPill.textContent.trim();
  if (!word) return;

  const isCard = target.classList.contains("illus-card");
  const expected = isCard ? target.dataset.en : target.dataset.ans;
  if (norm(word) === norm(expected)) {
    if (isCard) {
      const cap = target.querySelector(".illus-cap");
      const num = target.dataset.num;
      target.classList.add("revealed");
      cap.innerHTML = `<span><b>${num}.</b> ${esc(target.dataset.en)}</span><span class="illus-vi">${esc(target.dataset.vi)}</span>`;
    } else {
      if (!target.dataset.orig) target.dataset.orig = target.textContent;
      target.classList.add("shown");
      target.textContent = target.dataset.ans;
    }
    if (currentDraggedPill) currentDraggedPill.classList.add("used");
  } else {
    target.classList.remove("wrong-drop");
    void target.offsetWidth;
    target.classList.add("wrong-drop");
    setTimeout(() => target.classList.remove("wrong-drop"), 750);
  }
}

/* ============================================================================
   RESIZABLE SPLIT-SCREEN DRAG HANDLER (MOUSE + TOUCH)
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
  const clamped = Math.max(28, Math.min(76, pct));
  container.style.setProperty("--left-pct", clamped.toFixed(1) + "%");
}
function endSplitResize() {
  if (!activeResize) return;
  activeResize.resizerEl.classList.remove("dragging");
  document.body.style.userSelect = "";
  activeResize = null;
  if (typeof syncAnnotCanvasSize === "function") syncAnnotCanvasSize(); if (typeof syncPresenterPad === "function") syncPresenterPad(currentSlideIdx); if (typeof syncAllPaCanvases === "function") syncAllPaCanvases();
}
function resetSplitResize(resizerEl, defaultPct) {
  const container = resizerEl.closest(".split-reading");
  if (container) container.style.setProperty("--left-pct", (defaultPct || 52) + "%");
  if (typeof syncAnnotCanvasSize === "function") syncAnnotCanvasSize(); if (typeof syncPresenterPad === "function") syncPresenterPad(currentSlideIdx); if (typeof syncAllPaCanvases === "function") syncAllPaCanvases();
}
document.addEventListener("pointermove", moveSplitResize);
document.addEventListener("pointerup", endSplitResize);
document.addEventListener("pointercancel", endSplitResize);



/* ============================================================================
   INTERACTIVE HANDLERS FOR PART A
   ============================================================================ */
function toggleIllusCard(card) {
  const cap = card.querySelector(".illus-cap");
  const num = card.dataset.num;
  if (card.classList.toggle("revealed")) {
    cap.innerHTML = `<span><b>${num}.</b> ${esc(card.dataset.en)}</span><span class="illus-vi">${esc(card.dataset.vi)}</span>`;
  } else {
    cap.innerHTML = `<b>${num}.</b> <i>bấm xem</i>`;
  }
}
function revealAllIllus(containerId, show) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  wrap.querySelectorAll(".illus-card").forEach(card => {
    const cap = card.querySelector(".illus-cap");
    const num = card.dataset.num;
    card.classList.toggle("revealed", show);
    cap.innerHTML = show
      ? `<span><b>${num}.</b> ${esc(card.dataset.en)}</span><span class="illus-vi">${esc(card.dataset.vi)}</span>`
      : `<b>${num}.</b> <i>bấm xem</i>`;
  });
}
function toggleRevealBlank(el) {
  if (!el.dataset.orig) el.dataset.orig = el.textContent;
  const shown = el.classList.toggle("shown");
  el.textContent = shown ? el.dataset.ans : el.dataset.orig;
}
function revealAllBlanks(containerId, show) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  wrap.querySelectorAll(".reveal-blank").forEach(el => {
    if (!el.dataset.orig) el.dataset.orig = el.textContent;
    el.classList.toggle("shown", show);
    el.textContent = show ? el.dataset.ans : el.dataset.orig;
  });
}
function revealReadingOne(el, scopeId) {
  if (!el.dataset.orig) el.dataset.orig = el.textContent;
  const shown = el.classList.toggle("shown");
  el.textContent = shown ? el.dataset.ans : el.dataset.orig;
  const ev = el.dataset.ev;
  const scope = document.getElementById(scopeId);
  if (!scope || !ev) return;
  scope.querySelectorAll(`.ev-span[data-ev="${ev}"]`).forEach(sp => sp.classList.toggle("lit", shown));
  scope.querySelectorAll(`.para-note[data-evnote="${ev}"]`).forEach(nt => nt.classList.toggle("show", shown));
}
function revealAllReading(scopeId, show) {
  const scope = document.getElementById(scopeId);
  if (!scope) return;
  scope.querySelectorAll(".reveal-blank").forEach(el => {
    if (!el.dataset.orig) el.dataset.orig = el.textContent;
    el.classList.toggle("shown", show);
    el.textContent = show ? el.dataset.ans : el.dataset.orig;
  });
  scope.querySelectorAll(".ic-opt").forEach(b => {
    b.classList.remove("ok", "err", "picked", "key-hint");
    if (show && b.dataset.ok === "1") b.classList.add("ok");
  });
  scope.querySelectorAll(".ev-span").forEach(sp => sp.classList.toggle("lit", show));
  scope.querySelectorAll(".para-note").forEach(nt => nt.classList.toggle("show", show));
}

const pdPickState = {};
const pdRegistry = {};
function clickPD(btn, prefix) {
  if (annotTool === "vocab") return;
  if (btn.classList.contains("matched")) return;
  const side = btn.dataset.side;
  if (!pdPickState[prefix]) pdPickState[prefix] = { A: null, B: null };
  const st = pdPickState[prefix];
  const grid = document.getElementById(`${prefix}_pdGrid`);
  if (!grid) return;

  grid.querySelectorAll(`.pd-item[data-side="${side}"]:not(.matched)`).forEach(b => b.classList.remove("picked"));
  btn.classList.add("picked");
  st[side] = btn;

  if (st.A && st.B) {
    const aBtn = st.A, bBtn = st.B;
    if (aBtn.dataset.key === bBtn.dataset.key) {
      aBtn.classList.remove("picked"); bBtn.classList.remove("picked");
      aBtn.classList.add("matched"); bBtn.classList.add("matched");
      if (!aBtn.textContent.includes("→")) aBtn.textContent = `${aBtn.textContent}  → ${bBtn.dataset.key}`;
      st.A = null; st.B = null;
      if (grid.querySelectorAll(".pd-item.col-a:not(.matched)").length === 0) {
        const msg = document.getElementById(`${prefix}_pdAns`);
        const total = (pdRegistry[prefix] || []).length;
        if (msg) msg.textContent = `🎉 Xuất sắc! Đã nối đúng toàn bộ ${total} cặp Paraphrase!`;
      }
    } else {
      aBtn.classList.add("wrong-flash"); bBtn.classList.add("wrong-flash");
      setTimeout(() => { aBtn.classList.remove("picked", "wrong-flash"); bBtn.classList.remove("picked", "wrong-flash"); }, 420);
      st.A = null; st.B = null;
    }
  }
}
function solveAllPD(prefix) {
  const grid = document.getElementById(`${prefix}_pdGrid`);
  if (!grid) return;
  grid.querySelectorAll(".pd-item.col-a").forEach(a => {
    a.classList.remove("picked"); a.classList.add("matched");
    const orig = (pdRegistry[prefix] || []).find(p => String(p.id) === a.dataset.id);
    if (orig) a.textContent = `${orig.a}  → ${orig.bKey}`;
  });
  grid.querySelectorAll(".pd-item.col-b").forEach(b => { b.classList.remove("picked"); b.classList.add("matched"); });
  const msg = document.getElementById(`${prefix}_pdAns`);
  if (msg) msg.textContent = "✓ " + (pdRegistry[prefix] || []).map(p => `${p.id}–${p.bKey}`).join(" • ");
}
function resetPD(prefix) {
  const grid = document.getElementById(`${prefix}_pdGrid`);
  if (!grid) return;
  pdPickState[prefix] = { A: null, B: null };
  grid.querySelectorAll(".pd-item.col-a").forEach(a => {
    a.classList.remove("picked", "matched", "wrong-flash");
    const orig = (pdRegistry[prefix] || []).find(p => String(p.id) === a.dataset.id);
    if (orig) a.textContent = orig.a;
  });
  grid.querySelectorAll(".pd-item.col-b").forEach(b => b.classList.remove("picked", "matched", "wrong-flash"));
  const msg = document.getElementById(`${prefix}_pdAns`);
  if (msg) msg.textContent = "";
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
  if (!slideAnnotations[idx]) {
    slideAnnotations[idx] = {
      strokes: [], notes: [], vocab: [], undoStack: [],
      padStrokes: [], padNotes: [],
      padH: 0, padW: 390, padCollapsed: false, padStyle: "dots"
    };
  }
  const a = slideAnnotations[idx];
  if (!a.vocab) a.vocab = [];
  if (!Array.isArray(a.strokes)) a.strokes = [];
  if (!Array.isArray(a.notes)) a.notes = [];
  if (!Array.isArray(a.padStrokes)) a.padStrokes = [];
  if (!Array.isArray(a.padNotes)) a.padNotes = [];
  if (!Array.isArray(a.undoStack)) a.undoStack = [];
  if (typeof a.padH !== "number") a.padH = 0;
  if (typeof a.padW !== "number") a.padW = 390;
  if (typeof a.padCollapsed !== "boolean") a.padCollapsed = false;
  if (!a.padStyle) a.padStyle = "dots";
  return a;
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
  const presPadCv = document.getElementById("presPadCanvas");
  if (presPadCv) {
    presPadCv.classList.remove("drawing", "erasing", "placing-text");
    if (tool === "pen" || tool === "line") presPadCv.classList.add("drawing");
    else if (tool === "text") presPadCv.classList.add("placing-text");
    else if (tool === "eraser") presPadCv.classList.add("erasing");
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

let _noteMeasureCanvas = null;
function measureNoteLineWidth(text, fontSize, taEl) {
  try {
    if (!_noteMeasureCanvas) _noteMeasureCanvas = document.createElement("canvas");
    const ctx = _noteMeasureCanvas.getContext("2d");
    const cs = taEl ? window.getComputedStyle(taEl) : null;
    const fw = (cs && cs.fontWeight) || "700";
    const ff = (cs && cs.fontFamily) || "'Be Vietnam Pro', sans-serif";
    ctx.font = `${fw} ${fontSize || 14.5}px ${ff}`;
    const lines = String(text || "").split("\n");
    let maxW = 0;
    for (let i = 0; i < lines.length; i++) {
      const w = ctx.measureText(lines[i] || "").width;
      if (w > maxW) maxW = w;
    }
    return maxW;
  } catch (_) {
    const lines = String(text || "").split("\n");
    const longest = lines.reduce((m, s) => Math.max(m, s.length), 0);
    return longest * (fontSize || 14.5) * 0.62;
  }
}

function autoSizeAnnotNoteTa(ta, n, maxW = 400) {
  if (!ta) return;
  const fs = (n && n.fontSize) || 14.5;
  const val = ta.value || "";
  if (n && typeof n.w === "number" && n.w >= 44) {
    ta.style.width = Math.min(maxW, Math.round(n.w)) + "px";
  } else {
    const measured = measureNoteLineWidth(val, fs, ta);
    const w = Math.max(46, Math.min(maxW, Math.ceil(measured + 14)));
    ta.style.width = w + "px";
  }
  ta.style.height = "auto";
  const minH = Math.ceil(fs * 1.32) + 2;
  ta.style.height = Math.max(minH, ta.scrollHeight) + "px";
}

function syncNoteBarFlip(box, topPx) {
  if (!box) return;
  box.classList.toggle("bar-below", Number(topPx || 0) < 26);
}

function syncNoteEmptyState(box, val) {
  if (!box) return;
  box.classList.toggle("is-empty", !String(val || "").trim());
}

function buildMinimalNoteBar(onDec, onInc, onDel) {
  const bar = document.createElement("div");
  bar.className = "annot-note-bar";
  const grip = document.createElement("span");
  grip.className = "annot-note-grip";
  grip.textContent = "⋮";
  grip.title = "Kéo để di chuyển";
  bar.appendChild(grip);

  const tools = document.createElement("span");
  tools.className = "annot-note-tools";

  const decBtn = document.createElement("button");
  decBtn.className = "annot-note-sz";
  decBtn.type = "button";
  decBtn.textContent = "A−";
  decBtn.title = "Thu nhỏ chữ";
  decBtn.onclick = onDec;

  const incBtn = document.createElement("button");
  incBtn.className = "annot-note-sz";
  incBtn.type = "button";
  incBtn.textContent = "A+";
  incBtn.title = "Phóng to chữ";
  incBtn.onclick = onInc;

  const delBtn = document.createElement("button");
  delBtn.className = "annot-note-del";
  delBtn.type = "button";
  delBtn.textContent = "×";
  delBtn.title = "Xóa";
  delBtn.onclick = onDel;

  tools.appendChild(decBtn);
  tools.appendChild(incBtn);
  tools.appendChild(delBtn);
  bar.appendChild(tools);
  return bar;
}

function renderAnnotNotes() {
  const layer = document.getElementById("annotNotesLayer");
  if (!layer) return;
  const data = getSlideAnnot(currentSlideIdx);
  const hostH = layer.offsetHeight || (document.getElementById("presSlideCard") && document.getElementById("presSlideCard").offsetHeight) || 500;
  layer.innerHTML = "";
  data.notes.forEach((n, idx) => {
    const box = document.createElement("div");
    box.className = "annot-note";
    box.style.left = (n.x * 100) + "%";
    box.style.top = (n.y * 100) + "%";
    if (!n.fontSize) n.fontSize = 14.5;
    syncNoteBarFlip(box, n.y * hostH);
    syncNoteEmptyState(box, n.text);

    const ta = document.createElement("textarea");
    ta.className = "annot-note-ta";
    ta.rows = 1;
    ta.spellcheck = false;
    ta.placeholder = "";
    ta.value = n.text || "";
    ta.style.color = n.color || "#d32f2f";
    ta.style.fontSize = n.fontSize + "px";

    const bar = buildMinimalNoteBar(
      () => {
        n.fontSize = Math.max(11, (n.fontSize || 14.5) - 2);
        ta.style.fontSize = n.fontSize + "px";
        autoSizeAnnotNoteTa(ta, n, 400);
        scheduleSavePaAnnot();
      },
      () => {
        n.fontSize = Math.min(34, (n.fontSize || 14.5) + 2);
        ta.style.fontSize = n.fontSize + "px";
        autoSizeAnnotNoteTa(ta, n, 400);
        scheduleSavePaAnnot();
      },
      () => {
        const removed = data.notes.splice(idx, 1)[0];
        data.undoStack.push({ type: "del_note", item: removed, index: idx });
        renderAnnotNotes();
        scheduleSavePaAnnot();
      }
    );

    let dragStart = null;
    bar.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest("button")) return;
      ev.preventDefault();
      const card = document.getElementById("presSlideCard");
      const r = card.getBoundingClientRect();
      dragStart = { ox: ev.clientX, oy: ev.clientY, sx: n.x, sy: n.y, w: r.width, h: r.height };
      const onMv = (mv) => {
        if (!dragStart) return;
        n.x = Math.max(0.01, Math.min(0.92, dragStart.sx + (mv.clientX - dragStart.ox) / dragStart.w));
        n.y = Math.max(0.01, Math.min(0.94, dragStart.sy + (mv.clientY - dragStart.oy) / dragStart.h));
        box.style.left = (n.x * 100) + "%";
        box.style.top = (n.y * 100) + "%";
        syncNoteBarFlip(box, n.y * dragStart.h);
      };
      const onUp = () => {
        dragStart = null;
        document.removeEventListener("pointermove", onMv);
        document.removeEventListener("pointerup", onUp);
        scheduleSavePaAnnot();
      };
      document.addEventListener("pointermove", onMv);
      document.addEventListener("pointerup", onUp);
    });

    ta.addEventListener("input", () => {
      n.text = ta.value;
      syncNoteEmptyState(box, ta.value);
      autoSizeAnnotNoteTa(ta, n, 400);
      scheduleSavePaAnnot();
    });
    ta.addEventListener("pointerup", () => {
      const rw = Math.round(ta.getBoundingClientRect().width);
      if (rw >= 46 && Math.abs(rw - (n.w || rw)) >= 4) { n.w = rw; scheduleSavePaAnnot(); }
    });

    box.appendChild(bar);
    box.appendChild(ta);
    layer.appendChild(box);
    autoSizeAnnotNoteTa(ta, n, 400);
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
  } else if (act.type === "pad_add_stroke") {
    data.padStrokes.pop();
    syncPresenterPad(currentSlideIdx);
    if (lessonRenderedOnce) syncPaPad(currentSlideIdx);
  } else if (act.type === "pad_erase_stroke") {
    data.padStrokes.splice(Math.min(act.index, data.padStrokes.length), 0, act.item);
    syncPresenterPad(currentSlideIdx);
    if (lessonRenderedOnce) syncPaPad(currentSlideIdx);
  } else if (act.type === "pad_add_note") {
    data.padNotes.pop();
    syncPresenterPad(currentSlideIdx);
    if (lessonRenderedOnce) syncPaPad(currentSlideIdx);
  } else if (act.type === "pad_del_note") {
    data.padNotes.splice(Math.min(act.index, data.padNotes.length), 0, act.item);
    syncPresenterPad(currentSlideIdx);
    if (lessonRenderedOnce) syncPaPad(currentSlideIdx);
  } else if (act.type === "pad_clear") {
    data.padStrokes = act.strokes;
    data.padNotes = act.notes;
    syncPresenterPad(currentSlideIdx);
    if (lessonRenderedOnce) syncPaPad(currentSlideIdx);
  }
  scheduleSavePaAnnot();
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
  scheduleSavePaAnnot();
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
      scheduleSavePaAnnot();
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
      scheduleSavePaAnnot();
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



/* ============================================================================
   ACCORDION & FULL-SCREEN PRESENTER ENGINE
   ============================================================================ */
// SLIDES populated by bootLesson()
let currentSlideIdx = 0;
let prevMountedSlideIdx = null;
let presSlideDomCache = {};
let slideZoom = 1;
let lessonRenderedOnce = false;

function toggleLessonAccordion() {
  const body = document.getElementById("lessonAccBody");
  const btn = document.getElementById("accToggleBtn");
  const isOpen = body.classList.toggle("open");
  if (isOpen) {
    ensurePaAnnotationsLoaded();
    if (!lessonRenderedOnce) {
      lessonRenderedOnce = true;
      mountPaToolbarIfNeeded();
      const wrap = document.getElementById("lessonAccSlidesWrap") || body;
      wrap.innerHTML = SLIDES.map((s, idx) => buildPaSectionHtml(s, idx)).join("");
      initPaAnnotListeners();
    }
    syncPaRestoreFab();
    requestAnimationFrame(() => {
      updatePaStickyOffsets();
      syncAllPaSections();
    });
    preloadClassAudios(false);
  } else {
    setPaAnnotTool("cursor");
    syncPaRestoreFab();
  }
  btn.textContent = isOpen ? "Thu gọn ▲" : "Bung ra xem ▾";
}

function openPresenter(idx) {
  if (!SLIDES.length) return;
  ensurePaAnnotationsLoaded();
  setPaAnnotTool("cursor");
  syncPaRestoreFab();
  normalizePresenterTimerPresets();
  ensurePresenterAudioPill();
  ensurePresenterPadUi();
  currentSlideIdx = Math.max(0, Math.min(SLIDES.length - 1, idx || 0));
  document.getElementById("presenterOverlay").classList.add("open");
  document.body.style.overflow = "hidden";
  renderCurrentSlide();
  preloadClassAudios(false);
}
function closePresenter() {
  document.getElementById("presenterOverlay").classList.remove("open");
  document.body.style.overflow = "";
  syncPaRestoreFab();
  if (lessonRenderedOnce) {
    requestAnimationFrame(() => syncAllPaSections());
  }
}
function stepSlide(delta) { goToSlide(currentSlideIdx + delta); }
function goToSlide(idx) {
  if (idx < 0 || idx >= SLIDES.length) return;
  currentSlideIdx = idx;
  renderCurrentSlide();
}
function renderCurrentSlide() {
  const host = document.getElementById("presSlideContent");
  if (prevMountedSlideIdx !== null && host.firstElementChild) {
    presSlideDomCache[prevMountedSlideIdx] = host.firstElementChild;
  }
  host.innerHTML = "";
  if (!presSlideDomCache[currentSlideIdx]) {
    const wrap = document.createElement("div");
    wrap.className = "pres-slide-inner";
    wrap.innerHTML = SLIDES[currentSlideIdx].render("pres" + currentSlideIdx);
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
  syncPresenterPad(currentSlideIdx);
  requestAnimationFrame(() => {
    syncAnnotCanvasSize();
    syncPresenterPad(currentSlideIdx);
  });
}
function adjustZoom(delta) {
  slideZoom = Math.max(0.76, Math.min(1.36, +(slideZoom + delta).toFixed(2)));
  document.documentElement.style.setProperty("--slide-scale", String(slideZoom));
  requestAnimationFrame(() => syncAnnotCanvasSize());
}

/* Timer */
let timerBaseSec = 30, timerRemainSec = 30, timerInt = null;
function formatTimer(sec) {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}
function paintTimer() {
  const d = document.getElementById("timerDisplay");
  d.textContent = formatTimer(timerRemainSec);
  d.classList.toggle("done", timerRemainSec === 0);
}
function stopTimer() {
  if (timerInt) { clearInterval(timerInt); timerInt = null; }
  document.getElementById("timerToggleBtn").textContent = "▶";
}
function normalizePresenterTimerPresets() {
  const cluster = document.querySelector("#presenterOverlay .timer-cluster");
  if (!cluster || cluster.dataset.presetsNormalized === "1") return;
  cluster.dataset.presetsNormalized = "1";
  cluster.querySelectorAll("button.t-mini").forEach(btn => {
    const txt = (btn.textContent || "").trim().toLowerCase();
    const oc = btn.getAttribute("onclick") || "";
    if (/^40\s*s$/.test(txt) || /setTimerSec\(\s*40\s*\)/.test(oc)) {
      btn.textContent = "1p";
      btn.removeAttribute("onclick");
      btn.onclick = () => setTimerSec(60);
      btn.title = "Đặt 1 phút";
    } else if (/^6\s*[pm]/.test(txt) || /setTimerSec\(\s*360\s*\)/.test(oc)) {
      btn.remove();
    }
  });
}

function setTimerSec(sec) { stopTimer(); timerBaseSec = sec; timerRemainSec = sec; paintTimer(); }
function resetTimer() { stopTimer(); timerRemainSec = timerBaseSec; paintTimer(); }
function toggleTimer() {
  if (timerInt) { stopTimer(); return; }
  if (timerRemainSec === 0) timerRemainSec = timerBaseSec;
  document.getElementById("timerToggleBtn").textContent = "⏸";
  timerInt = setInterval(() => {
    if (timerRemainSec > 0) { timerRemainSec--; paintTimer(); }
    else stopTimer();
  }, 1000);
}

function openAnnotAndSet(tool) {
  setAnnotTool(tool);
  syncAnnotCanvasSize();
  const bar = document.getElementById("annotToolbar");
  if (!bar || !bar.classList.contains("open")) {
    showPaToolToast(formatAnnotToolLabel(tool, true));
  }
}

document.addEventListener("keydown", (e) => {
  const qzOverlay = document.getElementById("vocabQuizOverlay");
  if (qzOverlay && qzOverlay.classList.contains("open")) return;
  const overlay = document.getElementById("presenterOverlay");
  if (!overlay.classList.contains("open")) return;
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  const k = e.key.toLowerCase();
  if (e.key === "ArrowRight") stepSlide(1);
  else if (e.key === "ArrowLeft") stepSlide(-1);
  else if (e.key === "Escape") {
    const pop = document.getElementById("dictPopover");
    if (pop && pop.style.display === "block") { closeDictPopover(); return; }
    if (annotTool !== "cursor") { setAnnotTool("cursor"); return; }
    closePresenter();
  }
  else if (k === "v" || k === "1") openAnnotAndSet("cursor");
  else if (k === "p" || k === "2") openAnnotAndSet("pen");
  else if (k === "h" || k === "3") openAnnotAndSet("highlighter");
  else if (k === "l" || k === "4") openAnnotAndSet("line");
  else if (k === "t" || k === "5") openAnnotAndSet("text");
  else if (k === "d") openAnnotAndSet("vocab");
  else if (k === "e" || k === "6") openAnnotAndSet("eraser");
  else if (k === "z" || ((e.ctrlKey || e.metaKey) && k === "z")) { e.preventDefault(); undoAnnot(); }
});

function renderStrokesToDataUrl(strokes, refW, refH) {
  if (!strokes || !strokes.length) return "";
  const w = Math.max(400, Math.round(refW || 1200));
  const h = Math.max(250, Math.round(refH || 620));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  strokes.forEach(st => drawStrokeOnCtx(ctx, st, w, h));
  return c.toDataURL("image/png");
}

function exportLessonNotesPDF(exportMode) {
  const overlayEl = document.getElementById("presenterOverlay");
  const mode = exportMode || ((overlayEl && overlayEl.classList.contains("open")) ? "presenter" : (lessonRenderedOnce ? "scroll" : "presenter"));
  const host = document.getElementById("presSlideContent");
  const liveCard = document.getElementById("presSlideCard");
  if (prevMountedSlideIdx !== null && host && host.firstElementChild) {
    presSlideDomCache[prevMountedSlideIdx] = host.firstElementChild;
  }
  const useRightPad = (mode === "presenter" && presPadPosMode === "right");
  const isPortraitInit = (mode === "scroll" && !useRightPad);
  const defaultCardW = (mode === "scroll")
    ? ((document.getElementById("lessonAccSlidesWrap") && document.getElementById("lessonAccSlidesWrap").offsetWidth) || 1060)
    : ((liveCard && liveCard.offsetWidth) ? liveCard.offsetWidth : 1120);

  const rawStyle = ENGINE_CSS_TEXT || (document.querySelector("style") ? document.querySelector("style").textContent : "");
  const styleText = rawStyle.replace(/@media\s*\(max-width:\s*860px\)\s*\{[\s\S]*?\n  \}/, "");

  const slidesHtml = SLIDES.map((s, idx) => {
    const ann = getSlideAnnot(idx);
    const paContentEl = document.getElementById(`paContent-${idx}`);
    const paStageEl = document.getElementById(`paStage-${idx}`);
    const useScrollDom = (mode === "scroll" && paContentEl && paStageEl);

    const bodyHtml = useScrollDom
      ? paContentEl.innerHTML
      : (presSlideDomCache[idx] ? presSlideDomCache[idx].innerHTML : s.render("pdf" + idx));

    const w = useScrollDom
      ? (paStageEl.offsetWidth || ann.refW || defaultCardW)
      : (ann.refW || defaultCardW);
    const h = useScrollDom
      ? (paStageEl.offsetHeight || ann.refH || 520)
      : (ann.refH || 520);

    const strokeImg = renderStrokesToDataUrl(ann.strokes, w, h);
    const notesHtml = (ann.notes || []).map(n => `
      <div style="position:absolute; left:${Math.round(n.x * w)}px; top:${Math.round(n.y * h)}px; padding:1px 3px; color:${esc(n.color || '#d32f2f')}; font-weight:700; font-size:${n.fontSize || 14.5}px; line-height:1.28; white-space:pre-wrap; max-width:320px; z-index:20; pointer-events:none;">${esc(n.text || "")}</div>
    `).join("");

    const hasPadData = (ann.padStrokes && ann.padStrokes.length > 0) || (ann.padNotes && ann.padNotes.length > 0);
    const showPad = hasPadData || (ann.padH > 0 && !ann.padCollapsed) || (mode === "presenter" && presPadPosMode !== "none");

    let padBlockHtml = "";
    let totalExportW = w + 36;
    if (showPad) {
      const basePadW = useRightPad ? Math.max(300, ann.padW || 390) : w;
      const basePadH = useRightPad ? Math.max(h, 360) : Math.max(200, ann.padH || 240);
      const padSz = computePadInnerSize(ann, basePadW, basePadH);
      const padStrokeImg = renderPadStrokesToDataUrl(ann.padStrokes, padSz.w, padSz.h);
      const padNotesHtml = (ann.padNotes || []).map(n => `
        <div style="position:absolute; left:${Math.round(n.x)}px; top:${Math.round(n.y)}px; padding:2px 5px; color:${esc(n.color || '#d32f2f')}; font-weight:700; font-size:${n.fontSize || 14.5}px; line-height:1.35; white-space:pre-wrap; max-width:${Math.max(160, padSz.w - Math.round(n.x) - 10)}px; z-index:20; pointer-events:none;">${esc(n.text || "")}</div>
      `).join("");
      padBlockHtml = `
        <div class="pdf-pad-box" data-pad-style="${esc(ann.padStyle || "dots")}" style="width:${padSz.w}px; height:${padSz.h}px; position:relative; border:1.5px dashed var(--primary-border); border-radius:10px; overflow:hidden; flex-shrink:0;">
          <span class="pa-pad-watermark">Ghi chú bổ sung</span>
          ${padStrokeImg ? `<img src="${padStrokeImg}" style="position:absolute; top:0; left:0; width:${padSz.w}px; height:${padSz.h}px; pointer-events:none; z-index:15;" />` : ""}
          ${padNotesHtml}
        </div>
      `;
      if (useRightPad) totalExportW = (w + 38) + 12 + padSz.w;
      else totalExportW = Math.max(w, padSz.w) + 36;
    }

    const vocabHtml = (mode === "presenter" && ann.vocab && ann.vocab.length) ? `
      <div class="slide-vocab-footer has-items" style="position:relative; z-index:2;">
        <div class="svf-title">📖 Từ vựng đã ghim trên slide này:</div>
        <div class="svf-list">${ann.vocab.map(v => `<span class="svf-chip"><b>${esc(v.word)}</b>${v.pos ? ` <span class="svf-pos">(${esc(v.pos)})</span>` : ""}: ${esc(v.vi)}</span>`).join("")}</div>
      </div>
    ` : "";

    const pZoomLand = Math.min(1, +(1030 / totalExportW).toFixed(4));
    const pZoomPort = Math.min(1, +(720 / totalExportW).toFixed(4));
    const cardCls = (mode === "scroll") ? "lesson-section-block pdf-slide-exact" : "pres-slide-card pdf-slide-exact";

    if (useRightPad && padBlockHtml) {
      return `
        <section class="pdf-page-wrap" style="--pzoom-land:${pZoomLand}; --pzoom-port:${pZoomPort};">
          <div class="pdf-slide-num">Mục ${idx + 1} / ${SLIDES.length} — ${esc(s.title)}</div>
          <div style="display:flex; flex-direction:row; gap:12px; align-items:stretch; width:${totalExportW}px; margin:0 auto;">
            <div class="${cardCls}" style="width:${w + 38}px; max-width:none; margin:0;">
              <div class="pdf-annot-stage" style="position:relative; width:${w}px;">
                <div class="pdf-slide-content">${bodyHtml}</div>
                ${vocabHtml}
                ${strokeImg ? `<img src="${strokeImg}" style="position:absolute; top:0; left:0; width:${w}px; height:${h}px; pointer-events:none; z-index:15;" />` : ""}
                ${notesHtml}
              </div>
            </div>
            ${padBlockHtml}
          </div>
        </section>
      `;
    }

    return `
      <section class="pdf-page-wrap" style="--pzoom-land:${pZoomLand}; --pzoom-port:${pZoomPort};">
        <div class="pdf-slide-num">Mục ${idx + 1} / ${SLIDES.length} — ${esc(s.title)}</div>
        <div class="${cardCls}" style="width:${totalExportW}px; max-width:none; margin:0 auto;">
          <div class="pdf-annot-stage" style="position:relative; width:${w}px;">
            <div class="pdf-slide-content">${bodyHtml}</div>
            ${vocabHtml}
            ${strokeImg ? `<img src="${strokeImg}" style="position:absolute; top:0; left:0; width:${w}px; height:${h}px; pointer-events:none; z-index:15;" />` : ""}
            ${notesHtml}
          </div>
          ${padBlockHtml ? `<div style="margin-top:10px;">${padBlockHtml}</div>` : ""}
        </div>
      </section>
    `;
  }).join("");

  const pdfDoc = `<!DOCTYPE html>
<html lang="vi" data-theme="${esc((LESSON_DATA && LESSON_DATA.theme) || "vocab")}">
<head>
<meta charset="UTF-8" />
<title>${esc((LESSON_KEY || "Lesson") + "_Class_Notes")}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  ${styleText}
  :root { --slide-scale: ${slideZoom}; }
  body { background: #eef3f9 !important; padding: 14px !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  .pdf-toolbar { position: sticky; top: 0; z-index: 999; background: #fff; border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 10px 14px; margin: 0 auto 16px; max-width: 1240px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .pdf-mode-btn { font-family: inherit; border: 1.5px solid #cbd5e1; background: #f8fafc; color: #334155; border-radius: 8px; padding: 7px 12px; font-size: 13px; font-weight: 700; cursor: pointer; }
  .pdf-mode-btn.active { background: var(--primary); color: #fff; border-color: var(--primary-dark); }
  .pdf-page-wrap { margin: 0 auto 18px; width: fit-content; }
  body.pdf-land .pdf-page-wrap { page-break-after: always; break-inside: avoid; }
  body.pdf-land .pdf-page-wrap:last-child { page-break-after: auto; }
  body.pdf-port .pdf-page-wrap { break-inside: avoid; page-break-inside: avoid; }
  .pdf-slide-num { font-size: 11.5px; font-weight: 800; color: #546e7a; margin-bottom: 5px; text-transform: uppercase; }
  .pdf-slide-exact { box-shadow: 0 4px 16px rgba(13,71,161,0.08) !important; }
  .pdf-pad-box { background-color: #fffdf9; }
  .pdf-pad-box[data-pad-style="dots"] { background-image: radial-gradient(#cbd5e1 1.25px, transparent 1.25px); background-size: 20px 20px; }
  .pdf-pad-box[data-pad-style="lines"] { background-image: repeating-linear-gradient(to bottom, transparent, transparent 27px, #dbeafe 27px, #dbeafe 28px); }
  .pdf-slide-exact .reveal-btn-sm, .pdf-slide-exact .split-resizer, .pdf-slide-exact .resize-hint, .pdf-slide-exact .svf-del, .pdf-slide-exact .svf-spk, .pdf-slide-exact .svf-exp-btns, .pdf-slide-exact .hw-audio-inline, .pdf-slide-exact audio, .pdf-slide-exact .pa-block-foot { display: none !important; }
  .pdf-slide-exact .vocab-img-col, .pdf-slide-exact .vocab-wb-col, .pdf-slide-exact .split-left, .pdf-slide-exact .split-right { max-height: none !important; overflow: visible !important; }
  @media print {
    body { background: #fff !important; padding: 0 !important; }
    .pdf-toolbar { display: none !important; }
    body.pdf-land .pdf-page-wrap { margin: 0 auto !important; zoom: var(--pzoom-land); }
    body.pdf-port .pdf-page-wrap { margin: 0 auto 12px !important; zoom: var(--pzoom-port); }
    .pdf-slide-exact { box-shadow: none !important; }
  }
</style>
<style id="pdfPageRule">@page { size: ${isPortraitInit ? "A4 portrait" : "A4 landscape"}; margin: 8mm; }</style>
</head>
<body class="${isPortraitInit ? "pdf-port" : "pdf-land"}">
  <div class="pdf-toolbar">
    <button class="btn-submit" type="button" onclick="window.print()">🖨️ In / Lưu PDF bài giảng</button>
    <button class="pdf-mode-btn ${isPortraitInit ? "active" : ""}" id="btnPdfPort" type="button" onclick="setPdfMode('port')">📄 A4 dọc (liên tục)</button>
    <button class="pdf-mode-btn ${!isPortraitInit ? "active" : ""}" id="btnPdfLand" type="button" onclick="setPdfMode('land')">🖥️ A4 ngang (1 mục/trang)</button>
    <span style="font-size:12.6px; color:#475569;">Bật <b>Background graphics</b> rồi chọn <b>Save as PDF</b> để giữ nguyên màu highlight, nền giấy chấm &amp; nét vẽ.</span>
  </div>
  ${slidesHtml}
  <script>
    function setPdfMode(m) {
      document.body.className = (m === 'port') ? 'pdf-port' : 'pdf-land';
      document.getElementById('btnPdfPort').classList.toggle('active', m === 'port');
      document.getElementById('btnPdfLand').classList.toggle('active', m === 'land');
      document.getElementById('pdfPageRule').textContent = '@page { size: ' + (m === 'port' ? 'A4 portrait' : 'A4 landscape') + '; margin: 8mm; }';
    }
  ${"</" + "script>"}
</body>
</html>`;

  const w = window.open("", "_blank");
  if (w && w.document) {
    w.document.open(); w.document.write(pdfDoc); w.document.close(); w.focus();
    setTimeout(() => { try { w.print(); } catch (_) {} }, 380);
  } else {
    const blob = new Blob([pdfDoc], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${LESSON_KEY}_Class_Notes.html`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
}


/* ============================================================================
   PART B: COMPLETE GENERIC HOMEWORK ENGINE (V2.1)
   Supports: select, text, listening_gap, table_completion, matching (+options),
             writing, short_answer, cloze (paragraph/multi-blank/mcq),
             inline_choice, mcq (single & multi-select), choice_matrix (TFNG/Speaker),
             diagram_map (Listening Map + Reading Diagram + Body Label),
             flowchart, ordering, classify
   ============================================================================ */
const activeSlotMap = {};
let isTeacherPreview = false;
let pendingModalAction = null;
let verifiedStudent = null;
let isSubmittedLocked = false;
let teacherUnlocked = false, teacherPinValue = "", cachedTeacherRecords = [], cachedTeacherAudios = [];
const teacherAudioBlobCache = {};

/* ============================================================================
   IELTS SMART GRADING ENGINE (V2.2)
   Handles: Contractions, UK/US spelling, Hyphens, Phone Numbers, Postcodes,
            Dates (UK & Month-Day), Times (12h/24h/am/pm), Currency, Units & %
   ============================================================================ */
const CONTRACTION_PAIRS = [
  [/\bwon't\b/g, "will not"], [/\bcan't\b/g, "cannot"], [/\bcan not\b/g, "cannot"],
  [/\bdon't\b/g, "do not"], [/\bdoesn't\b/g, "does not"], [/\bdidn't\b/g, "did not"],
  [/\bshouldn't\b/g, "should not"], [/\bmustn't\b/g, "must not"], [/\bcouldn't\b/g, "could not"],
  [/\bwouldn't\b/g, "would not"], [/\bisn't\b/g, "is not"], [/\baren't\b/g, "are not"],
  [/\bwasn't\b/g, "was not"], [/\bweren't\b/g, "were not"], [/\bhaven't\b/g, "have not"],
  [/\bhasn't\b/g, "has not"], [/\bhadn't\b/g, "had not"],
  [/\bi'll\b/g, "i will"], [/\byou'll\b/g, "you will"], [/\bhe'll\b/g, "he will"],
  [/\bshe'll\b/g, "she will"], [/\bwe'll\b/g, "we will"], [/\bthey'll\b/g, "they will"], [/\bit'll\b/g, "it will"],
  [/\bi'd\b/g, "i would"], [/\byou'd\b/g, "you would"], [/\bhe'd\b/g, "he would"],
  [/\bshe'd\b/g, "she would"], [/\bwe'd\b/g, "we would"], [/\bthey'd\b/g, "they would"],
  [/\bi'm\b/g, "i am"], [/\byou're\b/g, "you are"], [/\bwe're\b/g, "we are"], [/\bthey're\b/g, "they are"],
  [/\bhe's\b/g, "he is"], [/\bshe's\b/g, "she is"], [/\bit's\b/g, "it is"]
];

const UK_US_MAP = {
  colour: "color", colours: "colors", colourful: "colorful",
  centre: "center", centres: "centers", theatre: "theater", theatres: "theaters",
  metre: "meter", metres: "meters", kilometre: "kilometer", kilometres: "kilometers",
  centimetre: "centimeter", centimetres: "centimeters", litre: "liter", litres: "liters",
  harbour: "harbor", harbours: "harbors", neighbour: "neighbor", neighbours: "neighbors",
  neighbourhood: "neighborhood", favourite: "favorite", favourites: "favorites",
  flavour: "flavor", flavours: "flavors", behaviour: "behavior", humour: "humor",
  labour: "labor", savoury: "savory",
  programme: "program", programmes: "programs", catalogue: "catalog", catalogues: "catalogs",
  traveller: "traveler", travellers: "travelers", travelling: "traveling", travelled: "traveled",
  snorkelling: "snorkeling", cancelling: "canceling", cancelled: "canceled",
  labelled: "labeled", labelling: "labeling", modelling: "modeling", modelled: "modeled",
  counsellor: "counselor", counsellors: "counselors", jewellery: "jewelry",
  organise: "organize", organised: "organized", organising: "organizing", organisation: "organization",
  recognise: "recognize", recognised: "recognized", realise: "realize", realised: "realized",
  apologise: "apologize", specialise: "specialize", specialised: "specialized",
  sterilise: "sterilize", sterilised: "sterilized", hospitalised: "hospitalized",
  analyse: "analyze", analysed: "analyzed",
  practise: "practice", defence: "defense", licence: "license", offence: "offense",
  drier: "dryer", grey: "gray", cheque: "check", tyre: "tire", tyres: "tires",
  aeroplane: "airplane", aeroplanes: "airplanes", yoghurt: "yogurt", cosy: "cozy",
  fulfil: "fulfill", enrol: "enroll", enrolment: "enrollment",
  kilogramme: "kilogram", kilogrammes: "kilograms", gramme: "gram", grammes: "grams"
};

const IELTS_MONTHS = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4,
  may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, october: 10, oct: 10,
  november: 11, nov: 11, december: 12, dec: 12
};

function normAns(s) {
  let t = norm(s).replace(/[?!,]+$/g, "").trim();
  CONTRACTION_PAIRS.forEach(([re, rep]) => { t = t.replace(re, rep); });
  // Normalize hyphen inside words (not leading minus sign like -30)
  t = t.replace(/([a-z0-9])-([a-z])/g, "$1 $2");
  // Normalize UK -> US spelling word-by-word
  t = t.replace(/\b[a-z]+\b/g, w => UK_US_MAP[w] || w);
  // Strip commas inside numbers (e.g. 2,000 -> 2000)
  t = t.replace(/(\d),(\d{3})\b/g, "$1$2").replace(/(\d),(\d{3})\b/g, "$1$2");
  // Normalize space between number and common units/symbols
  t = t.replace(/([£$€])\s+(\d)/g, "$1$2")
       .replace(/(\d)\s*%/g, "$1%")
       .replace(/(\d)\s*(?:per\s*cent|percent)\b/g, "$1%")
       .replace(/(\d)\s*°\s*c\b/g, "$1°c")
       .replace(/(\d)\s*(?:degrees?\s*(?:celsius|c))\b/g, "$1°c")
       .replace(/(\d)\s*(?:kilometers?|kms?)\b/g, "$1 km")
       .replace(/(\d)\s*(?:meters?|m)\b/g, "$1 m")
       .replace(/(\d)\s*(?:kilograms?|kilos?|kgs?)\b/g, "$1 kg")
       .replace(/(\d)\s*(?:grams?|g)\b/g, "$1 g");
  return t.replace(/\s+/g, " ").trim();
}

function isPhoneKey(s) {
  const clean = String(s || "").trim();
  if (!clean) return false;
  if (!/^[\d\s\-\(\)\+\.]+$/.test(clean)) return false;
  const digits = clean.replace(/\D/g, "");
  return digits.length >= 5 && !/^\d{1,2}[\/\.\-]\d{1,2}([\/\.\-]\d{2,4})?$/.test(clean);
}

function isCodeOrPostcodeKey(s) {
  const clean = String(s || "").trim();
  if (!clean || clean.length > 16) return false;
  if (!/[a-zA-Z]/.test(clean) || !/\d/.test(clean)) return false;
  if (/[£$€%°:,]/.test(clean)) return false;
  if (!/^[a-zA-Z0-9\s\-]+$/.test(clean)) return false;
  const tokens = clean.split(/[\s\-]+/).filter(Boolean);
  if (tokens.some(tk => /^[a-zA-Z]{4,}$/.test(tk))) return false;
  if (/^\d+(?:st|nd|rd|th|am|pm|km|kg|cm|mm|ml|p|m|g|c)$/i.test(clean.replace(/\s+/g, ""))) return false;
  return true;
}

function parseIeltsDate(raw, allowNumericUk) {
  let s = String(raw || "").trim().toLowerCase()
    .replace(/[’']/g, "'").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  // Remove leading "the " and " of "
  let cleaned = s.replace(/^the\s+/, "").replace(/\bof\b/g, " ").replace(/\s+/g, " ").trim();

  // Pattern A: Day Month [Year] (e.g. 25 September, 25th Sept 2026)
  let m = cleaned.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\.?(?:\s+(\d{4}))?$/);
  if (m && IELTS_MONTHS[m[2]]) {
    const d = Number(m[1]), mo = IELTS_MONTHS[m[2]], y = m[3] ? Number(m[3]) : null;
    if (d >= 1 && d <= 31) return { d, m: mo, y };
  }
  // Pattern B: Month Day [Year] (e.g. September 25, Sept 25th 2026, March the 1st 1961)
  m = cleaned.match(/^([a-z]+)\.?\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{4}))?$/);
  if (m && IELTS_MONTHS[m[1]]) {
    const mo = IELTS_MONTHS[m[1]], d = Number(m[2]), y = m[3] ? Number(m[3]) : null;
    if (d >= 1 && d <= 31) return { d, m: mo, y };
  }
  // Pattern C: Numeric UK dd/mm[/yyyy] or dd.mm[.yyyy] or dd-mm[-yyyy]
  if (allowNumericUk) {
    m = s.match(/^(\d{1,2})[\/\.\-](\d{1,2})(?:[\/\.\-](\d{4}))?$/);
    if (m) {
      const d = Number(m[1]), mo = Number(m[2]), y = m[3] ? Number(m[3]) : null;
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) return { d, m: mo, y };
    }
  }
  return null;
}

function parseIeltsTime(raw, allowBareHour) {
  let s = String(raw || "").trim().toLowerCase()
    .replace(/a\.m\.?/g, "am").replace(/p\.m\.?/g, "pm")
    .replace(/\s+/g, " ").trim();
  if (!s) return null;
  let m = s.match(/^(\d{1,2})(?:[:\.](\d{2}))?\s*(am|pm)$/);
  if (m) {
    let h = Number(m[1]), min = m[2] ? Number(m[2]) : 0, per = m[3];
    if (h < 1 || h > 12 || min > 59) return null;
    let h24 = (h % 12) + (per === "pm" ? 12 : 0);
    return { h24, min, hasPeriod: true };
  }
  m = s.match(/^(\d{1,2})[:\.](\d{2})$/);
  if (m) {
    let h = Number(m[1]), min = Number(m[2]);
    if (h > 23 || min > 59) return null;
    return { h24: h, min, hasPeriod: h >= 13 || h === 0 };
  }
  if (allowBareHour) {
    m = s.match(/^(\d{1,2})$/);
    if (m) {
      let h = Number(m[1]);
      if (h >= 0 && h <= 23) return { h24: h, min: 0, hasPeriod: false };
    }
  }
  return null;
}

function parseIeltsMoney(raw) {
  let s = String(raw || "").trim().toLowerCase()
    .replace(/(\d),(\d{3})\b/g, "$1$2").replace(/\s+/g, " ").trim();
  if (!s) return null;
  // £18.50, $350, €5.50
  let m = s.match(/^([£$€])\s*(\d+(?:\.\d{1,2})?)$/);
  if (m) {
    const cur = m[1] === "£" ? "GBP" : (m[1] === "$" ? "USD" : "EUR");
    return { cur, val: +Number(m[2]).toFixed(2) };
  }
  // 18 pounds 50 / 18 pounds 50p / 1 pound 20 / 5 euros 50
  m = s.match(/^(\d+)\s*(pounds?|gbp|dollars?|usd|euros?|eur)\s*(\d{1,2})\s*(?:p|pence|cents?)?$/);
  if (m) {
    const cur = /^p|gbp/.test(m[2]) ? "GBP" : (/^d|usd/.test(m[2]) ? "USD" : "EUR");
    const sub = Number(m[3]);
    return { cur, val: +(Number(m[1]) + (m[3].length === 1 ? sub / 10 : sub / 100)).toFixed(2) };
  }
  // 25 pounds / 350 dollars / 5.50 euros
  m = s.match(/^(\d+(?:\.\d{1,2})?)\s*(pounds?|gbp|dollars?|usd|euros?|eur)$/);
  if (m) {
    const cur = /^p|gbp/.test(m[2]) ? "GBP" : (/^d|usd/.test(m[2]) ? "USD" : "EUR");
    return { cur, val: +Number(m[1]).toFixed(2) };
  }
  // 50p / 50 pence
  m = s.match(/^(\d+)\s*(?:p|pence)$/);
  if (m) return { cur: "GBP", val: +(Number(m[1]) / 100).toFixed(2) };
  return null;
}

function matchSingleKey(userVal, key) {
  const uRaw = String(userVal || "").trim();
  const kRaw = String(key || "").trim();
  if (!uRaw || !kRaw) return false;

  // 1. Direct & Normalized text match (contractions, UK/US spelling, hyphens, units, commas)
  if (norm(uRaw) === norm(kRaw)) return true;
  const uNorm = normAns(uRaw), kNorm = normAns(kRaw);
  if (uNorm && uNorm === kNorm) return true;

  // 2. Numeric trailing .00 match (e.g. 12.00 == 12)
  if (/^-?\d+(?:\.\d+)?$/.test(uNorm) && /^-?\d+(?:\.\d+)?$/.test(kNorm)) {
    if (Number(uNorm) === Number(kNorm)) return true;
  }

  // 3. Phone number match (ignore spaces, hyphens, parens, dots)
  if (isPhoneKey(kRaw)) {
    const kd = kRaw.replace(/[\s\-\(\)\.]/g, "");
    const ud = uRaw.replace(/[\s\-\(\)\.]/g, "");
    if (ud && ud === kd) return true;
  }

  // 4. Postcode / Reference code match (ignore spaces & hyphens, case-insensitive)
  if (isCodeOrPostcodeKey(kRaw)) {
    const kc = kRaw.replace(/[\s\-]/g, "").toLowerCase();
    const uc = uRaw.replace(/[\s\-]/g, "").toLowerCase();
    if (uc && uc === kc) return true;
  }

  // 5. Currency match (£2.00 == £2 == 2 pounds; 50p == 50 pence == £0.50; £18.50 == 18 pounds 50)
  const km = parseIeltsMoney(kRaw);
  if (km) {
    const um = parseIeltsMoney(uRaw);
    if (um && um.cur === km.cur && Math.abs(um.val - km.val) < 0.001) return true;
  }

  // 6. Date match (25 September == 25th September == September 25 == 25 Sep == 25/09)
  const kd = parseIeltsDate(kRaw, false);
  if (kd) {
    const ud = parseIeltsDate(uRaw, true);
    if (ud && ud.d === kd.d && ud.m === kd.m && (kd.y === null ? ud.y === null : ud.y === kd.y)) return true;
  }

  // 7. Time match (4:00 p.m. == 4pm == 4 pm == 16:00; 4:00 == 4.00 == 4)
  const kt = parseIeltsTime(kRaw, false);
  if (kt) {
    const ut = parseIeltsTime(uRaw, !kt.hasPeriod && kt.min === 0);
    if (ut && ut.min === kt.min) {
      if (kt.hasPeriod && ut.hasPeriod && ut.h24 === kt.h24) return true;
      if (!kt.hasPeriod && !ut.hasPeriod && ut.h24 === kt.h24) return true;
    }
  }

  return false;
}

function matchAnswerKey(userVal, ansSpec) {
  const keys = Array.isArray(ansSpec) ? ansSpec : [ansSpec];
  return keys.some(k => matchSingleKey(userVal, k));
}

/* Image Lightbox for Diagrams, Maps, Posters, Signs */
function ensureImgLightbox() {
  let lb = document.getElementById("imgLightboxBg");
  if (!lb) {
    lb = document.createElement("div");
    lb.id = "imgLightboxBg";
    lb.className = "img-lightbox-bg";
    lb.onclick = (e) => { if (e.target === lb) closeImgLightbox(); };
    lb.innerHTML = `<div class="img-lightbox-inner" id="imgLightboxInner"></div>`;
    document.body.appendChild(lb);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && lb.classList.contains("open")) closeImgLightbox();
    });
  }
  return lb;
}
function openImgLightboxFromEl(el) {
  const lb = ensureImgLightbox();
  const inner = document.getElementById("imgLightboxInner");
  inner.innerHTML = `
    <div class="img-lightbox-top">
      <span class="img-lightbox-title">🔍 Xem ảnh phóng to (bấm ra ngoài hoặc nhấn Esc để đóng)</span>
      <button class="img-lightbox-close" type="button" onclick="closeImgLightbox()" title="Đóng">×</button>
    </div>
    <div class="img-lightbox-body" id="imgLightboxBody"></div>
  `;
  const body = document.getElementById("imgLightboxBody");
  const svgSrc = (el.tagName && el.tagName.toLowerCase() === "svg") ? el : (el.querySelector ? el.querySelector("svg") : null);
  const imgSrc = (el.tagName && el.tagName.toLowerCase() === "img") ? el : (el.querySelector ? el.querySelector("img") : null);

  if (svgSrc) {
    const clone = svgSrc.cloneNode(true);
    clone.removeAttribute("onclick");
    clone.style.cursor = "default";
    let ar = 1.5;
    const vb = clone.getAttribute("viewBox");
    if (vb) {
      const nums = vb.trim().split(/[\s,]+/).map(Number);
      if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) ar = nums[2] / nums[3];
    } else {
      const r = svgSrc.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) ar = r.width / r.height;
    }
    const maxW = Math.min(window.innerWidth * 0.84, 1020);
    const maxH = Math.min(window.innerHeight * 0.78, 720);
    let w = maxW, h = w / ar;
    if (h > maxH) { h = maxH; w = h * ar; }
    clone.setAttribute("width", String(Math.round(w)));
    clone.setAttribute("height", String(Math.round(h)));
    clone.style.width = Math.round(w) + "px";
    clone.style.height = Math.round(h) + "px";
    body.appendChild(clone);
  } else if (imgSrc) {
    const clone = document.createElement("img");
    clone.src = imgSrc.currentSrc || imgSrc.src;
    clone.alt = imgSrc.alt || "";
    body.appendChild(clone);
  } else {
    const clone = el.cloneNode(true);
    clone.removeAttribute("onclick");
    body.appendChild(clone);
  }
  lb.classList.add("open");
}
function closeImgLightbox() {
  const lb = document.getElementById("imgLightboxBg");
  if (lb) lb.classList.remove("open");
}

function renderDiagramImageBox(obj) {
  let visual = "";
  if (obj.imageUrl) {
    visual = `<img src="${esc(obj.imageUrl)}" alt="${esc(obj.title || "Diagram")}" onclick="openImgLightboxFromEl(this)" />`;
  } else if (obj.imageSvg) {
    const svgRaw = SVGS[obj.imageSvg] || obj.imageSvg;
    visual = `<div onclick="openImgLightboxFromEl(this)" style="cursor:zoom-in;">${svgRaw}</div>`;
  }
  if (!visual) return "";
  return `<div class="diagram-frame">${visual}<div class="diagram-cap">🔍 ${esc(obj.imageCaption || "Bấm vào hình để phóng to xem chi tiết")}</div></div>`;
}

/* Part A Inline Choice Slide handlers */
function clickInlineSlideOpt(btn) {
  const grp = btn.closest(".ic-group");
  if (!grp) return;
  grp.querySelectorAll(".ic-opt").forEach(b => b.classList.remove("ok", "err", "picked"));
  if (btn.dataset.ok === "1") btn.classList.add("ok");
  else {
    btn.classList.add("err");
    const right = grp.querySelector('.ic-opt[data-ok="1"]');
    if (right) right.classList.add("key-hint");
  }
}
function revealAllInlineSlide(scopeId, show) {
  const sc = document.getElementById(scopeId);
  if (!sc) return;
  sc.querySelectorAll(".ic-opt").forEach(b => {
    b.classList.remove("ok", "err", "picked", "key-hint");
    if (show && b.dataset.ok === "1") b.classList.add("ok");
  });
}

/* Interactive HW Pickers (Inline Choice, MCQ, Multi-MCQ, Choice Matrix) */
function pickHwInlineOpt(secId, idx, val) {
  if (isSubmittedLocked && !isTeacherPreview) return;
  const inp = document.getElementById(`inp-${secId}-${idx}`);
  if (!inp) return;
  inp.value = val;
  const grp = document.getElementById(`icgrp-${secId}-${idx}`);
  if (grp) {
    grp.querySelectorAll(".ic-opt").forEach(b => b.classList.toggle("picked", b.dataset.val === val));
  }
  if (!isTeacherPreview) saveLocalProgress();
}

function pickHwMcqOpt(secId, idx, letter, pickCount) {
  if (isSubmittedLocked && !isTeacherPreview) return;
  const inp = document.getElementById(`inp-${secId}-${idx}`);
  const box = document.getElementById(`mcqbox-${secId}-${idx}`);
  if (!inp || !box) return;
  const maxPick = Math.max(1, Number(pickCount || 1));
  if (maxPick === 1) {
    inp.value = letter;
  } else {
    let cur = inp.value ? inp.value.split(",").filter(Boolean) : [];
    if (cur.includes(letter)) cur = cur.filter(x => x !== letter);
    else {
      if (cur.length >= maxPick) cur.shift();
      cur.push(letter);
    }
    cur.sort();
    inp.value = cur.join(",");
  }
  const pickedSet = new Set(inp.value ? inp.value.split(",").filter(Boolean) : []);
  box.querySelectorAll(".mcq-opt-btn").forEach(b => b.classList.toggle("picked", pickedSet.has(b.dataset.letter)));
  if (!isTeacherPreview) saveLocalProgress();
}

function pickHwMatrixOpt(secId, idx, val) {
  if (isSubmittedLocked && !isTeacherPreview) return;
  const inp = document.getElementById(`inp-${secId}-${idx}`);
  const row = document.getElementById(`q-${secId}-${idx}`);
  if (!inp || !row) return;
  inp.value = val;
  row.querySelectorAll(".mx-pill").forEach(b => b.classList.toggle("picked", b.dataset.val === val));
  if (!isTeacherPreview) saveLocalProgress();
}

function syncAllInteractiveUiFromInputs() {
  HW_SECTIONS.forEach(sec => {
    const items = sec.items || [];
    if (sec.type === "inline_choice" || sec.type === "cloze") {
      items.forEach((_, i) => {
        const inp = document.getElementById(`inp-${sec.id}-${i}`);
        const grp = document.getElementById(`icgrp-${sec.id}-${i}`);
        if (inp && grp) grp.querySelectorAll(".ic-opt").forEach(b => b.classList.toggle("picked", b.dataset.val === inp.value));
      });
    } else if (sec.type === "mcq") {
      items.forEach((_, i) => {
        const inp = document.getElementById(`inp-${sec.id}-${i}`);
        const box = document.getElementById(`mcqbox-${sec.id}-${i}`);
        if (inp && box) {
          const picked = new Set(inp.value ? inp.value.split(",").filter(Boolean) : []);
          box.querySelectorAll(".mcq-opt-btn").forEach(b => b.classList.toggle("picked", picked.has(b.dataset.letter)));
        }
      });
    } else if (sec.type === "choice_matrix") {
      items.forEach((_, i) => {
        const inp = document.getElementById(`inp-${sec.id}-${i}`);
        const row = document.getElementById(`q-${sec.id}-${i}`);
        if (inp && row) row.querySelectorAll(".mx-pill").forEach(b => b.classList.toggle("picked", b.dataset.val === inp.value));
      });
  }
  });
}

function getTableSlots(sec) {
  const arr = [];
  (sec.rows || []).forEach(r => {
    if (r.acc && typeof r.acc === "object") arr.push(r.acc);
    if (r.act && typeof r.act === "object") arr.push(r.act);
    if (r.price && typeof r.price === "object") arr.push(r.price);
    if (Array.isArray(r.cells)) {
      r.cells.forEach(c => { if (c && typeof c === "object" && c.num) arr.push(c); });
    }
  });
  return arr.sort((a, b) => a.num - b.num);
}

function getSectionSlotCount(sec) {
  if (sec.type === "table_completion") return getTableSlots(sec).length;
  return (sec.items || []).length;
}

function renderSectionGlossaryHtml(sec) {
  const parts = [];
  if (sec.glossary && sec.glossary.length) {
    parts.push(`<div><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(sec.glossary)}</div>`);
  }
  if (sec.glossaryText && sec.glossaryText.length) {
    parts.push(`<div><strong class="gl-tag">GLOSSARY (Trong bài đọc):</strong> ${renderGlossaryHtml(sec.glossaryText)}</div>`);
  }
  if (sec.glossaryQ && sec.glossaryQ.length) {
    parts.push(`<div style="margin-top:3px;"><strong class="gl-tag">Trong câu hỏi:</strong> ${renderGlossaryHtml(sec.glossaryQ)}</div>`);
  }
  if (sec.glossaryNoteHtml) {
    parts.push(`<div style="margin-top:3px; font-style:italic;">${sec.glossaryNoteHtml}</div>`);
  }
  return parts.length ? `<div class="glossary-strip" style="margin-top:10px;">${parts.join("")}</div>` : "";
}

function fillHwWord(secKey, word, totalLen) {
  if (isSubmittedLocked && !isTeacherPreview) return;
  let idx = activeSlotMap[secKey];
  if (idx === null || idx === undefined) {
    idx = Array.from({ length: totalLen }, (_, i) => i).find(i => {
      const el = document.getElementById(`inp-${secKey}-${i}`);
      return el && !el.value;
    });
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

function renderAllHomeworkSections() {
  const nav = document.getElementById("hwSecNav");
  const wrap = document.getElementById("hwCardsContainer");
  nav.innerHTML = HW_SECTIONS.map(sec =>
    `<a class="sec-pill ${sec.optional ? "opt-p" : ""}" href="#card-${esc(sec.id)}">${esc(sec.shortLabel || sec.id.toUpperCase())}${sec.optional ? " ★" : ""}</a>`
  ).join("");

  let htmlOut = "";
  let renderedReqBanner = false;
  let renderedOptBanner = false;

  const reqSections = HW_SECTIONS.filter(s => !s.optional);
  const optSections = HW_SECTIONS.filter(s => s.optional);
  const reqTotal = reqSections.reduce((sum, s) => sum + getSectionSlotCount(s), 0);
  const reqLabelRange = reqSections.length > 1
    ? `${reqSections[0].shortLabel || "HW 1"}–${(reqSections[reqSections.length-1].shortLabel || "").replace(/^HW\s*/i, "")}`
    : (reqSections[0] ? reqSections[0].shortLabel : "");
  const optLabelRange = optSections.length > 1
    ? `${optSections[0].shortLabel || ""}–${(optSections[optSections.length-1].shortLabel || "").replace(/^HW\s*/i, "")} ★`
    : (optSections[0] ? `${optSections[0].shortLabel} ★` : "");

  HW_SECTIONS.forEach(sec => {
    if (!sec.optional && !renderedReqBanner) {
      renderedReqBanner = true;
      htmlOut += `<div class="part-banner"><h2>Part B — Homework: Phần bắt buộc</h2><p>Gồm <b>${esc(reqLabelRange || (reqSections.length + " bài"))}</b> (${reqTotal} câu tính điểm quy đổi thang 10).</p></div>`;
    }
    if (sec.optional && !renderedOptBanner) {
      renderedOptBanner = true;
      htmlOut += `<div class="part-banner opt-banner"><h2>Phần tự chọn (Optional — Bonus)</h2><p>Gồm <b>${esc(optLabelRange || (optSections.length + " bài ★"))}</b> (điểm đúng tự chọn được cộng thêm, tổng tối đa 10/10).</p></div>`;
    }

    const cardCls = sec.optional ? "ex-card opt-card" : "ex-card req-card";
    const hasSplit = Boolean(sec.passageHtml || sec.type === "matching" || sec.type === "diagram_map");
    const badgeHtml = sec.optional ? `<span class="tag-opt">Tự chọn</span>` : `<span class="tag-req">Bắt buộc</span>`;
    const headRight = hasSplit
      ? `<div style="display:flex; gap:8px; align-items:center;"><span class="resize-hint">Kéo thanh dọc giữa để chỉnh rộng/hẹp</span>${badgeHtml}</div>`
      : badgeHtml;

    const audioHtml = sec.audio ? `
      <div class="hw-audio-inline sticky-audio">
        <div style="font-size:12.5px; font-weight:800; color:#6a1b9a;">🔊 Audio: ${esc(sec.title)}</div>
        ${renderAudioTag(sec.audio)}
      </div>
    ` : "";

    const glossHtml = renderSectionGlossaryHtml(sec);
    const wrapSplitIfPassage = (rightHtml, defaultPct = 50) => {
      if (!sec.passageHtml) return rightHtml + glossHtml;
      const pct = sec.leftPct || defaultPct;
      return `<div class="split-reading hw-split" style="--left-pct:${pct}%;">
        <div class="split-left"><div class="passage-box" ${sec.optional ? 'style="border-left-color:var(--amber-accent);"' : ""}>${sec.passageHtml}</div></div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})" title="Kéo trái/phải để chỉnh kích thước • Nhấp đúp để đặt lại"></div>
        <div class="split-right">${rightHtml}${glossHtml}</div>
      </div>`;
    };

    const wordsBarHtml = (sec.words && sec.words.length)
      ? `<div class="word-bank-bar"><strong style="color:var(--primary-dark);">Word Box:</strong>${sec.words.map(w => `<button class="wb-pill" type="button" onclick="fillHwWord('${esc(sec.id)}', '${esc(w).replace(/'/g, "\\'")}', ${getSectionSlotCount(sec)})">${esc(w)}</button>`).join("")}</div>`
      : "";

    let bodyHtml = "";

    if (sec.type === "select") {
      const words = sec.words || [];
      const optsHtml = `<option value="">-- Chọn từ --</option>` + words.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join("");
      bodyHtml = `${wordsBarHtml}<div id="list-${esc(sec.id)}" class="hw-q-unified">${(sec.items || []).map((it, i) => `
        <div class="q-item" id="q-${esc(sec.id)}-${i}">
          <div class="q-line">
            <span class="q-badge">${i+1}</span>
            ${it.bold
              ? `<span>${esc(it.pre || "")}</span> <b style="color:var(--primary-dark);">${esc(it.bold)}</b> <span>${esc(it.post || "")}</span> <span>→</span> <select class="hw-sel" id="inp-${esc(sec.id)}-${i}" onfocus="activeSlotMap['${esc(sec.id)}']=${i}">${optsHtml}</select>`
              : `<span>${esc(it.pre || "")}</span> <select class="hw-sel" id="inp-${esc(sec.id)}-${i}" onfocus="activeSlotMap['${esc(sec.id)}']=${i}">${optsHtml}</select> <span>${esc(it.post || "")}</span>`}
          </div>
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`).join("")}</div>${glossHtml}`;

    } else if (sec.type === "text" || sec.type === "listening_gap") {
      const listHtml = `${wordsBarHtml}<div id="list-${esc(sec.id)}" class="${sec.passageHtml ? "" : "hw-q-unified"}">${(sec.items || []).map((it, i) => `
        <div class="q-item" id="q-${esc(sec.id)}-${i}">
          <div class="q-line">
            <span class="q-badge">${i+1}</span>
            <span>${esc(it.pre || "")}</span>
            <input class="ans-inp ${sec.compactInput ? "sm" : "md"}" id="inp-${esc(sec.id)}-${i}" type="text" placeholder="" spellcheck="false" onfocus="activeSlotMap['${esc(sec.id)}']=${i}" />
            <span>${esc(it.post || "")}</span>
          </div>
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`).join("")}</div>`;
      bodyHtml = wrapSplitIfPassage(listHtml, 50);

    } else if (sec.type === "short_answer") {
      const listHtml = `${wordsBarHtml}<div id="list-${esc(sec.id)}">${(sec.items || []).map((it, i) => {
        const imgTag = it.imgUrl
          ? `<img class="sa-img-thumb" src="${esc(it.imgUrl)}" alt="" onclick="openImgLightboxFromEl(this)" />`
          : (it.img && SVGS[it.img] ? `<div class="sa-img-thumb" onclick="openImgLightboxFromEl(this)">${SVGS[it.img]}</div>` : "");
        return `<div class="q-item sa-item" id="q-${esc(sec.id)}-${i}">
          <div class="sa-q-row">
            <span class="q-badge">${i+1}</span>
            ${imgTag}
            <div style="flex:1;">${esc(it.q || it.prompt || "")} ${it.hint ? `<span style="color:var(--primary); font-weight:700;">${esc(it.hint)}</span>` : ""}</div>
          </div>
          <div class="sa-inp-row">
            <input class="ans-inp sa-inp" id="inp-${esc(sec.id)}-${i}" type="text" placeholder="" spellcheck="false" onfocus="activeSlotMap['${esc(sec.id)}']=${i}" />
          </div>
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`;
      }).join("")}</div>`;
      bodyHtml = wrapSplitIfPassage(listHtml, 52);

    } else if (sec.type === "cloze") {
      const items = sec.items || [];
      const numToIdx = {};
      items.forEach((it, idx) => { numToIdx[it.num || (idx + 1)] = idx; });
      const placedExp = new Set();
      const blocksHtml = (sec.blocks || []).map(b => {
        const blockIdxs = [];
        const htmlLine = String(b || "").replace(/\{\{(\d+)\}\}/g, (_, nStr) => {
          const idx = numToIdx[Number(nStr)];
          if (idx === undefined) return `(${nStr})`;
          blockIdxs.push(idx);
          const it = items[idx];
          const lblNum = it.label || nStr;
          if (it.opts && it.opts.length) {
            if (it.opts.length <= 3) {
              return `<span class="cloze-num-tag">${esc(lblNum)}</span><input type="hidden" id="inp-${esc(sec.id)}-${idx}" value="" /><span class="ic-group" id="icgrp-${esc(sec.id)}-${idx}">${it.opts.map(o => `<button class="ic-opt" type="button" data-val="${esc(o)}" onclick="pickHwInlineOpt('${esc(sec.id)}', ${idx}, this.dataset.val)">${esc(o)}</button>`).join("")}</span>`;
            }
            const oHtml = `<option value="">-- (${lblNum}) --</option>` + it.opts.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join("");
            return `<span class="cloze-num-tag">${esc(lblNum)}</span><select class="hw-sel cloze-sel" id="inp-${esc(sec.id)}-${idx}" onfocus="activeSlotMap['${esc(sec.id)}']=${idx}">${oHtml}</select>`;
          }
          return `<span class="cloze-num-tag">${esc(lblNum)}</span><input class="ans-inp cloze-inp" id="inp-${esc(sec.id)}-${idx}" type="text" placeholder="" spellcheck="false" onfocus="activeSlotMap['${esc(sec.id)}']=${idx}" />`;
        });
        const isBlockTag = /^\s*<(table|div|ul|ol|h[1-6])/i.test(htmlLine);
        if (!isBlockTag && blockIdxs.length) {
          blockIdxs.forEach(i => placedExp.add(i));
          const inlineFb = blockIdxs.map(i => `<div class="exp-box" id="exp-${esc(sec.id)}-${i}" style="margin:4px 0 8px 18px;"></div>`).join("");
          return `<div class="cloze-line-wrap" id="q-${esc(sec.id)}-${blockIdxs[0]}"><p class="cloze-block" style="margin-bottom:2px;">${htmlLine}</p>${inlineFb}</div>`;
        }
        return isBlockTag ? htmlLine : `<p class="cloze-block">${htmlLine}</p>`;
      }).join("");
      const remainingExp = items.map((_, i) => i).filter(i => !placedExp.has(i));
      const fbHtml = remainingExp.length ? `<div class="cloze-fb-list">${remainingExp.map(i => `<div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>`).join("")}</div>` : "";
      bodyHtml = wrapSplitIfPassage(`${wordsBarHtml}<div class="cloze-body">${blocksHtml}</div>${fbHtml}`, 50);

    } else if (sec.type === "inline_choice") {
      const items = sec.items || [];
      const renderIcGrp = (it, i) => `
        <input type="hidden" id="inp-${esc(sec.id)}-${i}" value="" />
        <span class="ic-group" id="icgrp-${esc(sec.id)}-${i}">
          ${(it.opts || []).map(o => `<button class="ic-opt" type="button" data-val="${esc(o)}" onclick="pickHwInlineOpt('${esc(sec.id)}', ${i}, this.dataset.val)">${esc(o)}</button>`).join("")}
        </span>`;
      if (sec.blocks && sec.blocks.length) {
        const blocksHtml = sec.blocks.map(b => {
          const line = esc(b).replace(/\{\{(\d+)\}\}/g, (_, nStr) => {
            const idx = Number(nStr) - 1;
            return items[idx] ? `<span class="cloze-num-tag">${nStr}</span>${renderIcGrp(items[idx], idx)}` : "";
          });
          return `<p class="cloze-block">${line}</p>`;
        }).join("");
        const fbHtml = `<div class="cloze-fb-list">${items.map((_, i) => `<div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>`).join("")}</div>`;
        bodyHtml = wrapSplitIfPassage(`<div class="cloze-body">${blocksHtml}</div>${fbHtml}`, 50);
      } else {
        const listHtml = `<div class="hw-q-unified">${items.map((it, i) => `
          <div class="q-item" id="q-${esc(sec.id)}-${i}">
            <div class="q-line">
              <span class="q-badge">${i+1}</span>
              <span>${esc(it.pre || "")}</span>${renderIcGrp(it, i)}<span>${esc(it.post || "")}</span>
            </div>
            <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
          </div>`).join("")}</div>`;
        bodyHtml = wrapSplitIfPassage(listHtml, 50);
      }

    } else if (sec.type === "mcq") {
      const letters = ["A", "B", "C", "D", "E", "F", "G", "H"];
      const listHtml = `<div class="mcq-list">${(sec.items || []).map((it, i) => {
        const pickCnt = Math.max(1, Number(it.pickCount || 1));
        return `<div class="q-item" id="q-${esc(sec.id)}-${i}">
          <input type="hidden" id="inp-${esc(sec.id)}-${i}" value="" />
          <div class="q-line">
            <span class="q-badge">${i+1}</span>
            <span style="font-weight:700;">${esc(it.q || "")}</span>
            ${pickCnt > 1 ? `<span class="wc-pill">Chọn ${pickCnt} đáp án</span>` : ""}
          </div>
          ${it.cardHtml ? `<div class="mcq-card-wrap" style="margin:7px 0 8px 32px;">${it.cardHtml}</div>` : ""}
          <div class="mcq-opts" id="mcqbox-${esc(sec.id)}-${i}">
            ${(it.opts || []).map((optText, oIdx) => {
              const mLet = String(optText).match(/^([A-H])[\.\)\s]+([\s\S]+)$/);
              const letter = mLet ? mLet[1] : letters[oIdx];
              const cleanTxt = mLet ? mLet[2] : optText;
              return `<button class="mcq-opt-btn" type="button" data-letter="${letter}" onclick="pickHwMcqOpt('${esc(sec.id)}', ${i}, '${letter}', ${pickCnt})">
                <span class="mcq-letter">${letter}</span><span>${esc(cleanTxt)}</span>
              </button>`;
            }).join("")}
          </div>
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`;
      }).join("")}</div>`;
      bodyHtml = wrapSplitIfPassage(listHtml, 52);

    } else if (sec.type === "choice_matrix") {
      const choices = sec.choices || ["True", "False", "Not Given"];
      if (sec.style === "matrix") {
        const tblHtml = `<div style="overflow-x:auto;"><table class="matrix-tbl">
          <thead><tr><th>Statement</th>${choices.map(c => `<th class="mx-cell">${esc(c)}</th>`).join("")}</tr></thead>
          <tbody>${(sec.items || []).map((it, i) => `
            <tr id="q-${esc(sec.id)}-${i}">
              <td>
                <input type="hidden" id="inp-${esc(sec.id)}-${i}" value="" />
                <div style="display:flex; gap:7px; align-items:flex-start;">
                  <span class="q-badge">${i+1}</span>
                  <span style="flex:1;">${esc(it.text || "")}</span>
                </div>
                <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
              </td>
              ${choices.map(c => `<td class="mx-cell"><button class="mx-pill" type="button" data-val="${esc(c)}" onclick="pickHwMatrixOpt('${esc(sec.id)}', ${i}, this.dataset.val)">${esc(c)}</button></td>`).join("")}
            </tr>`).join("")}
          </tbody></table></div>`;
        bodyHtml = wrapSplitIfPassage(tblHtml, 52);
      } else {
        const optsHtml = `<option value="">-- Chọn --</option>` + choices.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
        const listHtml = `<div id="list-${esc(sec.id)}" class="hw-q-unified">${(sec.items || []).map((it, i) => `
          <div class="q-item" id="q-${esc(sec.id)}-${i}">
            <div class="q-line">
              <span class="q-badge">${i+1}</span>
              <span style="flex:1; min-width:160px;">${esc(it.text || "")}</span>
              <select class="hw-sel" style="min-width:120px;" id="inp-${esc(sec.id)}-${i}">${optsHtml}</select>
            </div>
            <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
          </div>`).join("")}</div>`;
        bodyHtml = wrapSplitIfPassage(listHtml, 52);
      }

    } else if (sec.type === "diagram_map") {
      const pct = sec.leftPct || 52;
      const imgHtml = renderDiagramImageBox(sec);
      const isLetterSelect = Array.isArray(sec.choices) && sec.choices.length > 0;
      const optsHtml = isLetterSelect
        ? `<option value="">-- Chọn --</option>` + sec.choices.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("")
        : "";
      const qHtml = `${wordsBarHtml}<div id="list-${esc(sec.id)}" class="hw-q-unified">${(sec.items || []).map((it, i) => `
        <div class="q-item" id="q-${esc(sec.id)}-${i}">
          <div class="q-line">
            <span class="q-badge">${esc(it.numLabel || (i + 1))}</span>
            ${it.label ? `<b style="color:var(--primary-dark);">${esc(it.label)}</b>` : ""}
            ${it.pre ? `<span>${esc(it.pre)}</span>` : ""}
            ${isLetterSelect
              ? `<select class="hw-sel" style="min-width:84px; margin-left:auto;" id="inp-${esc(sec.id)}-${i}">${optsHtml}</select>`
              : `<input class="ans-inp md" id="inp-${esc(sec.id)}-${i}" type="text" placeholder="" spellcheck="false" onfocus="activeSlotMap['${esc(sec.id)}']=${i}" />`}
            ${it.post ? `<span>${esc(it.post)}</span>` : ""}
          </div>
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`).join("")}</div>`;
      if (sec.passageHtml) {
        bodyHtml = `<div class="split-reading hw-split" style="--left-pct:${pct}%;">
          <div class="split-left"><div class="passage-box" ${sec.optional ? 'style="border-left-color:var(--amber-accent);"' : ""}>${sec.passageHtml}</div></div>
          <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})"></div>
          <div class="split-right">${imgHtml}${qHtml}${glossHtml}</div>
        </div>`;
      } else {
        bodyHtml = `<div class="split-reading hw-split" style="--left-pct:${pct}%;">
          <div class="split-left">${imgHtml}</div>
          <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})"></div>
          <div class="split-right">${qHtml}${glossHtml}</div>
        </div>`;
      }

    } else if (sec.type === "flowchart") {
      const items = sec.items || [];
      const numToIdx = {};
      items.forEach((it, idx) => { numToIdx[it.num || (idx + 1)] = idx; });
      const repInp = (txt) => esc(txt || "").replace(/\{\{(\d+)\}\}/g, (_, nStr) => {
        const idx = numToIdx[Number(nStr)];
        if (idx === undefined) return `(${nStr})`;
        const it = items[idx];
        return `<span class="cloze-num-tag">${esc(it.label || nStr)}</span><input class="ans-inp cloze-inp" id="inp-${esc(sec.id)}-${idx}" type="text" placeholder="" spellcheck="false" />`;
      });
      const fcHtml = buildFlowchartGridHtml(sec.stages, repInp) + `<div class="cloze-fb-list">${items.map((_, i) => `<div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>`).join("")}</div>`;
      bodyHtml = wrapSplitIfPassage(fcHtml, 48);

    } else if (sec.type === "ordering") {
      const pool = sec.pool || [];
      const hasImgs = pool.some(p => p.imgUrl || (p.img && SVGS[p.img]));
      const poolHtml = hasImgs
        ? `<div class="ord-pool-grid">${pool.map(p => `<div class="ord-pic-card"><div style="font-weight:800;color:var(--primary-dark);margin-bottom:3px;">${esc(p.key)}</div>${p.imgUrl ? `<img src="${esc(p.imgUrl)}" onclick="openImgLightboxFromEl(this)" />` : (p.img && SVGS[p.img] ? `<div onclick="openImgLightboxFromEl(this)">${SVGS[p.img]}</div>` : "")}${p.text ? `<div style="font-size:12.5px;margin-top:4px;">${esc(p.text)}</div>` : ""}</div>`).join("")}</div>`
        : `<div class="match-opt-list" style="margin-bottom:10px;">${pool.map(p => `<div class="match-opt-row"><span class="match-opt-key">${esc(p.key)}.</span><span>${esc(p.text || "")}</span></div>`).join("")}</div>`;
      const opts = `<option value="">--</option>` + pool.map(p => `<option value="${esc(p.key)}">${esc(p.key)}</option>`).join("");
      const exSlot = sec.exampleSlot
        ? `<div class="ord-slot" style="background:#e6f4ea;border-color:#81c784;"><b style="font-size:12px;color:#137333;">${esc(sec.exampleSlot.label)} (Mẫu)</b><div style="font-weight:800;font-size:16px;color:#137333;text-align:center;">${esc(sec.exampleSlot.val)}</div></div>`
        : "";
      const slotsHtml = `<div class="ord-seq-bar">${exSlot}${(sec.items || []).map((it, i) => `
        <div class="ord-slot" id="q-${esc(sec.id)}-${i}">
          <b style="font-size:12px;color:var(--primary-dark);">${esc(it.label || `Bước ${i+1}`)}</b>
          <select class="hw-sel" id="inp-${esc(sec.id)}-${i}">${opts}</select>
        </div>`).join("")}</div>
        <div class="cloze-fb-list">${(sec.items || []).map((_, i) => `<div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>`).join("")}</div>`;
      bodyHtml = poolHtml + slotsHtml + glossHtml;

    } else if (sec.type === "classify") {
      const cats = sec.categories || [];
      const opts = `<option value="">-- Chọn nhóm --</option>` + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
      bodyHtml = `<div class="cls-grid">${(sec.items || []).map((it, i) => `
        <div class="cls-word-row" id="q-${esc(sec.id)}-${i}">
          <div style="min-width:0;">
            <button class="svf-spk" type="button" onclick="speakEnglish('${esc(it.word).replace(/'/g, "\\'")}')">🔊</button>
            <b style="color:var(--primary-dark);">${esc(it.word)}</b>
            ${it.ipa ? `<span style="font-size:12px;color:var(--muted);font-style:italic;margin-left:3px;">${esc(it.ipa)}</span>` : ""}
            <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
          </div>
          <select class="hw-sel" style="min-width:130px;" id="inp-${esc(sec.id)}-${i}">${opts}</select>
        </div>`).join("")}</div>${glossHtml}`;

    } else if (sec.type === "table_completion") {
      const pct = sec.leftPct || 46;
      const inpHtml = (obj) => `<span>${esc(obj.pre || "")}</span> <input class="ans-inp sm" id="inp-${esc(sec.id)}-${obj.num-1}" type="text" placeholder="(${obj.num})" spellcheck="false" /> <span>${esc(obj.post || "")}</span><div class="exp-box" id="exp-${esc(sec.id)}-${obj.num-1}"></div>`;
      const cols = sec.columns || ["Tour Name", "Length", "Accommodation", "Included / Highlight", "Price"];
      const tbodyHtml = (sec.rows || []).map(r => {
        if (Array.isArray(r.cells)) {
          return `<tr>${r.cells.map(c => (c && typeof c === "object" && c.num) ? `<td id="q-${esc(sec.id)}-${c.num-1}">${inpHtml(c)}</td>` : `<td>${esc(c)}</td>`).join("")}</tr>`;
        }
        return `<tr>
          <td><b>${esc(r.tour)}</b></td>
          <td>${esc(r.len)}</td>
          <td id="q-${esc(sec.id)}-${r.acc.num-1}">${inpHtml(r.acc)}</td>
          <td id="q-${esc(sec.id)}-${r.act.num-1}">${inpHtml(r.act)}</td>
          <td id="q-${esc(sec.id)}-${typeof r.price === 'object' ? r.price.num-1 : 'fixed'}">${typeof r.price === 'object' ? inpHtml(r.price) : esc(r.price)}</td>
        </tr>`;
      }).join("");
      bodyHtml = `<div class="split-reading hw-split" style="--left-pct:${pct}%;">
        <div class="split-left"><div class="passage-box" ${sec.optional ? 'style="border-left-color:var(--amber-accent);"' : ""}>${sec.passageHtml || ""}</div></div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})" title="Kéo trái/phải để chỉnh kích thước • Nhấp đúp để đặt lại"></div>
        <div class="split-right">
          <div style="overflow-x:auto;">
            <table class="clean-tbl ${sec.optional ? "opt-tbl" : ""}">
              <thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead>
              <tbody>${tbodyHtml}</tbody>
            </table>
          </div>
          ${glossHtml}
        </div>
      </div>`;

    } else if (sec.type === "matching") {
      const pct = sec.leftPct || 54;
      const choiceKeys = sec.choices || (sec.options ? sec.options.map(o => o.key) : ["A","B","C","D","E","F"]);
      const opts = `<option value="">--</option>` + choiceKeys.map(l => `<option value="${esc(l)}">${esc(l)}</option>`).join("");
      const leftPanelHtml = (sec.cards && sec.cards.length)
        ? `<div class="ads-grid">${sec.cards.map(ad => `<div class="ad-card"><h4>${esc(ad.title)}</h4><div>${esc(ad.body)}</div></div>`).join("")}</div>`
        : `<div class="match-opt-list">${(sec.options || []).map(o => `<div class="match-opt-row"><span class="match-opt-key">${esc(o.key)}.</span><span>${esc(o.text)}</span></div>`).join("")}</div>`;
      bodyHtml = `<div class="split-reading hw-split" style="--left-pct:${pct}%;">
        <div class="split-left">${leftPanelHtml}</div>
        <div class="split-resizer" onpointerdown="startSplitResize(event, this)" ondblclick="resetSplitResize(this, ${pct})" title="Kéo trái/phải để chỉnh kích thước • Nhấp đúp để đặt lại"></div>
        <div class="split-right">
          <div id="list-${esc(sec.id)}">
            ${(sec.items || []).map((it, i) => `
              <div class="q-item" id="q-${esc(sec.id)}-${i}">
                <div class="q-line">
                  <span class="q-badge">${i+1}</span>
                  <span style="flex:1;">${esc(it.text)}</span>
                  <select class="hw-sel" style="min-width:68px;" id="inp-${esc(sec.id)}-${i}">${opts}</select>
                </div>
                <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
              </div>
            `).join("")}
          </div>
          ${glossHtml}
        </div>
      </div>`;

    } else if (sec.type === "writing") {
      bodyHtml = `<div id="list-${esc(sec.id)}">${(sec.items || []).map((it, i) => `
        <div class="q-item" id="q-${esc(sec.id)}-${i}">
          <div style="font-weight:700;">${esc(it.prompt)}</div>
          <input class="ans-inp full" id="inp-${esc(sec.id)}-${i}" type="text" placeholder="Viết 1 câu hoàn chỉnh bằng tiếng Anh..." spellcheck="false" />
          <div class="exp-box" id="exp-${esc(sec.id)}-${i}"></div>
        </div>`).join("")}</div>`;
    }

    const llJumpBtnHtml = sec.linkedTrackId
      ? `<div id="llJumpWrap-${esc(sec.id)}" style="display:none;"><button class="ll-jump-btn" type="button" onclick="jumpToListeningLab('${esc(sec.linkedTrackId)}')">🎧 Luyện lại với Transcript trong Listening Lab ↗</button></div>`
      : "";

    const recPreviewItems = (sec.recordTask && Array.isArray(sec.recordTask.items))
      ? sec.recordTask.items.filter(it => it && it.previewHtml)
      : [];
    const recPreviewHtml = recPreviewItems.length
      ? `<div class="rec-launch-preview">
          <div class="rec-launch-preview-hd">${esc(sec.recordTask.previewTitle || "Đề bài nói (chọn 1 đề):")}</div>
          <ul class="rec-launch-preview-list">
            ${recPreviewItems.map(it => `<li>${it.previewHtml}${it.sampleTts ? ` <button type="button" class="pron-mini-tts" data-tts="${esc(it.sampleTts)}" onclick="speakEnglish(this.dataset.tts)">🔊 Nghe câu mẫu</button>` : ""}</li>`).join("")}
          </ul>
        </div>`
      : "";

    const recLaunchHtml = (sec.recordTask && Array.isArray(sec.recordTask.items) && sec.recordTask.items.length)
      ? `<div class="rec-launch-box" id="recLaunchBox-${esc(sec.id)}">
          <div class="rec-launch-hd">🎙️ ${esc(sec.recordTask.title || "Thu âm & Gửi trực tiếp cho cô")}</div>
          ${sec.recordTask.intro ? `<div class="rec-launch-desc">${sec.recordTask.intro}</div>` : ""}
          ${recPreviewHtml}
          <div class="rec-launch-actions">
            <a class="rec-launch-btn" id="recLaunchLink-${esc(sec.id)}" href="${esc(buildAudioRecordUrl(sec.id))}" target="_blank" rel="noopener noreferrer" onclick="refreshAudioRecordLink('${esc(sec.id)}')">${esc(sec.recordTask.btnLabel || "🎙️ Mở khung thu âm")} ↗</a>
          </div>
          <div class="rec-launch-tip">💡 Khung thu âm mở ở tab mới kèm sẵn đề bài &amp; câu mẫu. Thu và gửi xong, bạn đóng tab đó để quay lại đây nhé.</div>
          <div class="rec-sent-hint" id="recSentHint-${esc(sec.id)}"></div>
        </div>`
      : "";

    htmlOut += `
      <section class="${cardCls}" id="card-${esc(sec.id)}">
        <div class="ex-head">
          <h3 class="ex-title">${esc(sec.title)}</h3>
          ${headRight}
        </div>
        ${sec.direction ? `<div class="ex-dir">${sec.direction}</div>` : ""}
        ${audioHtml}
        ${bodyHtml}
        ${llJumpBtnHtml}
        ${recLaunchHtml}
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

function checkWritingItem(it, rawText) {
  const s = norm(rawText);
  const rules = it.rules || {};
  const minW = rules.minWords || it.minWords || 5;
  const wordCount = s ? s.split(/\s+/).length : 0;
  if (wordCount < minW) return { ok: false, reason: `Viết đủ 1 câu hoàn chỉnh (tối thiểu ${minW} từ) nhé.` };
  if (Array.isArray(rules.forbid)) {
    for (const f of rules.forbid) {
      if (new RegExp(f.pattern, "i").test(s)) return { ok: false, reason: f.reason || "Kiểm tra lại dạng từ nhé." };
    }
  }
  if (Array.isArray(rules.mustMatch)) {
    const allOk = rules.mustMatch.every(m => new RegExp(m.pattern, "i").test(s));
    return { ok: allOk, reason: allOk ? (rules.okReason || "Đạt yêu cầu.") : (rules.failReason || "Kiểm tra lại yêu cầu từ khóa trong câu.") };
  }
  return { ok: true, reason: rules.okReason || "Đạt độ dài câu hoàn chỉnh." };
}

function requestTeacherHomeworkPreview() {
  if (teacherUnlocked) activateTeacherHomeworkPreview();
  else { pendingModalAction = "preview_hw"; openTeacherModal("assign"); }
}

function activateTeacherHomeworkPreview() {
  isTeacherPreview = true;
  isSubmittedLocked = false;
  closeTeacherModal();
  setHomeworkLocked(false);
  document.getElementById("homeworkContentLock").classList.remove("after-submit-locked");
  document.getElementById("teacherPreviewBanner").classList.add("show");
  const subBtn = document.getElementById("btnSubmitHw");
  subBtn.disabled = false; subBtn.style.opacity = "1"; subBtn.style.cursor = "pointer";
  subBtn.textContent = "📤 Thử chấm (không lưu)";
  revealPostSubmitListeningLinks();
  document.getElementById("homeworkContentLock").scrollIntoView({ behavior: "smooth", block: "start" });
}

function exitTeacherHomeworkPreview() {
  isTeacherPreview = false;
  togglePreviewAnswerKeys(false);
  document.getElementById("teacherPreviewBanner").classList.remove("show");
  document.getElementById("btnSubmitHw").textContent = "📤 Nộp bài";
  if (!verifiedStudent) setHomeworkLocked(true);
  if (LISTENING_TRACKS.length && document.getElementById("listeningLabAccBody").classList.contains("open")) {
    renderListeningLab(curLLTrackIdx);
  }
}

function togglePreviewAnswerKeys(show) {
  if (show) {
    HW_SECTIONS.forEach(sec => {
      if (sec.type === "table_completion") {
        getTableSlots(sec).forEach(slot => {
          const idx = slot.num - 1;
          const el = document.getElementById(`inp-${sec.id}-${idx}`);
          if (!el) return;
          el.value = slot.display || (Array.isArray(slot.ans) ? slot.ans[0] : slot.ans);
          el.classList.remove("err"); el.classList.add("ok");
          showFeedback(`q-${sec.id}-${idx}`, `exp-${sec.id}-${idx}`, true, slot.display || el.value, slot.exp || "");
        });
      } else {
        (sec.items || []).forEach((it, i) => {
          const el = document.getElementById(`inp-${sec.id}-${i}`);
          if (!el) return;
          if (sec.type === "writing") {
            el.value = it.sample || "";
            el.classList.remove("err"); el.classList.add("ok");
            const qEl = document.getElementById(`q-${sec.id}-${i}`), expEl = document.getElementById(`exp-${sec.id}-${i}`);
            if (qEl) { qEl.classList.remove("is-err"); qEl.classList.add("is-ok"); }
            if (expEl) {
              expEl.classList.remove("err"); expEl.classList.add("ok", "show");
              expEl.innerHTML = `<span class="ans-tag">Câu mẫu tham khảo:</span> <b>${esc(it.sample || "")}</b><br/><span>${esc(it.exp || "")}</span>`;
            }
          } else if (sec.type === "mcq" && Number(it.pickCount || 1) > 1) {
            const keys = (Array.isArray(it.ans) ? it.ans : [it.ans]).map(x => String(x).toUpperCase()).sort();
            el.value = keys.join(",");
            showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, true, keys.join(" & "), it.exp || "");
          } else {
            const firstAns = it.display ? it.display.split(" / ")[0] : (Array.isArray(it.ans) ? it.ans[0] : it.ans);
            el.value = firstAns || "";
            el.classList.remove("err"); el.classList.add("ok");
            const prefixNum = (sec.type === "cloze" || sec.type === "flowchart" || sec.type === "ordering" || sec.blocks) ? `(${it.label || it.num || (i + 1)}) ` : "";
            showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, true, prefixNum + (it.display || firstAns), it.exp || "");
          }
        });
      }
    });
    clearAllInlineInputFeedback();
    document.querySelectorAll("#homeworkContentLock .ev-span").forEach(sp => sp.classList.add("lit"));
    syncAllInteractiveUiFromInputs();
    setToast("👁️ Đang hiện toàn bộ đáp án để GV kiểm tra.", "#137333");
  } else {
    clearAllInlineInputFeedback();
    document.querySelectorAll("#homeworkContentLock .ev-span").forEach(sp => sp.classList.remove("lit"));
    document.querySelectorAll("#homeworkContentLock input.ans-inp, #homeworkContentLock input[type='hidden']").forEach(i => { i.value = ""; i.classList.remove("ok", "err"); });
    document.querySelectorAll("#homeworkContentLock select.hw-sel").forEach(s => { s.value = ""; s.classList.remove("ok", "err"); });
    document.querySelectorAll("#homeworkContentLock .q-item, #homeworkContentLock tr, #homeworkContentLock .cls-word-row").forEach(q => q.classList.remove("is-ok", "is-err"));
    document.querySelectorAll("#homeworkContentLock .ic-opt, #homeworkContentLock .mcq-opt-btn, #homeworkContentLock .mx-pill").forEach(b => b.classList.remove("picked", "ok", "err", "key-hint"));
    document.querySelectorAll("#homeworkContentLock .exp-box").forEach(e => { e.classList.remove("show", "ok", "err"); e.innerHTML = ""; });
    document.getElementById("scoreSummary").classList.remove("show");
    syncAllInteractiveUiFromInputs();
    setToast("Đã ẩn đáp án — đang xem giao diện học sinh.", "#1565c0");
  }
}

function collectAnswersSnapshot() {
  const snap = {};
  HW_SECTIONS.forEach(sec => {
    const cnt = getSectionSlotCount(sec);
    snap[sec.id] = Array.from({ length: cnt }, (_, i) => {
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
  syncAllInteractiveUiFromInputs();
}

function storageKeyForStudent() {
  const em = (verifiedStudent && verifiedStudent.email) || document.getElementById("stuEmailInp").value.trim().toLowerCase() || "guest";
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
    document.getElementById("saveStateBadge").textContent = "Đã lưu nháp";
  } catch (_) {}
}

async function saveProgressNow(showNotice) {
  if (isTeacherPreview) { setToast("Chế độ GV xem trước — không lưu tiến độ lên Sheet.", "#8d4e00"); return; }
  if (!verifiedStudent) { if (showNotice) setToast("⚠️ Vui lòng đăng nhập Gmail lớp trước khi lưu tiến độ!", "#c5221f"); return; }
  saveLocalProgress();
  if (CLASSROOM_SYNC_URL && verifiedStudent.email) {
    try {
      await fetch(CLASSROOM_SYNC_URL, {
        method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "save_progress", email: verifiedStudent.email, name: verifiedStudent.name, lessonKey: LESSON_KEY, status: "in_progress", answers: collectAnswersSnapshot() })
      });
    } catch (_) {}
  }
  const nowTime = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  setToast(`✓ Đã lưu lúc ${nowTime}`, "#137333");
  document.getElementById("saveStateBadge").textContent = `Đã lưu ${nowTime}`;
  if (showNotice) {
    const stLine = document.getElementById("authStatusLine");
    stLine.style.color = "var(--green)";
    stLine.textContent = `✓ Đã lưu tiến độ lúc ${nowTime} — lần sau mở lại đúng Gmail này sẽ làm tiếp được.`;
  }
}

function setHomeworkLocked(locked) {
  document.getElementById("homeworkContentLock").classList.toggle("locked-zone", locked);
  document.getElementById("lockNotice").style.display = locked ? "block" : "none";
}

function lockHomeworkAfterSubmit() {
  isSubmittedLocked = true;
  document.getElementById("homeworkContentLock").classList.add("after-submit-locked");
  document.querySelectorAll("#homeworkContentLock input.ans-inp, #homeworkContentLock select.hw-sel").forEach(el => {
    el.setAttribute("readonly", "readonly");
    el.setAttribute("aria-disabled", "true");
  });
  const subBtn = document.getElementById("btnSubmitHw");
  subBtn.disabled = true; subBtn.style.opacity = "0.65"; subBtn.style.cursor = "not-allowed";
  subBtn.textContent = "✓ Đã nộp bài (Đã khóa)";
  try {
    if (verifiedStudent && verifiedStudent.email) localStorage.setItem(`hw_submitted_${LESSON_KEY}_${verifiedStudent.email}`, "1");
    localStorage.setItem(`hw_submitted_any_${LESSON_KEY}`, "1");
  } catch (_) {}
  revealPostSubmitListeningLinks();
  refreshAllAudioRecordLinks();
}

async function connectStudentAccount() {
  const inputName = document.getElementById("stuNameInp").value.trim();
  const email = document.getElementById("stuEmailInp").value.trim().toLowerCase();
  const statusEl = document.getElementById("authStatusLine");
  const card = document.getElementById("authCard");
  const tag = document.getElementById("authStateTag");

  verifiedStudent = null;
  if (!isTeacherPreview) setHomeworkLocked(true);
  card.classList.remove("connected");
  tag.textContent = "Chưa liên kết";
  document.getElementById("topStuBadge").textContent = "Chưa đăng nhập Gmail";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    statusEl.style.color = "var(--red)";
    statusEl.textContent = "Vui lòng nhập đúng địa chỉ Gmail đã đăng ký Google Classroom.";
    return;
  }
  if (!CLASSROOM_SYNC_URL) {
    statusEl.style.color = "var(--red)";
    statusEl.textContent = "Chưa cấu hình CLASSROOM_SYNC_URL.";
    return;
  }

  statusEl.style.color = "var(--muted)";
  statusEl.textContent = "Đang kiểm tra email trong danh sách lớp Google Classroom...";

  try {
    const res = await fetch(`${CLASSROOM_SYNC_URL}?action=verify_student&email=${encodeURIComponent(email)}`);
    const data = await res.json();
    if (!data.ok || !data.enrolled) {
      statusEl.style.color = "var(--red)";
      statusEl.textContent = data.error || "Email này không có trong danh sách lớp Google Classroom.";
      return;
    }

    const finalName = (data.name && String(data.name).trim()) || inputName || email.split("@")[0];
    document.getElementById("stuNameInp").value = finalName;
    verifiedStudent = { name: finalName, email };
    if (isTeacherPreview) {
      isTeacherPreview = false;
      document.getElementById("teacherPreviewBanner").classList.remove("show");
    }
    setHomeworkLocked(false);
    loadHwHighlights();

    const nameBar = document.getElementById("stuAutoNameBar");
    nameBar.style.display = "block";
    nameBar.textContent = `Học viên: ${finalName}`;
    card.classList.add("connected");
    tag.textContent = "✓ Đã xác thực lớp";
    statusEl.style.color = "var(--green)";
    statusEl.textContent = `Đã xác thực tài khoản lớp: ${email}`;
    document.getElementById("topStuBadge").textContent = email;
    refreshAllAudioRecordLinks();

    try {
      const raw = localStorage.getItem(`hw_prog_${LESSON_KEY}_${email}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.answers) {
          applyAnswersSnapshot(parsed.answers);
          statusEl.textContent += " — Đã khôi phục bài làm lưu trước đó.";
        }
      }
    } catch (_) {}

    try {
      const progRes = await fetch(`${CLASSROOM_SYNC_URL}?action=get_progress&email=${encodeURIComponent(email)}&lessonKey=${encodeURIComponent(LESSON_KEY)}&t=${Date.now()}`);
      const progData = await progRes.json();
      if (progData.ok && progData.record && progData.record.answersJson) {
        applyAnswersSnapshot(JSON.parse(progData.record.answersJson));
        if (progData.record.status === "submitted") {
          lockHomeworkAfterSubmit();
          statusEl.textContent = `Bạn đã nộp bài này rồi (${progData.record.score10 || 0}/10) — bài đã được khóa.`;
        } else {
          isSubmittedLocked = false;
          document.getElementById("homeworkContentLock").classList.remove("after-submit-locked");
          statusEl.textContent = `Đã xác thực ${email} — Khôi phục tiến độ (đang làm dở).`;
        }
      }
    } catch (_) {}
  } catch (err) {
    statusEl.style.color = "var(--red)";
    statusEl.textContent = "Lỗi kết nối khi kiểm tra lớp: " + String(err);
  }
}

function setInlineInputFeedback(inpEl, isOk, correctDisp) {
  if (!inpEl || inpEl.tagName !== "INPUT" || inpEl.type !== "text") return;
  const next = inpEl.nextElementSibling;
  if (next && next.classList.contains("ans-inline-key")) next.remove();
  inpEl.style.textDecoration = "";
  inpEl.style.color = "";
  if (isOk) return;
  if (String(inpEl.value || "").trim()) {
    inpEl.style.textDecoration = "line-through";
    inpEl.style.color = "#b91c1c";
  }
  const badge = document.createElement("span");
  badge.className = "ans-inline-key";
  badge.style.cssText = "display:inline-block; background:#dcfce7; color:#15803d; border:1px solid #86efac; border-radius:6px; padding:1px 8px; margin-left:5px; font-weight:800; font-size:0.92em; vertical-align:middle;";
  badge.textContent = "→ " + String(correctDisp || "");
  inpEl.insertAdjacentElement("afterend", badge);
}

function clearAllInlineInputFeedback() {
  document.querySelectorAll("#homeworkContentLock .ans-inline-key").forEach(el => el.remove());
  document.querySelectorAll("#homeworkContentLock input.ans-inp").forEach(inp => {
    inp.style.textDecoration = "";
    inp.style.color = "";
  });
}

function showFeedback(qId, expId, isOk, ansText, expText) {
  const qEl = document.getElementById(qId);
  const expEl = document.getElementById(expId);
  if (qEl) { qEl.classList.remove("is-ok", "is-err"); qEl.classList.add(isOk ? "is-ok" : "is-err"); }
  if (!expEl) return;
  expEl.classList.remove("ok", "err", "show");
  expEl.classList.add(isOk ? "ok" : "err", "show");
  expEl.innerHTML = isOk
    ? `<span class="ans-tag">✓ Đúng (${esc(ansText)})</span>${expText ? " — " + esc(expText) : ""}`
    : `<span style="color:var(--red); font-weight:800;">✗ Sai</span> — Đáp án: <span class="ans-tag">${esc(ansText)}</span>.${expText ? " " + esc(expText) : ""}`;
}

async function submitHomework(isTeacherReview = false) {
  const previewOnly = isTeacherPreview && !isTeacherReview;
  if (!previewOnly && !verifiedStudent) {
    await connectStudentAccount();
    if (!verifiedStudent) return;
  }

  let reqCorrect = 0, reqTotal = 0, bonusCorrect = 0;

  HW_SECTIONS.forEach(sec => {
    if (sec.type === "table_completion") {
      getTableSlots(sec).forEach(slot => {
        const idx = slot.num - 1;
        const el = document.getElementById(`inp-${sec.id}-${idx}`);
        if (!el) return;
        el.classList.remove("ok", "err");
        const ok = matchAnswerKey(el.value, slot.ans);
        el.classList.add(ok ? "ok" : "err");
        if (!sec.optional) { reqTotal++; if (ok) reqCorrect++; }
        else if (ok) bonusCorrect++;
        const disp = slot.display || (Array.isArray(slot.ans) ? slot.ans[0] : slot.ans);
        setInlineInputFeedback(el, ok, disp);
        showFeedback(`q-${sec.id}-${idx}`, `exp-${sec.id}-${idx}`, ok, disp, slot.exp || "");
      });
    } else {
      (sec.items || []).forEach((it, i) => {
        const el = document.getElementById(`inp-${sec.id}-${i}`);
        if (!el) return;
        el.classList.remove("ok", "err");
        let ok = false;
        const numPrefix = (sec.type === "cloze" || sec.type === "flowchart" || sec.type === "ordering" || (sec.type === "inline_choice" && sec.blocks))
          ? `(${it.label || it.num || (i + 1)}) ` : "";

        if (sec.type === "writing") {
          const chk = checkWritingItem(it, el.value);
          ok = chk.ok;
          el.classList.add(ok ? "ok" : "err");
          const qEl = document.getElementById(`q-${sec.id}-${i}`), expEl = document.getElementById(`exp-${sec.id}-${i}`);
          if (qEl) { qEl.classList.remove("is-ok", "is-err"); qEl.classList.add(ok ? "is-ok" : "is-err"); }
          if (expEl) {
            expEl.classList.remove("ok", "err"); expEl.classList.add(ok ? "ok" : "err", "show");
            expEl.innerHTML = `<span class="ans-tag">${ok ? "✓ Đạt yêu cầu" : "✗ Chưa đạt"}</span> — Mẫu: <b>${esc(it.sample || "")}</b><br/><span>${esc(chk.reason)} ${esc(it.exp || "")}</span>`;
          }
        } else if (sec.type === "mcq") {
          const pickCnt = Math.max(1, Number(it.pickCount || 1));
          const keys = (Array.isArray(it.ans) ? it.ans : [it.ans]).map(x => String(x).trim().toUpperCase()).sort();
          const picked = el.value ? el.value.split(",").map(x => x.trim().toUpperCase()).filter(Boolean).sort() : [];
          ok = pickCnt === 1 ? (picked.length === 1 && keys.includes(picked[0])) : (picked.join(",") === keys.join(","));
          const box = document.getElementById(`mcqbox-${sec.id}-${i}`);
          if (box) {
            box.querySelectorAll(".mcq-opt-btn").forEach(b => {
              b.classList.remove("ok", "err");
              const letKey = b.dataset.letter;
              if (keys.includes(letKey)) b.classList.add("ok");
              else if (picked.includes(letKey)) b.classList.add("err");
            });
          }
          showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, ok, keys.join(" & "), it.exp || "");
        } else if (sec.type === "inline_choice") {
          ok = matchAnswerKey(el.value, it.ans);
          const grp = document.getElementById(`icgrp-${sec.id}-${i}`);
          if (grp) {
            grp.querySelectorAll(".ic-opt").forEach(b => {
              b.classList.remove("ok", "err", "key-hint");
              const isKey = matchAnswerKey(b.dataset.val, it.ans);
              const isPicked = b.dataset.val === el.value;
              if (isPicked && isKey) b.classList.add("ok");
              else if (isPicked && !isKey) b.classList.add("err");
              else if (!isPicked && isKey) b.classList.add("key-hint");
            });
          }
          const disp = it.display || (Array.isArray(it.ans) ? it.ans[0] : it.ans);
          setInlineInputFeedback(el, ok, disp);
          showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, ok, numPrefix + disp, it.exp || "");
        } else if (sec.type === "choice_matrix") {
          ok = matchAnswerKey(el.value, it.ans);
          if (el.tagName === "SELECT") el.classList.add(ok ? "ok" : "err");
          const row = document.getElementById(`q-${sec.id}-${i}`);
          if (row) {
            row.querySelectorAll(".mx-pill").forEach(b => {
              b.classList.remove("ok", "err");
              const isKey = matchAnswerKey(b.dataset.val, it.ans);
              if (b.dataset.val === el.value) b.classList.add(isKey ? "ok" : "err");
              else if (isKey) b.classList.add("ok");
            });
          }
          const disp = it.display || (Array.isArray(it.ans) ? it.ans[0] : it.ans);
          showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, ok, disp, it.exp || "");
        } else if (sec.type === "matching" || sec.type === "ordering") {
          const keys = (Array.isArray(it.ans) ? it.ans : [it.ans]).map(x => String(x).trim().toUpperCase());
          ok = keys.includes(String(el.value || "").trim().toUpperCase());
          el.classList.add(ok ? "ok" : "err");
          showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, ok, numPrefix + keys[0], it.exp || "");
        } else {
          ok = matchAnswerKey(el.value, it.ans);
          el.classList.add(ok ? "ok" : "err");
          const grp = document.getElementById(`icgrp-${sec.id}-${i}`);
          if (grp) {
            grp.querySelectorAll(".ic-opt").forEach(b => {
              b.classList.remove("ok", "err", "key-hint");
              const isKey = matchAnswerKey(b.dataset.val, it.ans);
              if (b.dataset.val === el.value) b.classList.add(isKey ? "ok" : "err");
              else if (isKey) b.classList.add("key-hint");
            });
          }
          const disp = it.display || (Array.isArray(it.ans) ? it.ans[0] : it.ans);
          showFeedback(`q-${sec.id}-${i}`, `exp-${sec.id}-${i}`, ok, numPrefix + disp, it.exp || "");
        }

        if (!sec.optional) { reqTotal++; if (ok) reqCorrect++; }
        else if (ok) bonusCorrect++;
      });
    }
  });

  document.querySelectorAll("#homeworkContentLock .ev-span").forEach(sp => sp.classList.add("lit"));
  const effectiveRight = reqCorrect + bonusCorrect;
  const score10 = reqTotal ? Math.min(10, +((effectiveRight / reqTotal) * 10).toFixed(1)) : 10;

  const sumEl = document.getElementById("scoreSummary");
  sumEl.classList.add("show");
  const displayName = previewOnly ? "Giáo viên (Xem trước)" : verifiedStudent.name;
  const displayEmail = previewOnly ? "preview-only" : verifiedStudent.email;
  sumEl.innerHTML = `
    <div><b>Học sinh:</b> ${esc(displayName)} (<code>${esc(displayEmail)}</code>)</div>
    <div style="margin-top:4px;"><b>Bắt buộc:</b> ${reqCorrect} / ${reqTotal} câu &nbsp;|&nbsp; <b>Tự chọn đạt:</b> ${bonusCorrect} mục &nbsp;|&nbsp; <b>Điểm quy đổi:</b> <span style="font-size:18px; font-weight:800; color:var(--primary-dark);">${score10} / 10</span></div>
    <div id="classroomSyncMsg" style="margin-top:6px; font-size:13.5px; color:var(--muted);">${previewOnly ? "Chế độ GV xem trước — không gửi dữ liệu lên Sheet/Classroom." : "Đang đồng bộ..."}</div>
  `;

  if (previewOnly) {
    revealPostSubmitListeningLinks();
    sumEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }

  saveLocalProgress();
  lockHomeworkAfterSubmit();

  if (CLASSROOM_SYNC_URL && !isTeacherReview) {
    try {
      const cwParam = new URLSearchParams(window.location.search).get("cw") || "";
      const res = await fetch(CLASSROOM_SYNC_URL, {
        method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "sync_grade", email: verifiedStudent.email, name: verifiedStudent.name,
          lessonKey: LESSON_KEY, courseWorkId: cwParam,
          requiredScore: `${reqCorrect}/${reqTotal}`, score10, maxScore: 10,
          answers: collectAnswersSnapshot()
        })
      });
      const data = await res.json();
      const syncEl = document.getElementById("classroomSyncMsg");
      if (data.classroomSynced) {
        syncEl.style.color = "var(--green)";
        syncEl.textContent = `✓ Đã đồng bộ điểm (${data.syncedGrade}/${data.maxPoints}) lên Google Classroom.`;
      } else {
        syncEl.style.color = "var(--amber)";
        syncEl.textContent = `Đã lưu bài & chấm điểm (${score10}/10). Classroom: ${data.error || "chưa liên kết/đang ở DRAFT"}`;
      }
    } catch (_) {
      document.getElementById("classroomSyncMsg").textContent = "Đã lưu bài & chấm điểm trên trình duyệt.";
    }
  } else {
    document.getElementById("classroomSyncMsg").textContent = isTeacherReview ? "Đang xem lại bài làm của học sinh." : "Đã lưu bài & chấm điểm trên trình duyệt.";
  }

  sumEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

let resetArmed = false, resetTimerId = null;
function resetHomework() {
  const btn = document.getElementById("btnResetHw");
  if (isSubmittedLocked && !isTeacherPreview) {
    setToast("Bài đã nộp nên đã khóa — nhờ GV mở khóa trên Dashboard nếu cần làm lại.", "#8d4e00");
    return;
  }
  if (!resetArmed) {
    resetArmed = true;
    btn.classList.add("confirming");
    btn.textContent = "Bấm lại để xóa hết";
    if (resetTimerId) clearTimeout(resetTimerId);
    resetTimerId = setTimeout(() => { resetArmed = false; btn.classList.remove("confirming"); btn.textContent = "↺ Làm lại"; }, 3500);
    return;
  }
  resetArmed = false;
  btn.classList.remove("confirming");
  btn.textContent = "↺ Làm lại";
  togglePreviewAnswerKeys(false);
  if (!isTeacherPreview) saveLocalProgress();
  setToast("✓ Đã xóa trắng bài làm.", "#1565c0");
}

function exportSubmittedPDF() {
  const sumEl = document.getElementById("scoreSummary");
  if (!sumEl || !sumEl.classList.contains("show")) {
    setToast("⚠️ Cần bấm 'Nộp bài' trước khi xuất PDF!", "#c5221f");
    return;
  }
  const stuName = (verifiedStudent && verifiedStudent.name) || document.getElementById("stuNameInp").value.trim() || "Hoc-Sinh";
  const stuEmail = (verifiedStudent && verifiedStudent.email) || document.getElementById("stuEmailInp").value.trim() || "";
  const safeName = stuName.replace(/[^a-zA-Z0-9À-ỹ\s_-]/g, "").trim().replace(/\s+/g, "_") || "Hoc-Sinh";

  const contentClone = document.getElementById("homeworkContentLock").cloneNode(true);
  contentClone.classList.remove("locked-zone", "after-submit-locked");
  // Convert interactive pill/MCQ/matrix buttons to clean static text before removing generic buttons
  contentClone.querySelectorAll(".ic-group").forEach(grp => {
    const picked = grp.querySelector(".ic-opt.picked, .ic-opt.ok, .ic-opt.err");
    const sp = document.createElement("strong");
    sp.textContent = picked ? picked.textContent : "—";
    sp.style.cssText = "padding:1px 6px; border-bottom:1px solid #0d47a1; color:#0f172a;";
    grp.replaceWith(sp);
  });
  contentClone.querySelectorAll(".mcq-opts").forEach(box => {
    const picked = [...box.querySelectorAll(".mcq-opt-btn.picked")].map(b => b.textContent.trim()).join(" | ");
    const div = document.createElement("div");
    div.innerHTML = `Đã chọn: <b>${esc(picked || "—")}</b>`;
    div.style.cssText = "margin-top:4px; font-size:12.5px;";
    box.replaceWith(div);
  });
  contentClone.querySelectorAll(".mx-pill").forEach(b => {
    const sp = document.createElement("span");
    sp.textContent = b.classList.contains("picked") ? "● " + b.textContent : "○";
    sp.style.fontWeight = b.classList.contains("picked") ? "800" : "400";
    b.replaceWith(sp);
  });
  contentClone.querySelectorAll(".word-bank-bar, .hw-hl-bar, button, .rec-launch-actions, .rec-launch-tip, .split-resizer, .resize-hint, audio, .wc-pill, input[type='hidden']").forEach(n => n.remove());
  contentClone.querySelectorAll("input, select").forEach(inp => {
    const val = inp.value || "";
    const span = document.createElement("strong");
    span.textContent = val || "—";
    const isStrike = inp.style && inp.style.textDecoration && inp.style.textDecoration.includes("line-through");
    span.style.cssText = isStrike
      ? "padding:1px 6px; border-bottom:1px solid #dc2626; color:#b91c1c; text-decoration:line-through;"
      : "padding:1px 6px; border-bottom:1px solid #0d47a1; color:#0f172a;";
    inp.replaceWith(span);
  });

  const reportHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>${esc(LESSON_KEY)}_${esc(safeName)}</title>
<style>
  body { font-family: "Be Vietnam Pro", Arial, sans-serif; color: #1f2328; margin: 20px; line-height: 1.48; font-size: 13.5px; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  mark.hw-hl { border-radius: 3px; padding: 0 1px; color: inherit; }
  .toolbar { position: sticky; top: 0; background: #fff; border-bottom: 1px solid #cbd5e1; padding: 10px 0; margin-bottom: 14px; display: flex; gap: 10px; align-items: center; }
  .print-btn { background: #1565c0; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-weight: 700; cursor: pointer; font-family: inherit; }
  .hdr { border-bottom: 3px solid #1565c0; padding-bottom: 10px; margin-bottom: 14px; }
  .hdr h1 { margin: 0 0 6px; font-size: 19px; color: #0d47a1; }
  .ex-card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; page-break-inside: avoid; }
  .ex-title { margin: 0 0 6px; font-size: 15.5px; color: #0d47a1; }
  .split-reading { display: block !important; }
  .split-left, .split-right { max-width: 100% !important; max-height: none !important; overflow: visible !important; margin-bottom: 8px; }
  .q-item { border: 1px solid #e5e7eb; border-radius: 7px; padding: 7px 10px; margin-bottom: 6px; page-break-inside: avoid; }
  .hw-q-unified { border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; }
  .hw-q-unified .q-item { border: none; border-bottom: 1px dashed #e5e7eb; border-radius: 0; margin-bottom: 0; padding: 5px 9px; }
  .hw-q-unified .q-item:last-child { border-bottom: none; }
  .slide-vocab-footer { margin-top: 8px; padding: 6px 10px; border-radius: 8px; background: #fffbeb; border: 1px solid #f59e0b; font-size: 12px; }
  .slide-vocab-footer:not(.has-items) { display: none !important; }
  .svf-chip { display: inline-block; background: #fff; border: 1px solid #fcd34d; border-radius: 5px; padding: 1px 6px; margin: 2px 4px 2px 0; }
  .svf-exp-btns, .svf-spk, .svf-del { display: none !important; }
  .exp-box { display: block !important; background: #f8fafc; border-left: 3px solid #1565c0; padding: 5px 9px; margin-top: 5px; font-size: 12.5px; }
  .ads-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .ad-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; font-size: 12.5px; }
  table.clean-tbl, table.matrix-tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  table.clean-tbl th, table.clean-tbl td, table.matrix-tbl th, table.matrix-tbl td { border: 1px solid #cbd5e1; padding: 6px; text-align: left; }
  .diagram-frame img, .diagram-frame svg { max-width: 100%; max-height: 360px; }
  .glossary-strip { font-size: 11.5px; background: #fef7e0; padding: 6px 8px; border-radius: 6px; margin-top: 6px; }
  .glossary-strip b.gl-en { color: #0d47a1; }
  @media print { .toolbar { display: none !important; } }
</style>
</head>
<body>
  <div class="toolbar">
    <button class="print-btn" type="button" onclick="window.print()">🖨️ In / Lưu PDF</button>
    <span style="font-size:13px; color:#4b5563;">Bấm nút bên trái hoặc nhấn <b>Ctrl + P</b> → chọn <b>Save as PDF</b>.</span>
  </div>
  <div class="hdr">
    <h1>Bài làm đã nộp — ${esc((LESSON_DATA && LESSON_DATA.shortTitle) || LESSON_KEY)}</h1>
    <div><b>Học sinh:</b> ${esc(stuName)} &nbsp;|&nbsp; <b>Gmail:</b> ${esc(stuEmail)}</div>
  </div>
  ${contentClone.outerHTML}
  ${(() => { const curLessonVocab = hwPinnedVocab.filter(v => (v.lessonKey || LESSON_KEY) === LESSON_KEY); return curLessonVocab.length ? `<section class="ex-card" style="margin-top:14px;"><h3 class="ex-title" style="color:#b45309;">📖 Sổ từ vựng đã tra (${curLessonVocab.length} từ)</h3><table class="clean-tbl"><thead><tr><th style="width:40px; text-align:center;">STT</th><th>Từ vựng</th><th style="width:68px; text-align:center;">Từ loại</th><th>Nghĩa tiếng Việt</th><th style="width:82px; text-align:center;">Phần bài</th></tr></thead><tbody>${curLessonVocab.map((v, i) => `<tr><td style="text-align:center;">${i+1}</td><td><b>${esc(v.word)}</b></td><td style="text-align:center; font-style:italic;">${esc(v.pos || "—")}</td><td>${esc(v.vi)}</td><td style="text-align:center;">${esc(getHwCardLabel(v.cardId || "general"))}</td></tr>`).join("")}</tbody></table></section>` : ""; })()}
</body>
</html>`;

  try {
    const blob = new Blob([reportHtml], { type: "text/html;charset=utf-8" });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = dlUrl; a.download = `${LESSON_KEY}_${safeName}.html`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
  } catch (_) {}

  const printWin = window.open("", "_blank");
  if (printWin && printWin.document) {
    printWin.document.open(); printWin.document.write(reportHtml); printWin.document.close(); printWin.focus();
    setTimeout(() => { try { printWin.print(); } catch (_) {} }, 300);
    setToast("✓ Đã mở bản in PDF & tải file lưu bài!", "#137333");
    return;
  }
  setToast("✓ Đã tải file bài làm (mở file rồi nhấn Ctrl+P để lưu PDF).", "#0d47a1");
}

/* ============================================================================
   QUICK REVIEW & TEACHER MODAL
   ============================================================================ */
async function openQuickStudentReview() {
  const inp = document.getElementById("quickReviewEmailInp");
  const msg = document.getElementById("quickReviewMsg");
  msg.textContent = "";
  const email = String((inp && inp.value) || document.getElementById("stuEmailInp").value || "").trim().toLowerCase();
  if (!email) { msg.textContent = "Nhập Gmail học sinh cần xem."; if (inp) inp.focus(); return; }
  let localFallback = null;
  try {
    const raw = localStorage.getItem(`hw_prog_${LESSON_KEY}_${email}`);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && p.answers) localFallback = { email, name: p.name || email.split("@")[0], lessonKey: LESSON_KEY, status: "submitted", answersJson: JSON.stringify(p.answers) };
    }
  } catch (_) {}

  if (CLASSROOM_SYNC_URL) {
    try {
      const res = await fetch(`${CLASSROOM_SYNC_URL}?action=get_progress&email=${encodeURIComponent(email)}&lessonKey=${encodeURIComponent(LESSON_KEY)}&t=${Date.now()}`);
      const d = await res.json();
      if (d.ok && d.record) { await renderReviewForTeacher(d.record); return; }
    } catch (_) {}
  }
  if (localFallback) await renderReviewForTeacher(localFallback);
  else msg.textContent = "Không tìm thấy bài làm của " + email;
}

async function renderReviewForTeacher(rec) {
  isTeacherPreview = false;
  document.getElementById("teacherPreviewBanner").classList.remove("show");
  verifiedStudent = { name: rec.name || rec.email.split("@")[0], email: rec.email };
  document.getElementById("stuNameInp").value = verifiedStudent.name;
  document.getElementById("stuEmailInp").value = verifiedStudent.email;
  setHomeworkLocked(false);
  const nameBar = document.getElementById("stuAutoNameBar");
  nameBar.style.display = "block";
  nameBar.textContent = `Đang xem bài của học viên: ${verifiedStudent.name} (${verifiedStudent.email})`;
  let snap = {};
  try { snap = JSON.parse(rec.answersJson || "{}"); } catch (_) {}
  applyAnswersSnapshot(snap);
  await submitHomework(true);
}

function openTeacherModal(tab) {
  document.getElementById("teacherModal").classList.add("show");
  if (teacherUnlocked) switchTeacherModalTab(tab || "assign");
}
function closeTeacherModal() {
  document.getElementById("teacherModal").classList.remove("show");
}
async function unlockTeacher() {
  const pin = document.getElementById("teacherPinInp").value.trim();
  const msg = document.getElementById("teacherPinMsg");
  const btn = document.getElementById("unlockTeacherBtn");
  if (!pin) { msg.textContent = "Nhập mã PIN giáo viên."; return; }
  msg.textContent = "";
  btn.disabled = true; btn.textContent = "Đang kiểm tra...";

  let ok = false;
  if (CLASSROOM_SYNC_URL) {
    try {
      const res = await fetch(`${CLASSROOM_SYNC_URL}?action=get_teacher_log&pin=${encodeURIComponent(pin)}&t=${Date.now()}`);
      const data = await res.json();
      if (data.ok) { ok = true; cachedTeacherRecords = data.records || []; cachedTeacherAudios = Array.isArray(data.audios) ? data.audios : []; }
      else { msg.textContent = data.error || "Sai mã PIN giáo viên."; btn.disabled = false; btn.textContent = "Mở khóa"; return; }
    } catch (_) {
      if (pin === "1234") ok = true;
      else { msg.textContent = "Không kết nối được server để kiểm tra PIN."; btn.disabled = false; btn.textContent = "Mở khóa"; return; }
    }
  } else { ok = true; }

  btn.disabled = false; btn.textContent = "Mở khóa";
  if (!ok) return;

  teacherUnlocked = true; teacherPinValue = pin;
  document.getElementById("teacherPinGate").style.display = "none";
  document.getElementById("teacherUnlockedBody").style.display = "block";
  if (pendingModalAction === "preview_hw") { pendingModalAction = null; activateTeacherHomeworkPreview(); }
  else switchTeacherModalTab("assign");
}
function switchTeacherModalTab(tab) {
  ["assign","tracker","grade"].forEach(t => document.getElementById(`tmPane-${t}`).style.display = t === tab ? "block" : "none");
  if (tab === "tracker" || tab === "grade") loadTeacherTracker();
}
function addExtraLinkRow() {
  const row = document.createElement("div");
  row.className = "extra-link-row";
  row.innerHTML = `<input class="m-inp el-title" type="text" placeholder="Tên link phụ" /><input class="m-inp el-url" type="url" placeholder="https://..." /><button class="btn-reset" style="padding:5px 9px;" type="button" onclick="this.parentNode.remove()">×</button>`;
  document.getElementById("extraLinksList").appendChild(row);
}

async function assignToClassroom(stateMode) {
  const box = document.getElementById("assignResultBox");
  if (!CLASSROOM_SYNC_URL) { box.innerHTML = `<span style="color:var(--red);">Chưa gắn CLASSROOM_SYNC_URL.</span>`; return; }
  const extraLinks = [...document.querySelectorAll("#extraLinksList .extra-link-row")]
    .map(r => ({ title: r.querySelector(".el-title").value.trim(), url: r.querySelector(".el-url").value.trim() }))
    .filter(x => x.url);
  box.textContent = "Đang gửi lên Google Classroom...";
  try {
    const res = await fetch(CLASSROOM_SYNC_URL, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "assign", state: stateMode, lessonKey: LESSON_KEY,
        title: document.getElementById("cwTitleInp").value.trim(),
        maxPoints: Number(document.getElementById("cwPointsInp").value || 10),
        dueDate: document.getElementById("cwDueInp").value,
        dueTime: (document.getElementById("cwTimeInp") && document.getElementById("cwTimeInp").value) || "18:00",
        description: document.getElementById("cwDescInp").value,
        homeworkUrl: PUBLIC_HOMEWORK_URL, extraLinks
      })
    });
    const data = await res.json();
    if (data.ok) {
      const cwLink = data.alternateLink ? ` — <a href="${esc(data.alternateLink)}" target="_blank" rel="noopener noreferrer">Mở trên Classroom ↗</a>` : "";
      box.innerHTML = `<span style="color:var(--green); font-weight:700;">✓ Đã tạo bài (${esc(data.state)})</span> — ID: <code>${esc(data.courseWorkId)}</code>${cwLink}<div style="margin-top:4px;">Link bài tập: <a href="${esc(PUBLIC_HOMEWORK_URL)}" target="_blank" rel="noopener noreferrer">${esc(PUBLIC_HOMEWORK_URL)}</a></div>`;
    } else {
      box.innerHTML = `<span style="color:var(--red);">${esc(data.error || "Lỗi")}</span>`;
    }
  } catch (err) {
    box.innerHTML = `<span style="color:var(--red);">Lỗi kết nối: ${esc(err)}</span>`;
  }
}

function formatVnDt(val) {
  if (!val) return "";
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return d.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function getAudiosForStudent(email, lessonKey) {
  const em = String(email || "").trim().toLowerCase();
  const lk = String(lessonKey || "").trim();
  return (cachedTeacherAudios || []).filter(a =>
    String(a.email || "").trim().toLowerCase() === em &&
    String(a.lessonKey || "").trim() === lk
  );
}

function getMergedTeacherRows(filterLessonKey) {
  const baseRows = filterLessonKey
    ? cachedTeacherRecords.filter(r => String(r.lessonKey || "") === filterLessonKey)
    : cachedTeacherRecords.slice();
  const seen = new Set(baseRows.map(r => `${String(r.email || "").trim().toLowerCase()}|${String(r.lessonKey || "")}`));
  const merged = baseRows.slice();
  (cachedTeacherAudios || []).forEach(a => {
    const lk = String(a.lessonKey || "");
    if (filterLessonKey && lk !== filterLessonKey) return;
    const em = String(a.email || "").trim().toLowerCase();
    const key = `${em}|${lk}`;
    if (!em || seen.has(key)) return;
    seen.add(key);
    merged.push({
      updatedAt: a.submittedAt || "",
      email: em,
      name: a.name || em.split("@")[0],
      lessonKey: lk,
      status: "audio_only",
      requiredScore: "-",
      totalScore10: "",
      classroomSynced: "NO",
      answersJson: "{}",
      feedback: ""
    });
  });
  return merged;
}

function base64ToAudioObjectUrl(base64Str, mimeType) {
  const binStr = atob(base64Str);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
  const blob = new Blob([bytes], { type: mimeType || "audio/webm" });
  return URL.createObjectURL(blob);
}

function buildTeacherAudioPlayerHtml(url, slotIdx, fileName, mimeType) {
  const aid = `tgAudioEl-${slotIdx}`;
  const ext = /mp4|m4a/i.test(mimeType || "") ? "m4a" : (/ogg/i.test(mimeType || "") ? "ogg" : "webm");
  const safeDl = esc(fileName || `audio-${slotIdx}.${ext}`);
  return `
    <audio id="${aid}" controls preload="metadata" src="${esc(url)}" style="width:100%; height:36px; margin-top:6px; display:block;"></audio>
    <div class="tg-audio-speed-row">
      <span class="tg-speed-lbl">Tốc độ:</span>
      ${[0.75, 1, 1.25, 1.5, 2].map(sp => `<button type="button" class="tg-speed-btn${sp === 1 ? " active" : ""}" onclick="setTeacherAudioSpeed('${aid}', ${sp}, this)">${sp}x</button>`).join("")}
      <a class="tg-speed-dl" href="${esc(url)}" download="${safeDl}">⬇ Tải về</a>
    </div>
  `;
}

function setTeacherAudioSpeed(audioElId, rate, btnEl) {
  const au = document.getElementById(audioElId);
  if (au) au.playbackRate = Number(rate || 1);
  if (btnEl && btnEl.parentElement) {
    btnEl.parentElement.querySelectorAll(".tg-speed-btn").forEach(b => b.classList.remove("active"));
    btnEl.classList.add("active");
  }
}

async function loadTeacherAudio(fileId, slotIdx) {
  const slot = document.getElementById(`tgAudioSlot-${slotIdx}`);
  const btn = document.getElementById(`tgAudioLoadBtn-${slotIdx}`);
  if (!slot || !fileId) return;

  if (teacherAudioBlobCache[fileId]) {
    const c = teacherAudioBlobCache[fileId];
    slot.innerHTML = buildTeacherAudioPlayerHtml(c.url, slotIdx, c.fileName, c.mimeType);
    if (btn) btn.style.display = "none";
    const au = document.getElementById(`tgAudioEl-${slotIdx}`);
    if (au) au.play().catch(() => {});
    return;
  }

  if (btn) { btn.disabled = true; btn.textContent = "⏳ Đang tải..."; }
  slot.innerHTML = `<div class="tg-audio-msg">Đang tải file ghi âm từ Google Drive...</div>`;
  try {
    const url = `${CLASSROOM_SYNC_URL}?action=get_audio&pin=${encodeURIComponent(teacherPinValue)}&fileId=${encodeURIComponent(fileId)}&t=${Date.now()}`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data || !data.ok || !data.base64) {
      throw new Error((data && data.error) || "Không tải được file âm thanh.");
    }
    const objUrl = base64ToAudioObjectUrl(data.base64, data.mimeType || "audio/webm");
    teacherAudioBlobCache[fileId] = { url: objUrl, fileName: data.fileName || "", mimeType: data.mimeType || "audio/webm" };
    slot.innerHTML = buildTeacherAudioPlayerHtml(objUrl, slotIdx, data.fileName, data.mimeType);
    if (btn) btn.style.display = "none";
    const au = document.getElementById(`tgAudioEl-${slotIdx}`);
    if (au) au.play().catch(() => {});
  } catch (err) {
    slot.innerHTML = `<div class="tg-audio-msg err">⚠️ ${esc((err && err.message) || String(err))}</div>`;
    if (btn) { btn.disabled = false; btn.textContent = "▶ Thử tải lại"; }
  }
}

async function loadTeacherTracker() {
  const wrap = document.getElementById("trackerTableWrap");
  wrap.innerHTML = `<div style="margin-top:8px;">Đang tải danh sách...</div>`;
  try {
    const res = await fetch(`${CLASSROOM_SYNC_URL}?action=get_teacher_log&pin=${encodeURIComponent(teacherPinValue)}&t=${Date.now()}`);
    const data = await res.json();
    if (!data.ok) { wrap.innerHTML = `<div style="margin-top:8px; color:var(--red);">${esc(data.error)}</div>`; return; }
    cachedTeacherRecords = data.records || [];
    cachedTeacherAudios = Array.isArray(data.audios) ? data.audios : [];
    renderTeacherTrackerTable();
    populateGradeStudentSelect();
  } catch (err) {
    wrap.innerHTML = `<div style="margin-top:8px; color:var(--red);">${esc(err)}</div>`;
  }
}

function renderTeacherTrackerTable() {
  const wrap = document.getElementById("trackerTableWrap");
  const flt = document.getElementById("trackerLessonFilter").value;
  const recs = flt === "THIS" ? getMergedTeacherRows(LESSON_KEY) : getMergedTeacherRows("");
  if (!recs.length) { wrap.innerHTML = `<div style="margin-top:8px; color:var(--muted);">Chưa có dữ liệu học sinh cho mục này.</div>`; return; }
  wrap.innerHTML = `<table class="log-tbl">
    <thead><tr><th>Học sinh</th><th>Gmail</th><th>Bài</th><th>Trạng thái</th><th>Bắt buộc</th><th>Audio</th><th>Điểm /10</th><th>Cập nhật (VN)</th></tr></thead>
    <tbody>${recs.map(r => {
      const auCnt = getAudiosForStudent(r.email, r.lessonKey).length;
      const stBadge = r.status === "submitted"
        ? '<span class="badge-sub">Đã nộp</span>'
        : (r.status === "audio_only" ? '<span class="badge-au">Mới gửi audio</span>' : '<span class="badge-ip">Dang dở</span>');
      return `<tr>
        <td>${esc(r.name)}</td><td>${esc(r.email)}</td><td><code>${esc(r.lessonKey)}</code></td>
        <td>${stBadge}</td>
        <td>${esc(r.requiredScore || "-")}</td>
        <td style="text-align:center;">${auCnt ? `<span class="badge-au">🎙️ ${auCnt}</span>` : "—"}</td>
        <td><b>${esc(r.totalScore10 !== "" ? r.totalScore10 : "-")}</b></td><td>${esc(formatVnDt(r.updatedAt))}</td>
      </tr>`;
    }).join("")}</tbody></table>`;
}

function populateGradeStudentSelect() {
  const sel = document.getElementById("gradeStudentSel");
  const list = getMergedTeacherRows(LESSON_KEY);
  const prevVal = sel.value;
  if (!list.length) { sel.innerHTML = `<option value="">-- Chưa có bài ${esc(LESSON_KEY)} --</option>`; return; }
  sel.innerHTML = list.map((r, idx) => {
    const auCnt = getAudiosForStudent(r.email, LESSON_KEY).length;
    const stLbl = r.status === "submitted" ? "Đã nộp" : (r.status === "audio_only" ? "Mới gửi audio" : "Dang dở");
    const auLbl = auCnt ? ` | 🎙️ ${auCnt} audio` : "";
    return `<option value="${idx}">${esc(r.name)} (${esc(r.email)}) — ${stLbl}${auLbl} | ${esc(r.totalScore10 !== "" ? r.totalScore10 : "-")}/10</option>`;
  }).join("");
  if (prevVal !== "" && Number(prevVal) < list.length) sel.value = prevVal;
  onSelectStudentForGrading();
}

function onSelectStudentForGrading() {
  const list = getMergedTeacherRows(LESSON_KEY);
  const rec = list[Number(document.getElementById("gradeStudentSel").value)];
  const prev = document.getElementById("studentAnswersPreview");
  if (!rec) { prev.textContent = "Chọn học sinh để xem câu trả lời phần Tự chọn & viết câu."; return; }
  let ans = {};
  try { ans = JSON.parse(rec.answersJson || "{}"); } catch (_) {}
  const optSecs = HW_SECTIONS.filter(s => s.optional || s.type === "writing");
  const detailsHtml = optSecs.map(sec => {
    const vals = Array.isArray(ans[sec.id]) ? ans[sec.id] : [];
    if (sec.type === "writing") {
      return `<div style="margin-top:6px;">${(sec.items || []).map((_, i) => `<div><b>${esc(sec.shortLabel)} Câu ${i+1}:</b> <code>${esc(vals[i] || "(chưa làm)")}</code></div>`).join("")}</div>`;
    }
    return `<div><b>${esc(sec.shortLabel)}:</b> <code>${vals.map((v, i) => `${i+1}:${v||'-'}`).join("  ") || "(chưa làm)"}</code></div>`;
  }).join("");

  const stuAudios = getAudiosForStudent(rec.email, LESSON_KEY);
  const audioSectionHtml = stuAudios.length
    ? `<div class="tg-audio-wrap">
        <div class="tg-audio-hd">🎙️ File thu âm đã gửi (${stuAudios.length} bản — mới nhất ở trên):</div>
        ${stuAudios.map((a, idx) => {
          const cached = teacherAudioBlobCache[a.fileId];
          const safeFid = esc(a.fileId || "").replace(/'/g, "\'");
          const safeUrl = esc(a.fileUrl || "");
          return `<div class="tg-audio-card">
            <div class="tg-audio-top">
              <div>
                <b style="color:var(--primary-dark);">${esc(a.taskTitle || a.taskId || "Audio")}</b>
                <span class="tg-audio-time">${a.submittedAt ? " • " + esc(formatVnDt(a.submittedAt)) : ""}</span>
              </div>
              <div class="tg-audio-btns">
                ${cached ? "" : `<button type="button" class="tg-load-btn" id="tgAudioLoadBtn-${idx}" onclick="loadTeacherAudio('${safeFid}', ${idx})">▶ Tải &amp; Nghe</button>`}
                ${safeUrl ? `<a class="tg-drive-link" href="${safeUrl}" target="_blank" rel="noopener noreferrer">Mở Drive ↗</a>` : ""}
              </div>
            </div>
            <div id="tgAudioSlot-${idx}">${cached ? buildTeacherAudioPlayerHtml(cached.url, idx, cached.fileName, cached.mimeType) : ""}</div>
          </div>`;
        }).join("")}
      </div>`
    : `<div class="tg-audio-empty">Chưa có file ghi âm nào cho bài này.</div>`;

  const stLbl = rec.status === "submitted" ? "Đã nộp" : (rec.status === "audio_only" ? "Chỉ mới gửi Audio (chưa nộp phần điền)" : "Dang dở");
  prev.innerHTML = `
    <div style="margin-bottom:6px;"><b>Trạng thái:</b> ${stLbl} | <b>BB:</b> ${esc(rec.requiredScore || "-")} | <b>Điểm:</b> <b>${esc(rec.totalScore10 !== "" ? rec.totalScore10 : "0")} / 10</b></div>
    ${detailsHtml}
    ${audioSectionHtml}
  `;
  document.getElementById("finalScore10Inp").value = isNaN(Number(rec.totalScore10)) ? 0 : Number(rec.totalScore10 || 0);
  document.getElementById("teacherFeedbackTa").value = rec.feedback || "";
}

async function saveGradeAndSendFeedback() {
  const statusEl = document.getElementById("gradeFeedbackStatus");
  const list = getMergedTeacherRows(LESSON_KEY);
  const rec = list[Number(document.getElementById("gradeStudentSel").value)];
  if (!rec) return;
  const finalScore10 = Math.min(10, Math.max(0, Number(document.getElementById("finalScore10Inp").value || 0)));
  const feedback = document.getElementById("teacherFeedbackTa").value.trim();
  statusEl.textContent = "Đang lưu điểm & gửi email feedback...";
  try {
    const res = await fetch(CLASSROOM_SYNC_URL, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "teacher_grade_and_notify", pin: teacherPinValue, email: rec.email, name: rec.name, lessonKey: LESSON_KEY, score10: finalScore10, feedback })
    });
    const data = await res.json();
    if (data.ok) {
      statusEl.innerHTML = `<span style="color:var(--green); font-weight:700;">✓ Đã cập nhật điểm (${finalScore10}/10) ${data.emailSent ? "và gửi email tới " + esc(rec.email) : "(đã lưu Sheet)"}.</span>`;
      loadTeacherTracker();
    } else {
      statusEl.innerHTML = `<span style="color:var(--red);">${esc(data.error || "Lỗi cập nhật")}</span>`;
    }
  } catch (err) {
    statusEl.innerHTML = `<span style="color:var(--red);">Lỗi kết nối: ${esc(err)}</span>`;
  }
}

/* ============================================================================
   BOOT LOADER (FETCH JSON + CSS + INIT ALL SUBSYSTEMS)
   ============================================================================ */
async function bootLesson() {
  const qs = new URLSearchParams(window.location.search);
  const lessonId = (qs.get("id") || "08-travel-holidays").replace(/[^a-zA-Z0-9_-]/g, "");
  const openParam = (qs.get("open") || "").toLowerCase().trim();
  const recordParam = (qs.get("record") || "").trim();

  // Cache engine.css text in parallel for pixel-exact exportLessonNotesPDF
  fetch("assets/engine.css").then(r => r.ok ? r.text() : "").then(t => { if (t) ENGINE_CSS_TEXT = t; }).catch(() => {});

  try {
    const res = await fetch(`lessons/${lessonId}.json?t=${Date.now()}`);
    if (!res.ok) throw new Error(`Không tìm thấy file lessons/${lessonId}.json (HTTP ${res.status})`);
    LESSON_DATA = await res.json();
  } catch (err) {
    document.getElementById("bootErrorHost").innerHTML = `
      <div class="boot-error-card">
        <h3 style="margin:0 0 8px;">Không tải được dữ liệu bài học (<code>lessons/${esc(lessonId)}.json</code>)</h3>
        <p style="margin:0 0 8px;">Nếu bạn đang mở file <code>lesson.html</code> trực tiếp từ máy (<code>file://</code>), trình duyệt sẽ chặn lệnh tải file JSON.</p>
        <p style="margin:0;"><b>Cách test đúng:</b> upload lên GitHub Pages rồi mở <code>lesson.html?id=${esc(lessonId)}</code>.</p>
        <div style="margin-top:8px; font-size:12.5px; color:#546e7a;">Chi tiết: ${esc(err.message || err)}</div>
      </div>
    `;
    document.getElementById("hwModuleRoot").style.display = "none";
    return;
  }

  LESSON_KEY = LESSON_DATA.lessonKey || lessonId;
  PUBLIC_HOMEWORK_URL = LESSON_DATA.publicUrl || (window.location.href.split("?")[0] + "?id=" + lessonId);
  CLASSROOM_SYNC_URL = LESSON_DATA.syncUrl || DEFAULT_CLASSROOM_SYNC_URL;

  const theme = (LESSON_DATA.theme || "vocab").toLowerCase();
  document.documentElement.setAttribute("data-theme", theme);
  document.title = LESSON_DATA.title || `Lesson — ${LESSON_KEY}`;
  document.getElementById("topBrandTitle").textContent = LESSON_DATA.brandTitle || LESSON_DATA.title || LESSON_KEY;
  document.getElementById("teacherModalTitle").textContent = `Chế độ giáo viên — ${LESSON_DATA.shortTitle || LESSON_KEY}`;
  document.getElementById("trackerKeyCode").textContent = LESSON_KEY;
  const _nowVn = new Date();
  const _mmdd = String(_nowVn.getMonth() + 1).padStart(2, "0") + String(_nowVn.getDate()).padStart(2, "0");
  const _themeNameMap = { vocab: "Vocabulary", grammar: "Grammar", reading: "Reading", listening: "Listening", exercises: "Exercises", pronunciation: "Pronunciation" };
  const _themeLabel = _themeNameMap[theme] || "Lesson";
  const _rawNumMatch = String(LESSON_KEY).match(/^(\d+)/);
  const _rawTitle = String(LESSON_DATA.shortTitle || LESSON_KEY).replace(/^Lesson\s*\d+\s*[:\-–—]\s*/i, "").trim();
  const _innerName = _rawNumMatch ? `${_rawNumMatch[1]} - ${_themeLabel} - ${_rawTitle}` : (LESSON_DATA.shortTitle || LESSON_KEY);
  document.getElementById("cwTitleInp").value = `${_mmdd} BTVN (${_innerName})`;
  document.getElementById("cwDescInp").value = 'Các bạn vào link đính kèm, đăng nhập bằng đúng Gmail đã tham gia lớp Google Classroom để làm bài tập về nhà (có thể bấm "Bung ra xem" ở mục Part A để xem lại toàn bộ bài giảng trên lớp, làm Quiz ở phần Vocab List (và luyện nghe với Listening Lab - nếu có) ở đầu trang).';

  SVGS = LESSON_DATA.svgs || {};
  SLIDES = buildSlidesMetaFromData(LESSON_DATA.slides || []);
  UNIT_VOCAB_GROUPS = Array.isArray(LESSON_DATA.vocabGroups) ? LESSON_DATA.vocabGroups : [];
  VOCAB_QUIZ_BANK = Array.isArray(LESSON_DATA.quizBank) ? LESSON_DATA.quizBank : [];
  LOCAL_DICT = LESSON_DATA.localDict || {};
  HW_SECTIONS = Array.isArray(LESSON_DATA.homework) ? LESSON_DATA.homework : [];
  LISTENING_TRACKS = (LESSON_DATA.listeningLab && Array.isArray(LESSON_DATA.listeningLab.tracks)) ? LESSON_DATA.listeningLab.tracks : [];

  if (SLIDES.length) {
    document.getElementById("lessonAccordion").style.display = "block";
    document.getElementById("topPresentBtn").style.display = "inline-block";
    if (LESSON_DATA.partATitle) document.getElementById("partAHeadTitle").textContent = LESSON_DATA.partATitle;
    document.getElementById("presSlideSel").innerHTML = SLIDES.map((s, i) => `<option value="${i}">${i+1}. ${esc(s.title)}</option>`).join("");
    document.getElementById("presCounter").textContent = `1 / ${SLIDES.length}`;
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

  if (recordParam) {
    const recSec = HW_SECTIONS.find(s => String(s.id || "").toLowerCase() === recordParam.toLowerCase() && s.recordTask);
    if (recSec) {
      enterAudioRecordStudio(recSec, qs);
      return;
    }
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
    initHwHighlighter(true);
    try {
      const lastEmail = localStorage.getItem(`hw_last_email_${LESSON_KEY}`);
      if (lastEmail) {
        const raw = localStorage.getItem(`hw_prog_${LESSON_KEY}_${lastEmail}`);
        if (raw) {
          const p = JSON.parse(raw);
          if (p.name) document.getElementById("stuNameInp").value = p.name;
          if (p.email) document.getElementById("stuEmailInp").value = p.email;
          if (p.answers) applyAnswersSnapshot(p.answers);
        }
      }
    } catch (_) {}
    loadHwHighlights();

    document.addEventListener("input", (ev) => {
      if (ev.target && ev.target.closest("#annotNotesLayer, .pa-annot-notes, .pa-pad-notes, #vocabNotebookDrawer, #dictPopover, #vocabQuizOverlay, #vocabListAccordion")) return;
      if (isTeacherPreview) return;
      const em = document.getElementById("stuEmailInp").value.trim().toLowerCase();
      if (em) { try { localStorage.setItem(`hw_last_email_${LESSON_KEY}`, em); } catch (_) {} }
      saveLocalProgress();
    });
    document.addEventListener("change", (ev) => {
      if (ev.target && ev.target.closest("#teacherModal")) return;
      if (!isTeacherPreview) saveLocalProgress();
    });

    try {
      const hStr = String(window.location.hash || "");
      const m = hStr.match(/reviewData=([^&]+)/);
      if (m && m[1]) {
        const binStr = atob(decodeURIComponent(m[1]));
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const obj = JSON.parse(new TextDecoder("utf-8").decode(bytes));
        if (obj && obj.email) renderReviewForTeacher(obj);
      } else {
        const rEmail = (qs.get("reviewEmail") || "").trim().toLowerCase();
        if (rEmail && CLASSROOM_SYNC_URL) {
          fetch(`${CLASSROOM_SYNC_URL}?action=get_progress&email=${encodeURIComponent(rEmail)}&lessonKey=${encodeURIComponent(LESSON_KEY)}&t=${Date.now()}`)
            .then(r => r.json())
            .then(d => { if (d.ok && d.record) renderReviewForTeacher(d.record); })
            .catch(() => {});
        }
      }
    } catch (_) {}
  }

  normalizePresenterTimerPresets();
  paintTimer();
  initAnnotListeners();
  initPaStickyObserver();
  loadHwVocab();
  refreshAllAudioRecordLinks();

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
   DIRECT AUDIO RECORDING LAUNCHER & STANDALONE STUDIO (?record=<hwId>)
   Works cleanly outside Google Sites iframe on GitHub Pages HTTPS
   Sends Base64 audio directly to Google Apps Script (action: "submit_audio")
   ============================================================================ */
let audioRecState = {
  sec: null,
  task: null,
  selectedScope: "all",
  isSubmitted: false,
  revealedIds: {},
  mediaRecorder: null,
  stream: null,
  chunks: [],
  blob: null,
  mimeType: "audio/webm",
  ext: "webm",
  objectUrl: "",
  timerInt: null,
  elapsedSec: 0,
  maxSeconds: 180,
  uploading: false
};

function buildAudioRecordUrl(secId) {
  const base = window.location.href.split("#")[0].split("?")[0];
  const params = new URLSearchParams();
  params.set("id", LESSON_KEY || "11-pronunciation-ending-sounds");
  params.set("record", secId);
  const nameInp = document.getElementById("stuNameInp");
  const emailInp = document.getElementById("stuEmailInp");
  const stuName = (verifiedStudent && verifiedStudent.name) || (nameInp && nameInp.value.trim()) || "";
  const stuEmail = (verifiedStudent && verifiedStudent.email) || (emailInp && emailInp.value.trim().toLowerCase()) || "";
  if (stuName) params.set("name", stuName);
  if (stuEmail) params.set("email", stuEmail);
  if (typeof isHwTranscriptUnlocked === "function" && isHwTranscriptUnlocked()) params.set("sub", "1");
  return `${base}?${params.toString()}`;
}

function refreshAudioRecordLink(secId) {
  const a = document.getElementById(`recLaunchLink-${secId}`);
  if (a) a.setAttribute("href", buildAudioRecordUrl(secId));
  renderAudioSentHint(secId);
}

function refreshAllAudioRecordLinks() {
  (HW_SECTIONS || []).forEach(sec => {
    if (sec && sec.recordTask) refreshAudioRecordLink(sec.id);
  });
}

function renderAudioSentHint(secId) {
  const el = document.getElementById(`recSentHint-${secId}`);
  if (!el) return;
  try {
    const raw = localStorage.getItem(`audio_sent_${LESSON_KEY}_${secId}`);
    if (!raw) { el.innerHTML = ""; return; }
    const info = JSON.parse(raw);
    if (!info || !info.sentAt) { el.innerHTML = ""; return; }
    el.innerHTML = `✅ Đã gửi gần nhất: <b>${esc(info.taskLabel || "")}</b> lúc ${esc(info.sentAt)} — Cô đã nhận được bài trên hệ thống.`;
  } catch (_) {}
}

function fmtRecClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return { mime: "", ext: "webm" };
  }
  const list = [
    { mime: "audio/webm;codecs=opus", ext: "webm" },
    { mime: "audio/mp4", ext: "m4a" },
    { mime: "audio/webm", ext: "webm" },
    { mime: "audio/ogg;codecs=opus", ext: "ogg" }
  ];
  for (const c of list) {
    try {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    } catch (_) {}
  }
  return { mime: "", ext: "webm" };
}

function getRecScopeLabel(scopeVal) {
  const task = audioRecState.task;
  if (!task) return "";
  if (scopeVal === "all") return "Tất cả phần yêu cầu";
  const hit = (task.items || []).find(it => it.id === scopeVal);
  return hit ? hit.label : scopeVal;
}

function setRecScope(scopeVal) {
  audioRecState.selectedScope = scopeVal;
  document.querySelectorAll(".rec-scope-pill").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.scope === scopeVal);
  });
  document.querySelectorAll(".rec-prompt-card").forEach(card => {
    const id = card.dataset.itemId;
    const isHit = (scopeVal === "all") || (id === scopeVal);
    card.classList.toggle("is-selected", isHit);
    card.classList.toggle("is-dim", scopeVal !== "all" && !isHit);
  });
  const selLbl = document.getElementById("recCurrentScopeLbl");
  if (selLbl) selLbl.textContent = getRecScopeLabel(scopeVal);
}

function revealRecClozePrompt(itemId) {
  audioRecState.revealedIds[itemId] = true;
  const hiddenBox = document.getElementById(`recGate-${itemId}`);
  const bodyBox = document.getElementById(`recPromptBody-${itemId}`);
  if (hiddenBox) hiddenBox.style.display = "none";
  if (bodyBox) bodyBox.style.display = "block";
}

function stopRecStream() {
  if (audioRecState.stream) {
    try { audioRecState.stream.getTracks().forEach(t => t.stop()); } catch (_) {}
    audioRecState.stream = null;
  }
}

function clearRecTimer() {
  if (audioRecState.timerInt) {
    clearInterval(audioRecState.timerInt);
    audioRecState.timerInt = null;
  }
}

function setRecStatus(msg, cls) {
  const el = document.getElementById("recStatusLine");
  if (!el) return;
  el.className = "rec-status-line" + (cls ? " " + cls : "");
  el.innerHTML = msg;
}

function updateRecButtonsUi(mode) {
  // mode: "idle" | "recording" | "ready" | "uploading" | "sent"
  const bStart = document.getElementById("recStartBtn");
  const bStop = document.getElementById("recStopBtn");
  const bRedo = document.getElementById("recRedoBtn");
  const bDl = document.getElementById("recDownloadBtn");
  const bSend = document.getElementById("recSendBtn");
  const dot = document.getElementById("recLiveDot");
  const playWrap = document.getElementById("recPlaybackWrap");

  if (dot) dot.classList.toggle("live", mode === "recording");
  if (bStart) {
    bStart.style.display = (mode === "idle") ? "inline-flex" : "none";
    bStart.disabled = false;
  }
  if (bStop) {
    bStop.style.display = (mode === "recording") ? "inline-flex" : "none";
    bStop.disabled = false;
  }
  if (bRedo) {
    bRedo.style.display = (mode === "ready" || mode === "sent") ? "inline-flex" : "none";
    bRedo.disabled = (mode === "uploading");
  }
  if (bDl) {
    bDl.style.display = (mode === "ready" || mode === "sent" || mode === "uploading") ? "inline-flex" : "none";
    bDl.disabled = !audioRecState.blob;
  }
  if (bSend) {
    bSend.style.display = (mode === "ready" || mode === "uploading" || mode === "sent") ? "inline-flex" : "none";
    bSend.disabled = (mode === "uploading" || !audioRecState.blob);
    bSend.textContent = mode === "uploading"
      ? "⏳ Đang gửi cho cô..."
      : (mode === "sent" ? "📤 Gửi lại bản này" : "📤 Gửi bài ghi âm cho cô");
  }
  if (playWrap) {
    playWrap.style.display = (mode === "ready" || mode === "uploading" || mode === "sent") ? "block" : "none";
  }
}

async function startStudioRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
    setRecStatus("⚠️ Trình duyệt này không hỗ trợ ghi âm trực tiếp. Bạn hãy mở link bằng <b>Chrome / Edge / Safari</b> mới nhất (HTTPS) nhé.", "err");
    return;
  }
  try {
    if (audioRecState.objectUrl) {
      URL.revokeObjectURL(audioRecState.objectUrl);
      audioRecState.objectUrl = "";
    }
    audioRecState.blob = null;
    audioRecState.chunks = [];
    audioRecState.elapsedSec = 0;

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioRecState.stream = stream;
    const picked = pickSupportedAudioMime();
    const opts = {};
    if (picked.mime) opts.mimeType = picked.mime;
    opts.audioBitsPerSecond = 32000;

    let recorder;
    try {
      recorder = new MediaRecorder(stream, opts);
    } catch (_) {
      try {
        recorder = picked.mime ? new MediaRecorder(stream, { mimeType: picked.mime }) : new MediaRecorder(stream);
      } catch (__) {
        recorder = new MediaRecorder(stream);
      }
    }

    audioRecState.mediaRecorder = recorder;
    audioRecState.mimeType = recorder.mimeType || picked.mime || "audio/webm";
    audioRecState.ext = /mp4|m4a/i.test(audioRecState.mimeType) ? "m4a" : (/ogg/i.test(audioRecState.mimeType) ? "ogg" : "webm");

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) audioRecState.chunks.push(ev.data);
    };

    recorder.onstop = () => {
      clearRecTimer();
      stopRecStream();
      const finalMime = recorder.mimeType || audioRecState.mimeType || "audio/webm";
      audioRecState.mimeType = finalMime;
      audioRecState.ext = /mp4|m4a/i.test(finalMime) ? "m4a" : (/ogg/i.test(finalMime) ? "ogg" : "webm");
      const blob = new Blob(audioRecState.chunks, { type: finalMime });
      if (blob.size < 400) {
        setRecStatus("⚠️ Bản thu quá ngắn hoặc chưa thu được tiếng. Bạn thử bấm ghi âm lại nhé!", "err");
        updateRecButtonsUi("idle");
        return;
      }
      audioRecState.blob = blob;
      audioRecState.objectUrl = URL.createObjectURL(blob);
      const player = document.getElementById("recAudioPreview");
      if (player) player.src = audioRecState.objectUrl;
      const kb = Math.max(1, Math.round(blob.size / 1024));
      const metaEl = document.getElementById("recFileMeta");
      if (metaEl) metaEl.textContent = `Thời lượng: ${fmtRecClock(audioRecState.elapsedSec)} • Dung lượng: ~${kb >= 1024 ? (kb / 1024).toFixed(1) + " MB" : kb + " KB"} (.${audioRecState.ext})`;
      setRecStatus("🎧 Nghe lại bản thu bên dưới. Nếu ổn rồi thì bấm <b>Gửi bài ghi âm cho cô</b> nhé!", "info");
      updateRecButtonsUi("ready");
    };

    recorder.start(250);
    const clkEl = document.getElementById("recClock");
    if (clkEl) clkEl.textContent = `00:00 / ${fmtRecClock(audioRecState.maxSeconds)}`;
    setRecStatus("🔴 Đang ghi âm... Đọc rõ ràng theo đề bài bên trên, xong bấm <b>Dừng ghi</b>.", "live");
    updateRecButtonsUi("recording");

    clearRecTimer();
    audioRecState.timerInt = setInterval(() => {
      audioRecState.elapsedSec++;
      if (clkEl) clkEl.textContent = `${fmtRecClock(audioRecState.elapsedSec)} / ${fmtRecClock(audioRecState.maxSeconds)}`;
      if (audioRecState.elapsedSec >= audioRecState.maxSeconds) {
        stopStudioRecording();
      }
    }, 1000);
  } catch (err) {
    stopRecStream();
    clearRecTimer();
    const errName = (err && err.name) || "";
    if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
      setRecStatus("⚠️ Trình duyệt chưa được cấp quyền Micro. Hãy bấm biểu tượng ổ khóa 🔒 trên thanh địa chỉ → bật <b>Micro / Microphone</b> rồi tải lại trang.", "err");
    } else if (errName === "NotFoundError") {
      setRecStatus("⚠️ Không tìm thấy micro trên thiết bị này. Bạn kiểm tra lại tai nghe/mic nhé.", "err");
    } else {
      setRecStatus(`⚠️ Không bật được micro: ${esc((err && err.message) || String(err))}`, "err");
    }
    updateRecButtonsUi("idle");
  }
}

function stopStudioRecording() {
  clearRecTimer();
  const r = audioRecState.mediaRecorder;
  if (r && r.state !== "inactive") {
    try { r.stop(); } catch (_) { stopRecStream(); updateRecButtonsUi("idle"); }
  } else {
    stopRecStream();
    updateRecButtonsUi(audioRecState.blob ? "ready" : "idle");
  }
}

function resetStudioRecording() {
  clearRecTimer();
  stopRecStream();
  if (audioRecState.objectUrl) {
    URL.revokeObjectURL(audioRecState.objectUrl);
    audioRecState.objectUrl = "";
  }
  audioRecState.blob = null;
  audioRecState.chunks = [];
  audioRecState.elapsedSec = 0;
  const clkEl = document.getElementById("recClock");
  if (clkEl) clkEl.textContent = `00:00 / ${fmtRecClock(audioRecState.maxSeconds)}`;
  const player = document.getElementById("recAudioPreview");
  if (player) player.removeAttribute("src");
  setRecStatus("Sẵn sàng ghi âm bản mới. Chọn phần cần thu rồi bấm <b>Bắt đầu ghi âm</b>.", "");
  updateRecButtonsUi("idle");
}

function downloadStudioRecording() {
  if (!audioRecState.blob) return;
  const nameInp = document.getElementById("recStuName");
  const rawName = (nameInp && nameInp.value.trim()) || "HocSinh";
  const safeName = rawName.replace(/[^a-zA-Z0-9À-ỹ _-]/g, "").trim().replace(/\s+/g, "_") || "HocSinh";
  const scopeSlug = (audioRecState.selectedScope || "all").replace(/[^a-zA-Z0-9_-]/g, "");
  const fileName = `${LESSON_KEY}_${audioRecState.sec.id}_${scopeSlug}_${safeName}.${audioRecState.ext}`;
  const url = audioRecState.objectUrl || URL.createObjectURL(audioRecState.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function blobToBase64Data(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error || new Error("Không đọc được file ghi âm."));
    reader.readAsDataURL(blob);
  });
}

async function sendStudioRecording() {
  if (audioRecState.uploading || !audioRecState.blob) return;
  const nameInp = document.getElementById("recStuName");
  const emailInp = document.getElementById("recStuEmail");
  const name = nameInp ? nameInp.value.trim() : "";
  const email = emailInp ? emailInp.value.trim().toLowerCase() : "";

  if (!name) {
    setRecStatus("⚠️ Vui lòng nhập <b>Họ tên</b> của bạn trước khi gửi bài ghi âm.", "err");
    if (nameInp) nameInp.focus();
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setRecStatus("⚠️ Vui lòng nhập đúng <b>Gmail lớp Google Classroom</b> để cô biết bài của ai.", "err");
    if (emailInp) emailInp.focus();
    return;
  }
  if (!CLASSROOM_SYNC_URL) {
    setRecStatus("⚠️ Chưa có đường dẫn máy chủ nhận bài. Bạn hãy bấm <b>Tải file về máy</b> để giữ file tạm nhé.", "err");
    return;
  }

  // Remember info for next recording in same lesson
  try {
    localStorage.setItem(`hw_last_email_${LESSON_KEY}`, email);
    localStorage.setItem(`rec_profile_${LESSON_KEY}`, JSON.stringify({ name, email }));
  } catch (_) {}

  audioRecState.uploading = true;
  updateRecButtonsUi("uploading");
  setRecStatus("⏳ Đang lưu và gửi bài ghi âm cho cô — vui lòng giữ tab mở vài giây...", "info");

  try {
    const audioBase64 = await blobToBase64Data(audioRecState.blob);
    const scopeLbl = getRecScopeLabel(audioRecState.selectedScope);
    const taskTitle = `${audioRecState.sec.shortLabel || audioRecState.sec.id.toUpperCase()} — ${scopeLbl}`;
    const res = await fetch(CLASSROOM_SYNC_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "submit_audio",
        lessonKey: LESSON_KEY,
        taskId: `${audioRecState.sec.id}-${audioRecState.selectedScope}`,
        taskTitle,
        name,
        email,
        mimeType: audioRecState.mimeType,
        audioBase64
      })
    });
    const data = await res.json();
    if (!data || !data.ok) {
      throw new Error((data && data.error) || "Máy chủ chưa bật action submit_audio (kiểm tra đã Deploy New version trên Apps Script chưa).");
    }

    const nowVn = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    try {
      localStorage.setItem(`audio_sent_${LESSON_KEY}_${audioRecState.sec.id}`, JSON.stringify({
        sentAt: nowVn,
        taskLabel: taskTitle,
        fileUrl: data.fileUrl || ""
      }));
    } catch (_) {}

    setRecStatus(
      `✅ <b>Đã gửi bài ghi âm thành công lúc ${esc(nowVn)}!</b> (${esc(taskTitle)})<br><span>Cô đã nhận được bài trong trang chấm bài và sẽ gửi nhận xét qua email cho bạn. Bạn có thể thu thêm mục khác hoặc đóng tab này để quay lại.</span>`,
      "ok"
    );
    updateRecButtonsUi("sent");
    renderStudioSentBanner();
  } catch (err) {
    setRecStatus(
      `⚠️ Gửi chưa thành công: ${esc((err && err.message) || String(err))}<br><span>Đừng lo, bản thu vẫn còn nguyên! Bạn thử bấm <b>Gửi lại</b> hoặc bấm <b>Tải file về máy</b> để dự phòng.</span>`,
      "err"
    );
    updateRecButtonsUi("ready");
  } finally {
    audioRecState.uploading = false;
  }
}

function renderStudioSentBanner() {
  const box = document.getElementById("recStudioSentBanner");
  if (!box || !audioRecState.sec) return;
  try {
    const raw = localStorage.getItem(`audio_sent_${LESSON_KEY}_${audioRecState.sec.id}`);
    if (!raw) { box.style.display = "none"; return; }
    const info = JSON.parse(raw);
    if (!info || !info.sentAt) { box.style.display = "none"; return; }
    box.style.display = "block";
    box.innerHTML = `✅ Lần gửi gần nhất: <b>${esc(info.taskLabel || "")}</b> lúc ${esc(info.sentAt)} — Bài thu âm đã được lưu cho cô chấm &amp; gửi nhận xét.`;
  } catch (_) {
    box.style.display = "none";
  }
}

function enterAudioRecordStudio(sec, qs) {
  const task = sec.recordTask || {};
  const maxSec = Number(task.maxSeconds || 180);
  const subFromUrl = qs.get("sub") === "1";
  const isSub = subFromUrl || (typeof isHwTranscriptUnlocked === "function" && isHwTranscriptUnlocked());

  audioRecState.sec = sec;
  audioRecState.task = task;
  audioRecState.maxSeconds = maxSec;
  audioRecState.isSubmitted = isSub;
  audioRecState.selectedScope = "all";
  audioRecState.revealedIds = {};

  document.body.classList.add("record-studio-mode");
  document.title = `${task.title || "Thu âm"} | Pre-IELTS Corner`;

  // Hide regular lesson UI modules cleanly (no edits to lesson.html required!)
  ["lessonAccordion", "vocabListAccordion", "listeningLabAccordion", "hwModuleRoot",
   "vocabNotebookFab", "vocabNotebookDrawer", "vnMiniToast",
   "topPresentBtn", "topListenBtn", "topQuizBtn", "topStuBadge", "saveStateBadge", "topAssignBtn", "topTrackerBtn"
  ].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  });

  // Add subtle studio badge in topbar right
  const tbRight = document.querySelector(".top-bar .tb-right");
  if (tbRight && !document.getElementById("recModePill")) {
    const pill = document.createElement("span");
    pill.id = "recModePill";
    pill.className = "stu-pill";
    pill.textContent = "🎙️ Chế độ thu âm";
    tbRight.appendChild(pill);
  }

  // Resolve pre-filled student name & email (URL > rec_profile > hw_last_email)
  let initName = (qs.get("name") || "").trim();
  let initEmail = (qs.get("email") || "").trim().toLowerCase();
  if (!initName || !initEmail) {
    try {
      const rp = JSON.parse(localStorage.getItem(`rec_profile_${LESSON_KEY}`) || "{}");
      if (!initName && rp.name) initName = rp.name;
      if (!initEmail && rp.email) initEmail = rp.email;
    } catch (_) {}
  }
  if (!initEmail) {
    try { initEmail = (localStorage.getItem(`hw_last_email_${LESSON_KEY}`) || "").trim().toLowerCase(); } catch (_) {}
  }
  if (!initName && initEmail) {
    try {
      const p = JSON.parse(localStorage.getItem(`hw_prog_${LESSON_KEY}_${initEmail}`) || "{}");
      if (p.name) initName = p.name;
    } catch (_) {}
  }

  // Build prompt cards HTML
  const items = Array.isArray(task.items) ? task.items : [];
  const promptCardsHtml = items.map(it => {
    const gated = Boolean(it.requiresClozeReveal) && !isSub;
    const ttsBtn = it.fullTextTts
      ? `<button type="button" class="pron-mini-tts" data-tts="${esc(it.fullTextTts)}" onclick="speakEnglish(this.dataset.tts)">🔊 Nghe mẫu cả đoạn</button>`
      : "";
    const sampleBlock = it.sampleText
      ? `<div class="rec-sample-box"><b>Mẫu tham khảo:</b> <i>"${esc(it.sampleText)}"</i> <button type="button" class="pron-mini-tts" data-tts="${esc(it.sampleTts || it.sampleText)}" onclick="speakEnglish(this.dataset.tts)">🔊 Nghe câu mẫu</button></div>`
      : "";
    const gateHtml = gated
      ? `<div class="rec-cloze-gate" id="recGate-${esc(it.id)}">
           <div>💡 Bạn nên hoàn thành 5 ô điền từ ở trang bài tập rồi bấm <b>Nộp bài</b> trước để tự kiểm tra. Khi đã sẵn sàng đọc to để thu âm, bấm nút bên dưới:</div>
           <button type="button" class="rec-reveal-btn" onclick="revealRecClozePrompt('${esc(it.id)}')">👁️ Hiện đầy đủ đoạn văn để đọc</button>
         </div>`
      : "";
    return `
      <article class="rec-prompt-card is-selected" data-item-id="${esc(it.id)}" onclick="if(!event.target.closest('button, a')) setRecScope('${esc(it.id)}')">
        <div class="rec-prompt-head">
          <div class="rec-prompt-title">${esc(it.label || "")}</div>
          ${it.badge ? `<span class="rec-prompt-badge">${esc(it.badge)}</span>` : ""}
        </div>
        ${it.hint ? `<div class="rec-prompt-hint">${esc(it.hint)}</div>` : ""}
        ${gateHtml}
        <div class="rec-prompt-body" id="recPromptBody-${esc(it.id)}" style="${gated ? "display:none;" : ""}">
          <div class="rec-prompt-text">${it.html || ""}</div>
          ${ttsBtn ? `<div style="margin-top:8px;">${ttsBtn}</div>` : ""}
          ${sampleBlock}
        </div>
      </article>
    `;
  }).join("");

  const scopePillsHtml = [
    `<button type="button" class="rec-scope-pill active" data-scope="all" onclick="setRecScope('all')">📌 Tất cả (Bài đọc + 1 đề nói)</button>`,
    ...items.map(it => `<button type="button" class="rec-scope-pill" data-scope="${esc(it.id)}" onclick="setRecScope('${esc(it.id)}')">${esc(it.shortLabel || it.label)}</button>`)
  ].join("");

  const glossHtml = (sec.glossary && sec.glossary.length)
    ? `<div class="glossary-strip" style="margin-top:12px;"><strong class="gl-tag">GLOSSARY:</strong> ${renderGlossaryHtml(sec.glossary)}</div>`
    : "";

  const backHref = (LESSON_DATA && LESSON_DATA.publicUrl)
    ? LESSON_DATA.publicUrl
    : (window.location.href.split("#")[0].split("?")[0] + "?id=" + encodeURIComponent(LESSON_KEY));

  // Mount container dynamically inside .page-wrap
  let root = document.getElementById("audioRecordStudioRoot");
  if (!root) {
    root = document.createElement("div");
    root.id = "audioRecordStudioRoot";
    const host = document.getElementById("bootErrorHost");
    if (host && host.parentNode) host.parentNode.insertBefore(root, host.nextSibling);
    else (document.querySelector(".page-wrap") || document.body).appendChild(root);
  }

  root.innerHTML = `
    <div class="rec-studio-wrap">
      <div class="rec-studio-head">
        <div>
          <h2 class="rec-studio-title">${esc(task.title || sec.title)}</h2>
          <div class="rec-studio-sub">${task.intro || "Xem kỹ đề bài bên dưới, bấm Ghi âm, nghe lại rồi bấm Gửi cho cô."}</div>
        </div>
        <a class="rec-back-btn" href="${esc(backHref)}" onclick="if(window.opener){window.close();return false;}">← Về trang bài tập</a>
      </div>

      <div class="rec-sent-banner" id="recStudioSentBanner" style="display:none;"></div>

      <section class="rec-panel">
        <div class="rec-panel-hd">1. Thông tin học sinh (để cô biết bài của ai)</div>
        <div class="rec-stu-grid">
          <div class="rec-field">
            <label for="recStuName">Họ tên học sinh:</label>
            <input id="recStuName" class="auth-inp" type="text" value="${esc(initName)}" placeholder="Ví dụ: Nguyễn Minh Anh" />
          </div>
          <div class="rec-field">
            <label for="recStuEmail">Gmail lớp Google Classroom:</label>
            <input id="recStuEmail" class="auth-inp" type="email" value="${esc(initEmail)}" placeholder="tenban@gmail.com" />
          </div>
        </div>
      </section>

      <section class="rec-panel">
        <div class="rec-panel-hd">2. ${esc(task.promptTitle || "Đề bài & Nội dung cần thu âm")}</div>
        <div class="rec-scope-row">${scopePillsHtml}</div>
        <div class="rec-prompts-list">${promptCardsHtml}</div>
        ${glossHtml}
      </section>

      <section class="rec-panel rec-console-panel">
        <div class="rec-panel-hd">
          <span>3. Bảng thu âm</span>
          <span class="rec-cur-scope">Đang chọn: <b id="recCurrentScopeLbl">${esc(getRecScopeLabel("all"))}</b></span>
        </div>

        <div class="rec-meter-row">
          <span class="rec-live-dot" id="recLiveDot"></span>
          <span class="rec-clock" id="recClock">00:00 / ${fmtRecClock(maxSec)}</span>
          <span class="rec-file-meta" id="recFileMeta">Tối đa ${Math.round(maxSec / 60)} phút / lần thu</span>
        </div>

        <div class="rec-controls-row">
          <button type="button" class="rec-btn start" id="recStartBtn" onclick="startStudioRecording()">● Bắt đầu ghi âm</button>
          <button type="button" class="rec-btn stop" id="recStopBtn" style="display:none;" onclick="stopStudioRecording()">■ Dừng ghi</button>
          <button type="button" class="rec-btn redo" id="recRedoBtn" style="display:none;" onclick="resetStudioRecording()">↺ Thu lại</button>
          <button type="button" class="rec-btn dl" id="recDownloadBtn" style="display:none;" onclick="downloadStudioRecording()">⬇ Tải file về máy</button>
          <button type="button" class="rec-btn send" id="recSendBtn" style="display:none;" onclick="sendStudioRecording()">📤 Gửi bài ghi âm cho cô</button>
        </div>

        <div id="recPlaybackWrap" class="rec-playback-wrap" style="display:none;">
          <audio id="recAudioPreview" controls preload="metadata"></audio>
        </div>

        <div class="rec-status-line" id="recStatusLine">
          Kiểm tra micro rồi bấm <b>Bắt đầu ghi âm</b> — đọc xong bấm <b>Dừng ghi</b> để nghe lại trước khi gửi.
        </div>
      </section>
    </div>
  `;

  renderStudioSentBanner();
}



/* ============================================================================
   ROBUST AUDIO PRELOADER (fetch -> ArrayBuffer -> Blob URL + retry)
   Prevents mid-track stalls on weak Wi-Fi during Zoom/in-class playback
   ============================================================================ */
const AUDIO_BLOB_CACHE = {};      // origSrc -> { url, size, mimeType }
const AUDIO_FETCH_INFLIGHT = {};  // origSrc -> Promise
const AUDIO_PRELOAD_STATE = {
  classTotal: 0,
  classDone: 0,
  classFailed: 0,
  classRunning: false,
  llTotal: 0,
  llDone: 0,
  llFailed: 0,
  llRunning: false
};

function guessAudioMime(rawUrl, serverMime) {
  if (serverMime && /^audio\//i.test(serverMime)) return serverMime.split(";")[0].trim();
  const low = String(rawUrl || "").toLowerCase().split("?")[0];
  if (low.endsWith(".m4a") || low.endsWith(".mp4")) return "audio/mp4";
  if (low.endsWith(".ogg")) return "audio/ogg";
  if (low.endsWith(".wav")) return "audio/wav";
  if (low.endsWith(".webm")) return "audio/webm";
  return "audio/mpeg";
}

function resolveAudioSrc(rawSrc) {
  if (!rawSrc) return "";
  return (AUDIO_BLOB_CACHE[rawSrc] && AUDIO_BLOB_CACHE[rawSrc].url) || rawSrc;
}

function renderAudioTag(rawSrc, extraAttrs, fallbackText) {
  if (!rawSrc) return "";
  const resolved = resolveAudioSrc(rawSrc);
  const attrs = extraAttrs ? " " + extraAttrs.trim() : "";
  return `<audio controls preload="metadata" data-orig-src="${esc(rawSrc)}" src="${esc(resolved)}"${attrs}>${esc(fallbackText || "")}</audio>`;
}

function upgradeDomAudioElements() {
  document.querySelectorAll("audio[data-orig-src]").forEach(el => {
    const orig = el.getAttribute("data-orig-src") || "";
    const cached = AUDIO_BLOB_CACHE[orig];
    if (!cached || !cached.url) return;
    if (el.getAttribute("src") === cached.url) return;
    if (el.paused && (!el.currentTime || el.currentTime === 0)) {
      el.setAttribute("src", cached.url);
      try { el.load(); } catch (_) {}
    } else if (!el.dataset.pendingBlobSwap) {
      el.dataset.pendingBlobSwap = "1";
      el.addEventListener("ended", () => {
        delete el.dataset.pendingBlobSwap;
        if (AUDIO_BLOB_CACHE[orig]) {
          el.setAttribute("src", AUDIO_BLOB_CACHE[orig].url);
          try { el.load(); } catch (_) {}
        }
      }, { once: true });
    }
  });
}

function preloadSingleAudio(rawSrc, maxRetries = 3) {
  if (!rawSrc || /^blob:|^data:/i.test(rawSrc)) return Promise.resolve(true);
  if (AUDIO_BLOB_CACHE[rawSrc]) return Promise.resolve(true);
  if (AUDIO_FETCH_INFLIGHT[rawSrc]) return AUDIO_FETCH_INFLIGHT[rawSrc];

  const p = (async () => {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const sep = rawSrc.includes("?") ? "&" : "?";
        const fetchUrl = attempt === 0 ? rawSrc : `${rawSrc}${sep}retry=${Date.now()}_${attempt}`;
        const res = await fetch(fetchUrl, attempt === 0 ? {} : { cache: "reload" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const expectedLen = Number(res.headers.get("content-length") || 0);
        const ab = await res.arrayBuffer();
        if (!ab || ab.byteLength < 512) throw new Error("Empty/short audio response");
        if (expectedLen > 0 && ab.byteLength < expectedLen) throw new Error("Truncated audio stream");
        const mimeType = guessAudioMime(rawSrc, res.headers.get("content-type") || "");
        const blob = new Blob([ab], { type: mimeType });
        const url = URL.createObjectURL(blob);
        AUDIO_BLOB_CACHE[rawSrc] = { url, size: ab.byteLength, mimeType };
        upgradeDomAudioElements();
        return true;
      } catch (_) {
        if (attempt < maxRetries - 1) {
          await new Promise(r => setTimeout(r, 900 * (attempt + 1)));
        }
      }
    }
    return false;
  })().finally(() => {
    delete AUDIO_FETCH_INFLIGHT[rawSrc];
  });

  AUDIO_FETCH_INFLIGHT[rawSrc] = p;
  return p;
}

function getClassAudioUrls() {
  const urls = new Set();
  ((LESSON_DATA && LESSON_DATA.slides) || []).forEach(s => {
    if (s && s.audio) urls.add(String(s.audio).trim());
  });
  (LISTENING_TRACKS || []).forEach(t => {
    if (t && t.audio && (t.scope || "class").toLowerCase() === "class") {
      urls.add(String(t.audio).trim());
    }
  });
  return Array.from(urls).filter(Boolean);
}

function getAllListeningLabAudioUrls() {
  const urls = new Set();
  (LISTENING_TRACKS || []).forEach(t => {
    if (t && t.audio) urls.add(String(t.audio).trim());
  });
  return Array.from(urls).filter(Boolean);
}

function getClassAudioBtnLabel(compact = false) {
  const urls = getClassAudioUrls();
  if (!urls.length) return "";
  const st = AUDIO_PRELOAD_STATE;
  const done = urls.filter(u => Boolean(AUDIO_BLOB_CACHE[u])).length;
  if (compact) {
    if (st.classRunning) return `⏳ Audio (${done}/${urls.length})`;
    if (done === urls.length) return `✓ Audio (${done}/${urls.length})`;
    if (st.classFailed > 0) return `⚠️ Audio (${done}/${urls.length})`;
    return `📥 Audio (${done}/${urls.length})`;
  }
  if (st.classRunning) return `⏳ Tải audio (${done}/${urls.length})...`;
  if (done === urls.length) return `✓ Audio (${done}/${urls.length})`;
  if (st.classFailed > 0) return `⚠️ Thử lại audio (${done}/${urls.length})`;
  return `📥 Tải audio (${done}/${urls.length})`;
}

function getLlAudioBtnLabel() {
  const urls = getAllListeningLabAudioUrls();
  if (!urls.length) return "";
  const st = AUDIO_PRELOAD_STATE;
  const done = urls.filter(u => Boolean(AUDIO_BLOB_CACHE[u])).length;
  if (st.llRunning) return `⏳ Đang tải (${done}/${urls.length})...`;
  if (done === urls.length) return `✓ Đã tải hết (${done}/${urls.length})`;
  if (st.llFailed > 0) return `⚠️ Thử lại (${done}/${urls.length})`;
  return `📥 Tải sẵn audio (${done}/${urls.length})`;
}

function updateAllAudioPreloadButtons() {
  const classUrls = getClassAudioUrls();
  const classDone = classUrls.filter(u => Boolean(AUDIO_BLOB_CACHE[u])).length;
  const classLbl = getClassAudioBtnLabel();
  const classCls = AUDIO_PRELOAD_STATE.classRunning
    ? "loading"
    : (classUrls.length && classDone === classUrls.length ? "ready" : (AUDIO_PRELOAD_STATE.classFailed > 0 ? "err" : ""));

  const paBtn = document.getElementById("paAudioPreloadBtn");
  if (paBtn) {
    if (!classUrls.length) paBtn.style.display = "none";
    else {
      paBtn.style.display = "inline-flex";
      paBtn.textContent = classLbl;
      paBtn.classList.remove("audio-ready", "audio-loading", "audio-err");
      if (classCls) paBtn.classList.add("audio-" + classCls);
    }
  }

  const presBtn = document.getElementById("presAudioPreloadBtn");
  if (presBtn) {
    if (!classUrls.length) presBtn.style.display = "none";
    else {
      presBtn.style.display = "inline-flex";
      presBtn.textContent = getClassAudioBtnLabel(true);
      presBtn.classList.remove("ready", "loading", "err");
      if (classCls) presBtn.classList.add(classCls);
    }
  }

  const llBtn = document.getElementById("llAudioPreloadBtn");
  if (llBtn) {
    const llUrls = getAllListeningLabAudioUrls();
    const llDone = llUrls.filter(u => Boolean(AUDIO_BLOB_CACHE[u])).length;
    llBtn.textContent = getLlAudioBtnLabel();
    llBtn.classList.remove("ready", "loading", "err");
    if (AUDIO_PRELOAD_STATE.llRunning) llBtn.classList.add("loading");
    else if (llUrls.length && llDone === llUrls.length) llBtn.classList.add("ready");
    else if (AUDIO_PRELOAD_STATE.llFailed > 0) llBtn.classList.add("err");
  }
}

async function runAudioPreloadQueue(urls, statePrefix, forceRetry) {
  const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
  if (!uniqueUrls.length) return;
  const runKey = statePrefix + "Running";
  const failKey = statePrefix + "Failed";
  const doneKey = statePrefix + "Done";
  const totalKey = statePrefix + "Total";
  if (AUDIO_PRELOAD_STATE[runKey]) return;

  const pending = uniqueUrls.filter(u => !AUDIO_BLOB_CACHE[u]);
  if (!pending.length) {
    AUDIO_PRELOAD_STATE[totalKey] = uniqueUrls.length;
    AUDIO_PRELOAD_STATE[doneKey] = uniqueUrls.length;
    AUDIO_PRELOAD_STATE[failKey] = 0;
    upgradeDomAudioElements();
    updateAllAudioPreloadButtons();
    return;
  }

  if (!forceRetry && AUDIO_PRELOAD_STATE[failKey] > 0) return;

  AUDIO_PRELOAD_STATE[runKey] = true;
  AUDIO_PRELOAD_STATE[totalKey] = uniqueUrls.length;
  AUDIO_PRELOAD_STATE[failKey] = 0;
  updateAllAudioPreloadButtons();

  let cursor = 0;
  let failed = 0;
  const worker = async () => {
    while (cursor < pending.length) {
      const idx = cursor++;
      const ok = await preloadSingleAudio(pending[idx], 3);
      if (!ok) failed++;
      AUDIO_PRELOAD_STATE[doneKey] = uniqueUrls.filter(u => Boolean(AUDIO_BLOB_CACHE[u])).length;
      updateAllAudioPreloadButtons();
    }
  };

  await Promise.all([worker(), worker()]);
  AUDIO_PRELOAD_STATE[runKey] = false;
  AUDIO_PRELOAD_STATE[failKey] = failed;
  AUDIO_PRELOAD_STATE[doneKey] = uniqueUrls.filter(u => Boolean(AUDIO_BLOB_CACHE[u])).length;
  updateAllAudioPreloadButtons();
}

function preloadClassAudios(forceRetry = false) {
  return runAudioPreloadQueue(getClassAudioUrls(), "class", forceRetry);
}

function preloadAllListeningLabAudios(forceRetry = true) {
  return runAudioPreloadQueue(getAllListeningLabAudioUrls(), "ll", forceRetry);
}

function ensurePresenterAudioPill() {
  const urls = getClassAudioUrls();
  if (!urls.length) return;
  const bar = document.querySelector("#presenterOverlay .pres-topbar .pres-nav");
  if (!bar || document.getElementById("presAudioPreloadBtn")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "presAudioPreloadBtn";
  btn.className = "pres-audio-pill";
  btn.title = "Tải toàn bộ audio bài giảng vào bộ nhớ RAM để tránh ngắt quãng";
  btn.onclick = () => preloadClassAudios(true);
  btn.textContent = getClassAudioBtnLabel(true);
  bar.appendChild(btn);
  updateAllAudioPreloadButtons();
}


/* ============================================================================
   PART A SCROLL-MODE ANNOTATION, HIDEABLE BAR, INDEPENDENT PIXEL SCRATCHPAD
   & PRESENTER SIDE/BOTTOM SCRATCHPAD (SHARES slideAnnotations[idx])
   ============================================================================ */
let paAnnotBarOpen = false;
let paBarHidden = false;
let paAnnotTool = "cursor";
let paAnnotColor = "#d32f2f";
let paAnnotHlColor = "#fbc02d";
let paAnnotSizeLvl = 2;
let paActiveSlideIdx = 0;
let paDrawingState = null;
let paResizeObs = null;
let paTopbarObs = null;
let paAnnotLoaded = false;
let paSaveTimer = null;
let paToolToastTimer = null;
let paClearAllArmed = false, paClearAllTimer = null;
const paClearSecArmed = {};

let presPadPosMode = "none"; // "none" | "right" | "bottom"
let presPadClearArmed = false, presPadClearTimer = null;
const padDrawingState = {};  // key -> { slideIdx, mode, stroke }

const TOOL_LABELS = {
  cursor: "🖱️ Con trỏ (V)",
  pen: "✏️ Bút vẽ (P)",
  highlighter: "🖍️ Highlight chữ (H)",
  line: "📏 Kẻ thẳng (L)",
  text: "🔤 Gõ chữ (T)",
  vocab: "📖 Tra từ → Sổ (D)",
  eraser: "🧽 Tẩy (E)"
};
function formatAnnotToolLabel(tool, forPresenter) {
  if (forPresenter && tool === "vocab") return "📖 Tra từ & ghim (D)";
  return TOOL_LABELS[tool] || tool;
}

function showPaToolToast(msg) {
  let el = document.getElementById("paToolToast");
  if (!el) {
    el = document.createElement("div");
    el.id = "paToolToast";
    el.className = "pa-tool-toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  if (paToolToastTimer) clearTimeout(paToolToastTimer);
  paToolToastTimer = setTimeout(() => el.classList.remove("show"), 1550);
}

function paAnnotStorageKey() {
  return `pa_annot_${LESSON_KEY}`;
}

function ensurePaAnnotationsLoaded() {
  if (paAnnotLoaded) return;
  paAnnotLoaded = true;
  try {
    const savedPos = localStorage.getItem("preielts_pres_pad_pos");
    if (savedPos === "right" || savedPos === "bottom" || savedPos === "none") {
      presPadPosMode = savedPos;
    }
  } catch (_) {}
  try {
    const raw = localStorage.getItem(paAnnotStorageKey());
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object") return;
    Object.keys(obj).forEach(k => {
      const idx = Number(k);
      if (isNaN(idx) || idx < 0) return;
      const saved = obj[k];
      if (!saved || typeof saved !== "object") return;
      slideAnnotations[idx] = {
        strokes: Array.isArray(saved.strokes) ? saved.strokes : [],
        notes: Array.isArray(saved.notes) ? saved.notes : [],
        vocab: Array.isArray(saved.vocab) ? saved.vocab : [],
        padStrokes: Array.isArray(saved.padStrokes) ? saved.padStrokes : [],
        padNotes: Array.isArray(saved.padNotes) ? saved.padNotes : [],
        padH: typeof saved.padH === "number" ? Math.max(0, Math.min(1600, saved.padH)) : 0,
        padW: typeof saved.padW === "number" ? Math.max(260, Math.min(720, saved.padW)) : 390,
        padCollapsed: Boolean(saved.padCollapsed),
        padStyle: saved.padStyle || "dots",
        refW: saved.refW || 0,
        refH: saved.refH || 0,
        undoStack: []
      };
    });
  } catch (_) {}
}

function scheduleSavePaAnnot() {
  if (paSaveTimer) clearTimeout(paSaveTimer);
  paSaveTimer = setTimeout(() => {
    try {
      const out = {};
      Object.keys(slideAnnotations).forEach(k => {
        const a = slideAnnotations[k];
        if (!a) return;
        const hasAny = (a.strokes && a.strokes.length) || (a.notes && a.notes.length)
          || (a.vocab && a.vocab.length) || (a.padStrokes && a.padStrokes.length)
          || (a.padNotes && a.padNotes.length) || (a.padH > 0);
        if (!hasAny) return;
        out[k] = {
          strokes: a.strokes || [],
          notes: a.notes || [],
          vocab: a.vocab || [],
          padStrokes: a.padStrokes || [],
          padNotes: a.padNotes || [],
          padH: a.padH || 0,
          padW: a.padW || 390,
          padCollapsed: Boolean(a.padCollapsed),
          padStyle: a.padStyle || "dots",
          refW: a.refW || 0,
          refH: a.refH || 0
        };
      });
      if (Object.keys(out).length) localStorage.setItem(paAnnotStorageKey(), JSON.stringify(out));
      else localStorage.removeItem(paAnnotStorageKey());
    } catch (_) {}
  }, 260);
}

/* ---------- Shared Pixel-Space Scratchpad Renderer & Drawer ---------- */
function computePadInnerSize(ann, baseW, baseH) {
  let maxX = Math.max(120, Math.round(baseW || 360));
  let maxY = Math.max(120, Math.round(baseH || 220));
  (ann.padStrokes || []).forEach(st => {
    (st.pts || []).forEach(pt => {
      if (pt[0] + 36 > maxX) maxX = Math.ceil(pt[0] + 36);
      if (pt[1] + 36 > maxY) maxY = Math.ceil(pt[1] + 36);
    });
  });
  (ann.padNotes || []).forEach(n => {
    if ((n.x || 0) + 190 > maxX) maxX = Math.ceil((n.x || 0) + 190);
    if ((n.y || 0) + 64 > maxY) maxY = Math.ceil((n.y || 0) + 64);
  });
  return { w: maxX, h: maxY };
}

function drawPadStrokeOnCtx(ctx, st) {
  if (!st || !st.pts || !st.pts.length) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = st.color || "#d32f2f";
  ctx.globalAlpha = st.tool === "highlighter" ? 0.34 : 1;
  ctx.lineWidth = Math.max(1.5, Number(st.px || 3.5));
  ctx.beginPath();
  if (st.tool === "line" && st.pts.length >= 2) {
    ctx.moveTo(st.pts[0][0], st.pts[0][1]);
    ctx.lineTo(st.pts[st.pts.length - 1][0], st.pts[st.pts.length - 1][1]);
  } else {
    ctx.moveTo(st.pts[0][0], st.pts[0][1]);
    for (let i = 1; i < st.pts.length; i++) ctx.lineTo(st.pts[i][0], st.pts[i][1]);
    if (st.pts.length === 1) ctx.lineTo(st.pts[0][0] + 0.5, st.pts[0][1] + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

function renderPadStrokesToDataUrl(padStrokes, w, h) {
  if (!padStrokes || !padStrokes.length) return "";
  const cw = Math.max(120, Math.round(w || 400));
  const ch = Math.max(120, Math.round(h || 220));
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const ctx = c.getContext("2d");
  padStrokes.forEach(st => drawPadStrokeOnCtx(ctx, st));
  return c.toDataURL("image/png");
}

function erasePadStrokeNear(idx, px, py) {
  const data = getSlideAnnot(idx);
  const threshold = 16;
  for (let i = data.padStrokes.length - 1; i >= 0; i--) {
    const st = data.padStrokes[i];
    const pts = st.pts || [];
    let hit = false;
    if (st.tool === "line" && pts.length >= 2) {
      const x1 = pts[0][0], y1 = pts[0][1];
      const x2 = pts[pts.length - 1][0], y2 = pts[pts.length - 1][1];
      const dx = x2 - x1, dy = y2 - y1;
      const lenSq = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
      const dist = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
      if (dist <= threshold + (st.px * 0.5)) hit = true;
    } else {
      for (let j = 0; j < pts.length; j++) {
        if (Math.hypot(px - pts[j][0], py - pts[j][1]) <= threshold + (st.px * 0.45)) {
          hit = true; break;
        }
      }
    }
    if (hit) {
      const removed = data.padStrokes.splice(i, 1)[0];
      data.undoStack.push({ type: "pad_erase_stroke", item: removed, index: i });
      scheduleSavePaAnnot();
      return true;
    }
  }
  return false;
}

function paintPadCanvasAndNotes(idx, innerEl, canvasEl, notesEl, scrollEl, drawKey, isPresenter) {
  if (!innerEl || !canvasEl || !notesEl) return;
  const ann = getSlideAnnot(idx);
  const baseW = (scrollEl && scrollEl.clientWidth) ? scrollEl.clientWidth : (isPresenter ? (ann.padW || 390) : 900);
  const baseH = (scrollEl && scrollEl.clientHeight) ? scrollEl.clientHeight : Math.max(200, ann.padH || 240);
  const sz = computePadInnerSize(ann, baseW, baseH);

  innerEl.style.width = sz.w + "px";
  innerEl.style.height = sz.h + "px";
  innerEl.setAttribute("data-pad-style", ann.padStyle || "dots");

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvasEl.width !== Math.round(sz.w * dpr) || canvasEl.height !== Math.round(sz.h * dpr)) {
    canvasEl.width = Math.round(sz.w * dpr);
    canvasEl.height = Math.round(sz.h * dpr);
  }
  canvasEl.style.width = sz.w + "px";
  canvasEl.style.height = sz.h + "px";

  const ctx = canvasEl.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, sz.w, sz.h);
  (ann.padStrokes || []).forEach(st => drawPadStrokeOnCtx(ctx, st));
  const curDraw = padDrawingState[drawKey];
  if (curDraw && curDraw.slideIdx === idx && curDraw.stroke) drawPadStrokeOnCtx(ctx, curDraw.stroke);

  notesEl.innerHTML = "";
  (ann.padNotes || []).forEach((n, nIdx) => {
    const box = document.createElement("div");
    box.className = "annot-note";
    const initX = Math.round(n.x || 12);
    const initY = Math.round(Math.max(12, n.y || 24));
    box.style.left = initX + "px";
    box.style.top = initY + "px";
    if (!n.fontSize) n.fontSize = 14.5;
    syncNoteBarFlip(box, initY);
    syncNoteEmptyState(box, n.text);

    const ta = document.createElement("textarea");
    ta.className = "annot-note-ta";
    ta.rows = 1;
    ta.spellcheck = false;
    ta.placeholder = "";
    ta.value = n.text || "";
    ta.style.color = n.color || "#d32f2f";
    ta.style.fontSize = n.fontSize + "px";

    const bar = buildMinimalNoteBar(
      () => {
        n.fontSize = Math.max(11, (n.fontSize || 14.5) - 2);
        ta.style.fontSize = n.fontSize + "px";
        autoSizeAnnotNoteTa(ta, n, 380);
        scheduleSavePaAnnot();
      },
      () => {
        n.fontSize = Math.min(34, (n.fontSize || 14.5) + 2);
        ta.style.fontSize = n.fontSize + "px";
        autoSizeAnnotNoteTa(ta, n, 380);
        scheduleSavePaAnnot();
      },
      () => {
        const removed = ann.padNotes.splice(nIdx, 1)[0];
        ann.undoStack.push({ type: "pad_del_note", item: removed, index: nIdx });
        if (isPresenter) {
          syncPresenterPad(idx);
          if (lessonRenderedOnce) syncPaPad(idx);
        } else {
          paActiveSlideIdx = idx;
          syncPaPad(idx);
        }
        scheduleSavePaAnnot();
      }
    );

    let dragStart = null;
    bar.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest("button")) return;
      ev.preventDefault();
      if (!isPresenter) paActiveSlideIdx = idx;
      dragStart = { ox: ev.clientX, oy: ev.clientY, sx: n.x || 12, sy: Math.max(12, n.y || 24) };
      const onMv = (mv) => {
        if (!dragStart) return;
        n.x = Math.max(6, Math.round(dragStart.sx + (mv.clientX - dragStart.ox)));
        n.y = Math.max(12, Math.round(dragStart.sy + (mv.clientY - dragStart.oy)));
        box.style.left = n.x + "px";
        box.style.top = n.y + "px";
        syncNoteBarFlip(box, n.y);
      };
      const onUp = () => {
        dragStart = null;
        document.removeEventListener("pointermove", onMv);
        document.removeEventListener("pointerup", onUp);
        if (isPresenter) syncPresenterPad(idx);
        else syncPaPad(idx);
        scheduleSavePaAnnot();
      };
      document.addEventListener("pointermove", onMv);
      document.addEventListener("pointerup", onUp);
    });

    ta.addEventListener("input", () => {
      n.text = ta.value;
      syncNoteEmptyState(box, ta.value);
      autoSizeAnnotNoteTa(ta, n, 380);
      if (!isPresenter) paActiveSlideIdx = idx;
      scheduleSavePaAnnot();
    });
    ta.addEventListener("pointerup", () => {
      const rw = Math.round(ta.getBoundingClientRect().width);
      if (rw >= 46 && Math.abs(rw - (n.w || rw)) >= 4) { n.w = rw; scheduleSavePaAnnot(); }
    });

    box.appendChild(bar);
    box.appendChild(ta);
    notesEl.appendChild(box);
    autoSizeAnnotNoteTa(ta, n, 380);
  });
}

function bindPadCanvasEvents(canvasEl, getSlideIdx, getTool, getColor, getSizeLvl, drawKey, isPresenter) {
  if (!canvasEl || canvasEl.dataset.boundPad === "1") return;
  canvasEl.dataset.boundPad = "1";

  const getPxPt = (e) => {
    const r = canvasEl.getBoundingClientRect();
    return [
      Math.max(2, Math.round(e.clientX - r.left)),
      Math.max(2, Math.round(e.clientY - r.top))
    ];
  };

  canvasEl.addEventListener("pointerdown", (e) => {
    const tool = getTool();
    if (tool === "cursor" || tool === "highlighter" || tool === "vocab") return;
    const idx = getSlideIdx();
    if (idx < 0) return;
    e.preventDefault();
    if (!isPresenter) paActiveSlideIdx = idx;
    const pt = getPxPt(e);

    if (tool === "text") {
      const data = getSlideAnnot(idx);
      const note = { x: Math.max(8, pt[0]), y: Math.max(24, pt[1]), text: "", color: getColor(), fontSize: 14.5 };
      data.padNotes.push(note);
      data.undoStack.push({ type: "pad_add_note" });
      if (isPresenter) {
        syncPresenterPad(idx);
        if (lessonRenderedOnce) syncPaPad(idx);
        const tas = document.querySelectorAll("#presPadNotes .annot-note-ta");
        if (tas.length) tas[tas.length - 1].focus();
        setAnnotTool("cursor");
      } else {
        syncPaPad(idx);
        const tas = document.querySelectorAll(`#paPadNotes-${idx} .annot-note-ta`);
        if (tas.length) tas[tas.length - 1].focus();
        setPaAnnotTool("cursor", false);
      }
      scheduleSavePaAnnot();
      return;
    }

    if (tool === "eraser") {
      padDrawingState[drawKey] = { slideIdx: idx, mode: "eraser", stroke: null };
      if (erasePadStrokeNear(idx, pt[0], pt[1])) {
        if (isPresenter) syncPresenterPad(idx);
        else syncPaPad(idx);
      }
      return;
    }

    try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}
    const pxW = (tool === "highlighter")
      ? (getSizeLvl() === 1 ? 14 : (getSizeLvl() === 2 ? 22 : 30))
      : (getSizeLvl() === 1 ? 2 : (getSizeLvl() === 2 ? 3.5 : 6));
    padDrawingState[drawKey] = {
      slideIdx: idx,
      mode: tool,
      stroke: { tool, color: getColor(), px: pxW, pts: [pt] }
    };
    if (isPresenter) syncPresenterPad(idx);
    else syncPaPad(idx);
  });

  canvasEl.addEventListener("pointermove", (e) => {
    const st = padDrawingState[drawKey];
    if (!st) return;
    e.preventDefault();
    const idx = st.slideIdx;
    const pt = getPxPt(e);
    if (st.mode === "eraser") {
      if (erasePadStrokeNear(idx, pt[0], pt[1])) {
        if (isPresenter) syncPresenterPad(idx);
        else syncPaPad(idx);
      }
      return;
    }
    if (!st.stroke) return;
    if (st.stroke.tool === "line") st.stroke.pts = [st.stroke.pts[0], pt];
    else st.stroke.pts.push(pt);
    const inner = isPresenter ? document.getElementById("presPadInner") : document.getElementById(`paPadInner-${idx}`);
    const scroll = isPresenter ? document.getElementById("presPadScroll") : document.getElementById(`paPad-${idx}`);
    if (inner && scroll) {
      const ctx = canvasEl.getContext("2d");
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvasEl.width / dpr, canvasEl.height / dpr);
      (getSlideAnnot(idx).padStrokes || []).forEach(s => drawPadStrokeOnCtx(ctx, s));
      drawPadStrokeOnCtx(ctx, st.stroke);
    }
  });

  const finishDraw = () => {
    const st = padDrawingState[drawKey];
    if (!st) return;
    delete padDrawingState[drawKey];
    if (st.stroke) {
      const data = getSlideAnnot(st.slideIdx);
      data.padStrokes.push(st.stroke);
      data.undoStack.push({ type: "pad_add_stroke" });
      if (isPresenter) {
        syncPresenterPad(st.slideIdx);
        if (lessonRenderedOnce) syncPaPad(st.slideIdx);
      } else {
        syncPaPad(st.slideIdx);
      }
      scheduleSavePaAnnot();
    }
  };
  canvasEl.addEventListener("pointerup", finishDraw);
  canvasEl.addEventListener("pointercancel", finishDraw);
}

/* ---------- Part A Scroll-Mode Sticky Bar & Restore Pill ---------- */
function initPaStickyObserver() {
  updatePaStickyOffsets();
  window.addEventListener("resize", () => updatePaStickyOffsets());
  if (typeof ResizeObserver !== "undefined") {
    const tb = document.querySelector(".top-bar");
    if (tb && !paTopbarObs) {
      paTopbarObs = new ResizeObserver(() => updatePaStickyOffsets());
      paTopbarObs.observe(tb);
    }
  }
}

function updatePaStickyOffsets() {
  const tb = document.querySelector(".top-bar");
  const tbH = (tb && tb.offsetHeight) ? tb.offsetHeight : 44;
  document.documentElement.style.setProperty("--topbar-h", tbH + "px");
  const sw = document.getElementById("paStickyWrap");
  const swHidden = !sw || sw.classList.contains("is-hidden");
  const swH = swHidden ? 0 : (sw.offsetHeight || 42);
  document.documentElement.style.setProperty("--pa-sticky-offset", (tbH + swH) + "px");
}

function syncPaRestoreFab() {
  let fab = document.getElementById("paRestoreFab");
  const body = document.getElementById("lessonAccBody");
  const presOpen = document.getElementById("presenterOverlay") && document.getElementById("presenterOverlay").classList.contains("open");
  const shouldShow = Boolean(lessonRenderedOnce && paBarHidden && body && body.classList.contains("open") && !presOpen);
  if (!shouldShow) {
    if (fab) fab.classList.remove("show");
    return;
  }
  if (!fab) {
    fab = document.createElement("button");
    fab.type = "button";
    fab.id = "paRestoreFab";
    fab.className = "pa-restore-fab";
    fab.title = "Hiện lại thanh chú thích, xuất PDF & tải audio (phím B)";
    fab.onclick = () => togglePaBarVisibility(false);
    document.body.appendChild(fab);
  }
  const shortIcons = { cursor: "🖱️", pen: "✏️ Bút", highlighter: "🖍️ HL", line: "📏 Thẳng", text: "🔤 Chữ", vocab: "📖 Tra từ", eraser: "🧽 Tẩy" };
  fab.innerHTML = `✏️ Chú thích <span class="pa-tool-badge">${shortIcons[paAnnotTool] || "🖱️"}</span>`;
  fab.classList.add("show");
}

function togglePaBarVisibility(forceHidden) {
  const wrap = document.getElementById("paStickyWrap");
  if (!wrap) return;
  paBarHidden = (typeof forceHidden === "boolean") ? forceHidden : !paBarHidden;
  wrap.classList.toggle("is-hidden", paBarHidden);
  syncPaRestoreFab();
  if (paBarHidden) {
    showPaToolToast("Đã ẩn thanh — bấm P/H/L/T/D/E/Z để dùng phím tắt, B để hiện lại");
  }
  requestAnimationFrame(() => {
    updatePaStickyOffsets();
    syncAllPaCanvases();
  });
}

function buildPaSectionHtml(s, idx) {
  const ann = getSlideAnnot(idx);
  const padH = ann.padH || 0;
  const padOpen = padH > 0 && !ann.padCollapsed;
  const hasPadData = (ann.padStrokes && ann.padStrokes.length > 0) || (ann.padNotes && ann.padNotes.length > 0);
  const padStyle = ann.padStyle || "dots";
  const toggleLbl = padOpen
    ? "▾ Thu gọn note"
    : (padH > 0 ? (hasPadData ? "▸ Mở lại note (có dữ liệu)" : "▸ Mở giấy note") : "＋ Thêm giấy note");

  return `
    <section class="lesson-section-block" id="paBlock-${idx}" data-slide-idx="${idx}">
      <div class="pa-content-stage" id="paStage-${idx}" data-slide-idx="${idx}">
        <div class="pa-block-content" id="paContent-${idx}">${s.render("acc" + idx)}</div>
        <canvas class="pa-annot-canvas" id="paCanvas-${idx}" data-slide-idx="${idx}"></canvas>
        <div class="pa-annot-notes" id="paNotes-${idx}" data-slide-idx="${idx}"></div>
      </div>
      <div class="pa-scratchpad${padOpen ? " is-open" : ""}" id="paPad-${idx}" data-slide-idx="${idx}" style="height:${padH > 0 ? padH : 220}px;">
        <div class="pa-pad-inner" id="paPadInner-${idx}" data-pad-style="${esc(padStyle)}">
          <span class="pa-pad-watermark">Ghi chú bổ sung</span>
          <canvas class="pa-pad-canvas" id="paPadCanvas-${idx}" data-slide-idx="${idx}"></canvas>
          <div class="pa-pad-notes" id="paPadNotes-${idx}" data-slide-idx="${idx}"></div>
        </div>
      </div>
      <div class="pa-block-foot">
        <span class="pa-foot-lbl">Mục ${idx + 1} / ${SLIDES.length}</span>
        <div class="pa-foot-btns">
          <button type="button" class="pa-foot-btn${padOpen ? " active" : ""}" id="paPadToggleBtn-${idx}" onclick="togglePaPadCollapse(${idx})" title="Mở hoặc thu gọn giấy note (giữ nguyên toàn bộ ghi chú bên trong)">${toggleLbl}</button>
          <button type="button" class="pa-foot-btn" id="paPadGrowBtn-${idx}" style="display:${padOpen ? "inline-flex" : "none"};" onclick="resizePaPad(${idx}, 180)">＋ Cao hơn</button>
          <button type="button" class="pa-foot-btn" id="paPadShrinkBtn-${idx}" style="display:${padOpen ? "inline-flex" : "none"};" onclick="resizePaPad(${idx}, -180)">− Thấp hơn</button>
          <button type="button" class="pa-foot-btn" id="paPadStyleBtn-${idx}" style="display:${padOpen ? "inline-flex" : "none"};" onclick="cyclePaPadStyle(${idx})" title="Đổi nền giấy chấm / kẻ ngang / trơn">▦ Đổi nền</button>
          <button type="button" class="pa-foot-btn" onclick="openPresenter(${idx})">🖥 Chiếu mục này</button>
          <button type="button" class="pa-foot-btn danger" id="paClearBtn-${idx}" onclick="clearOnePaSection(${idx})">🗑 Xóa nét mục</button>
        </div>
      </div>
    </section>
  `;
}

function mountPaToolbarIfNeeded() {
  if (document.getElementById("paStickyWrap")) return;
  const body = document.getElementById("lessonAccBody");
  const slidesWrap = document.getElementById("lessonAccSlidesWrap");
  if (!body || !slidesWrap) return;

  const wrap = document.createElement("div");
  wrap.id = "paStickyWrap";
  wrap.className = "pa-sticky-wrap";
  wrap.innerHTML = `
    <div class="pa-control-bar" id="paControlBar">
      <div class="pa-ctrl-left">
        <button type="button" class="pa-ctrl-btn" id="paAnnotToggleBtn" onclick="togglePaAnnotBar()">✏️ Chú thích trên trang</button>
        <button type="button" class="pa-ctrl-btn pdf-btn" onclick="exportLessonNotesPDF('scroll')">📄 Xuất PDF bài giảng</button>
      </div>
      <div class="pa-ctrl-right">
        <button type="button" class="pa-ctrl-btn" id="paAudioPreloadBtn" style="display:none;" onclick="preloadClassAudios(true)" title="Tải trước toàn bộ audio Part A vào RAM để không bị đứng giữa chừng">📥 Tải audio lớp</button>
        <button type="button" class="pa-ctrl-btn hide-btn" onclick="togglePaBarVisibility(true)" title="Ẩn thanh công cụ để tối đa màn hình (vẫn dùng được phím tắt V/P/H/L/T/D/E/Z — bấm B để hiện lại)">✕ Ẩn thanh</button>
      </div>
    </div>
    <div class="pa-annot-toolbar" id="paAnnotToolbar">
      <div class="annot-group">
        <button type="button" class="at-btn active" data-patool="cursor" onclick="setPaAnnotTool('cursor')" title="Phím V">🖱️ Trỏ</button>
        <button type="button" class="at-btn" data-patool="pen" onclick="setPaAnnotTool('pen')" title="Phím P">✏️ Bút</button>
        <button type="button" class="at-btn" data-patool="highlighter" onclick="setPaAnnotTool('highlighter')" title="Phím H — bôi đen chữ để tô">🖍️ HL</button>
        <button type="button" class="at-btn" data-patool="line" onclick="setPaAnnotTool('line')" title="Phím L">📏 Thẳng</button>
        <button type="button" class="at-btn" data-patool="text" onclick="setPaAnnotTool('text')" title="Phím T — bấm chỗ cần gõ">🔤 Chữ</button>
        <button type="button" class="at-btn" data-patool="vocab" onclick="setPaAnnotTool('vocab')" title="Phím D — bấm/bôi đen tra từ lưu vào Sổ từ vựng">📖 Tra từ</button>
        <button type="button" class="at-btn" data-patool="eraser" onclick="setPaAnnotTool('eraser')" title="Phím E">🧽 Tẩy</button>
      </div>
      <div class="annot-group">
        <button type="button" class="at-swatch active" data-pacolor="#d32f2f" style="background:#d32f2f;" onclick="setPaAnnotColor('#d32f2f')" title="Đỏ"></button>
        <button type="button" class="at-swatch" data-pacolor="#1565c0" style="background:#1565c0;" onclick="setPaAnnotColor('#1565c0')" title="Xanh dương"></button>
        <button type="button" class="at-swatch" data-pacolor="#137333" style="background:#137333;" onclick="setPaAnnotColor('#137333')" title="Xanh lá"></button>
        <button type="button" class="at-swatch" data-pacolor="#fbc02d" style="background:#fbc02d;" onclick="setPaAnnotColor('#fbc02d')" title="Vàng"></button>
        <button type="button" class="at-swatch" data-pacolor="#7b1fa2" style="background:#7b1fa2;" onclick="setPaAnnotColor('#7b1fa2')" title="Tím"></button>
        <button type="button" class="at-swatch" data-pacolor="#0f172a" style="background:#0f172a;" onclick="setPaAnnotColor('#0f172a')" title="Đen"></button>
      </div>
      <div class="annot-group">
        <button type="button" class="at-size" data-pasz="1" onclick="setPaAnnotSize(1)">S</button>
        <button type="button" class="at-size active" data-pasz="2" onclick="setPaAnnotSize(2)">M</button>
        <button type="button" class="at-size" data-pasz="3" onclick="setPaAnnotSize(3)">L</button>
      </div>
      <div class="annot-group">
        <button type="button" class="at-btn" onclick="undoPaAnnot()" title="Phím Z / Ctrl+Z">↩ Hoàn tác</button>
        <button type="button" class="at-btn danger" id="paClearAllBtn" onclick="clearAllPaAnnotations()">🗑 Xóa hết</button>
      </div>
    </div>
  `;
  body.insertBefore(wrap, slidesWrap);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => updatePaStickyOffsets()).observe(wrap);
  }
  updateAllAudioPreloadButtons();
  updatePaStickyOffsets();
}

function togglePaAnnotBar() {
  const bar = document.getElementById("paAnnotToolbar");
  const btn = document.getElementById("paAnnotToggleBtn");
  if (!bar || !btn) return;
  paAnnotBarOpen = bar.classList.toggle("open");
  btn.classList.toggle("active", paAnnotBarOpen);
  if (!paAnnotBarOpen) setPaAnnotTool("cursor", false);
  else if (paAnnotTool === "cursor") setPaAnnotTool("pen", false);
  requestAnimationFrame(() => {
    updatePaStickyOffsets();
    syncAllPaCanvases();
  });
}

function syncPaColorSwatches() {
  const activeHex = (paAnnotTool === "highlighter") ? paAnnotHlColor : paAnnotColor;
  document.querySelectorAll("#paAnnotToolbar .at-swatch").forEach(b => {
    b.classList.toggle("active", b.dataset.pacolor === activeHex);
  });
}

function setPaAnnotTool(tool, showToast = false) {
  paAnnotTool = tool;
  document.querySelectorAll("#paAnnotToolbar .at-btn[data-patool]").forEach(b => {
    b.classList.toggle("active", b.dataset.patool === tool);
  });
  document.body.classList.remove("pa-hl-mode", "pa-vocab-mode", "pa-erasing-mode");
  document.querySelectorAll(".pa-annot-canvas, .pa-pad-canvas").forEach(cv => {
    if (cv.id === "presPadCanvas") return;
    cv.classList.remove("drawing", "erasing", "placing-text");
    if (tool === "pen" || tool === "line") cv.classList.add("drawing");
    else if (tool === "text") cv.classList.add("placing-text");
    else if (tool === "eraser") cv.classList.add("erasing");
  });
  if (tool === "highlighter") document.body.classList.add("pa-hl-mode");
  else if (tool === "vocab") document.body.classList.add("pa-vocab-mode");
  else if (tool === "eraser") document.body.classList.add("pa-erasing-mode");
  syncPaColorSwatches();
  syncPaRestoreFab();
  if (showToast) showPaToolToast(formatAnnotToolLabel(tool, false));
}

function setPaAnnotColor(hex) {
  if (paAnnotTool === "highlighter") paAnnotHlColor = hex;
  else paAnnotColor = hex;
  syncPaColorSwatches();
}

function setPaAnnotSize(lvl) {
  paAnnotSizeLvl = lvl;
  document.querySelectorAll("#paAnnotToolbar .at-size").forEach(b => {
    b.classList.toggle("active", Number(b.dataset.pasz) === lvl);
  });
}

function syncPaCanvasSize(idx) {
  const stage = document.getElementById(`paStage-${idx}`);
  const canvas = document.getElementById(`paCanvas-${idx}`);
  if (!stage || !canvas) return;
  const w = stage.offsetWidth;
  const h = stage.offsetHeight;
  if (!w || !h) return;
  const ann = getSlideAnnot(idx);
  ann.refW = w;
  ann.refH = h;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  redrawPaCanvas(idx);
}

function syncAllPaCanvases() {
  if (!lessonRenderedOnce) return;
  SLIDES.forEach((_, idx) => {
    syncPaCanvasSize(idx);
    syncPaPad(idx);
  });
}

function redrawPaCanvas(idx) {
  const stage = document.getElementById(`paStage-${idx}`);
  const canvas = document.getElementById(`paCanvas-${idx}`);
  if (!stage || !canvas) return;
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = stage.offsetWidth;
  const h = stage.offsetHeight;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const data = getSlideAnnot(idx);
  data.strokes.forEach(st => drawStrokeOnCtx(ctx, st, w, h));
  if (paDrawingState && paDrawingState.idx === idx && paDrawingState.stroke) {
    drawStrokeOnCtx(ctx, paDrawingState.stroke, w, h);
  }
}

function renderPaNotes(idx) {
  const layer = document.getElementById(`paNotes-${idx}`);
  const stage = document.getElementById(`paStage-${idx}`);
  if (!layer || !stage) return;
  const data = getSlideAnnot(idx);
  const hostH = stage.offsetHeight || 500;
  layer.innerHTML = "";
  data.notes.forEach((n, nIdx) => {
    const box = document.createElement("div");
    box.className = "annot-note";
    box.style.left = (n.x * 100) + "%";
    box.style.top = (n.y * 100) + "%";
    if (!n.fontSize) n.fontSize = 14.5;
    syncNoteBarFlip(box, n.y * hostH);
    syncNoteEmptyState(box, n.text);

    const ta = document.createElement("textarea");
    ta.className = "annot-note-ta";
    ta.rows = 1;
    ta.spellcheck = false;
    ta.placeholder = "";
    ta.value = n.text || "";
    ta.style.color = n.color || "#d32f2f";
    ta.style.fontSize = n.fontSize + "px";

    const bar = buildMinimalNoteBar(
      () => {
        n.fontSize = Math.max(11, (n.fontSize || 14.5) - 2);
        ta.style.fontSize = n.fontSize + "px";
        autoSizeAnnotNoteTa(ta, n, 400);
        scheduleSavePaAnnot();
      },
      () => {
        n.fontSize = Math.min(34, (n.fontSize || 14.5) + 2);
        ta.style.fontSize = n.fontSize + "px";
        autoSizeAnnotNoteTa(ta, n, 400);
        scheduleSavePaAnnot();
      },
      () => {
        const removed = data.notes.splice(nIdx, 1)[0];
        data.undoStack.push({ type: "del_note", item: removed, index: nIdx });
        paActiveSlideIdx = idx;
        renderPaNotes(idx);
        scheduleSavePaAnnot();
      }
    );

    let dragStart = null;
    bar.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest("button")) return;
      ev.preventDefault();
      paActiveSlideIdx = idx;
      const r = stage.getBoundingClientRect();
      dragStart = { ox: ev.clientX, oy: ev.clientY, sx: n.x, sy: n.y, w: r.width, h: r.height };
      const onMv = (mv) => {
        if (!dragStart) return;
        n.x = Math.max(0.01, Math.min(0.92, dragStart.sx + (mv.clientX - dragStart.ox) / dragStart.w));
        n.y = Math.max(0.01, Math.min(0.95, dragStart.sy + (mv.clientY - dragStart.oy) / dragStart.h));
        box.style.left = (n.x * 100) + "%";
        box.style.top = (n.y * 100) + "%";
        syncNoteBarFlip(box, n.y * dragStart.h);
      };
      const onUp = () => {
        dragStart = null;
        document.removeEventListener("pointermove", onMv);
        document.removeEventListener("pointerup", onUp);
        scheduleSavePaAnnot();
      };
      document.addEventListener("pointermove", onMv);
      document.addEventListener("pointerup", onUp);
    });

    ta.addEventListener("input", () => {
      n.text = ta.value;
      paActiveSlideIdx = idx;
      syncNoteEmptyState(box, ta.value);
      autoSizeAnnotNoteTa(ta, n, 400);
      scheduleSavePaAnnot();
    });
    ta.addEventListener("pointerup", () => {
      const rw = Math.round(ta.getBoundingClientRect().width);
      if (rw >= 46 && Math.abs(rw - (n.w || rw)) >= 4) { n.w = rw; scheduleSavePaAnnot(); }
    });

    box.appendChild(bar);
    box.appendChild(ta);
    layer.appendChild(box);
    autoSizeAnnotNoteTa(ta, n, 400);
  });
}

function syncPaPad(idx) {
  const ann = getSlideAnnot(idx);
  const padEl = document.getElementById(`paPad-${idx}`);
  const innerEl = document.getElementById(`paPadInner-${idx}`);
  const canvasEl = document.getElementById(`paPadCanvas-${idx}`);
  const notesEl = document.getElementById(`paPadNotes-${idx}`);
  const tBtn = document.getElementById(`paPadToggleBtn-${idx}`);
  const gBtn = document.getElementById(`paPadGrowBtn-${idx}`);
  const kBtn = document.getElementById(`paPadShrinkBtn-${idx}`);
  const sBtn = document.getElementById(`paPadStyleBtn-${idx}`);
  if (!padEl) return;

  const padH = ann.padH || 0;
  const padOpen = padH > 0 && !ann.padCollapsed;
  const hasPadData = (ann.padStrokes && ann.padStrokes.length > 0) || (ann.padNotes && ann.padNotes.length > 0);

  padEl.classList.toggle("is-open", padOpen);
  if (padH > 0) padEl.style.height = padH + "px";
  if (tBtn) {
    tBtn.classList.toggle("active", padOpen);
    tBtn.textContent = padOpen
      ? "▾ Thu gọn note"
      : (padH > 0 ? (hasPadData ? "▸ Mở lại note (có dữ liệu)" : "▸ Mở giấy note") : "＋ Thêm giấy note");
  }
  if (gBtn) gBtn.style.display = padOpen ? "inline-flex" : "none";
  if (kBtn) kBtn.style.display = padOpen ? "inline-flex" : "none";
  if (sBtn) sBtn.style.display = padOpen ? "inline-flex" : "none";

  if (padOpen && innerEl && canvasEl && notesEl) {
    paintPadCanvasAndNotes(idx, innerEl, canvasEl, notesEl, padEl, `pa-${idx}`, false);
  }
}

function syncAllPaSections() {
  if (!lessonRenderedOnce) return;
  SLIDES.forEach((_, idx) => {
    renderPaNotes(idx);
    syncPaCanvasSize(idx);
    syncPaPad(idx);
  });
}

function togglePaPadCollapse(idx) {
  const ann = getSlideAnnot(idx);
  if (!ann.padH || ann.padH <= 0) {
    ann.padH = 220;
    ann.padCollapsed = false;
  } else {
    ann.padCollapsed = !ann.padCollapsed;
  }
  syncPaPad(idx);
  scheduleSavePaAnnot();
  if (!ann.padCollapsed && paAnnotTool === "cursor" && !paBarHidden && !paAnnotBarOpen) {
    togglePaAnnotBar();
  }
}

function resizePaPad(idx, delta) {
  const ann = getSlideAnnot(idx);
  const cur = ann.padH || 220;
  const next = Math.max(140, Math.min(1600, cur + Number(delta || 0)));
  if (next === cur) return;
  ann.padH = next;
  ann.padCollapsed = false;
  syncPaPad(idx);
  scheduleSavePaAnnot();
}

function cyclePaPadStyle(idx) {
  const order = ["dots", "lines", "blank"];
  const ann = getSlideAnnot(idx);
  const next = order[(order.indexOf(ann.padStyle || "dots") + 1) % order.length];
  ann.padStyle = next;
  syncPaPad(idx);
  if (currentSlideIdx === idx) syncPresenterPad(idx);
  scheduleSavePaAnnot();
}

function erasePaStrokeNear(idx, nx, ny) {
  const stage = document.getElementById(`paStage-${idx}`);
  if (!stage) return;
  const w = stage.offsetWidth || 1000;
  const h = stage.offsetHeight || 600;
  const px = nx * w, py = ny * h;
  const data = getSlideAnnot(idx);
  const threshold = 16;

  for (let i = data.strokes.length - 1; i >= 0; i--) {
    const st = data.strokes[i];
    const pts = st.pts || [];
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
      redrawPaCanvas(idx);
      scheduleSavePaAnnot();
      break;
    }
  }
}

function applyPaTextHighlightFromSelection() {
  if (paAnnotTool !== "highlighter") return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  const anchorEl = range.commonAncestorContainer.nodeType === 1
    ? range.commonAncestorContainer
    : range.commonAncestorContainer.parentElement;
  const stageEl = anchorEl && anchorEl.closest ? anchorEl.closest(".pa-content-stage") : null;
  if (!stageEl) return;
  const idx = Number(stageEl.dataset.slideIdx);
  const contentEl = document.getElementById(`paContent-${idx}`);
  if (!contentEl || (!contentEl.contains(range.startContainer) && !contentEl.contains(range.endContainer))) return;

  const bg = hexToRgba(paAnnotHlColor, 0.48);
  const createdMarks = [];
  try {
    const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.trim().length > 0 && range.intersectsNode(node) && contentEl.contains(node)) {
        textNodes.push(node);
      }
    }
    if (!textNodes.length && range.startContainer.nodeType === 3 && contentEl.contains(range.startContainer)) {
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
    paActiveSlideIdx = idx;
    getSlideAnnot(idx).undoStack.push({ type: "add_hl", marks: createdMarks });
  }
  sel.removeAllRanges();
}

function undoPaAnnot() {
  let targetIdx = paActiveSlideIdx;
  if (!getSlideAnnot(targetIdx).undoStack.length && !getSlideAnnot(targetIdx).strokes.length && !getSlideAnnot(targetIdx).padStrokes.length) {
    const fallback = SLIDES.map((_, i) => i).find(i => getSlideAnnot(i).undoStack.length > 0);
    if (fallback !== undefined) targetIdx = fallback;
  }
  const data = getSlideAnnot(targetIdx);
  if (!data.undoStack.length) {
    if (data.strokes.length) {
      data.strokes.pop();
      redrawPaCanvas(targetIdx);
      scheduleSavePaAnnot();
    }
    return;
  }
  const act = data.undoStack.pop();
  if (act.type === "add_stroke") { data.strokes.pop(); redrawPaCanvas(targetIdx); }
  else if (act.type === "erase_stroke") { data.strokes.splice(Math.min(act.index, data.strokes.length), 0, act.item); redrawPaCanvas(targetIdx); }
  else if (act.type === "add_note") { data.notes.pop(); renderPaNotes(targetIdx); }
  else if (act.type === "del_note") { data.notes.splice(Math.min(act.index, data.notes.length), 0, act.item); renderPaNotes(targetIdx); }
  else if (act.type === "add_hl") { (act.marks || []).forEach(m => unwrapMarkEl(m)); }
  else if (act.type === "clear_all") {
    data.strokes = act.strokes;
    data.notes = act.notes;
    if (Array.isArray(act.padStrokes)) data.padStrokes = act.padStrokes;
    if (Array.isArray(act.padNotes)) data.padNotes = act.padNotes;
    redrawPaCanvas(targetIdx);
    renderPaNotes(targetIdx);
    syncPaPad(targetIdx);
  }
  else if (act.type === "pad_add_stroke") { data.padStrokes.pop(); syncPaPad(targetIdx); }
  else if (act.type === "pad_erase_stroke") { data.padStrokes.splice(Math.min(act.index, data.padStrokes.length), 0, act.item); syncPaPad(targetIdx); }
  else if (act.type === "pad_add_note") { data.padNotes.pop(); syncPaPad(targetIdx); }
  else if (act.type === "pad_del_note") { data.padNotes.splice(Math.min(act.index, data.padNotes.length), 0, act.item); syncPaPad(targetIdx); }
  else if (act.type === "pad_clear") { data.padStrokes = act.strokes; data.padNotes = act.notes; syncPaPad(targetIdx); }
  scheduleSavePaAnnot();
  if (paBarHidden) showPaToolToast("↩ Đã hoàn tác");
}

function clearOnePaSection(idx) {
  const btn = document.getElementById(`paClearBtn-${idx}`);
  const data = getSlideAnnot(idx);
  const contentEl = document.getElementById(`paContent-${idx}`);
  const hasMarks = contentEl && contentEl.querySelectorAll("mark.hl-text").length > 0;
  if (!data.strokes.length && !data.notes.length && !data.padStrokes.length && !data.padNotes.length && !hasMarks) return;

  if (!paClearSecArmed[idx]) {
    paClearSecArmed[idx] = true;
    if (btn) { btn.classList.add("confirming"); btn.textContent = "Bấm lại xóa"; }
    setTimeout(() => {
      paClearSecArmed[idx] = false;
      if (btn) { btn.classList.remove("confirming"); btn.textContent = "🗑 Xóa nét mục"; }
    }, 3000);
    return;
  }
  paClearSecArmed[idx] = false;
  if (btn) { btn.classList.remove("confirming"); btn.textContent = "🗑 Xóa nét mục"; }
  data.undoStack.push({
    type: "clear_all",
    strokes: [...data.strokes],
    notes: [...data.notes],
    padStrokes: [...data.padStrokes],
    padNotes: [...data.padNotes]
  });
  data.strokes = [];
  data.notes = [];
  data.padStrokes = [];
  data.padNotes = [];
  if (contentEl) contentEl.querySelectorAll("mark.hl-text").forEach(m => unwrapMarkEl(m));
  paActiveSlideIdx = idx;
  redrawPaCanvas(idx);
  renderPaNotes(idx);
  syncPaPad(idx);
  scheduleSavePaAnnot();
}

function clearAllPaAnnotations() {
  const btn = document.getElementById("paClearAllBtn");
  const hasAny = SLIDES.some((_, idx) => {
    const a = getSlideAnnot(idx);
    const c = document.getElementById(`paContent-${idx}`);
    return a.strokes.length || a.notes.length || a.padStrokes.length || a.padNotes.length || (c && c.querySelector("mark.hl-text"));
  });
  if (!hasAny) return;
  if (!paClearAllArmed) {
    paClearAllArmed = true;
    if (btn) { btn.classList.add("confirming"); btn.textContent = "Bấm lại xóa hết"; }
    if (paClearAllTimer) clearTimeout(paClearAllTimer);
    paClearAllTimer = setTimeout(() => {
      paClearAllArmed = false;
      if (btn) { btn.classList.remove("confirming"); btn.textContent = "🗑 Xóa hết"; }
    }, 3000);
    return;
  }
  paClearAllArmed = false;
  if (btn) { btn.classList.remove("confirming"); btn.textContent = "🗑 Xóa hết"; }
  SLIDES.forEach((_, idx) => {
    const a = getSlideAnnot(idx);
    a.strokes = [];
    a.notes = [];
    a.padStrokes = [];
    a.padNotes = [];
    a.undoStack = [];
    const c = document.getElementById(`paContent-${idx}`);
    if (c) c.querySelectorAll("mark.hl-text").forEach(m => unwrapMarkEl(m));
    redrawPaCanvas(idx);
    renderPaNotes(idx);
    syncPaPad(idx);
  });
  scheduleSavePaAnnot();
}

function initPaAnnotListeners() {
  if (typeof ResizeObserver !== "undefined") {
    if (paResizeObs) paResizeObs.disconnect();
    paResizeObs = new ResizeObserver((entries) => {
      entries.forEach(en => {
        const sIdx = Number(en.target.dataset.slideIdx);
        if (!isNaN(sIdx)) {
          if (en.target.classList.contains("pa-scratchpad")) syncPaPad(sIdx);
          else syncPaCanvasSize(sIdx);
        }
      });
    });
  }

  SLIDES.forEach((_, idx) => {
    const stage = document.getElementById(`paStage-${idx}`);
    const canvas = document.getElementById(`paCanvas-${idx}`);
    const padEl = document.getElementById(`paPad-${idx}`);
    const padCanvas = document.getElementById(`paPadCanvas-${idx}`);
    if (!stage || !canvas) return;
    if (paResizeObs) {
      paResizeObs.observe(stage);
      if (padEl) paResizeObs.observe(padEl);
    }

    const getPt = (e) => {
      const r = canvas.getBoundingClientRect();
      return [
        Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))),
        Math.max(0, Math.min(1, (e.clientY - r.top) / (r.height || 1)))
      ];
    };

    canvas.addEventListener("pointerdown", (e) => {
      if (paAnnotTool === "cursor" || paAnnotTool === "highlighter" || paAnnotTool === "vocab") return;
      e.preventDefault();
      paActiveSlideIdx = idx;
      const pt = getPt(e);

      if (paAnnotTool === "text") {
        const data = getSlideAnnot(idx);
        const note = { x: Math.min(0.78, pt[0]), y: Math.min(0.92, pt[1]), text: "", color: paAnnotColor, fontSize: 14.5 };
        data.notes.push(note);
        data.undoStack.push({ type: "add_note" });
        renderPaNotes(idx);
        const tas = document.querySelectorAll(`#paNotes-${idx} .annot-note-ta`);
        if (tas.length) tas[tas.length - 1].focus();
        scheduleSavePaAnnot();
        setPaAnnotTool("cursor", false);
        return;
      }

      if (paAnnotTool === "eraser") {
        paDrawingState = { idx, mode: "eraser", stroke: null };
        canvas.style.pointerEvents = "none";
        const under = document.elementFromPoint(e.clientX, e.clientY);
        canvas.style.pointerEvents = "";
        const markEl = under && under.closest ? under.closest("mark.hl-text") : null;
        if (markEl) unwrapMarkEl(markEl);
        else erasePaStrokeNear(idx, pt[0], pt[1]);
        return;
      }

      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      paDrawingState = {
        idx,
        mode: paAnnotTool,
        stroke: {
          tool: paAnnotTool,
          color: paAnnotColor,
          px: getStrokePx(paAnnotTool, paAnnotSizeLvl),
          pts: [pt]
        }
      };
      redrawPaCanvas(idx);
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!paDrawingState || paDrawingState.idx !== idx) return;
      e.preventDefault();
      const pt = getPt(e);
      if (paDrawingState.mode === "eraser") {
        erasePaStrokeNear(idx, pt[0], pt[1]);
        return;
      }
      if (!paDrawingState.stroke) return;
      if (paDrawingState.stroke.tool === "line") paDrawingState.stroke.pts = [paDrawingState.stroke.pts[0], pt];
      else paDrawingState.stroke.pts.push(pt);
      redrawPaCanvas(idx);
    });

    const finishPaDraw = () => {
      if (!paDrawingState || paDrawingState.idx !== idx) return;
      const doneState = paDrawingState;
      paDrawingState = null;
      if (doneState.stroke) {
        const data = getSlideAnnot(idx);
        data.strokes.push(doneState.stroke);
        data.undoStack.push({ type: "add_stroke" });
        redrawPaCanvas(idx);
        scheduleSavePaAnnot();
      }
    };
    canvas.addEventListener("pointerup", finishPaDraw);
    canvas.addEventListener("pointercancel", finishPaDraw);

    if (padCanvas) {
      bindPadCanvasEvents(
        padCanvas,
        () => idx,
        () => paAnnotTool,
        () => paAnnotColor,
        () => paAnnotSizeLvl,
        `pa-${idx}`,
        false
      );
    }
  });
}

/* ---------- Presenter Vertical (Right) / Horizontal (Bottom) Scratchpad ---------- */
function ensurePresenterPadUi() {
  const stage = document.getElementById("presStage");
  const card = document.getElementById("presSlideCard");
  if (!stage || !card) return;

  const nav = document.querySelector("#presenterOverlay .pres-topbar .pres-nav");
  if (nav && !document.getElementById("presPadPosSel")) {
    const sel = document.createElement("select");
    sel.id = "presPadPosSel";
    sel.className = "pres-select pres-pad-select";
    sel.title = "Mở giấy note bên phải (dọc) hoặc bên dưới (ngang)";
    sel.innerHTML = `
      <option value="none">📝 Note: Ẩn</option>
      <option value="right">◫ Note: Phải</option>
      <option value="bottom">⬓ Note: Dưới</option>
    `;
    sel.value = presPadPosMode;
    sel.onchange = () => setPresPadPos(sel.value);
    nav.appendChild(sel);
  }

  if (!document.getElementById("presLayoutWrap")) {
    const wrap = document.createElement("div");
    wrap.id = "presLayoutWrap";
    wrap.className = "pres-layout-wrap";
    wrap.setAttribute("data-pad-pos", presPadPosMode);
    card.parentNode.insertBefore(wrap, card);
    wrap.appendChild(card);

    const panel = document.createElement("aside");
    panel.id = "presPadPanel";
    panel.className = "pres-pad-panel";
    panel.innerHTML = `
      <div class="pres-pad-head">
        <span class="pres-pad-title">📝 Giấy note (Slide <b id="presPadSlideNum">1</b>)</span>
        <div class="pres-pad-tools">
          <button type="button" class="pa-foot-btn" onclick="togglePresPadPos()" title="Đổi giữa bên phải (dọc) và bên dưới (ngang)">⇄ Dọc/Ngang</button>
          <button type="button" class="pa-foot-btn" onclick="cyclePaPadStyle(currentSlideIdx)" title="Đổi nền giấy chấm / kẻ ngang / trơn">▦ Nền</button>
          <button type="button" class="pa-foot-btn" onclick="resizePresPad(1)" title="Mở rộng vùng ghi chú">＋</button>
          <button type="button" class="pa-foot-btn" onclick="resizePresPad(-1)" title="Thu nhỏ vùng ghi chú (không mất nội dung)">−</button>
          <button type="button" class="pa-foot-btn danger" id="presPadClearBtn" onclick="clearPresPad(currentSlideIdx)" title="Xóa ghi chú trên giấy note của slide này">🗑</button>
          <button type="button" class="pa-foot-btn" onclick="setPresPadPos('none')" title="Ẩn khung note (vẫn giữ nguyên dữ liệu)">✕</button>
        </div>
      </div>
      <div class="pres-pad-scroll" id="presPadScroll">
        <div class="pa-pad-inner" id="presPadInner" data-pad-style="dots">
          <span class="pa-pad-watermark">Ghi chú bổ sung</span>
          <canvas class="pa-pad-canvas" id="presPadCanvas"></canvas>
          <div class="pa-pad-notes" id="presPadNotes"></div>
        </div>
      </div>
    `;
    wrap.appendChild(panel);

    const pCanvas = document.getElementById("presPadCanvas");
    bindPadCanvasEvents(
      pCanvas,
      () => currentSlideIdx,
      () => annotTool,
      () => annotColor,
      () => annotSizeLvl,
      "pres",
      true
    );
  }
}

function setPresPadPos(pos) {
  if (pos !== "right" && pos !== "bottom") pos = "none";
  presPadPosMode = pos;
  try { localStorage.setItem("preielts_pres_pad_pos", pos); } catch (_) {}
  const sel = document.getElementById("presPadPosSel");
  if (sel) sel.value = pos;
  const wrap = document.getElementById("presLayoutWrap");
  if (wrap) wrap.setAttribute("data-pad-pos", pos);
  if (pos !== "none" && annotTool === "cursor") {
    setAnnotTool("pen");
    showPaToolToast("✏️ Bút vẽ (P) — nhấn T để gõ chữ lên note");
  }
  requestAnimationFrame(() => {
    syncAnnotCanvasSize();
    syncPresenterPad(currentSlideIdx);
  });
}

function togglePresPadPos() {
  setPresPadPos(presPadPosMode === "right" ? "bottom" : "right");
}

function resizePresPad(dir) {
  const ann = getSlideAnnot(currentSlideIdx);
  if (presPadPosMode === "right") {
    ann.padW = Math.max(260, Math.min(720, (ann.padW || 390) + dir * 80));
  } else {
    ann.padH = Math.max(160, Math.min(1400, (ann.padH || 240) + dir * 160));
  }
  syncPresenterPad(currentSlideIdx);
  if (lessonRenderedOnce) syncPaPad(currentSlideIdx);
  scheduleSavePaAnnot();
}

function clearPresPad(idx) {
  const ann = getSlideAnnot(idx);
  if (!ann.padStrokes.length && !ann.padNotes.length) return;
  const btn = document.getElementById("presPadClearBtn");
  if (!presPadClearArmed) {
    presPadClearArmed = true;
    if (btn) { btn.classList.add("confirming"); btn.textContent = "Xóa?"; }
    if (presPadClearTimer) clearTimeout(presPadClearTimer);
    presPadClearTimer = setTimeout(() => {
      presPadClearArmed = false;
      if (btn) { btn.classList.remove("confirming"); btn.textContent = "🗑"; }
    }, 3000);
    return;
  }
  presPadClearArmed = false;
  if (btn) { btn.classList.remove("confirming"); btn.textContent = "🗑"; }
  ann.undoStack.push({ type: "pad_clear", strokes: [...ann.padStrokes], notes: [...ann.padNotes] });
  ann.padStrokes = [];
  ann.padNotes = [];
  syncPresenterPad(idx);
  if (lessonRenderedOnce) syncPaPad(idx);
  scheduleSavePaAnnot();
}

function syncPresenterPad(idx) {
  const wrap = document.getElementById("presLayoutWrap");
  if (!wrap) return;
  wrap.setAttribute("data-pad-pos", presPadPosMode);
  const numEl = document.getElementById("presPadSlideNum");
  if (numEl) numEl.textContent = String(idx + 1);
  if (presPadPosMode === "none") return;

  const ann = getSlideAnnot(idx);
  wrap.style.setProperty("--pres-pad-w", (ann.padW || 390) + "px");
  wrap.style.setProperty("--pres-pad-h", Math.max(200, ann.padH || 240) + "px");

  const innerEl = document.getElementById("presPadInner");
  const canvasEl = document.getElementById("presPadCanvas");
  const notesEl = document.getElementById("presPadNotes");
  const scrollEl = document.getElementById("presPadScroll");
  if (canvasEl) {
    canvasEl.classList.remove("drawing", "erasing", "placing-text");
    if (annotTool === "pen" || annotTool === "line") canvasEl.classList.add("drawing");
    else if (annotTool === "text") canvasEl.classList.add("placing-text");
    else if (annotTool === "eraser") canvasEl.classList.add("erasing");
  }
  paintPadCanvasAndNotes(idx, innerEl, canvasEl, notesEl, scrollEl, "pres", true);
}

// Keyboard shortcuts ALWAYS work while Part A scroll view is open — EVEN when the toolbar is hidden!
document.addEventListener("keydown", (e) => {
  const body = document.getElementById("lessonAccBody");
  if (!lessonRenderedOnce || !body || !body.classList.contains("open")) return;
  const qzOverlay = document.getElementById("vocabQuizOverlay");
  if (qzOverlay && qzOverlay.classList.contains("open")) return;
  const presOverlay = document.getElementById("presenterOverlay");
  if (presOverlay && presOverlay.classList.contains("open")) return;
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  const k = e.key.toLowerCase();
  if (e.key === "Escape") {
    const pop = document.getElementById("dictPopover");
    if (pop && pop.style.display === "block") { closeDictPopover(); return; }
    if (paAnnotTool !== "cursor") setPaAnnotTool("cursor", true);
  }
  else if (k === "b") { togglePaBarVisibility(); }
  else if (k === "v" || k === "1") setPaAnnotTool("cursor", true);
  else if (k === "p" || k === "2") setPaAnnotTool("pen", true);
  else if (k === "h" || k === "3") setPaAnnotTool("highlighter", true);
  else if (k === "l" || k === "4") setPaAnnotTool("line", true);
  else if (k === "t" || k === "5") setPaAnnotTool("text", true);
  else if (k === "d") setPaAnnotTool("vocab", true);
  else if (k === "e" || k === "6") setPaAnnotTool("eraser", true);
  else if (k === "z" || ((e.ctrlKey || e.metaKey) && k === "z")) { e.preventDefault(); undoPaAnnot(); }
});

window.addEventListener("DOMContentLoaded", bootLesson);


/* ============================================================================
   INLINE SELECTION DICTIONARY (PRESENTER + HOMEWORK) & PINNED VOCABULARY
   3-layer lookup: Built-in Lesson 08 Dict -> Google Translate (t+bd) -> MyMemory
   Standardized compact format: word (pos): nghĩa Việt + 🔊 pronunciation
   ============================================================================ */
let dictCurrent = { word: "", pos: "", vi: "", en: "", audio: "", inPresenter: false, inPartAScroll: false, paSlideIdx: -1, hwCardId: "general", rect: null };
let hwPinnedVocab = [];

function getHwCardLabel(cardId) {
  if (cardId === "part-a") return "Part A";
  if (cardId === "vocab-list") return "Vocab List";
  if (cardId === "listening-lab") return "Listening";
  if (cardId === "search") return "Tra nhanh";
  if (cardId === "quiz") return "Quiz";
  if (cardId === "general") return "Chung";
  const sec = (HW_SECTIONS || []).find(s => `card-${s.id}` === cardId);
  return sec ? (sec.shortLabel || sec.id.toUpperCase()) : "HW";
}

const POS_ABBR_MAP = {
  noun: "n", verb: "v", adjective: "adj", adverb: "adv",
  preposition: "prep", pronoun: "pron", conjunction: "conj",
  interjection: "interj", determiner: "det", article: "art",
  "phrasal verb": "phr v", phrase: "phr", idiom: "idm",
  abbreviation: "abbr", auxiliary: "aux"
};

function abbreviatePos(raw) {
  if (!raw) return "";
  const k = String(raw).trim().toLowerCase();
  if (POS_ABBR_MAP[k]) return POS_ABBR_MAP[k];
  if (k.length <= 5) return k;
  return k.slice(0, 4);
}


function speakEnglish(text, audioUrl) {
  if (audioUrl) {
    try { new Audio(audioUrl).play(); return; } catch (_) {}
  }
  if (window.speechSynthesis && text) {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      u.rate = 0.95;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }
}

const GLOBAL_VOCAB_STORAGE_KEY = "preielts_global_vocab_v1";
let vnFilterLesson = "ALL"; // "ALL" or a specific lessonKey

function getCurrentLessonLabel() {
  return (LESSON_DATA && (LESSON_DATA.shortTitle || LESSON_DATA.title)) || LESSON_KEY || "Lesson";
}

function formatLessonKeyLabel(lk) {
  if (!lk || lk === LESSON_KEY) return getCurrentLessonLabel();
  const pretty = String(lk).replace(/[-_]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());
  return pretty;
}

function getVocabLessonLabel(v) {
  const lk = (v && v.lessonKey) || LESSON_KEY;
  if (lk === LESSON_KEY) return getCurrentLessonLabel();
  return (v && v.lessonTitle) ? v.lessonTitle : formatLessonKeyLabel(lk);
}

function setVocabLessonFilter(val) {
  vnFilterLesson = val || "ALL";
  renderHwVocab();
}

function getVocabLessonFilterOptions() {
  const map = new Map();
  hwPinnedVocab.forEach(v => {
    const lk = v.lessonKey || LESSON_KEY;
    const lbl = getVocabLessonLabel(v);
    if (!map.has(lk)) map.set(lk, { key: lk, label: lbl, count: 0 });
    map.get(lk).count++;
  });
  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
}

function loadHwVocab() {
  let merged = [];
  let migrated = false;
  try {
    const rawGlobal = localStorage.getItem(GLOBAL_VOCAB_STORAGE_KEY);
    if (rawGlobal) {
      const parsed = JSON.parse(rawGlobal);
      if (Array.isArray(parsed)) merged = parsed;
    }
  } catch (_) {}

  // Auto-migrate legacy per-lesson keys (hw_vocab_<lessonKey>) into global notebook
  try {
    const legacyKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("hw_vocab_")) legacyKeys.push(k);
    }
    legacyKeys.forEach(k => {
      const lk = k.slice("hw_vocab_".length) || LESSON_KEY;
      try {
        const arr = JSON.parse(localStorage.getItem(k) || "[]");
        if (Array.isArray(arr)) {
          arr.forEach(item => {
            if (!item || !item.word) return;
            const cid = item.cardId || "general";
            const dup = merged.find(m =>
              norm(m.word) === norm(item.word) &&
              (m.cardId || "general") === cid &&
              (m.lessonKey || LESSON_KEY) === lk
            );
            if (!dup) {
              merged.push({
                word: item.word,
                pos: item.pos || "",
                vi: item.vi || "",
                audio: item.audio || "",
                cardId: cid,
                lessonKey: lk,
                lessonTitle: lk === LESSON_KEY ? getCurrentLessonLabel() : (item.lessonTitle || formatLessonKeyLabel(lk))
              });
            }
          });
        }
        localStorage.removeItem(k);
        migrated = true;
      } catch (_) {}
    });
  } catch (_) {}

  // Ensure every entry has lessonKey & refresh current lesson's nice title
  const curLabel = getCurrentLessonLabel();
  merged.forEach(v => {
    if (!v.lessonKey) { v.lessonKey = LESSON_KEY; migrated = true; }
    if (v.lessonKey === LESSON_KEY && v.lessonTitle !== curLabel) {
      v.lessonTitle = curLabel;
      migrated = true;
    } else if (!v.lessonTitle) {
      v.lessonTitle = formatLessonKeyLabel(v.lessonKey);
      migrated = true;
    }
  });

  hwPinnedVocab = merged;
  if (migrated) saveHwVocab();
  renderHwVocab();
}

function saveHwVocab() {
  try { localStorage.setItem(GLOBAL_VOCAB_STORAGE_KEY, JSON.stringify(hwPinnedVocab)); } catch (_) {}
}

function renderVocabChipHtml(v, idx, removeFnName) {
  return `
    <span class="svf-chip">
      <button class="svf-spk" type="button" onclick="speakEnglish('${esc(v.word).replace(/'/g, "\\'")}', '${esc(v.audio || "").replace(/'/g, "\\'")}')" title="Nghe phát âm">🔊</button>
      <b>${esc(v.word)}</b>${v.pos ? ` <span class="svf-pos">(${esc(v.pos)})</span>` : ""}: ${esc(v.vi)}
      <button class="svf-del" type="button" onclick="${removeFnName}(${idx})" title="Xóa">×</button>
    </span>
  `;
}

function renderLessonTagHtml(v) {
  const lbl = getVocabLessonLabel(v);
  return `<span style="display:inline-block;font-size:10.5px;font-weight:700;color:#0d47a1;background:#e3f2fd;border:1px solid #bbdefb;border-radius:4px;padding:0 5px;margin-left:4px;vertical-align:1px;">${esc(lbl)}</span>`;
}

function buildVocabFilterBarHtml(opts, filteredCount, totalCount) {
  if (!totalCount) return "";
  return `
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;padding:6px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12px;">
      <label style="font-weight:700;color:#475569;white-space:nowrap;">📚 Lọc theo bài:</label>
      <select onchange="setVocabLessonFilter(this.value)" style="flex:1;min-width:140px;font-family:inherit;font-size:12.2px;font-weight:700;color:#0d47a1;padding:3px 7px;border:1.5px solid #90caf9;border-radius:6px;background:#fff;cursor:pointer;">
        <option value="ALL" ${vnFilterLesson === "ALL" ? "selected" : ""}>Tất cả các bài (${totalCount} từ)</option>
        ${opts.map(o => `<option value="${esc(o.key)}" ${vnFilterLesson === o.key ? "selected" : ""}>${esc(o.label)} (${o.count} từ)${o.key === LESSON_KEY ? " ★" : ""}</option>`).join("")}
      </select>
    </div>
  `;
}

function renderHwVocab() {
  // 1. Render per-exercise vocab footers inside card-hw1..8 (CURRENT LESSON ONLY)
  (HW_SECTIONS || []).map(s => `card-${s.id}`).forEach(cid => {
    const box = document.getElementById(`hwVocabFooter-${cid}`);
    if (!box) return;
    const subItems = hwPinnedVocab
      .map((v, globalIdx) => ({ v, globalIdx }))
      .filter(item => (item.v.lessonKey || LESSON_KEY) === LESSON_KEY && item.v.cardId === cid);
    box.classList.toggle("has-items", subItems.length > 0);
    if (!subItems.length) { box.innerHTML = ""; return; }
    box.innerHTML = `
      <div class="svf-head">
        <div class="svf-title">📖 Từ vựng đã tra (${getHwCardLabel(cid)}):</div>
        <div class="svf-exp-btns">
          <button class="svf-mini-btn" type="button" onclick="exportVocabTablePDF('hw', '${cid}')">📄 PDF</button>
          <button class="svf-mini-btn xls" type="button" onclick="exportVocabTableExcel('hw', '${cid}')">📊 Excel</button>
        </div>
      </div>
      <div class="svf-list">
        ${subItems.map(item => renderVocabChipHtml(item.v, item.globalIdx, "removeHwVocab")).join("")}
      </div>
    `;
  });

  // 1b. Render Part A footer inside #lessonAccBody (CURRENT LESSON ONLY)
  const paBox = document.getElementById("partAVocabFooter");
  if (paBox) {
    const paItems = hwPinnedVocab
      .map((v, globalIdx) => ({ v, globalIdx }))
      .filter(item => (item.v.lessonKey || LESSON_KEY) === LESSON_KEY && item.v.cardId === "part-a");
    paBox.classList.toggle("has-items", paItems.length > 0);
    if (!paItems.length) { paBox.innerHTML = ""; }
    else {
      paBox.innerHTML = `
        <div class="svf-head">
          <div class="svf-title">📖 Từ vựng đã lưu từ Part A:</div>
          <div class="svf-exp-btns">
            <button class="svf-mini-btn" type="button" onclick="exportVocabTablePDF('hw', 'part-a')">📄 PDF</button>
            <button class="svf-mini-btn xls" type="button" onclick="exportVocabTableExcel('hw', 'part-a')">📊 Excel</button>
          </div>
        </div>
        <div class="svf-list">
          ${paItems.map(item => renderVocabChipHtml(item.v, item.globalIdx, "removeHwVocab")).join("")}
        </div>
      `;
    }
  }

  // Validate filter value if selected lesson no longer has words
  const lessonOpts = getVocabLessonFilterOptions();
  if (vnFilterLesson !== "ALL" && !lessonOpts.some(o => o.key === vnFilterLesson)) {
    vnFilterLesson = "ALL";
  }

  const totalCount = hwPinnedVocab.length;
  const filteredEntries = hwPinnedVocab
    .map((v, globalIdx) => ({ v, globalIdx }))
    .filter(item => vnFilterLesson === "ALL" || (item.v.lessonKey || LESSON_KEY) === vnFilterLesson);
  const filterBarHtml = buildVocabFilterBarHtml(lessonOpts, filteredEntries.length, totalCount);

  // 2. Render consolidated summary card (OUTSIDE lock zone) — GLOBAL NOTEBOOK WITH FILTER
  const card = document.getElementById("hwVocabCard");
  const list = document.getElementById("hwVocabList");
  const cnt = document.getElementById("hwVocabCount");
  if (card && list) {
    card.classList.toggle("has-items", totalCount > 0);
    if (cnt) cnt.textContent = vnFilterLesson === "ALL" ? String(totalCount) : `${filteredEntries.length}/${totalCount}`;
    list.innerHTML = (totalCount ? `<div style="width:100%;">${filterBarHtml}</div>` : "") + filteredEntries.map(({ v, globalIdx }) => `
      <span class="svf-chip">
        <button class="svf-spk" type="button" onclick="speakEnglish('${esc(v.word).replace(/'/g, "\\'")}', '${esc(v.audio || "").replace(/'/g, "\\'")}')" title="Nghe phát âm">🔊</button>
        <b>${esc(v.word)}</b>${v.pos ? ` <span class="svf-pos">(${esc(v.pos)})</span>` : ""}: ${esc(v.vi)}
        ${renderLessonTagHtml(v)}
        <span class="vnd-sec-tag">${esc(getHwCardLabel(v.cardId || "general"))}</span>
        <button class="svf-del" type="button" onclick="removeHwVocab(${globalIdx})" title="Xóa">×</button>
      </span>
    `).join("");
  }

  // 3. Sync Floating Sổ từ vựng button count & drawer list — GLOBAL NOTEBOOK WITH FILTER
  const fabCnt = document.getElementById("vnFabCount");
  const headCnt = document.getElementById("vndHeadCount");
  if (fabCnt) fabCnt.textContent = String(totalCount);
  if (headCnt) headCnt.textContent = vnFilterLesson === "ALL" ? String(totalCount) : `${filteredEntries.length}/${totalCount}`;

  const dList = document.getElementById("vndSavedList");
  if (dList) {
    if (!totalCount) {
      dList.innerHTML = `<div class="vnd-empty">Chưa có từ nào trong sổ.<br/>Hãy gõ từ vào ô trên hoặc bôi đen chữ trên trang để lưu nhé!</div>`;
    } else {
      dList.innerHTML = filterBarHtml + filteredEntries.map(({ v, globalIdx }) => `
        <div class="vnd-item">
          <button class="svf-spk" type="button" onclick="speakEnglish('${esc(v.word).replace(/'/g, "\\'")}', '${esc(v.audio || "").replace(/'/g, "\\'")}')" title="Nghe phát âm">🔊</button>
          <div class="vnd-item-body">
            <b>${esc(v.word)}</b>${v.pos ? ` <span class="svf-pos">(${esc(v.pos)})</span>` : ""}: ${esc(v.vi)}
            ${renderLessonTagHtml(v)}
            <span class="vnd-sec-tag">${esc(getHwCardLabel(v.cardId || "general"))}</span>
          </div>
          <button class="svf-del" type="button" onclick="removeHwVocab(${globalIdx})" title="Xóa">×</button>
        </div>
      `).join("");
    }
  }

  // 4. Refresh "+ Sổ" buttons state inside Vocab List if rendered
  if (typeof syncVocabListSavedBadges === "function") syncVocabListSavedBadges();
}

let vnToastTimer = null;
function flashVocabNotebookFab(toastMsg) {
  const fab = document.getElementById("vocabNotebookFab");
  if (fab) {
    fab.classList.remove("pulse-save");
    void fab.offsetWidth;
    fab.classList.add("pulse-save");
  }
  const mt = document.getElementById("vnMiniToast");
  if (mt && toastMsg) {
    mt.textContent = toastMsg;
    mt.classList.add("show");
    if (vnToastTimer) clearTimeout(vnToastTimer);
    vnToastTimer = setTimeout(() => mt.classList.remove("show"), 2600);
  }
}

function addWordToNotebook(word, pos, vi, cardId, audio) {
  const cleanW = String(word || "").trim();
  const cleanVi = String(vi || "").trim();
  if (!cleanW || !cleanVi) return false;
  const cid = cardId || "general";
  const curKey = LESSON_KEY;
  const curTitle = getCurrentLessonLabel();
  const existing = hwPinnedVocab.find(v =>
    norm(v.word) === norm(cleanW) &&
    (v.cardId || "general") === cid &&
    (v.lessonKey || LESSON_KEY) === curKey
  );
  if (existing) {
    existing.vi = cleanVi;
    if (pos) existing.pos = pos;
    if (audio) existing.audio = audio;
    existing.lessonTitle = curTitle;
  } else {
    hwPinnedVocab.push({
      word: cleanW,
      pos: pos || "",
      vi: cleanVi,
      audio: audio || "",
      cardId: cid,
      lessonKey: curKey,
      lessonTitle: curTitle
    });
  }
  saveHwVocab();
  renderHwVocab();
  const lbl = getHwCardLabel(cid);
  flashVocabNotebookFab(`✓ Đã lưu "${cleanW}" vào Sổ từ vựng (${curTitle} • ${lbl})`);
  return true;
}

function removeHwVocab(idx) {
  hwPinnedVocab.splice(idx, 1);
  saveHwVocab();
  renderHwVocab();
}

let clearVocabArmedBtn = null, clearVocabTimer = null;
function clearHwVocab(btnEl) {
  if (!hwPinnedVocab.length) return;
  if (btnEl && clearVocabArmedBtn !== btnEl) {
    clearVocabArmedBtn = btnEl;
    if (!btnEl.dataset.origTxt) btnEl.dataset.origTxt = btnEl.textContent;
    btnEl.textContent = vnFilterLesson === "ALL" ? "Bấm lại xóa hết" : "Xóa bài đang lọc";
    btnEl.style.background = "#c5221f";
    btnEl.style.color = "#fff";
    if (clearVocabTimer) clearTimeout(clearVocabTimer);
    clearVocabTimer = setTimeout(() => {
      btnEl.textContent = btnEl.dataset.origTxt;
      btnEl.style.background = "";
      btnEl.style.color = "";
      clearVocabArmedBtn = null;
    }, 3000);
    return;
  }
  if (clearVocabArmedBtn) {
    clearVocabArmedBtn.textContent = clearVocabArmedBtn.dataset.origTxt || "Xóa hết";
    clearVocabArmedBtn.style.background = "";
    clearVocabArmedBtn.style.color = "";
    clearVocabArmedBtn = null;
  }
  if (vnFilterLesson === "ALL") {
    hwPinnedVocab = [];
    flashVocabNotebookFab("Đã xóa sạch toàn bộ Sổ từ vựng.");
  } else {
    const lbl = formatLessonKeyLabel(vnFilterLesson);
    hwPinnedVocab = hwPinnedVocab.filter(v => (v.lessonKey || LESSON_KEY) !== vnFilterLesson);
    vnFilterLesson = "ALL";
    flashVocabNotebookFab(`Đã xóa từ vựng của ${lbl}.`);
  }
  saveHwVocab();
  renderHwVocab();
}

function renderSlideVocabFooter() {
  const box = document.getElementById("slideVocabFooter");
  if (!box) return;
  const data = getSlideAnnot(currentSlideIdx);
  const items = data.vocab || [];
  box.classList.toggle("has-items", items.length > 0);
  if (!items.length) { box.innerHTML = ""; return; }
  box.innerHTML = `
    <div class="svf-head">
      <div class="svf-title">📖 Từ vựng đã ghim trên slide này:</div>
      <div class="svf-exp-btns">
        <button class="svf-mini-btn" type="button" onclick="exportVocabTablePDF('slides')">📄 Bảng PDF</button>
        <button class="svf-mini-btn xls" type="button" onclick="exportVocabTableExcel('slides')">📊 Excel</button>
      </div>
    </div>
    <div class="svf-list">
      ${items.map((v, i) => renderVocabChipHtml(v, i, "removeSlideVocab")).join("")}
    </div>
  `;
  requestAnimationFrame(() => syncAnnotCanvasSize());
}
function removeSlideVocab(idx) {
  const data = getSlideAnnot(currentSlideIdx);
  if (data.vocab) data.vocab.splice(idx, 1);
  renderSlideVocabFooter();
  scheduleSavePaAnnot();
}

const dictLookupCache = {};

function lookupLocalDict(raw) {
  const k = norm(raw);
  if (!k) return null;
  if (LOCAL_DICT[k]) return LOCAL_DICT[k];
  const tries = [];
  if (k.endsWith("ies") && k.length > 4) tries.push(k.slice(0, -3) + "y");
  if (k.endsWith("es") && k.length > 3) tries.push(k.slice(0, -2));
  if (k.endsWith("s") && k.length > 3) tries.push(k.slice(0, -1));
  if (k.endsWith("ed") && k.length > 4) { tries.push(k.slice(0, -2)); tries.push(k.slice(0, -1)); }
  if (k.endsWith("ing") && k.length > 5) { tries.push(k.slice(0, -3)); tries.push(k.slice(0, -3) + "e"); }
  for (const t of tries) {
    if (LOCAL_DICT[t]) return LOCAL_DICT[t];
  }
  return null;
}

function getWordAtPoint(clientX, clientY) {
  let range = null;
  if (document.caretRangeFromPoint) {
    range = document.caretRangeFromPoint(clientX, clientY);
  } else if (document.caretPositionFromPoint) {
    const pos = document.caretPositionFromPoint(clientX, clientY);
    if (pos) {
      range = document.createRange();
      range.setStart(pos.offsetNode, pos.offset);
      range.collapse(true);
    }
  }
  if (!range || !range.startContainer || range.startContainer.nodeType !== Node.TEXT_NODE) return "";
  const txt = range.startContainer.nodeValue || "";
  const off = Math.min(range.startOffset, Math.max(0, txt.length - 1));
  const isWordCh = ch => /[a-zA-Z'\-]/.test(ch);
  let s = off, e = off;
  if (!isWordCh(txt[s]) && s > 0 && isWordCh(txt[s - 1])) s--;
  if (!isWordCh(txt[s])) return "";
  while (s > 0 && isWordCh(txt[s - 1])) s--;
  while (e < txt.length && isWordCh(txt[e])) e++;
  return txt.slice(s, e).replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "").trim();
}

function getEditedDictValues() {
  const wInp = document.getElementById("dictPopWordInp");
  const vInp = document.getElementById("dictPopViInp");
  const word = (wInp && wInp.value.trim()) || dictCurrent.word;
  const vi = (vInp && vInp.value.trim()) || dictCurrent.vi;
  return { word, vi };
}

function confirmDictEnter() {
  if (dictCurrent.inPresenter) pinDictToSlide(false);
  else pinDictToHomework();
}

function pinDictToSlide(insertOnSlide) {
  const { word, vi } = getEditedDictValues();
  if (!word || !vi) {
    const vInp = document.getElementById("dictPopViInp");
    if (vInp) vInp.focus();
    return;
  }
  const targetIdx = currentSlideIdx;
  const data = getSlideAnnot(targetIdx);
  const existing = data.vocab.find(v => norm(v.word) === norm(word));
  if (existing) {
    existing.vi = vi;
    if (dictCurrent.pos) existing.pos = dictCurrent.pos;
  } else {
    data.vocab.push({ word, pos: dictCurrent.pos, vi, audio: dictCurrent.audio || "" });
  }
  renderSlideVocabFooter();

  if (insertOnSlide) {
    const card = document.getElementById("presSlideCard");
    let nx = 0.62, ny = 0.14;
    if (card && dictCurrent.rect) {
      const cr = card.getBoundingClientRect();
      if (cr.width && cr.height) {
        nx = Math.max(0.03, Math.min(0.72, (dictCurrent.rect.left - cr.left) / cr.width));
        ny = Math.max(0.04, Math.min(0.88, (dictCurrent.rect.bottom - cr.top + 6) / cr.height));
      }
    }
    const label = `${word}${dictCurrent.pos ? " (" + dictCurrent.pos + ")" : ""}: ${vi}`;
    data.notes.push({ x: nx, y: ny, text: label, color: annotColor || "#d32f2f", fontSize: 14 });
    data.undoStack.push({ type: "add_note" });
    renderAnnotNotes();
    if (lessonRenderedOnce) renderPaNotes(targetIdx);
  }
  scheduleSavePaAnnot();
  closeDictPopover();
}

function pinDictToHomework() {
  const { word, vi } = getEditedDictValues();
  if (!word || !vi) {
    const vInp = document.getElementById("dictPopViInp");
    if (vInp) vInp.focus();
    return;
  }
  const cid = dictCurrent.hwCardId || "general";
  addWordToNotebook(word, dictCurrent.pos, vi, cid, dictCurrent.audio || "");
  closeDictPopover();
  const lbl = getHwCardLabel(cid);
  setToast(`✓ Đã lưu "${word}" (${lbl}) vào Sổ từ vựng.`, "#137333");
}

function hideDictFab() {
  const fab = document.getElementById("dictFabBtn");
  if (fab) fab.style.display = "none";
}
function closeDictPopover() {
  const pop = document.getElementById("dictPopover");
  if (pop) pop.style.display = "none";
}

function playDictAudio() {
  const { word } = getEditedDictValues();
  speakEnglish(word || dictCurrent.word, dictCurrent.audio);
}

function relookupDictInput() {
  const wInp = document.getElementById("dictPopWordInp");
  const w = wInp ? wInp.value.trim() : "";
  if (!w) return;
  dictCurrent.word = w;
  runDictLookup(w);
}

async function fetchGoogleTranslate(text) {
  try {
    const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&dt=bd&q=${encodeURIComponent(text)}`);
    if (!res.ok) return { vi: "", pos: "" };
    const d = await res.json();
    const vi = (d && Array.isArray(d[0])) ? d[0].map(x => x[0]).join("").trim() : "";
    const rawPos = (d && Array.isArray(d[1]) && d[1][0] && d[1][0][0]) ? d[1][0][0] : "";
    return { vi, pos: abbreviatePos(rawPos) };
  } catch (_) {
    return { vi: "", pos: "" };
  }
}

async function fetchMyMemoryTranslate(text) {
  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|vi`);
    if (!res.ok) return "";
    const d = await res.json();
    const t = d && d.responseData && d.responseData.translatedText ? String(d.responseData.translatedText).trim() : "";
    if (!t || t.toUpperCase().includes("MYMEMORY WARNING")) return "";
    return t;
  } catch (_) {
    return "";
  }
}

async function fetchEnDictInfo(text) {
  const single = text.trim().replace(/[^a-zA-Z'-]/g, "");
  if (!single || text.includes(" ")) return null;
  const tryLookup = async (w) => {
    try {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`);
      if (!res.ok) return null;
      const arr = await res.json();
      return Array.isArray(arr) && arr[0] ? arr[0] : null;
    } catch (_) { return null; }
  };
  let entry = await tryLookup(single);
  if (!entry && single.endsWith("s") && single.length > 3) entry = await tryLookup(single.slice(0, -1));
  if (!entry && single.endsWith("ed") && single.length > 4) entry = await tryLookup(single.slice(0, -2));
  if (!entry && single.endsWith("ing") && single.length > 5) entry = await tryLookup(single.slice(0, -3));
  if (!entry) return null;

  const au = (entry.phonetics || []).find(p => p.audio) || {};
  const m0 = (entry.meanings || [])[0];
  return {
    pos: m0 ? abbreviatePos(m0.partOfSpeech) : "",
    def: (m0 && m0.definitions && m0.definitions[0] && m0.definitions[0].definition) || "",
    audio: au.audio || ""
  };
}

function setDictPosUi(pos) {
  const el = document.getElementById("dictPopPos");
  if (!el) return;
  if (pos) {
    el.textContent = `(${pos})`;
    el.style.display = "inline-block";
  } else {
    el.textContent = "";
    el.style.display = "none";
  }
}

function openDictPopover() {
  hideDictFab();
  const pop = document.getElementById("dictPopover");
  if (!pop || !dictCurrent.word) return;

  const r = dictCurrent.rect || { left: 100, top: 100, bottom: 120 };
  const left = Math.max(12, Math.min(window.innerWidth - 336, r.left));
  const below = (r.bottom + 220 < window.innerHeight);
  const top = Math.max(12, below ? r.bottom + 8 : Math.max(12, (r.top || r.bottom) - 210));
  pop.style.left = left + "px";
  pop.style.top = top + "px";
  pop.style.display = "block";

  const acts = document.getElementById("dictPopActions");
  if (dictCurrent.inPresenter) {
    acts.innerHTML = `
      <button class="dict-act-btn primary" type="button" onclick="pinDictToSlide(true)">📌 Chèn lên slide (+ cuối)</button>
      <button class="dict-act-btn" type="button" onclick="pinDictToSlide(false)">📋 Chỉ ghim cuối slide</button>
    `;
  } else {
    const cid = dictCurrent.hwCardId || "general";
    const lbl = (cid.startsWith("card-") || cid === "part-a" || cid === "listening-lab")
      ? `📌 Lưu vào Sổ (${getHwCardLabel(cid)})`
      : "📌 Lưu vào Sổ từ vựng";
    acts.innerHTML = `
      <button class="dict-act-btn primary" type="button" onclick="pinDictToHomework()">${lbl}</button>
    `;
  }

  runDictLookup(dictCurrent.word.trim());
}

async function runDictLookup(cleanWord) {
  const lookupKey = norm(cleanWord);
  const wInp = document.getElementById("dictPopWordInp");
  const vInp = document.getElementById("dictPopViInp");
  const enEl = document.getElementById("dictPopEn");
  const srcEl = document.getElementById("dictPopSrc");

  if (wInp) wInp.value = cleanWord;
  setDictPosUi("");
  if (vInp) { vInp.value = ""; vInp.placeholder = "Đang tra nghĩa..."; }
  if (enEl) { enEl.textContent = ""; enEl.style.display = "none"; }
  if (srcEl) srcEl.textContent = "⏳ Đang tra...";
  dictCurrent.pos = ""; dictCurrent.vi = ""; dictCurrent.en = ""; dictCurrent.audio = "";

  const reqToken = `${lookupKey}-${Date.now()}`;
  runDictLookup._last = reqToken;

  // Layer 1: Built-in Lesson 08 dictionary (instant match + suffix stripping)
  const localHit = lookupLocalDict(cleanWord);
  if (localHit) {
    dictCurrent.pos = localHit[0];
    dictCurrent.vi = localHit[1];
    setDictPosUi(dictCurrent.pos);
    if (vInp) vInp.value = dictCurrent.vi;
    if (srcEl) srcEl.textContent = "⚡ Có sẵn";
    fetchEnDictInfo(cleanWord).then(enInfo => {
      if (!enInfo || runDictLookup._last !== reqToken) return;
      dictCurrent.audio = enInfo.audio || "";
      if (enInfo.def && enEl) {
        dictCurrent.en = enInfo.def;
        enEl.textContent = enInfo.def;
        enEl.style.display = "block";
      }
    });
    return;
  }

  // Cached online result
  if (dictLookupCache[lookupKey]) {
    const c = dictLookupCache[lookupKey];
    dictCurrent.pos = c.pos; dictCurrent.vi = c.vi; dictCurrent.audio = c.audio; dictCurrent.en = c.en;
    setDictPosUi(c.pos);
    if (vInp) vInp.value = c.vi;
    if (c.en && enEl) { enEl.textContent = c.en; enEl.style.display = "block"; }
    if (srcEl) srcEl.textContent = "🌐 Online";
    return;
  }

  // Layer 2 & 3: Google Translate (dt=t&dt=bd) + English Dictionary API in parallel, fallback to MyMemory
  const [gtRes, enInfo] = await Promise.all([
    fetchGoogleTranslate(cleanWord),
    fetchEnDictInfo(cleanWord)
  ]);
  if (runDictLookup._last !== reqToken) return;

  let viMean = gtRes.vi;
  if (!viMean || norm(viMean) === lookupKey) {
    const mmMean = await fetchMyMemoryTranslate(cleanWord);
    if (runDictLookup._last !== reqToken) return;
    if (mmMean) viMean = mmMean;
  }

  let finalPos = (enInfo && enInfo.pos) || gtRes.pos || "";
  if (!finalPos && cleanWord.includes(" ")) finalPos = "phr";

  dictCurrent.vi = viMean || "";
  dictCurrent.pos = finalPos;
  dictCurrent.audio = (enInfo && enInfo.audio) || "";
  dictCurrent.en = (enInfo && enInfo.def) || "";

  if (viMean || dictCurrent.en) {
    dictLookupCache[lookupKey] = { pos: finalPos, vi: dictCurrent.vi, audio: dictCurrent.audio, en: dictCurrent.en };
  }

  setDictPosUi(dictCurrent.pos);
  if (vInp) {
    vInp.value = dictCurrent.vi;
    vInp.placeholder = "Tự nhập nghĩa tiếng Việt...";
    if (!dictCurrent.vi) vInp.focus();
  }
  if (dictCurrent.en && enEl) {
    enEl.textContent = dictCurrent.en;
    enEl.style.display = "block";
  }
  if (srcEl) srcEl.textContent = (dictCurrent.vi || dictCurrent.en) ? "🌐 Online" : "✏️ Tự nhập";
}

function detectVocabCardId(el) {
  if (!el || !el.closest) return "general";
  const ex = el.closest(".ex-card");
  if (ex && ex.id) return ex.id;
  if (el.closest("#lessonAccordion")) return "part-a";
  if (el.closest("#vocabListAccordion")) return "vocab-list";
  if (el.closest("#listeningLabAccordion")) return "listening-lab";
  return "general";
}

function triggerSingleWordLookup(e, inPres) {
  const w = getWordAtPoint(e.clientX, e.clientY);
  if (!w || !/[a-zA-Z]/.test(w)) return false;
  dictCurrent.word = w;
  dictCurrent.inPresenter = inPres;
  dictCurrent.inPartAScroll = false;
  dictCurrent.paSlideIdx = -1;
  dictCurrent.hwCardId = inPres ? "general" : detectVocabCardId(e.target);
  dictCurrent.rect = { left: e.clientX - 10, top: e.clientY - 10, bottom: e.clientY + 14 };
  openDictPopover();
  return true;
}

document.addEventListener("mouseup", (e) => {
  if (e.target && (e.target.closest("#dictPopover") || e.target.closest("#dictFabBtn") || e.target.closest("#hwHlBar") || e.target.closest("#paStickyWrap") || e.target.closest("#paRestoreFab") || e.target.closest(".pa-block-foot") || e.target.closest(".pres-pad-head") || e.target.closest("#vocabNotebookDrawer") || e.target.closest("#vocabNotebookFab") || e.target.closest("#vocabQuizOverlay"))) return;
  const overlay = document.getElementById("presenterOverlay");
  const inPres = overlay && overlay.classList.contains("open");
  if (inPres && annotTool !== "cursor" && annotTool !== "vocab") { hideDictFab(); return; }
  if (!inPres && paAnnotTool !== "cursor" && e.target && e.target.closest && e.target.closest("#lessonAccSlidesWrap")) {
    if (paAnnotTool === "highlighter") {
      applyPaTextHighlightFromSelection();
      hideDictFab();
      return;
    }
    if (paAnnotTool === "pen" || paAnnotTool === "line" || paAnnotTool === "text" || paAnnotTool === "eraser") {
      hideDictFab();
      return;
    }
    if (paAnnotTool === "vocab") {
      const stageEl = e.target.closest(".pa-content-stage");
      if (stageEl) {
        setTimeout(() => {
          const sel = window.getSelection();
          const txt = sel ? sel.toString().trim() : "";
          if (txt && txt.length <= 48 && /[a-zA-Z]/.test(txt)) {
            const rect = sel.getRangeAt(0).getBoundingClientRect();
            sel.removeAllRanges();
            dictCurrent.word = txt.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "") || txt;
            dictCurrent.inPresenter = false;
            dictCurrent.inPartAScroll = false;
            dictCurrent.paSlideIdx = -1;
            dictCurrent.hwCardId = "part-a";
            dictCurrent.rect = rect;
            openDictPopover();
            return;
          }
          const w = getWordAtPoint(e.clientX, e.clientY);
          if (w && /[a-zA-Z]/.test(w)) {
            dictCurrent.word = w;
            dictCurrent.inPresenter = false;
            dictCurrent.inPartAScroll = false;
            dictCurrent.paSlideIdx = -1;
            dictCurrent.hwCardId = "part-a";
            dictCurrent.rect = { left: e.clientX - 10, top: e.clientY - 10, bottom: e.clientY + 14 };
            openDictPopover();
          }
        }, 10);
      }
      return;
    }
  }

  setTimeout(() => {
    const sel = window.getSelection();
    const txt = sel ? sel.toString().trim() : "";

    // In Presenter "vocab" (D) mode: drag-select OR single-click opens popover immediately!
    if (inPres && annotTool === "vocab") {
      if (e.target && e.target.closest(".annot-toolbar, .pres-topbar, .pres-footer, .slide-vocab-footer")) return;
      if (txt && txt.length <= 48 && /[a-zA-Z]/.test(txt)) {
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        sel.removeAllRanges();
        dictCurrent.word = txt.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "") || txt;
        dictCurrent.inPresenter = true;
        dictCurrent.rect = rect;
        openDictPopover();
        return;
      }
      triggerSingleWordLookup(e, true);
      return;
    }

    const anchorEarly = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode) : null;
    const quickHlHit = !inPres && hwHlQuickMode && !hwHlEraseMode && txt && anchorEarly && (anchorEarly.closest("#homeworkContentLock") || anchorEarly.closest("#lessonAccordion") || anchorEarly.closest("#vocabListAccordion") || anchorEarly.closest("#listeningLabAccordion"));
    if (quickHlHit && sel.rangeCount > 0) {
      if (!anchorEarly.closest("input, textarea, select, button, .hw-hl-bar")) {
        applyHwRangeHighlight(sel.getRangeAt(0), hwHlColor);
        sel.removeAllRanges();
        hideDictFab();
        return;
      }
    }
    if (!txt || txt.length > 260) {
      hideDictFab();
      return;
    }
    const canDict = txt.length <= 48 && /[a-zA-Z]/.test(txt);
    if (!canDict) {
      const canHlOnly = !inPres && anchorEarly && (anchorEarly.closest("#homeworkContentLock") || anchorEarly.closest("#lessonAccordion") || anchorEarly.closest("#vocabListAccordion") || anchorEarly.closest("#listeningLabAccordion")) && !anchorEarly.closest("input, textarea, select, button, .hw-hl-bar");
      if (!canHlOnly) { hideDictFab(); return; }
    }
    const anchor = sel.anchorNode && (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode);
    if (!anchor) { hideDictFab(); return; }
    if (anchor.closest("input, textarea, select, .annot-toolbar, .pres-topbar, .top-bar, .hw-hl-bar")) { hideDictFab(); return; }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) { hideDictFab(); return; }

    // If Quick Highlight mode is ON inside Homework, highlight immediately!
    const inHwOrPartA = !inPres && (anchor.closest("#homeworkContentLock") || anchor.closest("#lessonAccordion") || anchor.closest("#vocabListAccordion") || anchor.closest("#listeningLabAccordion"));
    if (inHwOrPartA && hwHlQuickMode && !hwHlEraseMode) {
      applyHwRangeHighlight(range, hwHlColor);
      sel.removeAllRanges();
      hideDictFab();
      return;
    }

    hwLastSelRange = inHwOrPartA ? range.cloneRange() : null;
    dictCurrent.word = txt.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "") || txt;
    dictCurrent.inPresenter = inPres;
    dictCurrent.inPartAScroll = false;
    dictCurrent.paSlideIdx = -1;
    dictCurrent.hwCardId = inPres ? "general" : detectVocabCardId(anchor);
    dictCurrent.rect = rect;

    const fab = document.getElementById("dictFabBtn");
    const dictBtnEl = fab.querySelector(".sap-dict-btn");
    const sep = document.getElementById("sapHlSep");
    const hlWrap = document.getElementById("sapHlWrap");
    if (dictBtnEl) dictBtnEl.style.display = canDict ? "inline-block" : "none";
    if (sep && hlWrap) {
      sep.style.display = (inHwOrPartA && canDict) ? "inline-block" : "none";
      hlWrap.style.display = inHwOrPartA ? "inline-flex" : "none";
    }
    const estW = inHwOrPartA ? 185 : 92;
    fab.style.left = Math.max(10, Math.min(window.innerWidth - estW - 10, rect.right - estW / 2)) + "px";
    fab.style.top = Math.max(10, rect.top - 36) + "px";
    fab.style.display = "inline-flex";
  }, 15);
});

// Alt+Click single-word lookup anywhere (both Presenter & Homework!)
document.addEventListener("click", (e) => {
  if (!e.altKey) return;
  if (e.target && !e.target.closest(".pd-item, .ic-opt") && e.target.closest("input, textarea, select, button, #dictPopover, #vocabNotebookDrawer, #vocabQuizOverlay, .annot-toolbar, .pres-topbar, .top-bar")) return;
  const overlay = document.getElementById("presenterOverlay");
  const inPres = overlay && overlay.classList.contains("open");
  if (inPres && annotTool !== "cursor" && annotTool !== "vocab") return;
  if (triggerSingleWordLookup(e, inPres)) {
    e.preventDefault();
    e.stopPropagation();
  }
}, true);

document.addEventListener("mousedown", (e) => {
  if (e.target && !e.target.closest("#dictPopover") && !e.target.closest("#dictFabBtn")) {
    closeDictPopover();
    hideDictFab();
  }
});




/* ============================================================================
   VOCABULARY TABLE EXPORT (PDF & GENUINE EXCEL .XLSX)
   ============================================================================ */
function collectVocabRowsForExport(source, filterCardId, filterLessonKey) {
  const rows = [];
  if (source === "slides") {
    SLIDES.forEach((s, idx) => {
      const ann = slideAnnotations[idx];
      if (!ann || !ann.vocab || !ann.vocab.length) return;
      ann.vocab.forEach(v => {
        rows.push({ word: v.word, pos: v.pos || "", vi: v.vi || "", lesson: getCurrentLessonLabel(), section: `Slide ${idx + 1}` });
      });
    });
  } else if (source === "list") {
    UNIT_VOCAB_GROUPS.forEach(grp => {
      grp.items.forEach(it => {
        rows.push({ word: it.en, pos: it.pos, vi: it.vi + (it.note ? ` (${it.note})` : ""), lesson: getCurrentLessonLabel(), section: grp.shortLabel || grp.title });
      });
    });
  } else {
    const targetLesson = filterCardId ? LESSON_KEY : (filterLessonKey !== undefined ? filterLessonKey : vnFilterLesson);
    hwPinnedVocab.forEach(v => {
      const cid = v.cardId || "general";
      const lk = v.lessonKey || LESSON_KEY;
      if (filterCardId && (lk !== LESSON_KEY || cid !== filterCardId)) return;
      if (!filterCardId && targetLesson && targetLesson !== "ALL" && lk !== targetLesson) return;
      rows.push({
        word: v.word,
        pos: v.pos || "",
        vi: v.vi || "",
        lesson: getVocabLessonLabel(v),
        section: getHwCardLabel(cid)
      });
    });
  }
  return rows;
}

function getExportLessonMeta(source, filterCardId, filterLessonKey) {
  if (source === "slides" || source === "list" || filterCardId) {
    return { key: LESSON_KEY, label: getCurrentLessonLabel(), isAll: false };
  }
  const target = filterLessonKey !== undefined ? filterLessonKey : vnFilterLesson;
  if (!target || target === "ALL") {
    return { key: "PreIELTS_TatCa", label: "Tất cả các bài", isAll: true };
  }
  const hit = hwPinnedVocab.find(v => (v.lessonKey || LESSON_KEY) === target);
  return { key: target, label: hit ? getVocabLessonLabel(hit) : formatLessonKeyLabel(target), isAll: false };
}

function exportVocabTablePDF(source, filterCardId, filterLessonKey) {
  const rows = collectVocabRowsForExport(source, filterCardId, filterLessonKey);
  if (!rows.length) {
    setToast("⚠️ Chưa có từ vựng nào được ghim để xuất!", "#c5221f");
    return;
  }
  const meta = getExportLessonMeta(source, filterCardId, filterLessonKey);
  const showLessonCol = (source !== "slides" && source !== "list" && !filterCardId);
  const titleSub = source === "slides"
    ? `Từ vựng ghi chú trên lớp — ${meta.label}`
    : (source === "list"
      ? `Vocab List chính thức — ${meta.label}`
      : (filterCardId ? `Sổ từ vựng (${getHwCardLabel(filterCardId)}) — ${meta.label}` : `Sổ từ vựng tổng hợp — ${meta.label}`));
  const stuName = (verifiedStudent && verifiedStudent.name) || document.getElementById("stuNameInp").value.trim() || "";
  const dateStr = new Date().toLocaleDateString("vi-VN");

  const tableRowsHtml = rows.map((r, i) => `
    <tr>
      <td style="text-align:center; width:40px; font-weight:700; color:#546e7a;">${i + 1}</td>
      <td style="font-weight:800; color:#0d47a1;">${esc(r.word)}</td>
      <td style="text-align:center; font-style:italic; color:#546e7a; width:68px;">${esc(r.pos || "—")}</td>
      <td>${esc(r.vi)}</td>
      ${showLessonCol ? `<td style="color:#0d47a1; font-weight:600; width:135px;">${esc(r.lesson)}</td>` : ""}
      <td style="text-align:center; color:#475569; width:78px;">${esc(r.section)}</td>
    </tr>
  `).join("");

  const docHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>${esc(meta.key)}_Bang_Tu_Vung</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  body { font-family: "Be Vietnam Pro", Arial, sans-serif; color: #1f2328; margin: 18px; font-size: 13.5px; line-height: 1.45; }
  .toolbar { position: sticky; top: 0; background: #fff; border-bottom: 1.5px solid #cbd5e1; padding: 8px 0 10px; margin-bottom: 14px; display: flex; gap: 10px; align-items: center; }
  .pbtn { background: #1565c0; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-family: inherit; font-weight: 700; cursor: pointer; }
  .hdr { border-bottom: 3px solid #1565c0; padding-bottom: 8px; margin-bottom: 14px; }
  .hdr h1 { margin: 0 0 4px; font-size: 18.5px; color: #0d47a1; }
  .hdr .meta { font-size: 12.5px; color: #546e7a; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; vertical-align: middle; }
  th { background: #1565c0; color: #fff; font-weight: 800; text-align: center; }
  tr:nth-child(even) td { background: #f5f9fe; }
  @page { size: A4 portrait; margin: 12mm; }
  @media print { .toolbar { display: none !important; } body { margin: 0; } }
</style>
</head>
<body>
  <div class="toolbar">
    <button class="pbtn" type="button" onclick="window.print()">🖨️ In / Lưu PDF bảng từ vựng</button>
    <span style="font-size:12.8px; color:#475569;">Chọn <b>Save as PDF</b> (khổ dọc A4) để lưu bảng từ vựng.</span>
  </div>
  <div class="hdr">
    <h1>📖 ${esc(titleSub)}</h1>
    <div class="meta">${stuName ? `<b>Học sinh:</b> ${esc(stuName)} &nbsp;|&nbsp; ` : ""}<b>Tổng số:</b> ${rows.length} từ &nbsp;|&nbsp; <b>Ngày xuất:</b> ${esc(dateStr)}</div>
  </div>
  <table>
    <thead>
      <tr><th>STT</th><th>Từ vựng (Word)</th><th>Từ loại</th><th>Nghĩa tiếng Việt</th>${showLessonCol ? "<th>Bài học</th>" : ""}<th>Phần bài</th></tr>
    </thead>
    <tbody>${tableRowsHtml}</tbody>
  </table>
</body>
</html>`;

  const w = window.open("", "_blank");
  if (w && w.document) {
    w.document.open(); w.document.write(docHtml); w.document.close(); w.focus();
    setTimeout(() => { try { w.print(); } catch (_) {} }, 320);
  } else {
    const blob = new Blob([docHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${meta.key}_Bang_Tu_Vung.html`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
}

function xmlEsc(s) {
  return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
}

function crc32Bytes(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & (-(c & 1)));
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function buildStoreZipBytes(fileEntries) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  fileEntries.forEach(([name, contentStr]) => {
    const nameB = enc.encode(name);
    const dataB = enc.encode(contentStr);
    const crc = crc32Bytes(dataB);
    const size = dataB.length;

    const lfh = new Uint8Array(30 + nameB.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034B50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameB.length, true);
    lfh.set(nameB, 30);
    localParts.push(lfh, dataB);

    const cdh = new Uint8Array(46 + nameB.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014B50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameB.length, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameB, 46);
    centralParts.push(cdh);

    offset += lfh.length + size;
  });

  const cdLen = centralParts.reduce((s, a) => s + a.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(8, fileEntries.length, true);
  ev.setUint16(10, fileEntries.length, true);
  ev.setUint32(12, cdLen, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + cdLen + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  localParts.forEach(p => { out.set(p, pos); pos += p.length; });
  centralParts.forEach(p => { out.set(p, pos); pos += p.length; });
  out.set(eocd, pos);
  return out;
}

function exportVocabTableExcel(source, filterCardId, filterLessonKey) {
  const rows = collectVocabRowsForExport(source, filterCardId, filterLessonKey);
  if (!rows.length) {
    setToast("⚠️ Chưa có từ vựng nào được ghim để xuất!", "#c5221f");
    return;
  }
  const meta = getExportLessonMeta(source, filterCardId, filterLessonKey);
  const showLessonCol = (source !== "slides" && source !== "list" && !filterCardId);

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Tu vung" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="11"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FF0D47A1"/><name val="Arial"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1565C0"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF5F9FE"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD4E0EC"/></left>
      <right style="thin"><color rgb="FFD4E0EC"/></right>
      <top style="thin"><color rgb="FFD4E0EC"/></top>
      <bottom style="thin"><color rgb="FFD4E0EC"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

  const headerRowXml = showLessonCol
    ? `<row r="1" ht="24" customHeight="1">` +
        `<c r="A1" t="inlineStr" s="1"><is><t>STT</t></is></c>` +
        `<c r="B1" t="inlineStr" s="1"><is><t>Từ vựng (Word)</t></is></c>` +
        `<c r="C1" t="inlineStr" s="1"><is><t>Từ loại</t></is></c>` +
        `<c r="D1" t="inlineStr" s="1"><is><t>Nghĩa tiếng Việt</t></is></c>` +
        `<c r="E1" t="inlineStr" s="1"><is><t>Bài học</t></is></c>` +
        `<c r="F1" t="inlineStr" s="1"><is><t>Phần bài</t></is></c>` +
      `</row>`
    : `<row r="1" ht="24" customHeight="1">` +
        `<c r="A1" t="inlineStr" s="1"><is><t>STT</t></is></c>` +
        `<c r="B1" t="inlineStr" s="1"><is><t>Từ vựng (Word)</t></is></c>` +
        `<c r="C1" t="inlineStr" s="1"><is><t>Từ loại</t></is></c>` +
        `<c r="D1" t="inlineStr" s="1"><is><t>Nghĩa tiếng Việt</t></is></c>` +
        `<c r="E1" t="inlineStr" s="1"><is><t>Phần bài</t></is></c>` +
      `</row>`;

  const sheetRows = [headerRowXml];

  rows.forEach((r, i) => {
    const rn = i + 2;
    const baseS = (i % 2 === 1) ? 4 : 2;
    if (showLessonCol) {
      sheetRows.push(
        `<row r="${rn}" ht="21" customHeight="1">` +
          `<c r="A${rn}" s="${baseS}"><v>${i + 1}</v></c>` +
          `<c r="B${rn}" t="inlineStr" s="3"><is><t>${xmlEsc(r.word)}</t></is></c>` +
          `<c r="C${rn}" t="inlineStr" s="${baseS}"><is><t>${xmlEsc(r.pos || "")}</t></is></c>` +
          `<c r="D${rn}" t="inlineStr" s="${baseS}"><is><t>${xmlEsc(r.vi)}</t></is></c>` +
          `<c r="E${rn}" t="inlineStr" s="${baseS}"><is><t>${xmlEsc(r.lesson || "")}</t></is></c>` +
          `<c r="F${rn}" t="inlineStr" s="${baseS}"><is><t>${xmlEsc(r.section)}</t></is></c>` +
        `</row>`
      );
    } else {
      sheetRows.push(
        `<row r="${rn}" ht="21" customHeight="1">` +
          `<c r="A${rn}" s="${baseS}"><v>${i + 1}</v></c>` +
          `<c r="B${rn}" t="inlineStr" s="3"><is><t>${xmlEsc(r.word)}</t></is></c>` +
          `<c r="C${rn}" t="inlineStr" s="${baseS}"><is><t>${xmlEsc(r.pos || "")}</t></is></c>` +
          `<c r="D${rn}" t="inlineStr" s="${baseS}"><is><t>${xmlEsc(r.vi)}</t></is></c>` +
          `<c r="E${rn}" t="inlineStr" s="${baseS}"><is><t>${xmlEsc(r.section)}</t></is></c>` +
        `</row>`
      );
    }
  });

  const colsXml = showLessonCol
    ? `<cols>
    <col min="1" max="1" width="7" customWidth="1"/>
    <col min="2" max="2" width="24" customWidth="1"/>
    <col min="3" max="3" width="11" customWidth="1"/>
    <col min="4" max="4" width="38" customWidth="1"/>
    <col min="5" max="5" width="26" customWidth="1"/>
    <col min="6" max="6" width="14" customWidth="1"/>
  </cols>`
    : `<cols>
    <col min="1" max="1" width="7" customWidth="1"/>
    <col min="2" max="2" width="24" customWidth="1"/>
    <col min="3" max="3" width="11" customWidth="1"/>
    <col min="4" max="4" width="40" customWidth="1"/>
    <col min="5" max="5" width="14" customWidth="1"/>
  </cols>`;

  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>${sheetRows.join("")}</sheetData>
</worksheet>`;

  const bytes = buildStoreZipBytes([
    ["[Content_Types].xml", contentTypes],
    ["_rels/.rels", rels],
    ["xl/workbook.xml", workbook],
    ["xl/_rels/workbook.xml.rels", wbRels],
    ["xl/styles.xml", styles],
    ["xl/worksheets/sheet1.xml", sheet1]
  ]);

  const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const suffix = source === "slides" ? "Slides" : (source === "list" ? "VocabList" : (filterCardId ? getHwCardLabel(filterCardId).replace(/\s+/g, "") : "SoTuVung"));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${meta.key}_TuVung_${suffix}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  setToast(`✓ Đã tải file Excel (${rows.length} từ vựng)!`, "#137333");
}

let vocabListRenderedOnce = false;
function toggleVocabListAccordion() {
  const body = document.getElementById("vocabListAccBody");
  const btn = document.getElementById("vlToggleBtn");
  const open = body.classList.toggle("open");
  if (open && !vocabListRenderedOnce) {
    vocabListRenderedOnce = true;
    renderVocabListBody();
  }
  btn.textContent = open ? "Thu gọn ▲" : "Bung ra xem ▾";
}

function addFromVocabList(btnEl, word, pos, vi) {
  addWordToNotebook(word, pos, vi, "vocab-list", "");
  if (btnEl) {
    btnEl.classList.add("added");
    btnEl.textContent = "✓ Đã lưu";
  }
}

function syncVocabListSavedBadges() {
  document.querySelectorAll("#vocabListContent .vl-add-btn").forEach(btn => {
    const w = norm(btn.dataset.word || "");
    const saved = hwPinnedVocab.some(v => norm(v.word) === w);
    btn.classList.toggle("added", saved);
    btn.textContent = saved ? "✓ Đã lưu" : "+ Sổ";
  });
}

function renderVocabListBody() {
  const container = document.getElementById("vocabListContent");
  if (!container) return;
  const q = norm((document.getElementById("vlFilterInp") && document.getElementById("vlFilterInp").value) || "");
  let htmlOut = "";

  const activeGroups = UNIT_VOCAB_GROUPS.filter(g => (g.band || "active") !== "passive");
  const passiveGroups = UNIT_VOCAB_GROUPS.filter(g => g.band === "passive");

  const renderGroup = (g) => {
    const filtered = g.items.filter(it => {
      if (!q) return true;
      return norm(it.en).includes(q) || norm(it.vi).includes(q) || norm(it.note || "").includes(q);
    });
    if (!filtered.length) return "";
    const isPassive = g.band === "passive";
    if (g.isChipGroup) {
      return `
        <div class="vl-sub-title ${isPassive ? "amber" : ""}">${esc(g.title)}</div>
        <div class="vl-kw-grid">
          ${filtered.map(it => {
            const safeW = esc(it.en).replace(/'/g, "\\'");
            const safeVi = esc(it.vi).replace(/'/g, "\\'");
            const safePos = esc(it.pos).replace(/'/g, "\\'");
            const saved = hwPinnedVocab.some(v => norm(v.word) === norm(it.en));
            return `<span class="vl-kw-chip">
              <button class="svf-spk" type="button" onclick="speakEnglish('${safeW}')" title="Nghe phát âm">🔊</button>
              <b>${esc(it.en)}</b> <i>(${esc(it.pos)})</i>: ${esc(it.vi)}
              <button class="vl-mini-btn vl-add-btn ${saved ? "added" : ""}" data-word="${esc(it.en)}" type="button" onclick="addFromVocabList(this, '${safeW}', '${safePos}', '${safeVi}')">${saved ? "✓ Đã lưu" : "+ Sổ"}</button>
            </span>`;
          }).join("")}
        </div>
      `;
    }
    return `
      <div class="vl-sub-title ${isPassive ? "amber" : ""}">${esc(g.title)}</div>
      <div class="vl-tbl-wrap">
        <table class="vl-tbl ${isPassive ? "passive-tbl" : ""}">
          <thead><tr>${(g.cols || ["Từ / Cụm", "Từ loại", "Nghĩa tiếng Việt", "Ghi chú"]).map(c => `<th>${esc(c)}</th>`).join("")}<th style="width:94px; text-align:center;">Thao tác</th></tr></thead>
          <tbody>
            ${filtered.map(it => {
              const safeW = esc(it.en).replace(/'/g, "\\'");
              const safeVi = esc(it.vi).replace(/'/g, "\\'");
              const safePos = esc(it.pos).replace(/'/g, "\\'");
              const saved = hwPinnedVocab.some(v => norm(v.word) === norm(it.en));
              return `<tr>
                <td class="vl-word-cell">${esc(it.en)}</td>
                <td class="vl-pos-cell">${esc(it.pos)}</td>
                <td>${esc(it.vi)}</td>
                <td style="color:#475569; font-size:12.8px;">${esc(it.note || "")}</td>
                <td class="vl-act-cell">
                  <button class="vl-mini-btn" type="button" onclick="speakEnglish('${safeW}')" title="Nghe phát âm">🔊</button>
                  <button class="vl-mini-btn vl-add-btn ${saved ? "added" : ""}" data-word="${esc(it.en)}" type="button" onclick="addFromVocabList(this, '${safeW}', '${safePos}', '${safeVi}')">${saved ? "✓ Đã lưu" : "+ Sổ"}</button>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  };

  const activeHtml = activeGroups.map(renderGroup).join("");
  const passiveHtml = passiveGroups.map(renderGroup).join("");
  if (activeHtml) {
    htmlOut += `<div class="vl-group-banner active-g"><span>${esc((LESSON_DATA && LESSON_DATA.vocabActiveBanner) || "A. Active Vocab — Từ vựng cốt lõi")}</span></div>` + activeHtml;
  }
  if (passiveHtml) {
    htmlOut += `<div class="vl-group-banner passive-g"><span>${esc((LESSON_DATA && LESSON_DATA.vocabPassiveBanner) || "B. Passive Vocab — Đọc hiểu & Paraphrase")}</span></div>` + passiveHtml;
  }
  if (!htmlOut) {
    htmlOut = `<div style="text-align:center; padding:18px; color:#64748b; font-style:italic;">Không tìm thấy từ nào khớp với "${esc(q)}". Bạn có thể bấm nút <b>📖 Sổ từ vựng</b> góc dưới phải để tra online bất kỳ từ nào!</div>`;
  }
  container.innerHTML = htmlOut;
}

/* ===== FLOATING VOCAB NOTEBOOK DRAWER & DIRECT SEARCH ===== */
let drawerDictState = { word: "", pos: "", vi: "", audio: "", en: "" };

function toggleVocabDrawer(forceOpen, focusSearch) {
  const drawer = document.getElementById("vocabNotebookDrawer");
  if (!drawer) return;
  const open = (typeof forceOpen === "boolean") ? forceOpen : !drawer.classList.contains("open");
  drawer.classList.toggle("open", open);
  if (open) {
    renderHwVocab();
    if (focusSearch) {
      setTimeout(() => {
        const inp = document.getElementById("vndSearchInp");
        if (inp) inp.focus();
      }, 60);
    }
  }
}

async function runDrawerDictLookup() {
  const inp = document.getElementById("vndSearchInp");
  const cleanWord = inp ? inp.value.trim() : "";
  if (!cleanWord) return;
  const lookupKey = norm(cleanWord);
  const resBox = document.getElementById("vndResultBox");
  const wEl = document.getElementById("vndResWord");
  const pEl = document.getElementById("vndResPos");
  const sEl = document.getElementById("vndResSrc");
  const vInp = document.getElementById("vndViInp");
  const enEl = document.getElementById("vndEnDef");

  resBox.classList.add("show");
  wEl.textContent = cleanWord;
  pEl.style.display = "none"; pEl.textContent = "";
  sEl.textContent = "⏳ Đang tra...";
  vInp.value = ""; vInp.placeholder = "Đang tra nghĩa...";
  enEl.style.display = "none"; enEl.textContent = "";
  drawerDictState = { word: cleanWord, pos: "", vi: "", audio: "", en: "" };

  const reqToken = `${lookupKey}-${Date.now()}`;
  runDrawerDictLookup._last = reqToken;

  const localHit = lookupLocalDict(cleanWord);
  if (localHit) {
    drawerDictState.pos = localHit[0];
    drawerDictState.vi = localHit[1];
    pEl.textContent = `(${localHit[0]})`; pEl.style.display = "inline-block";
    vInp.value = localHit[1];
    sEl.textContent = "⚡ Có sẵn";
    fetchEnDictInfo(cleanWord).then(enInfo => {
      if (!enInfo || runDrawerDictLookup._last !== reqToken) return;
      drawerDictState.audio = enInfo.audio || "";
      if (enInfo.def) {
        drawerDictState.en = enInfo.def;
        enEl.textContent = enInfo.def; enEl.style.display = "block";
      }
    });
    return;
  }

  if (dictLookupCache[lookupKey]) {
    const c = dictLookupCache[lookupKey];
    drawerDictState = { word: cleanWord, pos: c.pos, vi: c.vi, audio: c.audio, en: c.en };
    if (c.pos) { pEl.textContent = `(${c.pos})`; pEl.style.display = "inline-block"; }
    vInp.value = c.vi;
    if (c.en) { enEl.textContent = c.en; enEl.style.display = "block"; }
    sEl.textContent = "🌐 Online";
    return;
  }

  const [gtRes, enInfo] = await Promise.all([
    fetchGoogleTranslate(cleanWord),
    fetchEnDictInfo(cleanWord)
  ]);
  if (runDrawerDictLookup._last !== reqToken) return;

  let viMean = gtRes.vi;
  if (!viMean || norm(viMean) === lookupKey) {
    const mmMean = await fetchMyMemoryTranslate(cleanWord);
    if (runDrawerDictLookup._last !== reqToken) return;
    if (mmMean) viMean = mmMean;
  }
  let finalPos = (enInfo && enInfo.pos) || gtRes.pos || "";
  if (!finalPos && cleanWord.includes(" ")) finalPos = "phr";

  drawerDictState = {
    word: cleanWord, pos: finalPos, vi: viMean || "",
    audio: (enInfo && enInfo.audio) || "", en: (enInfo && enInfo.def) || ""
  };
  if (viMean || drawerDictState.en) {
    dictLookupCache[lookupKey] = { pos: finalPos, vi: drawerDictState.vi, audio: drawerDictState.audio, en: drawerDictState.en };
  }
  if (finalPos) { pEl.textContent = `(${finalPos})`; pEl.style.display = "inline-block"; }
  vInp.value = drawerDictState.vi;
  vInp.placeholder = "Tự nhập nghĩa tiếng Việt...";
  if (!drawerDictState.vi) vInp.focus();
  if (drawerDictState.en) { enEl.textContent = drawerDictState.en; enEl.style.display = "block"; }
  sEl.textContent = (drawerDictState.vi || drawerDictState.en) ? "🌐 Online" : "✏️ Tự nhập";
}

function speakDrawerWord() {
  const w = drawerDictState.word || (document.getElementById("vndSearchInp") && document.getElementById("vndSearchInp").value.trim()) || "";
  if (w) speakEnglish(w, drawerDictState.audio);
}

function saveDrawerWordToNotebook() {
  const w = drawerDictState.word || (document.getElementById("vndSearchInp") && document.getElementById("vndSearchInp").value.trim()) || "";
  const vInp = document.getElementById("vndViInp");
  const vi = vInp ? vInp.value.trim() : "";
  if (!w || !vi) { if (vInp) vInp.focus(); return; }
  addWordToNotebook(w, drawerDictState.pos, vi, "search", drawerDictState.audio);
  const sInp = document.getElementById("vndSearchInp");
  if (sInp) { sInp.value = ""; sInp.focus(); }
  document.getElementById("vndResultBox").classList.remove("show");
}



let qzScope = "all"; // all | active | passive
let qzCount = 20;    // 15 | 20 | 25 | 30 | 0 (all)
let qzUseTimer = true;
let qzQuestions = [];
let qzIdx = 0;
let qzScore = 0;       // number of correct answers
let qzPoints = 0;      // Kahoot-style points (100 base + up to 50 speed bonus when timer ON)
let qzQStartAt = 0;
let qzTotalElapsedSec = 0;
let qzIsRetryMode = false;
let qzPlayerName = "";
let qzLbFilterCount = "ALL"; // ALL | 15 | 20 | 25 | 30 | 60
let qzLbFilterScope = "ALL"; // ALL | active | passive
let qzLastRunRecord = null;
let qzLbCache = { source: "local", entries: [] };
let qzWrongList = [];
let qzTimerInt = null;
let qzTimeLeft = 20;
let qzAnsweredCurrent = false;
const QZ_SHAPES = ["▲", "◆", "●", "■"];

function shuffleArr(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getDefaultQuizPlayerName() {
  if (verifiedStudent && verifiedStudent.name) return String(verifiedStudent.name).trim();
  const inp = document.getElementById("stuNameInp");
  if (inp && inp.value.trim()) return inp.value.trim();
  try {
    const saved = localStorage.getItem(`qz_player_name_${LESSON_KEY}`);
    if (saved) return saved.trim();
  } catch (_) {}
  return "";
}

function readLocalQuizLb() {
  try {
    const raw = localStorage.getItem(`qz_lb_${LESSON_KEY}`);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (_) { return []; }
}

function saveLocalQuizLbEntry(entry) {
  try {
    const list = readLocalQuizLb();
    const key = `${norm(entry.name)}|${entry.total}|${entry.scope}|${entry.timerMode}`;
    const idx = list.findIndex(x => `${norm(x.name)}|${x.total}|${x.scope}|${x.timerMode}` === key);
    if (idx === -1) {
      list.push(entry);
    } else if (isBetterQuizRun(entry, list[idx])) {
      list[idx] = entry;
    }
    list.sort(compareQuizRuns);
    localStorage.setItem(`qz_lb_${LESSON_KEY}`, JSON.stringify(list.slice(0, 80)));
    return list;
  } catch (_) { return []; }
}

function compareQuizRuns(a, b) {
  if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
  if ((b.pct || 0) !== (a.pct || 0)) return (b.pct || 0) - (a.pct || 0);
  return (a.elapsedSec || 9999) - (b.elapsedSec || 9999);
}
function isBetterQuizRun(cand, old) {
  return compareQuizRuns(cand, old) < 0;
}

function fmtQuizElapsed(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}p${String(r).padStart(2, "0")}s` : `${r}s`;
}

function formatScopeLabel(sc) {
  if (sc === "active") return "Active";
  if (sc === "passive") return "Passive";
  return "Tất cả";
}

function openVocabQuiz() {
  if (!VOCAB_QUIZ_BANK.length) return;
  document.getElementById("vocabQuizOverlay").classList.add("open");
  document.body.style.overflow = "hidden";
  if (!qzPlayerName) qzPlayerName = getDefaultQuizPlayerName();
  renderQuizSetup();
}
function closeVocabQuiz() {
  if (qzTimerInt) { clearInterval(qzTimerInt); qzTimerInt = null; }
  document.getElementById("vocabQuizOverlay").classList.remove("open");
  document.body.style.overflow = "";
}

function syncQuizNameFromInput() {
  const inp = document.getElementById("qzNameInp");
  if (!inp) return;
  qzPlayerName = inp.value.trim();
  try { localStorage.setItem(`qz_player_name_${LESSON_KEY}`, qzPlayerName); } catch (_) {}
}

function renderQuizSetup() {
  if (qzTimerInt) { clearInterval(qzTimerInt); qzTimerInt = null; }
  const allCnt = VOCAB_QUIZ_BANK.length;
  const actCnt = VOCAB_QUIZ_BANK.filter(x => x.type === "active").length;
  const pasCnt = VOCAB_QUIZ_BANK.filter(x => x.type === "passive").length;
  const hasBothScopes = actCnt > 0 && pasCnt > 0;
  if (!hasBothScopes) qzScope = "all";
  const totalPool = VOCAB_QUIZ_BANK.filter(x => qzScope === "all" || x.type === qzScope).length;
  const countOpts = [15, 20, 25, 30].filter(n => n < totalPool);
  countOpts.push(0);
  if (qzCount !== 0 && !countOpts.includes(qzCount)) qzCount = 0;

  const app = document.getElementById("quizShellApp");
  app.innerHTML = `
    <div class="qz-top">
      <div class="qz-brand">🧠 Vocab Quiz — ${esc((LESSON_DATA && LESSON_DATA.shortTitle) || LESSON_KEY)}</div>
      <button class="qz-close-btn" type="button" onclick="closeVocabQuiz()">✕ Đóng</button>
    </div>
    <p style="margin:0 0 12px; font-size:14px; color:var(--muted);">Ngân hàng <b>${allCnt} câu</b>${hasBothScopes ? ` (${actCnt} Active + ${pasCnt} Passive)` : ""} bám sát bài giảng &amp; bài tập. Câu hỏi và đáp án A–D được trộn ngẫu nhiên mỗi lượt chơi.</p>

    <div class="qz-opt-row">
      <div class="qz-opt-lbl">Tên hiển thị (lên Bảng xếp hạng):</div>
      <input class="qz-name-inp" id="qzNameInp" type="text" placeholder="Nhập tên / biệt danh của bạn..." value="${esc(qzPlayerName)}" oninput="syncQuizNameFromInput()" spellcheck="false" />
    </div>

    ${hasBothScopes ? `<div class="qz-opt-row">
      <div class="qz-opt-lbl">1. Chọn nhóm từ vựng:</div>
      <div class="qz-chip-group">
        <button class="qz-chip ${qzScope === "all" ? "active" : ""}" type="button" onclick="syncQuizNameFromInput(); qzScope='all'; renderQuizSetup()">Tất cả (${allCnt} câu)</button>
        <button class="qz-chip ${qzScope === "active" ? "active" : ""}" type="button" onclick="syncQuizNameFromInput(); qzScope='active'; renderQuizSetup()">Chỉ Active (${actCnt} câu)</button>
        <button class="qz-chip ${qzScope === "passive" ? "active" : ""}" type="button" onclick="syncQuizNameFromInput(); qzScope='passive'; renderQuizSetup()">Chỉ Passive (${pasCnt} câu)</button>
      </div>
    </div>` : ""}

    <div class="qz-opt-row">
      <div class="qz-opt-lbl">${hasBothScopes ? "2." : "1."} Chọn số lượng câu hỏi:</div>
      <div class="qz-chip-group">
        ${countOpts.map(n => {
          const lbl = n === 0 ? `Tất cả (${totalPool})` : `${n} câu`;
          return `<button class="qz-chip ${qzCount === n ? "active" : ""}" type="button" onclick="syncQuizNameFromInput(); qzCount=${n}; renderQuizSetup()">${lbl}</button>`;
        }).join("")}
      </div>
    </div>

    <div class="qz-opt-row">
      <div class="qz-opt-lbl">3. Giới hạn thời gian:</div>
      <div class="qz-chip-group">
        <button class="qz-chip ${qzUseTimer ? "active" : ""}" type="button" onclick="syncQuizNameFromInput(); qzUseTimer=true; renderQuizSetup()">⏱ 20 giây / câu</button>
        <button class="qz-chip ${!qzUseTimer ? "active" : ""}" type="button" onclick="syncQuizNameFromInput(); qzUseTimer=false; renderQuizSetup()">∞ Không giới hạn</button>
      </div>
      <div style="font-size:11.8px; color:#64748b; margin-top:4px;">Chế độ <b>20s/câu</b>: 100 điểm/câu đúng + tối đa 50 điểm thưởng tốc độ. Chế độ tự do: 100 điểm/câu đúng.</div>
    </div>

    <div class="qz-setup-actions">
      <button class="qz-start-btn" type="button" onclick="startVocabQuiz()">🚀 Bắt đầu làm bài (${qzCount === 0 ? totalPool : Math.min(qzCount, totalPool)} câu)</button>
      <button class="qz-lb-open-btn" type="button" onclick="syncQuizNameFromInput(); openQuizLeaderboardView()">🏆 Bảng xếp hạng</button>
    </div>
  `;
}

function startVocabQuiz(customList) {
  syncQuizNameFromInput();
  let pool;
  if (Array.isArray(customList) && customList.length) {
    qzIsRetryMode = true;
    pool = shuffleArr(customList);
  } else {
    qzIsRetryMode = false;
    if (!qzPlayerName) qzPlayerName = getDefaultQuizPlayerName() || "Ẩn danh";
    const filtered = VOCAB_QUIZ_BANK.filter(x => qzScope === "all" || x.type === qzScope);
    const shuffled = shuffleArr(filtered);
    const take = qzCount === 0 ? shuffled.length : Math.min(qzCount, shuffled.length);
    pool = shuffled.slice(0, take);
  }

  qzQuestions = pool.map(item => {
    const mapped = item.opts.map((text, idx) => ({ text, isCorrect: idx === item.a }));
    return {
      raw: item,
      type: item.type,
      q: item.q,
      opts: shuffleArr(mapped),
      exp: item.exp,
      target: item.target,
      pos: item.pos,
      vi: item.vi
    };
  });
  qzIdx = 0;
  qzScore = 0;
  qzPoints = 0;
  qzTotalElapsedSec = 0;
  qzWrongList = [];
  renderQuizQuestion();
}

function renderQuizQuestion() {
  if (qzTimerInt) { clearInterval(qzTimerInt); qzTimerInt = null; }
  qzAnsweredCurrent = false;
  qzTimeLeft = 20;
  qzQStartAt = Date.now();
  const qObj = qzQuestions[qzIdx];
  const pct = Math.round((qzIdx / qzQuestions.length) * 100);
  const app = document.getElementById("quizShellApp");

  app.innerHTML = `
    <div class="qz-top">
      <div class="qz-brand">🧠 Vocab Quiz ${qObj.type ? `<span class="qz-cat-badge ${qObj.type}">${qObj.type === "active" ? "Active" : "Passive"}</span>` : ""}</div>
      <button class="qz-close-btn" type="button" onclick="closeVocabQuiz()">✕ Đóng</button>
    </div>
    <div class="qz-status-bar">
      <span class="qz-badge">Câu ${qzIdx + 1} / ${qzQuestions.length}</span>
      <span class="qz-score-pill">⭐ ${qzPoints} điểm &bull; ${qzScore} đúng</span>
      ${qzUseTimer ? `<span class="qz-timer-pill" id="qzTimerPill">⏱ ${qzTimeLeft}s</span>` : `<span class="qz-timer-pill">∞ Tự do</span>`}
    </div>
    <div class="qz-prog"><div class="qz-prog-fill" style="width:${pct}%;"></div></div>
    <div class="qz-question">${esc(qObj.q)}</div>
    <div class="qz-grid">
      ${qObj.opts.map((o, i) => `
        <button class="qz-opt c${i}" id="qzOptBtn-${i}" type="button" onclick="selectQuizAnswer(${i})">
          <span>${QZ_SHAPES[i]}</span>
          <span>${esc(o.text)}</span>
        </button>
      `).join("")}
    </div>
    <div class="qz-fb" id="qzFeedback"></div>
    <button class="qz-next-btn" id="qzNextBtn" type="button" onclick="nextQuizQuestion()">${qzIdx < qzQuestions.length - 1 ? "Câu tiếp theo ➔" : "Xem kết quả 🏆"}</button>
  `;

  if (qzUseTimer) {
    qzTimerInt = setInterval(() => {
      qzTimeLeft--;
      const tEl = document.getElementById("qzTimerPill");
      if (tEl) {
        tEl.textContent = `⏱ ${Math.max(0, qzTimeLeft)}s`;
        tEl.classList.toggle("warn", qzTimeLeft <= 10 && qzTimeLeft > 5);
        tEl.classList.toggle("danger", qzTimeLeft <= 5);
      }
      if (qzTimeLeft <= 0) {
        clearInterval(qzTimerInt);
        qzTimerInt = null;
        selectQuizAnswer(-1);
      }
    }, 1000);
  }
}

function saveQuizWordToNotebook(btnEl) {
  const qObj = qzQuestions[qzIdx];
  if (!qObj || !qObj.target) return;
  addWordToNotebook(qObj.target, qObj.pos, qObj.vi, "quiz", "");
  if (btnEl) {
    btnEl.textContent = "✓ Đã lưu vào Sổ";
    btnEl.disabled = true;
    btnEl.style.opacity = "0.75";
  }
}

function selectQuizAnswer(choiceIdx) {
  if (qzAnsweredCurrent) return;
  qzAnsweredCurrent = true;
  if (qzTimerInt) { clearInterval(qzTimerInt); qzTimerInt = null; }
  const qElapsed = Math.max(0, (Date.now() - qzQStartAt) / 1000);
  qzTotalElapsedSec += qzUseTimer ? Math.min(20, qElapsed) : qElapsed;

  const qObj = qzQuestions[qzIdx];
  const fb = document.getElementById("qzFeedback");
  let isRight = false;
  let pickedText = choiceIdx === -1 ? "(Hết giờ)" : "";
  let correctText = "";

  qObj.opts.forEach((o, i) => {
    const btn = document.getElementById(`qzOptBtn-${i}`);
    if (btn) {
      btn.disabled = true;
      if (o.isCorrect) {
        btn.classList.add("correct");
        correctText = o.text;
        if (i === choiceIdx) isRight = true;
      } else if (i === choiceIdx) {
        btn.classList.add("wrong");
        pickedText = o.text;
      }
    }
  });

  if (isRight) {
    qzScore++;
    const bonus = qzUseTimer ? Math.round((Math.max(0, qzTimeLeft) / 20) * 50) : 0;
    const earned = 100 + bonus;
    qzPoints += earned;
    const pill = document.querySelector(".qz-score-pill");
    if (pill) pill.textContent = `⭐ ${qzPoints} điểm • ${qzScore} đúng`;
    fb.className = "qz-fb show ok";
    fb.innerHTML = `<b>✅ Chính xác!</b> <span class="qz-pts-toast">+${earned}đ${bonus > 0 ? ` (+${bonus} tốc độ)` : ""}</span><div style="margin-top:4px;">${esc(qObj.exp)}</div>`;
  } else {
    qzWrongList.push({ q: qObj.q, picked: pickedText, correct: correctText, exp: qObj.exp, raw: qObj.raw });
    fb.className = "qz-fb show no";
    fb.innerHTML = `${choiceIdx === -1 ? "<b>⏰ Hết giờ rồi!</b>" : "<b>❌ Chưa đúng!</b>"} Đáp án: <b>${esc(correctText)}</b> — ${esc(qObj.exp)}`;
  }

  if (qObj.target) {
    const alreadySaved = hwPinnedVocab.some(v => norm(v.word) === norm(qObj.target));
    fb.innerHTML += `
      <div class="qz-fb-actions">
        <button class="reveal-btn-sm" type="button" onclick="speakEnglish('${esc(qObj.target).replace(/'/g, "\\'")}')">🔊 Nghe "${esc(qObj.target)}"</button>
        <button class="reveal-btn-sm amber" type="button" ${alreadySaved ? "disabled style='opacity:0.7;'" : ""} onclick="saveQuizWordToNotebook(this)">${alreadySaved ? "✓ Đã có trong Sổ" : "📌 Lưu vào Sổ từ vựng"}</button>
      </div>
    `;
  }

  document.getElementById("qzNextBtn").style.display = "block";
}

function nextQuizQuestion() {
  qzIdx++;
  if (qzIdx < qzQuestions.length) renderQuizQuestion();
  else renderQuizResults();
}

async function submitAndFetchLeaderboard(newEntry) {
  let onlineOk = false;
  let onlineList = [];

  if (newEntry) {
    saveLocalQuizLbEntry(newEntry);
  }

  if (CLASSROOM_SYNC_URL) {
    try {
      if (newEntry) {
        await fetch(CLASSROOM_SYNC_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "save_quiz_score",
            lessonKey: LESSON_KEY,
            name: newEntry.name,
            email: (verifiedStudent && verifiedStudent.email) || "",
            score: newEntry.score,
            correct: newEntry.correct,
            total: newEntry.total,
            pct: newEntry.pct,
            elapsedSec: newEntry.elapsedSec,
            scope: newEntry.scope,
            timerMode: newEntry.timerMode
          })
        });
      }
      const res = await fetch(`${CLASSROOM_SYNC_URL}?action=get_quiz_leaderboard&lessonKey=${encodeURIComponent(LESSON_KEY)}&t=${Date.now()}`);
      const d = await res.json();
      if (d && d.ok && Array.isArray(d.leaderboard)) {
        onlineOk = true;
        onlineList = d.leaderboard;
      }
    } catch (_) {}
  }

  if (onlineOk) {
    qzLbCache = { source: "online", entries: onlineList.slice().sort(compareQuizRuns) };
  } else {
    qzLbCache = { source: "local", entries: readLocalQuizLb().slice().sort(compareQuizRuns) };
  }
  return qzLbCache;
}

function renderLeaderboardMarkup(targetId) {
  const host = document.getElementById(targetId);
  if (!host) return;
  const src = qzLbCache.source;
  const all = qzLbCache.entries || [];

  const filtered = all.filter(r => {
    const okCnt = (qzLbFilterCount === "ALL") || (String(r.total) === String(qzLbFilterCount));
    const okSc = (qzLbFilterScope === "ALL") || (String(r.scope || "all") === qzLbFilterScope);
    return okCnt && okSc;
  });

  const meName = norm(qzLastRunRecord ? qzLastRunRecord.name : qzPlayerName);
  const myRankIdx = meName ? filtered.findIndex(r => norm(r.name) === meName) : -1;
  const top10 = filtered.slice(0, 10);

  const rankBadgeHtml = (qzLastRunRecord && myRankIdx !== -1 && targetId === "qzResLbHost")
    ? `<div class="qz-rank-banner">🏅 Hạng của bạn (${esc(qzLastRunRecord.name)}): #${myRankIdx + 1} / ${filtered.length} người chơi${qzLbFilterCount !== "ALL" ? ` (${qzLbFilterCount} câu)` : ""}</div>`
    : "";

  const rowsHtml = top10.length ? top10.map((r, i) => {
    const medal = i === 0 ? "🥇" : (i === 1 ? "🥈" : (i === 2 ? "🥉" : `#${i + 1}`));
    const isMe = meName && norm(r.name) === meName;
    const modeLbl = `${formatScopeLabel(r.scope)} • ${r.total}c • ${r.timerMode === "free" ? "Tự do" : "20s"}`;
    return `<tr class="${isMe ? "lb-me" : ""}">
      <td style="text-align:center; width:46px; font-weight:800;">${medal}</td>
      <td>${esc(r.name)}</td>
      <td style="text-align:right; font-weight:800; color:#0d47a1;">${Number(r.score || 0)}</td>
      <td style="text-align:center;">${r.correct}/${r.total} (${r.pct}%)</td>
      <td style="text-align:center;">${fmtQuizElapsed(r.elapsedSec)}</td>
      <td style="font-size:11.5px; color:#475569;">${esc(modeLbl)}</td>
    </tr>`;
  }).join("") : `<tr><td colspan="6" style="text-align:center; padding:14px; color:#64748b; font-style:italic;">Chưa có lượt chơi nào khớp bộ lọc này.</td></tr>`;

  host.innerHTML = `
    <div class="qz-lb-panel">
      <div class="qz-lb-head">
        <span class="qz-lb-title">🏆 Bảng xếp hạng (Top 10)</span>
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          <span class="qz-lb-src ${src === "online" ? "online" : "local"}">${src === "online" ? "🌐 Lớp (Google Sheets)" : "💻 Trên máy này (Chưa nối Sheet)"}</span>
          <button class="qz-lb-flt" type="button" onclick="refreshQuizLeaderboard('${targetId}')">🔄 Tải lại</button>
        </div>
      </div>
      ${rankBadgeHtml}
      <div class="qz-lb-filters">
        <span style="font-size:11.5px; font-weight:800; color:#475569;">Số câu:</span>
        ${["ALL","15","20","25","30","60"].map(c => `<button class="qz-lb-flt ${String(qzLbFilterCount) === c ? "active" : ""}" type="button" onclick="qzLbFilterCount='${c}'; renderLeaderboardMarkup('${targetId}')">${c === "ALL" ? "Tất cả" : c + " câu"}</button>`).join("")}
      </div>
      <div class="qz-lb-filters" style="margin-top:-3px;">
        <span style="font-size:11.5px; font-weight:800; color:#475569;">Nhóm:</span>
        ${[["ALL","Tất cả"],["active","Active"],["passive","Passive"]].map(([k, lbl]) => `<button class="qz-lb-flt ${qzLbFilterScope === k ? "active" : ""}" type="button" onclick="qzLbFilterScope='${k}'; renderLeaderboardMarkup('${targetId}')">${lbl}</button>`).join("")}
      </div>
      <div class="qz-lb-tbl-wrap">
        <table class="qz-lb-tbl">
          <thead>
            <tr><th style="text-align:center;">Hạng</th><th>Tên học sinh</th><th style="text-align:right;">Điểm</th><th style="text-align:center;">Đúng</th><th style="text-align:center;">TG</th><th>Chế độ</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${src === "local" ? `<div class="qz-lb-note">Hiện đang lưu tạm trên trình duyệt này. Khi GV gắn thêm đoạn code <code>save_quiz_score</code> / <code>get_quiz_leaderboard</code> vào Apps Script, cả lớp sẽ dùng chung 1 bảng xếp hạng trực tuyến.</div>` : `<div class="qz-lb-note">Mỗi học sinh giữ lượt điểm cao nhất theo từng chế độ. Xếp hạng: Điểm → % đúng → Thời gian nhanh hơn.</div>`}
    </div>
  `;
}

async function refreshQuizLeaderboard(targetId) {
  await submitAndFetchLeaderboard(null);
  renderLeaderboardMarkup(targetId);
}

async function openQuizLeaderboardView() {
  qzLbFilterCount = "ALL";
  qzLbFilterScope = "ALL";
  document.getElementById("quizShellApp").innerHTML = `
    <div class="qz-top">
      <div class="qz-brand">🏆 Bảng xếp hạng Quiz — ${esc((LESSON_DATA && LESSON_DATA.shortTitle) || LESSON_KEY)}</div>
      <button class="qz-close-btn" type="button" onclick="closeVocabQuiz()">✕ Đóng</button>
    </div>
    <div id="qzStandaloneLbHost"><div style="text-align:center; padding:18px; color:#64748b;">Đang tải bảng xếp hạng...</div></div>
    <div class="qz-res-btns" style="margin-top:14px;">
      <button class="btn-save" type="button" onclick="renderQuizSetup()">← Quay lại chọn chế độ</button>
      <button class="btn-submit" type="button" onclick="startVocabQuiz()">🚀 Chơi ngay</button>
    </div>
  `;
  await submitAndFetchLeaderboard(null);
  renderLeaderboardMarkup("qzStandaloneLbHost");
}

function renderQuizResults() {
  if (qzTimerInt) { clearInterval(qzTimerInt); qzTimerInt = null; }
  const total = qzQuestions.length;
  const pct = total ? Math.round((qzScore / total) * 100) : 0;
  const elapsedRound = Math.round(qzTotalElapsedSec);
  let note = "Ôn lại các từ bên dưới rồi làm lại thêm 1 lượt là nhớ chắc nhé.";
  if (pct >= 90) note = "Xuất sắc! Bạn nắm rất vững bộ từ vựng bài này.";
  else if (pct >= 75) note = "Khá tốt! Xem lại vài câu chưa đúng để nhớ trọn bộ nhé.";

  let newEntry = null;
  if (!qzIsRetryMode && total > 0) {
    newEntry = {
      name: qzPlayerName || "Ẩn danh",
      score: qzPoints,
      correct: qzScore,
      total,
      pct,
      elapsedSec: elapsedRound,
      scope: qzScope,
      timerMode: qzUseTimer ? "20s" : "free",
      playedAt: new Date().toISOString()
    };
    qzLastRunRecord = newEntry;
    qzLbFilterCount = String(total);
    qzLbFilterScope = qzScope;
  }

  const wrongHtml = qzWrongList.length ? `
    <div style="text-align:left; font-weight:800; font-size:13.8px; color:var(--red); margin-top:12px;">Xem lại ${qzWrongList.length} câu chưa đúng:</div>
    <div class="qz-review-list">
      ${qzWrongList.map((w, i) => `
        <div class="qz-rev-item">
          <div><b>${i + 1}.</b> ${esc(w.q)}</div>
          <div style="margin-top:2px;"><span style="color:var(--red);">Bạn chọn: ${esc(w.picked)}</span> &nbsp;•&nbsp; <span style="color:var(--green); font-weight:700;">Đúng: ${esc(w.correct)}</span></div>
          <div style="color:#475569; font-size:12.2px;">${esc(w.exp)}</div>
        </div>
      `).join("")}
    </div>
  ` : `<div style="margin:12px 0; padding:10px; border-radius:9px; background:var(--green-bg); color:var(--green); font-weight:700;">🎉 Không sai câu nào!</div>`;

  document.getElementById("quizShellApp").innerHTML = `
    <div class="qz-top">
      <div class="qz-brand">🏆 Kết quả Vocab Quiz — ${esc((LESSON_DATA && LESSON_DATA.shortTitle) || LESSON_KEY)}</div>
      <button class="qz-close-btn" type="button" onclick="closeVocabQuiz()">✕ Đóng</button>
    </div>
    <div style="text-align:center; padding:4px 0;">
      <div class="qz-res-big">${qzPoints} điểm &bull; ${qzScore}/${total} đúng (${pct}%)</div>
      <div style="font-size:13.2px; color:#475569; margin-bottom:4px;">⏱ Thời gian trả lời: <b>${fmtQuizElapsed(elapsedRound)}</b> ${qzIsRetryMode ? " • <i>(Lượt làm lại câu sai không tính vào Bảng xếp hạng)</i>" : ""}</div>
      <p style="margin:4px 0 8px; font-size:14.2px; color:#334155;">${note}</p>
      ${!qzIsRetryMode ? `<div id="qzResLbHost"><div class="qz-lb-panel" style="text-align:center; color:#64748b; font-size:13px;">Đang cập nhật Bảng xếp hạng...</div></div>` : ""}
      ${wrongHtml}
      <div class="qz-res-btns">
        ${qzWrongList.length ? `<button class="btn-submit" style="background:#d97706;" type="button" onclick="retryWrongQuiz()">🔄 Làm lại câu sai (${qzWrongList.length})</button>` : ""}
        <button class="btn-submit" type="button" onclick="startVocabQuiz()">🔁 Chơi lại (Đảo câu mới)</button>
        <button class="btn-save" type="button" onclick="renderQuizSetup()">⚙️ Đổi chế độ / Số câu</button>
      </div>
    </div>
  `;

  if (!qzIsRetryMode) {
    submitAndFetchLeaderboard(newEntry).then(() => renderLeaderboardMarkup("qzResLbHost"));
  }
}

function retryWrongQuiz() {
  const list = qzWrongList.map(x => x.raw);
  if (list.length) startVocabQuiz(list);
}

document.addEventListener("keydown", (e) => {
  const qzOverlay = document.getElementById("vocabQuizOverlay");
  if (!qzOverlay || !qzOverlay.classList.contains("open")) return;
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.key === "Escape") { closeVocabQuiz(); return; }
  if (!qzQuestions.length || qzIdx >= qzQuestions.length) return;
  if (!qzAnsweredCurrent && ["1","2","3","4"].includes(e.key)) {
    selectQuizAnswer(Number(e.key) - 1);
  } else if (qzAnsweredCurrent && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    nextQuizQuestion();
  }
});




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

const HW_HL_SKIP_SEL = "input, select, textarea, button, .hw-hl-bar, .word-bank-bar, .slide-vocab-footer, .exp-box, .dict-pop, .dict-fab, .sel-action-pill, .vn-drawer, .vn-fab, .top-bar, .annot-toolbar, .pres-topbar, .pres-footer, #paStickyWrap, #paRestoreFab, .pa-block-foot, .pa-pad-watermark, .pa-pad-notes, .pres-pad-head";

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
    (HW_SECTIONS || []).map(s => `card-${s.id}`).forEach(cid => {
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

