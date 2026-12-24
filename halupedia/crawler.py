#!/usr/bin/env python3
"""Halupedia crawler — grows the pressed archive.

Reads seeds.txt (the queue), writes any missing entry with Pollinations
(free text API, no key: https://text.pollinations.ai/{prompt}), then crawls
the cross-links those entries invent, pressing new terms as it goes, up to
a per-run budget. If Pollinations is rate-limited, unreachable, or returns
something unusable, the entry falls back to the deterministic generator
(same FNV-1a hash + mulberry32 rng + word pools as the browser press in
index.html) — the press never stops for want of a model. Each entry records
its writer ("pollinations" or "deterministic"). Entries land in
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

# --- Pollinations: free LLM writing, deterministic fallback ---------------
# Classic API: GET https://text.pollinations.ai/{prompt}?system=..&seed=..
# No key, CORS-open, rate-limited per IP. The browser press in index.html
# uses the identical prompt/contract, so a searched entry and a pressed
# entry are written the same way (the pressed text is the permanent one).
POLLINATIONS_SYSTEM = (
    "You are the house encyclopedist of the Ealdforn Halupedia, an invented "
    "encyclopedia. Everything you write is fiction and will be labeled "
    "INVENTION - NEVER RECORD. Write deadpan, in the register of a "
    "19th-century scholarly encyclopedia that is completely certain about "
    "things that never happened. Never claim anything is real, never cite "
    "real sources, never break character, never mention that you are an AI "
    "or that the subject was invented."
)

def pollinations_prompt(slug, hint=None):
    T = titleize(slug)
    canon = f' Prior references treat it as: {hint}. Honor that.' if hint else ''
    return (
        f'Write the encyclopedia entry for "{T}".{canon} '
        "It is a fictional subject: invent its history whole. "
        "Structure exactly: one opening paragraph beginning with a "
        "filing line (Filed by an invented petty office, sponsored or "
        "entered under protest by an invented guild, a reliability "
        "rating, and an absurd filing fee), then the heading line "
        '"## Origins" and a paragraph with one petty bylaw, then '
        '"## Practice" and a paragraph, then "## Decline and return" '
        'and a paragraph, then "## For the traveller" with one piece '
        "of deadpan practical advice and one petty footnote beginning "
        "'* '. "
        "300 to 450 words total. Plain text only, no markdown bold or lists. "
        "Invent exactly three linked terms: new subjects that do not exist "
        "yet, each two to four words, arising from this entry (a place, "
        "practice, keeper, object, or dispute it implies). Weave each term "
        "into the text exactly once, written like [[salt-orchard-ledger]] "
        "or [[bell-of-the-winter-orchard]] (lowercase, hyphenated) — one "
        "in Origins, one in Practice, one in Decline and return. Clicking "
        "a term will generate its own entry, so make each worth an entry. "
        "Set it in a world of tidal "
        "rivers, winter skies, ledgers, ferries, thresholds, rabbits, and "
        "doors without descriptions, without naming that world."
    )

def parse_pollinations(text, slug):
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
    links = links[:3]
    for l in invent_terms(slug):
        if len(links) >= 3:
            break
        if l not in links:
            links.append(l)
    return body, links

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

def salvage_pollinations(text, slug):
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
    det = generate(slug, 'salvage')['body']
    if not body[0].lower().startswith('filed by'):
        body.insert(0, det[0])
    if not any(b.startswith('## For the traveller') for b in body):
        body.append(next(b for b in det
                         if b.startswith('## For the traveller')))
    links = links[:3]
    for l in invent_terms(slug):
        if len(links) >= 3:
            break
        if l not in links:
            links.append(l)
    return body[:6], links, True

def _pollinations_once(slug, hint, model, use_post, timeout):
    """One attempt. Returns (text, kind): kind None on HTTP 200, else
    'day' (402 quota), 'slot' (429), 'network' (5xx/timeout/DNS)."""
    global _last_pollinations_call
    prompt = pollinations_prompt(slug, hint)
    try:
        _last_pollinations_call = time.time()
        if use_post:
            data = json.dumps({
                'model': model, 'seed': hash_slug(slug) % 100000,
                'messages': [{'role': 'system', 'content': POLLINATIONS_SYSTEM},
                             {'role': 'user', 'content': prompt}]}).encode()
            req = urllib.request.Request(
                'https://text.pollinations.ai/openai', data=data,
                headers={'Content-Type': 'application/json',
                         'User-Agent': 'ealdforn-halupedia-press'})
        else:
            url = ("https://text.pollinations.ai/"
                   + urllib.parse.quote(prompt, safe='')
                   + "?model=" + urllib.parse.quote(model, safe='')
                   + "&system=" + urllib.parse.quote(POLLINATIONS_SYSTEM, safe='')
                   + f"&seed={hash_slug(slug) % 100000}")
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
            "model": OLLAMA_MODEL, "system": POLLINATIONS_SYSTEM,
            "prompt": pollinations_prompt(slug, hint), "stream": False,
            "think": False,
            "options": {"temperature": 0.9, "num_predict": 700},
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
             if e.get('writer', 'deterministic') == 'deterministic']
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

def writer_line(entry):
    w = str(entry.get('writer', ''))
    if w == 'ollama':
        return f"Ollama ({entry.get('model', 'house model')}) on the OptiPlex"
    if w.startswith('pollinations'):
        return 'Pollinations, the free model'
    return 'the deterministic press'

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
    ld = json.dumps({"@context": "https://schema.org", "@type": "Article",
                     "headline": T, "genre": "INVENTION — NEVER RECORD",
                     "datePublished": entry["pressed"],
                     "isPartOf": "The Ealdforn Halupedia"}, ensure_ascii=False)
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{htmlmod.escape(T)} — The Ealdforn Halupedia</title>
<meta name="description" content="An invented encyclopedia entry. INVENTION — never record.">
<link rel="alternate" type="application/json" href="{slug}.json">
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
<div class="meta">INVENTION — NEVER RECORD · pressed {entry['pressed']} by the {entry['origin']} crawler · written by {writer_line(entry)}</div>
<figure>{plate_svg(slug)}<figcaption>Plate: {htmlmod.escape(T)}, as imagined by the press. Also invented.</figcaption></figure>
<article>{body_html}
<p>Three linked terms, invented by this entry — consult one and a subsequent entry is generated: {links}.</p></article>
<div class="foot">Machine-readable twin: <a href="{slug}.json">{slug}.json</a> ·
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
             "links": e.get("links", []),
             "html": f"entries/{slug}.html", "json": f"entries/{slug}.json",
             "inbound": len(inbound.get(slug, []))}
            for slug, e in sorted(entries.items())],
    }
    for slug in entries:
        jf = ENTRIES_DIR / f"{slug}.json"
        if jf.exists():
            (ENTRIES_DIR / f"{slug}.html").write_text(
                entry_html(json.loads(jf.read_text())))
    INDEX_FILE.write_text(json.dumps(index, indent=1, ensure_ascii=False) + "\n")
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
    INDEX_MD.write_text("\n".join(lines) + "\n")
    print(f"index: {len(entries)} entries, {len(frontier)} frontier -> index.json + INDEX.md")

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
            "origin": origin, "writer": "pollinations-browser",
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
        entry = generate(slug, origin, hint)
    write_entry_files(entry)
    archive["entries"][slug] = {
        "title": entry["title"], "origin": origin, "writer": entry["writer"],
        "pressed": entry["pressed"], "links": entry["links"],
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
