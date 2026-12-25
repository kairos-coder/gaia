#!/usr/bin/env python3
"""Canonical Halupedia deterministic-v2 tables (hardcoded-v2 design,
2026-12-24). This file is the ONE source: running it writes tables.json
beside the crawler and injects the identical JSON blob between the
V2-TABLES markers in crawler.py and index.html, so Python press and
browser preview can never drift. Hand-edits inside the markers are
overwritten; edit here and re-run.

Frame record: [text, forms_csv, bands_csv] — empty csv = all.
Weights are small integers; selection is floor(r()*total), list order.
Slots are typed (see generate_v2 / generateV2); single-pass fill.
"""
import json, re
from pathlib import Path

HERE = Path(__file__).resolve().parent

# 8 forms kept (heads unchanged from v1); plans are sentence types.
# opening = attest + filing sentence; then three headed sections.
FORMS = [
 ["Guild Charter", ["Origins", "Practice", "Decline and return"],
  ["dispute", "aside_maybe"], ["practice", "bylaw", "link"], ["decline", "return"]],
 ["Traveller's Advisory", ["Arrival", "Conduct", "Departure"],
  ["dispute", "aside_maybe"], ["bylaw", "practice", "link"], ["decline", "return"]],
 ["Municipal Ordinance", ["Enactment", "Enforcement", "Repeal and return"],
  ["dispute", "aside_maybe"], ["bylaw", "link", "practice"], ["decline", "return"]],
 ["Natural History", ["Habitat", "Habits", "Seasonal return"],
  ["aside_maybe", "dispute"], ["practice", "bylaw", "link"], ["decline", "return"]],
 ["Scholarly Dispute", ["The claim", "The objection", "The present truce"],
  ["dispute", "aside_maybe"], ["practice", "bylaw", "link"], ["decline", "return"]],
 ["Lost Property Notice", ["Description", "Custody", "Claim and return"],
  ["dispute", "aside_maybe"], ["bylaw", "link", "practice"], ["decline", "return"]],
 ["Recipe for a Departure", ["Ingredients", "Method", "Serving and return"],
  ["practice", "aside_maybe"], ["bylaw", "link", "dispute"], ["decline", "return"]],
 ["Weather Report", ["Conditions", "Outlook", "Warnings and return"],
  ["aside_maybe", "dispute"], ["bylaw", "practice", "link"], ["decline", "return"]],
]
GC, TA, MO, NH, SD, LP, RD, WR = [f[0] for f in FORMS]

