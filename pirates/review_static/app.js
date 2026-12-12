"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const el = (tag, value = "", className = "") => {
  const node = document.createElement(tag);
  if (value !== null && value !== undefined) node.textContent = String(value);
  if (className) node.className = className;
  return node;
};
const state = { csrf: "", page: 1, pageSize: 25, totalPages: 1, repoPage: 1, repoPages: 1, crossPage: 1, selected: new Set(), summary: null };

async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body) headers.set("Content-Type", "application/json");
  if (options.method === "POST") headers.set("X-CSRF-Token", state.csrf);
  const response = await fetch(path, { ...options, headers, credentials: "same-origin" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}
function paramsFromFilters() {
  const values = { page: state.page, page_size: state.pageSize };
  const map = { q: "#query", project: "#project-filter", archive: "#archive-filter", category: "#category-filter",
    status: "#status-filter", conversation_id: "#conversation-filter", date_from: "#date-from", date_to: "#date-to" };
  for (const [key, selector] of Object.entries(map)) if ($(selector).value.trim()) values[key] = $(selector).value.trim();
  if ($("#duplicate-filter").checked) values.duplicate = "1";
  return new URLSearchParams(values);
}
function chip(text, type = "") { return el("span", text, `chip ${type}`); }
function showToast(message) {
  const toast = $("#toast"); toast.textContent = message; toast.classList.add("show");
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove("show"), 2600);
}
function showError(error) { showToast(error.message || String(error)); }

async function loadSummary() {
  const data = await api("/api/summary"); state.summary = data;
  const cards = [[data.total_candidates, "Candidate records"], [data.unreviewed, "Awaiting review"],
    [data.reviewed, "Records reviewed"], [data.repository_groups, "Repository groups"],
    [data.duplicate_groups, "Repeated groups"], [data.cross_archive_links, "Cross-archive links"],
    [data.ambiguous_candidates, "Ambiguous repositories"], [Object.keys(data.review_states).length, "Review states in use"]];
  const holder = $("#stat-cards"); holder.replaceChildren();
  for (const [number, label] of cards) { const card = el("div", "", "stat"); card.append(el("strong", Number(number).toLocaleString()), el("span", label)); holder.append(card); }
  $("#mnemosyne-count").textContent = Number(data.by_archive.mnemosyne || 0).toLocaleString();
  $("#iapetus-count").textContent = Number(data.by_archive.iapetus || 0).toLocaleString();
  const total = data.total_candidates || 1;
  $("#mnemosyne-bar").style.width = `${(100 * (data.by_archive.mnemosyne || 0) / total).toFixed(1)}%`;
  $("#iapetus-bar").style.width = `${(100 * (data.by_archive.iapetus || 0) / total).toFixed(1)}%`;
  $("#unreviewed-pill").textContent = Number(data.unreviewed).toLocaleString();
  const cat = $("#category-filter"); const selected = cat.value; cat.replaceChildren(el("option", "All categories")); cat.firstChild.value = "";
  const categoryCounts = new Map(); for (const row of data.by_category) categoryCounts.set(row.category, (categoryCounts.get(row.category) || 0) + row.count);
  for (const [name, count] of [...categoryCounts].sort((a, b) => a[0].localeCompare(b[0]))) { const opt = el("option", `${name} (${count})`); opt.value = name; cat.append(opt); }
  cat.value = selected;
}

function renderCandidate(record) {
  const card = el("article", "", "candidate");
  card.dataset.recordId = record.record_id;
  const checkbox = document.createElement("input"); checkbox.type = "checkbox"; checkbox.checked = state.selected.has(record.record_id);
  checkbox.setAttribute("aria-label", "Select candidate"); checkbox.addEventListener("change", () => checkbox.checked ? state.selected.add(record.record_id) : state.selected.delete(record.record_id));
  const main = el("div", "", "candidate-main");
  const title = el("div", "", "candidate-title");
  const open = el("button", record.value); open.type = "button"; open.addEventListener("click", () => openRecord(record.record_id)); title.append(open);
  title.append(chip(record.category), chip(record.archive_source, "archive"), chip(record.review_status, "status"));
  if (record.source_url) title.append(chip("URL"));
  const excerpt = el("p", record.source_excerpt);
  const meta = el("div", "", "chips");
  meta.append(chip(record.conversation_title || record.conversation_id || "Conversation not identified"));
  if (record.message_id) meta.append(chip(`Message ${record.message_id}`));
  else if (record.source_anchor) meta.append(chip(`Anchor ${record.source_anchor}`));
  if (record.source_date) meta.append(chip(record.source_date));
  main.append(title, excerpt, meta);
  card.append(checkbox, main, el("span", record.source_date || "", "candidate-date"));
  return card;
}
async function loadDiscoveries() {
  const params = paramsFromFilters();
  const data = await api(`/api/discoveries?${params}`); state.totalPages = Math.max(1, data.pages);
  $("#result-count").textContent = `${data.total.toLocaleString()} candidates · page ${data.page} of ${state.totalPages}`;
  $("#page-label").textContent = `Page ${data.page} / ${state.totalPages}`;
  $("#prev-page").disabled = data.page <= 1; $("#next-page").disabled = data.page >= state.totalPages;
  const list = $("#candidate-list"); list.replaceChildren();
  if (!data.items.length) list.append(el("div", "No candidate records match these filters.", "empty"));
  for (const record of data.items) list.append(renderCandidate(record));
  $("#select-page").checked = false;
}

