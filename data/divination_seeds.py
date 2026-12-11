#!/usr/bin/env python3
"""divination_seeds.py — register-tagged seed phrases from the NightCafe archive.

Extension 3 of the nightcafe2gaia pipeline, adapted to the live Gaia layout:
there is no prompt corpus / metadata.csv — the vocabulary we actually have is
each creation's title + Aphrodite tags/expanded anchor tokens
(aphrodite/images.json), joined with palette color tokens
(data/nightcafe-palette.json).

Scores every NightCafe image against the celestial and chthonic registers
(the two voices of celestial.md / chthonic.md in the divination repo) and
writes data/divination-seeds.json: ranked seed phrases the daily reading can
draw from, each carrying its image, anchor, matched terms, and score — so
interpretation hangs on Matthew's own images, labeled as interpretation.

Noise filter: heraldic/political/broadcast/logo pieces (much of batch 001)
are excluded from seeds and counted, never silently dropped from the archive.
Additive only; reads existing indexes, writes one JSON.
"""
import json, re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APHRODITE = ROOT / "aphrodite" / "images.json"
PALETTE = ROOT / "data" / "nightcafe-palette.json"
DECK = ROOT / "data" / "image-deck.json"
OUT = ROOT / "data" / "divination-seeds.json"

# Register vocabularies. Title/tag/anchor token hit = 2, expanded-only = 1,
# color-token agreement = 1 (gold/bright lean celestial, dark/earth chthonic).
CELESTIAL = {
    "sky", "light", "star", "stars", "sun", "solar", "moon", "moonlit",
    "dawn", "sunrise", "golden", "gold", "heaven", "heavenly", "celestial",
    "divine", "god", "gods", "goddess", "sacred", "temple", "shrine",
    "angel", "halo", "radiant", "glow", "glowing", "luminous", "ethereal",
    "cloud", "clouds", "aurora", "comet", "constellation", "galactic",
    "olympus", "apollo", "zeus", "athena", "artemis", "hermes", "hera",
    "aphrodite", "ares", "dionysus", "poseidon", "demeter", "hephaestus",
    "raijin", "storm", "lightning", "thunder", "rainbow", "horizon",
    "morning", "daybreak", "flame", "fire", "lantern", "candle", "beacon",
    "cosmic", "lunar", "eclipse", "zodiac", "pegasus", "centaur",
}
CHTHONIC = {
    "root", "roots", "soil", "seed", "seeds", "dark", "darkness", "frozen",
    "cellar", "earth", "bone", "bones", "underworld", "grave", "tomb",
    "cave", "cavern", "deep", "depth", "below", "buried", "stone", "rock",
    "forest", "woods", "tree", "trees", "oak", "pine", "ash", "winter",
    "snow", "ice", "night", "shadow", "shadows", "owl", "hare", "deer",
    "wolf", "fox", "serpent", "snake", "river", "sea", "ocean", "lake",
    "harvest", "field", "garden", "leaf", "leaves", "moss", "gaia",
    "hades", "persephone", "hecate", "threshold", "door", "gate", "key",
    "ruins", "ancient", "ancestor", "ancestors", "blood", "iron", "bronze",
    "witch", "gothic", "tarot", "lantern",
}
COLOR_LEAN = {"celestial": {"gold", "bright"}, "chthonic": {"dark", "earth"}}

# Pieces that are not divination vocabulary: seals, campaign/broadcast
# graphics, logos, fictional-politician portraits (batch 001 bulk).
NOISE = re.compile(
    r"political|politician|senator|presidential|campaign|broadcast|"
    r"laundromat|corporate|logo|seal\b|shield|coat of arms|heraldic|"
    r"emblem|escutcheon|aquila|legionary|banner|rally|podium|war room|"
    r"news anchor|newspaper|gavel|supreme court|aircraft carrier|"
    r"gas station|cheddar|holstein|taurineaux|fidel|castro|"
    r"federal department|government seal|stock ticker|advertisement",
    re.I,
)