# Sentence-type frame pools. Bands: deep, classical, caravan-medieval,
# print-colonial, modern, press.
FRAMES = {
"attest": [
 ["{T} {v_is} first attested {prep_site}, in the {era_name}. {attest_clause}", "", ""],
 ["The press first meets {T} {prep_site}, in the {era_name}, and pretends the acquaintance is older. {attest_clause}", "", ""],
 ["{Fig} is said to have formalized {T} {prep_site}, in the {era_name}, by the practice of {prac}. {attest_clause}", GC + "," + SD, ""],
 ["Travellers bound for {T} are advised that it {v_is} attested {prep_site}, in the {era_name}, and has received visitors under protest ever since. {attest_clause}", TA, ""],
 ["{T} was enacted, if that is the word, {prep_site}, in the {era_name}, on the motion of {fig}. {attest_clause}", MO, "medieval,caravan-medieval,print-colonial,modern,press"],
 ["{T} {v_is} a shy and largely administrative phenomenon, attested {prep_site}, in the {era_name}. {Fig} kept the earliest field notes. {attest_clause}", NH, ""],
 ["Few subjects divide the press like {T}, attested {prep_site}, in the {era_name}. {Fig} opened the correspondence with one sentence and eleven footnotes. {attest_clause}", SD, ""],
 ["Lost, or possibly filed: {T}, last attested {prep_site}, in the {era_name}. {Fig} reported it missing in terms that suggested long practice. {attest_clause}", LP, ""],
 ["{T} is prepared, when it is prepared at all, {prep_site}, in the {era_name}. {Fig} left the only recipe, on the back of a toll receipt. {attest_clause}", RD, ""],
 ["Conditions at {T}: attested {prep_site}, in the {era_name}, where {fig} kept the barometer and the barometer kept its own counsel. {attest_clause}", WR, ""],
 ["No contemporary record survives for {T} {prep_site}, which the editors regard as consistent with its character in the {era_name}. {attest_clause}", "", "deep,classical"],
 ["The earliest account of {T} comes {prep_site} and calls it already old in the {era_name}, which is either evidence or flattery. {attest_clause}", "", ""],
],
"dispute": [
 ["Two schools formed at once: those who held it a {L0} matter, and those who insisted the truth was filed under the {L1}. The quarrel outlived both schools and is preserved as a courtesy.", "", ""],
 ["The claim holds that {T} is a {L0} matter and always was; the objection holds that the truth was filed under the {L1}, and that the claimants know it.", SD + "," + GC, ""],
 ["Arrival is straightforward provided one does not arrive: the road passes the {L0}, where the toll is taken, and the {L1}, where it is not, which regulars find more expensive.", TA, ""],
 ["The operative clause concerns the {L0}; the remainder concerns the {L1}, which nobody had mentioned. The minutes record a vote, a recount, and an adjournment for weather.", MO, ""],
 ["Its habitat is the margin between the {L0} and the {L1}, a range shared with damp statistics and returned weather.", NH + "," + WR, ""],
 ["Description, per the register: one {T}, answering also to the {L0} and, in poor light, to the {L1}.", LP, ""],
 ["Take one {L0}, a measure of {prac}, and whatever the {L1} was keeping for a special occasion.", RD, ""],
 ["A front of {prac} is moving in from the {L0}, bringing scattered {L1} and visibility down to one ferry crossing.", WR, ""],
 ["The {L0} is cited by one side, the {L1} by the other, and both citations are in the same hand.", "", ""],
 ["Whether {T} belongs beside the {L0} or under the {L1} is the sort of question the press preserves by never answering it in the same edition twice.", "", "print-colonial,modern,press"],
 ["The toll book names the {L0}; the margin names the {L1}; the subject, wisely, names neither.", "", "deep,classical,caravan-medieval"],
 ["Old hands place {T} between the {L0} and the {L1}, and then change the subject to the weather, which is also disputed.", "", ""],
],
"practice": [
 ["In its mature form, {T} required {prac}.", GC, ""],
 ["Practitioners are known by {prac}, and by their refusal to explain it to visitors.", TA + "," + NH, ""],
 ["The practice at the centre of the file is {prac}; {prac_noun} was fined twice and commended once, in the same winter.", "", ""],
 ["{Fig} is credited with {prac}, though the credit is entered in pencil.", "", ""],
 ["Conduct on the premises turns on {prac}, which visitors are offered instead of an explanation.", TA + "," + MO, ""],
 ["Its habits centre on {prac}. Observers who waited for more were given a chair and the long way home.", NH, ""],
 ["Method: begin with {prac}, slowly, and do not stir after the bells. If the mixture asks questions, answer with a door.", RD, ""],
 ["Outlook: {prac}, settling later. The office describes this as seasonal; the guild describes it as personal.", WR, ""],
 ["The claimants cite {prac} and the testimony of everyone who has since moved away.", SD, ""],
 ["Custody is proved, in practice, by {prac}; nobody has yet proved it any other way.", LP, ""],
 ["What the subject does, when it does anything, is {prac}. The rest is filing.", "", "modern,press"],
 ["In the {era_name} the approved form was {prac}, done {prep_site} and witnessed by whoever was standing nearest.", "", "deep,classical,caravan-medieval"],
],
"bylaw": [
 ["The charter adds one bylaw, underlined twice: {bylaw}.", GC, ""],
 ["Conduct is governed by one bylaw, posted where nobody reads it: {bylaw}.", TA + "," + MO, ""],
 ["The standing bylaw provides that {bylaw}. Fines are assessed in the currency of the filing fee and never collected from anyone who can name the {L2} without hesitating.", MO, ""],
 ["One consistent behaviour is recorded as a bylaw of the species: {bylaw}.", NH, ""],
 ["Both parties agree on one bylaw, which is therefore probably the oldest thing here: {bylaw}.", SD, ""],
 ["Custody is governed by the standing bylaw: {bylaw}.", LP, ""],
 ["Observe the standing bylaw throughout: {bylaw}.", RD, ""],
 ["The standing bylaw applies in all weathers: {bylaw}.", WR, ""],
 ["Posted at {site_short}, in a hand nobody admits to: {bylaw_imp}.", "", ""],
 ["The bylaw is short enough to memorize and strange enough that nobody does: {bylaw}.", "", ""],
 ["The office minutes the bylaw without comment: {bylaw}.", "", "print-colonial,modern,press"],
 ["The old rule, older than the office that keeps it, runs: {bylaw}.", "", "deep,classical,caravan-medieval"],
],
"link": [
 ["The {L2} is frequently confused with it, and the confusion is, by house rule, never corrected in print.", "", ""],
 ["The {L2} was offered in exchange and politely refused, the refusal being entered in the second ledger.", LP + "," + GC, ""],
 ["Travellers are warned of the {L2}, which is easier to tell apart than to describe.", TA + "," + WR, ""],
 ["The {L2} may be substituted, but the result will be a different subject and must be filed as such.", RD, ""],
 ["Each side introduces the {L2} as evidence against the other; the editors introduce it as a door.", SD, ""],
 ["Beside the file, in the margin, stands the {L2}, neither claimed nor disowned.", "", ""],
 ["What the subject leaves behind, when it leaves anything, is the {L2}.", "", ""],
 ["The {L2} is entered separately, under a name nobody uses aloud, and cross-referenced twice.", "", "print-colonial,modern,press"],
 ["Old accounts pair it with the {L2} the way winter pairs a road with its drowned twin.", "", "deep,classical,caravan-medieval"],
 ["Ask after the {L2} and the keeper will point at the subject; ask after the subject and the keeper will point back.", "", ""],
],
"decline": [
 ["The practice faded when {dec}.", GC + "," + NH, ""],
 ["Departure faded from the timetables when {dec}.", TA, ""],
 ["The ordinance was repealed when {dec}, and un-repealed the following spring on a technicality nobody now remembers.", MO, ""],
 ["The population faded when {dec}.", NH, ""],
 ["Hostilities lapsed when {dec}.", SD, ""],
 ["The notice was withdrawn when {dec}, and re-posted the following morning without comment.", LP, ""],
 ["The dish faded from menus when {dec}. Leftovers keep indefinitely and improve in the telling.", RD, ""],
 ["The forecast was discontinued when {dec}.", WR, ""],
 ["It thinned, the way a road thins under snow, when {dec}.", "", ""],
 ["The file goes quiet after {dec}, which the office records as a form of applause.", "", "modern,press"],
 ["No ending is recorded, only an interruption: {dec}.", "", "deep,classical"],
 ["What ended it, insofar as it ended, was simple: {dec}.", "", ""],
],
"return": [
 ["It returns, as these things do, whenever someone clicks a link that was not there before — which is to say, now.", "", ""],
 ["It resumes with the flood tide, and the office reopens the file without admitting it was closed.", "", ""],
 ["The service resumes when the road does, which is to say when someone walks it in winter.", TA + "," + LP, ""],
 ["It returns seasonally, in {season}, and is gone again before the ink is dry.", NH + "," + WR, ""],
 ["The truce holds until the next filing, at which point both schools will be notified and neither will reply.", SD, ""],
 ["Claimants are directed to {site_short}. Proof of ownership will not be required. It never is.", LP, ""],
 ["Serve at the ferry, to travellers. It returns whenever the second verse is remembered in full.", RD, ""],
 ["Wrap up warm. The archive is draughty, and the subject is back on the premises.", WR, ""],
 ["It returns the way a name returns to a margin: quietly, and in a hand nobody recognizes.", "", ""],
 ["The office has stopped announcing its returns. The chair is simply occupied one morning, and empty the next.", "", "modern,press"],
 ["It comes back with the river, politely, over one spring, and no one files a complaint.", "", "deep,classical,caravan-medieval"],
 ["Whoever consults the {L2} next will find this file open on the desk, as if it had been waiting.", "", ""],
],
"aside": [
 ["Attested on {day} {month}, at {tide} tide; the calendar is invented and the tide is not consulted.", "", ""],
 ["The toll is {toll}, counted in the {column} column; grain and gold are never converted.", "", ""],
 ["The ledger is {ledger_form}, and the scarcity that year is entered as {scarcity}.", "", ""],
 ["{office} claims jurisdiction over {jurisdiction}; the claim is older than the office and younger than the subject.", "", ""],
 ["The office motto, for what it is worth, runs: {motto}", "", ""],
 ["The file is kept at {seat}, which is either an address or a warning.", "", ""],
 ["Currency in the file is the {currency}; exact change is a moral position here, not a convenience.", "", ""],
 ["In {season} the road {prep_site} is passable; in other seasons it is merely described.", "", ""],
 ["A note in the margin gives the month as {month} and then, thinking better of it, gives no month at all.", "", "print-colonial,modern,press"],
 ["The old accounts reckon by tides and winters, and this file reckons the same way out of respect or inertia.", "", "deep,classical,caravan-medieval"],
],
"contradiction": [
 ["The dating is disputed in the file itself: {basis} gives {attested}, while the margin, in a hand that also corrects {basis}, gives {contra_year}. Neither is struck out.", "", ""],
 ["Filed under {region}; the guild insists the true site is {contra_site} in {contra_region}, and has walked there to prove it, arriving before it departed.", "", ""],
 ["The guild protests that {office} was founded in {office_founded}, long after the fact, and therefore cannot have filed anything. The office minutes the protest without comment.", "", ""],
 ["The ledger counts the toll in the {column} column. The ferry counts it in the {other_column} column. The columns are not converted; the subject is therefore, officially, both prices at once.", "", ""],
 ["{Fig} is credited with formalizing the practice; so is {fig2}, in a different century, by a different school. Both credits stand.", "", ""],
 ["The {L2}, introduced above as evidence, is entered in the margin as a toll, a place, or a person, depending on who is asked. The editors have asked. The answers are filed separately.", "", ""],
 ["One account dates the matter to {attested}; another, bound in the same cover, dates it to {contra_year} and calls the first account a courtesy.", "", ""],
 ["The site is given as {site} in the text and as {contra_site} in the plate caption. The plate, characteristically, shows neither.", "", ""],
 ["A second filing, under protest, places the whole affair in {contra_region} and declines to explain the ferry crossings involved.", "", ""],
 ["The inspector notes that the office motto contradicts the bylaw, and that both are obeyed. The note is filed under the bylaw.", "", ""],
 ["Two tolls are recorded, {toll} and something else entirely, and the difference is preserved as a local landmark.", "", ""],
 ["The margin credits {fig2}; the text credits {fig}; the subject, consulted, credits the road.", "", ""],
],
}