function field(label, value) {
  const item = el("div", "", "provenance-item"); item.append(el("span", label), el("strong", value || "Not available")); return item;
}
function openRecord(id) {
  api(`/api/discoveries/${encodeURIComponent(id)}`).then(data => {
    const root = $("#record-detail"); root.replaceChildren();
    const rec = data.record;
    const top = el("div", "", "dialog-top"); const title = el("h2", "Discovery record");
    const close = el("button", "×", "icon-button"); close.setAttribute("aria-label", "Close"); close.addEventListener("click", () => $("#record-dialog").close()); top.append(title, close);
    const content = el("div", "", "dialog-content");
    content.append(el("p", rec.value, "detail-value"));
    const chips = el("div", "", "chips"); chips.append(chip(rec.category), chip(rec.archive_source, "archive"), chip(rec.epistemic_status, "status")); content.append(chips);
    content.append(el("h3", "Source excerpt"), el("pre", rec.source_excerpt, "detail-excerpt"));
    const grid = el("div", "", "provenance-grid");
    for (const [label, value] of [["Source Titan", rec.archive_source], ["Original archive path", rec.archive_path], ["Conversation", rec.conversation_title],
      ["Conversation ID", rec.conversation_id], ["Message ID", rec.message_id], ["Source anchor", rec.source_anchor], ["Message index", rec.message_index],
      ["Speaker / role", rec.speaker], ["Source date", rec.source_date], ["Original URL", rec.source_url], ["Record type", rec.record_type],
      ["Extraction method", rec.extraction_method], ["Parser version", rec.parser_version], ["Extracted at", rec.extraction_timestamp],
      ["Candidate confidence", rec.confidence]]) grid.append(field(label, value));
    content.append(grid);
    const actions = el("div", "chips"); const source = el("button", "Inspect original source", "button secondary"); source.addEventListener("click", () => openSource(id)); actions.append(source);
    if (rec.source_url) { try { const parsed = new URL(rec.source_url); if (["https:", "http:"].includes(parsed.protocol)) { const a = el("a", "Open original URL", "button secondary"); a.href = parsed.href; a.target = "_blank"; a.rel = "noopener noreferrer"; actions.append(a); } } catch (_) {} }
    content.append(actions);
    const review = el("section", "", "review-form");
    const statusLabel = el("label", "Review status"); const select = document.createElement("select");
    for (const value of ["unreviewed", "interesting", "investigate", "accepted", "rejected", "duplicate", "already_built"]) { const opt = el("option", value); opt.value = value; select.append(opt); }
    select.value = rec.review_status; statusLabel.append(select);
    const usefulLabel = el("label", "Mark as useful"); const useful = document.createElement("input"); useful.type = "checkbox"; useful.checked = !!rec.useful; usefulLabel.append(useful);
    const notesLabel = el("label", "Review notes"); notesLabel.className = "wide"; const notes = document.createElement("textarea"); notes.value = rec.review_notes || ""; notes.maxLength = 10000; notesLabel.append(notes);
    const implementationLabel = el("label", "Existing Gaia implementation"); implementationLabel.className = "wide"; const implementation = document.createElement("input"); implementation.value = rec.existing_implementation || ""; implementation.placeholder = "Optional path or project name"; implementationLabel.append(implementation);
    const save = el("button", "Save review", "button secondary"); save.type = "button"; save.addEventListener("click", async () => {
      try { await api(`/api/discoveries/${encodeURIComponent(id)}/review`, { method: "POST", body: JSON.stringify({ status: select.value, notes: notes.value, useful: useful.checked, existing_implementation: implementation.value }) }); showToast("Review saved"); await loadSummary(); await loadDiscoveries(); }
      catch (error) { showError(error); }
    });
    const duplicate = el("button", "Link duplicate record…", "button quiet"); duplicate.type = "button"; duplicate.addEventListener("click", async () => {
      const other = prompt("Enter the other candidate record ID"); if (!other) return;
      const note = prompt("Why are these records duplicates? (optional)") || "";
      try { await api("/api/duplicates", { method: "POST", body: JSON.stringify({ left_record_id: id, right_record_id: other, notes: note }) }); showToast("Duplicate link saved"); }
      catch (error) { showError(error); }
    });
    review.append(statusLabel, usefulLabel, notesLabel, implementationLabel, save, duplicate); content.append(el("h3", "Human review"), review);
    if (data.related_discoveries.length) {
      const related = el("div", "", "related-list"); related.append(el("h3", "Repeated references"));
      for (const item of data.related_discoveries) { const b = el("button", `${item.archive_source} · ${item.category} · ${item.value}`, "related-button"); b.addEventListener("click", () => openRecord(item.record_id)); related.append(b); }
      content.append(related);
    }
    if (data.duplicate_links.length) {
      const duplicates = el("div", "", "related-list"); duplicates.append(el("h3", "Manually linked duplicates"));
      for (const link of data.duplicate_links) { const other = link.other_record; if (!other) continue;
        const b = el("button", `${other.archive_source} · ${other.category} · ${other.value} — ${link.notes || "No note"}`, "related-button");
        b.addEventListener("click", () => openRecord(other.record_id)); duplicates.append(b);
      }
      content.append(duplicates);
    }
    if (data.cross_archive_links.length) {
      const links = el("div", "", "related-list"); links.append(el("h3", "Related cross-archive links"));
      for (const link of data.cross_archive_links) { const match = el("article", "", "source-side"); match.append(el("strong", `${link.match_type}: ${link.match_value}`));
        for (const side of ["left", "right"]) { const item = link[`${side}_record`]; if (item) match.append(el("p", `${item.archive_source} · ${item.conversation_id} · ${item.value}`)); }
        const status = document.createElement("select"); for (const s of ["pending", "confirmed", "rejected"]) { const option = el("option", s); option.value = s; status.append(option); } status.value = link.decision_status || "pending";
        const note = document.createElement("input"); note.value = link.decision_notes || ""; note.placeholder = "Decision note";
        const saveLink = el("button", "Save link decision", "button quiet"); saveLink.addEventListener("click", async () => { try { await api(`/api/cross-links/${encodeURIComponent(link.link_id)}`, { method: "POST", body: JSON.stringify({ status: status.value, notes: note.value }) }); showToast("Cross-archive decision saved"); } catch (error) { showError(error); } });
        match.append(status, note, saveLink); links.append(match);
      }
      content.append(links);
    }
    root.append(top, content); $("#record-dialog").showModal();
  }).catch(showError);
}