def tokens(text):
    return set(re.findall(r"[a-z]+", (text or "").lower()))

def main():
    aph = json.loads(APHRODITE.read_text())
    pal = {}
    if PALETTE.exists():
        pal = {im["id"]: im for im in json.loads(PALETTE.read_text())["images"]}
    anchors = {}
    if DECK.exists():
        for c in json.loads(DECK.read_text())["cards"]:
            if c.get("nightcafe_id"):
                anchors[c["nightcafe_id"]] = c["semantic_anchor"]["anchor_id"]

    registers = {"celestial": CELESTIAL, "chthonic": CHTHONIC}
    seeds = {"celestial": [], "chthonic": []}
    excluded_noise, excluded_details, unscored = [], [], 0

    for im in aph["images"]:
        title = im.get("title", "")
        m = NOISE.search(title)
        if m:
            excluded_noise.append(im["id"])
            excluded_details.append({"nightcafe_id": im["id"], "title": title,
                                     "reason": f"noise term '{m.group(0).lower()}'"})
            continue
        title_toks = tokens(title)
        tag_toks = set(im.get("tags", []))
        expanded = set(im.get("tags_expanded", []))
        color_toks = set(pal.get(im["id"], {}).get("color_tokens", []))
        hit_any = False
        for reg, vocab in registers.items():
            strong = sorted((title_toks | tag_toks) & vocab)
            weak = sorted((expanded - title_toks - tag_toks) & vocab)
            color = sorted(color_toks & COLOR_LEAN[reg])
            score = 2 * len(strong) + len(weak) + len(color)
            if not strong and not weak:
                continue  # color lean alone never qualifies a seed
            hit_any = True
            seeds[reg].append({
                "phrase": title.rstrip(". ").strip(),
                "nightcafe_id": im["id"],
                "path": im["path"],
                "thumb": im.get("thumb"),
                "page_url": im.get("page_url"),
                "anchor_id": anchors.get(im["id"]),
                "score": score,
                "matched": strong,
                "matched_expanded": weak,
                "color_tokens": sorted(color_toks),
                "truncated_title": title.rstrip().endswith("..."),
            })
        if not hit_any:
            unscored += 1

    for reg in seeds:
        seeds[reg].sort(key=lambda s: (-s["score"], s["phrase"].lower()))

    out = {
        "schema": "gaia-divination-seeds/1",
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": "aphrodite/images.json titles+tags_expanded, joined with "
                  "data/nightcafe-palette.json color tokens; no prompt corpus exists",
        "how_to_use": "Daily celestial/chthonic reading draws a seed phrase as "
                      "labeled interpretation; the image is the evidence. "
                      "Score = 2*title/tag hits + expanded-anchor hits + color lean.",
        "counts": {
            "archive_images": len(aph["images"]),
            "celestial_seeds": len(seeds["celestial"]),
            "chthonic_seeds": len(seeds["chthonic"]),
            "excluded_noise": len(excluded_noise),
            "unscored": unscored,
        },
        "excluded_noise_ids": excluded_noise,
        "excluded_noise_details": excluded_details,
        "warnings": ["PROMPT CORPUS MISSING: seeds scored from titles/tags, "
                     "not full NightCafe prompts (no metadata.csv); "
                     "treat phrases as second-best source"],
        "celestial": seeds["celestial"],
        "chthonic": seeds["chthonic"],
    }
    OUT.write_text(json.dumps(out, indent=1) + "\n")
    print(f"celestial seeds {len(seeds['celestial'])}, "
          f"chthonic seeds {len(seeds['chthonic'])}, "
          f"noise excluded {len(excluded_noise)}, unscored {unscored} "
          f"of {len(aph['images'])} -> {OUT.relative_to(ROOT)}")
    for reg in ("celestial", "chthonic"):
        top = seeds[reg][:3]
        print(reg, "top:", [(s["score"], s["phrase"][:60]) for s in top])

if __name__ == "__main__":
    main()
