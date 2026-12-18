from typing import Dict, List


def group_split_by_field(samples: List[Dict]) -> Dict[str, List[Dict]]:
    """
    Assigns all verified samples sharing the same physical field_id to a single
    train/val/test split to prevent spatial background data leakage.
    Only samples with status == 'VERIFIED' are included.
    """
    verified = [s for s in samples if s.get("status") == "VERIFIED"]
    field_ids = sorted({s["field_id"] for s in verified})
    splits = {"train": [], "val": [], "test": []}

    field_to_split = {}
    for idx, fid in enumerate(field_ids):
        if idx % 5 == 0:
            field_to_split[fid] = "test"
        elif idx % 5 == 1:
            field_to_split[fid] = "val"
        else:
            field_to_split[fid] = "train"

    for s in verified:
        splits[field_to_split[s["field_id"]]].append(s)
    return splits
