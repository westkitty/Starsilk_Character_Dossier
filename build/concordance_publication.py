#!/usr/bin/env python3
"""Generate the Living Concordance: a passage-anchored literary research surface.

Every output under docs/concordance/ is a deterministic derivative of
existing authority:

  src/content/sections.json + src/content/sections/*.html   (prose, identity)
  src/content/nav.json                                     (authored nav labels)
  src/chronology/events.json                                (event labels/order)
  src/worldsvault/topology.json                             (topology nodes/edges)
  src/records/deep-systems.json                             (authored semantic,
                                                             causal, tension records)
  docs/index.html via machine_publication.build_relationships (observed xrefs)
  src/concordance/index-policy.json                         (index configuration)

The concordance never invents lore, aliases, identities, or relationships. It
publishes passage locators (stable ID + content fingerprint), lexical
occurrences of authored labels, and the relationship evidence that is already
authored elsewhere. Co-occurrence is published as reading evidence only and is
never a relationship. Contradictions and ambiguous references are surfaced and
left unresolved.

Usage: python3 build/concordance_publication.py [--check]
"""
from __future__ import annotations

import argparse
import hashlib
import html as html_lib
import json
import re
import shutil
import sys
from collections import defaultdict
from pathlib import Path

import jinja2
from bs4 import BeautifulSoup, NavigableString, Tag

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"
OUT_DIR = DOCS_DIR / "concordance"
TEMPLATES_DIR = ROOT / "src" / "templates"
CONTENT_DIR = ROOT / "src" / "content"
SECTIONS_DIR = CONTENT_DIR / "sections"
POLICY_FILE = ROOT / "src" / "concordance" / "index-policy.json"
AUTHORITY_FILE = ROOT / "src" / "concordance" / "AUTHORITY.md"
SCHEMA_FILE = ROOT / "src" / "schema" / "concordance-index.schema.json"
CHRONOLOGY_FILE = ROOT / "src" / "chronology" / "events.json"
TOPOLOGY_FILE = ROOT / "src" / "worldsvault" / "topology.json"
DEEP_FILE = ROOT / "src" / "records" / "deep-systems.json"
PROJECT_ID = "starsilk-character-dossier"

sys.path.insert(0, str(ROOT / "build"))
import machine_publication as machine  # noqa: E402
import relationship_publication  # noqa: E402

# Elements whose text forms one passage (outermost wins).
BLOCK_TAGS = {"p", "li", "blockquote", "dd", "dt", "figcaption", "td", "th", "pre"}
HEADING_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
CONTAINER_TAGS = {"div", "article", "section", "aside", "ul", "ol", "dl", "table", "thead", "tbody", "tr", "figure", "details", "summary", "header", "footer", "nav"}
SKIP_TAGS = {"script", "style", "template", "noscript", "svg", "video", "audio", "img", "source", "picture", "button", "input", "select", "textarea"}
# A space is inserted before these elements so adjacent block text never fuses.
SEPARATING_TAGS = BLOCK_TAGS | HEADING_TAGS | CONTAINER_TAGS | {"br", "hr"}

OCCURRENCE_FIELDS = ["passage", "start", "end", "status"]
OCCURRENCE_STATUSES = {
    "exact": "Exact authored form; the form belongs to one headword whose sources share one index kind.",
    "shared-form": "The exact form belongs to more than one headword; the concordance does not choose.",
    "leading-form": "The form is also the opening of a longer headword form that is absent here; not resolved.",
    "divergent-classification": "The headword's authored sources classify it differently; the bearer is not resolved.",
}
EVIDENCE_CLASSES = {
    "authored-semantic": "Explicit semantic edge authored in src/records/deep-systems.json.",
    "authored-causal": "Explicit causal edge authored in src/records/deep-systems.json, citing canon-ledger claims.",
    "authored-tension": "Explicit contradiction/tension record authored in src/records/deep-systems.json; unresolved unless the record says otherwise.",
    "authored-topology": "Explicit WorldsVault topology edge authored in src/worldsvault/topology.json.",
    "authored-temporal": "Explicit before/after relation authored in src/chronology/events.json.",
    "observed-xref": "A published cross-reference link; proves a mention only.",
}