async function openSource(id) {
  try {
    const data = await api(`/api/discoveries/${encodeURIComponent(id)}/source`);
    const root = $("#source-detail"); root.replaceChildren(); const content = el("div", "", "source-content");
    content.append(el("p", `${data.archive_source} · ${data.archive_path}`));
    if (data.conversation_id) content.append(el("p", `Conversation ${data.conversation_id}${data.conversation_title ? ` · ${data.conversation_title}` : ""}`));
    if (data.exact_message) content.append(el("p", `Exact source location · message ${data.message_id || "not identified"} · ${data.speaker || "speaker unavailable"} · source index ${data.message_index || "unavailable"}`));
    else content.append(el("p", data.note));
    if (data.text) content.append(el("pre", data.text, "source-text"));
    root.append(content); $("#source-dialog").showModal();
  } catch (error) { showError(error); }
}

async function loadRepositories() {
  const q = $("#repo-query").value.trim(); const params = new URLSearchParams({ page: state.repoPage, page_size: 25 }); if (q) params.set("q", q);
  const data = await api(`/api/repositories?${params}`); const list = $("#repository-list"); list.replaceChildren();
  state.repoPages = Math.max(1, data.pages);
  $("#repo-page-label").textContent = `Page ${data.page} · ${data.total} groups`; $("#repo-prev").disabled = data.page <= 1; $("#repo-next").disabled = data.page >= data.pages;
  if (!data.items.length) list.append(el("div", "No repository groups match.", "empty"));
  for (const repo of data.items) {
    const card = el("article", "", "repo-card"); const top = el("div", "", "repo-top"); const h = el("h3"); const a = el("a", repo.identity); a.href = repo.url; a.target = "_blank"; a.rel = "noopener noreferrer"; h.append(a); top.append(h, chip(`${repo.reference_count} references`, "status")); card.append(top);
    const meta = el("div", "", "repo-meta"); meta.append(chip(`Archives: ${repo.archives.join(", ")}`), chip(`Licence: ${repo.license_spdx || repo.license_state}`), chip(`Review: ${Object.entries(repo.review_statuses).map(([k,v]) => `${k} ${v}`).join(" · ")}`));
    if (repo.earliest_reference) meta.append(chip(`${repo.earliest_reference} → ${repo.latest_reference}`));
    if (repo.catalogue_match) meta.append(chip("Phase 1 catalogue match")); card.append(meta);
    const details = el("details"); details.append(el("summary", `References and related discussion (${repo.references.length} shown)`));
    for (const ref of repo.references) { const item = el("div", "", "repo-reference"); item.append(el("strong", `${ref.archive_source} · ${ref.conversation_title || ref.conversation_id || "Source conversation"}`), el("p", ref.source_excerpt));
      const open = el("button", "Review source record", "button quiet"); open.addEventListener("click", () => openRecord(ref.record_id)); item.append(open); details.append(item); }
    card.append(details); list.append(card);
  }
}

