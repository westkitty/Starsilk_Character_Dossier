"""Living Concordance: source-anchor integrity, index reproducibility, generated
output consistency, evidence-class discipline, navigation and search."""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest
from playwright.sync_api import Page, expect

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
OUT = DOCS / "concordance"
sys.path.insert(0, str(ROOT / "build"))
import concordance_publication as cp  # noqa: E402

SITE = "https://westkitty.github.io/Starsilk_Character_Dossier/"


def load(rel):
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def model():
    return load("docs/concordance/concordance.json")


@pytest.fixture(scope="module")
def passages():
    return load("docs/concordance/passages.json")


@pytest.fixture(scope="module")
def corpus():
    return cp.Corpus()


# ---------- reproducibility and generated-output consistency ----------

def test_generator_check_passes_and_output_set_is_exact():
    proc = subprocess.run([sys.executable, "build/concordance_publication.py", "--check"], cwd=ROOT, text=True, capture_output=True)
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert {p.name for p in OUT.iterdir()} == {"index.html", "concordance.css", "concordance.js", "concordance.json", "passages.json", "concordance.md", "schema.json", "AUTHORITY.md"}


def test_index_is_byte_reproducible_across_runs():
    first = cp.render_outputs()
    second = cp.render_outputs()
    assert first == second
    for name, content in first.items():
        assert (OUT / name).read_text(encoding="utf-8") == content


def test_declared_input_digests_match_current_sources(model, passages):
    for item in model["inputs"]:
        assert hashlib.sha256((ROOT / item["path"]).read_bytes()).hexdigest() == item["sha256"], item["path"]
    assert passages["corpus_sha256"] == model["corpus_sha256"]
    files = []
    for doc in model["documents"]:
        files.extend(doc["source_paths"])
    expected = hashlib.sha256("\n".join(f"{p} {hashlib.sha256((ROOT / p).read_bytes()).hexdigest()}" for p in sorted(files)).encode()).hexdigest()
    assert model["corpus_sha256"] == expected


def test_counts_are_derived_not_frozen(model, passages):
    c = model["counts"]
    assert c["documents"] == len(model["documents"]) == len(load("src/content/sections.json")["sections"])
    assert c["passages"] == passages["passage_count"] == len(passages["passages"])
    assert c["headwords"] == len(model["headwords"])
    assert c["edges"] == len(model["edges"])
    assert c["occurrences"] == sum(len(h["occurrences"]) for h in model["headwords"])
    assert c["paths"] == len(model["paths"])


def test_markdown_and_static_index_agree_with_json(model):
    md = (OUT / "concordance.md").read_text(encoding="utf-8")
    html = (OUT / "index.html").read_text(encoding="utf-8")
    for h in model["headwords"]:
        assert f"| {h['label']} |" in md
        assert f'href="#/headword/{h["headword_id"]}"' in html
    assert (OUT / "schema.json").read_text(encoding="utf-8") == (ROOT / "src/schema/concordance-index.schema.json").read_text(encoding="utf-8")
    assert (OUT / "AUTHORITY.md").read_text(encoding="utf-8") == (ROOT / "src/concordance/AUTHORITY.md").read_text(encoding="utf-8")


def test_minimal_schema_contract(model):
    schema = load("src/schema/concordance-index.schema.json")
    for key in schema["required"]:
        assert key in model
    assert model["schema"] == schema["properties"]["schema"]["const"]
    assert model["occurrence_fields"] == schema["properties"]["occurrence_fields"]["const"]
    allowed_classes = set(schema["properties"]["edges"]["items"]["properties"]["evidence_class"]["enum"])
    assert {e["evidence_class"] for e in model["edges"]} <= allowed_classes


# ---------- source-anchor integrity ----------

def test_every_passage_reprojects_from_its_source_with_matching_fingerprint(passages, corpus):
    live = {p["anchor"]: p for p in corpus.passages}
    published = passages["passages"]
    assert [p["anchor"] for p in published] == [p["anchor"] for p in corpus.passages]
    for p in published:
        assert hashlib.sha256(p["text"].encode("utf-8")).hexdigest() == p["fingerprint"]
        assert p["anchor"].startswith(f"{p['stable_id']}--{p['fingerprint'][:10]}")
        assert live[p["anchor"]]["text"] == p["text"]