ATTEST_CLAUSES = {
 "dated": ["The dating rests on {basis} and gives {attested}.",
           "It is dated, firmly and probably wrongly, by {basis} to {attested}.",
           "{basis_cap} pins it to {attested}, and the pin has held."],
 "circa": ["It is attested circa {attested}, on the evidence of {basis}.",
           "Circa {attested} is the press's best guess, sourced to {basis} and defended with a shrug.",
           "The year is given as about {attested}; {basis} is the authority, such as it is."],
 "attributed": ["It is attributed, on the evidence of {basis}, to {attested}.",
                "Attribution to {attested} rests on {basis} and on nobody's oath.",
                "{basis_cap} attributes it to {attested}; the attribution is preserved, not endorsed."],
 "disputed": ["It is attested — disputedly — to {attested}, on the evidence of {basis}.",
              "The date {attested} is disputed, which in this press counts as a form of publication.",
              "{basis_cap} says {attested}; the margin says otherwise, in the same ink."],
 "undated-by-design": ["The press refuses to date it more closely than the {era_name}, and calls the refusal a method.",
                       "It is undated by design; {basis} is cited, and then politely ignored.",
                       "No year is entered. The {era_name} is considered address enough."],
}
FILING_CLAUSES = {
 "contemporary": ["The file was opened in {filed}, within living memory of the fact.",
                  "Filed in {filed}, while witnesses could still be embarrassed.",
                  "The filing, in {filed}, is nearly contemporary, which the office regards as haste."],
 "retroactive": ["The file itself was opened in {filed}, {gap} years after the fact, from {basis}.",
                 "Filed in {filed}, {gap} years late, the office regards the delay as prompt.",
                 "It was filed in {filed}, {gap} years after the fact, by an office founded in {office_founded}."],
 "deep-retroactive": ["The file was opened in {filed}, {gap} years after the fact, by an office founded in {office_founded}; the office regards this as prompt.",
                      "Filed in {filed} — {gap} years after the fact — under an office founded in {office_founded}. The anachronism is the filing system.",
                      "It entered the archive in {filed}, {gap} years late and entirely unembarrassed."],
}


