Bad phone calls, to test a phone AI. From https://github.com/serhii-kucherenko/clinic-line

Four files with the same 209 recordings, up to 30 seconds each:
  good.tar               a clear phone call
  breaking-up.tar        about a tenth of the sound is missing
  people-talking.tar     other people talk loudly in the same room
  across-the-room.tar    far from the phone, with people talking

What was really said is in data/said.jsonl in the repository, under the file's name.

The recordings come from PriMock57: A Dataset Of Primary Care Mock Consultations by Korfiatis and others, 2022
(https://github.com/babylonhealth/primock57), licence CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
Changes: cut into clips, turned into phone quality, and made worse on purpose. The people in them play a role.