def test_passage_text_is_present_in_authored_source(passages):
    from bs4 import BeautifulSoup

    flat = {}
    for p in passages["passages"]:
        if p["stable_id"] not in flat:
            raw = ""
            for name in (f"{p['stable_id']}.title.html", f"{p['stable_id']}.body.html"):
                path = ROOT / "src/content/sections" / name
                if path.exists():
                    raw += " " + BeautifulSoup(path.read_text(encoding="utf-8"), "html.parser").get_text(" ")
            flat[p["stable_id"]] = re.sub(r"\s+", "", raw)
        # Whitespace-insensitive containment: a passage never contains text its source lacks.
        assert re.sub(r"\s+", "", p["text"]) in flat[p["stable_id"]], p["anchor"]


def test_anchors_are_unique_and_ordinals_follow_source_order(passages):
    anchors = [p["anchor"] for p in passages["passages"]]
    assert len(anchors) == len(set(anchors))
    by = {}
    for p in passages["passages"]:
        by.setdefault(p["stable_id"], []).append(p["ordinal"])
    for ordinals in by.values():
        assert ordinals == list(range(1, len(ordinals) + 1))


def test_anchor_survives_unrelated_edit_and_changes_with_text():
    base = cp.extract_passages("x", [("body", "<p>Alpha line.</p><p>Beta line.</p>")])
    edited = cp.extract_passages("x", [("body", "<p>New opening.</p><p>Alpha line.</p><p>Beta line.</p>")])
    assert {p["anchor"] for p in base} <= {p["anchor"] for p in edited}
    changed = cp.extract_passages("x", [("body", "<p>Alpha line!</p>")])
    assert changed[0]["anchor"] != base[0]["anchor"]


def test_inline_elements_do_not_fuse_words():
    out = cp.extract_passages("x", [("body", '<div class="lore-meta"><span>C025</span><span>Drakken</span></div><p>Codec<span>’s</span> grove and <a href="#y">Codec</a>’s law.</p>')])
    assert out[0]["text"] == "C025 Drakken"
    assert "<a" not in out[1]["text"] and "Codec’s law." in out[1]["text"]
    assert out[1]["xrefs"] == ["y"]


def test_occurrence_offsets_point_at_authored_forms(model, passages):
    by = {p["anchor"]: p for p in passages["passages"]}
    for h in model["headwords"]:
        for anchor, start, end, status in h["occurrences"]:
            assert by[anchor]["text"][start:end] in h["forms"]
            assert status in model["occurrence_statuses"]


def test_every_cited_passage_and_node_exists(model, passages):
    anchors = {p["anchor"] for p in passages["passages"]}
    nodes = {n["node_id"] for n in model["nodes"]}
    for e in model["edges"]:
        assert e["source"] in nodes and e["target"] in nodes
        assert set(e["passages"]) <= anchors
    for b in model["bearers"]:
        assert set(b["defining_passages"]) <= anchors
    for path in model["paths"]:
        assert path["focus"] in nodes
        for seg in path["segments"]:
            assert set(seg["anchors"]) <= anchors
    for pair in model["co_occurrence"]["pairs"].values():
        assert set(pair) <= anchors


# ---------- authority discipline ----------

def test_headwords_come_only_from_declared_authored_sources(model, corpus):
    sections = {s["id"]: s for s in load("src/content/sections.json")["sections"]}
    topology = {n["node_id"]: n for n in load("src/worldsvault/topology.json")["nodes"]}
    events = {e["event_id"]: e for e in load("src/chronology/events.json")["events"]}
    policy = load("src/concordance/index-policy.json")
    for b in model["bearers"]:
        prefix, _, rest = b["node_id"].partition(":")
        if prefix == "section":
            assert "character-page" in sections[rest]["classes"].split()
            assert b["label"] == corpus.labels[rest]
        elif prefix == "topology":
            assert b["label"] == topology[rest]["label"]
            assert b["kind"] == policy["headword_sources"]["worldsvault_topology"]["node_class_kinds"][topology[rest]["node_class"]]
        elif prefix == "event":
            assert b["label"] == events[rest]["label"]
        else:
            assert prefix == "entry"
            spec = next(s for s in policy["headword_sources"]["list_entries"] if s["stable_id"] == b["stable_id"])
            defining = corpus.by_anchor[b["defining_passages"][0]]
            assert defining["heading"][-1] == spec["heading"] and defining["lead"] == b["label"]


