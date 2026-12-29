import json, pathlib, subprocess, tempfile, unittest
from phrases import KEYWORDS, symptoms
import score

HERE = pathlib.Path(__file__).parent

def rows(pairs):
    f = tempfile.NamedTemporaryFile("w", suffix=".jsonl", delete=False)
    for i, (ref, hyp) in enumerate(pairs):
        f.write(json.dumps(dict(id=i, session=i // 4, reference=ref, transcript=hyp)) + "\n")
    f.close()
    return score.load(f.name)

GOOD, BAD = ("I have chest pain today", "I have chest pain today"), ("I have chest pain today", "I have just pain today")

class Kit(unittest.TestCase):
    def test_phrases(self):
        for text, want in {
            "right lower chest pain": {"chest pain"}, "Right flower just fine": set(),
            "pain on the left side of my chest": {"chest pain"} , "I can\u2019t breathe": {"trouble breathing"},
            "I'm having some trouble breathing": {"trouble breathing"}, "taking a deep breath": set(),
            "You haven't brought up any blood?": {"coughing or vomiting blood"}, "blood test": set(), "please bring your blood results": set(), "weakness on one side": {"stroke signs"},
            "any loss of consciousness": {"passing out"}, "I have a chest infection": set(),
            "my neck is stiff": {"stiff neck"}, "a bit of a headache": set(),
        }.items():
            self.assertEqual(symptoms(text), want, text)

    def test_every_keyword_is_counted(self):
        for k in KEYWORDS:
            self.assertTrue(symptoms(k), k)

    def test_word_errors(self):
        self.assertEqual(score.edits("a b c".split(), "a x c d".split()), 2)
        self.assertEqual(score.edits([], ["a"]), 1)

    def test_keep(self):
        a, b = rows([GOOD, BAD] * 60), rows([GOOD] * 120)
        self.assertEqual(score.verdict(a, b)["result"], "KEEP")

    def test_drop_when_equal_or_worse(self):
        a, b = rows([GOOD] * 120), rows([GOOD, BAD] * 60)
        self.assertEqual(score.verdict(a, a)["result"], "DROP")
        self.assertEqual(score.verdict(a, b)["result"], "DROP")

    def test_drop_when_it_invents_emergencies(self):
        quiet = ("I feel fine today thanks", "I feel fine today thanks")
        a = rows([GOOD, BAD] * 60 + [quiet] * 80)
        b = rows([GOOD] * 120 + [(quiet[0], "I have chest pain thanks")] * 80)
        v = score.verdict(a, b)
        self.assertTrue(v["checks"]["catches more, range above zero"])
        self.assertEqual(v["result"], "DROP")

    def test_too_few(self):
        self.assertEqual(score.verdict(rows([BAD] * 20), rows([GOOD] * 20))["result"], "NO VERDICT")

    def test_different_clips_refused(self):
        with self.assertRaises(SystemExit):
            score.verdict(rows([GOOD] * 3), rows([GOOD] * 4))

    def test_phone_cuts_high_sounds(self):
        def loud(freq):
            with tempfile.TemporaryDirectory() as d:
                subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"sine=frequency={freq}:sample_rate=16000:duration=1", f"{d}/i.wav"], check=True)
                subprocess.run(["bash", HERE / "phone.sh", f"{d}/i.wav", f"{d}/o.wav"], check=True)
                import array, wave
                with wave.open(f"{d}/o.wav") as w:
                    self.assertEqual((w.getframerate(), w.getnchannels()), (16000, 1))
                    s = array.array("h", w.readframes(w.getnframes()))
                return (sum(x * x for x in s) / len(s)) ** .5
        self.assertGreater(loud(1000), 20 * loud(6000))

if __name__ == "__main__":
    unittest.main()
