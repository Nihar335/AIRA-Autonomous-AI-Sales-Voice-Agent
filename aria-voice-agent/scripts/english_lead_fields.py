"""One-off: rewrite leads' need, budget, timeline, authority and company in English.

Calls from before the CRM saved these in English kept the customer's own words
("naku voice agent kavali"), which the Sales page can't show to an English reader.
New calls already save English (see analysis.TURN_PROMPT and tools.save_lead_info).

    python scripts/english_lead_fields.py           # show what would change
    python scripts/english_lead_fields.py --apply   # write it (back up data/crm.db first)

updated_at is left alone, so the Sales page's "last active" times don't change.
"""
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import config  # noqa: E402
import llm  # noqa: E402

FIELDS = ("need", "budget", "timeline", "authority", "company")

PROMPT = """You clean CRM fields for an Indian sales team. Each lead below has fields the customer said on a call,
sometimes in Telugu, Hindi, Kannada or Hinglish, in their own script or in Latin letters.
Return ONLY JSON: {"leads": [{"id": <same id>, "<field>": "<English>", ...}]}
Include ONLY fields that are not English (another language, in any script). Leave out every field that is already
English, even if it is long or oddly worded: those are not yours to change. Leave out leads with nothing to translate.
Write need, timeline and authority as short labels, not sentences: "a voice agent", "within about a month", "owner".
Keep numbers, amounts and business names exactly (₹, k, lakh). Never add facts or guess numbers. null stays null.
Common words: sumaru = about, nela = month, nelalu = months, rojullo = within (days), kavali = want/need,
kharcha = cost, mahina/mahine = month, yajamani = owner."""


def main(apply: bool) -> None:
    db = sqlite3.connect(config.CRM_DB_PATH)
    db.row_factory = sqlite3.Row
    leads = [dict(r) for r in db.execute(f"SELECT id, {', '.join(FIELDS)} FROM leads")]
    data, _ = llm.chat_json(PROMPT, [{"role": "user", "content": json.dumps(leads, ensure_ascii=False)}],
                            temperature=0.0)
    by_id = {l["id"]: l for l in leads}
    changes = []
    for row in data.get("leads", []):
        old = by_id.get(row.get("id"))
        if not old:
            continue
        new = {f: row.get(f) for f in FIELDS if row.get(f) and old[f] and row.get(f) != old[f]}
        if new:
            changes.append((old["id"], new))
            for f, v in new.items():
                print(f"lead {old['id']:>3} {f:<9} {old[f]!r} -> {v!r}")
    if not changes:
        print("Nothing to change.")
        return
    if not apply:
        print(f"\n{len(changes)} lead(s) would change. Run with --apply to write.")
        return
    for lead_id, new in changes:
        db.execute(f"UPDATE leads SET {', '.join(f + ' = ?' for f in new)} WHERE id = ?", (*new.values(), lead_id))
    db.commit()
    print(f"\nUpdated {len(changes)} lead(s).")


if __name__ == "__main__":
    main("--apply" in sys.argv)
