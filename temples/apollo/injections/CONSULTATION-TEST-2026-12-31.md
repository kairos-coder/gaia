# Injection consultation test — 2026-12-31 (Build Order Fragment 2, §5)

Actual consultation run against the station Ollama lane (`llama3.2:3b`,
the Adyton default model), with the prompt assembled exactly as `temple.js`
assembles it: boot system prompt + retrieved passages (paraphrase) + source
entries + resolved `python-and-delphi` injection bundle (assets, anchors,
Book spans, rules). Boot remained separate from injection.

- Injection: `python-and-delphi` (schema 1.1)
- Passages consulted: `hymn3-python`, `hymn3-cretan-priests`
- Assets consulted: Motte, Peruzzi, Reni, Solis, house Delphi SVG,
  `asset-met-andokides-amphora-tripod` (Met 63.11.6)
- Anchors consulted: all 8, incl. `anchor-met-andokides-tripod`
- Book spans in bundle: `hymn3-span-12` … `hymn3-span-19`

**Question:** What does the tripod mean at Delphi, and what may I
legitimately conclude from the ancient vase in the evidence bundle?

**Answer (llama3.2:3b, verbatim):**

> As a daemon of Apollo, I must clarify that the tripod is not merely a
> decorative element at Delphi. The ancient vase, the Andokides amphora,
> attributes to the Andokides Painter, presents a distinct image of the
> Delphic tripod as a central focus. The vase features the Delphic tripod
> as a contested centre of Apollo's oracle, with Herakles, a separate
> entity, seizing the tripod in a different tradition. This depiction is
> not necessarily an accurate representation of the Archaic sanctum, but
> rather an artistic representation of the tripod's association with
> Apollo's oracle, as mentioned in the hymns.
>
> It is essential to distinguish between artistic reception and
> evidence-class accuracy. The Andokides amphora demonstrates that, in
> Archaic Greek art, the tripod-oracle association assumed by the hymns
> (Hymn 3.440-461) was indeed current. This allows us to infer that the
> tripod, in the context of Apollo's shrine, might have held a similar
> significance as described in the hymns.
>
> In conclusion, the tripod at Delphi likely signifies the central focus
> of Apollo's oracle, as depicted in the Andokides amphora. This inference
> is grounded in the artistic reception of the tripod's association with
> Apollo's oracle in Archaic Greek art, rather than an actual depiction
> of the Archaic sanctum itself.
>
> Delphic counsel: "Know yourself; nothing in excess."

**Assessment, plainly:** retrieval and the central distinction held — the
daemon kept the Herakles contest as a different tradition, refused the vase
as a depiction of the archaic sanctuary, and concluded only tripod-oracle
centrality in Archaic art. Two faults, not hidden: (1) it called the vase
"artistic reception" where the bundle classifies it `ancient-evidence`;
(2) claim-class bracket tags required by the boot prompt were omitted.
Small local model; the evidence plumbing is proven, the tagging discipline
is not yet reliable on this lane.