function matchLabel(type) { return ({ repository_url: "Repository identity", software_or_project_name: "Project name", being_or_entity: "Entity match" })[type] || type; }
async function loadCrossLinks() {
  const params = new URLSearchParams({ page: state.crossPage, page_size: 15 }); if ($("#cross-type").value) params.set("match_type", $("#cross-type").value); if ($("#cross-status").value) params.set("status", $("#cross-status").value);
  const data = await api(`/api/cross-links?${params}`); const list = $("#cross-list"); list.replaceChildren(); const pages = Math.max(1, Math.ceil(data.total / data.page_size));
  $("#cross-page-label").textContent = `Page ${data.page} / ${pages} · ${data.total} links`; $("#cross-prev").disabled = data.page <= 1; $("#cross-next").disabled = data.page >= pages;
  if (!data.items.length) list.append(el("div", "No cross-archive links match.", "empty"));
  for (const link of data.items) {
    const card = el("article", "", "cross-card"); const title = el("div", "", "cross-title"); title.append(el("strong", `${matchLabel(link.match_type)} · ${link.match_value}`), chip(link.decision_status, "status")); card.append(title);
    const sides = el("div", "", "cross-sides");
    for (const side of ["left", "right"]) { const rec = link[`${side}_record`]; const box = el("div", "", "source-side"); box.append(el("h4", rec ? rec.archive_source.toUpperCase() : "SOURCE RECORD MISSING")); if (rec) { box.append(el("p", rec.value), el("p", `${rec.conversation_id || "No conversation ID"} · ${rec.message_id || "No message ID"}`), el("p", rec.archive_path), el("p", rec.source_excerpt)); const b = el("button", "Open record", "button quiet"); b.addEventListener("click", () => openRecord(rec.record_id)); box.append(b); } sides.append(box); }
    card.append(sides); const actions = el("div", "", "cross-actions"); const note = document.createElement("input"); note.className = "cross-note"; note.placeholder = "Decision notes"; note.value = link.decision_notes || "";
    for (const [status, label, klass] of [["confirmed", "Confirm match", "button secondary"], ["rejected", "Reject match", "button danger"], ["pending", "Reopen", "button quiet"]]) {
      const b = el("button", label, klass); b.addEventListener("click", async () => { if (status === "rejected" && !confirm("Mark this suggested link as rejected? This is reversible.")) return;
        try { await api(`/api/cross-links/${encodeURIComponent(link.link_id)}`, { method: "POST", body: JSON.stringify({ status, notes: note.value }) }); showToast("Cross-archive decision saved"); await loadCrossLinks(); }
        catch (error) { showError(error); }
      }); actions.append(b);
    }
    actions.prepend(note); card.append(actions); list.append(card);
  }
}

async function loadDiagnostics() {
  const data = await api("/api/diagnostics"); const holder = $("#diagnostic-counts"); holder.replaceChildren();
  for (const [name, count] of Object.entries(data.counts)) { const card = el("div", "", "stat"); card.append(el("strong", Number(count).toLocaleString()), el("span", name.replaceAll("_", " "))); holder.append(card); }
  const details = $("#diagnostic-detail"); details.replaceChildren();
  for (const [name, value] of Object.entries(data)) if (name !== "counts") { const section = el("details"); const summary = el("summary", `${name.replaceAll("_", " ")} · ${Array.isArray(value) ? value.length : 0}`); section.append(summary, el("pre", JSON.stringify(value, null, 2))); details.append(section); }
}

