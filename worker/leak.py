"""Canary leak check: grep loop-visible text for planted canary strings.

A hit blocks the revision. Hit reports name the source only, never the
canary value, so the check itself does not spread the string into logs.
"""


def leak_check(named_texts, canaries):
    """named_texts: {source name: text}. canaries: iterable of strings.

    Returns {passed, hits: [source names], checked: canary count}.
    """
    needles = [c for c in (canaries or []) if c]
    hits = []
    for source, text in (named_texts or {}).items():
        if not text:
            continue
        if any(c in text for c in needles):
            hits.append(source)
    return {"passed": not hits, "hits": hits, "checked": len(needles)}