def test_relationships_are_only_authored_or_observed(model):
    deep = load("src/records/deep-systems.json")
    observed = load("docs/relationships/relationships.json")["relationships"]
    topo = load("src/worldsvault/topology.json")["edges"]
    by = {}
    for e in model["edges"]:
        by.setdefault(e["evidence_class"], []).append(e)
    assert len(by.get("authored-semantic", [])) == len(deep["semantic_edges"])
    assert len(by.get("authored-causal", [])) == len(deep["causal_edges"])
    assert len(by.get("authored-topology", [])) == len(topo)
    assert {(e["source"], e["target"]) for e in by["observed-xref"]} == {(f"section:{r['source']}", f"section:{r['target']}") for r in observed}
    assert all(e["kind"] == "mentions" for e in by["observed-xref"])
    semantic_kinds = {(f"section:{e['source']}", f"section:{e['target']}"): e["kind"] for e in deep["semantic_edges"]}
    for e in by["authored-semantic"]:
        assert semantic_kinds[(e["source"], e["target"])] == e["kind"]


def test_co_occurrence_is_never_a_relationship(model):
    assert model["co_occurrence"]["is_relationship"] is False
    assert "co-occurrence" not in model["evidence_classes"]
    assert all(e["evidence_class"] != "co-occurrence" for e in model["edges"])
    js = (OUT / "concordance.js").read_text(encoding="utf-8")
    assert 'hiddenClasses = { "co-occurrence": true }' in js


def test_contradictions_are_reported_not_resolved(model):
    deep = load("src/records/deep-systems.json")["contradiction_records"]
    reported = {c["contradiction_id"]: c for c in model["uncertain"]["contradictions"]}
    assert set(reported) == {c["contradiction_id"] for c in deep}
    for record in deep:
        mirror = reported[record["contradiction_id"]]
        assert mirror["resolution"] == record.get("resolution")
        assert [c["claim"] for c in mirror["claims"]] == [c["claim"] for c in record["claims"]]


def test_shared_labels_stay_separate_and_unresolved(model):
    by = {h["label"]: h for h in model["headwords"]}
    mother = by["Mother"]
    assert mother["classification_status"] == "divergent-classification"
    assert set(mother["bearers"]) == {"section:mother", "topology:mother"}
    assert mother["occurrences"] and all(o[3] != "exact" for o in mother["occurrences"])
    for h in model["headwords"]:
        if len(set(h["kinds"])) > 1:
            assert h["classification_status"] == "divergent-classification"


def test_no_inferred_aliases(model):
    by = {h["label"]: h for h in model["headwords"]}
    # The heading and authored nav label are the only forms; "Tiger" is not inferred.
    assert by["Shard-God Tiger"]["forms"] == ["Shard-God Tiger", "Shard-God"]
    assert all("Tiger" != f for h in model["headwords"] for f in h["forms"])


def test_source_files_untouched_by_generation():
    before = {p: p.read_bytes() for p in (ROOT / "src/content/sections").glob("*.html")}
    cp.render_outputs()
    assert all(p.read_bytes() == data for p, data in before.items())


def test_public_boundary_and_offline_budget():
    proc = subprocess.run([sys.executable, "tools/check_public_boundary.py", "docs/concordance"], cwd=ROOT, text=True, capture_output=True)
    assert proc.returncode == 0, proc.stdout + proc.stderr
    config = load("src/offline/config.json")
    assert not any(item.startswith("concordance/") for item in config["precache"])
    assert sum((DOCS / item).stat().st_size for item in config["precache"]) < 2_000_000
    js = (OUT / "concordance.js").read_text(encoding="utf-8")
    assert "https://" not in js.replace("http://www.w3.org/2000/svg", "")


