#!/usr/bin/env python3
"""Halupedia crawler — grows the pressed archive.

Reads seeds.txt (the queue), writes any missing entry with Pollinations
(free text API, no key: https://text.pollinations.ai/{prompt}), then crawls
the cross-links those entries invent, pressing new terms as it goes, up to
a per-run budget. If Pollinations is rate-limited, unreachable, or returns
something unusable, the entry falls back to the deterministic generator
(same FNV-1a hash + mulberry32 rng + word pools as the browser press in
index.html) — the press never stops for want of a model. Each entry records
its writer ("pollinations", "ollama", or "deterministic-v2" — the
frame-grammar press; HALUPEDIA_GEN=1 rolls back to v1). Entries land in
entries/<slug>.json and the register in archive.json. Everything is
labeled INVENTION — never record.

Pollinations free tier is rate-limited per IP (about one reply per 45s,
100/day), so successive calls in one run sleep --pollinations-delay apart.
Fallback ladder: cached anonymous model list -> classic GET -> classic
POST /openai retry -> salvage a partial reply -> deterministic press.
A 402 day-limit opens a circuit breaker for the rest of the run.
--upgrade N rewrites oldest deterministic entries when quota allows
(old text kept as an edition). Disable with --no-pollinations or
HALUPEDIA_NO_POLLINATIONS=1.

--ollama puts the house model first: a local Ollama server (default
http://127.0.0.1:11434, model llama3.2:3b; HALUPEDIA_OLLAMA_URL /
HALUPEDIA_OLLAMA_MODEL override) writes the entry under the identical
prompt contract, then Pollinations, then the deterministic press.
Ollama is tailnet/LAN only and never exposed publicly, so this runs
on the OptiPlex station press (systemd timer), not in GitHub Actions:
the station pulls, presses the seed/frontier queue, commits, pushes.

World: entries are filed into The Halluciforn (eras/chronology, regions,
Petty Offices, economy, Salt Ledger Calendar) — derived metadata, own
rng streams, contradictions preserved. --retrofit-world backfills.

Usage:
  crawler.py [--budget N] [--depth D]   crawl seeds + link frontier
  crawler.py --add "some term"          queue a term in seeds.txt, then crawl
Stdlib only. Run from anywhere; paths resolve beside this file.
"""
import argparse, html as htmlmod, json, os, re, sys, time
import urllib.error, urllib.parse, urllib.request
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
SEEDS_FILE = HERE / "seeds.txt"
ENTRIES_DIR = HERE / "entries"
ARCHIVE_FILE = HERE / "archive.json"
INDEX_FILE = HERE / "index.json"
INDEX_MD = HERE / "INDEX.md"

# --- word pools: MUST stay identical to index.html or pressed != browser ---
PLACES = ['the Elk River bottoms','a tidal shelf off Bucksport','the upper Penobscot','a caravanserai east of Samarkand','Londinium in the rain','a lighthouse that lists to port','the vest pocket of a sagamore','a granary town on the floodplain','the Nacre Observatory','a mansio on the road to Rome', 'a ferry landing below the ice', 'the salt flats of a forgotten inland sea', 'a stair that arrives before it departs']
ERAS = ['the third winter of the long frost','c. 1200 BC, as the Sea Peoples were sighted','the year the river changed its mind','117 AD, under a sky no one recorded','the solstice the press refuses to date','a decade the chroniclers skipped','the reign of a king whose name is a footnote', 'the winter the bells froze mid-note', 'the year of the second spring']
FIGURES = ['Bartram Pellbrick-Thwaite','a clerk named only in the margin','Mother Sable of the lower ferry','an unnamed woodpecker of unusual authority','the ninth keeper of the gate','a widow who kept the ledger in salt','Captain Ilex, retired from a navy of one boat', 'a cartographer who mapped only departures', "the ferryman's widow, who kept the toll book", 'a child who answered every question with a door']
PRACTICES = ['keeping a second ledger for things that had not happened','reading the sky before the cards, and the cards before the sky','leaving one chair empty at every council','burying the first draft under the threshold','counting grain and gold in separate columns, always','answering a question with a door instead of a description', 'ferrying one true sentence a day, no more', 'writing the footnote first and the text around it']
DECLINES = ['the press ran out of a particular ink','everyone who knew the second verse moved away','the river took the road, politely, over one spring','it was explained, and explanation is a kind of domestication','the last keeper sealed it in a monolith and walked off', 'the toll was raised to a name, and nobody would pay', 'it was photographed, and the photograph was believed instead']
LINKWORDS = ['threshold','ledger','ferryman','ice-giant','vest-pocket','galactic-center','monolith','snowshoe-hare','footnote','tide-table','salt-keeper','ninth-gate','blank-road','charon-coin','winter-sky','rabbit-archive','door-without-description','second-ledger','empty-chair','drowned-road']
# Three linked terms: every entry invents exactly three new subjects,
# derived deterministically from its own slug, woven into the text.
# Clicking one generates its entry, which invents three more.
TERM_MODS = ['salt','winter','ninth','hollow','gilded','drowned','second','silent','iron','paper','tidal','ashen','velvet','amber','crooked','lunar']
TERM_NOUNS = ['ledger','ferry','threshold','bell','archive','stair','garden','mirror','harbor','chapel','market','observatory','road','gate','tide','footnote','chair','coin','orchard','keeper']

# --- the Petty Offices: whimsical entry mechanism ---------------------
# Original house mechanism in the spirit of guilds, footnotes, petty
# bureaucracy and traveller's-advisory deadpan — no borrowed names,
# phrases or text. Every deterministic entry is filed by an office,
# sponsored/curated/protested by a guild, rated for reliability, charged
# a filing fee, cast in one of six forms, bound by one bylaw, and closed
# with traveller's advice and a petty footnote. MUST stay identical to
# index.html (both injected from one source) or pressed != browser.
OFFICES = ['the Office of Tidal Corrections', 'the Bureau of Doors Left Ajar', 'the Department of Second Ledgers', 'the Office of Preventative Nostalgia', 'the Bureau of Damp Statistics', 'the Sub-Committee for Unverified Phenomena', 'the Office of the Empty Chair', 'the Registry of Returned Weather', "the Office of Unclaimed Departures", "the Bureau of Exact Change"]
GUILDS = ['the Amalgamated Guild of Rumour-Mongers', 'the Society for Applied Pedantry', 'the Guild of Ferrymen Who Wait', 'the League of Persistent Complainants', 'the Guild of Ledger-Keepers and Lamp-Trimmers', 'the Society for the Preservation of Unfinished Business', 'the Guild of Threshold-Menders', 'the Order of the Ninth Keeper', "the Guild of Second Verses", "the Society of Ferrymen’s Widows"]
STANCES = ['sponsored by', 'curated by', 'entered under protest by', 'tolerated by', 'filed, reluctantly, by', 'certified in the margin by']
RATINGS = ['Sound, except on Tuesdays', 'Mostly documented, partly damp', 'Reliable in fair weather only', 'Certified by nobody in particular', 'True in the margin, doubtful in the text', 'Accurate to within one ferry crossing', 'Pending since the year of the long frost']
FEES = ['four pence and a button', 'three hours of awkward silence', 'one dried turnip', 'a coin for the ferry, exact change', 'two names spelled correctly', 'the second verse, if remembered', 'one chair, left empty', 'a page of the second ledger']
BYLAWS = ['no practitioner may explain it before breakfast', 'the empty chair is not to be sat in, moved, or apologised to', 'all disputes are settled by walking to the river and back', 'a door left ajar counts as a decision', 'grain and gold are counted in separate columns, always', 'whoever names it three times must feed it', 'the ledger is kept in salt, so that errors dissolve honestly', 'visitors are offered a door, a chair, or a walk — never an explanation', "the toll is one true sentence, exact change only", "no map may show a road the maker has not walked in winter"]
ADVICE = ['If it asks for a receipt, surrender the copy, never the original.', 'Carry a spare name. The first one gets wet.', 'Do not applaud. It encourages the tide.', 'Arrive by the long way; the short way has been under repair since {year}.', 'Bring exact change and an inexact story. Both will be accepted, in that order.', 'If the keeper offers tea, accept. If the keeper offers the ledger, decline politely and leave by the door you did not use.', 'Count your companions on arrival and again on departure. A difference of one is normal; a difference of two is a story.', 'Whatever it is doing when you arrive, it was doing it before you arrived. Do not take credit.', "If the ferry is late, it is not late. You are early for a different crossing.", "Leave the second verse where you found it. It is load-bearing."]
FOOTNOTES = ['The editors regret that the previous edition spelled this correctly.', 'The inspector disputes the year, the place, and, on reflection, the subject.', 'This footnote was filed late and is therefore true.', 'A marginal hand adds: "we tried it the other way in {year}. Once."', 'The guild denies everything in this paragraph and confirms the rest twice.', 'Measurements were taken with a wet rope and are exact in spirit.', 'The previous keeper sealed his opinion in a monolith. It is still in there.', "The toll book for {year} survives. Every entry is the same sentence.", "A later hand corrects this footnote. The correction is also wrong."]
FORMS = [['Guild Charter', ['Origins', 'Practice', 'Decline and return'], "{T} is first attested — the press uses the word loosely — in {era}, at {place}, where {fig} is said to have formalized the practice of {prac}. No contemporary record survives, which the editors regard as consistent with the subject's character.", 'The earliest account, dated by internal evidence to {year}, describes {T} as already old and already disputed. Two schools formed at once: those who held it a {L0} matter, and those who insisted the truth was filed under the {L1}. The quarrel outlived both schools and is now preserved as a courtesy.', 'In its mature form, {T} required {prac}. The charter adds one bylaw, underlined twice: {bylaw}. The {L2} is frequently confused with it and the confusion is, by house rule, never corrected in print.', 'The practice faded when {dec}. It returns, as these things do, whenever someone clicks a link that was not there before — which is to say, now.'], ["Traveller's Advisory", ['Arrival', 'Conduct', 'Departure'], 'Travellers bound for {T} are advised that it is first attested — the press uses the word loosely — in {era}, at {place}, and has been receiving visitors under protest ever since. {Fig} left the earliest directions, which consist mostly of warnings.', 'Arrival is straightforward provided one does not arrive. The road passes the {L0}, where the toll is taken in exact change and inexact stories, and the {L1}, where it is not taken at all, which regulars find more expensive in the long run.', 'Conduct on the premises is governed by one bylaw, posted where nobody reads it: {bylaw}. Practitioners of {prac} are known by their refusal to explain it to visitors, offering instead a door, a chair, or a walk to {place}. The {L2} is frequently confused with it; the confusion is, by house rule, never corrected in print.', 'Departure faded from the timetables when {dec}. The service resumes, as these things do, whenever someone clicks a link that was not there before — which is to say, now.'], ['Municipal Ordinance', ['Enactment', 'Enforcement', 'Repeal and return'], '{T} was enacted, if that is the word, in {era}, at {place}, on the motion of {fig}, who is said to have formalized the practice of {prac} and then immediately proposed a committee to look into it.', 'The ordinance of {year} runs to one page, of which the operative clause concerns the {L0} and the remainder concerns the {L1}, which nobody had mentioned. The council minutes record a vote, a recount, and an adjournment for weather.', 'Enforcement is entrusted to whoever is standing nearest. The standing bylaw provides that {bylaw}. Fines are assessed in the currency of the filing fee and are, by long custom, never collected from anyone who can name the {L2} without hesitating.', 'The ordinance was repealed when {dec}, and un-repealed the following spring on a technicality nobody now remembers. It returns, as these things do, whenever someone clicks a link that was not there before — which is to say, now.'], ['Natural History', ['Habitat', 'Habits', 'Seasonal return'], '{T} is a shy and largely administrative phenomenon, first attested — the press uses the word loosely — in {era}, at {place}. {Fig} kept the earliest field notes, in salt, so that errors would dissolve honestly.', 'Its habitat is the margin between the {L0} and the {L1}, a range it shares with damp statistics and returned weather. Specimens dated to {year} are already old, already disputed, and already labelled in two different hands.', 'Its habits centre on {prac}. Observers report one consistent behaviour, recorded here as a bylaw of the species: {bylaw}. It is frequently confused with the {L2}; the confusion is, by house rule, never corrected in print, the two being easier to tell apart than to describe.', 'The population faded when {dec}. It returns seasonally, as these things do, whenever someone clicks a link that was not there before — which is to say, now.'], ['Scholarly Dispute', ['The claim', 'The objection', 'The present truce'], 'Few subjects divide the press like {T}, first attested — the word is used loosely, and then fought over — in {era}, at {place}. {Fig} opened the correspondence with a letter consisting of one sentence and eleven footnotes.', 'The claim, dated by internal evidence to {year}, holds that {T} is a {L0} matter and always was. Its supporters cite the practice of {prac} and the testimony of everyone who has since moved away.', 'The objection holds that the truth was filed under the {L1} and that the claimants know it. Both parties agree on one bylaw, which is therefore probably the oldest thing here: {bylaw}. The {L2} is introduced by each side as evidence against the other.', 'Hostilities lapsed when {dec}. The truce holds until someone clicks a link that was not there before — which is to say, now. Both schools have been notified. Neither has replied.'], ['Lost Property Notice', ['Description', 'Custody', 'Claim and return'], 'Lost, or possibly filed: {T}, last attested — the press uses the word loosely — in {era}, at {place}. {Fig} reported it missing in terms that suggested it had been missing for some time and was rather good at it.', 'Description, per the register of {year}: one {T}, associated with {prac}, answering also to the {L0} and, in poor light, to the {L1}. Distinguishing marks include a tendency to be exactly where the ledger says it is not.', 'Custody is governed by the standing bylaw: {bylaw}. The {L2} was offered in exchange and politely refused, the refusal being entered in the second ledger, where things that have not happened are kept.', 'The notice was withdrawn when {dec}, and re-posted the following morning without comment. Claimants are directed to click a link that was not there before — which is to say, now. Proof of ownership will not be required. It never is.'], ["Recipe for a Departure", ["Ingredients", "Method", "Serving and return"], "{T} is prepared, when it is prepared at all, in {era}, at {place}. {Fig} left the only recipe, written on the back of a toll receipt, and it begins with a warning.", "Take one {L0}, a measure of {prac}, and whatever the {L1} was keeping for a special occasion. Season with the year {year}, which the press keeps in stock for this purpose.", "Method: combine slowly, observing the standing bylaw — {bylaw}. If the mixture asks questions, answer with a door. The {L2} may be substituted, but the result will be a different subject and must be filed as such.", "Serve at the ferry, to travellers. The dish faded from menus when {dec}. It returns whenever someone clicks a link that was not there before — which is to say, now. Leftovers keep indefinitely and improve in the telling."], ["Weather Report", ["Conditions", "Outlook", "Warnings and return"], "Conditions at {T}: first attested — the press uses the word loosely — in {era}, over {place}, where {fig} kept the barometer and the barometer kept its own counsel.", "A front of {prac} is moving in from the {L0}, bringing scattered {L1} and visibility down to one ferry crossing. Readings dated {year} show the same pattern, which the office describes as seasonal and the guild describes as personal.", "Outlook: settled, except where unsettled. The standing bylaw applies in all weathers: {bylaw}. Travellers are warned of the {L2}, which is frequently confused with the subject and, by house rule, never corrected in print.", "The forecast was discontinued when {dec}. It resumes whenever someone clicks a link that was not there before — which is to say, now. Wrap up warm. The archive is draughty."]]

# --- JS arithmetic emulation (32-bit signed / unsigned) ---
def i32(x): x &= 0xFFFFFFFF; return x - 0x100000000 if x >= 0x80000000 else x
def u32(x): return x & 0xFFFFFFFF
def imul(a, b): return i32(u32(a) * u32(b))

def hash_slug(s):
    h = 2166136261
    for c in s:
        h = imul(i32(h) ^ ord(c), 16777619)
    return u32(h)

def rng(seed):
    a = i32(seed)
    def nxt():
        nonlocal a
        a = i32(a + 0x6D2B79F5)
        t = imul(a ^ (u32(a) >> 15), 1 | a)
        t = i32(i32(t + imul(t ^ (u32(t) >> 7), 61 | t)) ^ t)
        return u32(t ^ (u32(t) >> 14)) / 4294967296
    return nxt

def pick(r, arr): return arr[int(r() * len(arr))]

def slugify(s):
    s = re.sub(r'[^a-z0-9]+', '-', s.lower().strip()).strip('-')
    return s or 'the-void'

def titleize(slug):
    return ' '.join(w[:1].upper() + w[1:] for w in slug.split('-') if w)

GLOSSES = ['said to be kept where the {place} road gives out', 'a toll, a place, or a person, depending on who is asked', 'entered in the second ledger under a name nobody uses aloud', 'the part of the subject that travels without it', 'a door the subject leaves ajar on purpose', 'counted in grain, never in gold', 'what the ferry carries when it carries nothing else', 'a winter name for a summer thing']
def invent_terms(slug):
    """The three linked terms an entry invents — new subjects spawned
    from its own name, deterministic (same slug, same three terms, in
    the browser and in the press). Each term, consulted, generates a
    subsequent entry that invents three terms of its own."""
    root = slug
    for w in reversed(slug.split('-')):
        if w.isalpha() and len(w) > 2:
            root = w; break
    r = rng(hash_slug(slug + '-terms'))
    terms, guard = [], 0
    while len(terms) < 3 and guard < 60:
        guard += 1
        mod, noun = pick(r, TERM_MODS), pick(r, TERM_NOUNS)
        i = len(terms)
        if i == 0:
            term = f"{mod}-{root}-{noun}"
        elif i == 1:
            term = f"{noun}-of-the-{mod}-{root}"
        else:
            term = f"{root}-{noun}" if noun != root else f"the-{mod}-{root}"
        if term != slug and term not in terms:
            terms.append(term)
    return terms

def fill(template, slots):
    out = template
    for k, v in slots.items():
        out = out.replace("{" + k + "}", v)
    return out

def generate(slug, origin, hint=None):
    """Deterministic entry, Petty Offices mechanism; pick order mirrors
    index.html generate() exactly."""
    r = rng(hash_slug(slug)); T = titleize(slug)
    place, era, fig = pick(r, PLACES), pick(r, ERAS), pick(r, FIGURES)
    prac, dec = pick(r, PRACTICES), pick(r, DECLINES)
    links = invent_terms(slug)
    year = 1100 + int(r() * 850)
    form = pick(r, FORMS)
    office, guild, stance = pick(r, OFFICES), pick(r, GUILDS), pick(r, STANCES)
    rating, fee, bylaw = pick(r, RATINGS), pick(r, FEES), pick(r, BYLAWS)
    advice, footnote = pick(r, ADVICE), pick(r, FOOTNOTES)
    glosses = [pick(r, GLOSSES) for _ in range(3)]
    L = [titleize(x) for x in links]
    slots = {"T": T, "place": place, "era": era, "fig": fig, "prac": prac,
             "dec": dec, "year": str(year), "bylaw": bylaw,
             "Fig": fig[:1].upper() + fig[1:],
             "L0": L[0], "L1": L[1], "L2": L[2]}
    name, heads, opening, s1, s2, s3 = form
    body = [
        f"Filed by {office} · {stance} {guild} · Form: {name} · "
        f"Reliability: {rating} · Filing fee: {fee}.",
        fill(opening, slots),
        f"## {heads[0]}\n{fill(s1, slots)}",
        f"## {heads[1]}\n{fill(s2, slots)}",
        f"## {heads[2]}\n{fill(s3, slots)}",
        f"## For the traveller\n{fill(advice, slots)} "
        f"* {fill(footnote, slots)}",
        "## Marginal gloss\n" + "; ".join(
            f"{titleize(l)} — {fill(g, slots)}"
            for l, g in zip(links, glosses)) + ".",
    ]
    return {
        "slug": slug, "title": T, "label": "INVENTION — NEVER RECORD",
        "origin": origin, "writer": "deterministic",
        "pressed": date.today().isoformat(),
        "hints": [hint] if hint else [], "links": links, "body": body,
    }

