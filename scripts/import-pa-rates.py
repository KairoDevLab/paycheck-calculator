"""Import the 2026 DCED real-time EIT / PIT / LST register CSV for all counties."""
import csv
import json
import re
import sys
from datetime import datetime
from decimal import Decimal
from pathlib import Path


def start_month(*dates):
    return max((datetime.strptime(date, "%m/%d/%Y").month for date in dates if date.endswith("/2026")), default=1)


def import_register(path):
    with open(path, encoding="utf-8-sig", newline="") as source:
        rows = csv.reader(source)
        header = next(rows)
        if len(header) != 68 or header[11] != "S_EIT_EFFV" or header[20] != "Textbox435":
            raise ValueError("Check the DCED export layout before importing")
        records = {}
        for row in rows:
            if not row:
                continue
            key = row[2] + "-" + row[4]
            if (row[0] != "2026" or not re.fullmatch(r"\d{6}-\d{6}", key) or key in records
                    or Decimal(row[8]) + Decimal(row[10]) != Decimal(row[13]) or Decimal(row[12])
                    or int(row[16]) + int(row[18]) != int(row[20])):
                raise ValueError("Review the official rates for " + key)
            district = re.sub(r" S ?D$", "", row[5]).title()
            record = [row[3].title(), row[1].title(), district, float(row[13]), float(row[6]), int(row[20])]
            dates = [start_month(row[9], row[11]), start_month(row[7]), start_month(row[17], row[19])]
            if max(dates) > 1:
                record.extend(dates)
            records[key] = record
    if len(records) != 2627 or len({r[1] for r in records.values()}) != 67:
        raise ValueError("Expected the full statewide 2026 register")
    return records


records = import_register(sys.argv[1])
target = Path(__file__).resolve().parents[1] / "dist/pennsylvania-rates.mjs"
with target.open("w", encoding="utf-8") as output:
    output.write("// DCED 2026 real-time register · https://dced.pa.gov/local-government/local-income-tax-information/psd-codes-and-eit-rates/\n")
    output.write("// Municipality ID-school ID: municipality, county, district, resident %, nonresident %, annual LST, optional start months in the same order.\n")
    output.write("export const register = {\n")
    for key, values in sorted(records.items()):
        output.write(f'  "{key}":{json.dumps(values, separators=(",", ":"))},\n')
    output.write("};\n")
