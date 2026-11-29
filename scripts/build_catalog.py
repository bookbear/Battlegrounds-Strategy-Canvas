#!/usr/bin/env python3
"""
HearthstoneJSON (jaJP / enUS) からバトルグラウンド戦略マップ用の
軽量・日英バイリンガルカードカタログ (data/bg_catalog.json) を生成するスクリプト。
"""

import gzip
import json
import os
import re
import sys
import time
import urllib.request

RACE_NORMALIZE = {
    "ABERRATION": "ABERRATION",
    "UNDEAD": "UNDEAD",
    "ELEMENTAL": "ELEMENTAL",
    "ELEMENTALS": "ELEMENTAL",
    "QUILBOAR": "QUILBOAR",
    "QUILLBOAR": "QUILBOAR",
    "DRAGON": "DRAGON",
    "MURLOC": "MURLOC",
    "MECHANICAL": "MECH",
    "MECH": "MECH",
    "DEMON": "DEMON",
    "PIRATE": "PIRATE",
    "BEAST": "BEAST",
    "NAGA": "NAGA",
    "ALL": "ALL",
}

EXCLUDED_HERO_PREFIXES = (
    "TB_BaconShopBob",
    "TB_BaconShop_HERO_KelThuzad",
    "TB_BaconShop_8P_Player",
    "TB_BaconShop_HERO_PH",
    "BG_ShopKeeper",
)

IMPORTANT_NON_POOL_IDS = {
    "BG20_GEM",          # 血の宝石
    "BG26_813t",         # ゴールデナイザー
    "BG28_509",          # ブランの祝福
    "BG28_843",          # タイタスのトリビュート
    "TB_BaconShop_Triples_01",  # トリプル報酬
}


def clean_text(raw_text: str, lang: str = "ja") -> str:
    if not raw_text:
        return ""
    text = raw_text.replace("[x]", "").replace("\xa0", " ").replace("$", "")
    text = re.sub(r"<[^>]+>", "", text)
    if lang == "ja":
        text = re.sub(r"\s*\n+\s*", "", text)
        text = re.sub(r"（0[回枚個体]?）$", "", text)
        text = re.sub(r"\(0\)$", "", text).strip()
    else:
        text = re.sub(r"\s*\n+\s*", " ", text)
        text = re.sub(r"\s{2,}", " ", text)
        text = re.sub(r"\s*\(0\)$", "", text).strip()
    return text


def fetch_cards(locale: str) -> list:
    url = f"https://api.hearthstonejson.com/v1/latest/{locale}/cards.json"
    print(f"Fetching {url} ...")
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (BG-Strategy-Canvas/1.0)",
            "Accept-Encoding": "gzip",
        },
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        raw = resp.read()
        if resp.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        return json.loads(raw.decode("utf-8"))


def normalize_races(raw_list) -> list:
    out = []
    for r in raw_list or []:
        norm = RACE_NORMALIZE.get(r, r)
        if norm and norm not in out:
            out.append(norm)
    return out