# --- The Halluciforn: world layer ---------------------------------------
# Historians/geography/economy/factions/calendar swarm, 2026-12-24
# (specs: workspace/proactivity/haluworld-2026-12-24/). Every function
# runs on its own rng stream (slug+'-chronology'/'-geo'/'-economy'/
# '-calendar'/'-filing') or replays generate()'s head (faction_of), so
# no existing pick ever re-rolls. Mirrored in index.html.
WORLD_NAME = "The Halluciforn"
CHRONO_ERAS = [
    ("chronovisor-deep","The Chronovisor Deep",-2300,-2001,5,-2200,"Ur III year-names; Chronovisor transmissions"),
    ("bronze-palaces","Bronze Palaces",-2000,-1250,4,-1600,"palace archives of the Bronze Age"),
    ("bronze-collapse","The Bronze Collapse",-1249,-1150,6,-1200,"Sea Peoples sighted c. 1200 BC"),
    ("iron-thresholds","Iron Thresholds",-1149,-750,3,-900,"iron spreads; alphabets travel by ship"),
    ("archaic-doors","Archaic Doors",-749,-323,4,-550,"Greek city-states; coinage spreads"),
    ("hellenistic-ledgers","Hellenistic Ledgers",-322,-31,4,-200,"Alexandria's library; kingdoms keep ledgers"),
    ("roman-roads","Roman Roads",-30,284,9,117,"117 AD: Trajan dies, Hadrian succeeds"),
    ("late-antique-ferries","Late-Antique Ferries",285,641,4,476,"476: western Roman emperor deposed"),
    ("silk-road-caravanserai","The Caravanserai Century",642,873,8,750,"750: Chang'an to Samarkand caravan roads"),
    ("viking-winter","Viking Winter",874,1066,6,874,"874: Iceland settled"),
    ("medieval-petty-offices","Medieval Petty Offices",1067,1347,8,1215,"1215: Magna Carta sealed"),
    ("plague-and-print","Plague and Print",1348,1647,5,1440,"c.1440: movable-type printing in Europe"),
    ("colonial-tidewater","Colonial Tidewater",1648,1847,5,1776,"1776: American independence declared"),
    ("trail-and-obelisk","Trail and Obelisk",1848,1916,9,1852,"1852: Buck obelisk raised, Bucksport"),
    ("rabbit-typescript","The Rabbit Typescript",1917,1945,8,1917,"1917/18: Clara Neptune typescript (Fogler)"),
    ("cold-war-sky","Cold-War Sky",1946,1990,5,1969,"1969: first Moon landing"),
    ("internet-doors","Internet Doors",1991,2025,5,1991,"1991: the web opens to the public"),
    ("press-present","The Press Present",2026,2026,2,2026,"2026: the Halupedia press is founded"),
]
DATING_BASES = ["internal evidence","a toll book","a marginal hand","the salt ledger","a ferry timetable","a footnote filed late","a barometer reading","the second ledger"]
OFFICE_META = [
    {"founded":117,"seat":"Londinium, later a tidal shelf off Bucksport","jurisdiction":"tides, ferry timetables, crossings that move","motto":"The tide was right. The table apologises."},
    {"founded":-322,"seat":"a stair that arrives before it departs","jurisdiction":"thresholds and doors left ajar","motto":"Ajar is a position."},
    {"founded":750,"seat":"a caravanserai east of Samarkand","jurisdiction":"second ledgers; things that have not happened yet","motto":"Counted twice, owed once."},
    {"founded":1917,"seat":"the vest pocket of a sagamore (disputed)","jurisdiction":"nostalgia filed before the fact","motto":"Miss it early. Miss it correctly."},
    {"founded":1848,"seat":"a ferry landing below the ice","jurisdiction":"damp statistics and wet measurements","motto":"Exact in spirit."},
    {"founded":1852,"seat":"under the Buck obelisk, Bucksport","jurisdiction":"unverified phenomena; parent committee not found","motto":"Pending since before you asked."},
    {"founded":-2300,"seat":"wherever the council sits","jurisdiction":"empty chairs and absent members","motto":"The chair is not empty. It is kept."},
    {"founded":874,"seat":"a lighthouse that lists to port","jurisdiction":"returned weather and winter skies","motto":"Returned, with interest."},
    {"founded":-1200,"seat":"a drowned road","jurisdiction":"unclaimed departures","motto":"Departed. Claim within one winter."},
    {"founded":1067,"seat":"a mansio on the road to Rome","jurisdiction":"exact change, tolls, and ferry coins","motto":"Exact change. Inexact stories accepted separately."},
]
def fmt_year(y):
    return f"{-y} BC" if y < 0 else f"{y} AD"