# Frame-grammar deepening (audit-driven): slot-rich variants so exact
# sentences stop repeating; every frame carries era/site/season/link
# furniture from the filing.
FRAMES["return"] += [
 ["It returns to {site_short} in {month}, and the keeper pretends not to have kept the chair warm.", "", ""],
 ["In {season} it is back {prep_site}, as if the {era_name} had only stepped out for air.", "", ""],
 ["The file reopens whenever the {L2} is consulted, which is oftener than the office admits.", "", ""],
 ["It comes back at {tide} tide, {prep_site}, and is entered as a new arrival out of politeness.", "", ""],
 ["Whoever walks to {site_short} in {month} will find it there, doing whatever it was doing in the {era_name}.", "", ""],
 ["It resumes under the {era_name} filing, in a hand that improves with practice.", "", ""],
 ["The subject returns the way weather returns to {region}: uninvited, documented, and charged exact change.", "", ""],
 ["Next {season}, the office expects it {prep_site} and has already written the apology.", "", ""],
]
FRAMES["decline"] += [
 ["It faded {prep_site} when {dec}, and the {era_name} file closes mid-sentence.", "", ""],
 ["By {month} of the last year anyone recorded, {dec}.", "", ""],
 ["{region} account ends the way it began, under protest: {dec}.", "", ""],
 ["What the {era_name} could not keep, {month} let go: {dec}.", "", ""],
]
FRAMES["dispute"] += [
 ["The {L0} school keeps its evidence {prep_site}; the {L1} school keeps its evidence in the margin, where evidence keeps better.", "", ""],
 ["In the {era_name} the argument was about the {L0}; by the filing it had become about the {L1}, which is how arguments travel.", "", ""],
 ["One party cites the {L0} at {tide} tide, the other cites the {L1} at the same tide, and the tide declines to testify.", "", ""],
 ["The press files the quarrel between the {L0} and the {L1} under {region}, where quarrels are priced in ferry crossings.", "", ""],
]
FRAMES["attest"] += [
 ["{T} enters the record {prep_site} in {month}, in the {era_name}, and immediately disputes the record. {attest_clause}", "", ""],
 ["{region} file opens on {T} {prep_site}, in the {era_name}, with a bylaw already attached. {attest_clause}", "", ""],
 ["{Fig} met {T} {prep_site} in the {era_name} and wrote it down twice, differently. {attest_clause}", "", ""],
 ["At {tide} tide, {prep_site}, {T} {v_is} attested in the {era_name} and charged the filing fee on the spot. {attest_clause}", "", ""],
]
FRAMES["aside"] += [
 ["The {era_name} anchor is real history, labeled; the subject filed against it is invented, also labeled.", "", ""],
 ["Route note: {region} is priced in ferry crossings from everywhere, including itself.", "", ""],
 ["The {currency} column is kept separate at {site_short}; conversions are filed as rumours.", "", ""],
 ["Season of attestation: {season}. The press does not travel in it, which may explain the filing.", "", ""],
]
FRAMES["practice"] += [
 ["At {site_short} the practice is {prac}, done in {month} and denied in every other month.", "", ""],
 ["The {era_name} form of {prac_noun} required witnesses; the present form requires only a door.", "", ""],
 ["{Fig} taught {prac} {prep_site}, and charged one true sentence per lesson.", "", ""],
 ["In {region}, {prac} is less a custom than a toll everyone has agreed to call a custom.", "", ""],
]
FRAMES["bylaw"] += [
 ["The bylaw at {site_short} is the same as everywhere, which is the point of it: {bylaw}.", "", ""],
 ["In the {era_name} the rule already ran: {bylaw}. The office merely inherited the underline.", "", ""],
 ["Posted for {month}, renewed without discussion: {bylaw_imp}.", "", ""],
 ["{region} copy of the bylaw adds nothing and omits less: {bylaw}.", "", ""],
]
FRAMES["link"] += [
 ["The {L2} is filed in {region} too, which settles nothing and connects everything.", "", ""],
 ["Consult the {L2} in {season}; it keeps the subject's spare name.", "", ""],
 ["Between this file and the {L2} there is one ferry crossing and a long-standing misunderstanding.", "", ""],
 ["The {L2} returns the subject's calls. The subject does not return the {L2}'s.", "", ""],
]
for _k, _extra in {
 "dated": ["{basis_cap} gives {attested}, and the press has built a shelf on it."],
 "circa": ["About {attested}, says {basis}; about is doing heavy work in that sentence."],
 "attributed": ["{attested} is the attribution; {basis} is the alibi."],
 "disputed": ["{attested} stands in the text; the dispute stands in the margin, taller."],
 "undated-by-design": ["The {era_name} is the date. The press will not be hurried."],
}.items():
    ATTEST_CLAUSES[_k] += _extra
for _k, _extra in {
 "contemporary": ["Filed in {filed}, soon enough that the ink was still an opinion.",
                  "The filing in {filed} annoyed living witnesses, which is how the office dates it."],
 "retroactive": ["It reached the archive in {filed}, {gap} years after the fact, smelling of salt and second thoughts.",
                 "Filed in {filed}; the {gap}-year delay is entered as a local landmark."],
 "deep-retroactive": ["The archive received it in {filed}, {gap} years after the fact, and shelved it beside the future.",
                      "Filed in {filed}, {gap} years late, by clerks who treated the {era_name} as a neighbouring parish."],
}.items():
    FILING_CLAUSES[_k] += _extra

# Typed places: every geo site, authored prep phrase + short form.
PLACES_V2 = [
 ["the Elk River bottoms", "in the Elk River bottoms", "the bottoms"],
 ["the orchard ford", "at the orchard ford", "the ford"],
 ["where the road gives out", "where the road gives out", "the road's end"],
 ["a tidal shelf off Bucksport", "on a tidal shelf off Bucksport", "the shelf"],
 ["a lighthouse that lists to port", "at a lighthouse that lists to port", "the lighthouse"],
 ["the lower ferry landing", "at the lower ferry landing", "the landing"],
 ["the upper Penobscot", "on the upper Penobscot", "the upper river"],
 ["a ferry landing below the ice", "at a ferry landing below the ice", "the landing"],
 ["the falls portage", "at the falls portage", "the portage"],
 ["the vest pocket of a sagamore", "in the vest pocket of a sagamore", "the pocket"],
 ["the lint margin", "in the lint margin", "the margin"],
 ["the warm dark by the coin", "in the warm dark by the coin", "the warm dark"],
 ["a caravanserai east of Samarkand", "at a caravanserai east of Samarkand", "the caravanserai"],
 ["the well of exact change", "at the well of exact change", "the well"],
 ["the apricot shade", "in the apricot shade", "the shade"],
 ["Londinium in the rain", "in Londinium, in the rain", "Londinium"],
 ["a mansio on the road to Rome", "at a mansio on the road to Rome", "the mansio"],
 ["the last milestone", "at the last milestone", "the milestone"],
 ["a granary town on the floodplain", "in a granary town on the floodplain", "the granary town"],
 ["the second-ledger levee", "on the second-ledger levee", "the levee"],
 ["the grain stair", "on the grain stair", "the stair"],
 ["the Nacre Observatory", "at the Nacre Observatory", "the observatory"],
 ["the bell-freezing dome", "under the bell-freezing dome", "the dome"],
 ["the galactic-centre landing", "at the galactic-centre landing", "the landing"],
 ["the salt flats of a forgotten inland sea", "on the salt flats of a forgotten inland sea", "the flats"],
 ["the shoreline office", "at the shoreline office", "the office"],
 ["the white ledger", "beside the white ledger", "the ledger"],
 ["a stair that arrives before it departs", "on a stair that arrives before it departs", "the stair"],
 ["the landing of doors ajar", "at the landing of doors ajar", "the landing"],
 ["the ninth landing", "at the ninth landing", "the landing"],
]

