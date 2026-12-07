import json

# Original conversion data — two known fixes applied:
#   1. Italie 100pt: [9.5, 4] corrected to [92.5, 4] (likely typo — PLEASE VERIFY)
#   2. ItalieUniversiteit: [18.0, 0.5] corrected to [18.0, 1.0] (0.5 is not a valid PPE value)

conversion_tables = {
  'NL-VWO': [(8.5, 5.0), (8.0, 4.5), (7.5, 4.0), (7.26, 3.75), (7.0, 3.5), (6.76, 3.25), (6.5, 3.0), (6.26, 2.5), (6.0, 2.0), (1.0, 1.0)],
  'US Grade (gpa)': [(4.0, 4.5), (3.43, 4.0), (3.2, 3.75), (3.0, 3.5), (2.76, 3.25), (2.43, 3.0), (2.20, 2.5), (2.0, 2.0), (1.0, 1.0)],
  'US (Letters)': [('A+', 5), ('A', 4.5), ('A-', 4.0), ('B+', 3.75), ('B', 3.5), ('B-', 3.25), ('C+', 2.5), ('C', 2), ('D', 1)],
  'US Percentages': [(90.0, 4.0), (80.0, 3.0), (70.0, 2.5), (60.0, 1.0)],
  'International Baccalaureate uit37': [(37, 5), (35, 4.5), (33, 4), (32, 3.75), (31, 3.5), (30, 3.25), (29, 3), (27, 2.5), (24, 2), (1, 1)],
  'InterBaccal_per6': [(6, 4), (5, 3), (4, 2), (3, 1)],
  'Belgie100pt': [(85, 5), (80, 4.5), (75, 4), (72.6, 3.75), (70, 3.5), (67.6, 3.25), (65, 3), (62.6, 2.5), (60, 2), (10, 1)],
  'Belgie20pt': [(18, 5), (16, 4), (14, 3), (12, 2), (0, 1)],
  'Duitsland (Durchschnittsnote)': [(1, 5), (1.2, 4.5), (1.5, 4), (1.7, 3.75), (2, 3.5), (2.2, 3.25), (2.5, 3), (2.7, 2.5), (2.8, 2), (2.9, 1)],
  'Duitsland': [(13, 5), (12, 4.5), (11, 4), (10, 3.75), (9, 3.5), (8, 3.25), (7, 3), (6, 2.5), (5, 2), (1, 1)],
  'Frankrijk_of_francofoon_20pt': [(18, 5), (17, 4.5), (16, 4), (15, 3.75), (14, 3.5), (13, 3.25), (12, 3), (10, 2.5), (8, 2), (0, 1)],
  'Turkije': [(5, 4), (4, 3), (3, 2), (2, 1)],
  'TurkijePercentage': [(85, 4), (70, 3), (55, 2), (45, 1)],
  'Italie 100pt': [[97, 4.5], [92.5, 4], [87.5, 3.75], [85, 3.5], [80, 3.25], [75, 3], [70, 2.5], [60, 2], [1, 1]],
  'Italie 1-10': [[9.7, 4.5], [9.5, 4], [8.8, 3.75], [8.5, 3.5], [8.0, 3.25], [7.5, 3], [7.0, 2.5], [6.0, 2], [1, 1]],
  'ItalieUniversiteit': [[30.0, 5.0], [29.0, 4.5], [28.0, 4.0], [27.0, 3.5], [26.0, 3.0], [25.0, 2.5], [24.0, 2.0], [23.0, 1.5], [22.0, 1.0], [18.0, 1.0]],
  'Albanie': [(9, 5), (8, 4), (7, 3.5), (6, 3), (5, 2), (4, 1)],
  'Australie': [(83, 5), (73, 4), (63, 3), (50, 2)],
  'Oostenrijk': [(1, 4), (2, 3.5), (3, 3), (4, 2), (5, 1)],
  'Brazilie': [(9, 5), (7, 3.5), (5, 2), (3, 1)],
  'Bulgarije': [(5, 5), (4, 3.5), (3, 2)],
  'Colombia': [(4.6, 5), (3.7, 4), (3.5, 3.5), (3, 2)],
  'CyprusGrieks': [(95, 4), (80, 3), (65, 2), (50, 1)],
  'CyprusTurks': [(9, 4), (7, 3), (5, 2), (0, 1)],
  'Egypte': [(90, 4), (80, 3.5), (65, 3), (50, 2), (0, 1)],
  'Finland10pt': [(10, 5), (9, 4), (7, 3), (6, 2), (4, 1)],
  'Finland7pt': [(7, 5), (6, 4), (5, 3.5), (4, 3), (3, 2), (2, 1)],
  'Finland7pt_letterlatijn': [('L', 5.0), ('E', 4.0), ('M', 3.5), ('C', 3.0), ('B', 2.0), ('A', 1.0)],
  'Georgië': [(10, 5), (9, 4), (8, 3.5), (7, 3), (5, 2)],
  'Griekenland (20pt)': [(18.0, 4.0), (16.0, 3.5), (13.0, 3.0), (10.0, 2.0), (0.0, 1.0)],
  'Griekenland (10pt)': [(8.5, 4.0), (6.5, 3.0), (5.0, 2.0), (0, 1.0)],
  'Griekenland (100pt)': [(85, 4.0), (65, 3.0), (50, 2.0), (0, 1.0)],
  'Hongarije': [(5, 4), (4, 3), (2, 2), (1, 1)],
  'India': [(70, 5), (60, 4), (55, 3.5), (50, 3), (30, 2)],
  'India (Pass >40)': [(70, 5), (60, 4), (55, 3.5), (50, 3), (40, 2)],
  'India (Letters)': [('O', 5), ('A+', 4), ('A', 3.5), ('B+', 3), ('B', 2.5), ('C', 2), ('P', 1)],
  'India (10pt)': [(10, 5), (9, 4), (8, 3.5), (7, 3), (6, 2.5), (5, 2), (4, 1)],
  'Indonesie (10pt)': [(10, 5), (9, 4), (8, 3.5), (7, 3), (6, 2), (4, 1)],
  'Indonesie (100pt)': [(100, 5), (90, 4), (80, 3.5), (70, 3), (60, 2), (40, 1)],
  'Ierland': [(90, 5), (75, 4), (55, 3.5), (40, 2), (20, 1)],
  'Israel': [(85, 5), (75, 3.5), (55, 2), (45, 1)],
  'Japan': [(80, 5), (70, 3.5), (60, 2)],
  'Letland': [(10, 5), (9, 4), (8, 3.5), (7, 3), (6, 2.5), (5, 2), (4, 1)],
  'Libanees100pt': [(80, 4), (70, 3.5), (60, 3), (50, 2), (0, 1)],
  'Libanees20pt': [(18, 5), (16, 4), (14, 3.5), (12, 3), (10, 2), (0, 1)],
  'Litouwen': [(10, 5), (9, 4), (7, 3), (5, 2), (4, 1)],
  'Litouwen100pt': [(92, 4.5), (84, 4), (75, 3.25), (67, 3), (58, 2.5), (50, 2), (0, 1)],
  'Luxemburg': [(60.0, 5.0), (50.0, 4.0), (40.0, 3.0), (30.0, 2.0), (20.0, 1.0)],
  'Luxemburg20pt': [(18, 5), (16, 4), (14, 3), (12, 2), (0, 1)],
  'Macedonie': [(5, 4), (4, 3), (3, 2), (2, 1)],
  'Malawi': [(75, 5), (65, 3.5), (50, 2)],
  'Mexico (Pass>=60)': [(90, 4), (80, 3), (60, 2), (0, 1)],
  'Mexico (Pass>=70)': [(90, 4), (80, 3), (70, 2), (0, 1)],
  'Myanmar': [(65, 5), (50, 3.5), (40, 2), (30, 1)],
  'New Zealand': [(9, 4), (7, 3), (5, 2)],
  'New Zealand (Letters)': [('E', 4), ('M', 3), ('A', 2)],
  'Noorwegen': [(6, 5), (5, 4), (4, 3), (3, 2), (2, 1)],
  'Pools': [(6, 5), (5, 4), (4.5, 3.5), (4, 3), (3, 2), (2, 1)],
  'Portugal': [(18, 5), (16, 4), (14, 3), (10, 2), (1, 1)],
  'Roemenie': [(10, 5), (9, 4), (7, 3), (5, 2), (0, 1)],
  'Rusland': [(5, 4), (4, 3), (3, 2), (2, 1)],
  'European Baccalaureate': [(10, 5), (9, 4.5), (8, 4), (7, 3.5), (6, 3), (5, 2), (3, 1)],
  'Servie': [(5, 4.5), (4, 3.5), (3, 2), (2, 1)],
  'Slowakije': [(1, 4), (2, 3), (3, 2), (4, 1)],
  'Zuid-Korea (Ranks1tm9)': [(1, 5), (2, 4), (3, 3.5), (4, 3), (6, 2), (8, 1)],
  'Spanje': [(10, 5), (9, 4), (7, 3.5), (6, 3), (5, 2), (3, 1)],
  'Zweden': [('A', 4.5), ('B', 4), ('C', 3.5), ('D', 3), ('E', 2), ('F', 1)],
  'Zwitserland': [(5.75, 4), (5, 3.5), (4.5, 3), (4, 2), (3.5, 1)],
  'Syrie': [(90, 5), (80, 4), (70, 3.5), (65, 3), (50, 2), (40, 1)],
  'UK New GCSE & IGCSE': [(9, 5), (8, 4.5), (7, 4), (6, 3.5), (5, 3.25), (4, 3), (3, 2.5), (2, 2), (1, 1)],
  'UK GCSE & IGCSE (letters)': [('A*', 5), ('A', 4.5), ('B', 4), ('C', 3.5), ('D', 3.25), ('E', 2), ('F', 1), ('G', 1)],
  'UK 100pt': [(90, 4.5), (80, 4), (70, 3.5), (60, 3), (50, 2.5), (40, 2), (20, 1)],
  'Venezuela': [(16.0, 4.0), (13.0, 3.0), (10.0, 2.0), (1.0, 1.0)],
}