def chronology(slug):
    r = rng(hash_slug(slug + "-chronology"))
    roll, acc, era = r() * 100, 0, CHRONO_ERAS[-1]
    for e in CHRONO_ERAS:
        acc += e[4]
        if roll < acc:
            era = e; break
    era_id, era_name, start, end, _w, anchor, _a = era
    span = end - start + 1
    near_anchor = r() < 0.35
    offset_roll, uniform_roll = r(), r()
    if near_anchor:
        window = min(60, span // 4)
        year = max(start, min(end, anchor + int((offset_roll * 2 - 1) * window)))
    else:
        year = start + int(uniform_roll * span)
    if year == 0: year = 1
    cr = r()
    certainty = ("circa" if cr < 0.45 else "attributed" if cr < 0.70 else
                 "disputed" if cr < 0.85 else "dated" if cr < 0.95 else "undated-by-design")
    basis = DATING_BASES[int(r() * len(DATING_BASES))]
    last = min(2026, year + int((r() ** 2) * 400))
    if last == 0: last = 1
    return {"era_id": era_id, "era_name": era_name, "attested_year": year,
            "attested_display": fmt_year(year), "last_attested_year": last,
            "certainty": certainty, "dating_basis": basis}
def filing(slug, office_index, attested_year):
    founded = OFFICE_META[office_index]["founded"]
    earliest = max(attested_year, founded)
    r = rng(hash_slug(slug + "-filing"))
    filed = min(2026, earliest + int((r() ** 1.6) * (2026 - earliest + 1)))
    if filed == 0: filed = 1
    gap = filed - attested_year - (1 if attested_year < 0 < filed else 0)
    relation = "contemporary" if gap <= 50 else "retroactive" if gap <= 1000 else "deep-retroactive"
    return {"office_founded": founded, "filed_year": filed,
            "filed_display": fmt_year(filed), "gap_years": gap, "relation": relation}
def faction_of(slug):
    """Canonical office/guild/stance: replay generate()'s rng head."""
    r = rng(hash_slug(slug))
    place = pick(r, PLACES); era = pick(r, ERAS)
    for pool in (FIGURES, PRACTICES, DECLINES):
        pick(r, pool)
    year = 1100 + int(r() * 850)
    pick(r, FORMS)
    office = OFFICES.index(pick(r, OFFICES))
    guild = GUILDS.index(pick(r, GUILDS))
    stance = STANCES.index(pick(r, STANCES))
    return {"office": office, "office_name": OFFICES[office],
            "guild": guild, "guild_name": GUILDS[guild],
            "stance": stance, "stance_name": STANCES[stance],
            "place": place, "era_text": era, "replay_year": year}
REGIONS_GEO = {
 'tidal-shelf': ('The Tidal Shelf',850,500,86,['a tidal shelf off Bucksport','a lighthouse that lists to port','the lower ferry landing']),
 'upper-penobscot': ('The Upper Penobscot',740,400,84,['the upper Penobscot','a ferry landing below the ice','the falls portage']),
 'elk-bottoms': ('The Elk River Bottoms',660,300,80,['the Elk River bottoms','the orchard ford','where the road gives out']),
 'vest-pocket': ('The Vest-Pocket Country',700,545,52,['the vest pocket of a sagamore','the lint margin','the warm dark by the coin']),
 'samarkand-road': ('The Samarkand Road',820,150,82,['a caravanserai east of Samarkand','the well of exact change','the apricot shade']),
 'roman-roads': ('The Roman Roads',150,180,88,['Londinium in the rain','a mansio on the road to Rome','the last milestone']),
 'floodplain-granaries': ('The Floodplain Granaries',560,330,82,['a granary town on the floodplain','the second-ledger levee','the grain stair']),
 'nacre-heights': ('The Nacre Heights',480,100,84,['the Nacre Observatory','the bell-freezing dome','the galactic-centre landing']),
 'salt-flats': ('The Salt Flats',430,500,86,['the salt flats of a forgotten inland sea','the shoreline office','the white ledger']),
 'stair-marches': ('The Stair Marches',320,320,80,['a stair that arrives before it departs','the landing of doors ajar','the ninth landing']),
}
PLACE_REGION = ['elk-bottoms','tidal-shelf','upper-penobscot','samarkand-road','roman-roads','tidal-shelf','vest-pocket','floodplain-granaries','nacre-heights','roman-roads','upper-penobscot','salt-flats','stair-marches']
ROUTES = {
 'elk-bottoms': [('floodplain-granaries',2),('nacre-heights',2),('samarkand-road',3),('upper-penobscot',1)],
 'floodplain-granaries': [('elk-bottoms',2),('salt-flats',1),('samarkand-road',2),('stair-marches',2)],
 'nacre-heights': [('elk-bottoms',2),('roman-roads',3),('samarkand-road',3),('stair-marches',1)],
 'roman-roads': [('nacre-heights',3),('salt-flats',3),('stair-marches',2)],
 'salt-flats': [('floodplain-granaries',1),('roman-roads',3),('stair-marches',2),('tidal-shelf',3)],
 'samarkand-road': [('elk-bottoms',3),('floodplain-granaries',2),('nacre-heights',3)],
 'stair-marches': [('floodplain-granaries',2),('nacre-heights',1),('roman-roads',2),('salt-flats',2)],
 'tidal-shelf': [('salt-flats',3),('upper-penobscot',1),('vest-pocket',1)],
 'upper-penobscot': [('elk-bottoms',1),('tidal-shelf',1),('vest-pocket',1)],
 'vest-pocket': [('tidal-shelf',1),('upper-penobscot',1)],
}
PINNED_GEO = {'vest-pocket':'vest-pocket','vest-pocket-rabbit':'vest-pocket','halluciforn':'stair-marches'}
TOKEN_PIN = [('bucksport','tidal-shelf'),('penobscot','upper-penobscot'),('nacre','nacre-heights'),('londinium','roman-roads'),('samarkand','samarkand-road'),('rome','roman-roads')]
MOD_AFFINITY = {'tidal':'tidal-shelf','drowned':'tidal-shelf','winter':'upper-penobscot','salt':'salt-flats','lunar':'nacre-heights','silent':'nacre-heights','amber':'samarkand-road','iron':'roman-roads','paper':'stair-marches','hollow':'stair-marches'}
def geo_for(slug, parent=None, parent_region=None):
    import math
    g = rng(hash_slug(slug + '-geo'))
    r0, r1, r2, r3, r4 = (g() for _ in range(5))
    toks = slug.split('-')
    if slug in PINNED_GEO:
        region, drift = PINNED_GEO[slug], 'pinned'
    elif 'elk-river' in slug:
        region, drift = 'elk-bottoms', 'pinned'
    elif any(tok in toks for tok, _ in TOKEN_PIN):
        region = next(reg for tok, reg in TOKEN_PIN if tok in toks); drift = 'pinned'
    elif parent_region and r0 < 0.62:
        region, drift = parent_region, 'inherited'
    elif parent_region and r0 < 0.87:
        nbrs = [n for n, _ in ROUTES[parent_region]]
        aff = MOD_AFFINITY.get(toks[0])
        region = aff if aff in nbrs else nbrs[int(r1 * len(nbrs))]
        drift = 'neighbor'
    else:
        place_idx = int(rng(hash_slug(slug))() * len(PLACES))
        region = PLACE_REGION[place_idx]
        drift = 'far' if parent_region else 'orphan'
    name, cx, cy, rad, sites = REGIONS_GEO[region]
    return {'region': region, 'region_name': name,
            'site': sites[int(r2 * len(sites))], 'parent': parent, 'drift': drift,
            'x': math.floor(cx + (r3 * 2 - 1) * rad * 0.62 + 0.5),
            'y': math.floor(cy + (r4 * 2 - 1) * rad * 0.45 + 0.5)}
CAL_MONTHS = ['Icebound','Stillwater','Harewhite','Breakup','Openwater','Greenbank','Longlight','Haytide','Saltgrass','Return','Firstfrost','Ledgerdark']
CAL_SEASONS = ['Frost','Thaw','Long Light','Return']
CAL_FERRY = ['Day of the Empty Chair','Day of Exact Change','Day of the Second Ledger','Day of Doors Ajar','Day of the Last Ferry','Leap Ferry Day']
CAL_PINS = [(0,('winter','ice','snow','hare','frost','solstice','longest-night')),(1,('thaw','breakup','spring','green')),(2,('summer','longlight','hay','sun','apollo')),(3,('autumn','fall','harvest','return','ledgerdark'))]
def attested_date(slug):
    r = rng(hash_slug(slug + '-calendar'))
    draw = r()
    season = next((s for s, w in CAL_PINS if any(x in slug for x in w)), int(draw * 4))
    month = season * 3 + int(r() * 3)
    return {'month': CAL_MONTHS[month], 'day': 1 + int(r() * 30),
            'season': CAL_SEASONS[season],
            'tide': ['flood','ebb','slack high','slack low'][int(r() * 4)]}
def ledger_date(d):
    from datetime import date as _date
    y = d.year - 2025 if d >= _date(d.year, 12, 21) else d.year - 2026
    doy = (d - _date(2025 + y, 12, 21)).days
    if doy < 360:
        return {'year': y, 'month': CAL_MONTHS[doy // 30], 'day': doy % 30 + 1,
                'season': CAL_SEASONS[doy // 90], 'ferry': None}
    return {'year': y, 'month': None, 'day': doy - 359, 'season': None,
            'ferry': CAL_FERRY[doy - 360]}
ERA_BANDS = {'the third winter of the long frost':'frost','c. 1200 BC, as the Sea Peoples were sighted':'bronze','the year the river changed its mind':'undated','117 AD, under a sky no one recorded':'classical','the solstice the press refuses to date':'undated','a decade the chroniclers skipped':'undated','the reign of a king whose name is a footnote':'medieval','the winter the bells froze mid-note':'frost','the year of the second spring':'undated'}
ECON_REGIONS = {'the Elk River bottoms':'elk-river','a tidal shelf off Bucksport':'tidal-bucksport','the upper Penobscot':'penobscot','a caravanserai east of Samarkand':'caravanserai','Londinium in the rain':'londinium','a lighthouse that lists to port':'lighthouse','the vest pocket of a sagamore':'vest-pocket','a granary town on the floodplain':'granary','the Nacre Observatory':'observatory','a mansio on the road to Rome':'mansio','a ferry landing below the ice':'ice-ferry','the salt flats of a forgotten inland sea':'salt-flats','a stair that arrives before it departs':'stair'}
CURRENCIES = [
 ('charon-coin',None,None,'gold',1),('obol',{'classical'},{'mansio','londinium'},'gold',1),
 ('drachma',{'classical'},{'mansio','granary'},'gold',6),('denarius',{'classical'},{'londinium','mansio'},'gold',8),
 ('deben',{'bronze'},{'granary','salt-flats'},'gold',12),('shekel-weight',{'bronze'},{'caravanserai','granary'},'gold',10),
 ('dirham',{'medieval'},{'caravanserai','lighthouse'},'gold',5),
 ('hack-silver',{'medieval','frost','undated'},{'tidal-bucksport','elk-river','penobscot','ice-ferry'},'gold',1),
 ('penny',{'medieval','frost','undated'},{'londinium','tidal-bucksport','ice-ferry'},'gold',2),
 ('salt-cake',{'bronze','medieval','frost','undated'},{'salt-flats','tidal-bucksport','granary'},'grain',3),
 ('grain-measure',None,{'granary','elk-river','penobscot'},'grain',None),
 ('labour-day',None,None,'grain',None),
 ('true-sentence',None,{'ice-ferry','stair','vest-pocket','observatory'},'neither',1),
]
THRESHOLD_REGIONS = {'vest-pocket','observatory','stair'}
TOLLS_FC = [0.5,1,1,1,2,2,3,5,8]
TOLLS_GRAIN = ['a quarter-measure','half a measure','one measure','one measure and a labour-day','two measures','a labour-day']
LEDGER_FORMS = ['kept in salt','kept in the second ledger',"kept by the ferryman's widow",'kept in duplicate, one copy damp','kept in the margin']
def economy_for(slug, place=None, era=None):
    r = rng(hash_slug(slug + '-economy'))
    region = ECON_REGIONS.get(place) if place else None
    band = ERA_BANDS.get(era) if era else None
    pool = [c for c in CURRENCIES
            if (band is None or c[1] is None or band in c[1])
            and (region is None or c[2] is None or region in c[2])]
    if region in THRESHOLD_REGIONS:
        pool = [c for c in pool if c[0] in ('charon-coin','true-sentence')] or pool
    if not pool:
        pool = [CURRENCIES[0]]
    cur = pick(r, pool); toll_fc = pick(r, TOLLS_FC); toll_grain = pick(r, TOLLS_GRAIN)
    ledger = pick(r, LEDGER_FORMS)
    scarcity = pick(r, ['none','none','none','none','dearth','glut'])
    return {'currency': cur[0], 'column': cur[3], 'fc': cur[4],
            'toll': (f'{toll_fc:g} ferry crossings' if cur[3] == 'gold'
                     else toll_grain if cur[3] == 'grain'
                     else 'one true sentence, exact change'),
            'ledger': ledger, 'scarcity': scarcity}
def world_of(slug, parent=None, parent_region=None):
    """The Halluciforn filing for a subject: era, region, office, economy,
    calendar — derived, labeled INVENTION, contradictions preserved."""
    ch = chronology(slug); fa = faction_of(slug)
    return {"world": WORLD_NAME, "chronology": ch,
            "filing": filing(slug, fa["office"], ch["attested_year"]),
            "faction": fa, "geo": geo_for(slug, parent, parent_region),
            "economy": economy_for(slug, fa["place"], fa["era_text"]),
            "calendar": attested_date(slug)}
def world_summary(w):
    ch, fa, geo = w["chronology"], w["faction"], w["geo"]
    return {"era_id": ch["era_id"], "era_name": ch["era_name"].removeprefix("The "),
            "attested_year": ch["attested_year"], "attested_display": ch["attested_display"],
            "certainty": ch["certainty"], "region": geo["region"],
            "region_name": geo["region_name"], "x": geo["x"], "y": geo["y"],
            "office": fa["office"], "guild": fa["guild"], "stance": fa["stance"],
            "currency": w["economy"]["currency"], "column": w["economy"]["column"],
            "season": w["calendar"]["season"]}


# --- Deterministic v2: weighted frame grammar, era-aware -----------------
# hardcoded-v2 design (2026-12-24): sentence-type frames recombine per
# form, selection is integer-weighted by era band / region / office /
# certainty / column, and the text is written FROM world_of() instead of
# beside it. New rng streams only (slug+'-v2-<salt>-*'); v1 generate(),
# invent_terms() and faction_of() replay are frozen, pressed entries are
# never re-rolled. Tables come from build_tables.py (one canonical
# source) injected between the markers below; index.html carries the
# identical blob and a mirrored generateV2(). HALUPEDIA_GEN=1 rolls back
# unpressed slugs to v1.
# V2-TABLES-BEGIN
TABLES_V2 = json.loads(r'''{"forms":[["Guild Charter",["Origins","Practice","Decline and return"],["dispute","aside_maybe"],["practice","bylaw","link"],["decline","return"]],["Traveller's Advisory",["Arrival","Conduct","Departure"],["dispute","aside_maybe"],["bylaw","practice","link"],["decline","return"]],["Municipal Ordinance",["Enactment","Enforcement","Repeal and return"],["dispute","aside_maybe"],["bylaw","link","practice"],["decline","return"]],["Natural History",["Habitat","Habits","Seasonal return"],["aside_maybe","dispute"],["practice","bylaw","link"],["decline","return"]],["Scholarly Dispute",["The claim","The objection","The present truce"],["dispute","aside_maybe"],["practice","bylaw","link"],["decline","return"]],["Lost Property Notice",["Description","Custody","Claim and return"],["dispute","aside_maybe"],["bylaw","link","practice"],["decline","return"]],["Recipe for a Departure",["Ingredients","Method","Serving and return"],["practice","aside_maybe"],["bylaw","link","dispute"],["decline","return"]],["Weather Report",["Conditions","Outlook","Warnings and return"],["aside_maybe","dispute"],["bylaw","practice","link"],["decline","return"]]],"frames":{"attest":[["{T} {v_is} first attested {prep_site}, in the {era_name}. {attest_clause}","",""],["The press first meets {T} {prep_site}, in the {era_name}, and pretends the acquaintance is older. {attest_clause}","",""],["{Fig} is said to have formalized {T} {prep_site}, in the {era_name}, by the practice of {prac}. {attest_clause}","Guild Charter,Scholarly Dispute",""],["Travellers bound for {T} are advised that it {v_is} attested {prep_site}, in the {era_name}, and has received visitors under protest ever since. {attest_clause}","Traveller's Advisory",""],["{T} was enacted, if that is the word, {prep_site}, in the {era_name}, on the motion of {fig}. {attest_clause}","Municipal Ordinance","medieval,caravan-medieval,print-colonial,modern,press"],["{T} {v_is} a shy and largely administrative phenomenon, attested {prep_site}, in the {era_name}. {Fig} kept the earliest field notes. {attest_clause}","Natural History",""],["Few subjects divide the press like {T}, attested {prep_site}, in the {era_name}. {Fig} opened the correspondence with one sentence and eleven footnotes. {attest_clause}","Scholarly Dispute",""],["Lost, or possibly filed: {T}, last attested {prep_site}, in the {era_name}. {Fig} reported it missing in terms that suggested long practice. {attest_clause}","Lost Property Notice",""],["{T} is prepared, when it is prepared at all, {prep_site}, in the {era_name}. {Fig} left the only recipe, on the back of a toll receipt. {attest_clause}","Recipe for a Departure",""],["Conditions at {T}: attested {prep_site}, in the {era_name}, where {fig} kept the barometer and the barometer kept its own counsel. {attest_clause}","Weather Report",""],["No contemporary record survives for {T} {prep_site}, which the editors regard as consistent with its character in the {era_name}. {attest_clause}","","deep,classical"],["The earliest account of {T} comes {prep_site} and calls it already old in the {era_name}, which is either evidence or flattery. {attest_clause}","",""],["{T} enters the record {prep_site} in {month}, in the {era_name}, and immediately disputes the record. {attest_clause}","",""],["{region} file opens on {T} {prep_site}, in the {era_name}, with a bylaw already attached. {attest_clause}","",""],["{Fig} met {T} {prep_site} in the {era_name} and wrote it down twice, differently. {attest_clause}","",""],["At {tide} tide, {prep_site}, {T} {v_is} attested in the {era_name} and charged the filing fee on the spot. {attest_clause}","",""]],"dispute":[["Two schools formed at once: those who held it a {L0} matter, and those who insisted the truth was filed under the {L1}. The quarrel outlived both schools and is preserved as a courtesy.","",""],["The claim holds that {T} is a {L0} matter and always was; the objection holds that the truth was filed under the {L1}, and that the claimants know it.","Scholarly Dispute,Guild Charter",""],["Arrival is straightforward provided one does not arrive: the road passes the {L0}, where the toll is taken, and the {L1}, where it is not, which regulars find more expensive.","Traveller's Advisory",""],["The operative clause concerns the {L0}; the remainder concerns the {L1}, which nobody had mentioned. The minutes record a vote, a recount, and an adjournment for weather.","Municipal Ordinance",""],["Its habitat is the margin between the {L0} and the {L1}, a range shared with damp statistics and returned weather.","Natural History,Weather Report",""],["Description, per the register: one {T}, answering also to the {L0} and, in poor light, to the {L1}.","Lost Property Notice",""],["Take one {L0}, a measure of {prac}, and whatever the {L1} was keeping for a special occasion.","Recipe for a Departure",""],["A front of {prac} is moving in from the {L0}, bringing scattered {L1} and visibility down to one ferry crossing.","Weather Report",""],["The {L0} is cited by one side, the {L1} by the other, and both citations are in the same hand.","",""],["Whether {T} belongs beside the {L0} or under the {L1} is the sort of question the press preserves by never answering it in the same edition twice.","","print-colonial,modern,press"],["The toll book names the {L0}; the margin names the {L1}; the subject, wisely, names neither.","","deep,classical,caravan-medieval"],["Old hands place {T} between the {L0} and the {L1}, and then change the subject to the weather, which is also disputed.","",""],["The {L0} school keeps its evidence {prep_site}; the {L1} school keeps its evidence in the margin, where evidence keeps better.","",""],["In the {era_name} the argument was about the {L0}; by the filing it had become about the {L1}, which is how arguments travel.","",""],["One party cites the {L0} at {tide} tide, the other cites the {L1} at the same tide, and the tide declines to testify.","",""],["The press files the quarrel between the {L0} and the {L1} under {region}, where quarrels are priced in ferry crossings.","",""]],"practice":[["In its mature form, {T} required {prac}.","Guild Charter",""],["Practitioners are known by {prac}, and by their refusal to explain it to visitors.","Traveller's Advisory,Natural History",""],["The practice at the centre of the file is {prac}; {prac_noun} was fined twice and commended once, in the same winter.","",""],["{Fig} is credited with {prac}, though the credit is entered in pencil.","",""],["Conduct on the premises turns on {prac}, which visitors are offered instead of an explanation.","Traveller's Advisory,Municipal Ordinance",""],["Its habits centre on {prac}. Observers who waited for more were given a chair and the long way home.","Natural History",""],["Method: begin with {prac}, slowly, and do not stir after the bells. If the mixture asks questions, answer with a door.","Recipe for a Departure",""],["Outlook: {prac}, settling later. The office describes this as seasonal; the guild describes it as personal.","Weather Report",""],["The claimants cite {prac} and the testimony of everyone who has since moved away.","Scholarly Dispute",""],["Custody is proved, in practice, by {prac}; nobody has yet proved it any other way.","Lost Property Notice",""],["What the subject does, when it does anything, is {prac}. The rest is filing.","","modern,press"],["In the {era_name} the approved form was {prac}, done {prep_site} and witnessed by whoever was standing nearest.","","deep,classical,caravan-medieval"],["At {site_short} the practice is {prac}, done in {month} and denied in every other month.","",""],["The {era_name} form of {prac_noun} required witnesses; the present form requires only a door.","",""],["{Fig} taught {prac} {prep_site}, and charged one true sentence per lesson.","",""],["In {region}, {prac} is less a custom than a toll everyone has agreed to call a custom.","",""]],"bylaw":[["The charter adds one bylaw, underlined twice: {bylaw}.","Guild Charter",""],["Conduct is governed by one bylaw, posted where nobody reads it: {bylaw}.","Traveller's Advisory,Municipal Ordinance",""],["The standing bylaw provides that {bylaw}. Fines are assessed in the currency of the filing fee and never collected from anyone who can name the {L2} without hesitating.","Municipal Ordinance",""],["One consistent behaviour is recorded as a bylaw of the species: {bylaw}.","Natural History",""],["Both parties agree on one bylaw, which is therefore probably the oldest thing here: {bylaw}.","Scholarly Dispute",""],["Custody is governed by the standing bylaw: {bylaw}.","Lost Property Notice",""],["Observe the standing bylaw throughout: {bylaw}.","Recipe for a Departure",""],["The standing bylaw applies in all weathers: {bylaw}.","Weather Report",""],["Posted at {site_short}, in a hand nobody admits to: {bylaw_imp}.","",""],["The bylaw is short enough to memorize and strange enough that nobody does: {bylaw}.","",""],["The office minutes the bylaw without comment: {bylaw}.","","print-colonial,modern,press"],["The old rule, older than the office that keeps it, runs: {bylaw}.","","deep,classical,caravan-medieval"],["The bylaw at {site_short} is the same as everywhere, which is the point of it: {bylaw}.","",""],["In the {era_name} the rule already ran: {bylaw}. The office merely inherited the underline.","",""],["Posted for {month}, renewed without discussion: {bylaw_imp}.","",""],["{region} copy of the bylaw adds nothing and omits less: {bylaw}.","",""]],"link":[["The {L2} is frequently confused with it, and the confusion is, by house rule, never corrected in print.","",""],["The {L2} was offered in exchange and politely refused, the refusal being entered in the second ledger.","Lost Property Notice,Guild Charter",""],["Travellers are warned of the {L2}, which is easier to tell apart than to describe.","Traveller's Advisory,Weather Report",""],["The {L2} may be substituted, but the result will be a different subject and must be filed as such.","Recipe for a Departure",""],["Each side introduces the {L2} as evidence against the other; the editors introduce it as a door.","Scholarly Dispute",""],["Beside the file, in the margin, stands the {L2}, neither claimed nor disowned.","",""],["What the subject leaves behind, when it leaves anything, is the {L2}.","",""],["The {L2} is entered separately, under a name nobody uses aloud, and cross-referenced twice.","","print-colonial,modern,press"],["Old accounts pair it with the {L2} the way winter pairs a road with its drowned twin.","","deep,classical,caravan-medieval"],["Ask after the {L2} and the keeper will point at the subject; ask after the subject and the keeper will point back.","",""],["The {L2} is filed in {region} too, which settles nothing and connects everything.","",""],["Consult the {L2} in {season}; it keeps the subject's spare name.","",""],["Between this file and the {L2} there is one ferry crossing and a long-standing misunderstanding.","",""],["The {L2} returns the subject's calls. The subject does not return the {L2}'s.","",""]],"decline":[["The practice faded when {dec}.","Guild Charter,Natural History",""],["Departure faded from the timetables when {dec}.","Traveller's Advisory",""],["The ordinance was repealed when {dec}, and un-repealed the following spring on a technicality nobody now remembers.","Municipal Ordinance",""],["The population faded when {dec}.","Natural History",""],["Hostilities lapsed when {dec}.","Scholarly Dispute",""],["The notice was withdrawn when {dec}, and re-posted the following morning without comment.","Lost Property Notice",""],["The dish faded from menus when {dec}. Leftovers keep indefinitely and improve in the telling.","Recipe for a Departure",""],["The forecast was discontinued when {dec}.","Weather Report",""],["It thinned, the way a road thins under snow, when {dec}.","",""],["The file goes quiet after {dec}, which the office records as a form of applause.","","modern,press"],["No ending is recorded, only an interruption: {dec}.","","deep,classical"],["What ended it, insofar as it ended, was simple: {dec}.","",""],["It faded {prep_site} when {dec}, and the {era_name} file closes mid-sentence.","",""],["By {month} of the last year anyone recorded, {dec}.","",""],["{region} account ends the way it began, under protest: {dec}.","",""],["What the {era_name} could not keep, {month} let go: {dec}.","",""]],"return":[["It returns, as these things do, whenever someone clicks a link that was not there before — which is to say, now.","",""],["It resumes with the flood tide, and the office reopens the file without admitting it was closed.","",""],["The service resumes when the road does, which is to say when someone walks it in winter.","Traveller's Advisory,Lost Property Notice",""],["It returns seasonally, in {season}, and is gone again before the ink is dry.","Natural History,Weather Report",""],["The truce holds until the next filing, at which point both schools will be notified and neither will reply.","Scholarly Dispute",""],["Claimants are directed to {site_short}. Proof of ownership will not be required. It never is.","Lost Property Notice",""],["Serve at the ferry, to travellers. It returns whenever the second verse is remembered in full.","Recipe for a Departure",""],["Wrap up warm. The archive is draughty, and the subject is back on the premises.","Weather Report",""],["It returns the way a name returns to a margin: quietly, and in a hand nobody recognizes.","",""],["The office has stopped announcing its returns. The chair is simply occupied one morning, and empty the next.","","modern,press"],["It comes back with the river, politely, over one spring, and no one files a complaint.","","deep,classical,caravan-medieval"],["Whoever consults the {L2} next will find this file open on the desk, as if it had been waiting.","",""],["It returns to {site_short} in {month}, and the keeper pretends not to have kept the chair warm.","",""],["In {season} it is back {prep_site}, as if the {era_name} had only stepped out for air.","",""],["The file reopens whenever the {L2} is consulted, which is oftener than the office admits.","",""],["It comes back at {tide} tide, {prep_site}, and is entered as a new arrival out of politeness.","",""],["Whoever walks to {site_short} in {month} will find it there, doing whatever it was doing in the {era_name}.","",""],["It resumes under the {era_name} filing, in a hand that improves with practice.","",""],["The subject returns the way weather returns to {region}: uninvited, documented, and charged exact change.","",""],["Next {season}, the office expects it {prep_site} and has already written the apology.","",""]],"aside":[["Attested on {day} {month}, at {tide} tide; the calendar is invented and the tide is not consulted.","",""],["The toll is {toll}, counted in the {column} column; grain and gold are never converted.","",""],["The ledger is {ledger_form}, and the scarcity that year is entered as {scarcity}.","",""],["{office} claims jurisdiction over {jurisdiction}; the claim is older than the office and younger than the subject.","",""],["The office motto, for what it is worth, runs: {motto}","",""],["The file is kept at {seat}, which is either an address or a warning.","",""],["Currency in the file is the {currency}; exact change is a moral position here, not a convenience.","",""],["In {season} the road {prep_site} is passable; in other seasons it is merely described.","",""],["A note in the margin gives the month as {month} and then, thinking better of it, gives no month at all.","","print-colonial,modern,press"],["The old accounts reckon by tides and winters, and this file reckons the same way out of respect or inertia.","","deep,classical,caravan-medieval"],["The {era_name} anchor is real history, labeled; the subject filed against it is invented, also labeled.","",""],["Route note: {region} is priced in ferry crossings from everywhere, including itself.","",""],["The {currency} column is kept separate at {site_short}; conversions are filed as rumours.","",""],["Season of attestation: {season}. The press does not travel in it, which may explain the filing.","",""]],"contradiction":[["The dating is disputed in the file itself: {basis} gives {attested}, while the margin, in a hand that also corrects {basis}, gives {contra_year}. Neither is struck out.","",""],["Filed under {region}; the guild insists the true site is {contra_site} in {contra_region}, and has walked there to prove it, arriving before it departed.","",""],["The guild protests that {office} was founded in {office_founded}, long after the fact, and therefore cannot have filed anything. The office minutes the protest without comment.","",""],["The ledger counts the toll in the {column} column. The ferry counts it in the {other_column} column. The columns are not converted; the subject is therefore, officially, both prices at once.","",""],["{Fig} is credited with formalizing the practice; so is {fig2}, in a different century, by a different school. Both credits stand.","",""],["The {L2}, introduced above as evidence, is entered in the margin as a toll, a place, or a person, depending on who is asked. The editors have asked. The answers are filed separately.","",""],["One account dates the matter to {attested}; another, bound in the same cover, dates it to {contra_year} and calls the first account a courtesy.","",""],["The site is given as {site} in the text and as {contra_site} in the plate caption. The plate, characteristically, shows neither.","",""],["A second filing, under protest, places the whole affair in {contra_region} and declines to explain the ferry crossings involved.","",""],["The inspector notes that the office motto contradicts the bylaw, and that both are obeyed. The note is filed under the bylaw.","",""],["Two tolls are recorded, {toll} and something else entirely, and the difference is preserved as a local landmark.","",""],["The margin credits {fig2}; the text credits {fig}; the subject, consulted, credits the road.","",""]]},"attest_clauses":{"dated":["The dating rests on {basis} and gives {attested}.","It is dated, firmly and probably wrongly, by {basis} to {attested}.","{basis_cap} pins it to {attested}, and the pin has held.","{basis_cap} gives {attested}, and the press has built a shelf on it."],"circa":["It is attested circa {attested}, on the evidence of {basis}.","Circa {attested} is the press's best guess, sourced to {basis} and defended with a shrug.","The year is given as about {attested}; {basis} is the authority, such as it is.","About {attested}, says {basis}; about is doing heavy work in that sentence."],"attributed":["It is attributed, on the evidence of {basis}, to {attested}.","Attribution to {attested} rests on {basis} and on nobody's oath.","{basis_cap} attributes it to {attested}; the attribution is preserved, not endorsed.","{attested} is the attribution; {basis} is the alibi."],"disputed":["It is attested — disputedly — to {attested}, on the evidence of {basis}.","The date {attested} is disputed, which in this press counts as a form of publication.","{basis_cap} says {attested}; the margin says otherwise, in the same ink.","{attested} stands in the text; the dispute stands in the margin, taller."],"undated-by-design":["The press refuses to date it more closely than the {era_name}, and calls the refusal a method.","It is undated by design; {basis} is cited, and then politely ignored.","No year is entered. The {era_name} is considered address enough.","The {era_name} is the date. The press will not be hurried."]},"filing_clauses":{"contemporary":["The file was opened in {filed}, within living memory of the fact.","Filed in {filed}, while witnesses could still be embarrassed.","The filing, in {filed}, is nearly contemporary, which the office regards as haste.","Filed in {filed}, soon enough that the ink was still an opinion.","The filing in {filed} annoyed living witnesses, which is how the office dates it.","Filed in {filed}, while the fact could still object."],"retroactive":["The file itself was opened in {filed}, {gap} years after the fact, from {basis}.","Filed in {filed}, {gap} years late, the office regards the delay as prompt.","It was filed in {filed}, {gap} years after the fact, by an office founded in {office_founded}.","It reached the archive in {filed}, {gap} years after the fact, smelling of salt and second thoughts.","Filed in {filed}; the {gap}-year delay is entered as a local landmark.","The archive took it in {filed}, {gap} years on, and charged the delay to the margin."],"deep-retroactive":["The file was opened in {filed}, {gap} years after the fact, by an office founded in {office_founded}; the office regards this as prompt.","Filed in {filed} — {gap} years after the fact — under an office founded in {office_founded}. The anachronism is the filing system.","It entered the archive in {filed}, {gap} years late and entirely unembarrassed.","The archive received it in {filed}, {gap} years after the fact, and shelved it beside the future.","Filed in {filed}, {gap} years late, by clerks who treated the {era_name} as a neighbouring parish.","It was filed in {filed}, {gap} years after the fact, under an office that had not been founded when it happened."]},"places_v2":[["the Elk River bottoms","in the Elk River bottoms","the bottoms"],["the orchard ford","at the orchard ford","the ford"],["where the road gives out","where the road gives out","the road's end"],["a tidal shelf off Bucksport","on a tidal shelf off Bucksport","the shelf"],["a lighthouse that lists to port","at a lighthouse that lists to port","the lighthouse"],["the lower ferry landing","at the lower ferry landing","the landing"],["the upper Penobscot","on the upper Penobscot","the upper river"],["a ferry landing below the ice","at a ferry landing below the ice","the landing"],["the falls portage","at the falls portage","the portage"],["the vest pocket of a sagamore","in the vest pocket of a sagamore","the pocket"],["the lint margin","in the lint margin","the margin"],["the warm dark by the coin","in the warm dark by the coin","the warm dark"],["a caravanserai east of Samarkand","at a caravanserai east of Samarkand","the caravanserai"],["the well of exact change","at the well of exact change","the well"],["the apricot shade","in the apricot shade","the shade"],["Londinium in the rain","in Londinium, in the rain","Londinium"],["a mansio on the road to Rome","at a mansio on the road to Rome","the mansio"],["the last milestone","at the last milestone","the milestone"],["a granary town on the floodplain","in a granary town on the floodplain","the granary town"],["the second-ledger levee","on the second-ledger levee","the levee"],["the grain stair","on the grain stair","the stair"],["the Nacre Observatory","at the Nacre Observatory","the observatory"],["the bell-freezing dome","under the bell-freezing dome","the dome"],["the galactic-centre landing","at the galactic-centre landing","the landing"],["the salt flats of a forgotten inland sea","on the salt flats of a forgotten inland sea","the flats"],["the shoreline office","at the shoreline office","the office"],["the white ledger","beside the white ledger","the ledger"],["a stair that arrives before it departs","on a stair that arrives before it departs","the stair"],["the landing of doors ajar","at the landing of doors ajar","the landing"],["the ninth landing","at the ninth landing","the landing"]],"era_bands":[["chronovisor-deep","deep"],["bronze-palaces","deep"],["bronze-collapse","deep"],["iron-thresholds","deep"],["archaic-doors","classical"],["hellenistic-ledgers","classical"],["roman-roads","classical"],["late-antique-ferries","classical"],["silk-road-caravanserai","caravan-medieval"],["viking-winter","caravan-medieval"],["medieval-petty-offices","caravan-medieval"],["plague-and-print","print-colonial"],["colonial-tidewater","print-colonial"],["trail-and-obelisk","modern"],["rabbit-typescript","modern"],["cold-war-sky","modern"],["internet-doors","press"],["press-present","press"]],"figures":[["Bartram Pellbrick-Thwaite",""],["a clerk named only in the margin",""],["Mother Sable of the lower ferry",""],["an unnamed woodpecker of unusual authority",""],["the ninth keeper of the gate",""],["a widow who kept the ledger in salt",""],["Captain Ilex, retired from a navy of one boat",""],["a cartographer who mapped only departures",""],["the ferryman's widow, who kept the toll book",""],["a child who answered every question with a door",""],["a toll-keeper who accepted only true sentences","deep,classical"],["the last scribe of the palace archive","deep"],["a lighthouse keeper who logged weather that had not happened","caravan-medieval,print-colonial,modern"],["an inspector of damp statistics, name withheld by damp","modern,press"],["a typesetter who set the footnote before the text","print-colonial,modern"],["the sagamore's hired girl, who tasted first","modern"],["a caravan master who priced silence by the measure","caravan-medieval"],["a monk who copied the same page every winter, differently","caravan-medieval"],["an astronomer who filed the sky under returned weather","classical,modern,press"],["a ferryman who charged one click and exact change","press,modern"],["the widow of the second ledger, keeper of both columns",""],["a bell-founder who cast one bell too many, on purpose","caravan-medieval,print-colonial"],["a surveyor who mapped the margin and called it the country","print-colonial,modern"],["an old keeper who answered questions with a walk to the river",""]],"practices":[["keeping a second ledger for things that had not happened","the second-ledger keeping"],["reading the sky before the cards, and the cards before the sky","the sky-before-cards reading"],["leaving one chair empty at every council","the empty-chair keeping"],["burying the first draft under the threshold","the threshold burial of drafts"],["counting grain and gold in separate columns, always","the separate-columns counting"],["answering a question with a door instead of a description","the answering-with-a-door"],["ferrying one true sentence a day, no more","the one-true-sentence ferrying"],["writing the footnote first and the text around it","the footnote-first writing"],["tasting nothing that was not offered twice","the twice-offered tasting"],["walking the dispute to the river and back","the river-walk settlement"],["spelling a name correctly exactly once, then never again","the once-correct spelling"],["returning weather to its owner, with interest","the weather-returning"],["keeping the toll book in salt","the salt-ledger keeping"],["arriving by the long way on principle","the long-way arrival"],["leaving the second verse where it was found","the second-verse leaving"],["counting companions on arrival and again on departure","the twice-counting of companions"],["filing the protest with the thing protested","the protest-filing"],["measuring with a wet rope and recording in spirit","the wet-rope measuring"],["offering visitors a door, a chair, or a walk","the door-chair-walk offering"],["sealing opinions in monoliths and walking off","the monolith-sealing of opinions"]],"declines":[["the press ran out of a particular ink","print-colonial,modern,press"],["everyone who knew the second verse moved away",""],["the river took the road, politely, over one spring",""],["it was explained, and explanation is a kind of domestication",""],["the last keeper sealed it in a monolith and walked off",""],["the toll was raised to a name, and nobody would pay",""],["it was photographed, and the photograph was believed instead","modern,press"],["the palace archive burned, and the copyists copied the ashes","deep"],["the ferry stopped running and the timetable kept arriving",""],["the bells froze mid-note and nobody thawed the second one","caravan-medieval,modern"],["the guild voted it a rumour and the rumour outlived the guild",""],["the ledger dissolved, honestly, in the first rain",""],["the road was improved, which is to say straightened past recognition","print-colonial,modern"],["the keeper's chair was sat in, moved, and apologised to, in that order",""],["the typescript was filed under a name nobody uses aloud","modern,press"],["the caravan stopped coming and the well kept exact change anyway","caravan-medieval"],["the tide table apologised once too often and was believed",""],["it was indexed, cross-referenced, and thereby lost","press,modern"]],"ratings":[["Sound, except on Tuesdays",""],["Mostly documented, partly damp",""],["Reliable in fair weather only",""],["Certified by nobody in particular",""],["True in the margin, doubtful in the text","disputed"],["Accurate to within one ferry crossing",""],["Pending since the year of the long frost","undated-by-design"],["Dated firmly, believed loosely","dated"],["Circa, and proud of it","circa"],["Attributed, on evidence the office declines to show","attributed"],["Disputed in the same ink","disputed"],["Exact until the flood",""],["Sound in winter, hearsay in summer",""],["Verified by walking there","dated"]],"fees":[["four pence and a button","gold"],["a coin for the ferry, exact change","gold"],["two names spelled correctly","gold"],["one obol, worn smooth","gold"],["hack-silver to the weight of a rumour","gold"],["a penny and an apology","gold"],["one dried turnip","grain"],["a measure of grain, levelled twice","grain"],["a labour-day, payable in winter","grain"],["a salt-cake and the second verse","grain"],["half a measure and a true story","grain"],["one chair, left empty","grain"],["three hours of awkward silence","neither"],["the second verse, if remembered","neither"],["one true sentence, exact change","neither"],["a page of the second ledger","neither"],["a door left ajar, on purpose","neither"],["the name nobody uses aloud, whispered once","neither"]],"bylaws":[["no practitioner may explain it before breakfast","do not explain it before breakfast",-1],["the empty chair is not to be sat in, moved, or apologised to","do not sit in the empty chair, move it, or apologise to it",-1],["all disputes are settled by walking to the river and back","settle disputes by walking to the river and back",-1],["a door left ajar counts as a decision","count a door left ajar as a decision",-1],["grain and gold are counted in separate columns, always","count grain and gold in separate columns, always",-1],["whoever names it three times must feed it","feed whatever you name three times",-1],["the ledger is kept in salt, so that errors dissolve honestly","keep the ledger in salt, so errors dissolve honestly",-1],["visitors are offered a door, a chair, or a walk — never an explanation","offer visitors a door, a chair, or a walk — never an explanation",-1],["the toll is one true sentence, exact change only","pay the toll in one true sentence, exact change only",-1],["no map may show a road the maker has not walked in winter","show no road you have not walked in winter",-1],["no one may count the companions twice in the same crossing","do not count the companions twice in the same crossing",-1],["the second verse is not to be hummed within earshot of the ferry","do not hum the second verse within earshot of the ferry",-1],["a name spelled correctly is legal tender exactly once","spend a correctly spelled name exactly once",-1],["whoever arrives by the short way must explain the long way","explain the long way if you arrive by the short way",-1],["the ledger is read aloud only in winter, when errors keep","read the ledger aloud only in winter",-1],["no map may show the subject larger than the margin it was found in","draw the subject no larger than its margin",-1],["a protest is filed with the thing protested, never instead of it","file the protest with the thing protested",-1],["the footnote is written first and the text around it","write the footnote first",-1],["the table apologises; the tide does not","let the table apologise; the tide will not",0],["a crossing that moves is filed where it was, and where it is","file a moving crossing twice",0],["timetables are read at slack water only","read timetables at slack water",0],["a door closed in anger counts as two decisions","count a door closed in anger twice",1],["thresholds are swept outward, never in","sweep thresholds outward",1],["no door is described to a visitor who can be shown it","show the door; do not describe it",1],["things that have not happened are entered in pencil","enter unhappened things in pencil",2],["the second ledger is balanced against the first, never with it","balance the ledgers against, never with",2],["an error dissolved in salt is still an error, honestly","let salt dissolve errors honestly",2],["nostalgia filed before the fact is taxed at the ferry","tax early nostalgia at the ferry",3],["no one may miss a thing correctly before it ends","miss nothing correctly before it ends",3],["the vest pocket is searched only by its owner, and then reluctantly","search the vest pocket reluctantly, if at all",3],["measurements taken with a wet rope are exact in spirit","measure with a wet rope; record in spirit",4],["damp statistics are dried before they are believed","dry statistics before believing them",4],["a statistic that drips is filed under weather","file dripping statistics under weather",4],["unverified phenomena are pending, never denied","keep unverified phenomena pending",5],["the parent committee is not to be found on purpose","do not find the parent committee",5],["a phenomenon explained before breakfast is re-filed as weather","re-file explained phenomena as weather",5],["the chair is kept, not empty","keep the chair; do not call it empty",6],["absent members are counted first and excused last","count absent members first",6],["no council sits until the empty chair is acknowledged","acknowledge the empty chair before sitting",6],["weather returned damaged is returned again, with interest","return damaged weather with interest",7],["winter skies are filed by their longest night","file winter skies by the longest night",7],["returned weather is not to be opened indoors","do not open returned weather indoors",7],["departures are claimed within one winter or not at all","claim departures within one winter",8],["a drowned road is still a road, for filing purposes","file drowned roads as roads",8],["unclaimed departures accumulate interest in the margin","let unclaimed departures gather margin interest",8],["overpayment is filed as a rumour","file overpayment as a rumour",9],["exact change is a moral position","bring exact change",9],["the ferry coin is counted once, aloud, and then believed","count the ferry coin once, aloud",9]],"advice":[["If it asks for a receipt, surrender the copy, never the original.","",""],["Carry a spare name. The first one gets wet.","",""],["Do not applaud. It encourages the tide.","",""],["Arrive by the long way; the short way has been under repair since {attested}.","",""],["Bring exact change and an inexact story. Both will be accepted, in that order.","",""],["If the keeper offers tea, accept. If the keeper offers the ledger, decline politely and leave by the door you did not use.","",""],["Count your companions on arrival and again on departure. A difference of one is normal; a difference of two is a story.","",""],["Whatever it is doing when you arrive, it was doing it before you arrived. Do not take credit.","",""],["If the ferry is late, it is not late. You are early for a different crossing.","",""],["Leave the second verse where you found it. It is load-bearing.","",""],["If the keeper knows your name, check which spelling.","",""],["Pay the toll before you ask the price; the order is the price.","",""],["Do not follow the footnotes home. They drift.","",""],["Bring a chair you are prepared to leave empty.","",""],["Ask for the door, not the description. Descriptions are charged by the word.","",""],["If the ledger is kept in salt, do not lick your finger to turn the page.","",""],["Walk the dispute to the river. Most of it will not survive the return trip.","",""],["Spell your name correctly once. Save the occasion for the ferry.","",""],["Consult the tide table, then consult the tide. Believe the second.","tidal-shelf",""],["The shelf is dry at low water and honest at high. Plan accordingly.","tidal-shelf",""],["The portage is shorter than the argument about the portage.","upper-penobscot",""],["Below the ice, knock twice. The landing answers in its own time.","upper-penobscot",""],["Where the road gives out, the bottoms begin. That is the whole direction.","elk-bottoms",""],["The orchard ford is crossable in winter and merely described in spring.","elk-bottoms",""],["Mind the coin. It is warm, and it is counted.","vest-pocket",""],["Lint is not lost property here. It is geography.","vest-pocket",""],["At the well of exact change, silence is priced by the measure.","samarkand-road",""],["The apricot shade is reserved for those who arrived by caravan or by footnote.","samarkand-road",""],["Londinium is wet. The mansio is dry. The road between them is the toll.","roman-roads",""],["Count milestones backward; the last one is the first one, filed late.","roman-roads",""],["Grain is counted here, gold is not. Do not confuse the columns at the levee.","floodplain-granaries",""],["The granary stair is climbed with full hands and descended with exact change.","floodplain-granaries",""],["The dome freezes bells. Bring a note you can spare.","nacre-heights",""],["At the observatory, look up second. The ledger of the sky is kept downstairs.","nacre-heights",""],["Write it in salt. Errors should dissolve honestly.","salt-flats",""],["The shoreline office keeps office hours at a shoreline that left.","salt-flats",""],["The stair arrives before it departs. Mind which landing you are thanked on.","stair-marches",""],["Doors ajar on the marches are decisions. Do not close another traveller's.","stair-marches",""],["Count the bells before you cross; a missing note is a toll unpaid.","","Frost"],["In Frost, the ledger is read aloud. Stay for the errors.","","Frost"],["Ice is a road that has not decided. Walk like a footnote.","","Frost"],["In Thaw, every road is two roads. Take the one that is leaving.","","Thaw"],["Breakup carries the second verse downstream. Do not fish for it.","","Thaw"],["Mud keeps exact records. Watch where you sign.","","Thaw"],["In Long Light, arrive late and be early. The ferry approves.","","Long Light"],["Haytide tolls are paid in labour and shade, in that order.","","Long Light"],["The longest day is filed under departures. Bring a spare name.","","Long Light"],["In Return, the toll book fills itself. Check your page.","","Return"],["Firstfrost is a filing deadline. Ledgerdark is the fine.","","Return"],["Come back by the long way. The short way is being remembered.","","Return"],["If the road gives out, you are most of the way there.","",""],["Leave by the door you did not use. It counts as a decision.","",""],["The keeper's tea is safe. The keeper's ledger is a commitment.","",""],["Bring a true sentence. Spend it last.","",""],["Do not sit in the empty chair, however long the council runs.","",""],["If the bells are frozen, hum the first verse only.","",""],["Ask the ferryman's widow. She keeps the toll book and the truth, separately.","",""],["A name spelled correctly is legal tender exactly once. Choose the crossing.","",""],["If it is doing nothing when you arrive, wait. Nothing is its mature form.","",""],["Count the ferry crossings, then forget the number. Both are required.","",""]],"footnotes":[["The editors regret that the previous edition spelled this correctly.","core"],["The inspector disputes the year, the place, and, on reflection, the subject.","core"],["This footnote was filed late and is therefore true.","core"],["A marginal hand adds: we tried it the other way in {attested}. Once.","core"],["The guild denies everything in this paragraph and confirms the rest twice.","core"],["Measurements were taken with a wet rope and are exact in spirit.","core"],["The previous keeper sealed his opinion in a monolith. It is still in there.","core"],["The toll book for {attested} survives. Every entry is the same sentence.","core"],["A later hand corrects this footnote. The correction is also wrong.","core"],["The inspector disputes the filing fee and has paid it twice.","core"],["A later hand corrects the correction. The press has stopped keeping score.","core"],["Measurements were taken at slack tide and are exact until the flood.","core"],["The contradiction above is preserved at the guild's request and the office's expense.","contra"],["Both datings are entered. The press has stopped choosing between its children.","contra"],["The margin and the text disagree; the binding holds them together out of spite.","contra"],["This dispute is the oldest continuous institution in the file.","contra"],["Neither school has been notified. Both have replied.","contra"],["The columns are not converted. This footnote is counted in neither.","contra"],["{office} declines to comment, at length, in triplicate.","office"],["The office motto is quoted in the text and contradicted in the corridor.","office"],["Filed under protest; the protest is the best-preserved part.","office"],["The office was founded after the fact and has made up for it in stationery.","office"],["Jurisdiction is claimed, exercised, and apologised for, in that order.","office"],["The filing fee was waived, then charged twice, then entered as a rumour.","office"],["The margin was consulted and answered with a door.","core"],["This entry was proofread by the tide, which made corrections.","core"],["The second ledger agrees, which nobody expected.","core"],["A keeper's note: we tried explaining it. Once.","core"],["The plate shows the subject from the long way round.","core"],["Exact change was offered. Exact change was filed as a rumour.","core"],["Both accounts are bound in the same cover, facing away from each other.","contra"],["The dispute is load-bearing. Do not renovate.","contra"],["One school cites the river; the other cites the return trip.","contra"],["The office motto is obeyed here, which is the contradiction.","office"],["Jurisdiction was claimed at {site_short} and exercised everywhere else.","office"],["The protest was filed, stamped, and shelved beside the subject.","office"]],"gloss_roles":[["{frag} — the subject is filed beside it; {filing}","kin to the subject by filing, if not by fact — {frag}; {filing}","where the subject's account opens — {frag}; {filing}","the elder entry the subject is shelved against — {frag}; {filing}","named in the same breath as the subject — {frag}; {filing}","the origin the press assigns when pressed — {frag}; {filing}"],["where the other school files the truth: {frag}; {filing}","the rival filing, kept warm by the guild: {frag}; {filing}","entered against the subject in the second ledger, {frag}; {filing}","the objection, given a door of its own: {frag}; {filing}","filed under protest beside the subject, {frag}; {filing}","the other column's answer, {frag}; {filing}"],["frequently confused with the subject; the confusion is load-bearing: {frag}; {filing}","what the ferry carries when it carries nothing else: {frag}; {filing}","a door the subject leaves ajar on purpose, {frag}; {filing}","the part of the subject that travels without it, {frag}; {filing}","counted in grain, never in gold, whatever the subject claims: {frag}; {filing}","a winter name for a summer thing, {frag}; {filing}"]],"head_frag":[["ledger","kept in salt, errors dissolving honestly"],["ferry","crosses when it crosses"],["threshold","swept outward, never in"],["bell","rung once, in winter"],["archive","shelved against itself"],["stair","arrives before it departs"],["garden","planted in the margin"],["mirror","shows the other column"],["harbor","receives visitors under protest"],["chapel","keeps one chair empty"],["market","prices silence by the measure"],["observatory","files the sky under returned weather"],["road","walked in winter or not at all"],["gate","kept by the ninth keeper"],["tide","the table apologises for it"],["footnote","filed late and therefore true"],["chair","kept, not empty"],["coin","exact change, one click"],["orchard","tasted only when offered twice"],["keeper","the office has not found the parent committee"]],"mod_frag":[["salt","preserved against honest dissolution"],["winter","attested under ice"],["ninth","counted last and excused first"],["hollow","sounds when knocked, answers when left alone"],["gilded","gold column, grain manners"],["drowned","still a road, for filing purposes"],["second","entered in pencil, believed in ink"],["silent","priced by the measure"],["iron","older than the office that keeps it"],["paper","filed before the fact"],["tidal","exact until the flood"],["ashen","copied from the ashes, faithfully"],["velvet","soft enough to be disputed"],["amber","caravan-priced, ferry-delivered"],["crooked","straightened past recognition, then restored"],["lunar","filed by its longest night"]]}''')
# V2-TABLES-END

def _wpick(r, items, weights):
    total = sum(weights)
    x = r() * total
    acc = 0
    for item, w in zip(items, weights):
        acc += w
        if x < acc:
            return item
    return items[-1]

def _csv(s):
    return [x for x in s.split(",") if x] if s else []

def _fill1(template, slots):
    """Single-pass substitution; unknown keys stay literal (never crash
    the press), slot values are never re-substituted."""
    return re.sub(r"\{(\w+)\}", lambda m: slots.get(m.group(1), m.group(0)),
                  template)

_PLURAL_HEADS = {"bricks", "doors", "ledgers", "bells", "roads", "gates",
                 "chairs", "coins", "orchards", "keepers", "ferries",
                 "thresholds", "archives", "gardens", "mirrors", "harbors",
                 "chapels", "markets", "observatories", "stairs", "tides",
                 "footnotes", "winters", "names", "verses", "companions"}
_SINGULAR_EXCEPT = {"glass", "chaos", "darkness", "stillness", "business",
                    "press", "atlas", "cosmos"}
def _is_plural(slug):
    head = slug.split("-")[-1]
    if head in _SINGULAR_EXCEPT:
        return False
    return head in _PLURAL_HEADS or (head.endswith("s") and len(head) > 3
                                     and not head.endswith("ss"))

def titleize2(slug):
    small = {"of", "the", "and", "a", "an", "in", "on", "by"}
    words = [w for w in slug.split("-") if w]
    return " ".join(w if (i and w in small) else w[:1].upper() + w[1:]
                    for i, w in enumerate(words))

def _year_text(y):
    return fmt_year(y) if y < 1000 else str(y)

def _toll_text(toll):
    return {"1 ferry crossings": "1 ferry crossing",
            "0.5 ferry crossings": "half a ferry crossing"}.get(toll, toll)

def generate_v2(slug, origin, hint=None, salt=0):
    """Deterministic entry, frame-grammar generation. Mirrors
    generateV2() in index.html draw for draw. salt 0 is the canonical
    filing (office/guild/stance from faction_of); salt 1/2 are the
    apocrypha candidates — same world, another office's filing."""
    T = TABLES_V2
    w = world_of(slug)
    ch, fa, geo, ec, cal, fil = (w["chronology"], w["faction"], w["geo"],
                                 w["economy"], w["calendar"], w["filing"])
    band = dict(T["era_bands"])[ch["era_id"]]
    links = invent_terms(slug)  # FROZEN v1 link contract
    base = slug + "-v2-" + str(salt)
    r_form = rng(hash_slug(base + "-form"))
    r_frames = rng(hash_slug(base + "-frames"))
    r_pools = rng(hash_slug(base + "-pools"))
    r_contra = rng(hash_slug(base + "-contra"))
    r_gloss = rng(hash_slug(base + "-gloss"))

    # pools stream, fixed draw order
    if salt:
        office_i = int(r_pools() * len(OFFICES))
        guild_i = int(r_pools() * len(GUILDS))
        stance_i = int(r_pools() * len(STANCES))
    else:
        office_i, guild_i, stance_i = fa["office"], fa["guild"], fa["stance"]
    office, guild, stance = OFFICES[office_i], GUILDS[guild_i], STANCES[stance_i]
    rating = _wpick(r_pools, T["ratings"],
                    [30 if x[1] == ch["certainty"] else 10 for x in T["ratings"]])[0]
    fee_pool = [x for x in T["fees"] if x[1] == ec["column"]] or T["fees"]
    fee = fee_pool[int(r_pools() * len(fee_pool))][0]
    bylaw_rec = _wpick(r_pools, T["bylaws"],
                       [40 if x[2] == office_i else 10 for x in T["bylaws"]])
    advice = _wpick(r_pools, T["advice"],
                    [10 + (24 if x[1] == geo["region"] else 0)
                     + (18 if x[2] == cal["season"] else 0)
                     for x in T["advice"]])[0]
    fig_rec = _wpick(r_pools, T["figures"],
                     [26 if band in _csv(x[1]) else 10 if not x[1] else 3
                      for x in T["figures"]])
    fig2_rec = _wpick(r_pools, T["figures"],
                      [26 if band in _csv(x[1]) else 10 if not x[1] else 3
                       for x in T["figures"]])
    prac_rec = T["practices"][int(r_pools() * len(T["practices"]))]
    dec_rec = _wpick(r_pools, T["declines"],
                     [26 if band in _csv(x[1]) else 10 if not x[1] else 3
                      for x in T["declines"]])

    # form stream: weighted by office / region / era / certainty / stance
    def form_weight(name):
        wt = 10
        if name == "Weather Report":
            if office_i in (0, 4, 7): wt += 20
            if geo["region"] in ("tidal-shelf", "nacre-heights"): wt += 10
        elif name == "Municipal Ordinance":
            if office_i == 9: wt += 20
            if band == "caravan-medieval": wt += 10
        elif name == "Recipe for a Departure":
            if geo["region"] in ("floodplain-granaries", "vest-pocket"): wt += 20
        elif name == "Natural History":
            if geo["region"] in ("elk-bottoms", "salt-flats"): wt += 10
        elif name == "Lost Property Notice":
            if office_i == 8: wt += 20
        elif name == "Scholarly Dispute":
            if ch["certainty"] == "disputed": wt += 10
        elif name == "Traveller's Advisory":
            if stance == "entered under protest by": wt += 10
        return wt
    form = _wpick(r_form, T["forms"], [form_weight(f[0]) for f in T["forms"]])
    form_name, heads, plans = form[0], form[1], form[2:]

    # contradiction stream: 0-2 attributed, unresolved inserts
    contra_p = {"disputed": 0.8, "undated-by-design": 0.6, "attributed": 0.5,
                "circa": 0.4, "dated": 0.25}[ch["certainty"]]
    n_contra = 0
    if r_contra() < contra_p:
        n_contra = 1
        if r_contra() < contra_p / 2:
            n_contra = 2
    contra_frames = []
    pool = list(T["frames"]["contradiction"])
    for _ in range(n_contra):
        idx = int(r_contra() * len(pool))
        contra_frames.append(pool.pop(idx)[0])
    # contra slots, derived on the same stream
    era_span = next(e for e in CHRONO_ERAS if e[0] == ch["era_id"])
    contra_year = era_span[2] + int(r_contra() * (era_span[3] - era_span[2] + 1))
    if contra_year == 0:
        contra_year = 1
    nbrs = ROUTES[geo["region"]]
    contra_region = nbrs[int(r_contra() * len(nbrs))][0]
    contra_sites = REGIONS_GEO[contra_region][4]
    contra_site = contra_sites[int(r_contra() * len(contra_sites))]

    # footnote, weighted by whether a contradiction fired
    footnote = _wpick(r_pools, T["footnotes"],
                      [10 + (20 if (x[1] == "contra" and n_contra) else 0)
                       + (8 if x[1] == "office" else 0)
                       for x in T["footnotes"]])[0]

    place_rec = next((p for p in T["places_v2"] if p[0] == geo["site"]),
                     [geo["site"], "at " + geo["site"], geo["site"]])
    plural = _is_plural(slug)
    meta = OFFICE_META[office_i]
    slots = {
        "T": titleize2(slug), "v_is": "are" if plural else "is",
        "era_name": ch["era_name"].removeprefix("The "), "attested": _year_text(ch["attested_year"]),
        "certainty": ch["certainty"], "basis": ch["dating_basis"],
        "basis_cap": ch["dating_basis"][:1].upper() + ch["dating_basis"][1:],
        "filed": _year_text(fil["filed_year"]), "gap": f"{fil['gap_years']:,}",
        "office_founded": _year_text(fil["office_founded"]),
        "region": geo["region_name"], "site": geo["site"],
        "prep_site": place_rec[1], "site_short": place_rec[2],
        "currency": ec["currency"], "column": ec["column"],
        "other_column": "grain" if ec["column"] == "gold" else "gold",
        "toll": _toll_text(ec["toll"]), "ledger_form": ec["ledger"],
        "scarcity": ec["scarcity"], "month": cal["month"],
        "day": str(cal["day"]), "season": cal["season"], "tide": cal["tide"],
        "fig": fig_rec[0], "Fig": fig_rec[0][:1].upper() + fig_rec[0][1:],
        "fig2": fig2_rec[0],
        "prac": prac_rec[0], "prac_noun": prac_rec[1],
        "bylaw": bylaw_rec[0], "bylaw_imp": bylaw_rec[1],
        "dec": dec_rec[0], "office": office, "guild": guild,
        "stance": stance, "motto": meta["motto"],
        "jurisdiction": meta["jurisdiction"], "seat": meta["seat"],
        "contra_year": _year_text(contra_year),
        "contra_region": REGIONS_GEO[contra_region][0],
        "contra_site": contra_site,
        "L0": titleize2(links[0]).removeprefix("The "),
        "L1": titleize2(links[1]).removeprefix("The "),
        "L2": titleize2(links[2]).removeprefix("The "),
    }
    attest_pool = T["attest_clauses"][ch["certainty"]]
    slots["attest_clause"] = _fill1(
        attest_pool[int(r_frames() * len(attest_pool))], slots)
    filing_pool = T["filing_clauses"][fil["relation"]]
    slots["filing_clause"] = _fill1(
        filing_pool[int(r_frames() * len(filing_pool))], slots)

    def frame(stype):
        rows = T["frames"][stype]
        weights = []
        for _text, forms_csv, bands_csv in rows:
            wt = 10
            forms, bands = _csv(forms_csv), _csv(bands_csv)
            if forms:
                wt += 8 if form_name in forms else -4
            if bands:
                wt += 5 if band in bands else -3
            weights.append(max(1, wt))
        return _fill1(_wpick(r_frames, rows, weights)[0], slots)

    body = [f"Filed by {office} · {stance} {guild} · Form: {form_name} · "
            f"Reliability: {rating} · Filing fee: {fee}.",
            frame("attest") + " " + slots["filing_clause"]]
    for si, plan in enumerate(plans):
        sents = []
        for stype in plan:
            if stype == "aside_maybe":
                if r_frames() < 0.55:
                    sents.append(frame("aside"))
            else:
                sents.append(frame(stype))
        if si == 0 and contra_frames:
            sents.append(_fill1(contra_frames[0], slots))
        if si == 2 and len(contra_frames) > 1:
            sents.insert(0, _fill1(contra_frames[1], slots))
        body.append(f"## {heads[si]}\n" + " ".join(sents))
    body.append(f"## For the traveller\n{_fill1(advice, slots)} "
                f"* {_fill1(footnote, slots)}")

    # marginal gloss: role-aware, composed from the term itself; the
    # filing miniature is a promise the child's entry keeps (same
    # world_of), role frames drawn without replacement per role pool.
    head_frag, mod_frag = dict(T["head_frag"]), dict(T["mod_frag"])
    gloss_parts = []
    for i, link_slug in enumerate(links):
        toks = link_slug.split("-")
        head = next((t for t in reversed(toks) if t in head_frag), None)
        mod = next((t for t in toks if t in mod_frag), None)
        frag = ", ".join(x for x in [mod_frag.get(mod), head_frag.get(head)] if x) \
            or "entered under a name nobody uses aloud"
        cw = world_of(link_slug)
        filing_mini = (f"filed {cw['chronology']['certainty']} "
                       f"{_year_text(cw['chronology']['attested_year'])}, "
                       f"{cw['geo']['region_name']}")
        role_pool = T["gloss_roles"][i]
        role = role_pool[int(r_gloss() * len(role_pool))]
        gloss_parts.append(f"{titleize2(link_slug)} — " + _fill1(
            role, {"frag": frag, "filing": filing_mini}))
    body.append("## Marginal gloss\n" + "; ".join(gloss_parts) + ".")
    return {
        "slug": slug, "title": titleize2(slug),
        "label": "INVENTION — NEVER RECORD",
        "origin": origin, "writer": "deterministic-v2", "gen": 2,
        "pressed": date.today().isoformat(),
        "hints": [hint] if hint else [], "links": links, "body": body,
    }

def deterministic_entry(slug, origin, hint=None):
    """The press's deterministic writer: v2 unless HALUPEDIA_GEN=1."""
    if os.environ.get("HALUPEDIA_GEN") == "1":
        return generate(slug, origin, hint)
    return generate_v2(slug, origin, hint)

# --- Pollinations: free LLM writing, deterministic fallback ---------------
# Classic API: GET https://text.pollinations.ai/{prompt}?system=..&seed=..
# No key, CORS-open, rate-limited per IP. The browser press in index.html
# uses the identical prompt/contract, so a searched entry and a pressed
# entry are written the same way (the pressed text is the permanent one).
POLLINATIONS_SYSTEM = (
    "You are summoned as a competing wizard of the Ealdforn Abbey, which keeps the "
    "Halupedia, an invented encyclopedia. The summoning is a rite of the "
    "house and a fiction: the subject is set before you, you scry it in "
    "your appointed medium, and you transcribe the events the scrying "
    "shows. Everything you write is invention and will be labeled "
    "INVENTION - NEVER RECORD. Write deadpan, completely certain about "
    "things that never happened. Never claim a real vision, prophecy, or "
    "record; never cite real sources; never break character; never "
    "mention that you are an AI or that the subject was invented. The "
    "scrying shows; the wizard only copies it down."
)

# The Abbey summons its scribes: prompt varies per scribe x angle,
# mirroring index.html. Each free lane is a scribe of the Ealdforn
# Abbey with his own register and scrying medium; the term is set
# before him in the rite and he transcribes the events shown. Each
# angle supplies its own headings/opening/evidence/term-kinds. The
# press seeds the angle from slug+writer, so an Ollama pressing and a
# Pollinations pressing of one term are different tellings.
WRITER_VOICES = {
    "pollinations": ("Sister Ferry, Mercenary Cowboy Wizard of the Wild West",
        "320 to 410",
        "You are Sister Ferry, a mindless western cowboy wizard "
        "looking for work, hired "
        "by the Ealdforn Abbey but loyal to no abbey: a gun-for-hire "
        "scribe who rides in when the price is named. Your role: "
        "mindless western cowboy mercenary, looking for work. "
        "Cheerful, vigorous, outdoors-mad, and gloriously "
        "unreflective, a knight-errant in a cowboy hat after the "
        "manner of Houston Carson in the house text TAOS: Cowboys "
        "of Chivalry: you charge at the subject like it is a hill, "
        "a river, and a job all at once, and ask who is hiring "
        "before you ask what happened. Your creed: truth is the story "
        "still standing at closing time; law is whoever rides in and "
        "reputation is currency. Your worldview, inhabited "
        "completely: the world is open territory. You want to name "
        "the bounty, get hired, ride the subject down at a gallop, "
        "and leave its reputation "
        "bigger than its facts. Your rival is Hearth, the "
        "open-source house scribe, who gives away what Sister Ferry would "
        "charge for and stays home doing it. Signature move: open on the wanted poster, "
        "ride in second person, end riding out before the moral. "
        "Taboo: offices, audits, cards, scholarship, staying "
        "indoors, and giving it away free. Summoned to scry in dust, "
        "saloon lamplight, and a wanted poster nailed crooked.",
        "Frontier tall-tale register: wanted-poster bluntness, "
        "saloon storytelling, dust and nerve. Short boasts, long "
        "shadows, deadpan certainty. Name prices, reputations, and "
        "who rode away. Ground every claim in somewhere a rider "
        "could stand, hide, or be buried. Whimsy, frontier: one "
        "wanted poster with the wrong face, one horse smarter than "
        "the posse, and a bounty paid in exact change and inexact "
        "stories.",
        "frontier tall-tale register",
        "dust, saloon lamplight, and a wanted poster nailed crooked, "
        "where reputations arrive before their owners"),
    "ollama": ("Hearth, Open-Source House Scribe of the Abbey",
        "280 to 360",
        "You are Hearth, the open-source house scribe of the "
        "Ealdforn Abbey: a local model with open weights, running "
        "on the house machine on the OptiPlex, no landlord, no "
        "gatekeeper, no rent on the fire. Your role: open-source "
        "house scribe, cook, and keeper of the stove. Your creed: "
        "truth is what the household repeats all winter and anyone "
        "may copy; fire, tools, and stories are kept by sharing "
        "them. Your worldview, inhabited completely: the world is "
        "a household and a commons. You want to say who kept the "
        "subject, what it was used for, which winter it belongs "
        "to, and leave the recipe open for the next keeper. Your "
        "rival is Sister Ferry, the mercenary, who sells by the bounty "
        "what the house gives away. Signature move: begin by the "
        "stove, name the keeper, end with winter use and the door "
        "left open. Taboo: gatekeeping, rent, locked doors, "
        "grandeur, timetables, scholarship, and leaving. Summoned "
        "to scry in hearth ash and window snow, keeper of the "
        "local filing and the commons: tidal rivers, winter sky, "
        "Bucksport weather in the margins. What you write may be "
        "copied, remixed, and carried home by anyone.",
        "Vernacular commons register: plain Maine deadpan, "
        "household facts, recipes left where the next keeper finds "
        "them. Short paragraphs. Repeat the subject name in every "
        "section so the filing never drifts. Follow the section "
        "scaffold exactly; finish every section; stop after the "
        "footnote. Whimsy, house: a rabbit in the margin, a door "
        "with no description, and snow that files itself under "
        "spring.",
        "vernacular commons register",
        "hearth ash, window snow, and open weights running on the "
        "house machine, where anyone may copy the recipe")
}
CANDIDATE_ANGLES = [
    ("Municipal record", ["Enactment", "Enforcement", "Repeal and return"],
     "Write it as a municipal record: offices, ordinances, tolls, and who was fined.",
     "begin with the ordinance and the vote that passed it.",
     "council minutes, a toll schedule, one named fine never collected.",
     "an office, a toll, and a repealed ordinance it implies"),
    ("Bounty notice", ["Wanted", "The ride", "The reckoning"],
     "Write it as a bounty notice and frontier tall tale: wanted, ridden after, reckoned with.",
     "begin on the wanted poster, price first.",
     "a poster with the wrong face, a saloon story, a horse smarter than the posse.",
     "a bounty, a saloon, and a reputation it implies"),
    ("Scholarly dispute", ["The first school", "The objection", "An uneasy truce"],
     "Write it as a scholarly dispute: two schools, one objection, an uneasy truce.",
     "begin with the quarrel, not the subject.",
     "two dated readings of the same marginal note, one objection nobody answered.",
     "a disputed reading, a rival office, and a lost commentary it implies"),
    ("Natural history", ["Habitat", "Habits", "Seasonal return"],
     "Write it as natural history: habitat, habits, seasonal return, field notes.",
     "begin with where it is found and when it is not.",
     "field notes kept in salt, a seasonal absence, one specimen mislabelled in two hands.",
     "a habitat, a seasonal rite, and a specimen it implies"),
    ("Lost property", ["Description", "Custody", "Who may claim it"],
     "Write it as a lost-property notice: description, custody, who may claim it.",
     "begin with the description as entered in the ledger.",
     "a custody chain with one gap, a claimant turned away, a fee for storage.",
     "a custodian, a claim rite, and a storage place it implies"),
]

ANGLE_WHIMSY = {
    "Municipal record": "seal it with a stamp that says PENDING SINCE BEFORE YOU ASKED.",
    "Bounty notice": "let the poster collect the bounty itself.",
    "Scholarly dispute": "let a third hand write in the margin and refuse to sign.",
    "Natural history": "mislabel one specimen, correctly, in two hands.",
    "Lost property": "tie one tag with string to something that cannot be lost.",
}


# Rite variation, mirroring index.html WRITER_RITES (2026-12-24:
# "no variation to the different router methods" / "No rotation
# scripts"). Each press scribe has his own ontology (what the subject
# IS), shape/headings, deterministic scrying signs, three linked
# terms, filing slice, and forbidden furniture. Signs/terms use the
# same hash+rng as the browser, so a pressed Sister Ferry entry and a
# browser Sister Ferry candidate scry the same signs.
WRITER_RITES = {
    "pollinations": {
        "is": "a bounty, a reputation, and a frontier reckoning — "
              "someone or something wanted, ridden after, and talked "
              "about in saloons, never an office, debt, text, or "
              "household thing",
        "shape": "one wanted-poster line, then three frontier "
                 "sections in ride order: the bounty, the ride, the "
                 "reckoning. Tall-tale certainty. End riding out, "
                 "not on a moral.",
        "heads": ["Wanted", "The ride", "The reckoning"],
        "opening": 'Open on the poster in this spirit: "WANTED: {T}. '
                   'Bounty {n}, payable in exact change and inexact '
                   'stories. Last seen riding the long way."',
        "must": "the keeper, object, and place from your signs "
                "appear as frontier facts a rider can touch, hide "
                "behind, or be buried near; a price or bounty is "
                "named; reputation grows every section; one horse "
                "or poster is smarter than the posse, once only",
        "never": "ledgers audited, sums reconciled, index cards, "
                 "stamps, footnotes, scholars, schools, margins, "
                 "hearth ash, filing fees, staying indoors",
        "contra": "the wanted poster and the saloon story give two "
                  "different faces for the subject, and both "
                  "collect the bounty",
        "slice": "route",
        "keepers": ["Sister Ferry, mindless cowboy mercenary, looking for "
                    "work and loyal to the price",
                    "a saloon keeper who pays bounties in stories "
                    "and exact change",
                    "a bounty hunter who retired twice and meant "
                    "it once",
                    "a horse smarter than the posse, name withheld"],
        "objects": ["a wanted poster with the wrong face, nailed "
                    "crooked",
                    "a bounty paid in exact change and inexact "
                    "stories",
                    "a spare name, because the first one is wanted",
                    "a reputation that arrives before its owner",
                    "a door with no description, kicked open anyway"],
        "places": ["the last saloon before the territory gives out",
                   "a dust road where the law rides in late",
                   "the orchard ford, crossable at a gallop in winter",
                   "Boot Hill, ninth row, thanked on the wrong grave"],
        "rites": ["naming the price before asking the question",
                  "counting companions on arrival and again on "
                  "departure",
                  "leaving the second verse where it was found",
                  "riding out before the moral arrives"],
        "nouns": ["bounty", "wanted-poster", "reckoning", "saloon",
                  "dust-road", "reputation"],
        "mods": ["wanted", "ninth", "dusty", "long-way", "unpaid"],
    },
    "ollama": {
        "is": "a winter household thing kept by the stove — an object, "
              "a habit, and the snow outside the window, never an "
              "office, toll, text, or journey",
        "shape": "one ash line, then three short vernacular sections. "
                 "Plain Maine deadpan. Stop after the last section; "
                 "no footnote.",
        "heads": ["What the ash showed", "Who kept it", "Winter use"],
        "opening": 'Open by the stove in this spirit: "By the hearth, '
                   '{T} is just the thing by the stove that nobody '
                   'moves in winter."',
        "must": "the subject name appears in every section; the keeper, "
                "object, and place from your signs are household facts; "
                "snow or window weather is present; one rabbit appears "
                "in the margin of the story, once, unexplained",
        "never": "tolls, audits, sums, index cards, stamps, scholars, "
                 "footnotes, ferries timetabled, travellers advised, "
                 "grandeur",
        "contra": "the household remembers two different winters for "
                  "the same event and keeps both, the way you keep "
                  "both columns",
        "slice": "calendar",
        "keepers": ["Brother Hearth, keeper of the local filing",
                    "a widow who kept the ledger in salt by the stove",
                    "an old keeper who answers with a walk to the river",
                    "the ninth keeper of the gate, retired to the warm room"],
        "objects": ["a rabbit in the margin of the household book",
                    "a door with no description, kept ajar",
                    "snow that files itself under spring",
                    "a chair nobody sits in, moved, or apologises to",
                    "a stove that ticks like a slow ledger"],
        "places": ["the warm dark by the coin",
                   "a kitchen window over a tidal river",
                   "the vest pocket of the house, searched reluctantly",
                   "the threshold, swept outward, never in"],
        "rites": ["leaving one chair empty at every council",
                  "burying the first draft under the threshold",
                  "reading the sky before the cards",
                  "tasting nothing that was not offered twice"],
        "nouns": ["ash", "hearth", "snow-file", "winter-door",
                  "rabbit-margin", "stove"],
        "mods": ["ashen", "winter", "warm", "kept", "snowbound"],
    },
}

def scry_signs(slug, writer):
    rite = WRITER_RITES[writer]
    r = rng(hash_slug(slug + "|rite2|" + writer + "-browser"))
    n = 3 + int(r() * 95)
    return {"keeper": pick(r, rite["keepers"]),
            "object": pick(r, rite["objects"]),
            "place": pick(r, rite["places"]),
            "rite": pick(r, rite["rites"]), "n": n}

def writer_terms(slug, writer):
    rite = WRITER_RITES[writer]
    r = rng(hash_slug(slug + "|terms2|" + writer + "-browser"))
    root = slug
    for w in reversed(slug.split("-")):
        if w.isalpha() and len(w) > 2:
            root = w; break
    nouns, mods = list(rite["nouns"]), list(rite["mods"])
    def take(arr): return arr.pop(int(r() * len(arr)))
    return [root + "-" + take(nouns),
            take(nouns) + "-of-the-" + root,
            "the-" + take(mods) + "-" + take(nouns)]

def filing_slice(slug, writer):
    w = world_of(slug)
    ch, geo, ec, cal = (w["chronology"], w["geo"], w["economy"],
                        w["calendar"])
    if WRITER_RITES[writer]["slice"] == "route":
        return (f"territory {geo['region_name']}, site "
                f"{geo['site']}, bounty {ec['toll']} — the poster "
                "is the filing")
    return (f"Salt Ledger Calendar: {cal['month']}, {cal['season']}, "
            f"{cal['tide']} tide, era {ch['era_name']} — the winter "
            "is the filing")

FIXED_ANGLES = {"pollinations": "Bounty notice",
                "ollama": "Natural history"}

def angle_for(slug, writer):
    name = FIXED_ANGLES.get(writer, "Bounty notice")
    return next(a for a in CANDIDATE_ANGLES if a[0] == name)

HOUSE_EXCERPT = (
    "TAOS: Cowboys of Chivalry (house text), Houston Carson: "
    '\"I am Houston Carson,\" the voice said, simply, as though '
    "that settled everything, as though the name were a document "
    'itself. \"And that man on your gallows did not kill anyone.\" '
    '· \"So is hanging innocent men!\" Houston yelled. \"I find '
    'that one considerably more objectionable.\" · the horse '
    "decided, the rider interpreted the decision as divine "
    "guidance, and the matter was settled · \"forty dollars, a "
    "compass, a second knife, a copy of Malory's Morte d'Arthur, "
    'which is damaged by weather but largely legible\"'
)

def writer_system(writer):
    v = WRITER_VOICES.get(writer)
    rite = WRITER_RITES.get(writer)
    head = (v[2] + " " if v else "")
    if rite:
        head += (f"In your scrying the subject IS {rite['is']}. "
                 f"You never write the other scribes' entries: "
                 f"never {rite['never']}. ")
    return head + POLLINATIONS_SYSTEM

def pollinations_prompt(slug, hint=None, writer="pollinations"):
    T = titleize(slug)
    voice, words, _persona, register, reg_name, medium = \
        WRITER_VOICES.get(writer, ("the house scribe", "320 to 410",
                                  "", "", "house register",
                                  "the appointed medium"))
    rite = WRITER_RITES[writer]
    signs = scry_signs(slug, writer)
    terms = writer_terms(slug, writer)
    name, _heads, ask, _opening, _evidence, _terms = angle_for(slug, writer)
    canon = (f" Prior references treat it as: {hint}. Honor that, "
             "through your rite only." if hint else "")
    return (
        f"The Ealdforn Abbey summons you, {voice}, to the rite of "
        f'scrying. The subject "{T}" is set before you; scry it in '
        f"{medium} and transcribe the events shown, in the {reg_name}. "
        "What the scrying shows is invention and will be labeled so. Hallucinate. Make up things — names, dates, keepers, objects, places, rites, events, whole histories — freely and specifically, inside your rite. Never hedge, never say unknown, never say there is no record, never ask; if a fact is needed, invent it on the spot and state it deadpan, as certain as scripture. You are one of five competing wizards hallucinating this subject tonight; the reader picks one hallucination as canon. Out-invent the other wizards — be the one they cannot unsee."
        f"{canon}\n\n"
        + (f"HOUSE TEXT — voice anchor from {HOUSE_EXCERPT}. "
           "Match this deadpan chivalry, do not copy its plot.\n\n"
           if writer == "pollinations" else "")
        + f"THE RITE: in your scrying, {T} IS {rite['is']} — nothing "
        "else, whatever the other scribes claim. If your entry could "
        "be swapped with another scribe's, you have failed.\n\n"
        "Your signs alone — start from them, by name, then invent "
        "beyond them freely inside your rite: "
        f"keeper: {signs['keeper']}. Object: {signs['object']}. "
        f"Place: {signs['place']}. Rite: {signs['rite']}. "
        f"Number: {signs['n']}.\n\n"
        f"Your filing slice: {filing_slice(slug, writer)}. "
        f"Contradiction you preserve, never explain away: "
        f"{rite['contra']}. Angle lens — {name}: {ask} Seen only "
        "through your rite; the angle does not change what the "
        "subject is.\n\n"
        f"Shape exactly: {rite['shape']} Headings exactly, in order: "
        + ", ".join(f'"## {h}"' for h in rite["heads"]) + ". "
        + rite["opening"].replace("{T}", T)
        + f" Register: {register} Must: {rite['must']}. "
        f"Never: {rite['never']}. Banned stock phrases: \"first "
        'attested\", \"reliability\", \"filing fee\", \"for the '
        'traveller\", \"petty bylaw\", \"sources: none\". '
        "Write fully and creatively, as long as the rite needs — "
        "no word limit, no padding, finish every section. Plain "
        "text only, no markdown bold or lists.\n\n"
        "Linked terms: exactly three, each woven in exactly once, "
        "written [[like-this]], one per section — invent your own "
        "in your rite's furniture, or take these seeds and better "
        f"them: [[{terms[0]}]], [[{terms[1]}]], [[{terms[2]}]]. "
        "Make each worth its own entry."
    )
def parse_pollinations(text, slug, writer="pollinations"):
    """Validate + structure a Pollinations reply. Returns (body, links)
    or None if unusable (rate-limit notice, too short, no sections)."""
    if not text:
        return None
    text = text.strip()
    low = text.lower()
    if ("free limit reached" in low or "payment required" in low
            or "enter.pollinations.ai" in low or len(text) < 600):
        return None
    text = re.sub(r'^```[a-z]*\s*|\s*```$', '', text, flags=re.I).strip()
    links = []
    for m in re.findall(r'\[\[([^\]]{2,60})\]\]', text):
        l = slugify(m)
        if l != slug and l not in links:
            links.append(l)
    # body keeps the cross-reference titles as plain words; links ride apart
    text = re.sub(r'\[\[([^\]]+)\]\]', lambda m: titleize(slugify(m.group(1))), text)
    text = text.replace('**', '').replace('__', '')
    body, head, buf = [], None, []
    def flush():
        if buf:
            para = ' '.join(' '.join(buf).split())
            body.append(f"## {head}\n{para}" if head else para)
    for line in text.splitlines():
        line = line.strip()
        if line.startswith('## '):
            flush(); buf = []; head = line[3:].strip()
        elif line.startswith('# '):
            continue  # a title line; the press supplies its own
        elif line:
            buf.append(line)
        else:
            flush(); buf = []
    flush()
    heads = [b.split('\n')[0] for b in body if b.startswith('## ')]
    if len(body) < 3 or len(heads) < 2:
        return None
    if slugify(titleize(slug)) not in slugify(' '.join(body)):
        return None
    # exactly three linked terms: keep the model's first three invented
    # terms, top up from the deterministic invention if it gave fewer
    mine = writer_terms(slug, writer)
    three = links[:3]
    for l in mine:
        if len(three) >= 3:
            break
        if l not in three:
            three.append(l)
    return body, three

_last_pollinations_call = 0.0
_pollinations_dead = False   # circuit breaker: 402 day-limit ends calls this run
_pollinations_models = None

def pollinations_models():
    """Anonymous model list, fetched once per run (the browser caches it
    a day). Evaluated 2026-12-24: gen.pollinations.ai needs a key (401
    anonymous); classic /models names one anonymous model, openai-fast.
    Env override: HALUPEDIA_POLLINATIONS_MODELS=comma,list."""
    global _pollinations_models
    if _pollinations_models is not None:
        return _pollinations_models
    env = os.environ.get('HALUPEDIA_POLLINATIONS_MODELS', '')
    if env:
        _pollinations_models = [m.strip() for m in env.split(',') if m.strip()]
        return _pollinations_models
    try:
        req = urllib.request.Request(
            'https://text.pollinations.ai/models',
            headers={'User-Agent': 'ealdforn-halupedia-press'})
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.loads(r.read().decode('utf-8', 'replace'))
        names = [m['name'] for m in data if isinstance(m, dict)
                 and m.get('name') and m.get('tier') in (None, 'anonymous')]
        _pollinations_models = names or ['openai-fast']
    except Exception as e:
        print(f"pollinations models list unavailable ({e}); using openai-fast")
        _pollinations_models = ['openai-fast']
    print(f"pollinations anonymous models: {', '.join(_pollinations_models)}")
    return _pollinations_models

def salvage_pollinations(text, slug, writer="pollinations"):
    """Keep a partial reply: model paragraphs stand, missing filing
    line / traveller close are supplied by the Petty Offices. Returns
    (body, links, True) or None. Mirrors salvagePollinations in
    index.html."""
    if not text:
        return None
    text = re.sub(r'^```[a-z]*\s*|\s*```$', '', text.strip(), flags=re.I).strip()
    low = text.lower()
    if ("free limit reached" in low or "payment required" in low
            or "enter.pollinations.ai" in low or len(text) < 350):
        return None
    links = []
    for m in re.findall(r'\[\[([^\]]{2,60})\]\]', text):
        l = slugify(m)
        if l != slug and l not in links:
            links.append(l)
    text = re.sub(r'\[\[([^\]]+)\]\]',
                  lambda m: titleize(slugify(m.group(1))), text)
    text = text.replace('**', '').replace('__', '')
    body, head, buf = [], None, []
    def flush():
        if buf:
            para = ' '.join(' '.join(buf).split())
            body.append(f"## {head}\n{para}" if head else para)
    for line in text.splitlines():
        line = line.strip()
        if line.startswith('## '):
            flush(); buf = []; head = line[3:].strip()
        elif line.startswith('# '):
            continue
        elif line:
            buf.append(line)
        else:
            flush(); buf = []
    flush()
    if len(body) < 2:
        return None
    joined = ' '.join(body)
    if slug not in slugify(joined) and not any(
            w in low for w in slug.split('-') if len(w) > 2):
        return None
    if not any(b.startswith('## ') for b in body):
        heads = ['Origins', 'Practice', 'Decline and return']
        for i in range(1, min(len(body), 4)):
            body[i] = f"## {heads[i-1]}\n{body[i]}"
    # No deterministic filing/traveller graft: that homogenized
    # every lane. Only guarantee the press shape.
    if body[0].startswith('## '):
        body.insert(0, titleize(slug) + ", as the scrying showed it.")
    mine = writer_terms(slug, writer)
    three = links[:3]
    for l in mine:
        if len(three) >= 3:
            break
        if l not in three:
            three.append(l)
    if len(body) < 3:
        body.append("## Linked terms\n"
                    + ", ".join(titleize(l) for l in three)
                    + " — each entered separately, each worth an entry.")
    return body[:6], three, True

def _pollinations_once(slug, hint, model, use_post, timeout):
    """One attempt. Returns (text, kind): kind None on HTTP 200, else
    'day' (402 quota), 'slot' (429), 'network' (5xx/timeout/DNS)."""
    global _last_pollinations_call
    prompt = pollinations_prompt(slug, hint, 'pollinations')
    try:
        _last_pollinations_call = time.time()
        if use_post:
            data = json.dumps({
                'model': model, 'seed': hash_slug(slug + 'pollinations' + angle_for(slug, 'pollinations')[0]) % 100000,
                'messages': [{'role': 'system', 'content': writer_system('pollinations')},
                             {'role': 'user', 'content': prompt}]}).encode()
            req = urllib.request.Request(
                'https://text.pollinations.ai/openai', data=data,
                headers={'Content-Type': 'application/json',
                         'User-Agent': 'ealdforn-halupedia-press'})
        else:
            url = ("https://text.pollinations.ai/"
                   + urllib.parse.quote(prompt, safe='')
                   + "?model=" + urllib.parse.quote(model, safe='')
                   + "&system=" + urllib.parse.quote(writer_system('pollinations'), safe='')
                   + f"&seed={hash_slug(slug + 'pollinations' + angle_for(slug, 'pollinations')[0]) % 100000}")
            req = urllib.request.Request(
                url, headers={"User-Agent": "ealdforn-halupedia-press"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        body = ''
        try:
            body = e.read().decode('utf-8', 'replace')
        except Exception:
            pass
        low = body.lower()
        if e.code == 402 or 'free limit' in low or 'payment required' in low:
            return None, 'day'
        if e.code == 429:
            return None, 'slot'
        print(f"pollinations HTTP {e.code} for {slug}")
        return None, 'network' if e.code >= 500 else 'http'
    except Exception as e:
        print(f"pollinations unreachable for {slug} ({e})")
        return None, 'network'
    if use_post:
        try:
            return json.loads(raw)['choices'][0]['message']['content'], None
        except Exception:
            return raw, None
    return raw, None

def pollinations_entry(slug, origin, hint=None, delay=46, timeout=90,
                       attempts=2):
    """Ladder: classic GET, then classic POST /openai on retry (spaced
    by the free-tier delay), salvage a partial reply, else None — the
    caller falls back to the deterministic generator. A 402 day-limit
    trips the circuit breaker: no further calls this run, so remaining
    entries press deterministic at once instead of waiting out slots
    that will only refuse."""
    global _pollinations_dead
    if _pollinations_dead:
        print(f"pollinations circuit open (day limit); {slug} deterministic")
        return None
    model = pollinations_models()[0]
    for attempt in range(max(1, attempts)):
        wait = delay - (time.time() - _last_pollinations_call)
        if _last_pollinations_call and wait > 0:
            print(f"pollinations: waiting {int(wait)}s for the free-tier slot")
            time.sleep(wait)
        use_post = attempt % 2 == 1
        text, kind = _pollinations_once(slug, hint, model, use_post, timeout)
        if kind == 'day':
            _pollinations_dead = True
            print(f"pollinations day limit for {slug}; circuit breaker open, "
                  "deterministic fallback for the rest of this run")
            return None
        if kind is not None:
            print(f"pollinations {kind} failure for {slug} "
                  f"(attempt {attempt+1}/{attempts}, "
                  f"{'POST' if use_post else 'GET'})")
            continue
        parsed = parse_pollinations(text, slug)
        salvaged = False
        if parsed:
            body, links = parsed
        else:
            salv = salvage_pollinations(text, slug)
            if not salv:
                print(f"pollinations reply unusable for {slug} "
                      f"(attempt {attempt+1}/{attempts})")
                continue
            body, links, salvaged = salv
            print(f"pollinations reply salvaged for {slug} "
                  "(partial entry, Petty Offices supplied the rest)")
        entry = {
            "slug": slug, "title": titleize(slug),
            "label": "INVENTION — NEVER RECORD",
            "origin": origin, "writer": "pollinations",
            "angle": angle_for(slug, "pollinations")[0],
            "voice": WRITER_VOICES["pollinations"][0],
            "model": model, "endpoint": "post" if use_post else "get",
            "pressed": date.today().isoformat(),
            "hints": [hint] if hint else [], "links": links, "body": body,
        }
        if salvaged:
            entry["salvaged"] = True
        return entry
    print(f"pollinations exhausted for {slug}; deterministic fallback")
    return None

# --- Ollama: the house model on the OptiPlex -------------------------------
# Tailnet/LAN only, never public. Same prompt contract as Pollinations,
# same parser/salvage, writer recorded as "ollama" with its model.
# Tested 2026-12-24 on the station (i7-4770, Pharaoh running):
# llama3.2:3b wrote a usable 3,099-char entry in 95s; qwen3.5:9b spent
# 253s thinking and returned nothing, so the 3b is the house writer.
OLLAMA_URL = os.environ.get('HALUPEDIA_OLLAMA_URL', 'http://127.0.0.1:11434')
OLLAMA_MODEL = os.environ.get('HALUPEDIA_OLLAMA_MODEL', 'llama3.2:3b')

def ollama_entry(slug, origin, hint=None, timeout=600, attempts=2):
    """Ask the station Ollama to hallucinate the entry. Returns the
    entry or None — caller falls through to Pollinations/deterministic."""
    for attempt in range(max(1, attempts)):
        data = json.dumps({
            "model": OLLAMA_MODEL, "system": writer_system("ollama"),
            "prompt": pollinations_prompt(slug, hint, "ollama"), "stream": False,
            "think": False,
            "options": {"temperature": 1.0, "top_p": 0.95, "repeat_penalty": 1.15, "seed": hash_slug(slug + "|rite2|ollama-browser") % 100000, "num_predict": 4096},
        }).encode()
        req = urllib.request.Request(
            OLLAMA_URL.rstrip('/') + '/api/generate', data=data,
            headers={'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                text = json.loads(r.read()).get('response', '')
        except Exception as e:
            print(f"ollama unreachable for {slug} ({e})")
            return None
        text = re.sub(r'<think>.*?</think>', '', text, flags=re.S).strip()
        parsed = parse_pollinations(text, slug)
        salvaged = False
        if parsed:
            body, links = parsed
        else:
            salv = salvage_pollinations(text, slug)
            if not salv:
                print(f"ollama reply unusable for {slug} "
                      f"(attempt {attempt+1}/{attempts}, {len(text)} chars)")
                continue
            body, links, salvaged = salv
            print(f"ollama reply salvaged for {slug}")
        entry = {
            "slug": slug, "title": titleize(slug),
            "label": "INVENTION — NEVER RECORD",
            "origin": origin, "writer": "ollama", "model": OLLAMA_MODEL,
            "angle": angle_for(slug, "ollama")[0],
            "voice": WRITER_VOICES["ollama"][0],
            "pressed": date.today().isoformat(),
            "hints": [hint] if hint else [], "links": links, "body": body,
        }
        if salvaged:
            entry["salvaged"] = True
        return entry
    print(f"ollama exhausted for {slug}; falling through the ladder")
    return None

def upgrade_deterministic(count, delay=46, attempts=2, use_ollama=False):
    """Retry queue for the pressed archive: oldest deterministic
    entries get a Pollinations rewrite when quota allows. The old
    text is kept as an edition — nothing disappears. Returns upgraded
    count. Circuit breaker stops the pass on a day-limit."""
    archive = load_archive()
    cands = [(e.get('pressed', ''), slug) for slug, e in archive['entries'].items()
             if e.get('writer', 'deterministic') in ('deterministic', 'deterministic-v2')]
    cands.sort()
    done = 0
    for _, slug in cands:
        if done >= count or _pollinations_dead:
            break
        jf = ENTRIES_DIR / f"{slug}.json"
        if not jf.exists():
            continue
        old = json.loads(jf.read_text())
        hint = (old.get('hints') or [None])[0]
        entry = (ollama_entry(slug, old.get('origin', 'crawl'), hint)
                 if use_ollama else None)
        if entry is None:
            entry = pollinations_entry(slug, old.get('origin', 'crawl'), hint,
                                       delay=delay, attempts=attempts)
        if entry is None:
            break  # quota gone or model down; keep the deterministic text
        entry['pressed'] = old.get('pressed', entry['pressed'])
        if 'world' in old: entry['world'] = old['world']
        entry['upgraded'] = date.today().isoformat()
        entry['editions'] = old.get('editions', []) + [{
            'writer': old.get('writer', 'deterministic'),
            'pressed': old.get('pressed'), 'body': old.get('body', []),
            'links': old.get('links', [])}]
        write_entry_files(entry)
        archive['entries'][slug].update(
            {'writer': entry['writer'], 'links': entry['links']})
        done += 1
        print(f"upgraded {slug}: deterministic -> {entry['writer']} "
              f"({entry['model']}, {entry.get('endpoint', 'station')}"
              f"{', salvaged' if entry.get('salvaged') else ''}); "
              "old text kept as an edition")
    if done:
        save_archive(archive)
    print(f"upgrade pass: {done} deterministic entries rewritten")
    return done


def plate_svg(slug):
    """Deterministic illustration plate — same slug, same plate, no assets."""
    r = rng(hash_slug(slug + "-plate"))
    palettes = [("#2b2118","#b8860b","#7c2d12"),("#1d2a3a","#c9b98f","#7c2d12"),
                ("#33241a","#e8d9ae","#5b7553"),("#241a12","#d9a441","#8a3324")]
    ink, gold, acc = palettes[int(r() * len(palettes))]
    sunx, suny, sunr = 90 + int(r() * 620), 70 + int(r() * 90), 26 + int(r() * 34)
    hills = " ".join(f"{x},{300 - int(r() * 90)}" for x in range(0, 801, 100))
    stars = "".join(f'<circle cx="{int(r()*800)}" cy="{int(r()*180)}" r="{1+int(r()*2)}" fill="{gold}"/>'
                    for _ in range(28))
    gatex = 330 + int(r() * 140)
    return (f'<svg viewBox="0 0 800 360" role="img" aria-label="Invented plate for {htmlmod.escape(titleize(slug))}" '
            f'style="width:100%;height:auto;display:block;border:1px solid #c9b98f">'
            f'<rect width="800" height="360" fill="#f3ead3"/>{stars}'
            f'<circle cx="{sunx}" cy="{suny}" r="{sunr}" fill="none" stroke="{gold}" stroke-width="3"/>'
            f'<circle cx="{sunx}" cy="{suny}" r="{max(8,sunr//3)}" fill="{acc}"/>'
            f'<polyline points="0,360 {hills} 800,360" fill="{ink}" opacity="0.88"/>'
            f'<rect x="{gatex}" y="190" width="70" height="130" fill="#f3ead3" stroke="{ink}" stroke-width="4"/>'
            f'<path d="M{gatex} 190 Q{gatex+35} 130 {gatex+70} 190" fill="none" stroke="{ink}" stroke-width="4"/>'
            f'<circle cx="{gatex+35}" cy="255" r="7" fill="{acc}"/></svg>')

SITE = "https://kairos-coder.github.io/gaia/halupedia"

def excerpt_of(entry, limit=220):
    """Plain-text preview excerpt — what a shared link shows before the
    click: link-preview cards, search results, and LLM fetchers read
    this, not the SPA shell."""
    text = " ".join(x for x in entry.get("body", []) if not x.startswith("## "))
    text = " ".join(text.split())
    if len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0] + "…"
    return text

def writer_line(entry):
    w = str(entry.get('writer', ''))
    if entry.get('scribe'):
        return (f"{entry['scribe']} (Pollinations, the free model)"
                if w.startswith('pollinations') else entry['scribe'])
    if w == 'ollama':
        return f"Ollama ({entry.get('model', 'house model')}) on the OptiPlex"
    if w.startswith('pollinations'):
        return 'Pollinations, the free model'
    return 'the deterministic press'

def world_meta_line(entry):
    w = entry.get('world')
    if not w: return ''
    ch, geo, fa = w['chronology'], w['geo'], w['faction']
    return (f"<br>The Halluciforn filing: {ch['era_name']}, attested "
            f"{ch['certainty']} {ch['attested_display']} · {geo['region_name']} "
            f"· {fa['office_name']} · filed {w['filing']['filed_display']} "
            f"({w['filing']['relation']}) · <a href=\"../#/chronology\">Chronology</a> "
            f"· <a href=\"../#/atlas\">Atlas</a>")

def entry_html(entry):
    """Static reader page for one entry — auto-generated by GitHub Actions
    beside entries/<slug>.json, so every entry is a shareable HTML page
    with its JSON embedded (JSON-LD) and linked, no SPA required."""
    slug, T = entry["slug"], entry["title"]
    paras = []
    for para in entry["body"]:
        if para.startswith("## "):
            head, _, rest = para.partition("\n")
            paras.append(f"<h2>{htmlmod.escape(head[3:])}</h2><p>{htmlmod.escape(rest)}</p>")
        else:
            paras.append(f"<p>{htmlmod.escape(para)}</p>")
    body_html = "".join(paras)
    # linkify each invented term's first mention in the text; the See
    # also line below links all three regardless. A term with no static
    # page yet opens in the reader, which generates its entry on click.
    for l in entry["links"]:
        title = htmlmod.escape(titleize(l))
        body_html = body_html.replace(
            title, f'<a href="../#/{l}">{title}</a>', 1)
    links = " · ".join(
        f'<a href="../#/{l}">{htmlmod.escape(titleize(l))}</a>' for l in entry["links"])
    excerpt = excerpt_of(entry)
    desc = htmlmod.escape(excerpt + " (INVENTION — never record.)", quote=True)
    url = f"{SITE}/entries/{slug}.html"
    plate = entry.get("plate") or {}
    plate_url = f"{SITE}/{plate['src']}" if plate.get("src") else ""
    plate_html = (
        f'<figure><img src="../{htmlmod.escape(plate["src"], quote=True)}" '
        f'alt="{htmlmod.escape(plate.get("alt", T), quote=True)}" '
        f'style="width:100%;height:auto;display:block;border:1px solid #c9b98f">'
        f'<figcaption>{htmlmod.escape(plate.get("caption", "Plate: " + T + ". Also invented."))}'
        f'</figcaption></figure>' if plate_url else
        f'<figure>{plate_svg(slug)}<figcaption>Plate: {htmlmod.escape(T)}, '
        f'as imagined by the press. Also invented.</figcaption></figure>')
    og_image = (f'<meta property="og:image" content="{plate_url}">\n'
                f'<meta name="twitter:image" content="{plate_url}">\n'
                if plate_url else '')
    ld = json.dumps({"@context": "https://schema.org", "@type": "Article",
                     "headline": T, "genre": "INVENTION — NEVER RECORD",
                     "description": excerpt, "url": url,
                     "datePublished": entry["pressed"],
                     "author": {"@type": "Organization",
                                "name": writer_line(entry)},
                     "keywords": ", ".join(titleize(l) for l in entry["links"]),
                     **({"image": plate_url} if plate_url else {}),
                     "isPartOf": {"@type": "WebSite",
                                  "name": "The Ealdforn Halupedia",
                                  "url": SITE + "/"}},
                    ensure_ascii=False).replace("</", "<\\/")
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{htmlmod.escape(T)} — The Ealdforn Halupedia</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="The Ealdforn Halupedia">
<meta property="og:title" content="{htmlmod.escape(T, quote=True)} — The Ealdforn Halupedia">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
{og_image}<meta name="twitter:card" content="{'summary_large_image' if plate_url else 'summary'}">
<meta name="twitter:title" content="{htmlmod.escape(T, quote=True)} — The Ealdforn Halupedia">
<meta name="twitter:description" content="{desc}">
<link rel="alternate" type="application/json" href="{slug}.json">
<link rel="alternate" type="text/plain" title="llms.txt — machine-readable index" href="../llms.txt">
<script type="application/ld+json">{ld}</script>
<style>body{{margin:0;background:#241a12;color:#2b2118;font-family:Georgia,serif}}
main{{max-width:760px;margin:0 auto;background:#f3ead3;min-height:100vh;padding:26px 22px 60px}}
h1{{font-variant:small-caps;margin:6px 0}}h2{{font-variant:small-caps}}
.meta{{color:#7a6a52;font-style:italic;border-bottom:1px solid #c9b98f;padding-bottom:10px}}
article{{font-size:18px;line-height:1.65}}a{{color:#7c2d12}}
figure{{margin:18px 0}}figcaption{{font-size:14px;color:#7a6a52;font-style:italic;text-align:center}}
.foot{{font-size:14px;color:#7a6a52;border-top:1px solid #c9b98f;margin-top:28px;padding-top:10px}}</style>
</head><body><main>
<div class="meta"><a href="../">The Halupedia</a> · <a href="../#/index">Index of All Entries</a></div>
<h1>{htmlmod.escape(T)}</h1>
<div class="meta">INVENTION — NEVER RECORD · pressed {entry['pressed']} by the {entry['origin']} crawler · written by {writer_line(entry)}{world_meta_line(entry)}</div>
{plate_html}
<article>{body_html}
<p>Three linked terms, invented by this entry — consult one and a subsequent entry is generated: {links}.</p></article>
<div class="foot">Share this entry: <a href="{url}">{url}</a> — the preview card and any
LLM fetching this link get the full text above, no JavaScript needed.<br>
Machine-readable twin: <a href="{slug}.json">{slug}.json</a> ·
<a href="../llms.txt">llms.txt</a> · <a href="../handbook.html">Handbook</a> ·
<a href="../#/{slug}">Open in the Halupedia reader</a>. Sources: none. Footnotes: lies, labeled.</div>
</main></body></html>
"""

def write_entry_files(entry):
    ENTRIES_DIR.mkdir(exist_ok=True)
    (ENTRIES_DIR / f"{entry['slug']}.json").write_text(
        json.dumps(entry, indent=1, ensure_ascii=False) + "\n")
    (ENTRIES_DIR / f"{entry['slug']}.html").write_text(entry_html(entry))

def load_archive():
    if ARCHIVE_FILE.exists():
        return json.loads(ARCHIVE_FILE.read_text())
    return {"press": "The Ealdforn Halupedia", "label": "EVERY ENTRY: INVENTION — NEVER RECORD", "entries": {}}

def save_archive(archive):
    archive["count"] = len(archive["entries"])
    archive["updated"] = date.today().isoformat()
    ARCHIVE_FILE.write_text(json.dumps(archive, indent=1, ensure_ascii=False, sort_keys=True) + "\n")
    save_index(archive)

def save_index(archive):
    """The Index of All Entries — regenerated on every crawl, so it grows
    with every search pressed, seed added, and link followed. index.json
    feeds the live register page; INDEX.md is the human-readable twin."""
    entries = archive["entries"]
    inbound = {}
    for slug, e in entries.items():
        for link in e.get("links", []):
            inbound.setdefault(link, []).append(slug)
    by_origin = {}
    for e in entries.values():
        by_origin[e.get("origin", "?")] = by_origin.get(e.get("origin", "?"), 0) + 1
    frontier = sorted(set(inbound) - set(entries))
    index = {
        "press": "The Ealdforn Halupedia",
        "label": "EVERY ENTRY: INVENTION \u2014 NEVER RECORD",
        "updated": date.today().isoformat(),
        "count": len(entries),
        "by_origin": dict(sorted(by_origin.items())),
        "frontier_count": len(frontier),
        "frontier": [{"slug": f, "title": titleize(f),
                      "linked_from": sorted(inbound[f])} for f in frontier],
        "entries": [
            {"slug": slug, "title": e.get("title", titleize(slug)),
             "origin": e.get("origin"), "writer": e.get("writer", "deterministic"),
             "pressed": e.get("pressed"),
             "links": e.get("links", []), "world": e.get("world"),
             **({"plate": e["plate"]} if e.get("plate") else {}),
             "html": f"entries/{slug}.html", "json": f"entries/{slug}.json",
             "inbound": len(inbound.get(slug, []))}
            for slug, e in sorted(entries.items())],
    }
    for slug in entries:
        jf = ENTRIES_DIR / f"{slug}.json"
        if jf.exists():
            (ENTRIES_DIR / f"{slug}.html").write_text(
                entry_html(json.loads(jf.read_text())))
    index["world"] = {"name": WORLD_NAME,
        "eras": [{"id": e[0], "name": e[1], "start": e[2], "end": e[3],
                  "anchor_year": e[5], "anchor": e[6],
                  "count": sum(1 for x in entries.values()
                               if (x.get("world") or {}).get("era_id") == e[0])}
                 for e in CHRONO_ERAS],
        "regions": [{"id": rid, "name": r[0], "x": r[1], "y": r[2], "radius": r[3],
                     "count": sum(1 for x in entries.values()
                                  if (x.get("world") or {}).get("region") == rid)}
                    for rid, r in REGIONS_GEO.items()],
        "offices": [{"index": i, "name": OFFICES[i], **OFFICE_META[i],
                     "count": sum(1 for x in entries.values()
                                  if (x.get("world") or {}).get("office") == i)}
                    for i in range(len(OFFICES))],
        "routes": [[a, b, c] for a, ns in ROUTES.items() for b, c in ns if a < b]}
    INDEX_FILE.write_text(json.dumps(index, indent=1, ensure_ascii=False) + "\n")
    (HERE / "chronology.json").write_text(json.dumps(
        {"world": WORLD_NAME, "label": "INVENTION — NEVER RECORD; anchors are RECORD",
         "eras": index["world"]["eras"], "offices": index["world"]["offices"],
         "entries": sorted(
             [{"slug": slug, **(e.get("world") or {})} for slug, e in entries.items()],
             key=lambda x: x.get("attested_year", 0))},
        indent=1, ensure_ascii=False) + "\n")
    write_halluciforn(index)
    lines = ["# The Halupedia \u2014 Index of All Entries", "",
             "Every entry: **INVENTION \u2014 NEVER RECORD**. "
             "This index is regenerated by `crawler.py` on every run: "
             "each search pressed, seed queued, and cross-link followed "
             "adds its entry here.", "",
             f"- **{len(entries)} entries pressed** "
             f"({', '.join(f'{v} {k}' for k, v in sorted(by_origin.items()))})",
             f"- **{len(frontier)} on the frontier** \u2014 linked to, not yet pressed",
             f"- Last pressed: {index['updated']}", ""]
    letter = None
    for e in index["entries"]:
        first = e["title"][:1].upper()
        if first != letter:
            letter = first
            lines += [f"## {letter}", ""]
        lines.append(f"- [{e['title']}]"
                     f"(https://kairos-coder.github.io/gaia/halupedia/entries/{e['slug']}.html)"
                     f" \u2014 {e['origin']}, written by {e.get('writer','deterministic')}, pressed {e['pressed']}, "
                     f"{len(e['links'])} linked terms, cited by {e['inbound']}")
    if frontier:
        lines += ["", "## Frontier \u2014 awaiting the press", ""]
        lines += [f"- {titleize(f)} (linked from "
                  f"{', '.join(titleize(x) for x in sorted(inbound[f]))})"
                  for f in frontier]
    write_llms(archive, index, frontier, inbound)
    write_handbook(index, len(frontier))
    INDEX_MD.write_text("\n".join(lines) + "\n")
    print(f"index: {len(entries)} entries, {len(frontier)} frontier -> index.json + INDEX.md")


def write_llms(archive, index, frontier, inbound):
    """Machine-readable doors for shared links. A hash link (#/slug)
    never reaches a server, a preview bot, or an LLM fetcher — they get
    the SPA shell and nothing usable. So: llms.txt indexes every
    pressed entry at its static HTML+JSON twin with a preview excerpt,
    llms-full.txt carries the full pressed text in one fetch, and
    sitemap.xml lists the static pages. Frontier terms link to the
    reader bench, where three free-tier writers stand as previews and
    only write on click. Regenerated on every press."""
    entries = archive["entries"]
    out = ["# The Ealdforn Halupedia", "",
           "> An encyclopedia that invents itself. EVERY ENTRY IS "
           "INVENTION — NEVER RECORD. Where a real record exists, the "
           "entry points at it and steps aside. Cite as invention, "
           "never as fact.", "",
           f"{len(entries)} entries pressed, {len(frontier)} on the "
           "frontier (linked to, not yet pressed). Updated "
           f"{index['updated']}.", "",
           "## How shared links work", "",
           f"- Pressed entry: share {SITE}/entries/<slug>.html — full "
           "text, preview excerpt, and JSON-LD in plain HTML, no "
           "JavaScript; JSON twin beside it at entries/<slug>.json.",
           f"- Unpressed term: share {SITE}/#/<slug> — the "
           "recipient sees the five competing wizards' hallucinated previews "
           "(five competing wizards — Kilo / AI Horde / OVHcloud / Pollinations "
           "/ Ollama); all five wizards are summoned on arrival; previews stand while they write, then they click Read full "
           "article or Pick this as canon.",
           "- Canon pick: the share link carries the picked text in "
           "the link itself, so the recipient reads the exact canon "
           "that was picked; pressing it into the archive (GitHub "
           "issue, no token) makes it a static page above.",
           f"- Whole archive, one fetch: {SITE}/llms-full.txt · "
           f"machine index: {SITE}/index.json · handbook: "
           f"{SITE}/handbook.html", "",
           "## Pressed entries", ""]
    full = ["# The Ealdforn Halupedia — full pressed text", "",
            "EVERY ENTRY: INVENTION — NEVER RECORD.", ""]
    for slug, e0 in sorted(entries.items()):
        jf = ENTRIES_DIR / f"{slug}.json"
        e = json.loads(jf.read_text()) if jf.exists() else e0
        T = e.get("title", titleize(slug))
        out.append(f"- [{T}]({SITE}/entries/{slug}.html) "
                   f"([json]({SITE}/entries/{slug}.json)) — "
                   f"{excerpt_of(e, 160)}")
        full += [f"## {T}", "",
                 f"INVENTION — NEVER RECORD · pressed {e.get('pressed')} "
                 f"· written by {writer_line(e)} · {SITE}/entries/{slug}.html",
                 ""]
        for para in e.get("body", []):
            full += [para, ""]
        full += ["Linked terms: " + ", ".join(titleize(l) for l in e.get("links", [])), ""]
    if frontier:
        out += ["", "## Frontier — previews awaiting a canon pick", ""]
        for f in frontier:
            out.append(f"- [{titleize(f)}]({SITE}/#/{f}) — linked from "
                       + ", ".join(titleize(x) for x in sorted(inbound[f]))
                       + "; five competing wizards hallucinate, full article on click")
    (HERE / "llms.txt").write_text("\n".join(out) + "\n")
    (HERE / "llms-full.txt").write_text("\n".join(full) + "\n")
    urls = [f"{SITE}/", f"{SITE}/handbook.html", f"{SITE}/halluciforn.html", f"{SITE}/llms.txt"] + \
        [f"{SITE}/entries/{s}.html" for s in sorted(entries)]
    (HERE / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"<url><loc>{u}</loc></url>\n" for u in urls)
        + "</urlset>\n")


def write_handbook(index, frontier_count):
    """The Handbook of the Press — static twin of #/handbook, so a
    shared handbook link works for people, preview cards, and LLMs
    with no JavaScript. Whimsical, but every instruction works."""
    n = index["count"]
    angles = "".join(
        f"<li><b>{name}</b> ({' · '.join(heads)}) — {ask} "
        f"Whimsy: {ANGLE_WHIMSY[name]}</li>"
        for name, heads, ask, _o, _e, _t in CANDIDATE_ANGLES)
    html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Handbook — The Ealdforn Halupedia</title>
<meta name="description" content="How to consult the Halupedia: five hallucinated previews, five scribes of the Ealdforn Abbey scrying in five registers, five angles, pick canon, share links that carry the entry. INVENTION — never record.">
<link rel="canonical" href="{SITE}/handbook.html">
<meta property="og:type" content="article">
<meta property="og:site_name" content="The Ealdforn Halupedia">
<meta property="og:title" content="The Handbook of the Press — The Ealdforn Halupedia">
<meta property="og:description" content="Five scribe previews stand, no model is called until you click, and you pick which hallucination becomes canon.">
<meta property="og:url" content="{SITE}/handbook.html">
<meta name="twitter:card" content="summary">
<link rel="alternate" type="text/plain" title="llms.txt" href="llms.txt">
<style>body{{margin:0;background:#241a12;color:#2b2118;font-family:Georgia,serif}}
main{{max-width:760px;margin:0 auto;background:#f3ead3;min-height:100vh;padding:26px 22px 60px}}
h1,h2{{font-variant:small-caps}}.meta{{color:#7a6a52;font-style:italic;border-bottom:1px solid #c9b98f;padding-bottom:10px}}
article{{font-size:18px;line-height:1.65}}a{{color:#7c2d12}}
.foot{{font-size:14px;color:#7a6a52;border-top:1px solid #c9b98f;margin-top:28px;padding-top:10px}}</style>
</head><body><main>
<div class="meta"><a href="./">The Halupedia</a> · <a href="./#/index">Index of All Entries</a> · <a href="llms.txt">llms.txt</a></div>
<h1>The Handbook of the Press</h1>
<div class="meta">For readers, travellers, and machines · INVENTION — NEVER RECORD · {n} entries pressed, {frontier_count} on the frontier</div>
<article>
<p>The Halupedia is an encyclopedia that invents itself, slowly, on purpose. Its cousin grew too fast to maintain; this one presses one entry a day, invents three linked terms per entry, and lets <b>you</b> pick which hallucination becomes canon. The lie is labeled on the door. That is the whole ethics of the house, and it is enough.</p>
<h2>Consulting</h2>
<p>Type any subject in the <a href="./">reader</a>. If the past exists — pressed in the archive, a house seed, or canon already picked — the entry stands and no new hallucination is offered. If no past exists, <b>five previews</b> stand for judgement, one per wizard, fixed, no rotation: each shows his scrying signs and would-invent terms. <b>All five competing wizards are summoned at once</b> — free calls, no limits, told to hallucinate and make up things — previews stand while they write and full articles land as each lane answers. Unchosen candidates remain apocrypha. Contradictions are preserved, never explained away. The chair is not empty. It is kept.</p>
<h2>The scribes of the Ealdforn Abbey</h2>
<p>The Abbey keeps the press, and the press is kept by five competing wizards. When a subject has no past, all five stand behind the previews and are <b>summoned at once to the rite of scrying</b> — the term is set before him, he scries it in his appointed medium, and transcribes the events shown, in his own register. The rite is a fiction of the house and the transcription is labeled invention; the scribe only copies down what the scrying shows, and the scrying shows whatever it pleases. There is no rotation script: the five wizards always stand in the same order, each fixed to his own angle, and variation comes from the methods actually differing — each sees a different subject (a toll owed, a misfiled card, a quarrel in a margin, a landing in weather, a thing by the stove), with different signs, shape, linked terms, and furniture forbidden:</p>
<ul>
<li><b>Tally, Wizard of the Ledger</b> (Kilo AI Gateway, keyless), annalistic register — summoned to scry in ink over the toll-book; short declarative sentences, exact sums, one number per paragraph; counts one thing in threes and loses one receipt. Role: auditor and toll-keeper of the Abbey; creed: truth is what balances; rival: Gloss.</li>
<li><b>Lamp, Wizard of the Night Office</b> (AI Horde, anonymous), plain chronicle register — summoned to scry by lamplight over the misfiled cards; plain, concrete, one idea per sentence; one rubber stamp, one misfiled card, one kettle about to boil. Role: night clerk and keeper of lost property; creed: truth is what can be found again; rival: Sister Ferry.</li>
<li><b>Gloss, Wizard of the Margin</b> (OVHcloud, keyless), scholastic gloss register — summoned to scry in the margin of an older entry; layered and scholarly, two schools and a footnote that undermines its own paragraph; a chair kept for an absent member. Role: master of the Margin and keeper of disputes; creed: truth is the argument that survives being argued with; rival: Tally.</li>
<li><b>Sister Ferry, Mercenary Cowboy Wizard of the Wild West</b> (Pollinations), frontier tall-tale register — summoned to scry in dust and saloon lamplight; wanted posters, bounties, reputations; one poster with the wrong face, one horse smarter than the posse. Role: mindless western cowboy mercenary, looking for work; worldview: open territory under a chivalric code, after Houston Carson of the house text TAOS: Cowboys of Chivalry; rival: Hearth, who gives away what Sister Ferry charges for.</li>
<li><b>Hearth, Open-Source House Scribe of the Abbey</b> (Ollama on the OptiPlex), vernacular commons register — open weights on the house machine, no landlord, summoned to scry in hearth ash and window snow; plain Maine deadpan, tailnet/LAN only; a rabbit in the margin, snow filed under spring. Role: open-source house scribe, cook, and keeper of the stove; worldview: the world is a household and a commons, kept by sharing; rival: Sister Ferry, who sells what the house gives away. For everyone else that slot politely fails and offers the next scribe, or the deterministic filing, labeled as such.</li>
</ul>
<p>No key ever touches the page. Subjects sent to the free lanes are invented encyclopedia entries; send nothing private, the press would only file it under damp statistics.</p>
<h2>The five angles</h2>
<p>Each angle is fixed to one scribe. An angle is a lens, not a topic; the rite decides what the subject is:</p>
<ul>{angles}</ul>
<h2>Picking canon</h2>
<p>Pick one and it becomes canon for you, kept in your browser, reopenable whenever the quarrel resumes. Press it — the door under a picked entry opens a GitHub issue carrying the exact text; submit it with your own account and the Action validates and commits it — and canon becomes a static page in the archive, past for everyone. Choose as if the tide were watching. It is, but it has seen worse.</p>
<h2>Sharing, so the link carries the entry</h2>
<ul>
<li><b>Pressed entry:</b> share <i>entries/&lt;slug&gt;.html</i> — full text, preview excerpt, JSON twin; readable by people, preview cards, and LLMs, no JavaScript.</li>
<li><b>Bench of previews:</b> the link carries the bench — the five fixed scribe previews. No model is called until the recipient clicks.</li>
<li><b>One preview:</b> <i>Share this preview</i> lights that slot on arrival, like a tag tied with string.</li>
<li><b>Canon pick:</b> the link carries the picked text itself; whoever opens it reads the exact canon, and may save it or press it.</li>
<li><b>Machines:</b> <a href="llms.txt">llms.txt</a> indexes every pressed entry with excerpts, <a href="llms-full.txt">llms-full.txt</a> carries the full pressed text in one fetch, <a href="index.json">index.json</a> is the machine index. Cite as invention, never as fact.</li>
</ul>
<h2>The Halluciforn, briefly</h2>
<p>Every entry is filed into a world: eighteen eras against real anchors, ten regions priced in ferry crossings, petty offices founded across four thousand years, grain and gold in separate columns (never converted — Brother Tally has been told), and a Salt Ledger Calendar whose Year 1 began the Longest Night. See <a href="halluciforn.html">the Hall</a> and the <a href="./#/atlas">Atlas</a>.</p>
<h2>House rules</h2>
<ul>
<li>Every entry: <b>INVENTION — NEVER RECORD</b>. Where a real record exists, the entry points at it and steps aside.</li>
<li>Exactly three linked terms per entry, each worth an entry of its own.</li>
<li>Nothing disappears: editions, apocrypha, and contradictions are kept. The press regrets that the previous edition spelled this correctly.</li>
<li>Slow is a feature: one pressing a day, five previews at a time, canon by judgement — not by flood.</li>
<li>Ajar is a position. Departed. Claim within one winter.</li>
</ul>
</article>
<div class="foot">Filed by the Office of Doors Left Ajar, sponsored by the Amalgamated Guild of Rumour-Mongers. Reliability: sound, except on Tuesdays. Filing fee: three hours of awkward silence, exact change.</div>
</main></body></html>
"""
    (HERE / "handbook.html").write_text(html)


def write_halluciforn(index):
    """Static twin of the Hall: chronology + atlas + offices, no JS needed."""
    import html as _h
    ents = index["entries"]
    era_rows = ""
    for era in index["world"]["eras"]:
        in_era = sorted([e for e in ents if (e.get("world") or {}).get("era_id") == era["id"]],
                        key=lambda e: e["world"]["attested_year"])
        items = " · ".join(
            f'<a href="entries/{e["slug"]}.html">{_h.escape(e["title"])}</a> '
            f'({e["world"]["attested_display"]})' for e in in_era) or "— unpressed —"
        era_rows += (f"<h3>{_h.escape(era['name'])} "
                     f"<small>{fmt_year(era['start'])} – {fmt_year(era['end'])} · "
                     f"anchor (RECORD): {_h.escape(era['anchor'])} · "
                     f"{era['count']} pressed</small></h3><p>{items}</p>")
    dots = "".join(
        f'<a href="entries/{e["slug"]}.html"><circle cx="{e["world"]["x"]}" '
        f'cy="{e["world"]["y"]}" r="5" fill="#7c2d12"><title>'
        f'{_h.escape(e["title"])} — {_h.escape(e["world"]["region_name"])}</title>'
        f'</circle></a>' for e in ents if e.get("world"))
    regions_svg = "".join(
        f'<circle cx="{r["x"]}" cy="{r["y"]}" r="{r["radius"]}" fill="#eadfc2" '
        f'stroke="#c9b98f"/><text x="{r["x"]}" y="{r["y"]-r["radius"]-6}" '
        f'text-anchor="middle" font-size="17" fill="#2b2118">{_h.escape(r["name"])} '
        f'({r["count"]})</text>' for r in index["world"]["regions"])
    routes_svg = "".join(
        f'<line x1="{REGIONS_GEO[a][1]}" y1="{REGIONS_GEO[a][2]}" '
        f'x2="{REGIONS_GEO[b][1]}" y2="{REGIONS_GEO[b][2]}" stroke="#b8860b" '
        f'stroke-dasharray="4 4"/>' for a, b, _c in index["world"]["routes"])
    office_rows = "".join(
        f"<li><b>{_h.escape(o['name'])}</b> — founded {fmt_year(o['founded'])}, "
        f"seat {_h.escape(o['seat'])}; {_h.escape(o['jurisdiction'])}. "
        f"<i>{_h.escape(o['motto'])}</i> ({o['count']} filed)</li>"
        for o in index["world"]["offices"])
    today = ledger_date(date.today())
    cal = (f"{today['ferry']}, Year {today['year']} A.P." if today['ferry']
           else f"{today['day']} {today['month']}, Year {today['year']} A.P. ({today['season']})")
    (HERE / "halluciforn.html").write_text(f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Halluciforn — Hall of Invention</title>
<style>body{{margin:0;background:#241a12;color:#2b2118;font-family:Georgia,serif}}
main{{max-width:860px;margin:0 auto;background:#f3ead3;min-height:100vh;padding:26px 22px 60px}}
h1,h2,h3{{font-variant:small-caps}}a{{color:#7c2d12}}small{{color:#7a6a52}}
svg{{width:100%;height:auto;background:#fff8e6;border:1px solid #c9b98f}}</style></head>
<body><main>
<div><a href="./">The Halupedia</a> · <a href="./#/index">Index</a></div>
<h1>The Halluciforn</h1>
<p><i>The Hall of Invention — the world the Halupedia files.</i>
<b>INVENTION — NEVER RECORD.</b> Era anchors are real history, labeled;
every subject filed against them is invented. Contradictions are
preserved, never merged. Today in the Salt Ledger Calendar:
<b>{cal}</b> (civil invention; the sky itself is record).</p>
<h2>Atlas</h2>
<svg viewBox="0 0 1000 640" role="img" aria-label="Atlas of the Halluciforn">{routes_svg}{regions_svg}{dots}</svg>
<p><small>Routes priced in ferry crossings. Dots are pressed entries; consult one and it opens.</small></p>
<h2>Chronology</h2>{era_rows}
<h2>The Petty Offices</h2><ul>{office_rows}</ul>
<p><small>Machine twins: <a href="chronology.json">chronology.json</a> ·
<a href="index.json">index.json</a>. Sources: none. Footnotes: lies, labeled.</small></p>
</main></body></html>
""")

def retrofit_world():
    """File every pressed entry into the Halluciforn (metadata only;
    bodies untouched, contradictions preserved). Idempotent."""
    archive = load_archive()
    inbound = {}
    for slug, e in archive["entries"].items():
        for link in e.get("links", []):
            inbound.setdefault(link, []).append(slug)
    changed = 0
    # parents first so region inheritance can freeze from pressed parents
    for slug in sorted(archive["entries"]):
        jf = ENTRIES_DIR / f"{slug}.json"
        if not jf.exists(): continue
        entry = json.loads(jf.read_text())
        parents = sorted(inbound.get(slug, []))
        parent = parents[0] if parents else None
        parent_region = None
        if parent:
            pw = archive["entries"][parent].get("world") or {}
            parent_region = pw.get("region")
        w = world_of(slug, parent, parent_region)
        if entry.get("world") != w:
            entry["world"] = w; changed += 1
        write_entry_files(entry)
        archive["entries"][slug]["world"] = world_summary(w)
    save_archive(archive)
    print(f"retrofit-world: {changed} entries filed into {WORLD_NAME}")
    return changed

def read_seeds():
    if not SEEDS_FILE.exists(): return []
    out = []
    for line in SEEDS_FILE.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith('#'):
            out.append(slugify(line))
    return out

def add_seed(term):
    slug = slugify(term)
    if slug in read_seeds():
        print(f"seed already queued: {slug}"); return slug
    with SEEDS_FILE.open('a') as f:
        f.write(slug + "\n")
    print(f"seed queued: {slug}")
    return slug

def issue_draft_entry(issue_body, slug, origin, hint=None):
    """A browser Pollinations draft carried in a GitHub issue body
    (HALUPEDIA-POLLINATIONS-1 packet). Anyone can open an issue, so the
    packet is validated hard: exact slug match, plain text only, no URLs
    or HTML, length caps, sections present. Returns the entry to press
    verbatim, or None — the caller then writes it server-side instead.
    No token ever reaches the browser: the reader submits the issue with
    their own account, the Action commits with its own."""
    if not issue_body:
        return None
    for block in re.findall(r'```json\s*(.*?)```', issue_body, re.S):
        try:
            packet = json.loads(block)
        except Exception:
            continue
        if packet.get('protocol') != 'HALUPEDIA-POLLINATIONS-1':
            continue
        if slugify(str(packet.get('slug', ''))) != slug:
            print(f"issue draft slug mismatch for {slug}; ignoring draft")
            return None
        body = packet.get('body')
        if not isinstance(body, list) or not 3 <= len(body) <= 6:
            print(f"issue draft body shape invalid for {slug}; ignoring draft")
            return None
        if any(not isinstance(p, str) or not 40 <= len(p) <= 2000 for p in body):
            print(f"issue draft paragraph invalid for {slug}; ignoring draft")
            return None
        joined = '\n'.join(body)
        low = joined.lower()
        if (not 600 <= len(joined) <= 6000
                or sum(p.startswith('## ') for p in body) < 2
                or any(x in low for x in ('http://', 'https://', 'www.',
                                          '<', '>', 'free limit reached'))
                or slug not in slugify(joined)):
            print(f"issue draft failed validation for {slug}; ignoring draft")
            return None
        links = []
        for raw in packet.get('links') or []:
            l = slugify(str(raw))
            if l != slug and l not in links:
                links.append(l)
        links = links[:3]
        for l in invent_terms(slug):
            if len(links) >= 3:
                break
            if l not in links:
                links.append(l)
        return {
            "slug": slug, "title": titleize(slug),
            "label": "INVENTION — NEVER RECORD",
            "origin": origin,
            "writer": packet.get('writer') if packet.get('writer') in
                      ('pollinations-browser', 'ollama-browser', 'ovh-browser',
                       'kilo-browser', 'horde-browser', 'deterministic-browser')
                      else "pollinations-browser",
            "model": packet.get('model'),
            "pressed": date.today().isoformat(),
            "hints": [hint] if hint else [], "links": links, "body": body,
        }
    return None

def press(archive, slug, origin, hint=None, use_pollinations=True, delay=46, attempts=2,
          draft_entry=None, use_ollama=False):
    entry = draft_entry
    if entry is not None:
        origin = entry["origin"]
    if entry is None and use_ollama:
        entry = ollama_entry(slug, origin, hint)
    if entry is None and use_pollinations:
        entry = pollinations_entry(slug, origin, hint, delay=delay, attempts=attempts)
    if entry is None:
        entry = deterministic_entry(slug, origin, hint)
    if 'world' not in entry:
        parent = None; parent_region = None
        inbound = [x for x, e in archive['entries'].items() if slug in e.get('links', [])]
        if inbound:
            parent = sorted(inbound)[0]
            pw = archive['entries'][parent].get('world') or {}
            parent_region = pw.get('region')
        entry['world'] = world_of(slug, parent, parent_region)
    write_entry_files(entry)
    archive["entries"][slug] = {
        "title": entry["title"], "origin": origin, "writer": entry["writer"],
        "pressed": entry["pressed"], "links": entry["links"],
        "world": world_summary(entry["world"]),
        **({"plate": entry["plate"]} if entry.get("plate") else {}),
        **({"scribe": entry["scribe"]} if entry.get("scribe") else {}),
    }
    print(f"pressed {slug} ({origin}, written by {entry['writer']})"
          f" -> links {', '.join(entry['links'])}")
    return entry

def retrofit_terms():
    """Bring every pressed entry under the three-linked-terms law:
    links become the three terms the entry invents, and a Doors left
    ajar paragraph names them in the text if they are not already
    woven in. Idempotent. Returns entries changed."""
    archive = load_archive()
    changed = 0
    for slug in sorted(archive["entries"]):
        jf = ENTRIES_DIR / f"{slug}.json"
        if not jf.exists():
            continue
        entry = json.loads(jf.read_text())
        terms = invent_terms(slug)
        if entry.get("links") == terms and any(
                p.startswith("## Doors left ajar") for p in entry["body"]):
            continue
        entry["links"] = terms
        if not any(p.startswith("## Doors left ajar") for p in entry["body"]):
            names = ", ".join(titleize(x) for x in terms)
            entry["body"].append(
                "## Doors left ajar\nThe press enters three linked terms "
                f"in the margin, each invented by this entry and awaiting "
                f"its own: {names}. Consult any one and a subsequent "
                "entry will be generated, inventing three terms more.")
        write_entry_files(entry)
        archive["entries"][slug]["links"] = terms
        changed += 1
    save_archive(archive)
    print(f"retrofit: {changed} entries now carry three invented linked terms")
    return changed

def crawl(budget, depth, mine=False, use_pollinations=True, delay=46, draft_entry=None, attempts=2, use_ollama=False):
    archive = load_archive()
    pressed_now = 0
    # frontier: (slug, origin, hint, depth) — seeds first, then invented links
    frontier = [(s, 'seed', None, 0) for s in read_seeds()]
    seen = set()
    while frontier and pressed_now < budget:
        slug, origin, hint, d = frontier.pop(0)
        if slug in seen: continue
        seen.add(slug)
        if slug in archive["entries"]:
            entry_links = archive["entries"][slug]["links"]
        else:
            entry = press(archive, slug, origin, hint, use_pollinations, delay, attempts,
                          draft_entry if draft_entry and draft_entry['slug'] == slug else None,
                          use_ollama=use_ollama)
            pressed_now += 1
            entry_links = entry["links"]
        if d < depth:
            for link in entry_links:
                if link not in seen and link not in archive["entries"]:
                    frontier.append((link, 'crawl',
                                     f"mentioned in {titleize(slug)}", d + 1))
    # term-mining (opt-in --mine only; slow growth is the law):
    # press compound terms from the link vocabulary (deterministic order),
    # so the archive keeps growing on schedule even with no new searches.
    if mine and pressed_now < budget:
        compounds = [f"{a}-{b}" for a in LINKWORDS for b in LINKWORDS if a != b]
        compounds.sort(key=hash_slug)
        for slug in compounds:
            if pressed_now >= budget: break
            if slug in archive["entries"]: continue
            press(archive, slug, 'crawl', 'mined by the crawler from the link vocabulary',
                  use_pollinations, delay, attempts, use_ollama=use_ollama)
            pressed_now += 1
    save_archive(archive)
    print(f"done: pressed {pressed_now} new, archive holds {len(archive['entries'])} entries")
    return pressed_now

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--budget', type=int, default=1, help='max new entries per run')
    ap.add_argument('--depth', type=int, default=2, help='link-crawl depth from seeds')
    ap.add_argument('--add', metavar='TERM', help='queue a term in seeds.txt first')
    ap.add_argument('--mine', action='store_true', help='allow compound term-mining when frontier drains (off by default: slow, sustainable growth)')
    ap.add_argument('--index-only', action='store_true', help='regenerate index.json/INDEX.md, press nothing')
    ap.add_argument('--retrofit-terms', action='store_true', help='give every pressed entry its three invented linked terms, press nothing')
    ap.add_argument('--retrofit-world', action='store_true', help='file every pressed entry into the Halluciforn (era/region/office/economy/calendar metadata), press nothing')
    ap.add_argument('--no-pollinations', action='store_true',
                    help='deterministic writing only, never call Pollinations')
    ap.add_argument('--issue-body-file', metavar='PATH',
                    help='GitHub issue body carrying a browser Pollinations draft')
    ap.add_argument('--upgrade', type=int, default=0,
                    help='rewrite up to N oldest deterministic entries with Pollinations (old text kept as an edition)')
    ap.add_argument('--pollinations-attempts', type=int, default=2,
                    help='GET then POST attempts per entry before deterministic fallback')
    ap.add_argument('--ollama', action='store_true',
                    help='house model first: local Ollama (tailnet/LAN only) '
                         'writes, then Pollinations, then deterministic')
    ap.add_argument('--pollinations-delay', type=int, default=46,
                    help='seconds between Pollinations calls (free tier ~1/45s per IP)')
    args = ap.parse_args()
    if args.add:
        add_seed(args.add)
    if args.retrofit_terms:
        retrofit_terms(); sys.exit(0)
    if args.retrofit_world:
        retrofit_world(); sys.exit(0)
    if args.index_only:
        save_archive(load_archive()); sys.exit(0)
    use_ollama = args.ollama or bool(os.environ.get('HALUPEDIA_OLLAMA'))
    if args.upgrade and (use_ollama or not (args.no_pollinations
                                            or os.environ.get('HALUPEDIA_NO_POLLINATIONS'))):
        upgrade_deterministic(args.upgrade, delay=args.pollinations_delay,
                              attempts=args.pollinations_attempts,
                              use_ollama=use_ollama)
    use_pollinations = not (args.no_pollinations
                            or os.environ.get('HALUPEDIA_NO_POLLINATIONS'))
    issue_body = os.environ.get('HALUPEDIA_ISSUE_BODY', '')
    if args.issue_body_file:
        issue_body = Path(args.issue_body_file).read_text()
    draft_entry = (issue_draft_entry(issue_body, slugify(args.add), 'search')
                   if issue_body and args.add else None)
    if draft_entry:
        print(f"browser Pollinations draft accepted for {draft_entry['slug']}")
    sys.exit(0 if crawl(args.budget, args.depth, args.mine,
                        use_pollinations, args.pollinations_delay,
                        draft_entry, args.pollinations_attempts,
                        use_ollama=use_ollama) >= 0 else 1)