async function applyBatch() {
  const status = $("#batch-status").value;
  if (!status || state.selected.size === 0) return showToast("Choose a review state and at least one record");
  if (["rejected", "duplicate"].includes(status) && !confirm(`Apply “${status}” to ${state.selected.size} selected records? You can reopen them later.`)) return;
  try { const data = await api("/api/review/batch", { method: "POST", body: JSON.stringify({ record_ids: [...state.selected], status, confirmed: ["rejected", "duplicate"].includes(status) }) }); state.selected.clear(); $("#batch-status").value = ""; showToast(`${data.updated} records updated`); await loadSummary(); await loadDiscoveries(); }
  catch (error) { showError(error); }
}

function switchView(view) {
  $$(".tab").forEach(button => button.classList.toggle("active", button.dataset.view === view));
  $$(".view").forEach(section => section.classList.toggle("active", section.id === `${view}-view`));
  const loaders = { discoveries: loadDiscoveries, repositories: loadRepositories, crosslinks: loadCrossLinks, diagnostics: loadDiagnostics };
  loaders[view]?.().catch(showError);
}
function debounce(fn, wait = 300) { let timer; return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); }; }

async function initialize() {
  try {
    const session = await api("/api/session"); state.csrf = session.csrf_token;
    $("#connection-state").textContent = "Connected";
    await loadSummary(); await loadDiscoveries();
  } catch (error) { $("#connection-state").textContent = "Unavailable"; showError(error); return; }
  $$(".tab").forEach(button => button.addEventListener("click", () => switchView(button.dataset.view)));
  const refresh = debounce(() => { state.page = 1; loadDiscoveries().catch(showError); });
  for (const selector of ["#query", "#project-filter", "#conversation-filter"]) $(selector).addEventListener("input", refresh);
  for (const selector of ["#archive-filter", "#category-filter", "#status-filter", "#date-from", "#date-to", "#duplicate-filter"]) $(selector).addEventListener("change", refresh);
  $("#clear-filters").addEventListener("click", () => { for (const selector of ["#query", "#project-filter", "#conversation-filter", "#date-from", "#date-to"]) $(selector).value = ""; for (const selector of ["#archive-filter", "#category-filter", "#status-filter"]) $(selector).value = ""; $("#duplicate-filter").checked = false; state.page = 1; loadDiscoveries().catch(showError); });
  $("#prev-page").addEventListener("click", () => { state.page = Math.max(1, state.page - 1); loadDiscoveries().catch(showError); });
  $("#next-page").addEventListener("click", () => { state.page = Math.min(state.totalPages, state.page + 1); loadDiscoveries().catch(showError); });
  $("#select-page").addEventListener("change", event => { $$(".candidate input[type=checkbox]").forEach(box => { box.checked = event.target.checked; const id = box.closest(".candidate").dataset.recordId; if (id) event.target.checked ? state.selected.add(id) : state.selected.delete(id); }); });
  $("#batch-apply").addEventListener("click", applyBatch);
  $("#export-button").addEventListener("click", () => { location.href = `/api/export?kind=${encodeURIComponent($("#export-kind").value)}`; });
  $("#repo-search-button").addEventListener("click", () => { state.repoPage = 1; loadRepositories().catch(showError); });
  $("#repo-query").addEventListener("keydown", event => { if (event.key === "Enter") { state.repoPage = 1; loadRepositories().catch(showError); } });
  $("#repo-prev").addEventListener("click", () => { state.repoPage = Math.max(1, state.repoPage - 1); loadRepositories().catch(showError); });
  $("#repo-next").addEventListener("click", () => { state.repoPage = Math.min(state.repoPages, state.repoPage + 1); loadRepositories().catch(showError); });
  $("#cross-search-button").addEventListener("click", () => { state.crossPage = 1; loadCrossLinks().catch(showError); });
  $("#cross-prev").addEventListener("click", () => { state.crossPage = Math.max(1, state.crossPage - 1); loadCrossLinks().catch(showError); });
  $("#cross-next").addEventListener("click", () => { state.crossPage += 1; loadCrossLinks().catch(showError); });
  $$('[data-close="source-dialog"]').forEach(button => button.addEventListener("click", () => $("#source-dialog").close()));
}
initialize();