def build_catalog() -> dict:
    ja_cards = fetch_cards("jaJP")
    en_cards = fetch_cards("enUS")

    ja_by_dbf = {c["dbfId"]: c for c in ja_cards if "dbfId" in c}
    ja_by_id = {c["id"]: c for c in ja_cards if "id" in c}
    en_by_id = {c["id"]: c for c in en_cards if "id" in c}
    en_by_dbf = {c["dbfId"]: c for c in en_cards if "dbfId" in c}

    entries = []
    seen_ids = set()

    def get_en_card(c):
        return en_by_id.get(c.get("id", "")) or en_by_dbf.get(c.get("dbfId")) or {}

    def build_golden_data(c):
        gc = None
        prem_dbf = c.get("battlegroundsPremiumDbfId")
        if prem_dbf:
            gc = ja_by_dbf.get(prem_dbf)
        if not gc and c.get("id"):
            gc = ja_by_id.get(c["id"] + "_G")
        if not gc:
            return None
        gc_en = get_en_card(gc)
        return {
            "id": gc.get("id", ""),
            "atk": gc.get("attack"),
            "hp": gc.get("health"),
            "text": clean_text(gc.get("text", ""), "ja"),
            "textEn": clean_text(gc_en.get("text", ""), "en"),
        }

    # 1. Minions (Pool Minions + Timewarped Minions + Non-Pool BG Minions/Tokens/Buddies)
    for c in ja_cards:
        cid = c.get("id", "")
        if not cid or cid in seen_ids:
            continue
        ctype = c.get("type")
        is_pool_minion = bool(c.get("isBattlegroundsPoolMinion"))
        is_timewarp = bool(c.get("battlegroundsTimewarpCard"))
        is_buddy = bool(c.get("isBattlegroundsBuddy")) or ctype == "BATTLEGROUND_HERO_BUDDY"
        is_bg_token_or_minion = (
            ctype == "MINION"
            and (c.get("set") == "BATTLEGROUNDS" or cid.startswith(("BG", "TB_Bacon")))
        )

        # Skip golden cards directly in main list (attached via `golden` property)
        if c.get("battlegroundsNormalDbfId") or cid.endswith("_G"):
            continue

        if (ctype == "MINION" and (is_pool_minion or is_timewarp or is_bg_token_or_minion)) or is_buddy:
            ec = get_en_card(c)
            raw_races = c.get("races") or ([c["race"]] if c.get("race") else [])
            tribes = normalize_races(raw_races)
            assoc_tribes = normalize_races(c.get("battlegroundsAssociatedRaces"))

            category = "TIMEWARP" if (is_timewarp and not is_pool_minion) else "MINION"
            entry = {
                "id": cid,
                "dbfId": c.get("dbfId"),
                "category": category,
                "cardType": "MINION",
                "name": c.get("name") or cid,
                "nameEn": ec.get("name") or c.get("name") or cid,
                "text": clean_text(c.get("text", ""), "ja"),
                "textEn": clean_text(ec.get("text", ""), "en"),
                "tier": c.get("techLevel"),
                "cost": c.get("cost") if is_timewarp else None,
                "atk": c.get("attack", 0),
                "hp": c.get("health", 0),
                "tribes": tribes,
                "assocTribes": assoc_tribes,
                "inPool": is_pool_minion,
                "duosOnly": bool(c.get("isBattlegroundsDuosExclusive")),
            }
            golden = build_golden_data(c)
            if golden:
                entry["golden"] = golden
            entries.append(entry)
            seen_ids.add(cid)

    # 2. Tavern Spells & Important BG Spells + Timewarped Spells + Spellcraft Spells
    for c in ja_cards:
        cid = c.get("id", "")
        if not cid or cid in seen_ids or cid.endswith("_G"):
            continue
        ctype = c.get("type")
        is_pool_spell = bool(c.get("isBattlegroundsPoolSpell"))
        is_bg_spell = ctype == "BATTLEGROUND_SPELL"
        is_timewarp = bool(c.get("battlegroundsTimewarpCard"))
        is_important_extra = cid in IMPORTANT_NON_POOL_IDS
        is_spellcraft_or_bg_gen_spell = (
            ctype == "SPELL"
            and not c.get("isBattlegroundsDarkGift")
            and (c.get("set") == "BATTLEGROUNDS" or cid.startswith("BG"))
            and bool(c.get("name"))
        )

        if (
            is_pool_spell
            or is_bg_spell
            or (is_timewarp and ctype in ("SPELL", "BATTLEGROUND_SPELL"))
            or is_important_extra
            or is_spellcraft_or_bg_gen_spell
        ):
            ec = get_en_card(c)
            assoc_tribes = normalize_races(c.get("battlegroundsAssociatedRaces"))
            category = "TIMEWARP" if (is_timewarp and not is_pool_spell) else "SPELL"
            entry = {
                "id": cid,
                "dbfId": c.get("dbfId"),
                "category": category,
                "cardType": "SPELL",
                "name": c.get("name") or cid,
                "nameEn": ec.get("name") or c.get("name") or cid,
                "text": clean_text(c.get("text", ""), "ja"),
                "textEn": clean_text(ec.get("text", ""), "en"),
                "tier": c.get("techLevel"),
                "cost": c.get("cost"),
                "tribes": [],
                "assocTribes": assoc_tribes,
                "inPool": bool(is_pool_spell),
                "duosOnly": bool(c.get("isBattlegroundsDuosExclusive")),
            }
            entries.append(entry)
            seen_ids.add(cid)

    # 3. Dark Gifts (悪夢の恵み) - merge `t` scaling sub-variants cleanly
    dg_cards = [c for c in ja_cards if c.get("isBattlegroundsDarkGift")]
    dg_by_id = {c["id"]: c for c in dg_cards if "id" in c}
    for c in sorted(dg_cards, key=lambda x: x.get("id", "")):
        cid = c.get("id", "")
        if not cid or cid in seen_ids:
            continue
        is_placeholder = cid == "BG36_MidGameEffect_000t51"
        if cid.endswith("t") and cid != "BG36_MidGameEffect_000t" and cid[:-1] in dg_by_id:
            continue

        ec = get_en_card(c)
        text_ja = clean_text(c.get("text", ""), "ja")
        text_en = clean_text(ec.get("text", ""), "en")

        sub_var = dg_by_id.get(cid + "t")
        variant_text = None
        if sub_var:
            variant_text = clean_text(sub_var.get("text", ""), "ja")

        entry = {
            "id": cid,
            "dbfId": c.get("dbfId"),
            "category": "DARK_GIFT",
            "cardType": "DARK_GIFT",
            "name": c.get("name") or cid,
            "nameEn": ec.get("name") or c.get("name") or cid,
            "text": text_ja,
            "textEn": text_en,
            "tier": None,
            "cost": 3,
            "tribes": [],
            "assocTribes": normalize_races(c.get("battlegroundsAssociatedRaces")),
            "inPool": not is_placeholder,
            "duosOnly": bool(c.get("isBattlegroundsDuosExclusive")),
        }
        if variant_text and variant_text != text_ja:
            entry["variantText"] = variant_text
        entries.append(entry)
        seen_ids.add(cid)

    # 4. Trinkets (装飾品: 下級 / 上級) - keep secondary duplicates as inPool=False so dbfId lookup always succeeds
    seen_trinket_sigs = set()
    for c in sorted(
        (x for x in ja_cards if x.get("type") == "BATTLEGROUND_TRINKET"),
        key=lambda x: x.get("id", ""),
    ):
        cid = c.get("id", "")
        if not cid or cid in seen_ids or cid.endswith("_G"):
            continue
        school = c.get("spellSchool", "")
        slot = "GREATER" if school == "GREATER_TRINKET" else "LESSER"
        text_ja = clean_text(c.get("text", ""), "ja")
        sig = (c.get("name"), slot, text_ja)
        is_primary = sig not in seen_trinket_sigs
        seen_trinket_sigs.add(sig)

        ec = get_en_card(c)
        assoc_tribes = normalize_races(c.get("battlegroundsAssociatedRaces"))
        entry = {
            "id": cid,
            "dbfId": c.get("dbfId"),
            "category": "TRINKET",
            "cardType": "TRINKET",
            "trinketSlot": slot,
            "name": c.get("name") or cid,
            "nameEn": ec.get("name") or c.get("name") or cid,
            "text": text_ja,
            "textEn": clean_text(ec.get("text", ""), "en"),
            "tier": None,
            "cost": c.get("cost", 0),
            "tribes": [],
            "assocTribes": assoc_tribes,
            "inPool": is_primary,
            "duosOnly": bool(c.get("isBattlegroundsDuosExclusive")),
        }
        entries.append(entry)
        seen_ids.add(cid)

    # 5. Heroes (バトルグラウンド ヒーロー + 変身後BGヒーロー + ヒーローパワー)
    for c in sorted(
        (
            x
            for x in ja_cards
            if (
                x.get("battlegroundsHero")
                or (
                    x.get("type") == "HERO"
                    and x.get("set") == "BATTLEGROUNDS"
                    and bool(x.get("name"))
                )
            )
            and not x.get("battlegroundsSkinParentId")
        ),
        key=lambda x: x.get("id", ""),
    ):
        cid = c.get("id", "")
        if not cid or cid in seen_ids or "_SKIN_" in cid:
            continue
        if any(cid.startswith(pfx) for pfx in EXCLUDED_HERO_PREFIXES):
            continue
        ec = get_en_card(c)
        hp_obj = None
        hp_dbf = c.get("heroPowerDbfId")
        if hp_dbf and hp_dbf in ja_by_dbf:
            hpc = ja_by_dbf[hp_dbf]
            hpc_en = get_en_card(hpc)
            hp_obj = {
                "id": hpc.get("id", ""),
                "name": hpc.get("name", ""),
                "nameEn": hpc_en.get("name", ""),
                "cost": hpc.get("cost"),
                "text": clean_text(hpc.get("text", ""), "ja"),
                "textEn": clean_text(hpc_en.get("text", ""), "en"),
            }

        entry = {
            "id": cid,
            "dbfId": c.get("dbfId"),
            "category": "HERO",
            "cardType": "HERO",
            "name": c.get("name") or cid,
            "nameEn": ec.get("name") or c.get("name") or cid,
            "text": hp_obj["text"] if hp_obj else clean_text(c.get("text", ""), "ja"),
            "textEn": hp_obj["textEn"] if hp_obj else clean_text(ec.get("text", ""), "en"),
            "tier": None,
            "cost": hp_obj["cost"] if hp_obj else None,
            "hp": c.get("health", 30),
            "armor": c.get("armor", 0),
            "tribes": [],
            "assocTribes": normalize_races(c.get("battlegroundsAssociatedRaces")),
            "inPool": bool(c.get("battlegroundsHero")),
            "duosOnly": bool(c.get("isBattlegroundsDuosExclusive")),
            "heroPower": hp_obj,
        }
        entries.append(entry)
        seen_ids.add(cid)

    # Sort cleanly: inPool first -> Tier asc -> Cost asc -> Name -> ID (deterministic)
    entries.sort(
        key=lambda e: (
            e["category"],
            0 if e.get("inPool") else 1,
            e.get("tier") if e.get("tier") is not None else 99,
            e.get("cost") if e.get("cost") is not None else 99,
            e.get("name", ""),
            e.get("id", ""),
        )
    )

    counts = {}
    for e in entries:
        counts[e["category"]] = counts.get(e["category"], 0) + 1

    return {
        "version": 2,
        "generatedAt": int(time.time()),
        "source": "HearthstoneJSON (latest jaJP / enUS)",
        "counts": counts,
        "cards": entries,
    }


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_path = os.path.join(root_dir, "data", "bg_catalog.json")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    catalog = build_catalog()

    # Skip rewriting if card content is unchanged (avoids noisy timestamp-only commits in CI)
    if os.path.isfile(out_path):
        try:
            with open(out_path, "r", encoding="utf-8") as f:
                existing = json.load(f)
            if (
                existing.get("version") == catalog["version"]
                and existing.get("counts") == catalog["counts"]
                and existing.get("cards") == catalog["cards"]
            ):
                print("No card data changes detected; keeping existing bg_catalog.json.")
                return
        except Exception:
            pass

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(out_path) / 1024
    print(f"Saved {out_path} ({size_kb:.1f} KB)")
    print("Counts:", catalog["counts"])


if __name__ == "__main__":
    main()