ERA_BANDS = [
 ["chronovisor-deep", "deep"], ["bronze-palaces", "deep"],
 ["bronze-collapse", "deep"], ["iron-thresholds", "deep"],
 ["archaic-doors", "classical"], ["hellenistic-ledgers", "classical"],
 ["roman-roads", "classical"], ["late-antique-ferries", "classical"],
 ["silk-road-caravanserai", "caravan-medieval"], ["viking-winter", "caravan-medieval"],
 ["medieval-petty-offices", "caravan-medieval"],
 ["plague-and-print", "print-colonial"], ["colonial-tidewater", "print-colonial"],
 ["trail-and-obelisk", "modern"], ["rabbit-typescript", "modern"],
 ["cold-war-sky", "modern"], ["internet-doors", "press"],
 ["press-present", "press"],
]

# Figures: [text, bands_csv] — v1 ten kept (empty = all) + 14 tagged.
FIGURES_V2 = [
 ["Bartram Pellbrick-Thwaite", ""], ["a clerk named only in the margin", ""],
 ["Mother Sable of the lower ferry", ""], ["an unnamed woodpecker of unusual authority", ""],
 ["the ninth keeper of the gate", ""], ["a widow who kept the ledger in salt", ""],
 ["Captain Ilex, retired from a navy of one boat", ""],
 ["a cartographer who mapped only departures", ""],
 ["the ferryman's widow, who kept the toll book", ""],
 ["a child who answered every question with a door", ""],
 ["a toll-keeper who accepted only true sentences", "deep,classical"],
 ["the last scribe of the palace archive", "deep"],
 ["a lighthouse keeper who logged weather that had not happened", "caravan-medieval,print-colonial,modern"],
 ["an inspector of damp statistics, name withheld by damp", "modern,press"],
 ["a typesetter who set the footnote before the text", "print-colonial,modern"],
 ["the sagamore's hired girl, who tasted first", "modern"],
 ["a caravan master who priced silence by the measure", "caravan-medieval"],
 ["a monk who copied the same page every winter, differently", "caravan-medieval"],
 ["an astronomer who filed the sky under returned weather", "classical,modern,press"],
 ["a ferryman who charged one click and exact change", "press,modern"],
 ["the widow of the second ledger, keeper of both columns", ""],
 ["a bell-founder who cast one bell too many, on purpose", "caravan-medieval,print-colonial"],
 ["a surveyor who mapped the margin and called it the country", "print-colonial,modern"],
 ["an old keeper who answered questions with a walk to the river", ""],
]
# Practices: [gerund phrase, noun phrase]
PRACTICES_V2 = [
 ["keeping a second ledger for things that had not happened", "the second-ledger keeping"],
 ["reading the sky before the cards, and the cards before the sky", "the sky-before-cards reading"],
 ["leaving one chair empty at every council", "the empty-chair keeping"],
 ["burying the first draft under the threshold", "the threshold burial of drafts"],
 ["counting grain and gold in separate columns, always", "the separate-columns counting"],
 ["answering a question with a door instead of a description", "the answering-with-a-door"],
 ["ferrying one true sentence a day, no more", "the one-true-sentence ferrying"],
 ["writing the footnote first and the text around it", "the footnote-first writing"],
 ["tasting nothing that was not offered twice", "the twice-offered tasting"],
 ["walking the dispute to the river and back", "the river-walk settlement"],
 ["spelling a name correctly exactly once, then never again", "the once-correct spelling"],
 ["returning weather to its owner, with interest", "the weather-returning"],
 ["keeping the toll book in salt", "the salt-ledger keeping"],
 ["arriving by the long way on principle", "the long-way arrival"],
 ["leaving the second verse where it was found", "the second-verse leaving"],
 ["counting companions on arrival and again on departure", "the twice-counting of companions"],
 ["filing the protest with the thing protested", "the protest-filing"],
 ["measuring with a wet rope and recording in spirit", "the wet-rope measuring"],
 ["offering visitors a door, a chair, or a walk", "the door-chair-walk offering"],
 ["sealing opinions in monoliths and walking off", "the monolith-sealing of opinions"],
]
DECLINES_V2 = [
 ["the press ran out of a particular ink", "print-colonial,modern,press"],
 ["everyone who knew the second verse moved away", ""],
 ["the river took the road, politely, over one spring", ""],
 ["it was explained, and explanation is a kind of domestication", ""],
 ["the last keeper sealed it in a monolith and walked off", ""],
 ["the toll was raised to a name, and nobody would pay", ""],
 ["it was photographed, and the photograph was believed instead", "modern,press"],
 ["the palace archive burned, and the copyists copied the ashes", "deep"],
 ["the ferry stopped running and the timetable kept arriving", ""],
 ["the bells froze mid-note and nobody thawed the second one", "caravan-medieval,modern"],
 ["the guild voted it a rumour and the rumour outlived the guild", ""],
 ["the ledger dissolved, honestly, in the first rain", ""],
 ["the road was improved, which is to say straightened past recognition", "print-colonial,modern"],
 ["the keeper's chair was sat in, moved, and apologised to, in that order", ""],
 ["the typescript was filed under a name nobody uses aloud", "modern,press"],
 ["the caravan stopped coming and the well kept exact change anyway", "caravan-medieval"],
 ["the tide table apologised once too often and was believed", ""],
 ["it was indexed, cross-referenced, and thereby lost", "press,modern"],
]
RATINGS_V2 = [
 ["Sound, except on Tuesdays", ""], ["Mostly documented, partly damp", ""],
 ["Reliable in fair weather only", ""], ["Certified by nobody in particular", ""],
 ["True in the margin, doubtful in the text", "disputed"],
 ["Accurate to within one ferry crossing", ""],
 ["Pending since the year of the long frost", "undated-by-design"],
 ["Dated firmly, believed loosely", "dated"],
 ["Circa, and proud of it", "circa"],
 ["Attributed, on evidence the office declines to show", "attributed"],
 ["Disputed in the same ink", "disputed"],
 ["Exact until the flood", ""], ["Sound in winter, hearsay in summer", ""],
 ["Verified by walking there", "dated"],
]
FEES_V2 = [
 ["four pence and a button", "gold"], ["a coin for the ferry, exact change", "gold"],
 ["two names spelled correctly", "gold"], ["one obol, worn smooth", "gold"],
 ["hack-silver to the weight of a rumour", "gold"], ["a penny and an apology", "gold"],
 ["one dried turnip", "grain"], ["a measure of grain, levelled twice", "grain"],
 ["a labour-day, payable in winter", "grain"], ["a salt-cake and the second verse", "grain"],
 ["half a measure and a true story", "grain"], ["one chair, left empty", "grain"],
 ["three hours of awkward silence", "neither"], ["the second verse, if remembered", "neither"],
 ["one true sentence, exact change", "neither"], ["a page of the second ledger", "neither"],
 ["a door left ajar, on purpose", "neither"], ["the name nobody uses aloud, whispered once", "neither"],
]
# appended to tables_author.py by the build step (kept separate for size)
BYLAWS_CORE = [
 ["no practitioner may explain it before breakfast", "do not explain it before breakfast"],
 ["the empty chair is not to be sat in, moved, or apologised to", "do not sit in the empty chair, move it, or apologise to it"],
 ["all disputes are settled by walking to the river and back", "settle disputes by walking to the river and back"],
 ["a door left ajar counts as a decision", "count a door left ajar as a decision"],
 ["grain and gold are counted in separate columns, always", "count grain and gold in separate columns, always"],
 ["whoever names it three times must feed it", "feed whatever you name three times"],
 ["the ledger is kept in salt, so that errors dissolve honestly", "keep the ledger in salt, so errors dissolve honestly"],
 ["visitors are offered a door, a chair, or a walk — never an explanation", "offer visitors a door, a chair, or a walk — never an explanation"],
 ["the toll is one true sentence, exact change only", "pay the toll in one true sentence, exact change only"],
 ["no map may show a road the maker has not walked in winter", "show no road you have not walked in winter"],
 ["no one may count the companions twice in the same crossing", "do not count the companions twice in the same crossing"],
 ["the second verse is not to be hummed within earshot of the ferry", "do not hum the second verse within earshot of the ferry"],
 ["a name spelled correctly is legal tender exactly once", "spend a correctly spelled name exactly once"],
 ["whoever arrives by the short way must explain the long way", "explain the long way if you arrive by the short way"],
 ["the ledger is read aloud only in winter, when errors keep", "read the ledger aloud only in winter"],
 ["no map may show the subject larger than the margin it was found in", "draw the subject no larger than its margin"],
 ["a protest is filed with the thing protested, never instead of it", "file the protest with the thing protested"],
 ["the footnote is written first and the text around it", "write the footnote first"],
]
# office index -> three jurisdiction bylaws (OFFICES order in crawler.py)
BYLAWS_OFFICE = [
 [["the table apologises; the tide does not", "let the table apologise; the tide will not"],
  ["a crossing that moves is filed where it was, and where it is", "file a moving crossing twice"],
  ["timetables are read at slack water only", "read timetables at slack water"]],
 [["a door closed in anger counts as two decisions", "count a door closed in anger twice"],
  ["thresholds are swept outward, never in", "sweep thresholds outward"],
  ["no door is described to a visitor who can be shown it", "show the door; do not describe it"]],
 [["things that have not happened are entered in pencil", "enter unhappened things in pencil"],
  ["the second ledger is balanced against the first, never with it", "balance the ledgers against, never with"],
  ["an error dissolved in salt is still an error, honestly", "let salt dissolve errors honestly"]],
 [["nostalgia filed before the fact is taxed at the ferry", "tax early nostalgia at the ferry"],
  ["no one may miss a thing correctly before it ends", "miss nothing correctly before it ends"],
  ["the vest pocket is searched only by its owner, and then reluctantly", "search the vest pocket reluctantly, if at all"]],
 [["measurements taken with a wet rope are exact in spirit", "measure with a wet rope; record in spirit"],
  ["damp statistics are dried before they are believed", "dry statistics before believing them"],
  ["a statistic that drips is filed under weather", "file dripping statistics under weather"]],
 [["unverified phenomena are pending, never denied", "keep unverified phenomena pending"],
  ["the parent committee is not to be found on purpose", "do not find the parent committee"],
  ["a phenomenon explained before breakfast is re-filed as weather", "re-file explained phenomena as weather"]],
 [["the chair is kept, not empty", "keep the chair; do not call it empty"],
  ["absent members are counted first and excused last", "count absent members first"],
  ["no council sits until the empty chair is acknowledged", "acknowledge the empty chair before sitting"]],
 [["weather returned damaged is returned again, with interest", "return damaged weather with interest"],
  ["winter skies are filed by their longest night", "file winter skies by the longest night"],
  ["returned weather is not to be opened indoors", "do not open returned weather indoors"]],
 [["departures are claimed within one winter or not at all", "claim departures within one winter"],
  ["a drowned road is still a road, for filing purposes", "file drowned roads as roads"],
  ["unclaimed departures accumulate interest in the margin", "let unclaimed departures gather margin interest"]],
 [["overpayment is filed as a rumour", "file overpayment as a rumour"],
  ["exact change is a moral position", "bring exact change"],
  ["the ferry coin is counted once, aloud, and then believed", "count the ferry coin once, aloud"]],
]
BYLAWS_V2 = [[c, i, -1] for c, i in BYLAWS_CORE] + [
 [c, i, oi] for oi, rows in enumerate(BYLAWS_OFFICE) for c, i in rows]