def sha256_text(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def json_text(value: object) -> str:
    return json.dumps(value, indent=2, ensure_ascii=False, sort_keys=True) + "\n"


def compact_json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n"


def normalize(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def slug(value: str) -> str:
    value = html_lib.unescape(value).lower()
    value = value.replace("’", "").replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", value).strip("-")


def is_hidden(node: Tag) -> bool:
    return node.has_attr("hidden") or node.get("aria-hidden") == "true"


def text_of(node: Tag) -> str:
    parts: list[str] = []

    def walk(current: Tag) -> None:
        previous_tag: str | None = None
        for child in current.children:
            if isinstance(child, NavigableString):
                if type(child) is not NavigableString:  # comments, CDATA, doctype
                    continue
                parts.append(str(child))
                if str(child).strip():
                    previous_tag = None
                continue
            if not isinstance(child, Tag) or child.name in SKIP_TAGS or is_hidden(child):
                continue
            # Separate block elements, and adjacent inline elements with no authored
            # text between them (e.g. <span>C025</span><span>Drakken</span>).
            if child.name in SEPARATING_TAGS or previous_tag is not None:
                parts.append(" ")
            walk(child)
            if child.name in SEPARATING_TAGS:
                parts.append(" ")
            previous_tag = child.name

    walk(node)
    return normalize("".join(parts))


def lead_label(node: Tag) -> str | None:
    """Return the authored bold lead-in label (`<b>Label:</b> ...`) if the block opens with one."""
    for child in node.children:
        if isinstance(child, NavigableString):
            if str(child).strip():
                return None
            continue
        if isinstance(child, Tag) and child.name in {"b", "strong"}:
            label = normalize(child.get_text(""))
            label = label.rstrip(":").rstrip()
            return label or None
        return None
    return None


def has_block_descendant(node: Tag) -> bool:
    return node.find(BLOCK_TAGS | HEADING_TAGS | CONTAINER_TAGS) is not None


def extract_passages(stable_id: str, fragments: list[tuple[str, str]]) -> list[dict]:
    """Project one record's title/body HTML into ordered passages.

    A passage is the outermost block element (paragraph, list item, quote,
    definition, caption, table cell) or a leaf container holding only inline
    text. Headings are not passages; they form the passage's heading locator.
    """
    passages: list[dict] = []
    for part, fragment in fragments:
        soup = BeautifulSoup(fragment, "html.parser")
        headings: dict[int, str] = {}

        def visit(node: Tag) -> None:
            for child in node.children:
                if not isinstance(child, Tag) or child.name in SKIP_TAGS or is_hidden(child):
                    continue
                if child.name in HEADING_TAGS:
                    level = int(child.name[1])
                    for deeper in [key for key in headings if key >= level]:
                        del headings[deeper]
                    label = text_of(child)
                    if label:
                        headings[level] = label
                    continue
                if child.name in BLOCK_TAGS or (child.name in CONTAINER_TAGS and not has_block_descendant(child)):
                    text = text_of(child)
                    if text:
                        record = child.find_parent(attrs={"data-lore-record": True})
                        xrefs = sorted({
                            a["href"][1:]
                            for a in child.find_all("a", href=True)
                            if a["href"].startswith("#") and len(a["href"]) > 1
                        })
                        passages.append({
                            "part": part,
                            "heading": [headings[key] for key in sorted(headings)],
                            "lead": lead_label(child),
                            "lore_record": record.get("data-lore-record") if record else None,
                            "xrefs": xrefs,
                            "text": text,
                        })
                    continue
                visit(child)

        visit(soup)

    seen: dict[str, int] = defaultdict(int)
    result = []
    for ordinal, passage in enumerate(passages, start=1):
        fingerprint = sha256_text(passage["text"])
        base = f"{stable_id}--{fingerprint[:10]}"
        seen[base] += 1
        anchor = base if seen[base] == 1 else f"{base}-{seen[base]}"
        entry = {
            "anchor": anchor,
            "stable_id": stable_id,
            "ordinal": ordinal,
            "part": passage["part"],
            "heading": passage["heading"],
            "text": passage["text"],
            "fingerprint": fingerprint,
        }
        if passage["lead"]:
            entry["lead"] = passage["lead"]
        if passage["lore_record"]:
            entry["lore_record"] = passage["lore_record"]
        if passage["xrefs"]:
            entry["xrefs"] = passage["xrefs"]
        result.append(entry)
    return result


def nav_label(raw: str) -> str:
    return normalize(raw.split(" — ", 1)[1]) if " — " in raw else normalize(raw)


def section_heading(title_html: str | None, body_html: str, stable_id: str) -> str:
    soup = BeautifulSoup(title_html or body_html, "html.parser")
    heading = soup.find(["h2", "h1", "h3"])
    if heading:
        label = text_of(heading)
        if label:
            return label
    return stable_id


def forms_for(label: str) -> list[str]:
    forms = [label]
    if " / " in label:
        forms.extend(part.strip() for part in label.split(" / ") if part.strip())
    return forms


class Corpus:
    def __init__(self) -> None:
        self.policy = json.loads(POLICY_FILE.read_text(encoding="utf-8"))
        if self.policy.get("schema") != "starsilk-concordance-policy/1":
            raise RuntimeError("unsupported concordance policy schema")
        self.sections = json.loads((CONTENT_DIR / "sections.json").read_text(encoding="utf-8"))["sections"]
        self.nav = json.loads((CONTENT_DIR / "nav.json").read_text(encoding="utf-8"))
        self.chronology = json.loads(CHRONOLOGY_FILE.read_text(encoding="utf-8"))
        self.topology = json.loads(TOPOLOGY_FILE.read_text(encoding="utf-8"))
        self.deep = json.loads(DEEP_FILE.read_text(encoding="utf-8"))
        self.order = {record["id"]: index for index, record in enumerate(self.sections)}
        self.passages: list[dict] = []
        self.by_section: dict[str, list[dict]] = {}
        self.labels: dict[str, str] = {}
        self.section_files: list[Path] = []
        for record in self.sections:
            sid = record["id"]
            body_path = SECTIONS_DIR / f"{sid}.body.html"
            body = body_path.read_text(encoding="utf-8")
            fragments = []
            title = None
            if record.get("has_disclosure"):
                title_path = SECTIONS_DIR / f"{sid}.title.html"
                title = title_path.read_text(encoding="utf-8")
                fragments.append(("title", title))
                self.section_files.append(title_path)
            fragments.append(("body", body))
            self.section_files.append(body_path)
            items = extract_passages(sid, fragments)
            self.by_section[sid] = items
            self.passages.extend(items)
            self.labels[sid] = section_heading(title, body, sid)
        self.by_anchor = {item["anchor"]: item for item in self.passages}
        if len(self.by_anchor) != len(self.passages):
            raise RuntimeError("duplicate passage anchors")

    def under_heading(self, stable_id: str, heading: str) -> list[dict]:
        return [p for p in self.by_section.get(stable_id, []) if p["heading"] and p["heading"][-1] == heading]

    def locate(self, stable_id: str, locator: str) -> list[str]:
        """Resolve an authored locator to passage anchors without guessing."""
        range_match = re.fullmatch(r"(C)(\d{3})-C(\d{3})", locator or "")
        if range_match:
            wanted = {f"C{n:03d}" for n in range(int(range_match.group(2)), int(range_match.group(3)) + 1)}
            return [p["anchor"] for p in self.by_section.get(stable_id, []) if p.get("lore_record") in wanted]
        heading = (locator or "").split(" / ")[0].strip()
        return [p["anchor"] for p in self.under_heading(stable_id, heading)]


def heading_passages(corpus: Corpus, stable_id: str, heading: str | None, labels: list[str]) -> list[str]:
    """Passages under an authored heading that names one of the labels, or that contain a label."""
    candidates = corpus.under_heading(stable_id, heading or "")
    if heading and any(label == heading or label in heading.split(" / ") for label in labels):
        return [p["anchor"] for p in candidates]
    return [p["anchor"] for p in candidates if any(label in p["text"] for label in labels)]


def build_bearers(corpus: Corpus) -> list[dict]:
    policy = corpus.policy["headword_sources"]
    nav_labels = {link["id"]: nav_label(link["label"]) for group in corpus.nav["groups"] for link in group["links"]}
    bearers: list[dict] = []

    for record in corpus.sections:
        classes = set(record["classes"].split())
        if policy["character"]["section_class"] not in classes:
            continue
        sid = record["id"]
        label = corpus.labels[sid]
        forms = forms_for(label)
        alt = nav_labels.get(sid)
        if alt and alt not in forms:
            forms.append(alt)
        group = next((g["label"] for g in corpus.nav["groups"] for link in g["links"] if link["id"] == sid), None)
        bearers.append({
            "node_id": f"section:{sid}",
            "kind": "character",
            "source_class": "section:character-page",
            "detail": ("Drakken folio" if "drakken-page" in classes else "Peripheral folio" if "peripheral-page" in classes else "Character folio"),
            "nav_group": group,
            "label": label,
            "forms": forms,
            "stable_id": sid,
            "source": {"path": f"src/content/sections/{sid}.body.html", "stable_id": sid, "locator": "record heading"},
            "defining_passages": [p["anchor"] for p in corpus.by_section[sid][:1]],
            "url": machine.entity_permalink(sid),
        })

    for spec in policy["list_entries"]:
        sid, heading = spec["stable_id"], spec["heading"]
        entries = [p for p in corpus.under_heading(sid, heading) if p.get("lead")]
        if not entries:
            raise RuntimeError(f"concordance policy heading not found or empty: {sid} / {heading}")
        for passage in entries:
            label = passage["lead"]
            bearers.append({
                "node_id": f"entry:{sid}:{slug(label)}",
                "kind": spec["kind"],
                "source_class": f"list:{heading}",
                "detail": f"{heading} entry",
                "nav_group": None,
                "label": label,
                "forms": forms_for(label),
                "stable_id": sid,
                "source": {"path": f"src/content/sections/{sid}.body.html", "stable_id": sid, "locator": heading},
                "defining_passages": [passage["anchor"]],
                "url": machine.entity_permalink(sid),
            })

    kinds = policy["worldsvault_topology"]["node_class_kinds"]
    for node in corpus.topology["nodes"]:
        node_class = node["node_class"]
        if node_class not in kinds:
            raise RuntimeError(f"topology node_class has no declared concordance kind: {node_class}")
        source = node["source"]
        bearers.append({
            "node_id": f"topology:{node['node_id']}",
            "kind": kinds[node_class],
            "source_class": f"topology:{node_class}",
            "detail": f"WorldsVault topology · {node_class}",
            "nav_group": None,
            "label": node["label"],
            "forms": forms_for(node["label"]),
            "stable_id": source["stable_id"],
            "source": {"path": source["path"], "stable_id": source["stable_id"], "locator": source.get("heading")},
            "defining_passages": heading_passages(corpus, source["stable_id"], source.get("heading"), [node["label"]]),
            "url": machine.canonical(f"worldsvault/#node-{node['node_id']}"),
        })

    chronology_sid = corpus.chronology["source_record"]["stable_id"]
    for event in corpus.chronology["events"]:
        # The authored entry is the list item whose bold lead-in is the label,
        # or carries it as one " — "-separated segment (e.g. "Year 0 — First Contact").
        defining = [
            p["anchor"] for p in corpus.by_section[chronology_sid]
            if p.get("lead") and (p["lead"] == event["label"] or event["label"] in p["lead"].split(" — "))
        ]
        bearers.append({
            "node_id": f"event:{event['event_id']}",
            "kind": "event",
            "source_class": "chronology-event",
            "detail": event["source_heading"],
            "nav_group": None,
            "label": event["label"],
            "forms": forms_for(event["label"]),
            "stable_id": chronology_sid,
            "source": {"path": corpus.chronology["source_record"]["path"], "stable_id": chronology_sid, "locator": event["source_heading"]},
            "defining_passages": defining,
            "temporal_certainty": event["temporal"]["certainty"],
            "url": machine.canonical(f"chronology/#event-{event['event_id']}"),
        })

    ids = [b["node_id"] for b in bearers]
    if len(ids) != len(set(ids)):
        raise RuntimeError("duplicate concordance bearer node IDs")
    return bearers


def build_headwords(bearers: list[dict]) -> list[dict]:
    grouped: dict[str, list[dict]] = defaultdict(list)
    for bearer in bearers:
        grouped[bearer["label"]].append(bearer)
    headwords = []
    used: set[str] = set()
    for label in sorted(grouped, key=lambda value: (value.casefold(), value)):
        members = grouped[label]
        headword_id = slug(label) or "headword"
        if headword_id in used:
            raise RuntimeError(f"headword slug collision: {headword_id}")
        used.add(headword_id)
        kinds = sorted({member["kind"] for member in members})
        forms: list[str] = []
        for member in members:
            for form in member["forms"]:
                if form not in forms:
                    forms.append(form)
        status = "single-source" if len(members) == 1 else ("concordant-sources" if len(kinds) == 1 else "divergent-classification")
        headwords.append({
            "headword_id": headword_id,
            "label": label,
            "kinds": kinds,
            "forms": forms,
            "classification_status": status,
            "bearers": sorted(member["node_id"] for member in members),
        })
        for member in members:
            member["headword"] = headword_id
    return headwords


def match_occurrences(corpus: Corpus, headwords: list[dict]) -> tuple[dict[str, list[list]], dict[str, list[str]]]:
    form_owners: dict[str, set[str]] = defaultdict(set)
    for headword in headwords:
        for form in headword["forms"]:
            form_owners[form].add(headword["headword_id"])
    by_id = {h["headword_id"]: h for h in headwords}
    forms = sorted(form_owners, key=lambda value: (-len(value), value))
    pattern = re.compile(r"(?<!\w)(" + "|".join(re.escape(form) for form in forms) + r")(?!\w)")
    leading: dict[str, list[str]] = defaultdict(list)
    for form in forms:
        for other in forms:
            if other != form and other.startswith(form + " ") and form_owners[other] - form_owners[form]:
                leading[form].append(other)

    occurrences: dict[str, list[list]] = defaultdict(list)
    passage_headwords: dict[str, list[str]] = {}
    for passage in corpus.passages:
        present: list[str] = []
        for match in pattern.finditer(passage["text"]):
            form = match.group(1)
            owners = sorted(form_owners[form])
            if len(owners) > 1:
                status = "shared-form"
            elif leading.get(form):
                status = "leading-form"
            elif by_id[owners[0]]["classification_status"] == "divergent-classification":
                status = "divergent-classification"
            else:
                status = "exact"
            for owner in owners:
                occurrences[owner].append([passage["anchor"], match.start(), match.end(), status])
                if owner not in present:
                    present.append(owner)
        if present:
            passage_headwords[passage["anchor"]] = sorted(present)
    return occurrences, passage_headwords


def build_edges(corpus: Corpus, bearers: list[dict]) -> list[dict]:
    node_ids = {b["node_id"] for b in bearers}
    edges: list[dict] = []

    def node(prefix: str, value: str) -> str:
        return f"{prefix}:{value}"

    for edge in corpus.deep.get("semantic_edges", []):
        evidence = edge["source_evidence"]
        edges.append({
            "edge_id": f"semantic:{edge['edge_id']}",
            "evidence_class": "authored-semantic",
            "kind": edge["kind"],
            "source": node("section", edge["source"]),
            "target": node("section", edge["target"]),
            "certainty": edge.get("certainty"),
            "evidence": {"path": evidence["path"], "stable_id": evidence["stable_id"], "locator": evidence["locator"], "authority": "src/records/deep-systems.json"},
            "passages": corpus.locate(evidence["stable_id"], evidence["locator"]),
        })
    for edge in corpus.deep.get("causal_edges", []):
        evidence = edge["source_evidence"]
        edges.append({
            "edge_id": f"causal:{edge['edge_id']}",
            "evidence_class": "authored-causal",
            "kind": edge["kind"],
            "source": node("event", edge["source_event"]),
            "target": node("event", edge["target_event"]),
            "certainty": edge.get("certainty"),
            "evidence": {"path": evidence["path"], "stable_id": evidence["stable_id"], "locator": evidence["locator"], "authority": "src/records/deep-systems.json"},
            "passages": corpus.locate(evidence["stable_id"], evidence["locator"]),
        })
    for record in corpus.deep.get("contradiction_records", []):
        affected = record["affected_stable_ids"]
        anchors: list[str] = []
        for claim in record["claims"]:
            for anchor in corpus.locate(claim["source"]["stable_id"], claim["source"]["locator"]):
                if anchor not in anchors:
                    anchors.append(anchor)
        for index, left in enumerate(affected):
            for right in affected[index + 1:]:
                edges.append({
                    "edge_id": f"tension:{record['contradiction_id']}:{left}:{right}",
                    "evidence_class": "authored-tension",
                    "kind": record["status"],
                    "source": node("section", left),
                    "target": node("section", right),
                    "certainty": "unresolved" if record.get("resolution") is None else "resolved-in-source",
                    "evidence": {"path": "src/records/deep-systems.json", "stable_id": None, "locator": record["contradiction_id"], "authority": "src/records/deep-systems.json"},
                    "passages": anchors,
                })
    labels = {b["node_id"]: b["label"] for b in bearers}
    for edge in corpus.topology.get("edges", []):
        evidence = edge["source_evidence"]
        source, target = node("topology", edge["source"]), node("topology", edge["target"])
        anchors = heading_passages(corpus, evidence["stable_id"], evidence.get("heading"), [labels[source], labels[target]])
        edges.append({
            "edge_id": f"topology:{edge['edge_id']}",
            "evidence_class": "authored-topology",
            "kind": edge["relation"],
            "source": source,
            "target": target,
            "certainty": "direct-authored",
            "evidence": {"path": evidence["path"], "stable_id": evidence["stable_id"], "locator": evidence.get("heading"), "authority": "src/worldsvault/topology.json"},
            "passages": anchors,
        })
    chronology_sid = corpus.chronology["source_record"]["stable_id"]
    defining = {b["node_id"]: b["defining_passages"] for b in bearers if b["kind"] == "event"}
    for event in corpus.chronology["events"]:
        me = node("event", event["event_id"])
        for kind, key in (("before", "before_event_ids"), ("after", "after_event_ids")):
            for other in event["temporal"][key]:
                target = node("event", other)
                edges.append({
                    "edge_id": f"temporal:{event['event_id']}:{kind}:{other}",
                    "evidence_class": "authored-temporal",
                    "kind": kind,
                    "source": me,
                    "target": target,
                    "certainty": event["temporal"]["certainty"],
                    "evidence": {"path": corpus.chronology["source_record"]["path"], "stable_id": chronology_sid, "locator": event["source_heading"], "authority": "src/chronology/events.json"},
                    "passages": list(defining.get(me, [])),
                })
    observed = relationship_publication.build_model()[0]
    for relation in observed.get("relationships", []):
        if relation.get("kind") != "mentions" or relation.get("evidence_class") != "observed-xref":
            raise RuntimeError("observed relationship graph contains a non-mention edge")
        target_id = relation["target"]
        anchors = [p["anchor"] for p in corpus.by_section.get(relation["source"], []) if target_id in p.get("xrefs", [])]
        edges.append({
            "edge_id": f"xref:{relation['edge_id']}",
            "evidence_class": "observed-xref",
            "kind": "mentions",
            "source": node("section", relation["source"]),
            "target": node("section", target_id),
            "certainty": "observed-link",
            "evidence": {"path": relation["source_ref"], "stable_id": relation["source"], "locator": relation["observed_href"], "authority": "docs/relationships/relationships.json", "url": relation["public_evidence_url"]},
            "passages": anchors,
        })

    record_nodes = {f"section:{record['id']}" for record in corpus.sections}
    for edge in edges:
        for end in (edge["source"], edge["target"]):
            if end not in node_ids and end not in record_nodes:
                raise RuntimeError(f"edge {edge['edge_id']} references unknown node {end}")
        for anchor in edge["passages"]:
            if anchor not in corpus.by_anchor:
                raise RuntimeError(f"edge {edge['edge_id']} cites unknown passage {anchor}")
    edges.sort(key=lambda item: (item["evidence_class"], item["edge_id"]))
    return edges


def build_nodes(corpus: Corpus, bearers: list[dict]) -> list[dict]:
    nodes = []
    bearer_by_id = {b["node_id"]: b for b in bearers}
    for record in corpus.sections:
        node_id = f"section:{record['id']}"
        if node_id in bearer_by_id:
            continue
        nodes.append({
            "node_id": node_id,
            "label": corpus.labels[record["id"]],
            "kind": "record",
            "source_class": "section",
            "detail": "Compendium record",
            "headword": None,
            "stable_id": record["id"],
            "url": machine.entity_permalink(record["id"]),
        })
    for bearer in bearers:
        nodes.append({key: bearer.get(key) for key in ("node_id", "label", "kind", "source_class", "detail", "headword", "stable_id", "url")})
    nodes.sort(key=lambda item: item["node_id"])
    return nodes


def build_paths(corpus: Corpus, bearers: list[dict], headwords: list[dict], occurrences: dict[str, list[list]], edges: list[dict]) -> list[dict]:
    def ordered(anchors: list[str]) -> list[str]:
        unique = list(dict.fromkeys(anchors))
        return sorted(unique, key=lambda a: (corpus.order[corpus.by_anchor[a]["stable_id"]], corpus.by_anchor[a]["ordinal"]))

    paths = []
    for bearer in bearers:
        if bearer["kind"] == "character":
            sid = bearer["stable_id"]
            folio = [p["anchor"] for p in corpus.by_section[sid]]
            authored = [a for e in edges if e["evidence_class"] in {"authored-semantic", "authored-tension"} and bearer["node_id"] in (e["source"], e["target"]) for a in e["passages"]]
            appearances = [o[0] for o in occurrences.get(bearer["headword"], []) if corpus.by_anchor[o[0]]["stable_id"] != sid]
            cited = [a for e in edges if e["evidence_class"] == "observed-xref" and e["target"] == bearer["node_id"] for a in e["passages"]]
            segments = [
                {"role": "folio", "label": "The authored folio, in Compendium order", "anchors": folio},
                {"role": "authored-relations", "label": "Passages cited by authored relationship or tension records", "anchors": ordered(authored)},
                {"role": "appearances", "label": "Exact-label appearances in other records (Compendium order, not chronology)", "anchors": [a for a in ordered(appearances) if a not in folio]},
                {"role": "cited-by", "label": "Passages carrying an observed cross-reference link to this folio", "anchors": [a for a in ordered(cited) if a not in folio and a not in appearances]},
            ]
            paths.append({"path_id": f"character:{sid}", "path_kind": "character", "focus": bearer["node_id"], "title": bearer["label"], "headword": bearer["headword"], "segments": segments})
        elif bearer["kind"] == "event":
            defining = bearer["defining_passages"]
            related_events = []
            for e in edges:
                if e["evidence_class"] == "authored-temporal" and bearer["node_id"] in (e["source"], e["target"]):
                    other = e["target"] if e["source"] == bearer["node_id"] else e["source"]
                    related_events.extend(next(b for b in bearers if b["node_id"] == other)["defining_passages"])
            causal = [a for e in edges if e["evidence_class"] == "authored-causal" and bearer["node_id"] in (e["source"], e["target"]) for a in e["passages"]]
            appearances = [o[0] for o in occurrences.get(bearer["headword"], []) if o[0] not in defining]
            segments = [
                {"role": "source", "label": "The authored chronology entry", "anchors": defining},
                {"role": "authored-order", "label": "Entries for events with an authored before/after relation", "anchors": ordered(related_events)},
                {"role": "authored-causality", "label": "Canon-ledger claims cited by authored causal edges", "anchors": ordered(causal)},
                {"role": "appearances", "label": "Exact-label appearances elsewhere (Compendium order, not chronology)", "anchors": [a for a in ordered(appearances) if a not in defining]},
            ]
            paths.append({"path_id": f"event:{bearer['node_id'].split(':', 1)[1]}", "path_kind": "event", "focus": bearer["node_id"], "title": bearer["label"], "headword": bearer["headword"], "temporal_certainty": bearer.get("temporal_certainty"), "segments": segments})
    return paths


def build_uncertain(corpus: Corpus, bearers: list[dict], headwords: list[dict], occurrences: dict[str, list[list]]) -> dict:
    terms = corpus.policy["uncertainty_language"]["terms"]
    pattern = re.compile(r"(?<!\w)(" + "|".join(re.escape(t) for t in sorted(terms, key=lambda v: (-len(v), v))) + r")(?!\w)", re.IGNORECASE)
    flagged = []
    for passage in corpus.passages:
        found = sorted({m.group(1).lower() for m in pattern.finditer(passage["text"])})
        if found:
            flagged.append({"passage": passage["anchor"], "terms": found})
    contradictions = []
    for record in corpus.deep.get("contradiction_records", []):
        claims = []
        for claim in record["claims"]:
            claims.append({
                "claim": claim["claim"],
                "source": claim["source"],
                "passages": corpus.locate(claim["source"]["stable_id"], claim["source"]["locator"]),
            })
        contradictions.append({
            "contradiction_id": record["contradiction_id"],
            "label": record["label"],
            "status": record["status"],
            "affected_stable_ids": record["affected_stable_ids"],
            "resolution": record.get("resolution"),
            "claims": claims,
            "authority": "src/records/deep-systems.json",
        })
    ambiguous = []
    for headword in headwords:
        counts: dict[str, int] = defaultdict(int)
        for occ in occurrences.get(headword["headword_id"], []):
            if occ[3] != "exact":
                counts[occ[3]] += 1
        if counts or headword["classification_status"] == "divergent-classification":
            ambiguous.append({"headword": headword["headword_id"], "classification_status": headword["classification_status"], "unresolved_occurrences": dict(sorted(counts.items()))})
    unknown_time = [b["node_id"] for b in bearers if b["kind"] == "event" and b.get("temporal_certainty") == "unknown"]
    unresolved_defs = [b["node_id"] for b in bearers if not b["defining_passages"]]
    return {
        "contradictions": contradictions,
        "ambiguous_headwords": ambiguous,
        "uncertainty_language": flagged,
        "events_with_unknown_time": unknown_time,
        "bearers_without_resolved_passage": unresolved_defs,
    }


def build_model() -> tuple[dict, dict]:
    corpus = Corpus()
    bearers = build_bearers(corpus)
    headwords = build_headwords(bearers)
    occurrences, passage_headwords = match_occurrences(corpus, headwords)
    edges = build_edges(corpus, bearers)
    nodes = build_nodes(corpus, bearers)
    paths = build_paths(corpus, bearers, headwords, occurrences, edges)
    uncertain = build_uncertain(corpus, bearers, headwords, occurrences)

    for headword in headwords:
        occ = occurrences.get(headword["headword_id"], [])
        documents: dict[str, dict] = {}
        for anchor, *_ in occ:
            sid = corpus.by_anchor[anchor]["stable_id"]
            entry = documents.setdefault(sid, {"stable_id": sid, "occurrences": 0, "first_passage": anchor})
            entry["occurrences"] += 1
        headword["occurrence_count"] = len(occ)
        headword["documents"] = sorted(documents.values(), key=lambda d: corpus.order[d["stable_id"]])
        headword["occurrences"] = occ

    co_occurrence: dict[str, list[str]] = defaultdict(list)
    for anchor, present in passage_headwords.items():
        for index, left in enumerate(present):
            for right in present[index + 1:]:
                co_occurrence[f"{left}|{right}"].append(anchor)

    inputs = [POLICY_FILE, CONTENT_DIR / "sections.json", CONTENT_DIR / "nav.json", CHRONOLOGY_FILE, TOPOLOGY_FILE, DEEP_FILE]
    corpus_digest = sha256_text("\n".join(f"{rel(p)} {sha256_file(p)}" for p in sorted(corpus.section_files)))
    documents = [{
        "stable_id": record["id"],
        "label": corpus.labels[record["id"]],
        "passage_count": len(corpus.by_section[record["id"]]),
        "canonical_url": machine.entity_permalink(record["id"]),
        "legacy_url": machine.legacy_anchor(record["id"]),
        "source_paths": [rel(SECTIONS_DIR / f"{record['id']}.title.html")] * bool(record.get("has_disclosure")) + [rel(SECTIONS_DIR / f"{record['id']}.body.html")],
    } for record in corpus.sections]

    passages_doc = {
        "schema": "starsilk-concordance-passages/1",
        "project_id": PROJECT_ID,
        "authority_note": "Mechanical text projection of authored record HTML. The cited source files remain the authority; a fingerprint mismatch means the passage has drifted from source.",
        "anchor_rule": "anchor = <stable-id>--<first 10 hex of fingerprint>, suffixed -2, -3 … for identical text repeated within one record. fingerprint = SHA-256 of the normalized passage text.",
        "corpus_sha256": corpus_digest,
        "passage_count": len(corpus.passages),
        "passages": corpus.passages,
    }
    model = {
        "schema": "starsilk-concordance-index/1",
        "schema_url": machine.canonical("concordance/schema.json"),
        "project_id": PROJECT_ID,
        "canonical_url": machine.canonical("concordance/concordance.json"),
        "human_url": machine.canonical("concordance/"),
        "passages_url": machine.canonical("concordance/passages.json"),
        "authority_note": "Generated research derivative. It indexes existing authored prose and existing authored relationship evidence. It creates no lore, canon, alias, identity, or relationship authority, and it resolves no contradiction.",
        "inputs": [{"path": rel(p), "sha256": sha256_file(p)} for p in inputs],
        "corpus_sha256": corpus_digest,
        "counts": {
            "documents": len(documents),
            "passages": len(corpus.passages),
            "headwords": len(headwords),
            "bearers": len(bearers),
            "occurrences": sum(h["occurrence_count"] for h in headwords),
            "edges": len(edges),
            "co_occurring_pairs": len(co_occurrence),
            "paths": len(paths),
        },
        "occurrence_fields": OCCURRENCE_FIELDS,
        "occurrence_statuses": OCCURRENCE_STATUSES,
        "evidence_classes": EVIDENCE_CLASSES,
        "documents": documents,
        "headwords": headwords,
        "bearers": sorted(bearers, key=lambda b: b["node_id"]),
        "nodes": nodes,
        "edges": edges,
        "co_occurrence": {
            "rule": corpus.policy["co_occurrence"]["rule"],
            "is_relationship": False,
            "pairs": dict(sorted(co_occurrence.items())),
        },
        "paths": paths,
        "uncertain": uncertain,
        "interpretation_rules": [
            "Passages are mechanical projections of authored HTML; the cited source file always outranks the passage text.",
            "Headwords are authored label forms. A headword groups the authored entries that bear that exact label; it never asserts that those entries are one identity.",
            "Occurrences are exact, case-sensitive, whole-word matches of authored forms. No alias, surname, pronoun, or paraphrase is inferred.",
            "Only evidence classes listed in evidence_classes are relationships. Co-occurrence is reading evidence only and is never a relationship.",
            "observed-xref proves a mention only. Authored semantic, causal, tension, topology, and temporal edges keep their authoring source.",
            "Contradiction and tension records are shown with every claim side by side and are never resolved by this index.",
            "Reading paths order passages by Compendium position unless an authored temporal relation is cited; Compendium order is not chronology.",
            "Reader collections are browser-local research artifacts and carry no authority.",
        ],
    }
    return model, passages_doc


def build_markdown(model: dict) -> str:
    lines = [
        "# Starsilk Living Concordance",
        "",
        "Generated research derivative; not a second canon authority. Every headword is an authored label form,",
        "every occurrence an exact match inside a fingerprinted passage of an authored record.",
        "",
        f"- Passages: {model['counts']['passages']}",
        f"- Headwords: {model['counts']['headwords']}",
        f"- Relationship edges (authored or observed-xref only): {model['counts']['edges']}",
        f"- Co-occurring pairs (not relationships): {model['counts']['co_occurring_pairs']}",
        f"- Human surface: {model['human_url']}",
        "",
        "| Headword | Kinds | Classification | Occurrences | Records |",
        "| --- | --- | --- | ---: | ---: |",
    ]
    for headword in model["headwords"]:
        lines.append(f"| {headword['label']} | {', '.join(headword['kinds'])} | {headword['classification_status']} | {headword['occurrence_count']} | {len(headword['documents'])} |")
    return "\n".join(lines) + "\n"


def render_outputs() -> dict[str, str]:
    model, passages = build_model()
    env = jinja2.Environment(loader=jinja2.FileSystemLoader(str(TEMPLATES_DIR)), autoescape=True, trim_blocks=False, lstrip_blocks=False)
    kind_order = ["character", "place", "institution", "event", "system"]
    grouped = {kind: [h for h in model["headwords"] if kind in h["kinds"]] for kind in kind_order}
    return {
        "index.html": env.get_template("concordance.html.j2").render(
            canonical_url=machine.canonical("concordance/"),
            site_base=machine.SITE_BASE,
            counts=model["counts"],
            grouped=grouped,
            kind_order=kind_order,
            contradictions=model["uncertain"]["contradictions"],
        ),
        "concordance.css": (TEMPLATES_DIR / "concordance.css").read_text(encoding="utf-8").rstrip() + "\n",
        "concordance.js": (TEMPLATES_DIR / "concordance.js").read_text(encoding="utf-8").rstrip() + "\n",
        "concordance.json": compact_json(model),
        "passages.json": compact_json(passages),
        "concordance.md": build_markdown(model),
        "schema.json": SCHEMA_FILE.read_text(encoding="utf-8").rstrip() + "\n",
        "AUTHORITY.md": AUTHORITY_FILE.read_text(encoding="utf-8").rstrip() + "\n",
    }


def actual_files() -> set[str]:
    return {p.relative_to(OUT_DIR).as_posix() for p in OUT_DIR.rglob("*") if p.is_file()} if OUT_DIR.exists() else set()


def check_outputs(outputs: dict[str, str]) -> list[str]:
    errors = []
    if actual_files() != set(outputs):
        errors.append("generated concordance file set differs from expected output")
    for relative, expected in outputs.items():
        path = OUT_DIR / relative
        try:
            current = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            errors.append(f"generated concordance output missing or unreadable: docs/concordance/{relative}")
            continue
        if current != expected:
            errors.append(f"generated concordance output differs: docs/concordance/{relative}")
    return errors


def write_outputs(outputs: dict[str, str]) -> None:
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    for relative, content in outputs.items():
        path = OUT_DIR / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        print(f"Wrote {path.relative_to(ROOT)} ({len(content):,} bytes)")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args, unknown = parser.parse_known_args()
    if unknown:
        print(f"ERROR: unknown argument(s): {' '.join(unknown)}", file=sys.stderr)
        return 2
    try:
        outputs = render_outputs()
    except (OSError, json.JSONDecodeError, RuntimeError, KeyError, jinja2.TemplateError) as exc:
        print(f"ERROR: concordance publication generation failed: {exc}", file=sys.stderr)
        return 1
    if args.check:
        errors = check_outputs(outputs)
        if errors:
            print("\n".join(f"ERROR: {e}" for e in errors), file=sys.stderr)
            return 1
        print(f"OK: {len(outputs)} concordance outputs match generator output.")
        return 0
    write_outputs(outputs)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
