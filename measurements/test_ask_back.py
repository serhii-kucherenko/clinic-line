"""Made-up rows, one per case of the rule. python test_ask_back.py"""
from ask_back import count, hear

CASES = [  # said, heard without the list, heard with the list
    ("I have chest pain", "I have chest pain", "I have chest pain"),               # act
    ("I have a seizure", "I have a season", "I have a seizure"),                   # ask, saved by the list
    ("I feel breathless", "I feel breathless", "I feel restless"),                 # ask, lost with the list
    ("I fainted", "I painted", "I painted"),                                       # missed
    ("I have tummy pain", "I have tummy pain", "I have chest pain"),               # invented by the list: ask
    ("I am okay", "I passed out", "I passed out"),                                 # invented both times: act
    ("Hello", "Hello", "Hello"),                                                   # nothing
    ("chest pain and I fainted", "chest pain and I painted", "chest pain and I fainted"),  # two symptoms in one clip: act, ask
]
make = lambda k: {str(i): dict(id=str(i), reference=c[0], transcript=c[k]) for i, c in enumerate(CASES)}
r = count(make(1), make(2))
assert [h[3] for h in hear(make(1), make(2))] == ["act", "ask", "ask", "miss", "ask", "act", "act", "ask"]
assert r["clips"] == 8 and r["mentions"] == 6
assert r["ask_back"] == dict(acted_on=2, asked_about=3, missed=1, invented_acted_on=1, invented_asked_about=1, questions_per_100_clips=50.0), r
assert r["plain_alone"] == dict(acted_on=3, missed=3, invented_acted_on=1)
assert r["listed_alone"] == dict(acted_on=4, missed=2, invented_acted_on=2)
assert r["works"] is True
assert count(make(1), make(1))["works"] is False  # nothing invented away: not fewer
try: count(make(1), {}); raise AssertionError("different clips went through")
except SystemExit: pass
print("ok")