ADVICE_CORE = [
 "If it asks for a receipt, surrender the copy, never the original.",
 "Carry a spare name. The first one gets wet.",
 "Do not applaud. It encourages the tide.",
 "Arrive by the long way; the short way has been under repair since {attested}.",
 "Bring exact change and an inexact story. Both will be accepted, in that order.",
 "If the keeper offers tea, accept. If the keeper offers the ledger, decline politely and leave by the door you did not use.",
 "Count your companions on arrival and again on departure. A difference of one is normal; a difference of two is a story.",
 "Whatever it is doing when you arrive, it was doing it before you arrived. Do not take credit.",
 "If the ferry is late, it is not late. You are early for a different crossing.",
 "Leave the second verse where you found it. It is load-bearing.",
 "If the keeper knows your name, check which spelling.",
 "Pay the toll before you ask the price; the order is the price.",
 "Do not follow the footnotes home. They drift.",
 "Bring a chair you are prepared to leave empty.",
 "Ask for the door, not the description. Descriptions are charged by the word.",
 "If the ledger is kept in salt, do not lick your finger to turn the page.",
 "Walk the dispute to the river. Most of it will not survive the return trip.",
 "Spell your name correctly once. Save the occasion for the ferry.",
]
ADVICE_REGION = {
 "tidal-shelf": ["Consult the tide table, then consult the tide. Believe the second.",
                 "The shelf is dry at low water and honest at high. Plan accordingly."],
 "upper-penobscot": ["The portage is shorter than the argument about the portage.",
                     "Below the ice, knock twice. The landing answers in its own time."],
 "elk-bottoms": ["Where the road gives out, the bottoms begin. That is the whole direction.",
                 "The orchard ford is crossable in winter and merely described in spring."],
 "vest-pocket": ["Mind the coin. It is warm, and it is counted.",
                 "Lint is not lost property here. It is geography."],
 "samarkand-road": ["At the well of exact change, silence is priced by the measure.",
                    "The apricot shade is reserved for those who arrived by caravan or by footnote."],
 "roman-roads": ["Londinium is wet. The mansio is dry. The road between them is the toll.",
                 "Count milestones backward; the last one is the first one, filed late."],
 "floodplain-granaries": ["Grain is counted here, gold is not. Do not confuse the columns at the levee.",
                          "The granary stair is climbed with full hands and descended with exact change."],
 "nacre-heights": ["The dome freezes bells. Bring a note you can spare.",
                   "At the observatory, look up second. The ledger of the sky is kept downstairs."],
 "salt-flats": ["Write it in salt. Errors should dissolve honestly.",
                "The shoreline office keeps office hours at a shoreline that left."],
 "stair-marches": ["The stair arrives before it departs. Mind which landing you are thanked on.",
                   "Doors ajar on the marches are decisions. Do not close another traveller's."],
}
ADVICE_SEASON = {
 "Frost": ["Count the bells before you cross; a missing note is a toll unpaid.",
           "In Frost, the ledger is read aloud. Stay for the errors.",
           "Ice is a road that has not decided. Walk like a footnote."],
 "Thaw": ["In Thaw, every road is two roads. Take the one that is leaving.",
          "Breakup carries the second verse downstream. Do not fish for it.",
          "Mud keeps exact records. Watch where you sign."],
 "Long Light": ["In Long Light, arrive late and be early. The ferry approves.",
                "Haytide tolls are paid in labour and shade, in that order.",
                "The longest day is filed under departures. Bring a spare name."],
 "Return": ["In Return, the toll book fills itself. Check your page.",
            "Firstfrost is a filing deadline. Ledgerdark is the fine.",
            "Come back by the long way. The short way is being remembered."],
}
ADVICE_V2 = ([[t, "", ""] for t in ADVICE_CORE]
  + [[t, reg, ""] for reg, rows in ADVICE_REGION.items() for t in rows]
  + [[t, "", sea] for sea, rows in ADVICE_SEASON.items() for t in rows])