def test_integrated_into_pipeline_and_entry_points():
    build = (ROOT / "tools/build.sh").read_text(encoding="utf-8")
    assert "build/concordance_publication.py --check" in build and "docs/concordance" in build
    root = (DOCS / "index.html").read_text(encoding="utf-8")
    assert 'href="concordance/"' in root
    assert "concordance/" in (DOCS / "global-tools.js").read_text(encoding="utf-8")
    assert SITE + "concordance/" in (DOCS / "llms.txt").read_text(encoding="utf-8")


# ---------- browser: navigation, search, quotation, explorer, collection ----------

def open_cc(page: Page, server: str, route: str = ""):
    page.goto(f"{server}/concordance/{route}")
    page.wait_for_selector("body[data-concordance-ready='true']")


def test_static_index_works_without_javascript(browser, local_server):
    context = browser.new_context(java_script_enabled=False)
    page = context.new_page()
    page.goto(f"{local_server}/concordance/")
    expect(page.locator("#ccStaticIndex")).to_be_visible()
    listed = set(page.locator("#ccStaticIndex li[data-headword]").evaluate_all("els => els.map(e => e.dataset.headword)"))
    assert listed == {h["headword_id"] for h in load("docs/concordance/concordance.json")["headwords"]}
    context.close()


def test_search_and_term_concordance(page: Page, local_server):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    open_cc(page, local_server)
    page.fill("#ccSearchInput", "Meridian Station")
    page.press("#ccSearchInput", "Enter")
    expect(page).to_have_url(re.compile(r"#/search/Meridian%20Station$"))
    expect(page.locator("#view a[href='#/headword/meridian-station']")).to_be_visible()
    assert page.locator(".cc-kwic tr").count() > 0
    page.click("#view a[href='#/headword/meridian-station']")
    expect(page.locator("#view h2")).to_have_text("Meridian Station")
    expect(page.locator(".cc-tabs a[data-tab='headwords']")).to_have_attribute("aria-current", "page")
    page.go_back()
    expect(page).to_have_url(re.compile(r"#/search/"))
    assert not errors


def test_exact_quotation_verifies_and_rejects(page: Page, local_server, passages):
    sample = next(p for p in passages["passages"] if p["stable_id"] == "chronology" and len(p["text"]) > 80)
    quote = sample["text"][10:70]
    open_cc(page, local_server, "#/quote")
    page.fill("#ccQuoteInput", quote)
    page.click("#ccQuoteForm button[type=submit]")
    expect(page.locator("#ccStatus")).to_contain_text("Quotation verified")
    expect(page.locator(f"article[data-passage='{sample['anchor']}'] mark.is-quote")).to_have_text(quote)
    expect(page.locator(f"article[data-passage='{sample['anchor']}'] .cc-cite")).to_contain_text(sample["fingerprint"])
    page.fill("#ccQuoteInput", quote + " and an invented clause")
    page.click("#ccQuoteForm button[type=submit]")
    expect(page.locator("#ccStatus")).to_contain_text("not found")


def test_passage_view_context_and_source_links(page: Page, local_server, passages):
    p = next(x for x in passages["passages"] if x["stable_id"] == "codec" and x["ordinal"] == 5)
    open_cc(page, local_server, f"#/passage/{p['anchor']}")
    focus = page.locator("article.is-focus")
    expect(focus.locator(".cc-passage-text")).to_have_text(p["text"])
    expect(focus.locator("a[href='../entities/codec/']").first).to_be_visible()
    assert "#:~:text=" in focus.locator("a", has_text="text fragment").get_attribute("href")
    page.click("text=Next passage →")
    expect(page.locator("article.is-focus .cc-passage-meta")).to_contain_text("¶6")


