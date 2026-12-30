"""Optional, independent XOR comparison of a local build with KLayout."""
import json
from pathlib import Path
import sys

import klayout.db as db


def compare(stream, example, layers):
    layout = db.Layout()
    layout.read(str(stream))
    cell = layout.cell(example["top"])
    if cell is None or abs(layout.dbu - example["unit"]) > 1e-12:
        raise ValueError(f"Check cell or database unit in {stream.name}")
    for key, pair in layers.items():
        index = layout.find_layer(*map(int, pair.split("/")))
        reference = db.Region() if index is None else db.Region(cell.begin_shapes_rec(index))
        imported = db.Region()
        for box in example["shapes"][key]:
            dbu_box = [round(x / layout.dbu) for x in box]
            if any(abs(a * layout.dbu - b) > 1e-9 for a, b in zip(dbu_box, box)):
                raise ValueError(f"Coordinate off the GDS grid in {key}")
            imported.insert(db.Box(*dbu_box))
        mismatch = reference ^ imported
        if not mismatch.is_empty():
            raise ValueError(f"{stream.name} {key} mismatch at {mismatch.bbox()}")
        print(f"{stream.name} {key}   XOR = 0   {reference.merged().size()} merged shapes")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit("Usage: python verify.py index.html layout.gds [other.gds ...]")
    page = Path(sys.argv[1]).read_text()
    model = json.JSONDecoder().raw_decode(page.split("const deviceData=", 1)[1])[0]
    sources = {}
    for name in sys.argv[2:]:
        db_file = db.Layout()
        db_file.read(name)
        for top in db_file.top_cells():
            if top.name in sources:
                raise ValueError("Use unique top cell names")
            sources[top.name] = Path(name)
    for example in model["examples"]:
        compare(sources.pop(example["top"]), example, model["layers"])
    if sources:
        raise ValueError("Some input cells are missing from the preview")