FOOTNOTES_V2 = [
 ["The editors regret that the previous edition spelled this correctly.", "core"],
 ["The inspector disputes the year, the place, and, on reflection, the subject.", "core"],
 ["This footnote was filed late and is therefore true.", "core"],
 ["A marginal hand adds: we tried it the other way in {attested}. Once.", "core"],
 ["The guild denies everything in this paragraph and confirms the rest twice.", "core"],
 ["Measurements were taken with a wet rope and are exact in spirit.", "core"],
 ["The previous keeper sealed his opinion in a monolith. It is still in there.", "core"],
 ["The toll book for {attested} survives. Every entry is the same sentence.", "core"],
 ["A later hand corrects this footnote. The correction is also wrong.", "core"],
 ["The inspector disputes the filing fee and has paid it twice.", "core"],
 ["A later hand corrects the correction. The press has stopped keeping score.", "core"],
 ["Measurements were taken at slack tide and are exact until the flood.", "core"],
 ["The contradiction above is preserved at the guild's request and the office's expense.", "contra"],
 ["Both datings are entered. The press has stopped choosing between its children.", "contra"],
 ["The margin and the text disagree; the binding holds them together out of spite.", "contra"],
 ["This dispute is the oldest continuous institution in the file.", "contra"],
 ["Neither school has been notified. Both have replied.", "contra"],
 ["The columns are not converted. This footnote is counted in neither.", "contra"],
 ["{office} declines to comment, at length, in triplicate.", "office"],
 ["The office motto is quoted in the text and contradicted in the corridor.", "office"],
 ["Filed under protest; the protest is the best-preserved part.", "office"],
 ["The office was founded after the fact and has made up for it in stationery.", "office"],
 ["Jurisdiction is claimed, exercised, and apologised for, in that order.", "office"],
 ["The filing fee was waived, then charged twice, then entered as a rumour.", "office"],
]