def test_reading_paths_step_with_keyboard(page: Page, local_server):
    open_cc(page, local_server, "#/path/character%3Acodec/0")
    expect(page.locator(".cc-stepper output")).to_contain_text("1 /")
    page.locator("#view h2").focus()
    page.keyboard.press("ArrowRight")
    expect(page.locator(".cc-stepper output")).to_contain_text("2 /")
    open_cc(page, local_server, "#/path/event%3Afirst-dirt")
    expect(page.locator(".cc-segment").first).to_contain_text("The First Dirt")


def test_explorer_hides_co_occurrence_until_requested(page: Page, local_server):
    open_cc(page, local_server, "#/explore/section%3Acodec")
    stage = page.locator(".cc-stage svg")
    expect(stage).to_be_visible()
    assert stage.locator("path.edge[data-class='authored-semantic']").count() == 4
    assert stage.locator("path.edge[data-class='co-occurrence']").count() == 0
    expect(page.locator(".cc-evidence")).to_contain_text("mention only")
    page.check("[data-class-toggle='co-occurrence']")
    assert page.locator(".cc-stage path.edge[data-class='co-occurrence']").count() > 0
    expect(page.locator(".cc-evidence")).to_contain_text("never a relationship")
    page.locator(".cc-stage g.node[data-node='section:dao']").first.press("Enter")
    expect(page.locator("#view h2")).to_have_text("Dao")


def test_atlas_and_uncertain_register(page: Page, local_server, model):
    open_cc(page, local_server, "#/atlas")
    authored = [e for e in model["edges"] if e["evidence_class"].startswith("authored-")]
    assert page.locator(".cc-stage path.edge").count() == len(authored)
    open_cc(page, local_server, "#/uncertain")
    expect(page.locator("#view")).to_contain_text("unresolved")
    expect(page.locator("#view a[href='#/headword/mother']").first).to_be_visible()


def test_compare_and_exportable_collection(page: Page, local_server, passages):
    a, b = [p for p in passages["passages"] if p["stable_id"] == "codec"][3:5]
    open_cc(page, local_server, f"#/passage/{a['anchor']}")
    page.locator(f"article.is-focus button[data-compare]").click()
    page.locator(f"article.is-focus button[data-collect]").click()
    page.goto(f"{local_server}/concordance/#/passage/{b['anchor']}")
    page.locator("article.is-focus button[data-compare]").click()
    expect(page.locator("#ccCompareTray")).to_be_visible()
    page.click("#ccCompareOpen")
    expect(page.locator(".cc-compare-col")).to_have_count(2)
    expect(page.locator("#view")).to_contain_text("Juxtaposition does not establish")
    page.click(".cc-tabs a[data-tab='collection']")
    expect(page.locator("#ccCollectionCount")).to_have_text("1")
    with page.expect_download() as dl:
        page.click("#ccExportJson")
    exported = json.loads(Path(dl.value.path()).read_text(encoding="utf-8"))
    assert exported["schema"] == "starsilk-concordance-collection/1"
    item = exported["items"][0]
    assert item["anchor"] == a["anchor"] and item["fingerprint"] == a["fingerprint"] and item["status"] == "verified"
    assert item["links"]["entity"] == SITE + "entities/codec/"
    with page.expect_download() as dl:
        page.click("#ccExportMd")
    md = Path(dl.value.path()).read_text(encoding="utf-8")
    assert "> " + a["text"] in md and SITE + "concordance/#/passage/" in md
    # Import detects drift from the current corpus.
    item["fingerprint"] = "0" * 64
    page.evaluate("localStorage.removeItem('starsilk-concordance-collection/1')")
    page.reload(); page.wait_for_selector("body[data-concordance-ready='true']")
    page.set_input_files("#ccImport", files=[{"name": "c.json", "mimeType": "application/json", "buffer": json.dumps(exported).encode()}])
    expect(page.locator("#ccStatus")).to_contain_text("1 drifted from source")


def test_mobile_layout_has_no_horizontal_overflow(page: Page, local_server):
    page.set_viewport_size({"width": 375, "height": 800})
    for route in ("#/headword/mother", "#/explore/section%3Acodec", "#/uncertain"):
        open_cc(page, local_server, route)
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), route
