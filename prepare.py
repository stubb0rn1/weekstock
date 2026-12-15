"""Python 3.9+, stdlib. Usage: python prepare.py [path/to/Suppy_Chain_Shipment_Data.csv]
USAID SCMS delivery history via a public GitHub mirror. Line-level observations,
not complete orders. The source does not identify the original promise date.
"""
from collections import Counter, defaultdict
import csv
from datetime import datetime
import hashlib
import io
import json
import locale
from pathlib import Path
import sys
from urllib.request import urlopen

URL = "https://raw.githubusercontent.com/jacobtrcook/supply-chain-freight-cost-prediction/main/data/Suppy_Chain_Shipment_Data.csv"
SHA256 = "8c55c1be5edc775c7aab4c954696083e8c0f11807f110b4d8340d18f58b1c835"


def parse(value):
    for fmt in ("%m/%d/%Y", "%d-%b-%y", "%Y-%m-%d"):
        try:
            return datetime.strptime(value.strip(), fmt).date().isoformat()
        except ValueError:
            pass
    return ""


def token(value):
    return hashlib.sha256(value.strip().encode()).hexdigest()[:12] if value.strip() else ""


def prepare(stream):
    rows = []
    omitted = Counter()
    orders = defaultdict(list)
    for r in csv.DictReader(stream):
        po = parse(r["po sent to vendor date"])
        due = parse(r["scheduled delivery date"])
        actual = parse(r["delivered to client date"])
        recorded = parse(r["delivery recorded date"])
        qty = int(r["line item quantity"])
        if not (po and due and actual):
            omitted["missingDate"] += 1
        elif due < po:
            omitted["scheduleBeforePO"] += 1
        elif actual < po:
            omitted["deliveryBeforePO"] += 1
        elif qty <= 0:
            omitted["nonPositiveQty"] += 1
        else:
            order = token(r["po / so #"])
            row = [po, due, actual, qty, r["shipment mode"].strip() or "Unknown",
                   token(r["item description"]), recorded, order]
            rows.append(row)
            orders[order].append(row)
    rows.sort(key=lambda row: row[0])
    print("Kept:", len(rows), "excluded:", omitted)
    print("PO years:", Counter(r[0][:4] for r in rows), rows[0][0], rows[-1][0])
    print("Modes:", Counter(r[4] for r in rows))
    print("Unique PO, repeated PO, different PO days, due, actual:", len(orders),
          sum(len(g) > 1 for g in orders.values()),
          *[sum(len({r[i] for r in g}) > 1 for g in orders.values()) for i in (0, 1, 2)])
    print("Late, missing record, earlier record, later record:",
          sum(r[2] > r[1] for r in rows), sum(not r[6] for r in rows),
          sum(bool(r[6]) and r[6] < r[2] for r in rows), sum(r[6] > r[2] for r in rows))
    return dict(source="USAID SCMS Delivery History, line items via jacobtrcook",
                url=URL, sha256=SHA256, excluded=omitted,
                fields=["po", "scheduled", "actual", "qty", "mode", "itemKey", "recorded", "orderKey"],
                rows=rows)


if __name__ == "__main__":
    locale.setlocale(locale.LC_TIME, "C")
    if len(sys.argv) > 1:
        raw = Path(sys.argv[1]).read_bytes()
    else:
        with urlopen(URL, timeout=90) as response:
            raw = response.read()
    if hashlib.sha256(raw).hexdigest() != SHA256:
        raise ValueError("Source changed. Check the file and schema before rebuilding.")
    data = prepare(io.StringIO(raw.decode("utf-8-sig")))
    js = "// Selected SCMS line items. Keys are pseudonyms. See prepare.py.\n"
    js += "const supplyData = " + json.dumps(data, separators=(",", ":")) + ";\n"
    js += "if (typeof module !== 'undefined') module.exports = supplyData;\n"
    Path(__file__).with_name("supply-data.js").write_bytes(js.encode("utf-8"))