# Gloss composition: role frames (L0 kin/origin, L1 rival filing,
# L2 confusion/substitute), head-noun + modifier fragments, and the
# term's own Halluciforn filing miniature {filing}.
GLOSS_ROLES = [
 ["{frag} — the subject is filed beside it; {filing}",
  "kin to the subject by filing, if not by fact — {frag}; {filing}",
  "where the subject's account opens — {frag}; {filing}",
  "the elder entry the subject is shelved against — {frag}; {filing}",
  "named in the same breath as the subject — {frag}; {filing}",
  "the origin the press assigns when pressed — {frag}; {filing}"],
 ["where the other school files the truth: {frag}; {filing}",
  "the rival filing, kept warm by the guild: {frag}; {filing}",
  "entered against the subject in the second ledger, {frag}; {filing}",
  "the objection, given a door of its own: {frag}; {filing}",
  "filed under protest beside the subject, {frag}; {filing}",
  "the other column's answer, {frag}; {filing}"],
 ["frequently confused with the subject; the confusion is load-bearing: {frag}; {filing}",
  "what the ferry carries when it carries nothing else: {frag}; {filing}",
  "a door the subject leaves ajar on purpose, {frag}; {filing}",
  "the part of the subject that travels without it, {frag}; {filing}",
  "counted in grain, never in gold, whatever the subject claims: {frag}; {filing}",
  "a winter name for a summer thing, {frag}; {filing}"],
]
HEAD_FRAG = [
 ["ledger", "kept in salt, errors dissolving honestly"],
 ["ferry", "crosses when it crosses"],
 ["threshold", "swept outward, never in"],
 ["bell", "rung once, in winter"],
 ["archive", "shelved against itself"],
 ["stair", "arrives before it departs"],
 ["garden", "planted in the margin"],
 ["mirror", "shows the other column"],
 ["harbor", "receives visitors under protest"],
 ["chapel", "keeps one chair empty"],
 ["market", "prices silence by the measure"],
 ["observatory", "files the sky under returned weather"],
 ["road", "walked in winter or not at all"],
 ["gate", "kept by the ninth keeper"],
 ["tide", "the table apologises for it"],
 ["footnote", "filed late and therefore true"],
 ["chair", "kept, not empty"],
 ["coin", "exact change, one click"],
 ["orchard", "tasted only when offered twice"],
 ["keeper", "the office has not found the parent committee"],
]
MOD_FRAG = [
 ["salt", "preserved against honest dissolution"],
 ["winter", "attested under ice"],
 ["ninth", "counted last and excused first"],
 ["hollow", "sounds when knocked, answers when left alone"],
 ["gilded", "gold column, grain manners"],
 ["drowned", "still a road, for filing purposes"],
 ["second", "entered in pencil, believed in ink"],
 ["silent", "priced by the measure"],
 ["iron", "older than the office that keeps it"],
 ["paper", "filed before the fact"],
 ["tidal", "exact until the flood"],
 ["ashen", "copied from the ashes, faithfully"],
 ["velvet", "soft enough to be disputed"],
 ["amber", "caravan-priced, ferry-delivered"],
 ["crooked", "straightened past recognition, then restored"],
 ["lunar", "filed by its longest night"],
]

FOOTNOTES_V2 += [
 ["The margin was consulted and answered with a door.", "core"],
 ["This entry was proofread by the tide, which made corrections.", "core"],
 ["The second ledger agrees, which nobody expected.", "core"],
 ["A keeper's note: we tried explaining it. Once.", "core"],
 ["The plate shows the subject from the long way round.", "core"],
 ["Exact change was offered. Exact change was filed as a rumour.", "core"],
 ["Both accounts are bound in the same cover, facing away from each other.", "contra"],
 ["The dispute is load-bearing. Do not renovate.", "contra"],
 ["One school cites the river; the other cites the return trip.", "contra"],
 ["The office motto is obeyed here, which is the contradiction.", "office"],
 ["Jurisdiction was claimed at {site_short} and exercised everywhere else.", "office"],
 ["The protest was filed, stamped, and shelved beside the subject.", "office"],
]
ADVICE_V2 += [[t, "", ""] for t in [
 "If the road gives out, you are most of the way there.",
 "Leave by the door you did not use. It counts as a decision.",
 "The keeper's tea is safe. The keeper's ledger is a commitment.",
 "Bring a true sentence. Spend it last.",
 "Do not sit in the empty chair, however long the council runs.",
 "If the bells are frozen, hum the first verse only.",
 "Ask the ferryman's widow. She keeps the toll book and the truth, separately.",
 "A name spelled correctly is legal tender exactly once. Choose the crossing.",
 "If it is doing nothing when you arrive, wait. Nothing is its mature form.",
 "Count the ferry crossings, then forget the number. Both are required.",
]]
for _k, _extra in {
 "contemporary": ["Filed in {filed}, while the fact could still object."],
 "retroactive": ["The archive took it in {filed}, {gap} years on, and charged the delay to the margin."],
 "deep-retroactive": ["It was filed in {filed}, {gap} years after the fact, under an office that had not been founded when it happened."],
}.items():
    FILING_CLAUSES[_k] += _extra

TABLES = {
 "forms": FORMS, "frames": FRAMES,
 "attest_clauses": ATTEST_CLAUSES, "filing_clauses": FILING_CLAUSES,
 "places_v2": PLACES_V2, "era_bands": ERA_BANDS,
 "figures": FIGURES_V2, "practices": PRACTICES_V2,
 "declines": DECLINES_V2, "ratings": RATINGS_V2, "fees": FEES_V2,
 "bylaws": BYLAWS_V2, "advice": ADVICE_V2, "footnotes": FOOTNOTES_V2,
 "gloss_roles": GLOSS_ROLES, "head_frag": HEAD_FRAG, "mod_frag": MOD_FRAG,
}

def blob():
    return json.dumps(TABLES, ensure_ascii=False, separators=(",", ":"))

def main():
    b = blob()
    assert "`" not in b and "${" not in b and "'''" not in b
    (HERE / "tables.json").write_text(b + "\n")
    for name, pat in [
        ("crawler.py", r"(?s)(# V2-TABLES-BEGIN\n).*?(# V2-TABLES-END)"),
        ("index.html", r"(?s)(/\* V2-TABLES-BEGIN \*/\n).*?(/\* V2-TABLES-END \*/)"),
    ]:
        p = HERE / name
        src = p.read_text()
        if name == "crawler.py":
            inject = "\\1TABLES_V2 = json.loads(r'''" + b + "''')\n\\2"
        else:
            inject = "\\1const TABLES_V2=JSON.parse(`" + b + "`);\n\\2"
        out, n = re.subn(pat, inject.replace("\\", "\\\\").replace("\\\\1", "\\1").replace("\\\\2", "\\2"), src, count=1)
        assert n == 1, f"markers not found in {name}"
        p.write_text(out)
        print(f"injected {len(b)} bytes into {name}")
    print("tables.json written;",
          "frames", sum(len(v) for v in FRAMES.values()),
          "bylaws", len(BYLAWS_V2), "advice", len(ADVICE_V2),
          "footnotes", len(FOOTNOTES_V2), "figures", len(FIGURES_V2))

if __name__ == "__main__":
    main()
