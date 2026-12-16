/* Living Concordance client. Presentation and browser-local reading state only.
   Every passage, headword, occurrence and edge comes from generated
   concordance.json / passages.json. Nothing here creates lore, identity or
   relationship authority, and nothing is written outside this browser. */
(function () {
  "use strict";

  var COLLECTION_KEY = "starsilk-concordance-collection/1";
  var COMPARE_KEY = "starsilk-concordance-compare/1";
  var COLLECTION_SCHEMA = "starsilk-concordance-collection/1";
  var MAX_COMPARE = 3;
  var CLASS_STYLE = {
    "authored-semantic": { color: "#f2c14e", width: 2.6, dash: "", label: "Authored semantic", directed: true, ring: 1 },
    "authored-causal": { color: "#ffab73", width: 2.6, dash: "", label: "Authored causal", directed: true, ring: 1 },
    "authored-tension": { color: "#ff6b81", width: 2.4, dash: "7 5", label: "Authored tension (unresolved)", directed: false, ring: 1 },
    "authored-topology": { color: "#7ee0a1", width: 2.4, dash: "", label: "Authored topology", directed: true, ring: 1 },
    "authored-temporal": { color: "#c3a6ff", width: 2.2, dash: "", label: "Authored before/after", directed: true, ring: 1 },
    "observed-xref": { color: "#55dfff", width: 1.2, dash: "", label: "Observed cross-reference (mention only)", directed: true, ring: 2 },
    "co-occurrence": { color: "#8796a5", width: 1, dash: "1 4", label: "Co-occurrence (not a relationship)", directed: false, ring: 3 }
  };
  var CLASS_CAVEAT = {
    "authored-semantic": "Authored in src/records/deep-systems.json with its own source locator. The kind is exactly as authored.",
    "authored-causal": "Authored causal claim citing canon-ledger records. Causality is never inferred from chronology order.",
    "authored-tension": "An authored contradiction/tension record. Both sides are shown; the concordance does not resolve it.",
    "authored-topology": "Authored WorldsVault topology relation. Rendering position is not geography.",
    "authored-temporal": "Authored before/after relation from the chronology source. Absent relations remain unknown.",
    "observed-xref": "A published cross-reference link. It proves that one record mentions another — nothing stronger.",
    "co-occurrence": "Both labels appear in the same passage. This is reading evidence only and never a relationship."
  };
  var KIND_COLOR = { character: "#55dfff", place: "#7ee0a1", institution: "#f2c14e", event: "#c3a6ff", system: "#ffab73", record: "#9fb1bf" };
  var STATUS_TEXT = {
    "exact": "exact",
    "shared-form": "shared form — unresolved",
    "leading-form": "leading form — unresolved",
    "divergent-classification": "divergent sources — unresolved"
  };

  var view = document.getElementById("view");
  var statusEl = document.getElementById("ccStatus");
  var staticIndex = document.getElementById("ccStaticIndex");
  var siteBase = document.body.getAttribute("data-site-base") || "";
  var data = null, passages = [], byAnchor = {}, bySection = {}, headwords = {}, nodes = {}, docs = {}, paths = {};
  var edgesByNode = {}, marksByPassage = {}, coByHeadword = {}, bearerByNode = {};
  var hiddenClasses = { "co-occurrence": true };
  var lastRouteKey = null;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function setStatus(text) { statusEl.textContent = text; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  function enc(value) { return encodeURIComponent(value); }
  function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* storage unavailable */ } }
  function load(key, fallback) { try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; } }

  /* ---------- links ---------- */
  function entityHref(sid) { return "../entities/" + enc(sid) + "/"; }
  function absolute(rel) { return siteBase + rel; }
  function passageHref(anchor) { return "#/passage/" + enc(anchor); }
  function fragmentEncode(text) { return encodeURIComponent(text).replace(/-/g, "%2D"); }
  function textFragment(p) {
    var words = p.text.split(" ");
    var spec = words.length <= 8 ? fragmentEncode(p.text) : fragmentEncode(words.slice(0, 4).join(" ")) + "," + fragmentEncode(words.slice(-4).join(" "));
    return "entities/" + enc(p.stable_id) + "/#:~:text=" + spec;
  }
  function citation(p) {
    var doc = docs[p.stable_id] || {};
    return {
      record: doc.label || p.stable_id,
      stable_id: p.stable_id,
      source_path: (doc.source_paths || [])[p.part === "title" ? 0 : (doc.source_paths || []).length - 1],
      heading: p.heading.join(" › ") || "(record opening)",
      ordinal: p.ordinal,
      fingerprint: p.fingerprint,
      concordance_url: absolute("concordance/#/passage/" + enc(p.anchor)),
      entity_url: absolute("entities/" + enc(p.stable_id) + "/"),
      text_fragment_url: absolute(textFragment(p)),
      legacy_url: absolute("#" + p.stable_id)
    };
  }

  /* ---------- indexes ---------- */
  function buildIndexes() {
    passages.forEach(function (p) {
      byAnchor[p.anchor] = p;
      (bySection[p.stable_id] = bySection[p.stable_id] || []).push(p);
    });
    data.documents.forEach(function (d) { docs[d.stable_id] = d; });
    data.nodes.forEach(function (n) { nodes[n.node_id] = n; });
    data.bearers.forEach(function (b) { bearerByNode[b.node_id] = b; });
    data.paths.forEach(function (p) { paths[p.path_id] = p; });
    data.headwords.forEach(function (h) {
      headwords[h.headword_id] = h;
      h.occurrences.forEach(function (o) {
        (marksByPassage[o[0]] = marksByPassage[o[0]] || []).push({ start: o[1], end: o[2], headword: h.headword_id, status: o[3] });
      });
    });
    Object.keys(marksByPassage).forEach(function (a) {
      var seen = {};
      marksByPassage[a] = marksByPassage[a].sort(function (x, y) { return x.start - y.start || y.end - x.end; }).filter(function (m) {
        var key = m.start + ":" + m.end; if (seen[key]) { seen[key].alt.push(m.headword); return false; } m.alt = []; seen[key] = m; return true;
      });
    });
    data.edges.forEach(function (e) {
      (edgesByNode[e.source] = edgesByNode[e.source] || []).push(e);
      if (e.target !== e.source) (edgesByNode[e.target] = edgesByNode[e.target] || []).push(e);
    });
    Object.keys(data.co_occurrence.pairs).forEach(function (key) {
      var pair = key.split("|"), anchors = data.co_occurrence.pairs[key];
      (coByHeadword[pair[0]] = coByHeadword[pair[0]] || []).push({ other: pair[1], anchors: anchors });
      (coByHeadword[pair[1]] = coByHeadword[pair[1]] || []).push({ other: pair[0], anchors: anchors });
    });
  }

  /* ---------- rendering helpers ---------- */
  function highlighted(p, opts) {
    opts = opts || {};
    var text = p.text, marks = (marksByPassage[p.anchor] || []).slice(), extra = opts.extra || [];
    var all = marks.map(function (m) { return { start: m.start, end: m.end, m: m }; }).concat(extra);
    all.sort(function (a, b) { return a.start - b.start || b.end - a.end; });
    var out = "", pos = 0;
    all.forEach(function (item) {
      if (item.start < pos) return;
      out += esc(text.slice(pos, item.start));
      var inner = esc(text.slice(item.start, item.end));
      if (item.m) {
        var h = headwords[item.m.headword], cls = item.m.status !== "exact" ? " is-uncertain" : "";
        if (opts.shared && opts.shared[item.m.headword]) cls += " is-shared";
        var title = h.label + " — " + STATUS_TEXT[item.m.status] + (item.m.alt.length ? " (also: " + item.m.alt.map(function (x) { return headwords[x].label; }).join(", ") + ")" : "");
        out += '<mark class="' + cls.trim() + '" title="' + esc(title) + '"><a href="#/headword/' + enc(h.headword_id) + '">' + inner + "</a></mark>";
      } else {
        out += '<mark class="' + item.cls + '">' + inner + "</mark>";
      }
      pos = item.end;
    });
    return out + esc(text.slice(pos));
  }

  function passageCard(p, opts) {
    opts = opts || {};
    var c = citation(p), doc = docs[p.stable_id] || {};
    var flags = uncertaintyTerms[p.anchor];
    var html = '<article class="cc-passage' + (opts.focus ? " is-focus" : "") + (opts.context ? " cc-context" : "") + '" data-passage="' + esc(p.anchor) + '">';
    html += '<div class="cc-passage-meta"><a class="cc-record" href="' + entityHref(p.stable_id) + '">' + esc(doc.label || p.stable_id) + "</a>";
    html += "<span>" + esc(c.heading) + "</span><span>¶" + p.ordinal + "</span>";
    if (opts.role) html += '<span class="cc-chip">' + esc(opts.role) + "</span>";
    if (flags) html += '<span class="cc-chip is-uncertain" title="Authored uncertainty language in this passage">source says: ' + esc(flags.join(", ")) + "</span>";
    html += '<a href="' + passageHref(p.anchor) + '">' + esc(p.anchor) + "</a></div>";
    html += '<p class="cc-passage-text">' + highlighted(p, opts) + "</p>";
    if (opts.cite) {
      html += '<dl class="cc-cite"><dt>Source</dt><dd>' + esc(c.source_path) + " · " + esc(p.part) + "</dd>";
      html += "<dt>Locator</dt><dd>" + esc(p.stable_id) + " › " + esc(c.heading) + " › passage " + p.ordinal + "</dd>";
      html += "<dt>Fingerprint</dt><dd>sha256:" + esc(p.fingerprint) + "</dd>";
      html += '<dt>Read in source</dt><dd><a href="' + entityHref(p.stable_id) + '">entity permalink</a> · <a href="../' + esc(textFragment(p)) + '">highlight passage (text fragment)</a> · <a href="../#' + esc(p.stable_id) + '">Compendium anchor</a></dd></dl>';
    }
    if (!opts.noActions) {
      html += '<div class="cc-actions"><button type="button" class="is-small" data-collect="passage" data-id="' + esc(p.anchor) + '">' + (inCollection("passage", p.anchor) ? "In collection" : "Add to collection") + "</button>";
      html += '<button type="button" class="is-small" data-compare="' + esc(p.anchor) + '">' + (compareList().indexOf(p.anchor) >= 0 ? "Selected to compare" : "Compare") + "</button>";
      if (!opts.focus) html += '<a class="cc-btn is-small" href="' + passageHref(p.anchor) + '">Context</a>';
      html += "</div>";
    }
    return html + "</article>";
  }

  function kwicRow(anchor, start, end, status, linkHeadword) {
    var p = byAnchor[anchor]; if (!p) return "";
    var left = p.text.slice(Math.max(0, start - 72), start), right = p.text.slice(end, end + 72);
    var word = esc(p.text.slice(start, end));
    var key = linkHeadword ? '<a href="' + passageHref(anchor) + '">' + word + "</a>" : '<a href="' + passageHref(anchor) + '">' + word + "</a>";
    return '<tr><td class="l"><span>' + (start > 72 ? "…" : "") + esc(left) + '</span></td><td class="k">' + key + '</td><td class="r">' + esc(right) + (end + 72 < p.text.length ? "…" : "") +
      '</td><td class="s"><a href="' + entityHref(p.stable_id) + '">' + esc((docs[p.stable_id] || {}).label || p.stable_id) + "</a>" + (status && status !== "exact" ? ' <span class="cc-chip is-uncertain">' + esc(STATUS_TEXT[status]) + "</span>" : "") + "</td></tr>";
  }

  function kwicTable(rows, caption) {
    return '<div class="cc-kwic-wrap"><table class="cc-kwic"><caption class="cc-note" style="text-align:left">' + esc(caption) + "</caption><tbody>" + rows.join("") + "</tbody></table></div>";
  }

  /* ---------- views ---------- */
  function viewSearch(query) {
    var q = (query || "").trim();
    var html = '<div class="cc-panel"><h2 tabindex="-1">Search the concordance</h2>';
    html += '<form class="cc-form" id="ccSearchForm" role="search"><label>Headword or term<input id="ccSearchInput" type="search" autocomplete="off" value="' + esc(q) + '" placeholder="Codec, Meridian Station, Siege Wall, starsilk…"></label><button class="cc-btn is-primary" type="submit">Search</button></form>';
    html += '<p class="cc-note">Headword matches resolve to authored labels. Term results are a plain-text concordance across every passage (case-insensitive) — a lexical hit, not an entity identification.</p></div>';
    if (q.length >= 2) {
      var lower = q.toLowerCase();
      var hw = data.headwords.filter(function (h) { return h.forms.some(function (f) { return f.toLowerCase().indexOf(lower) >= 0; }); });
      html += '<div class="cc-panel"><h3>Headwords (' + hw.length + ")</h3>";
      html += hw.length ? '<ul class="cc-headword-list">' + hw.slice(0, 60).map(function (h) { return '<li><span class="cc-kind-dot" data-kind="' + esc(h.kinds[0]) + '"></span><a href="#/headword/' + enc(h.headword_id) + '">' + esc(h.label) + '</a> <span class="cc-count">' + h.occurrence_count + "</span></li>"; }).join("") + "</ul>" : '<p class="cc-empty">No authored headword label contains this text.</p>';
      html += "</div>";
      var rows = [], total = 0, records = {};
      passages.forEach(function (p) {
        var t = p.text.toLowerCase(), i = t.indexOf(lower);
        while (i >= 0) {
          total++; records[p.stable_id] = (records[p.stable_id] || 0) + 1;
          if (rows.length < 250) rows.push(kwicRow(p.anchor, i, i + q.length, null));
          i = t.indexOf(lower, i + Math.max(1, q.length));
        }
      });
      html += '<div class="cc-panel"><h3>Term concordance</h3>';
      html += total ? kwicTable(rows, plural(total, "occurrence") + " in " + plural(Object.keys(records).length, "record") + (total > rows.length ? " — first " + rows.length + " shown in Compendium order" : " in Compendium order")) : '<p class="cc-empty">The text does not occur in any authored passage.</p>';
      html += "</div>";
    }
    view.innerHTML = html;
    var form = document.getElementById("ccSearchForm"), input = document.getElementById("ccSearchInput");
    form.addEventListener("submit", function (ev) { ev.preventDefault(); go("#/search/" + enc(input.value.trim())); });
    if (q) setStatus("Search: " + q); else setStatus("Enter a headword or any term.");
    return { focusInput: input };
  }

  function fold(value) {
    return value.replace(/[‘’‛′]/g, "'").replace(/[“”‟″]/g, '"').replace(/[‐-―−]/g, "-").replace(/ /g, " ");
  }

  function viewQuote(raw, tolerant) {
    var q = (raw || "").replace(/\s+/g, " ").trim();
    var html = '<div class="cc-panel"><h2 tabindex="-1">Exact quotation lookup</h2>';
    html += '<form class="cc-form" id="ccQuoteForm"><label>Quotation<textarea id="ccQuoteInput" placeholder="Paste a sentence to verify it against the authored text">' + esc(q) + '</textarea></label><button class="cc-btn is-primary" type="submit">Verify</button>';
    html += '<div class="cc-options"><label><input type="checkbox" id="ccQuoteTolerant"' + (tolerant ? " checked" : "") + "> Tolerate typographic quotes, dashes and letter case</label></div></form>";
    html += '<p class="cc-note">Exact mode matches the passage text character-for-character after collapsing whitespace. A quotation that spans two passages, or paraphrases, will not verify — by design.</p></div>';
    if (q) {
      var needle = tolerant ? fold(q).toLowerCase() : q, hits = [];
      passages.forEach(function (p) {
        var hay = tolerant ? fold(p.text).toLowerCase() : p.text;
        if (hay.length !== p.text.length) hay = tolerant ? fold(p.text) : p.text;
        var i = hay.indexOf(needle);
        while (i >= 0) { hits.push({ p: p, start: i, end: i + needle.length }); i = hay.indexOf(needle, i + 1); }
      });
      if (hits.length) {
        var recs = {}; hits.forEach(function (h) { recs[h.p.stable_id] = 1; });
        html += '<div class="cc-panel"><h3>Verified in source — ' + plural(hits.length, "match", "matches") + " in " + plural(Object.keys(recs).length, "record") + "</h3>";
        html += '<p class="cc-caveat">' + (tolerant ? "Matched with typographic/case tolerance. The authored characters are shown below; quote them, not your input." : "Character-exact match against the authored passage text.") + "</p>";
        hits.slice(0, 50).forEach(function (h) { html += passageCard(h.p, { cite: true, extra: [{ start: h.start, end: h.end, cls: "is-quote" }] }); });
        html += "</div>";
        setStatus("Quotation verified: " + plural(hits.length, "match", "matches") + ".");
      } else {
        html += '<div class="cc-panel"><h3>Not found</h3><p class="cc-caveat is-uncertain">No authored passage contains this ' + (tolerant ? "text, even with typographic tolerance" : "exact text") + ". The concordance cannot verify it as a quotation from the Compendium.</p></div>";
        setStatus("Quotation not found in the authored corpus.");
      }
    } else setStatus("Paste a quotation to verify it.");
    view.innerHTML = html;
    var form = document.getElementById("ccQuoteForm"), input = document.getElementById("ccQuoteInput"), tol = document.getElementById("ccQuoteTolerant");
    form.addEventListener("submit", function (ev) { ev.preventDefault(); go("#/quote/" + (tol.checked ? "~" : "") + enc(input.value.replace(/\s+/g, " ").trim())); });
    return { focusInput: q ? null : input };
  }

  function viewHeadwords() {
    view.innerHTML = '<div class="cc-panel"><h2 tabindex="-1">Headwords</h2><div class="cc-index-filter"><label class="cc-form" style="display:block;width:100%"><span class="cc-kicker">Filter headwords</span><input id="ccIndexFilter" type="search" autocomplete="off" placeholder="Type to filter the index"></label></div><p class="cc-note">' + esc(data.headwords.length) + " headwords from authored labels. Counts are exact occurrences in passages.</p></div>";
    staticIndex.hidden = false;
    var input = document.getElementById("ccIndexFilter");
    input.addEventListener("input", function () {
      var n = input.value.toLowerCase().trim(), shown = 0;
      staticIndex.querySelectorAll("li[data-headword]").forEach(function (li) {
        var h = headwords[li.getAttribute("data-headword")], ok = !n || h.forms.some(function (f) { return f.toLowerCase().indexOf(n) >= 0; });
        li.hidden = !ok; if (ok) shown++;
      });
      setStatus(shown + " headword entries shown.");
    });
    setStatus(data.headwords.length + " headwords.");
  }

  function bearerCard(b) {
    var defs = (b.defining_passages || []);
    var path = b.kind === "character" ? "character:" + b.stable_id : b.kind === "event" ? "event:" + b.node_id.split(":")[1] : null;
    var html = '<div class="cc-bearer"><h4><span class="cc-kind-dot" data-kind="' + esc(b.kind) + '"></span>' + esc(b.label) + "</h4>";
    html += "<p>" + esc(b.kind) + " · " + esc(b.detail || b.source_class) + "</p>";
    html += "<p>Source: <code>" + esc(b.source.path) + "</code>" + (b.source.locator ? " › " + esc(b.source.locator) : "") + "</p>";
    if (b.temporal_certainty) html += "<p>Temporal certainty: " + esc(b.temporal_certainty) + (b.temporal_certainty === "unknown" ? ' <span class="cc-chip is-uncertain">unknown</span>' : "") + "</p>";
    html += '<div class="cc-actions">';
    if (defs.length) html += '<a class="cc-btn is-small" href="' + passageHref(defs[0]) + '">Defining passage</a>';
    else html += '<span class="cc-chip is-uncertain">no passage resolved</span>';
    html += '<a class="cc-btn is-small" href="#/explore/' + enc(b.node_id) + '">Relationships</a>';
    if (path && paths[path]) html += '<a class="cc-btn is-small" href="#/path/' + enc(path) + '">Reading path</a>';
    html += '<a class="cc-btn is-small" href="' + (b.url.indexOf(siteBase) === 0 ? "../" + esc(b.url.slice(siteBase.length)) : esc(b.url)) + '">Open source view</a></div></div>';
    return html;
  }

  function viewHeadword(id) {
    var h = headwords[id];
    if (!h) return notFound("headword " + id);
    var html = '<div class="cc-panel"><div class="cc-kicker">' + esc(h.kinds.join(" · ")) + ' headword</div><h2 tabindex="-1">' + esc(h.label) + "</h2>";
    html += '<p class="cc-note">Forms indexed: ' + h.forms.map(function (f) { return "<code>" + esc(f) + "</code>"; }).join(", ") + ". Only authored labels are matched; other names used in prose are not linked by inference — try <a href=\"#/search/" + enc(h.label) + '">term search</a>.</p>';
    if (h.classification_status === "divergent-classification") html += '<p class="cc-caveat is-uncertain">Divergent sources: this exact label is borne by authored entries that classify it differently (' + esc(h.kinds.join(" / ")) + "). Occurrences are not resolved to either bearer, and the concordance does not assert they are one identity.</p>";
    else if (h.classification_status === "concordant-sources") html += '<p class="cc-caveat">This label is borne by ' + h.bearers.length + " authored entries of the same kind. They are listed separately; the concordance does not merge them.</p>";
    html += '<div class="cc-actions"><button type="button" class="is-small" data-collect="headword" data-id="' + esc(h.headword_id) + '">' + (inCollection("headword", h.headword_id) ? "In collection" : "Add to collection") + "</button></div>";
    html += "<h3>Authored sources</h3><div class=\"cc-grid-2\">" + h.bearers.map(function (n) { return bearerCard(bearerByNode[n]); }).join("") + "</div></div>";
    var max = Math.max.apply(null, h.documents.map(function (d) { return d.occurrences; }).concat([1]));
    html += '<div class="cc-panel"><h3>Cross-record concordance — ' + plural(h.occurrence_count, "occurrence") + " in " + plural(h.documents.length, "record") + "</h3>";
    html += h.documents.length ? '<div class="cc-kwic-wrap"><table class="cc-doc-table"><thead><tr><th scope="col">Record</th><th scope="col">Occurrences</th><th scope="col">Distribution</th><th scope="col">First passage</th></tr></thead><tbody>' + h.documents.map(function (d) {
      return '<tr><td><a href="' + entityHref(d.stable_id) + '">' + esc((docs[d.stable_id] || {}).label || d.stable_id) + "</a></td><td>" + d.occurrences + '</td><td><div class="cc-bar" style="width:' + Math.round(100 * d.occurrences / max) + '%"></div></td><td><a href="' + passageHref(d.first_passage) + '">¶' + byAnchor[d.first_passage].ordinal + "</a></td></tr>";
    }).join("") + "</tbody></table></div>" : '<p class="cc-empty">No exact occurrence of an authored form in any passage. Zero is a meaningful result, not an error.</p>';
    html += "</div>";
    if (h.occurrences.length) html += '<div class="cc-panel"><h3>Contextual excerpts</h3>' + kwicTable(h.occurrences.map(function (o) { return kwicRow(o[0], o[1], o[2], o[3]); }), "Keyword in context, Compendium order") + "</div>";
    var co = (coByHeadword[id] || []).slice().sort(function (a, b) { return b.anchors.length - a.anchors.length || headwords[a.other].label.localeCompare(headwords[b.other].label); });
    html += '<div class="cc-panel"><h3>Shares passages with</h3><p class="cc-caveat">Co-occurrence only: these labels appear in the same passage. It is reading evidence and never a relationship.</p>';
    html += co.length ? '<ul class="cc-evidence-list">' + co.slice(0, 40).map(function (c) { var o = headwords[c.other]; return '<li><a href="#/headword/' + enc(o.headword_id) + '">' + esc(o.label) + "</a> — " + plural(c.anchors.length, "shared passage") + ' · <a href="#/compare/' + enc(c.anchors.slice(0, 2).join("~")) + '">read side by side</a></li>'; }).join("") + "</ul>" : '<p class="cc-empty">No shared passages.</p>';
    html += "</div>";
    view.innerHTML = html;
    setStatus(h.label + ": " + plural(h.occurrence_count, "occurrence") + ".");
  }

  function viewPassage(anchor) {
    var p = byAnchor[anchor];
    if (!p) return notFound("passage " + anchor + " (it may have drifted: anchors are content fingerprints)");
    var list = bySection[p.stable_id], i = list.indexOf(p);
    var html = '<div class="cc-panel"><div class="cc-kicker">Passage · ' + esc((docs[p.stable_id] || {}).label || p.stable_id) + '</div><h2 tabindex="-1">¶' + p.ordinal + " of " + list.length + "</h2>";
    if (i > 0) html += passageCard(list[i - 1], { context: true, role: "previous" });
    html += passageCard(p, { focus: true, cite: true });
    if (i < list.length - 1) html += passageCard(list[i + 1], { context: true, role: "next" });
    html += '<div class="cc-actions">' + (i > 0 ? '<a class="cc-btn" href="' + passageHref(list[i - 1].anchor) + '">← Previous passage</a>' : "") + (i < list.length - 1 ? '<a class="cc-btn" href="' + passageHref(list[i + 1].anchor) + '">Next passage →</a>' : "") + "</div></div>";
    var cited = data.edges.filter(function (e) { return e.passages.indexOf(anchor) >= 0; });
    if (cited.length) html += '<div class="cc-panel"><h3>Cited as relationship evidence</h3><ul class="cc-evidence-list">' + cited.map(edgeLine).join("") + "</ul></div>";
    view.innerHTML = html;
    setStatus("Passage " + anchor + ".");
  }

  function nodeLabel(id) { var n = nodes[id]; return n ? n.label : id; }
  function edgeLine(e) {
    return '<li><span class="cc-chip ' + (e.evidence_class === "observed-xref" ? "is-observed" : e.evidence_class === "authored-tension" ? "is-uncertain" : "is-authored") + '">' + esc(e.evidence_class) + '</span> <a href="#/explore/' + enc(e.source) + '">' + esc(nodeLabel(e.source)) + "</a> — <em>" + esc(e.kind) + '</em> → <a href="#/explore/' + enc(e.target) + '">' + esc(nodeLabel(e.target)) + "</a></li>";
  }

  function viewPaths() {
    var chars = data.paths.filter(function (p) { return p.path_kind === "character"; }), events = data.paths.filter(function (p) { return p.path_kind === "event"; });
    function list(items) {
      return '<ul class="cc-path-list">' + items.map(function (p) {
        var n = p.segments.reduce(function (s, seg) { return s + seg.anchors.length; }, 0);
        return '<li><a href="#/path/' + enc(p.path_id) + '">' + esc(p.title) + "<small>" + plural(n, "passage") + (p.temporal_certainty === "unknown" ? " · time unknown" : "") + "</small></a></li>";
      }).join("") + "</ul>";
    }
    view.innerHTML = '<div class="cc-panel"><h2 tabindex="-1">Reading paths</h2><p class="cc-note">Paths gather passages around one character or one event. Segments say why each passage is there. Passages are ordered by Compendium position unless an authored temporal relation is cited — Compendium order is not chronology.</p><h3>Event-centered (' + events.length + ")</h3>" + list(events) + "<h3>Character-centered (" + chars.length + ")</h3>" + list(chars) + "</div>";
    setStatus(data.paths.length + " reading paths.");
  }

  function viewPath(id, step) {
    var path = paths[id];
    if (!path) return notFound("path " + id);
    var flat = [];
    path.segments.forEach(function (seg) { seg.anchors.forEach(function (a) { flat.push({ a: a, role: seg.role }); }); });
    var html = '<div class="cc-panel"><div class="cc-kicker">' + esc(path.path_kind) + '-centered reading path</div><h2 tabindex="-1">' + esc(path.title) + "</h2>";
    if (path.temporal_certainty === "unknown") html += '<p class="cc-caveat is-uncertain">The authored chronology gives this event no date, order marker or duration. Its time is unknown.</p>';
    html += '<div class="cc-actions"><a class="cc-btn is-small" href="#/headword/' + enc(path.headword) + '">Headword entry</a><a class="cc-btn is-small" href="#/explore/' + enc(path.focus) + '">Relationships</a><button type="button" class="is-small" data-collect="path" data-id="' + esc(path.path_id) + '">' + (inCollection("path", path.path_id) ? "In collection" : "Add path to collection") + "</button></div></div>";
    if (step != null && flat.length) {
      var s = Math.max(0, Math.min(flat.length - 1, step)), cur = flat[s];
      html += '<div class="cc-stepper" role="group" aria-label="Reading mode"><a class="cc-btn is-small" href="#/path/' + enc(id) + '">All segments</a>' + (s > 0 ? '<a class="cc-btn is-small" id="ccPrevStep" href="#/path/' + enc(id) + "/" + (s - 1) + '">← Prev</a>' : "") + "<output>" + (s + 1) + " / " + flat.length + '</output><div class="cc-progress" aria-hidden="true"><span style="width:' + Math.round(100 * (s + 1) / flat.length) + '%"></span></div>' + (s < flat.length - 1 ? '<a class="cc-btn is-small" id="ccNextStep" href="#/path/' + enc(id) + "/" + (s + 1) + '">Next →</a>' : "") + "</div>";
      html += passageCard(byAnchor[cur.a], { focus: true, cite: true, role: cur.role });
    } else {
      if (flat.length) html += '<div class="cc-stepper"><a class="cc-btn is-small is-primary" href="#/path/' + enc(id) + '/0">Start reading mode</a><output>' + plural(flat.length, "passage") + " · use ← and → to step</output></div>";
      path.segments.forEach(function (seg) {
        html += '<section class="cc-segment"><h3>' + esc(seg.label) + " (" + seg.anchors.length + ")</h3>";
        html += seg.anchors.length ? seg.anchors.map(function (a) { return passageCard(byAnchor[a], { role: seg.role }); }).join("") : '<p class="cc-empty">No passage in this segment. Absence is not negative evidence.</p>';
        html += "</section>";
      });
    }
    view.innerHTML = html;
    setStatus(path.title + " — " + plural(flat.length, "passage") + ".");
  }

  /* ---------- relationship explorer ---------- */
  var SVGNS = "http://www.w3.org/2000/svg";
  function polar(cx, cy, r, angle) { return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)]; }

  function legend(only) {
    return '<div class="cc-legend" role="group" aria-label="Evidence classes">' + Object.keys(CLASS_STYLE).filter(function (k) { return !only || only(k); }).map(function (k) {
      var s = CLASS_STYLE[k];
      return '<label><input type="checkbox" data-class-toggle="' + k + '"' + (hiddenClasses[k] ? "" : " checked") + '><span class="cc-swatch' + (s.dash ? (k === "co-occurrence" ? " dotted" : " dashed") : "") + '" style="color:' + s.color + '"></span>' + esc(s.label) + "</label>";
    }).join("") + "</div>";
  }

  function neighbours(nodeId) {
    var out = [];
    (edgesByNode[nodeId] || []).forEach(function (e) {
      if (hiddenClasses[e.evidence_class]) return;
      var other = e.source === nodeId ? e.target : e.source;
      out.push({ id: other, edge: e, cls: e.evidence_class, outgoing: e.source === nodeId });
    });
    var bearer = bearerByNode[nodeId];
    if (!hiddenClasses["co-occurrence"] && bearer && bearer.headword) {
      (coByHeadword[bearer.headword] || []).slice().sort(function (a, b) { return b.anchors.length - a.anchors.length || a.other.localeCompare(b.other); }).slice(0, 24).forEach(function (c) {
        out.push({ id: "headword:" + c.other, edge: { evidence_class: "co-occurrence", kind: "shares passages", source: nodeId, target: "headword:" + c.other, passages: c.anchors }, cls: "co-occurrence", outgoing: true });
      });
    }
    return out;
  }

  function drawRadial(center) {
    var W = 820, cx = W / 2, cy = W / 2, radii = { 1: 175, 2: 290, 3: 375 };
    var items = neighbours(center), rings = { 1: [], 2: [], 3: [] }, placed = {};
    items.forEach(function (it) { var ring = CLASS_STYLE[it.cls].ring; if (!placed[it.id + "@" + ring]) { placed[it.id + "@" + ring] = true; rings[ring].push(it.id); } });
    var pos = {};
    [1, 2, 3].forEach(function (r, ri) {
      var ids = rings[r].sort(function (a, b) { return labelOf(a).localeCompare(labelOf(b)); });
      ids.forEach(function (id, i) { if (!pos[id]) pos[id] = polar(cx, cy, radii[r], -Math.PI / 2 + (ri * 0.37) + (2 * Math.PI * i) / Math.max(ids.length, 1)); });
    });
    var svg = '<svg viewBox="0 0 ' + W + " " + W + '" role="img" aria-labelledby="ccGraphTitle ccGraphDesc"><title id="ccGraphTitle">Relationship evidence around ' + esc(labelOf(center)) + '</title><desc id="ccGraphDesc">Inner ring: authored relations. Middle ring: observed cross-references. Outer ring: co-occurring headwords (not relationships). A text list of the same evidence follows the diagram.</desc>';
    svg += '<defs><radialGradient id="ccHalo"><stop offset="0" stop-color="#55dfff" stop-opacity=".35"/><stop offset="1" stop-color="#55dfff" stop-opacity="0"/></radialGradient>';
    Object.keys(CLASS_STYLE).forEach(function (k) { svg += '<marker id="ccArrow-' + k + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="' + CLASS_STYLE[k].color + '"/></marker>'; });
    svg += "</defs>";
    [1, 2, 3].forEach(function (r) { if (rings[r].length) { svg += '<circle class="ring" cx="' + cx + '" cy="' + cy + '" r="' + radii[r] + '"/><text class="ring-label" x="' + (cx + 6) + '" y="' + (cy - radii[r] + 14) + '">' + ["", "authored", "observed xref", "co-occurrence"][r] + "</text>"; } });
    svg += '<circle class="halo" cx="' + cx + '" cy="' + cy + '" r="120"/>';
    items.forEach(function (it, idx) {
      var p = pos[it.id], s = CLASS_STYLE[it.cls]; if (!p) return;
      var bend = 0.18 * ((idx % 2) ? 1 : -1), mx = (cx + p[0]) / 2 + bend * (p[1] - cy), my = (cy + p[1]) / 2 - bend * (p[0] - cx);
      var from = it.outgoing ? [cx, cy] : p, to = it.outgoing ? p : [cx, cy];
      svg += '<path class="edge" data-edge-index="' + idx + '" data-class="' + it.cls + '" d="M' + from[0].toFixed(1) + "," + from[1].toFixed(1) + " Q" + mx.toFixed(1) + "," + my.toFixed(1) + " " + to[0].toFixed(1) + "," + to[1].toFixed(1) + '" stroke="' + s.color + '" stroke-width="' + s.width + '"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : "") + (s.directed ? ' marker-end="url(#ccArrow-' + it.cls + ')"' : "") + ' opacity="' + (it.cls === "observed-xref" ? 0.55 : it.cls === "co-occurrence" ? 0.5 : 0.92) + '"><title>' + esc(labelOf(it.edge.source) + " — " + it.edge.kind + " → " + labelOf(it.edge.target) + " (" + it.cls + ")") + "</title></path>";
    });
    Object.keys(pos).forEach(function (id) {
      var p = pos[id], isHw = id.indexOf("headword:") === 0, kind = isHw ? "record" : (nodes[id] || {}).kind, label = labelOf(id), short = label.length > 22 ? label.slice(0, 21) + "…" : label;
      var anchorRight = p[0] >= cx;
      svg += '<g class="node' + (isHw ? " is-headword" : "") + '" tabindex="0" role="link" data-node="' + esc(id) + '" aria-label="' + esc(label + (isHw ? " (headword, co-occurrence)" : " — " + kind)) + '"><circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="7" fill="' + (KIND_COLOR[kind] || "#9fb1bf") + '"/><text x="' + (p[0] + (anchorRight ? 11 : -11)).toFixed(1) + '" y="' + (p[1] + 4).toFixed(1) + '" text-anchor="' + (anchorRight ? "start" : "end") + '">' + esc(short) + "</text></g>";
    });
    var ck = (nodes[center] || {}).kind;
    svg += '<g class="node is-center" data-node="' + esc(center) + '"><circle cx="' + cx + '" cy="' + cy + '" r="15" fill="' + (KIND_COLOR[ck] || "#9fb1bf") + '"/><text x="' + cx + '" y="' + (cy + 38) + '" text-anchor="middle">' + esc(labelOf(center)) + "</text></g></svg>";
    return { svg: svg, items: items };
  }

  function labelOf(id) {
    if (id.indexOf("headword:") === 0) { var h = headwords[id.slice(9)]; return h ? h.label : id; }
    return nodeLabel(id);
  }

  function evidencePanel(items, title) {
    if (!items.length) return '<p class="cc-empty">No evidence of the selected classes touches this node. Absence is not negative evidence.</p>';
    var groups = {};
    items.forEach(function (it) { (groups[it.cls] = groups[it.cls] || []).push(it); });
    return (title ? "<h3>" + esc(title) + "</h3>" : "") + Object.keys(CLASS_STYLE).filter(function (k) { return groups[k]; }).map(function (k) {
      return '<div class="cc-evidence-item"><h4 style="color:' + CLASS_STYLE[k].color + '">' + esc(CLASS_STYLE[k].label) + " (" + groups[k].length + ")</h4><p>" + esc(CLASS_CAVEAT[k]) + '</p><ul class="cc-evidence-list">' + groups[k].map(function (it) {
        var e = it.edge, passagesLinks = (e.passages || []).slice(0, 4).map(function (a) { return '<a href="' + passageHref(a) + '">¶' + (byAnchor[a] ? byAnchor[a].ordinal + " " + esc((docs[byAnchor[a].stable_id] || {}).label || "") : esc(a)) + "</a>"; }).join(" · ");
        var target = it.id.indexOf("headword:") === 0 ? "#/headword/" + enc(it.id.slice(9)) : "#/explore/" + enc(it.id);
        var src = e.evidence ? "<br><small>" + esc(e.evidence.authority) + (e.evidence.locator ? " › " + esc(e.evidence.locator) : "") + (e.evidence.url ? ' · <a href="' + esc(e.evidence.url.indexOf(siteBase) === 0 ? "../" + e.evidence.url.slice(siteBase.length) : e.evidence.url) + '">published xref</a>' : "") + "</small>" : "";
        return '<li data-evidence-for="' + esc(it.id) + '">' + (it.outgoing ? "→ " : "← ") + '<a href="' + target + '">' + esc(labelOf(it.id)) + "</a> <em>" + esc(e.kind) + "</em>" + (e.certainty ? ' <span class="cc-chip">' + esc(e.certainty) + "</span>" : "") + src + (passagesLinks ? "<br>" + passagesLinks : (k !== "co-occurrence" ? '<br><span class="cc-chip is-uncertain">locator not resolved to a passage</span>' : "")) + "</li>";
      }).join("") + "</ul></div>";
    }).join("");
  }

  function wireGraph(rerender) {
    view.querySelectorAll("[data-class-toggle]").forEach(function (box) {
      box.addEventListener("change", function () { hiddenClasses[box.getAttribute("data-class-toggle")] = !box.checked; rerender(); });
    });
    view.querySelectorAll(".cc-stage .node[data-node]").forEach(function (g) {
      var id = g.getAttribute("data-node");
      if (g.classList.contains("is-center")) return;
      function open() { go(id.indexOf("headword:") === 0 ? "#/headword/" + enc(id.slice(9)) : "#/explore/" + enc(id)); }
      g.addEventListener("click", open);
      g.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); } });
      function hot(on) {
        view.querySelectorAll(".cc-stage .edge").forEach(function (p) { p.classList.toggle("is-dim", on); });
        var li = view.querySelector('[data-evidence-for="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
        if (li) li.style.background = on ? "rgba(85,223,255,.08)" : "";
      }
      g.addEventListener("mouseenter", function () { hot(true); highlightEdges(id); });
      g.addEventListener("mouseleave", function () { hot(false); clearHot(); });
      g.addEventListener("focus", function () { hot(true); highlightEdges(id); });
      g.addEventListener("blur", function () { hot(false); clearHot(); });
    });
  }
  var lastItems = [];
  function highlightEdges(id) { lastItems.forEach(function (it, idx) { if (it.id === id) { var p = view.querySelector('.cc-stage .edge[data-edge-index="' + idx + '"]'); if (p) { p.classList.remove("is-dim"); p.classList.add("is-hot"); } } }); }
  function clearHot() { view.querySelectorAll(".cc-stage .edge.is-hot").forEach(function (p) { p.classList.remove("is-hot"); }); }

  function viewExplore(nodeId) {
    if (!nodes[nodeId]) return notFound("node " + nodeId);
    var n = nodes[nodeId];
    function render() {
      var drawn = drawRadial(nodeId); lastItems = drawn.items;
      var html = '<div class="cc-panel"><div class="cc-kicker">Relationship explorer · ' + esc(n.kind) + '</div><h2 tabindex="-1">' + esc(n.label) + "</h2>";
      html += '<p class="cc-note">Only authored edges and observed cross-references are relationships here. Co-occurrence is off by default and, when shown, sits on its own outer ring as reading evidence. Select a node to re-center; <a href="#/atlas">open the authored atlas</a>.</p>';
      html += legend();
      html += '<div class="cc-actions">' + (n.headword ? '<a class="cc-btn is-small" href="#/headword/' + enc(n.headword) + '">Headword entry</a>' : "") + '<a class="cc-btn is-small" href="' + (n.url.indexOf(siteBase) === 0 ? "../" + esc(n.url.slice(siteBase.length)) : esc(n.url)) + '">Source view</a></div></div>';
      html += '<div class="cc-explorer"><div class="cc-stage">' + drawn.svg + '</div><div class="cc-panel cc-evidence" aria-label="Evidence list">' + evidencePanel(drawn.items, "Evidence (text equivalent)") + "</div></div>";
      view.innerHTML = html;
      wireGraph(render);
      setStatus(n.label + ": " + plural(drawn.items.length, "evidence link") + " shown.");
    }
    render();
  }

  function viewAtlas() {
    var authored = data.edges.filter(function (e) { return e.evidence_class.indexOf("authored-") === 0 && !hiddenClasses[e.evidence_class]; });
    var ids = [];
    authored.forEach(function (e) { [e.source, e.target].forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); }); });
    var kindRank = { character: 0, record: 1, event: 2, place: 3, system: 4, institution: 5 };
    ids.sort(function (a, b) { var ka = kindRank[(nodes[a] || {}).kind] || 9, kb = kindRank[(nodes[b] || {}).kind] || 9; return ka - kb || labelOf(a).localeCompare(labelOf(b)); });
    var W = 820, cx = W / 2, cy = W / 2, R = 250, pos = {};
    ids.forEach(function (id, i) { pos[id] = polar(cx, cy, R, -Math.PI / 2 + 2 * Math.PI * i / Math.max(ids.length, 1)); });
    var svg = '<svg viewBox="0 0 ' + W + " " + W + '" role="img" aria-labelledby="ccAtlasTitle"><title id="ccAtlasTitle">Atlas of every authored relationship edge</title><defs>';
    Object.keys(CLASS_STYLE).forEach(function (k) { svg += '<marker id="ccArrow-' + k + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="' + CLASS_STYLE[k].color + '"/></marker>'; });
    svg += '</defs><circle class="ring" cx="' + cx + '" cy="' + cy + '" r="' + R + '"/>';
    authored.forEach(function (e, idx) {
      var a = pos[e.source], b = pos[e.target], s = CLASS_STYLE[e.evidence_class];
      svg += '<path class="edge" data-edge-index="' + idx + '" d="M' + a[0].toFixed(1) + "," + a[1].toFixed(1) + " Q" + ((a[0] + b[0]) / 2 * 0.35 + cx * 0.65).toFixed(1) + "," + ((a[1] + b[1]) / 2 * 0.35 + cy * 0.65).toFixed(1) + " " + b[0].toFixed(1) + "," + b[1].toFixed(1) + '" stroke="' + s.color + '" stroke-width="' + s.width + '"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : "") + (s.directed ? ' marker-end="url(#ccArrow-' + e.evidence_class + ')"' : "") + ' opacity=".9"><title>' + esc(labelOf(e.source) + " — " + e.kind + " → " + labelOf(e.target)) + "</title></path>";
    });
    ids.forEach(function (id) {
      var p = pos[id], right = p[0] >= cx, kind = (nodes[id] || {}).kind, label = labelOf(id);
      var angle = Math.atan2(p[1] - cy, p[0] - cx) * 180 / Math.PI, rot = right ? angle : angle + 180;
      var tx = p[0] + (right ? 12 : -12) * Math.cos(angle * Math.PI / 180) * (right ? 1 : -1), ty = p[1] + (right ? 12 : -12) * Math.sin(angle * Math.PI / 180) * (right ? 1 : -1);
      svg += '<g class="node" tabindex="0" role="link" data-node="' + esc(id) + '" aria-label="' + esc(label + " — " + kind) + '"><circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="6" fill="' + (KIND_COLOR[kind] || "#9fb1bf") + '"/><text transform="rotate(' + rot.toFixed(1) + " " + tx.toFixed(1) + " " + ty.toFixed(1) + ')" x="' + tx.toFixed(1) + '" y="' + (ty + 4).toFixed(1) + '" text-anchor="' + (right ? "start" : "end") + '">' + esc(label.length > 24 ? label.slice(0, 23) + "…" : label) + "</text></g>";
    });
    svg += "</svg>";
    var html = '<div class="cc-panel"><div class="cc-kicker">Relationship explorer</div><h2 tabindex="-1">Authored relationship atlas</h2><p class="cc-note">Every edge on this wheel was written by a source authority with a locator. Observed cross-references and co-occurrence are deliberately absent here; open any node to see them in their own rings. There are ' + plural(authored.length, "authored edge") + " among " + plural(ids.length, "node") + " — the sparseness is the honest state of authored relationship evidence.</p>" + legend(function (k) { return k.indexOf("authored-") === 0; }) + "</div>";
    html += '<div class="cc-explorer"><div class="cc-stage">' + svg + '</div><div class="cc-panel cc-evidence"><h3>Authored edges (text equivalent)</h3><ul class="cc-evidence-list">' + authored.map(edgeLine).join("") + "</ul></div></div>";
    view.innerHTML = html;
    lastItems = authored.map(function (e) { return { id: e.source }; });
    wireGraph(viewAtlas);
    view.querySelectorAll(".cc-stage .node[data-node]").forEach(function (g) {
      var id = g.getAttribute("data-node");
      function hot(on) { authored.forEach(function (e, idx) { var p = view.querySelector('.cc-stage .edge[data-edge-index="' + idx + '"]'); if (!p) return; var touch = e.source === id || e.target === id; p.classList.toggle("is-dim", on && !touch); p.classList.toggle("is-hot", on && touch); }); }
      g.addEventListener("mouseenter", function () { hot(true); }); g.addEventListener("mouseleave", function () { hot(false); });
      g.addEventListener("focus", function () { hot(true); }); g.addEventListener("blur", function () { hot(false); });
    });
    setStatus(plural(authored.length, "authored edge") + " shown.");
  }

  /* ---------- compare ---------- */
  function compareList() { return load(COMPARE_KEY, []).filter(function (a) { return byAnchor[a]; }); }
  function toggleCompare(anchor) {
    var list = compareList(), i = list.indexOf(anchor);
    if (i >= 0) list.splice(i, 1); else { list.push(anchor); while (list.length > MAX_COMPARE) list.shift(); }
    store(COMPARE_KEY, list); updateTray();
  }
  function updateTray() {
    var list = compareList(), tray = document.getElementById("ccCompareTray");
    tray.hidden = !list.length;
    document.getElementById("ccCompareLabel").textContent = plural(list.length, "passage") + " selected for comparison (max " + MAX_COMPARE + ")";
    document.getElementById("ccCompareOpen").setAttribute("href", "#/compare/" + list.map(enc).join("~"));
  }

  function viewCompare(spec) {
    var anchors = (spec ? spec.split("~").map(decodeURIComponent) : compareList()).filter(function (a) { return byAnchor[a]; }).slice(0, MAX_COMPARE);
    var html = '<div class="cc-panel"><div class="cc-kicker">Side-by-side examination</div><h2 tabindex="-1">Compare passages</h2>';
    if (anchors.length < 2) {
      view.innerHTML = html + '<p class="cc-empty">Select two or three passages with “Compare” to examine them side by side.</p></div>';
      setStatus("Select at least two passages."); return;
    }
    var sets = anchors.map(function (a) { var s = {}; (marksByPassage[a] || []).forEach(function (m) { s[m.headword] = true; }); return s; });
    var shared = {};
    Object.keys(sets[0]).forEach(function (h) { if (sets.every(function (s) { return s[h]; })) shared[h] = true; });
    html += '<p class="cc-caveat">Juxtaposition does not establish agreement, contradiction, sequence or relationship. Shared headwords are highlighted in gold; each passage keeps its own citation.</p>';
    html += "<p class=\"cc-note\">Shared headwords: " + (Object.keys(shared).length ? Object.keys(shared).map(function (h) { return '<a href="#/headword/' + enc(h) + '">' + esc(headwords[h].label) + "</a>"; }).join(", ") : "none") + "</p></div>";
    html += '<div class="cc-compare" style="--cols:' + anchors.length + '">' + anchors.map(function (a, i) {
      var p = byAnchor[a], list = bySection[p.stable_id], j = list.indexOf(p);
      var only = Object.keys(sets[i]).filter(function (h) { return !shared[h]; });
      return '<div class="cc-compare-col"><div class="cc-kicker">' + String.fromCharCode(65 + i) + "</div>" + passageCard(p, { cite: true, shared: shared, focus: true }) +
        '<p class="cc-note">Only here: ' + (only.length ? only.map(function (h) { return esc(headwords[h].label); }).join(", ") : "—") + "</p>" +
        '<details><summary class="cc-btn is-small">Surrounding passages</summary>' + (j > 0 ? passageCard(list[j - 1], { context: true, role: "previous", noActions: true }) : "") + (j < list.length - 1 ? passageCard(list[j + 1], { context: true, role: "next", noActions: true }) : "") + "</details></div>";
    }).join("") + "</div>";
    view.innerHTML = html;
    setStatus("Comparing " + anchors.length + " passages.");
  }

  /* ---------- uncertain ---------- */
  var uncertaintyTerms = {};
  function viewUncertain() {
    var u = data.uncertain, html = '<div class="cc-panel"><div class="cc-kicker">Uncertain &amp; disputed references</div><h2 tabindex="-1">What the sources leave open</h2><p class="cc-note">Everything here is reported, not resolved. The concordance shows each side with its source and makes no ruling.</p></div>';
    html += '<div class="cc-panel"><h3>Authored contradictions and tensions (' + u.contradictions.length + ")</h3>";
    html += u.contradictions.map(function (c) {
      return '<div class="cc-evidence-item"><h4>' + esc(c.label) + ' <span class="cc-chip is-uncertain">' + esc(c.status) + "</span> " + (c.resolution == null ? '<span class="cc-chip is-uncertain">unresolved</span>' : "") + "</h4><p>Affects: " + c.affected_stable_ids.map(function (s) { return '<a href="#/explore/' + enc("section:" + s) + '">' + esc((docs[s] || {}).label || s) + "</a>"; }).join(", ") + "</p>" +
        '<div class="cc-compare" style="--cols:' + Math.min(c.claims.length, 3) + '">' + c.claims.map(function (cl, i) { return '<div class="cc-compare-col"><div class="cc-kicker">Claim ' + String.fromCharCode(65 + i) + '</div><p class="cc-passage-text">' + esc(cl.claim) + "</p><p class=\"cc-note\"><code>" + esc(cl.source.path) + "</code> › " + esc(cl.source.locator) + "</p>" + (cl.passages.length ? cl.passages.slice(0, 3).map(function (a) { return '<a class="cc-btn is-small" href="' + passageHref(a) + '">Source ¶' + byAnchor[a].ordinal + "</a> "; }).join("") : '<span class="cc-chip is-uncertain">locator not resolved to a passage</span>') + "</div>"; }).join("") + "</div>" +
        (c.claims.length >= 2 ? '<div class="cc-actions"><a class="cc-btn is-small" href="#/compare/' + enc(c.claims.map(function (cl) { return cl.passages[0]; }).filter(Boolean).filter(function (v, i, arr) { return arr.indexOf(v) === i; }).join("~")) + '">Read source passages side by side</a></div>' : "") + "</div>";
    }).join("") + "</div>";
    html += '<div class="cc-panel"><h3>Ambiguous or divergent headwords (' + u.ambiguous_headwords.length + ')</h3><ul class="cc-evidence-list">' + u.ambiguous_headwords.map(function (a) {
      var h = headwords[a.headword], counts = Object.keys(a.unresolved_occurrences).map(function (k) { return a.unresolved_occurrences[k] + " " + STATUS_TEXT[k]; }).join(" · ");
      return '<li><a href="#/headword/' + enc(h.headword_id) + '">' + esc(h.label) + '</a> <span class="cc-chip' + (a.classification_status === "divergent-classification" ? " is-uncertain" : "") + '">' + esc(a.classification_status) + "</span> " + esc(counts) + "</li>";
    }).join("") + "</ul></div>";
    html += '<div class="cc-panel"><h3>Events whose time is unknown (' + u.events_with_unknown_time.length + ')</h3><ul class="cc-path-list">' + u.events_with_unknown_time.map(function (id) { return '<li><a href="#/path/' + enc("event:" + id.split(":")[1]) + '">' + esc(labelOf(id)) + "<small>temporal certainty: unknown</small></a></li>"; }).join("") + "</ul></div>";
    html += '<div class="cc-panel"><h3>Authored sources without a resolved passage (' + u.bearers_without_resolved_passage.length + ')</h3><p class="cc-note">The source names these entries, but no passage could be located without guessing.</p><ul class="cc-evidence-list">' + u.bearers_without_resolved_passage.map(function (id) { var b = bearerByNode[id]; return "<li>" + esc(b.label) + " — <code>" + esc(b.source.path) + "</code> › " + esc(b.source.locator || "") + "</li>"; }).join("") + "</ul></div>";
    html += '<div class="cc-panel"><h3>Passages using authored uncertainty language (' + u.uncertainty_language.length + ')</h3><p class="cc-note">Flagged by exact words the source itself uses. The flag reports language; it does not decide what is uncertain.</p>' + u.uncertainty_language.map(function (f) { return passageCard(byAnchor[f.passage], {}); }).join("") + "</div>";
    view.innerHTML = html;
    setStatus("Uncertain and disputed register.");
  }

  /* ---------- collection ---------- */
  function collection() { return load(COLLECTION_KEY, []); }
  function inCollection(type, id) { return collection().some(function (i) { return i.type === type && i.id === id; }); }
  function toggleCollect(type, id) {
    var items = collection(), i = items.findIndex(function (x) { return x.type === type && x.id === id; });
    if (i >= 0) items.splice(i, 1);
    else {
      var item = { type: type, id: id, note: "" };
      if (type === "passage") item.fingerprint = byAnchor[id].fingerprint;
      items.push(item);
    }
    store(COLLECTION_KEY, items); updateCount();
  }
  function updateCount() { document.getElementById("ccCollectionCount").textContent = String(collection().length); }

  function itemRecord(item) {
    if (item.type === "passage") {
      var p = byAnchor[item.id];
      if (!p) return { type: "passage", anchor: item.id, status: "missing-from-current-corpus", note: item.note || "" };
      var c = citation(p);
      return { type: "passage", anchor: p.anchor, status: item.fingerprint && item.fingerprint !== p.fingerprint ? "drifted" : "verified", text: p.text, note: item.note || "", record: c.record, stable_id: p.stable_id, source_path: c.source_path, locator: c.heading, ordinal: p.ordinal, fingerprint: p.fingerprint, links: { concordance: c.concordance_url, entity: c.entity_url, text_fragment: c.text_fragment_url, compendium_anchor: c.legacy_url } };
    }
    if (item.type === "headword") {
      var h = headwords[item.id];
      return h ? { type: "headword", id: h.headword_id, label: h.label, kinds: h.kinds, classification_status: h.classification_status, occurrences: h.occurrence_count, note: item.note || "", links: { concordance: absolute("concordance/#/headword/" + enc(h.headword_id)) }, sources: h.bearers.map(function (b) { var x = bearerByNode[b]; return { label: x.label, kind: x.kind, source_path: x.source.path, locator: x.source.locator, url: x.url }; }) } : { type: "headword", id: item.id, status: "missing-from-current-corpus", note: item.note || "" };
    }
    var path = paths[item.id];
    return path ? { type: "path", id: path.path_id, title: path.title, note: item.note || "", links: { concordance: absolute("concordance/#/path/" + enc(path.path_id)) }, passages: path.segments.reduce(function (n, s) { return n + s.anchors.length; }, 0) } : { type: "path", id: item.id, status: "missing-from-current-corpus", note: item.note || "" };
  }

  function exportJSON() {
    return JSON.stringify({ schema: COLLECTION_SCHEMA, authority_note: "Browser-local reader collection. Non-canonical; every item cites its authored source. Fingerprints let a later reader detect source drift.", corpus_sha256: data.corpus_sha256, exported_at: new Date().toISOString(), items: collection().map(itemRecord) }, null, 2);
  }
  function exportMarkdown() {
    var lines = ["# Starsilk reading collection", "", "_Reader collection exported from the Living Concordance. Non-canonical: every quotation below links to its authored source._", "", "Corpus: `sha256:" + data.corpus_sha256 + "`", ""];
    collection().map(itemRecord).forEach(function (r, i) {
      if (r.type === "passage" && r.text) {
        lines.push("## " + (i + 1) + ". " + r.record + " — " + r.locator + " ¶" + r.ordinal, "", "> " + r.text, "");
        if (r.note) lines.push("Note: " + r.note, "");
        lines.push("- Concordance: " + r.links.concordance, "- Source page: " + r.links.entity, "- Highlight in source: " + r.links.text_fragment, "- Compendium anchor: " + r.links.compendium_anchor, "- Source file: `" + r.source_path + "` · fingerprint `sha256:" + r.fingerprint + "`" + (r.status === "drifted" ? " · **drifted since collected**" : ""), "");
      } else if (r.type === "headword" && r.label) {
        lines.push("## " + (i + 1) + ". Headword: " + r.label, "", "- Kinds: " + r.kinds.join(", ") + " (" + r.classification_status + ")", "- Occurrences: " + r.occurrences, "- Concordance: " + r.links.concordance);
        r.sources.forEach(function (s) { lines.push("- Source: " + s.label + " — `" + s.source_path + "`" + (s.locator ? " › " + s.locator : "") + " — " + s.url); });
        if (r.note) lines.push("", "Note: " + r.note);
        lines.push("");
      } else if (r.type === "path" && r.title) {
        lines.push("## " + (i + 1) + ". Reading path: " + r.title, "", "- " + r.passages + " passages", "- Concordance: " + r.links.concordance, "");
        if (r.note) lines.push("Note: " + r.note, "");
      } else lines.push("## " + (i + 1) + ". Missing item `" + (r.anchor || r.id) + "`", "", "This item is not present in the current corpus.", "");
    });
    return lines.join("\n");
  }
  function download(name, type, text) {
    var blob = new Blob([text], { type: type }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function viewCollection() {
    var items = collection(), records = items.map(itemRecord);
    var html = '<div class="cc-panel"><div class="cc-kicker">Reading collection · stored only in this browser</div><h2 tabindex="-1">Collection</h2><p class="cc-note">Collect passages, headwords and paths; add notes; export as Markdown or JSON with source links and fingerprints. Collections are personal research artifacts and never canon.</p>';
    html += '<div class="cc-actions"><button type="button" id="ccExportMd"' + (items.length ? "" : " disabled") + '>Export Markdown</button><button type="button" id="ccExportJson"' + (items.length ? "" : " disabled") + '>Export JSON</button><label class="cc-btn" for="ccImport">Import JSON</label><input id="ccImport" type="file" accept="application/json,.json" hidden><button type="button" id="ccClear"' + (items.length ? "" : " disabled") + ">Clear collection</button></div>";
    html += '<p id="ccImportStatus" class="cc-note" role="status"></p></div>';
    if (!items.length) html += '<p class="cc-empty">Nothing collected yet. Use “Add to collection” on any passage, headword or reading path.</p>';
    records.forEach(function (r, i) {
      html += '<div class="cc-panel cc-collection-item"><div>';
      if (r.type === "passage" && r.text) html += passageCard(byAnchor[r.anchor], { cite: true, noActions: true }) + (r.status === "drifted" ? '<p class="cc-caveat is-uncertain">This passage changed since it was collected (fingerprint mismatch).</p>' : "");
      else if (r.type === "headword" && r.label) html += '<h3>Headword</h3><p><a href="#/headword/' + enc(r.id) + '">' + esc(r.label) + "</a> — " + esc(r.kinds.join(", ")) + "</p>";
      else if (r.type === "path" && r.title) html += '<h3>Reading path</h3><p><a href="#/path/' + enc(r.id) + '">' + esc(r.title) + "</a> — " + plural(r.passages, "passage") + "</p>";
      else html += '<p class="cc-caveat is-uncertain">Item <code>' + esc(r.anchor || r.id) + "</code> is not present in the current corpus.</p>";
      html += '<label class="cc-kicker" for="ccNote' + i + '">Note</label><textarea id="ccNote' + i + '" data-note-index="' + i + '">' + esc(r.note || "") + "</textarea></div>";
      html += '<button type="button" class="is-small" data-remove-index="' + i + '">Remove</button></div>';
    });
    view.innerHTML = html;
    function bind(id, fn) { var el = document.getElementById(id); if (el) el.addEventListener("click", fn); }
    bind("ccExportMd", function () { download("starsilk-reading-collection.md", "text/markdown", exportMarkdown()); setStatus("Markdown exported."); });
    bind("ccExportJson", function () { download("starsilk-reading-collection.json", "application/json", exportJSON()); setStatus("JSON exported."); });
    bind("ccClear", function () { if (window.confirm("Remove every item from this browser's collection?")) { store(COLLECTION_KEY, []); updateCount(); viewCollection(); } });
    document.getElementById("ccImport").addEventListener("change", function (ev) {
      var file = ev.target.files && ev.target.files[0]; if (!file) return;
      file.text().then(function (text) { var msg = importCollection(text); viewCollection(); setStatus(msg); document.getElementById("ccImportStatus").textContent = msg; });
    });
    view.querySelectorAll("[data-note-index]").forEach(function (ta) {
      ta.addEventListener("change", function () { var list = collection(), k = +ta.getAttribute("data-note-index"); if (list[k]) { list[k].note = ta.value; store(COLLECTION_KEY, list); setStatus("Note saved in this browser."); } });
    });
    view.querySelectorAll("[data-remove-index]").forEach(function (b) {
      b.addEventListener("click", function () { var list = collection(); list.splice(+b.getAttribute("data-remove-index"), 1); store(COLLECTION_KEY, list); updateCount(); viewCollection(); });
    });
    setStatus(plural(items.length, "item") + " in collection.");
  }

  function importCollection(text) {
    var msg;
    try {
      var doc = JSON.parse(text);
      if (doc.schema !== COLLECTION_SCHEMA || !Array.isArray(doc.items)) throw new Error("not a Starsilk concordance collection");
      var items = collection(), added = 0, drifted = 0, missing = 0;
      doc.items.forEach(function (r) {
        var type = r.type, id = type === "passage" ? r.anchor : r.id;
        if (["passage", "headword", "path"].indexOf(type) < 0 || typeof id !== "string") return;
        if (items.some(function (x) { return x.type === type && x.id === id; })) return;
        if (type === "passage") { if (!byAnchor[id]) missing++; else if (r.fingerprint && r.fingerprint !== byAnchor[id].fingerprint) drifted++; }
        items.push({ type: type, id: id, note: typeof r.note === "string" ? r.note : "", fingerprint: type === "passage" ? r.fingerprint : undefined });
        added++;
      });
      store(COLLECTION_KEY, items); updateCount();
      msg = "Imported " + plural(added, "item") + (missing ? "; " + missing + " not in the current corpus" : "") + (drifted ? "; " + drifted + " drifted from source" : "") + ".";
    } catch (err) { msg = "Import failed: " + err.message + "."; }
    return msg;
  }

  function notFound(what) {
    view.innerHTML = '<div class="cc-panel"><h2 tabindex="-1">Not in the concordance</h2><p class="cc-empty">No ' + esc(what) + ". The concordance only lists what the authored sources contain.</p><p><a href=\"#/search\">Search</a> · <a href=\"#/headwords\">Headwords</a></p></div>";
    setStatus("Not found: " + what);
  }

  /* ---------- routing ---------- */
  function go(hash) { if (location.hash === hash) route(true); else location.hash = hash; }
  function route(force) {
    var hash = location.hash || "#/search", parts = hash.replace(/^#\/?/, "").split("/"), name = parts[0] || "search";
    var arg = parts.slice(1).join("/"), tab = name;
    if (!force && hash === lastRouteKey) return;
    lastRouteKey = hash;
    staticIndex.hidden = true;
    var result = null;
    try {
      if (name === "search") result = viewSearch(decodeURIComponent(arg || ""));
      else if (name === "quote") { var tol = arg.charAt(0) === "~"; result = viewQuote(decodeURIComponent(tol ? arg.slice(1) : arg), tol); }
      else if (name === "headwords") viewHeadwords();
      else if (name === "headword") { viewHeadword(decodeURIComponent(arg)); tab = "headwords"; }
      else if (name === "passage") { viewPassage(decodeURIComponent(arg)); tab = "search"; }
      else if (name === "paths") viewPaths();
      else if (name === "path") { var bits = arg.split("/"); viewPath(decodeURIComponent(bits[0]), bits.length > 1 && bits[1] !== "" ? +bits[1] : null); tab = "paths"; }
      else if (name === "explore") { viewExplore(decodeURIComponent(arg)); tab = "atlas"; }
      else if (name === "atlas") viewAtlas();
      else if (name === "compare") { viewCompare(arg); tab = "search"; }
      else if (name === "uncertain") viewUncertain();
      else if (name === "collection") viewCollection();
      else { notFound("view " + name); }
    } catch (err) {
      view.innerHTML = '<div class="cc-panel"><h2 tabindex="-1">View failed</h2><p class="cc-empty">' + esc(err.message) + "</p></div>";
    }
    document.querySelectorAll(".cc-tabs a[data-tab]").forEach(function (a) { if (a.getAttribute("data-tab") === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    var focusTarget = result && result.focusInput ? result.focusInput : view.querySelector("h2[tabindex]");
    if (focusTarget) { try { focusTarget.focus({ preventScroll: !!(result && result.focusInput) }); } catch (_) { focusTarget.focus(); } }
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target.closest ? ev.target.closest("[data-collect],[data-compare]") : null;
    if (!t) return;
    if (t.hasAttribute("data-collect")) { toggleCollect(t.getAttribute("data-collect"), t.getAttribute("data-id")); t.textContent = inCollection(t.getAttribute("data-collect"), t.getAttribute("data-id")) ? "In collection" : "Add to collection"; setStatus("Collection updated (" + collection().length + ")."); }
    else { toggleCompare(t.getAttribute("data-compare")); t.textContent = compareList().indexOf(t.getAttribute("data-compare")) >= 0 ? "Selected to compare" : "Compare"; }
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
      var link = document.getElementById(ev.key === "ArrowRight" ? "ccNextStep" : "ccPrevStep");
      if (link) { ev.preventDefault(); location.hash = link.getAttribute("href"); }
    }
  });
  document.getElementById("ccCompareClear").addEventListener("click", function () { store(COMPARE_KEY, []); updateTray(); if (/^#\/compare/.test(location.hash)) route(true); });

  function boot() {
    setStatus("Loading concordance…");
    Promise.all([fetch("concordance.json"), fetch("passages.json")]).then(function (responses) {
      if (!responses.every(function (r) { return r.ok; })) throw new Error("data files unavailable");
      return Promise.all(responses.map(function (r) { return r.json(); }));
    }).then(function (docsLoaded) {
      data = docsLoaded[0]; passages = docsLoaded[1].passages;
      if (docsLoaded[1].corpus_sha256 !== data.corpus_sha256) throw new Error("passage and index files come from different builds");
      buildIndexes();
      data.uncertain.uncertainty_language.forEach(function (f) { uncertaintyTerms[f.passage] = f.terms; });
      document.body.setAttribute("data-concordance-ready", "true");
      updateCount(); updateTray();
      window.addEventListener("hashchange", function () { route(false); });
      route(true);
    }).catch(function (err) {
      staticIndex.hidden = false;
      view.innerHTML = '<div class="cc-panel"><h2 tabindex="-1">Interactive concordance unavailable</h2><p class="cc-empty">' + esc(err.message) + '. The static headword index below still works.</p><button type="button" id="ccRetry">Retry</button></div>';
      document.getElementById("ccRetry").addEventListener("click", boot);
      setStatus("Concordance data could not be loaded.");
    });
  }
  boot();
})();