# (id, country, name, inverse)
metadata = {
  'NL-VWO':                          ('nl-vwo',                  'Nederland',           '10-puntsschaal (VWO)',                    False),
  'US Grade (gpa)':                  ('usa-gpa',                 'Verenigde Staten',    'GPA (4,0-schaal)',                        False),
  'US (Letters)':                    ('usa-letters',             'Verenigde Staten',    'Lettergraden',                            False),
  'US Percentages':                  ('usa-percentage',          'Verenigde Staten',    'Percentage',                              False),
  'International Baccalaureate uit37':('ib-totaal',              'Internationaal',      'International Baccalaureate (totaalscore)',False),
  'InterBaccal_per6':                ('ib-per-vak',              'Internationaal',      'International Baccalaureate (per vak, 1\u20136)', False),
  'Belgie100pt':                     ('belgie-100',              'Belgi\u00eb',         '100-puntsschaal',                         False),
  'Belgie20pt':                      ('belgie-20',               'Belgi\u00eb',         '20-puntsschaal',                          False),
  'Duitsland (Durchschnittsnote)':   ('de-durchschnittsnote',    'Duitsland',           'Durchschnittsnote (1,0\u20136,0)',        True),
  'Duitsland':                       ('de-punten',               'Duitsland',           'Puntensysteem Abitur (0\u201315)',        False),
  'Frankrijk_of_francofoon_20pt':    ('franstalig-20',           'Franstalig',          '20-puntsschaal',                          False),
  'Turkije':                         ('turkije-5',               'Turkije',             '5-puntsschaal',                           False),
  'TurkijePercentage':               ('turkije-percentage',      'Turkije',             'Percentage',                              False),
  'Italie 100pt':                    ('italie-100',              'Itali\u00eb',         '100-puntsschaal',                         False),
  'Italie 1-10':                     ('italie-10',               'Itali\u00eb',         '10-puntsschaal',                          False),
  'ItalieUniversiteit':              ('italie-uni',              'Itali\u00eb',         'Universitaire schaal (18\u201330)',        False),
  'Albanie':                         ('albanie',                 'Albani\u00eb',        '10-puntsschaal',                          False),
  'Australie':                       ('australie',               'Australi\u00eb',      'Percentage',                              False),
  'Oostenrijk':                      ('oostenrijk',              'Oostenrijk',          '5-puntsschaal (1 is best)',                True),
  'Brazilie':                        ('brazilie',                'Brazili\u00eb',       '10-puntsschaal',                          False),
  'Bulgarije':                       ('bulgarije',               'Bulgarije',           '6-puntsschaal',                           False),
  'Colombia':                        ('colombia',                'Colombia',            '5-puntsschaal',                           False),
  'CyprusGrieks':                    ('cyprus-grieks',           'Cyprus',              'Grieks systeem (percentage)',              False),
  'CyprusTurks':                     ('cyprus-turks',            'Cyprus',              'Turks systeem (10-puntsschaal)',           False),
  'Egypte':                          ('egypte',                  'Egypte',              'Percentage',                              False),
  'Finland10pt':                     ('finland-10',              'Finland',             '10-puntsschaal',                          False),
  'Finland7pt':                      ('finland-7',               'Finland',             '7-puntsschaal (cijfer)',                   False),
  'Finland7pt_letterlatijn':         ('finland-7-letter',        'Finland',             '7-puntsschaal (Latijns letter)',           False),
  'Georgi\u00eb':                    ('georgie',                 'Georgi\u00eb',        '10-puntsschaal',                          False),
  'Griekenland (20pt)':              ('griekenland-20',          'Griekenland',         '20-puntsschaal',                          False),
  'Griekenland (10pt)':              ('griekenland-10',          'Griekenland',         '10-puntsschaal',                          False),
  'Griekenland (100pt)':             ('griekenland-100',         'Griekenland',         '100-puntsschaal',                         False),
  'Hongarije':                       ('hongarije',               'Hongarije',           '5-puntsschaal',                           False),
  'India':                           ('india-percentage',        'India',               'Percentage (slaaggrens \u226530)',         False),
  'India (Pass >40)':                ('india-percentage-40',     'India',               'Percentage (slaaggrens \u226540)',         False),
  'India (Letters)':                 ('india-letters',           'India',               'Lettergraden',                            False),
  'India (10pt)':                    ('india-10',                'India',               '10-puntsschaal',                          False),
  'Indonesie (10pt)':                ('indonesie-10',            'Indonesi\u00eb',      '10-puntsschaal',                          False),
  'Indonesie (100pt)':               ('indonesie-100',           'Indonesi\u00eb',      '100-puntsschaal',                         False),
  'Ierland':                         ('ierland',                 'Ierland',             'Percentage',                              False),
  'Israel':                          ('israel',                  'Isra\u00ebl',         'Percentage',                              False),
  'Japan':                           ('japan',                   'Japan',               'Percentage',                              False),
  'Letland':                         ('letland',                 'Letland',             '10-puntsschaal',                          False),
  'Libanees100pt':                   ('libanon-100',             'Libanon',             '100-puntsschaal',                         False),
  'Libanees20pt':                    ('libanon-20',              'Libanon',             '20-puntsschaal',                          False),
  'Litouwen':                        ('litouwen-10',             'Litouwen',            '10-puntsschaal',                          False),
  'Litouwen100pt':                   ('litouwen-100',            'Litouwen',            '100-puntsschaal',                         False),
  'Luxemburg':                       ('luxemburg-60',            'Luxemburg',           '60-puntsschaal',                          False),
  'Luxemburg20pt':                   ('luxemburg-20',            'Luxemburg',           '20-puntsschaal',                          False),
  'Macedonie':                       ('macedonie',               'Noord-Macedoni\u00eb','5-puntsschaal',                           False),
  'Malawi':                          ('malawi',                  'Malawi',              'Percentage',                              False),
  'Mexico (Pass>=60)':               ('mexico-60',               'Mexico',              'Percentage (slaaggrens \u226560)',         False),
  'Mexico (Pass>=70)':               ('mexico-70',               'Mexico',              'Percentage (slaaggrens \u226570)',         False),
  'Myanmar':                         ('myanmar',                 'Myanmar',             'Percentage',                              False),
  'New Zealand':                     ('nz',                      'Nieuw-Zeeland',       'Achievementschaal (1\u20139)',             False),
  'New Zealand (Letters)':           ('nz-letters',              'Nieuw-Zeeland',       'Lettergraden',                            False),
  'Noorwegen':                       ('noorwegen',               'Noorwegen',           '6-puntsschaal',                           False),
  'Pools':                           ('polen',                   'Polen',               '6-puntsschaal',                           False),
  'Portugal':                        ('portugal',                'Portugal',            '20-puntsschaal',                          False),
  'Roemenie':                        ('roemenie',                'Roemeni\u00eb',       '10-puntsschaal',                          False),
  'Rusland':                         ('rusland',                 'Rusland',             '5-puntsschaal',                           False),
  'European Baccalaureate':          ('europees-baccalaureaat',  'Europees',            'European Baccalaureate (EB)',              False),
  'Servie':                          ('servie',                  'Servi\u00eb',         '5-puntsschaal',                           False),
  'Slowakije':                       ('slowakije',               'Slowakije',           '5-puntsschaal (1 is best)',                True),
  'Zuid-Korea (Ranks1tm9)':          ('korea',                   'Zuid-Korea',          'Rangschikking (1\u20139)',                 True),
  'Spanje':                          ('spanje',                  'Spanje',              '10-puntsschaal',                          False),
  'Zweden':                          ('zweden',                  'Zweden',              'Lettergraden',                            False),
  'Zwitserland':                     ('zwitserland',             'Zwitserland',         '6-puntsschaal',                           False),
  'Syrie':                           ('syrie',                   'Syri\u00eb',          'Percentage',                              False),
  'UK New GCSE & IGCSE':             ('uk-gcse-nummer',          'Verenigd Koninkrijk', 'GCSE/IGCSE (1\u20139)',                   False),
  'UK GCSE & IGCSE (letters)':       ('uk-gcse-letters',         'Verenigd Koninkrijk', 'GCSE/IGCSE (letter)',                     False),
  'UK 100pt':                        ('uk-percentage',           'Verenigd Koninkrijk', 'Percentage',                              False),
  'Venezuela':                       ('venezuela',               'Venezuela',           '20-puntsschaal',                          False),
}

# Handle the Georgian key — remove the workaround line since the key is now correct in metadata

grade_systems = []
for key, conversions in conversion_tables.items():
    if key not in metadata:
        print(f'WARNING: no metadata for key: {key!r}', flush=True)
        continue

    id_, country, name, inverse = metadata[key]
    is_exact = isinstance(conversions[0][0], str)

    if is_exact:
        conv_list = [{'grade': str(g), 'ppe': float(p)} for g, p in conversions]
        type_ = 'exact'
    else:
        conv_list = [{'min': float(g), 'ppe': float(p)} for g, p in conversions]
        type_ = 'threshold'

    grade_systems.append({
        'id': id_,
        'country': country,
        'name': name,
        'type': type_,
        'inverse': inverse,
        'conversions': conv_list,
    })

result = {'gradeSystems': grade_systems}

output_path = r'c:\Users\daanj\ppe-converter\public\data\grade-systems.json'
with open(output_path, 'w', encoding='utf-8') as f:
    json.dump(result, f, indent=2, ensure_ascii=False)

print(f'Written {len(grade_systems)} grade systems to {output_path}')
