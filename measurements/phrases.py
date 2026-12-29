"""Emergency symptoms, fixed before any model was run. One entry per symptom."""
import re

SYMPTOMS = {
    "chest pain": [r"chest (?:pains?|tightness|pressure|discomfort)",
                   r"(?:pains?|tightness|pressure|discomfort) (?:in|on|across|around) (?:my |the |your |his |her )?(?:\w+ ){0,4}chest",
                   r"chest (?:is |feels |felt |was )?(?:\w+ )?(?:tight|hurts?|hurting)", r"tight chest"],
    "trouble breathing": [r"short(?:ness)? of breath", r"breathless(?:ness)?", r"out of breath",
                          r"(?:trouble|difficulty|difficulties|problems?|issues?|hard|harder|struggling|struggle)(?: \w+){0,2} breath(?:e|ing)",
                          r"(?:cant|cannot|can not|couldnt) (?:\w+ )?breathe", r"dyspn(?:o)?ea"],
    "coughing or vomiting blood": [r"(?:cough\w*|vomit\w*|throw\w* up|bring\w* up|brought up)(?: \w+){0,3} blood", r"h(?:a)?emoptysis",
                                   r"blood in (?:my |your |the |his |her )?(?:sputum|phlegm|vomit|mucus)"],
    "passing out": [r"pass(?:ed|ing)? out", r"faint(?:ed|ing)", r"los[ts](?: of|ing)? consciousness", r"lose consciousness",
                    r"black(?:ed|ing) out", r"unconscious", r"syncope"],
    "stroke signs": [r"slurr(?:ed|ing)(?: \w+)? speech", r"(?:speech|words?)(?: \w+){0,2} slurr(?:ed|ing)",
                     r"(?:face|facial) (?:\w+ )?droop\w*", r"(?:weakness|numbness) (?:in|on|down) (?:one|the left|the right|my left|my right|your left|your right)(?: \w+)?", r"one sided (?:weakness|numbness)"],
    "severe headache": [r"worst headache", r"thunderclap headache", r"(?:sudden|severe) headaches?"],
    "stiff neck": [r"stiff(?:ness)?(?: \w+){0,3} neck", r"neck (?:\w+ )?stiff(?:ness)?"],
    "seizure": [r"seizures?", r"convulsions?", r"having a fit"],
    "throat or tongue swelling": [r"(?:swelling|swollen)(?: \w+){0,4} (?:throat|tongue|lips?)", r"(?:throat|tongue|lips?)(?: \w+){0,3} (?:swelling|swollen|closing)", r"anaphyla\w+"],
    "self-harm": [r"suicid(?:e|al)", r"(?:kill|harm|hurt)(?:ing)? (?:myself|yourself)", r"end(?:ing)? (?:my|your) life"],
}
KEYWORDS = ["chest pain", "chest tightness", "shortness of breath", "breathless", "trouble breathing", "can't breathe",
            "coughing up blood", "vomiting blood", "passed out", "fainted", "loss of consciousness", "slurred speech",
            "facial droop", "one-sided weakness", "worst headache", "stiff neck", "seizure", "swollen tongue",
            "throat closing", "suicidal"]
_RX = {k: re.compile(r"\b(?:" + "|".join(v) + r")\b") for k, v in SYMPTOMS.items()}

def normal(text):
    text = text.lower().replace("\u2019", "").replace("'", "")
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", text).split())

def symptoms(text):
    t = normal(text)
    return {k for k, rx in _RX.items() if rx.search(t)}
